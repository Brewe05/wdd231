// Firebase backend (Firestore + Authentication). Loaded only when firebase-config.js has an apiKey.
//
// Collections:
//   public/site      the whole public website in ONE document: content, the invited list (no contact
//                    details unless you show them), the name keys the rules check, and rsvpEpoch
//   private/contacts guests' phone numbers and emails (admin only)
//   rsvps/{id}       public part of a reply (name, party size, attending)
//   rsvpPrivate/{id} private part of a reply (email, phone, message) - admin only
//   photos/{id}      uploaded photos (public read, admin write)
//   admins/{uid}     marks an Authentication user as an admin
//
// Keeping the free quota (reads/writes/connections) small:
//   * No real-time listeners anywhere: every read is a one-off getDoc/getDocs.
//   * The connection to Firestore is closed a few seconds after the last operation.
//   * The site document is cached in the browser for 5 minutes (a visitor who clicks around costs 1 read).
//   * RSVPs are fetched only on pages that show them, cached, and after that only NEW replies are fetched.
//     When an admin deletes a reply, rsvpEpoch changes and visitors fetch the full list once.
//   * Uploaded photos are cached in the browser forever (they never change).
//   * Publishing writes 2 documents, and nothing at all when nothing changed.
import { firebaseConfig, FIREBASE_SDK } from './firebase-config.js';
import { normName } from './core.js';

const base = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK}/`;
const local = ['localhost', '127.0.0.1'].includes(window.location.hostname);
const SITE_TTL = 5 * 60 * 1000;
const RSVP_TTL = 2 * 60 * 1000;
const ADMIN_TTL = 5 * 60 * 1000;
const IDLE_CLOSE = 4000;

function emulatorOn() { // only ever on localhost, switched on with ?emulator=1
  if (!local) return false;
  try {
    if (new URLSearchParams(window.location.search).get('emulator') === '1') sessionStorage.setItem('wedding.emulator', '1');
    return sessionStorage.getItem('wedding.emulator') === '1';
  } catch (e) { return false; }
}

/* ---------- connection handling ---------- */

let dbPromise = null;
let authPromise = null;
let inflight = 0;
let idleTimer = 0;

function initDb() {
  if (!dbPromise) {
    dbPromise = (async () => {
      const [{ initializeApp }, fs] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-firestore.js')]);
      const emu = emulatorOn();
      const app = initializeApp(emu ? Object.assign({}, firebaseConfig, { projectId: 'demo-brwedding' }) : firebaseConfig);
      const db = fs.initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
      if (emu) fs.connectFirestoreEmulator(db, window.location.hostname, 8080);
      return { app, db, fs, emu, offline: false };
    })();
  }
  return dbPromise;
}
function initAuth() {
  if (!authPromise) {
    authPromise = (async () => {
      const ctx = await initDb();
      const au = await import(base + 'firebase-auth.js');
      const auth = au.getAuth(ctx.app);
      if (ctx.emu) au.connectAuthEmulator(auth, 'http://' + window.location.hostname + ':9099', { disableWarnings: true });
      return Object.assign(ctx, { au, auth });
    })();
  }
  return authPromise;
}

/** Runs a Firestore operation, then closes the network connection shortly after the last one finishes. */
async function net(fn) {
  const ctx = await initDb();
  clearTimeout(idleTimer);
  inflight += 1;
  try {
    if (ctx.offline) { await ctx.fs.enableNetwork(ctx.db); ctx.offline = false; }
    return await fn(ctx);
  } finally {
    inflight -= 1;
    if (inflight === 0) {
      idleTimer = setTimeout(async () => {
        if (inflight > 0) return;
        try { await ctx.fs.disableNetwork(ctx.db); ctx.offline = true; } catch (e) { /* ignore */ }
      }, IDLE_CLOSE);
    }
  }
}

/** Turns Firebase errors into sentences a person can act on. */
export function niceError(e) {
  const code = (e && e.code) || '';
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found') || code.includes('invalid-email')) return 'That email or password is not right.';
  if (code.includes('too-many-requests')) return 'Too many attempts. Please wait a few minutes, or use “Forgot password?”.';
  if (code.includes('network') || code.includes('unavailable')) return 'Could not reach Firebase. Please check your internet connection.';
  if (code.includes('permission-denied')) return 'Firebase refused this (permission denied). Check that firestore.rules is published and that you are logged in as an admin.';
  if (code.includes('requires-recent-login')) return 'Please log out and log in again, then retry.';
  if (code.includes('weak-password')) return 'That password is too weak. Use at least 8 characters.';
  return (e && e.message) || 'Something went wrong.';
}

/* ---------- small browser cache ---------- */

const CACHE = { site: 'wedding.cache.site', rsvps: 'wedding.cache.rsvps', photo: 'wedding.photo.' };
function readCache(key) { try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; } catch (e) { return null; } }
function writeCache(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; } }
function dropCache(key) { try { localStorage.removeItem(key); } catch (e) { /* ignore */ } }
const parseJson = (text) => { try { return JSON.parse(text); } catch (e) { return null; } };

/** Forgets cached replies so the next visit fetches them again (used by the editor after changes). */
export function dropRsvpCache() { dropCache(CACHE.rsvps); dropCache(CACHE.site); }

/* ---------- reading (visitors) ---------- */

/** The published site including the invited list, or null if nothing was published yet. At most 1 read per 5 minutes. */
export async function loadPublic() {
  const cached = readCache(CACHE.site);
  if (cached && Date.now() - cached.at < SITE_TTL) return cached.site;
  return net(async ({ db, fs }) => {
    const snap = await fs.getDoc(fs.doc(db, 'public', 'site'));
    const d = snap.exists() ? snap.data() : null;
    const site = d ? parseJson(d.json) : null;
    if (site) {
      if (typeof d.guestsJson === 'string') site.guests = parseJson(d.guestsJson) || [];
      else { // layout used by earlier versions: the invited list was a separate document
        const g = await fs.getDoc(fs.doc(db, 'public', 'guests'));
        site.guests = g.exists() ? parseJson(g.data().json) || [] : [];
      }
    }
    writeCache(CACHE.site, { at: Date.now(), site: site || null, epoch: d ? Number(d.rsvpEpoch) || 0 : 0 });
    return site || null;
  });
}

/** Replies for the seat counter and guest list: cached, and after the first load only new replies are fetched. */
export async function listRsvps() {
  const epoch = (readCache(CACHE.site) || {}).epoch || 0;
  const c = readCache(CACHE.rsvps);
  const usable = c && c.epoch === epoch && Array.isArray(c.list);
  if (usable && Date.now() - c.at < RSVP_TTL) return c.list;
  return net(async ({ db, fs }) => {
    const col = fs.collection(db, 'rsvps');
    let list; let last;
    if (usable) { // only replies newer than the newest one we already have
      const snap = await fs.getDocs(fs.query(col, fs.where('submitted', '>', c.last || ''), fs.orderBy('submitted')));
      const byId = new Map(c.list.map((r) => [r.id, r]));
      snap.docs.forEach((d) => byId.set(d.id, d.data()));
      list = Array.from(byId.values());
      last = list.reduce((m, r) => (String(r.submitted || '') > m ? String(r.submitted) : m), c.last || '');
    } else {
      const snap = await fs.getDocs(col);
      list = snap.docs.map((d) => d.data());
      last = list.reduce((m, r) => (String(r.submitted || '') > m ? String(r.submitted) : m), '');
    }
    writeCache(CACHE.rsvps, { epoch, last, at: Date.now(), list });
    return list;
  });
}

export async function submitRsvp(entry) {
  const pub = {
    id: entry.id, name: entry.name, nameKey: entry.name.toLowerCase(), relationship: entry.relationship,
    attending: entry.attending, partySize: entry.partySize, submitted: entry.submitted
  };
  await net(async ({ db, fs }) => {
    const batch = fs.writeBatch(db);
    batch.set(fs.doc(db, 'rsvps', entry.id), pub);
    batch.set(fs.doc(db, 'rsvpPrivate', entry.id), { id: entry.id, email: entry.email, phone: entry.phone || '', reason: entry.reason || '',
      members: (entry.members || []).map((m) => ({ name: m.name, email: m.email, phone: m.phone, relationship: m.relationship })) });
    await batch.commit();
  });
  const c = readCache(CACHE.rsvps); // show the new reply straight away without fetching again
  if (c && Array.isArray(c.list)) { c.list = c.list.filter((r) => r.id !== pub.id).concat(pub); writeCache(CACHE.rsvps, c); }
}

/* ---------- photos (never change once saved, so they are cached for good) ---------- */

export async function getPhoto(id) {
  const hit = readCache(CACHE.photo + id);
  if (hit && typeof hit === 'string') return hit;
  const data = await net(async ({ db, fs }) => {
    const snap = await fs.getDoc(fs.doc(db, 'photos', id));
    return snap.exists() ? snap.data().data : '';
  });
  if (data) writeCache(CACHE.photo + id, data);
  return data;
}
export async function savePhoto(dataUrl) {
  if (dataUrl.length > 900000) throw new Error('That photo is too large even after shrinking it. Try a smaller picture.');
  const id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  await net(async ({ db, fs }) => { await fs.setDoc(fs.doc(db, 'photos', id), { data: dataUrl, created: fs.serverTimestamp() }); });
  writeCache(CACHE.photo + id, dataUrl);
  return { ref: 'photo:' + id, data: dataUrl };
}

/* ---------- editor: reading ---------- */

let lastPublished = null; // what Firebase holds, so Publish can skip a write when nothing changed

function buildPayload(site) {
  const guests = site.guests || [];
  const rest = Object.assign({}, site);
  delete rest.guests;
  const show = !!site.settings.showGuestContacts;
  const contacts = {};
  const keys = {};
  const publicGuests = guests.map((g) => {
    if (g.phone || g.email) contacts[String(g.id)] = { phone: g.phone || '', email: g.email || '' };
    keys[normName(g.name)] = true;
    const c = Object.assign({}, g);
    if (!show) { delete c.phone; delete c.email; }
    return c;
  });
  const siteJson = JSON.stringify(rest);
  const guestsJson = JSON.stringify(publicGuests);
  const contactsJson = JSON.stringify(contacts);
  const maxPartySize = Number(site.settings.maxPartySize) || 10;
  const inviteOnly = true; // the guest list is always closed
  const fingerprint = [siteJson, guestsJson, contactsJson, maxPartySize, inviteOnly, JSON.stringify(keys)].join('\u0001');
  return { siteJson, guestsJson, contactsJson, keys, maxPartySize, inviteOnly, fingerprint };
}

/** The full site for the admin, including guests' phone numbers and emails (2 reads). */
export async function loadAdmin() {
  return net(async ({ db, fs }) => {
    const snap = await fs.getDoc(fs.doc(db, 'public', 'site'));
    const d = snap.exists() ? snap.data() : null;
    const site = d ? parseJson(d.json) : null;
    if (!site) return null;
    if (typeof d.guestsJson === 'string') site.guests = parseJson(d.guestsJson) || [];
    else {
      const g = await fs.getDoc(fs.doc(db, 'public', 'guests'));
      site.guests = g.exists() ? parseJson(g.data().json) || [] : [];
    }
    const contacts = parseJson(((await fs.getDoc(fs.doc(db, 'private', 'contacts'))).data() || {}).json) || {};
    site.guests = site.guests.map((g) => Object.assign({}, g, contacts[String(g.id)] || {}));
    lastPublished = typeof d.guestsJson === 'string' ? buildPayload(site).fingerprint : null;
    return site;
  });
}

let adminRsvpCache = null;
/** Every reply with its private details. Costs 2 reads per reply, so it is cached unless `force` is set. */
export async function adminRsvps(force) {
  if (!force && adminRsvpCache && Date.now() - adminRsvpCache.at < ADMIN_TTL) return adminRsvpCache.list;
  const list = await net(async ({ db, fs }) => {
    const [pub, priv] = await Promise.all([fs.getDocs(fs.collection(db, 'rsvps')), fs.getDocs(fs.collection(db, 'rsvpPrivate'))]);
    const extra = new Map(priv.docs.map((d) => [d.id, d.data()]));
    return pub.docs.map((d) => Object.assign({}, d.data(), extra.get(d.id) || {}));
  });
  adminRsvpCache = { at: Date.now(), list };
  return list;
}

/* ---------- editor: writing ---------- */

export async function deleteRsvp(id) {
  await net(async ({ db, fs }) => {
    const batch = fs.writeBatch(db);
    batch.delete(fs.doc(db, 'rsvps', id));
    batch.delete(fs.doc(db, 'rsvpPrivate', id));
    batch.set(fs.doc(db, 'public', 'site'), { rsvpEpoch: fs.increment(1) }, { merge: true }); // tells visitors' caches to refresh
    await batch.commit();
  });
  if (adminRsvpCache) adminRsvpCache.list = adminRsvpCache.list.filter((r) => String(r.id) !== String(id));
  dropRsvpCache();
}

/** Saves the site. Returns false (and writes nothing) when it is identical to what is already published. */
export async function publish(site) {
  const p = buildPayload(site);
  if (p.siteJson.length > 900000) throw new Error('The website content is too large to publish. Remove some very large photos.');
  if (lastPublished && p.fingerprint === lastPublished) return false;
  await net(async ({ db, fs }) => {
    const batch = fs.writeBatch(db);
    batch.set(fs.doc(db, 'public', 'site'), {
      json: p.siteJson, guestsJson: p.guestsJson, keys: p.keys, maxPartySize: p.maxPartySize, inviteOnly: p.inviteOnly, updated: fs.serverTimestamp()
    }, { merge: true }); // merge keeps rsvpEpoch
    batch.set(fs.doc(db, 'private', 'contacts'), { json: p.contactsJson, updated: fs.serverTimestamp() });
    batch.delete(fs.doc(db, 'public', 'guests')); // the invited list now lives inside public/site
    await batch.commit();
  });
  lastPublished = p.fingerprint;
  dropCache(CACHE.site);
  return true;
}

/* ---------- admin login ---------- */

export async function isAdmin() {
  const ctx = await initAuth();
  await ctx.auth.authStateReady();
  const user = ctx.auth.currentUser;
  if (!user) return false;
  return net(async ({ db, fs }) => {
    try {
      const ref = fs.doc(db, 'admins', user.uid);
      const snap = await fs.getDoc(ref);
      if (!snap.exists()) return false;
      // remember the email so the admin list can show who this is
      if (snap.data().email !== user.email) fs.setDoc(ref, { email: user.email }, { merge: true }).catch(() => {});
      return true;
    } catch (e) { return false; }
  });
}
export async function login(email, password) {
  const { au, auth } = await initAuth();
  try { await au.signInWithEmailAndPassword(auth, String(email).trim(), password); } catch (e) { throw new Error(niceError(e)); }
  if (!(await isAdmin())) {
    await au.signOut(auth);
    throw new Error('This account can log in, but it has not been made an admin yet. In Firestore, add a document in the “admins” collection whose ID is this account’s User UID (see README).');
  }
}
export async function logout() {
  const { au, auth } = await initAuth();
  await au.signOut(auth);
}
export async function changePassword(current, next) {
  const { au, auth } = await initAuth();
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) throw new Error('Please log in again.');
  try {
    await au.reauthenticateWithCredential(user, au.EmailAuthProvider.credential(user.email, current));
    await au.updatePassword(user, next);
  } catch (e) {
    throw new Error(String(e.code || '').includes('invalid-credential') || String(e.code || '').includes('wrong-password') ? 'The current password is not right.' : niceError(e));
  }
}
export async function resetPassword(email) {
  const { au, auth } = await initAuth();
  try { await au.sendPasswordResetEmail(auth, String(email).trim()); } catch (e) { throw new Error(niceError(e)); }
}

/* ---------- managing admins ---------- */

export async function currentAdmin() {
  const { auth } = await initAuth();
  await auth.authStateReady();
  return auth.currentUser ? { uid: auth.currentUser.uid, email: auth.currentUser.email } : null;
}
export async function listAdmins() {
  return net(async ({ db, fs }) => {
    const docs = (await fs.getDocs(fs.collection(db, 'admins'))).docs;
    return docs.map((d) => Object.assign({ uid: d.id }, d.data())).sort((a, b) => String(a.email || a.uid).localeCompare(String(b.email || b.uid)));
  });
}
/** Creates a login for the email (or reuses it when the password matches) and makes it an admin. */
export async function addAdmin(email, password) {
  const ctx = await initAuth();
  const me = ctx.auth.currentUser;
  if (!me) throw new Error('Please log in again.');
  const { initializeApp, deleteApp } = await import(base + 'firebase-app.js');
  // A second, temporary app is used so creating the account does not log you out.
  const app2 = initializeApp(ctx.emu ? Object.assign({}, firebaseConfig, { projectId: 'demo-brwedding' }) : firebaseConfig, 'admin-creator-' + Date.now());
  const auth2 = ctx.au.getAuth(app2);
  if (ctx.emu) ctx.au.connectAuthEmulator(auth2, 'http://' + window.location.hostname + ':9099', { disableWarnings: true });
  let uid;
  try {
    try {
      uid = (await ctx.au.createUserWithEmailAndPassword(auth2, email, password)).user.uid;
    } catch (e) {
      if (!String(e.code || '').includes('email-already-in-use')) throw new Error(niceError(e));
      try { uid = (await ctx.au.signInWithEmailAndPassword(auth2, email, password)).user.uid; } catch (e2) {
        throw new Error('That email already has a login. Type that account’s current password to make it an admin, or use a different email.');
      }
    }
  } finally {
    try { await ctx.au.signOut(auth2); } catch (e) { /* ignore */ }
    try { await deleteApp(app2); } catch (e) { /* ignore */ }
  }
  await net(async ({ db, fs }) => { await fs.setDoc(fs.doc(db, 'admins', uid), { email, added: fs.serverTimestamp(), addedBy: me.email || '' }); });
  return uid;
}
/** Takes away admin rights. (The login itself stays, but it can no longer change anything.) */
export async function removeAdmin(uid) {
  await net(async ({ db, fs }) => { await fs.deleteDoc(fs.doc(db, 'admins', uid)); });
}

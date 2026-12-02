// Firebase backend (Firestore + Authentication). Loaded only when firebase-config.js has an apiKey.
// Collections:
//   public/site      site content as JSON text + the few settings the security rules need
//   public/guests    the invited list (contact details only if "show contacts" is on) + name keys
//   private/contacts guests' phone numbers and emails (admin only)
//   rsvps/{id}       public part of a reply (name, party size, attending)
//   rsvpPrivate/{id} private part of a reply (email, phone, message) - admin only
//   photos/{id}      uploaded photos (public read, admin write)
//   admins/{uid}     marks an Authentication user as an admin (created by hand in the console)
import { firebaseConfig, FIREBASE_SDK } from './firebase-config.js';
import { normName } from './core.js';

const base = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK}/`;
const local = ['localhost', '127.0.0.1'].includes(window.location.hostname);

function emulatorOn() { // only ever on localhost, switched on with ?emulator=1
  if (!local) return false;
  try {
    if (new URLSearchParams(window.location.search).get('emulator') === '1') sessionStorage.setItem('wedding.emulator', '1');
    return sessionStorage.getItem('wedding.emulator') === '1';
  } catch (e) { return false; }
}

let dbPromise = null;
let authPromise = null;

function initDb() {
  if (!dbPromise) {
    dbPromise = (async () => {
      const [{ initializeApp }, fs] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-firestore.js')]);
      const emu = emulatorOn();
      const app = initializeApp(emu ? Object.assign({}, firebaseConfig, { projectId: 'demo-brwedding' }) : firebaseConfig);
      const db = fs.initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
      if (emu) fs.connectFirestoreEmulator(db, window.location.hostname, 8080);
      return { app, db, fs, emu };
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
      return Object.assign({}, ctx, { au, auth });
    })();
  }
  return authPromise;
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

/* ---------- reading ---------- */

const parse = (snap, field) => { try { return snap.exists() ? JSON.parse(snap.data()[field]) : null; } catch (e) { return null; } };

/** The published site (guests without private contact details), or null if nothing was published yet. */
export async function loadPublic() {
  const { db, fs } = await initDb();
  const [s, g] = await Promise.all([fs.getDoc(fs.doc(db, 'public', 'site')), fs.getDoc(fs.doc(db, 'public', 'guests'))]);
  const site = parse(s, 'json');
  if (!site) return null;
  site.guests = parse(g, 'json') || [];
  return site;
}

/** The full site for the admin, including guests' phone numbers and emails. */
export async function loadAdmin() {
  const site = await loadPublic();
  if (!site) return null;
  const { db, fs } = await initDb();
  const contacts = parse(await fs.getDoc(fs.doc(db, 'private', 'contacts')), 'json') || {};
  site.guests = site.guests.map((g) => Object.assign({}, g, contacts[String(g.id)] || {}));
  return site;
}

export async function listRsvps() {
  const { db, fs } = await initDb();
  return (await fs.getDocs(fs.collection(db, 'rsvps'))).docs.map((d) => d.data());
}

export async function adminRsvps() {
  const { db, fs } = await initDb();
  const [pub, priv] = await Promise.all([fs.getDocs(fs.collection(db, 'rsvps')), fs.getDocs(fs.collection(db, 'rsvpPrivate'))]);
  const extra = new Map(priv.docs.map((d) => [d.id, d.data()]));
  return pub.docs.map((d) => Object.assign({}, d.data(), extra.get(d.id) || {}));
}

/* ---------- writing ---------- */

export async function submitRsvp(entry) {
  const { db, fs } = await initDb();
  const batch = fs.writeBatch(db);
  batch.set(fs.doc(db, 'rsvps', entry.id), {
    id: entry.id, name: entry.name, nameKey: entry.name.toLowerCase(), relationship: entry.relationship,
    attending: entry.attending, partySize: entry.partySize, submitted: entry.submitted
  });
  batch.set(fs.doc(db, 'rsvpPrivate', entry.id), { id: entry.id, email: entry.email, phone: entry.phone || '', reason: entry.reason || '' });
  await batch.commit();
}

export async function deleteRsvp(id) {
  const { db, fs } = await initDb();
  const batch = fs.writeBatch(db);
  batch.delete(fs.doc(db, 'rsvps', id));
  batch.delete(fs.doc(db, 'rsvpPrivate', id));
  await batch.commit();
}

export async function publish(site) {
  const { db, fs } = await initDb();
  const guests = site.guests || [];
  const rest = Object.assign({}, site);
  delete rest.guests;
  const siteJson = JSON.stringify(rest);
  if (siteJson.length > 900000) throw new Error('The website content is too large to publish. Remove some very large photos.');
  const show = !!site.settings.showGuestContacts;
  const publicGuests = guests.map((g) => { const c = Object.assign({}, g); if (!show) { delete c.phone; delete c.email; } return c; });
  const contacts = {};
  const keys = {};
  guests.forEach((g) => {
    if (g.phone || g.email) contacts[String(g.id)] = { phone: g.phone || '', email: g.email || '' };
    keys[normName(g.name)] = true;
  });
  const batch = fs.writeBatch(db);
  batch.set(fs.doc(db, 'public', 'site'), {
    json: siteJson, maxPartySize: Number(site.settings.maxPartySize) || 10, inviteOnly: !!site.settings.inviteOnly, updated: fs.serverTimestamp()
  });
  batch.set(fs.doc(db, 'public', 'guests'), { json: JSON.stringify(publicGuests), keys, updated: fs.serverTimestamp() });
  batch.set(fs.doc(db, 'private', 'contacts'), { json: JSON.stringify(contacts), updated: fs.serverTimestamp() });
  await batch.commit();
}

/* ---------- photos ---------- */

export async function savePhoto(dataUrl) {
  if (dataUrl.length > 900000) throw new Error('That photo is too large even after shrinking it. Try a smaller picture.');
  const { db, fs } = await initDb();
  const id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  await fs.setDoc(fs.doc(db, 'photos', id), { data: dataUrl, created: fs.serverTimestamp() });
  return { ref: 'photo:' + id, data: dataUrl };
}
export async function getPhoto(id) {
  const { db, fs } = await initDb();
  const snap = await fs.getDoc(fs.doc(db, 'photos', id));
  return snap.exists() ? snap.data().data : '';
}

/* ---------- admin login ---------- */

export async function isAdmin() {
  const { db, fs, auth } = await initAuth();
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) return false;
  try { return (await fs.getDoc(fs.doc(db, 'admins', user.uid))).exists(); } catch (e) { return false; }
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

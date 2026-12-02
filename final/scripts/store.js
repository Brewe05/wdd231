// Where data lives.
//  - "server" mode: server.js is running. Site content, replies and admin login are shared by everyone.
//  - "static" mode: plain hosting (e.g. GitHub Pages). Content comes from data/site.json; replies are
//    stored on each visitor's own device (as in the original site); the admin exports site.json to publish.
import { DEFAULT_SITE, normalizeSite, clone } from './defaults.js';
import { FIREBASE_ENABLED } from './firebase-config.js';

const fb = () => import('./fb.js'); // loaded only in firebase mode
let firebaseDown = false;
/** Gives up on a slow Firebase call so the page never hangs on "Loading…". */
const within = (promise, ms) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('Firebase did not answer in time')), ms))]);

export const KEYS = {
  rsvps: 'wdd231.wedding.rsvps',       // static mode: replies made on this device (original key)
  mine: 'wedding.myReplies',           // server mode: copies of this device's own replies
  visits: 'wdd231.wedding.visits',     // original key
  draft: 'wedding.admin.draft',
  token: 'wedding.admin.token',
  localAuth: 'wedding.admin.localAuth',
  localSession: 'wedding.admin.localSession'
};

let modePromise = null;
let serverStatus = null;

export function detectMode() {
  if (!modePromise) {
    modePromise = (async () => {
      if (FIREBASE_ENABLED) return 'firebase';
      if (/\.github\.io$/i.test(window.location.hostname)) return 'static'; // GitHub Pages never runs server.js
      try {
        const r = await fetch('api/status', { cache: 'no-store' });
        if (r.ok && (r.headers.get('content-type') || '').includes('json')) {
          const j = await r.json();
          if (j && j.server === true) { serverStatus = j; return 'server'; }
        }
      } catch (e) { /* no server */ }
      return 'static';
    })();
  }
  return modePromise;
}
export function getServerStatus() { return serverStatus; }

const readJson = (key, fallback) => {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch (e) { return fallback; }
};
const writeJson = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { console.error('Storage failed:', e); return false; }
};
export const newId = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID()
  : Date.now().toString(36) + Math.random().toString(36).slice(2));

/* ---------- Site content ---------- */

export async function loadPublishedSite() {
  const mode = await detectMode();
  if (mode === 'firebase') {
    try { const f = await within(fb().then((m) => m.loadPublic()), 5000); if (f) return normalizeSite(f); } catch (e) {
      firebaseDown = true; // skip further waiting on this page load
      console.warn('Firebase content unavailable, using data/site.json:', e);
    }
  }
  try {
    const r = await fetch(mode === 'server' ? 'api/site' : 'data/site.json', { cache: 'no-store' });
    if (r.ok) return normalizeSite(await r.json());
  } catch (e) { console.warn('Using built-in content:', e); }
  return normalizeSite(clone(DEFAULT_SITE));
}

export function readDraft() { return readJson(KEYS.draft, null); }
export function writeDraft(site) { return writeJson(KEYS.draft, site); }
export function clearDraft() { try { localStorage.removeItem(KEYS.draft); } catch (e) { /* ignore */ } }

/* ---------- Replies (RSVPs) ---------- */

function asList(v) { return Array.isArray(v) ? v : []; }

let rsvpCache = null;
/** Forgets the short in-memory copy of the replies. With hard=true the browser-saved copy goes too (after the editor changed something). */
export function forgetRsvpCache(hard) {
  rsvpCache = null;
  if (hard && FIREBASE_ENABLED) fb().then((m) => m.dropRsvpCache()).catch(() => {});
}

/** Every reply the public pages should count. */
export async function getAllRsvps() {
  const mode = await detectMode();
  if (mode === 'static') return asList(readJson(KEYS.rsvps, []));
  if (rsvpCache && Date.now() - rsvpCache.at < 5000) return rsvpCache.list;
  try {
    let list;
    if (mode === 'firebase') list = firebaseDown ? [] : asList(await within(fb().then((m) => m.listRsvps()), 5000));
    else { const r = await fetch('api/rsvps', { cache: 'no-store' }); list = r.ok ? asList(await r.json()) : []; }
    rsvpCache = { at: Date.now(), list };
    return list;
  } catch (e) { console.error('Replies could not be loaded:', e); return []; }
}

/** This device's own replies (used for "welcome back" and the confirmation page). */
export async function getMyReplies() {
  const mode = await detectMode();
  return asList(readJson(mode === 'static' ? KEYS.rsvps : KEYS.mine, []));
}

/** Returns { ok, error }. */
export async function submitRsvp(entry) {
  const mode = await detectMode();
  if (mode === 'static') {
    const all = asList(readJson(KEYS.rsvps, []));
    all.push(entry);
    return writeJson(KEYS.rsvps, all) ? { ok: true } : { ok: false, error: 'Your reply could not be saved on this device. Please try again.' };
  }
  if (mode === 'firebase') {
    try {
      await within(fb().then((m) => m.submitRsvp(entry)), 20000);
    } catch (e) {
      const denied = String(e.code || '').includes('permission-denied');
      return { ok: false, error: denied
        ? 'Your reply could not be accepted. Please check that your name matches your invitation, or contact the couple directly.'
        : 'We could not reach the website. Please check your connection and try again.' };
    }
    const mine = asList(readJson(KEYS.mine, []));
    mine.push(entry);
    writeJson(KEYS.mine, mine);
    forgetRsvpCache();
    return { ok: true, id: entry.id };
  }
  try {
    const r = await fetch('api/rsvps', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entry) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return { ok: false, error: j.error || 'Your reply could not be sent. Please try again.' };
    const mine = asList(readJson(KEYS.mine, []));
    mine.push(Object.assign({}, entry, { id: j.id || entry.id }));
    writeJson(KEYS.mine, mine);
    forgetRsvpCache();
    return { ok: true, id: j.id || entry.id };
  } catch (e) {
    return { ok: false, error: 'We could not reach the website. Please check your connection and try again.' };
  }
}

export function getVisits() { try { return Number(localStorage.getItem(KEYS.visits)) || 0; } catch (e) { return 0; } }
export function bumpVisits() {
  try { const n = getVisits() + 1; localStorage.setItem(KEYS.visits, String(n)); return n; } catch (e) { return 1; }
}

/* ---------- Admin ---------- */

const token = () => { try { return sessionStorage.getItem(KEYS.token) || ''; } catch (e) { return ''; } };

async function api(path, opts) {
  const o = Object.assign({ headers: {} }, opts || {});
  o.headers = Object.assign({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() }, o.headers);
  const r = await fetch('api/' + path, o);
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== 'login') { try { sessionStorage.removeItem(KEYS.token); } catch (e) { /* ignore */ } }
  if (!r.ok) { const err = new Error(j.error || ('Request failed (' + r.status + ')')); err.status = r.status; throw err; }
  return j;
}

// Static-mode password: a salted PBKDF2 hash kept in this browser only. It keeps the editor
// closed on a shared computer; it is not server security (static mode cannot change the live site).
async function pbkdf2(password, saltB64) {
  if (!window.crypto || !crypto.subtle) throw new Error('Open the editor over https:// or http://localhost to use the password.');
  const salt = Uint8Array.from(atob(saltB64), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' }, key, 256);
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}

export const admin = {
  async needsSetup() {
    const mode = await detectMode();
    if (mode === 'firebase') return false; // admin accounts are created in the Firebase console
    if (mode === 'server') return !!(serverStatus && serverStatus.needsSetup);
    return !readJson(KEYS.localAuth, null);
  },
  async canSetupHere() {
    const mode = await detectMode();
    return mode === 'static' || !!(serverStatus && serverStatus.setupAllowed);
  },
  async isLoggedIn() {
    const mode = await detectMode();
    if (mode === 'firebase') { try { return await (await fb()).isAdmin(); } catch (e) { return false; } }
    if (mode === 'server') {
      if (!token()) return false;
      try { await api('session'); return true; } catch (e) { return false; }
    }
    try { return sessionStorage.getItem(KEYS.localSession) === '1'; } catch (e) { return false; }
  },
  async setup(password) {
    if (String(password).length < 8) throw new Error('Use at least 8 characters.');
    const mode = await detectMode();
    if (mode === 'server') {
      const j = await api('setup', { method: 'POST', body: JSON.stringify({ password }) });
      sessionStorage.setItem(KEYS.token, j.token);
      serverStatus.needsSetup = false;
      return;
    }
    const salt = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
    writeJson(KEYS.localAuth, { salt, hash: await pbkdf2(password, salt) });
    sessionStorage.setItem(KEYS.localSession, '1');
  },
  async login(password, email) {
    const mode = await detectMode();
    if (mode === 'firebase') { await (await fb()).login(email, password); return; }
    if (mode === 'server') {
      const j = await api('login', { method: 'POST', body: JSON.stringify({ password }) });
      sessionStorage.setItem(KEYS.token, j.token);
      return;
    }
    const rec = readJson(KEYS.localAuth, null);
    if (!rec || (await pbkdf2(password, rec.salt)) !== rec.hash) throw new Error('That password is not right.');
    sessionStorage.setItem(KEYS.localSession, '1');
  },
  async resetPassword(email) { await (await fb()).resetPassword(email); },
  /** Admin accounts (Firebase mode only). */
  async currentAdmin() { return (await fb()).currentAdmin(); },
  async listAdmins() { return (await fb()).listAdmins(); },
  async addAdmin(email, password) { return (await fb()).addAdmin(email, password); },
  async removeAdmin(uid) { return (await fb()).removeAdmin(uid); },
  async logout() {
    const mode = await detectMode();
    if (mode === 'firebase') { try { await (await fb()).logout(); } catch (e) { /* ignore */ } }
    if (mode === 'server') { try { await api('logout', { method: 'POST' }); } catch (e) { /* ignore */ } }
    try { sessionStorage.removeItem(KEYS.token); sessionStorage.removeItem(KEYS.localSession); } catch (e) { /* ignore */ }
  },
  async changePassword(current, next) {
    if (String(next).length < 8) throw new Error('Use at least 8 characters for the new password.');
    const mode = await detectMode();
    if (mode === 'firebase') { await (await fb()).changePassword(current, next); return; }
    if (mode === 'server') { await api('password', { method: 'POST', body: JSON.stringify({ current, next }) }); return; }
    const rec = readJson(KEYS.localAuth, null);
    if (!rec || (await pbkdf2(current, rec.salt)) !== rec.hash) throw new Error('The current password is not right.');
    const salt = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
    writeJson(KEYS.localAuth, { salt, hash: await pbkdf2(next, salt) });
  },
  /** The full site including guests' contact details. */
  async loadSite() {
    const mode = await detectMode();
    if (mode === 'firebase') {
      const full = await (await fb()).loadAdmin();
      return full ? normalizeSite(full) : loadPublishedSite();
    }
    if (mode === 'server') return normalizeSite(await api('admin/site'));
    return loadPublishedSite();
  },
  /** Returns 'live' when the change is already public, or 'static' when site.json must be uploaded. */
  async publish(site) {
    const mode = await detectMode();
    if (mode === 'firebase') return (await (await fb()).publish(site)) ? 'live' : 'unchanged'; // nothing is written when nothing changed
    if (mode === 'server') { await api('site', { method: 'PUT', body: JSON.stringify(site) }); return 'live'; }
    return 'static';
  },
  async rsvps(force) {
    const mode = await detectMode();
    if (mode === 'firebase') return asList(await (await fb()).adminRsvps(force));
    if (mode === 'server') return asList(await api('admin/rsvps'));
    const list = asList(readJson(KEYS.rsvps, []));
    if (list.some((r) => !r.id)) { // replies saved by the original site had no id
      list.forEach((r) => { if (!r.id) r.id = newId(); });
      writeJson(KEYS.rsvps, list);
    }
    return list;
  },
  async deleteRsvp(id) {
    const mode = await detectMode();
    if (mode === 'firebase') { await (await fb()).deleteRsvp(id); forgetRsvpCache(); return; }
    if (mode === 'server') { await api('rsvps/' + encodeURIComponent(id), { method: 'DELETE' }); forgetRsvpCache(); return; }
    writeJson(KEYS.rsvps, asList(readJson(KEYS.rsvps, [])).filter((r) => String(r.id) !== String(id)));
  },
  /** Stores an uploaded photo. Firebase keeps it as its own document and the site refers to it as 'photo:ID'. */
  async savePhoto(dataUrl) {
    const mode = await detectMode();
    if (mode !== 'firebase') return dataUrl;
    const saved = await (await fb()).savePhoto(dataUrl);
    photoCache.set(saved.ref, saved.data);
    return saved.ref;
  }
};

/* ---------- uploaded photos (firebase mode) ---------- */

const photoCache = new Map();
/** Fetches every 'photo:ID' picture the site uses, so pages can show them straight away. */
export async function preloadPhotos(site) {
  const refs = new Set(JSON.stringify(site).match(/photo:[A-Za-z0-9_-]+/g) || []);
  const missing = [...refs].filter((r) => !photoCache.has(r));
  if (!missing.length) return;
  try {
    const f = await within(fb(), 6000);
    await within(Promise.all(missing.map(async (ref) => {
      try { photoCache.set(ref, await f.getPhoto(ref.slice(6))); } catch (e) { console.warn('Photo not loaded:', ref, e); photoCache.set(ref, ''); }
    })), 8000);
  } catch (e) { console.warn('Photos unavailable:', e); }
}
/** The address to show for a picture: normal paths and data: URLs pass through. */
export function photoSrc(src) {
  const s = String(src || '');
  return s.startsWith('photo:') ? (photoCache.get(s) || '') : s;
}

// Wedding website server. No packages needed: run `node server.js` (Node 18+).
// Serves the site, stores content/replies in ./data, and handles the admin login.
//   PORT=8080  HOST=127.0.0.1  ADMIN_PASSWORD=...  (ADMIN_PASSWORD only sets the first password)
import http from 'node:http';
import { promises as fs, existsSync } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { normalizeSite, clone, DEFAULT_SITE } from './scripts/defaults.js';
import { mergeGuests, checkRsvp } from './scripts/core.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.join(ROOT, 'data');
const FILES = { site: path.join(DATA, 'site.json'), rsvps: path.join(DATA, 'rsvps.json'), admin: path.join(DATA, 'admin.json') };
const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '127.0.0.1';
const SESSION_MS = 12 * 60 * 60 * 1000;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8'
};
// Never served as files: the data folder (guest contacts, replies, password hash) and server code.
const BLOCKED = [/^\/data\//i, /^\/server\.js$/i, /^\/package(-lock)?\.json$/i, /\/\./];

/* ---------- storage ---------- */

async function readJson(file, fallback) {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch (e) { return fallback; }
}
let writeChain = Promise.resolve();
function writeJson(file, value) { // serialised + atomic (write temp file, then rename)
  writeChain = writeChain.then(async () => {
    await fs.mkdir(DATA, { recursive: true });
    const tmp = file + '.' + process.pid + '.tmp';
    await fs.writeFile(tmp, JSON.stringify(value, null, 2));
    await fs.rename(tmp, file);
  });
  return writeChain;
}
const loadSite = async () => normalizeSite(await readJson(FILES.site, clone(DEFAULT_SITE)));
const loadRsvps = async () => { const r = await readJson(FILES.rsvps, []); return Array.isArray(r) ? r : []; };

/* ---------- passwords & sessions ---------- */

const scrypt = (pw, salt) => new Promise((res, rej) => crypto.scrypt(pw, salt, 64, (e, k) => (e ? rej(e) : res(k))));
async function makeHash(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return { salt, hash: (await scrypt(pw, salt)).toString('hex') };
}
async function checkPassword(pw) {
  const rec = await readJson(FILES.admin, null);
  if (!rec || !rec.salt || !rec.hash) return false;
  const a = await scrypt(String(pw), rec.salt);
  const b = Buffer.from(rec.hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const sessions = new Map();
function newSession() {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, Date.now() + SESSION_MS);
  return token;
}
function authed(req) {
  const m = /^Bearer (\w+)$/.exec(req.headers.authorization || '');
  if (!m) return false;
  const exp = sessions.get(m[1]);
  if (!exp || exp < Date.now()) { sessions.delete(m[1]); return false; }
  return true;
}
const failures = new Map(); // ip -> { count, until }
function lockedOut(ip) { const f = failures.get(ip); return f && f.until > Date.now(); }
function noteFailure(ip) {
  const f = failures.get(ip) || { count: 0, until: 0 };
  f.count += 1;
  if (f.count >= 5) { f.until = Date.now() + 10 * 60 * 1000; f.count = 0; }
  failures.set(ip, f);
}
const rsvpHits = new Map(); // ip -> timestamps (simple flood guard)
function tooManyRsvps(ip) {
  const now = Date.now();
  const list = (rsvpHits.get(ip) || []).filter((t) => now - t < 60 * 60 * 1000);
  list.push(now);
  rsvpHits.set(ip, list);
  return list.length > 30;
}
const isLocal = (req) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);

/* ---------- helpers ---------- */

function send(res, status, body, type) {
  const data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': type || 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(data);
}
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(Object.assign(new Error('Too large'), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); }
      catch (e) { reject(Object.assign(new Error('Invalid JSON'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}
/** What visitors may see: guests' phone/email only if the couple chose to show them. */
function publicSite(site) {
  const s = clone(site);
  if (!s.settings.showGuestContacts) s.guests = s.guests.map(({ phone, email, ...rest }) => rest);
  return s;
}
const publicRsvp = (r) => ({ id: r.id, name: r.name, relationship: r.relationship, attending: r.attending, partySize: r.partySize, reason: r.reason, submitted: r.submitted });

/* ---------- API ---------- */

async function handleApi(req, res, route) {
  const ip = req.socket.remoteAddress;
  const method = req.method;
  const needsSetup = !existsSync(FILES.admin);

  if (route === 'status' && method === 'GET') {
    return send(res, 200, { server: true, needsSetup, setupAllowed: needsSetup && isLocal(req) });
  }
  if (route === 'setup' && method === 'POST') {
    if (!needsSetup) return send(res, 409, { error: 'An admin password already exists. Please log in.' });
    if (!isLocal(req)) return send(res, 403, { error: 'For safety, create the first password on the computer running the server (http://localhost), or start the server with ADMIN_PASSWORD set.' });
    const { password } = await readBody(req, 10_000);
    if (typeof password !== 'string' || password.length < 8) return send(res, 400, { error: 'Use at least 8 characters.' });
    await writeJson(FILES.admin, await makeHash(password));
    return send(res, 200, { token: newSession() });
  }
  if (route === 'login' && method === 'POST') {
    if (lockedOut(ip)) return send(res, 429, { error: 'Too many wrong passwords. Please wait 10 minutes and try again.' });
    const { password } = await readBody(req, 10_000);
    if (needsSetup) return send(res, 409, { error: 'No admin password has been created yet.' });
    if (!(await checkPassword(password))) { noteFailure(ip); return send(res, 401, { error: 'That password is not right.' }); }
    failures.delete(ip);
    return send(res, 200, { token: newSession() });
  }
  if (route === 'site' && method === 'GET') return send(res, 200, publicSite(await loadSite()));
  if (route === 'rsvps' && method === 'GET') return send(res, 200, (await loadRsvps()).map(publicRsvp));
  if (route === 'rsvps' && method === 'POST') {
    if (tooManyRsvps(ip)) return send(res, 429, { error: 'Too many replies from this connection. Please try again later.' });
    const b = await readBody(req, 20_000);
    const entry = {
      id: crypto.randomUUID(),
      name: String(b.name || '').trim().replace(/\s+/g, ' ').slice(0, 100),
      email: String(b.email || '').trim().slice(0, 200),
      phone: String(b.phone || '').trim().slice(0, 40),
      relationship: String(b.relationship || ''),
      attending: b.attending === 'yes' ? 'yes' : b.attending === 'no' ? 'no' : '',
      partySize: b.attending === 'yes' ? Math.max(1, Math.floor(Number(b.partySize)) || 1) : 0,
      reason: String(b.reason || '').trim().slice(0, 1000),
      members: b.attending === 'yes' && Array.isArray(b.members) ? b.members.slice(0, 49).map((m) => ({
        name: String((m && m.name) || '').trim().replace(/\s+/g, ' ').slice(0, 100), email: String((m && m.email) || '').trim().slice(0, 200),
        phone: String((m && m.phone) || '').trim().slice(0, 40), relationship: String((m && m.relationship) || '') })) : [],
      submitted: new Date().toISOString()
    };
    const site = await loadSite();
    const rsvps = await loadRsvps();
    const problem = checkRsvp(entry, site, mergeGuests(site.guests, rsvps));
    if (problem) return send(res, 409, { error: problem });
    rsvps.push(entry);
    await writeJson(FILES.rsvps, rsvps);
    return send(res, 201, { id: entry.id });
  }

  // Everything below needs an admin login.
  if (!authed(req)) return send(res, 401, { error: 'Please log in again.' });

  if (route === 'session' && method === 'GET') return send(res, 200, { ok: true });
  if (route === 'logout' && method === 'POST') {
    sessions.delete((req.headers.authorization || '').slice(7));
    return send(res, 200, { ok: true });
  }
  if (route === 'password' && method === 'POST') {
    const { current, next } = await readBody(req, 10_000);
    if (!(await checkPassword(current))) return send(res, 401, { error: 'The current password is not right.' });
    if (typeof next !== 'string' || next.length < 8) return send(res, 400, { error: 'Use at least 8 characters for the new password.' });
    await writeJson(FILES.admin, await makeHash(next));
    return send(res, 200, { ok: true });
  }
  if (route === 'admin/site' && method === 'GET') return send(res, 200, await loadSite());
  if (route === 'site' && method === 'PUT') {
    const body = await readBody(req, 40 * 1024 * 1024); // uploaded photos are stored inside the site file
    if (!body || typeof body !== 'object' || !body.pages || !body.settings) return send(res, 400, { error: 'That does not look like website content.' });
    await writeJson(FILES.site, normalizeSite(body));
    return send(res, 200, { ok: true });
  }
  if (route === 'admin/rsvps' && method === 'GET') return send(res, 200, await loadRsvps());
  const del = /^rsvps\/([\w-]+)$/.exec(route);
  if (del && method === 'DELETE') {
    const rsvps = await loadRsvps();
    const left = rsvps.filter((r) => String(r.id) !== del[1]);
    if (left.length === rsvps.length) return send(res, 404, { error: 'That reply was not found.' });
    await writeJson(FILES.rsvps, left);
    return send(res, 200, { ok: true });
  }
  return send(res, 404, { error: 'Not found' });
}

/* ---------- static files ---------- */

async function serveFile(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  if (BLOCKED.some((re) => re.test(rel))) return send(res, 404, 'Not found', 'text/plain');
  const file = path.normalize(path.join(ROOT, rel));
  if (!file.startsWith(ROOT + path.sep)) return send(res, 403, 'Forbidden', 'text/plain');
  try {
    const stat = await fs.stat(file);
    if (!stat.isFile()) throw new Error('not a file');
    const type = MIME[path.extname(file).toLowerCase()];
    if (!type) return send(res, 404, 'Not found', 'text/plain');
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': stat.size, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    if (req.method === 'HEAD') return res.end();
    (await fs.open(file)).createReadStream().pipe(res);
  } catch (e) {
    send(res, 404, 'Not found', 'text/plain');
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url.pathname.slice(5).replace(/\/+$/, ''));
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed', 'text/plain');
    return await serveFile(req, res, url.pathname);
  } catch (e) {
    if (!res.headersSent) send(res, e.status || 500, { error: e.status ? e.message : 'Server error' });
    if (!e.status) console.error(e);
  }
});

(async () => {
  if (!existsSync(FILES.admin) && process.env.ADMIN_PASSWORD) {
    if (process.env.ADMIN_PASSWORD.length < 8) { console.error('ADMIN_PASSWORD must be at least 8 characters.'); process.exit(1); }
    await writeJson(FILES.admin, await makeHash(process.env.ADMIN_PASSWORD));
    console.log('Admin password created from ADMIN_PASSWORD.');
  }
  server.listen(PORT, HOST, () => {
    console.log(`Wedding website: http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}/`);
    console.log(`Admin editor:    http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}/admin.html`);
  });
})();

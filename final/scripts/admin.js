// Admin editor: login, drag-and-drop page building, colours, guest list and live preview.
import {
  SECTION_TYPES, SETTINGS_GROUPS, COLOR_FIELDS, THEME_PRESETS, FONT_CHOICES, IMAGE_LIBRARY,
  DEFAULT_SITE, DEFAULT_THEME, TOKEN_HELP, CORE_PAGES, pageHref, normalizeSite, clone
} from './defaults.js';
import { REL_LABELS, mergeGuests, buildPlan, seatsNeeded, normName, seatSentence } from './core.js';
import { detectMode, admin, readDraft, writeDraft, newId, photoSrc, preloadPhotos } from './store.js';

const $ = (s, c) => (c || document).querySelector(s);
const $$ = (s, c) => Array.from((c || document).querySelectorAll(s));

/** Small DOM builder: h('div', {class:'x', onclick:fn}, child, 'text'). */
function h(tag, props, ...children) {
  const el = document.createElement(tag);
  let value;
  Object.entries(props || {}).forEach(([k, v]) => {
    if (v == null || v === false) return;
    if (k === 'class') el.className = v;
    else if (k === 'value') value = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'open') el[k] = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  });
  children.flat(Infinity).forEach((c) => {
    if (c == null || c === false) return;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  });
  if (value !== undefined) el.value = value;
  return el;
}

const PAGE_NAMES = { index: 'Home (RSVP)', story: 'Our Story', details: 'Details & Seating', confirm: 'Thank-you page (after RSVP)' };
const pageName = (key) => PAGE_NAMES[key] || ((S.site.nav.find((n) => n.page === key) || {}).label) || S.site.pages[key].title || key;

const S = {
  mode: 'static', site: null, publishedJson: '', page: 'index', view: 'pages', open: null, device: 'desktop',
  undo: [], redo: [], lastKey: null, lastAt: 0, rsvps: [], rsvpError: '', admins: [], me: null, adminsError: '', guestQuery: '', guestRel: 'all', editingGuest: null
};
const openItems = new WeakSet();
let uid = 0;

/* ---------- toasts & dialogs ---------- */

function toast(message, opts) {
  const o = opts || {};
  const el = h('div', { class: 'toast' + (o.bad ? ' toast--bad' : ''), role: 'status' }, h('span', null, message),
    o.action ? h('button', { type: 'button', onclick: () => { o.action.fn(); el.remove(); } }, o.action.label) : null);
  $('#toasts').append(el);
  setTimeout(() => el.remove(), o.ms || (o.action ? 7000 : 3500));
}

/** Resolves to true/false, or to the typed text when opts.input is given (null when cancelled). */
function ask(opts) {
  const dlg = $('#dialog');
  $('#dialog-title').textContent = opts.title;
  const body = $('#dialog-body');
  body.replaceChildren();
  if (opts.body) body.append(typeof opts.body === 'string' ? h('p', null, opts.body) : opts.body);
  let input = null;
  if (opts.input) {
    input = h('input', { class: 'input', type: 'text', value: opts.input.value || '', placeholder: opts.input.placeholder || '', 'aria-label': opts.title });
    body.append(input);
  }
  const ok = $('#dialog-ok');
  ok.textContent = opts.ok || 'OK';
  ok.className = 'btn ' + (opts.danger ? 'btn--danger-solid' : 'btn--primary');
  $('#dialog-cancel').hidden = opts.cancel === false;
  dlg.returnValue = '';
  return new Promise((resolve) => {
    dlg.addEventListener('close', function done() {
      dlg.removeEventListener('close', done);
      const yes = dlg.returnValue === 'ok';
      resolve(input ? (yes ? input.value.trim() : null) : yes);
    });
    dlg.showModal();
    if (input) { input.focus(); input.select(); }
  });
}

/* ---------- login ---------- */

async function boot() {
  S.mode = await detectMode();
  if (await admin.isLoggedIn()) return startApp();
  showLogin();
}

async function showLogin() {
  $('#login').hidden = false;
  $('#app').hidden = true;
  const setup = await admin.needsSetup();
  const canSetup = await admin.canSetupHere();
  const form = $('#login-form');
  const err = $('#login-error');
  $('#login-mode').textContent = S.mode === 'firebase'
    ? 'Log in with the admin email and password. Changes you publish go live for every visitor.'
    : S.mode === 'server'
    ? 'Changes you publish go live for every visitor.'
    : 'Local mode (static hosting): your edits are saved in this browser. “Publish” downloads site.json for you to upload. Run server.js to edit the live site directly.';
  if (S.mode === 'firebase') {
    $('#email-wrap').hidden = false;
    $('#login-email').required = true;
    $('#login-password').autocomplete = 'current-password';
    $('#forgot').hidden = false;
    $('#forgot').onclick = async () => {
      err.hidden = true;
      const email = $('#login-email').value.trim();
      if (!email) { err.hidden = false; err.textContent = 'Type your admin email above first, then press “Forgot password?”.'; return; }
      try { await admin.resetPassword(email); toast('If that account exists, a reset email is on its way.'); } catch (ex) { err.hidden = false; err.textContent = ex.message; }
    };
    $('#login-email').focus();
  }
  if (setup) {
    $('#login-title').textContent = 'Create your admin password';
    $('#login-lead').textContent = 'This password protects the editor. Use at least 8 characters.';
    $('#confirm-wrap').hidden = false;
    $('#login-confirm').required = true;
    $('#login-password').autocomplete = 'new-password';
    $('#login-button').textContent = 'Create password and start editing';
    if (!canSetup) {
      err.hidden = false;
      err.textContent = 'For safety, the first password must be created on the computer that runs the server (open http://localhost:8080/admin.html there), or by starting the server with ADMIN_PASSWORD set.';
      $('#login-button').disabled = true;
    }
  }
  form.onsubmit = async (e) => {
    e.preventDefault();
    err.hidden = true;
    const pw = $('#login-password').value;
    const btn = $('#login-button');
    btn.disabled = true;
    try {
      if (setup) {
        if (pw !== $('#login-confirm').value) throw new Error('The two passwords do not match.');
        await admin.setup(pw);
      } else {
        await admin.login(pw, $('#login-email').value);
      }
      $('#login').hidden = true;
      startApp();
    } catch (ex) {
      err.hidden = false;
      err.textContent = ex.message;
      btn.disabled = false;
    }
  };
  if (S.mode !== 'firebase') $('#login-password').focus();
}

/* ---------- editor start ---------- */

async function startApp() {
  let published;
  try { published = await admin.loadSite(); } catch (e) {
    if (e.status === 401) { await admin.logout(); return showLogin(); }
    published = normalizeSite(clone(DEFAULT_SITE));
    toast('Could not load the saved website: ' + e.message, { bad: true });
  }
  S.publishedJson = JSON.stringify(published);
  const draft = readDraft();
  S.site = draft ? normalizeSite(draft) : published;
  if (draft && JSON.stringify(S.site) !== S.publishedJson) {
    toast('Your unpublished changes were restored.', { action: { label: 'Discard them', fn: discard } });
  }
  writeDraft(S.site);
  $('#app').hidden = false;
  const badge = $('#mode-badge');
  badge.textContent = S.mode === 'firebase' ? 'Firebase' : S.mode === 'server' ? 'Live server' : 'Local mode';
  badge.classList.toggle('is-local', S.mode === 'static');
  badge.title = S.mode === 'static' ? 'Static hosting: Publish downloads site.json to upload.' : 'Publishing updates the live website.';
  wireChrome();
  renderPanel();
  loadPreview(true);
  updateStatus();
  loadRsvps();
}

function wireChrome() {
  $$('#tabs button').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
  $('#undo').addEventListener('click', undo);
  $('#redo').addEventListener('click', redo);
  $('#publish').addEventListener('click', publish);
  $('#discard').addEventListener('click', async () => {
    if (await ask({ title: 'Discard all unpublished changes?', body: 'The editor goes back to the version that is currently published. You can still undo this.', ok: 'Discard', danger: true })) discard();
  });
  $('#logout').addEventListener('click', async () => { await admin.logout(); window.location.reload(); });
  $$('.seg button').forEach((b) => b.addEventListener('click', () => {
    S.device = b.dataset.device;
    $$('.seg button').forEach((x) => x.classList.toggle('is-active', x === b));
    fitPreview();
  }));
  $('#reload-preview').addEventListener('click', () => loadPreview(true));
  $('#open-preview').addEventListener('click', () => {
    writeDraft(S.site);
    window.open(previewSrc(), 'wedding-preview');
  });
  $$('.mobile-switch button').forEach((b) => b.addEventListener('click', () => {
    $('#workspace').dataset.pane = b.dataset.pane;
    $$('.mobile-switch button').forEach((x) => x.classList.toggle('is-active', x === b));
    fitPreview();
  }));
  new ResizeObserver(fitPreview).observe($('#stage'));
  window.addEventListener('message', onPreviewMessage);
  document.addEventListener('keydown', (e) => {
    const typing = e.target.closest('input, textarea, select, [contenteditable]');
    if (!(e.ctrlKey || e.metaKey) || typing) return;
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
    else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redo(); }
  });
  window.addEventListener('beforeunload', () => writeDraft(S.site));
}

function setView(view) {
  S.view = view;
  if (view === 'guests' && !S.site.pages.details) S.page = 'index';
  if (view === 'guests' && S.site.pages.details && S.page !== 'details') { S.page = 'details'; loadPreview(); }
  if (view === 'guests') loadRsvps();
  if (view === 'settings') loadAdmins();
  renderPanel();
}

/* ---------- changes, undo, draft, status ---------- */

function change(fn, opts) {
  const o = opts || {};
  const now = Date.now();
  if (!(o.key && o.key === S.lastKey && now - S.lastAt < 1500)) {
    S.undo.push(JSON.stringify(S.site));
    if (S.undo.length > 100) S.undo.shift();
    S.redo = [];
  }
  S.lastKey = o.key || null;
  S.lastAt = now;
  fn(S.site);
  afterChange(o.rerender !== false);
}

function afterChange(rerender) {
  if (!S.site.pages[S.page]) { S.page = 'index'; loadPreview(); }
  if (rerender) renderPanel();
  sendPreviewSoon();
  saveSoon();
}

function undo() {
  if (!S.undo.length) return;
  S.redo.push(JSON.stringify(S.site));
  S.site = JSON.parse(S.undo.pop());
  S.lastKey = null;
  afterChange(true);
}
function redo() {
  if (!S.redo.length) return;
  S.undo.push(JSON.stringify(S.site));
  S.site = JSON.parse(S.redo.pop());
  S.lastKey = null;
  afterChange(true);
}
function discard() {
  change((site) => { Object.assign(site, JSON.parse(S.publishedJson)); });
  toast('Changes discarded. Use Undo to bring them back.');
}

let saveTimer = 0;
let warnedQuota = false;
function saveSoon() {
  clearTimeout(saveTimer);
  updateButtons();
  saveTimer = setTimeout(() => {
    if (!writeDraft(S.site) && !warnedQuota) {
      warnedQuota = true;
      toast('Your browser could not autosave the draft (photos may be too large). Publish soon so nothing is lost.', { bad: true, ms: 8000 });
    }
    updateStatus();
  }, 350);
}
function updateButtons() {
  $('#undo').disabled = !S.undo.length;
  $('#redo').disabled = !S.redo.length;
}
function updateStatus() {
  const dirty = JSON.stringify(S.site) !== S.publishedJson;
  const st = $('#status');
  st.textContent = dirty
    ? (S.mode !== 'static' ? '● Unpublished changes' : '● Changes not exported yet')
    : (S.mode !== 'static' ? '✓ Everything is published' : '✓ Matches the last export');
  st.classList.toggle('is-dirty', dirty);
  $('#discard').disabled = !dirty;
  updateButtons();
}

async function publish() {
  const btn = $('#publish');
  btn.disabled = true;
  try {
    const where = await admin.publish(S.site);
    S.publishedJson = JSON.stringify(S.site);
    if (where === 'live') {
      toast('Published! Your changes are now live.');
    } else {
      download('site.json', JSON.stringify(S.site, null, 2), 'application/json');
      await ask({ title: 'site.json downloaded', cancel: false, ok: 'Got it', body: h('div', null,
        h('p', null, 'This website is on static hosting (such as GitHub Pages), which cannot save changes by itself. To make your changes live:'),
        h('ol', null, h('li', null, 'Replace ', h('code', null, 'data/site.json'), ' in the website folder with the file that was just downloaded.'),
          h('li', null, 'Commit and push (or upload) the folder to your host.')),
        h('p', null, 'Tip: run ', h('code', null, 'node server.js'), ' instead, and Publish updates the live site straight away.')) });
    }
  } catch (e) {
    if (e.status === 401) { toast('Your login expired. Please log in again — your changes are saved.', { bad: true }); setTimeout(() => window.location.reload(), 1800); }
    else toast('Publishing failed: ' + e.message, { bad: true, ms: 7000 });
  } finally {
    btn.disabled = false;
    updateStatus();
  }
}

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ---------- preview ---------- */

const frame = () => $('#frame');
function previewSrc() {
  const href = pageHref(S.page);
  return href + (href.includes('?') ? '&' : '?') + 'preview=1';
}
function loadPreview(force) {
  writeDraft(S.site);
  const src = previewSrc();
  const f = frame();
  if (force || f.dataset.src !== src) { f.dataset.src = src; f.src = src; }
  $('#preview-page').textContent = pageName(S.page);
  fitPreview();
}
let previewTimer = 0;
function sendPreviewSoon(extra) {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => sendPreview(extra), 120);
}
function sendPreview(extra) {
  const w = frame().contentWindow;
  if (w) w.postMessage(Object.assign({ type: 'site', site: S.site }, extra || {}), window.location.origin);
}
function selectInPreview(id) {
  const w = frame().contentWindow;
  if (w) w.postMessage({ type: 'select', id }, window.location.origin);
}
function onPreviewMessage(e) {
  if (e.origin !== window.location.origin || e.source !== frame().contentWindow || !e.data) return;
  const msg = e.data;
  if (msg.type === 'ready') {
    sendPreview();
    if (S.open && S.view === 'pages') setTimeout(() => selectInPreview(S.open), 200);
  } else if (msg.type === 'selected') {
    S.view = 'pages';
    S.open = msg.id;
    renderPanel();
    const card = $(`.sec[data-id="${CSS.escape(msg.id)}"]`);
    if (card) card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } else if (msg.type === 'navigate' && S.site.pages[msg.page]) {
    S.page = msg.page;
    S.open = null;
    if (S.view !== 'pages') S.view = 'pages';
    renderPanel();
    loadPreview();
  }
}
const DEVICES = { desktop: 1280, tablet: 820, mobile: 390 };
function fitPreview() {
  const stage = $('#stage');
  const f = frame();
  const w = stage.clientWidth;
  const hgt = stage.clientHeight;
  if (!w || !hgt) return;
  const device = DEVICES[S.device];
  const scale = Math.min(1, (w - (S.device === 'desktop' ? 0 : 32)) / device);
  const width = S.device === 'desktop' && w >= device ? w : device;
  f.style.width = width + 'px';
  f.style.height = (S.device === 'desktop' ? hgt / scale : Math.min(hgt / scale, 2000)) + 'px';
  f.style.transform = `translateX(-50%) scale(${scale})`;
  f.style.top = S.device === 'desktop' ? '0' : '16px';
  if (S.device !== 'desktop') f.style.height = ((hgt - 32) / scale) + 'px';
}

/* ---------- drag & drop ---------- */

let drag = null; // { kind:'move', container, from } | { kind:'new', type }

function clearDropMarks() {
  $$('.drop-before, .drop-after').forEach((el) => el.classList.remove('drop-before', 'drop-after'));
  $$('.sections.is-target').forEach((el) => el.classList.remove('is-target'));
}
function dropIndex(container, y) {
  const items = Array.from(container.children).filter((c) => c.dataset.idx != null);
  for (let i = 0; i < items.length; i += 1) {
    const r = items[i].getBoundingClientRect();
    if (y < r.top + r.height / 2) return i;
  }
  return items.length;
}
function markDrop(container, idx) {
  clearDropMarks();
  const items = Array.from(container.children).filter((c) => c.dataset.idx != null);
  if (!items.length) { container.classList.add('is-target'); return; }
  if (idx < items.length) items[idx].classList.add('drop-before'); else items[items.length - 1].classList.add('drop-after');
}

/** Lets the children of `container` (each with data-idx and a .handle) be dragged into a new order. */
function sortable(container, onMove, onNew) {
  container.addEventListener('dragover', (e) => {
    if (!drag) return;
    if (drag.kind === 'move' && drag.container !== container) return;
    if (drag.kind === 'new' && !onNew) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = drag.kind === 'new' ? 'copy' : 'move';
    markDrop(container, dropIndex(container, e.clientY));
  });
  container.addEventListener('dragleave', (e) => { if (!container.contains(e.relatedTarget)) clearDropMarks(); });
  container.addEventListener('drop', (e) => {
    if (!drag) return;
    if (drag.kind === 'move' && drag.container !== container) return;
    if (drag.kind === 'new' && !onNew) return;
    e.preventDefault();
    e.stopPropagation();
    const d = drag;
    const to = dropIndex(container, e.clientY);
    drag = null;
    clearDropMarks();
    if (d.kind === 'new') onNew(d.type, to);
    else if (to !== d.from && to !== d.from + 1) onMove(d.from, to > d.from ? to - 1 : to);
  });
}
function draggableItem(li, container, idx) {
  li.dataset.idx = idx;
  const handle = $('.handle', li);
  handle.addEventListener('pointerdown', () => { li.draggable = true; });
  handle.addEventListener('pointerup', () => { li.draggable = false; });
  li.addEventListener('dragstart', (e) => {
    if (e.target !== li) return;
    drag = { kind: 'move', container, from: idx };
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', 'move');
    requestAnimationFrame(() => li.classList.add('dragging'));
  });
  li.addEventListener('dragend', (e) => {
    if (e.target !== li) return;
    li.draggable = false;
    li.classList.remove('dragging');
    drag = null;
    clearDropMarks();
  });
}
const moveIn = (arr, from, to) => arr.splice(to, 0, arr.splice(from, 1)[0]);
const handle = () => h('span', { class: 'handle', title: 'Drag to move', 'aria-hidden': 'true' }, '⠿');

/* ---------- generic fields ---------- */

function fieldEl(def, obj) {
  const key = 'f' + (++uid);
  const set = (v, rerender) => change(() => { obj[def.key] = v; }, { key, rerender: !!rerender });
  const label = (control, extra) => h('label', { class: 'f' }, h('span', null, def.label), control, extra || null);
  switch (def.kind) {
    case 'textarea': {
      const ta = h('textarea', { rows: Math.min(10, Math.max(3, String(obj[def.key] || '').split('\n').length + 1)), value: obj[def.key] || '' });
      ta.addEventListener('input', () => set(ta.value));
      return label(ta);
    }
    case 'bool': {
      const cb = h('input', { type: 'checkbox', checked: !!obj[def.key] });
      cb.addEventListener('change', () => set(cb.checked, true));
      return h('label', { class: 'check' }, cb, def.label);
    }
    case 'select': {
      const sel = h('select', { value: obj[def.key] }, def.options.map(([v, l]) => h('option', { value: v }, l)));
      sel.value = obj[def.key];
      sel.addEventListener('change', () => set(sel.value, true));
      return label(sel);
    }
    case 'number': {
      const inp = h('input', { type: 'number', min: def.min, max: def.max, step: def.step || 1, value: obj[def.key] });
      inp.addEventListener('input', () => {
        const n = Math.floor(Number(inp.value));
        if (Number.isFinite(n) && n >= (def.min || 0) && n <= (def.max || 1e9)) set(n);
      });
      inp.addEventListener('change', () => { inp.value = obj[def.key]; });
      return label(inp);
    }
    case 'datetime': {
      const inp = h('input', { type: 'datetime-local', value: String(obj[def.key] || '').slice(0, 16) });
      inp.addEventListener('change', () => { if (inp.value) set(inp.value.slice(0, 16)); });
      return label(inp);
    }
    case 'image': return imageField(def, obj);
    case 'list': return listField(def, obj);
    default: {
      const inp = h('input', { type: 'text', value: obj[def.key] == null ? '' : obj[def.key], maxlength: def.maxlength });
      inp.addEventListener('input', () => set(inp.value));
      return label(inp);
    }
  }
}

// Every uploaded picture (JPG, PNG, GIF, SVG, WebP, ...) is resized and saved as WebP:
// at most 1600 px on the longest side, shrunk further until it is about 300 KB or less.
const IMAGE_MAX_SIDE = 1600;
const IMAGE_TARGET_BYTES = 300 * 1024;
async function imageToDataUrl(file) {
  if (!file.type.startsWith('image/')) throw new Error('That file is not a picture.');
  if (file.size > 40e6) throw new Error('That picture file is too large (40 MB at most).');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('The picture could not be read.')); i.src = url; });
    const w = img.naturalWidth || 1200; // SVGs without a size
    const hgt = img.naturalHeight || 800;
    let out = '';
    for (const [maxSide, quality] of [[IMAGE_MAX_SIDE, 0.8], [IMAGE_MAX_SIDE, 0.7], [1400, 0.65], [1200, 0.6], [1000, 0.55], [800, 0.5], [640, 0.45]]) {
      const scale = Math.min(1, maxSide / Math.max(w, hgt));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w * scale));
      c.height = Math.max(1, Math.round(hgt * scale));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      out = c.toDataURL('image/webp', quality);
      if (!out.startsWith('data:image/webp')) throw new Error('This browser cannot create WebP pictures. Please use Chrome, Edge or Firefox to upload photos.');
      if ((out.length - out.indexOf(',') - 1) * 0.75 <= IMAGE_TARGET_BYTES) break;
    }
    if (out.length > 800000) throw new Error('That picture is still too large after shrinking it. Please choose a simpler or smaller picture.');
    return out;
  } finally { URL.revokeObjectURL(url); }
}

function imageField(def, obj) {
  const thumb = h('img', { src: photoSrc(obj[def.key]), alt: '' });
  if (String(obj[def.key] || '').startsWith('photo:')) preloadPhotos(obj).then(() => { thumb.src = photoSrc(obj[def.key]); });
  const set = (v) => { change(() => { obj[def.key] = v; }); };
  const lib = h('select', { 'aria-label': 'Choose a photo' },
    h('option', { value: '' }, obj[def.key] && /^(data:|photo:)/.test(obj[def.key]) ? 'Uploaded photo' : 'Choose from your photos…'),
    IMAGE_LIBRARY.map((src) => h('option', { value: src, selected: src === obj[def.key] }, src.replace('images/', ''))));
  lib.addEventListener('change', () => { if (lib.value) set(lib.value); });
  const handleFile = async (file) => {
    if (!file) return;
    try { set(await admin.savePhoto(await imageToDataUrl(file))); toast('Photo added.'); } catch (e) { toast(e.message, { bad: true }); }
  };
  const file = h('input', { type: 'file', accept: 'image/*', 'aria-label': 'Upload a photo' });
  file.addEventListener('change', () => handleFile(file.files[0]));
  const box = h('div', { class: 'img-field' }, thumb, h('div', null,
    h('span', { class: 'f' }, h('span', null, def.label)), lib,
    h('div', { class: 'row' }, h('span', { class: 'btn btn--small upload' }, '⬆ Upload…', file), h('span', { class: 'tip' }, 'or drag a photo file here'))));
  box.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); box.classList.add('is-over'); } });
  box.addEventListener('dragleave', () => box.classList.remove('is-over'));
  box.addEventListener('drop', (e) => {
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    box.classList.remove('is-over');
    handleFile(e.dataTransfer.files[0]);
  });
  return box;
}

function itemSummary(item, def) {
  const first = def.itemFields.find((f) => f.kind === 'text' || f.kind === 'textarea');
  const val = item[first.key] || item.title || item.label || '';
  return String(val).replace(/[*[\]]/g, '').slice(0, 60) || '(empty)';
}

function listField(def, obj) {
  if (!Array.isArray(obj[def.key])) obj[def.key] = [];
  const arr = obj[def.key];
  const ol = h('ol', { class: 'items' });
  arr.forEach((item, i) => {
    const open = openItems.has(item);
    const body = h('div', { class: 'item__body', hidden: !open }, def.itemFields.map((f) => fieldEl(f, item)));
    const li = h('li', { class: 'item' },
      h('div', { class: 'item__head' }, handle(),
        h('button', { type: 'button', class: 'item__title', 'aria-expanded': String(open), onclick: (e) => {
          const nowOpen = body.hidden;
          body.hidden = !nowOpen;
          e.currentTarget.setAttribute('aria-expanded', String(nowOpen));
          if (nowOpen) openItems.add(item); else openItems.delete(item);
        } }, `${def.itemLabel} ${i + 1}: ${itemSummary(item, def)}`),
        h('button', { type: 'button', class: 'icon-btn', title: 'Move up', 'aria-label': 'Move up', disabled: i === 0, onclick: () => change(() => moveIn(arr, i, i - 1)) }, '↑'),
        h('button', { type: 'button', class: 'icon-btn', title: 'Move down', 'aria-label': 'Move down', disabled: i === arr.length - 1, onclick: () => change(() => moveIn(arr, i, i + 1)) }, '↓'),
        h('button', { type: 'button', class: 'icon-btn is-danger', title: 'Remove', 'aria-label': 'Remove ' + def.itemLabel, onclick: () => change(() => arr.splice(i, 1)) }, '✕')),
      body);
    draggableItem(li, ol, i);
    ol.append(li);
  });
  sortable(ol, (from, to) => change(() => moveIn(arr, from, to)));
  return h('div', { class: 'list-field' }, h('span', { class: 'lbl' }, `${def.label} (${arr.length})`), ol,
    h('button', { type: 'button', class: 'btn btn--small', onclick: () => {
      const item = clone(def.newItem);
      openItems.add(item);
      change(() => arr.push(item));
    } }, '+ Add ' + def.itemLabel.toLowerCase()));
}

/* ---------- panel ---------- */

function renderPanel() {
  const panel = $('#panel');
  const scroll = panel.scrollTop;
  $$('#tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.view === S.view)));
  $('#workspace').classList.toggle('is-wide', S.view === 'guests');
  const views = { pages: viewPages, theme: viewTheme, guests: viewGuests, settings: viewSettings };
  panel.replaceChildren(views[S.view]());
  panel.scrollTop = scroll;
  $('#preview-page').textContent = pageName(S.page);
  updateButtons();
  setTimeout(fitPreview, 0);
}

/* ----- Pages & blocks ----- */

function sectionSummary(sec) {
  const d = sec.data || {};
  const text = d.title || d.names || d.eyebrow || d.heading || d.body || '';
  return String(text).replace(/[*[\]]/g, '').slice(0, 70);
}

function addSection(type, index) {
  const page = S.site.pages[S.page];
  const def = SECTION_TYPES[type];
  if (def.unique && page.sections.some((s) => s.type === type)) { toast(`This page already has a ${def.label} block.`, { bad: true }); return; }
  const data = clone(def.defaults);
  if (type === 'storyBlock') {
    const prev = page.sections.slice(0, index).reverse().find((s) => s.type === 'storyBlock');
    data.side = prev && prev.data.side === 'left' ? 'right' : 'left';
  }
  const sec = { id: 's-' + newId().replace(/-/g, '').slice(0, 10), type, data };
  change((site) => site.pages[S.page].sections.splice(index, 0, sec));
  S.open = sec.id;
  renderPanel();
  setTimeout(() => selectInPreview(sec.id), 350);
  const card = $(`.sec[data-id="${sec.id}"]`);
  if (card) card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function viewPages() {
  const site = S.site;
  const page = site.pages[S.page];
  const keys = Object.keys(site.pages).sort((a, b) => {
    const order = ['index', 'story', 'details', 'confirm'];
    return (order.includes(a) ? order.indexOf(a) : 9) - (order.includes(b) ? order.indexOf(b) : 9);
  });
  const isCustom = !CORE_PAGES[S.page];
  const navEntry = site.nav.find((n) => n.page === S.page);

  const pagePick = h('select', { class: 'input grow', 'aria-label': 'Page to edit' },
    keys.map((k) => h('option', { value: k, selected: k === S.page }, pageName(k))));
  pagePick.addEventListener('change', () => { S.page = pagePick.value; S.open = null; renderPanel(); loadPreview(); });

  const pageCard = h('div', { class: 'card' },
    h('h2', null, 'Page'),
    h('div', { class: 'row', style: 'margin-bottom:.7rem' }, pagePick,
      h('button', { type: 'button', class: 'btn btn--small', onclick: addPage }, '+ New page'),
      isCustom ? h('button', { type: 'button', class: 'btn btn--small btn--danger', onclick: deletePage }, 'Delete page') : null),
    fieldEl({ key: 'title', label: 'Browser tab title', kind: 'text' }, page),
    navEntry ? h('div', { class: 'grid2' },
      fieldEl({ key: 'label', label: 'Name in the menu', kind: 'text' }, navEntry),
      h('div', { style: 'padding-top:1.4rem' }, fieldEl({ key: 'show', label: 'Show in the menu', kind: 'bool' }, navEntry))) : null);

  // Menu order
  const navList = h('ol', { class: 'navlist' });
  site.nav.forEach((n, i) => {
    const li = h('li', { class: 'nav__item' }, handle(), h('span', { class: 'grow' }, n.label, n.show === false ? h('span', { class: 'muted' }, ' (hidden)') : null),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Move up', disabled: i === 0, onclick: () => change((s) => moveIn(s.nav, i, i - 1)) }, '↑'),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Move down', disabled: i === site.nav.length - 1, onclick: () => change((s) => moveIn(s.nav, i, i + 1)) }, '↓'));
    draggableItem(li, navList, i);
    navList.append(li);
  });
  sortable(navList, (from, to) => change((s) => moveIn(s.nav, from, to)));
  const menuCard = h('details', { class: 'card' }, h('summary', null, h('strong', null, 'Menu order'), h('span', { class: 'muted' }, ' — drag to reorder the top menu')), h('div', { style: 'margin-top:.7rem' }, navList));

  // Palette
  const used = new Set(page.sections.map((s) => s.type));
  const palette = h('div', { class: 'palette' }, Object.entries(SECTION_TYPES)
    .filter(([type, def]) => !def.pages || def.pages.includes(S.page))
    .map(([type, def]) => {
      const blocked = def.unique && used.has(type);
      const chip = h('button', { type: 'button', class: 'chip', draggable: blocked ? 'false' : 'true', disabled: blocked,
        title: blocked ? 'Already on this page' : 'Drag onto the list below, or click to add at the end',
        onclick: () => addSection(type, S.open ? page.sections.findIndex((s) => s.id === S.open) + 1 : page.sections.length) },
      h('span', { class: 'ico', 'aria-hidden': 'true' }, def.icon), def.label);
      chip.addEventListener('dragstart', (e) => {
        drag = { kind: 'new', type };
        e.dataTransfer.effectAllowed = 'copy';
        e.dataTransfer.setData('text/plain', type);
      });
      chip.addEventListener('dragend', () => { drag = null; clearDropMarks(); });
      return chip;
    }));

  // Section list
  const list = h('ol', { class: 'sections', 'aria-label': 'Blocks on this page' });
  page.sections.forEach((sec, i) => {
    const li = sectionCard(sec, i, page);
    draggableItem(li, list, i);
    list.append(li);
  });
  sortable(list, (from, to) => change((s) => moveIn(s.pages[S.page].sections, from, to)), (type, to) => addSection(type, to));

  return h('div', null, pageCard, menuCard,
    h('div', { class: 'card' }, h('h2', null, 'Add a block'), h('p', null, 'Drag a block into the list below (or click it). Drag the ⠿ handles to reorder blocks.'), palette),
    h('h2', null, `Blocks on “${pageName(S.page)}”`),
    page.sections.length ? null : h('p', { class: 'tip' }, 'This page is empty. Drag a block here.'),
    list,
    h('p', { class: 'tip' }, 'Formatting: ', h('code', null, '**bold**'), ' ', h('code', null, '*italic*'), ' ', h('code', null, '[link text](story.html)'),
      '. A blank line starts a new paragraph. Placeholders filled in from Settings: ', h('code', null, TOKEN_HELP)));
}

function sectionCard(sec, i, page) {
  const def = SECTION_TYPES[sec.type];
  const open = S.open === sec.id;
  const toggle = () => {
    S.open = open ? null : sec.id;
    renderPanel();
    if (!open) selectInPreview(sec.id);
  };
  const tools = h('span', { class: 'row', style: 'gap:0' },
    h('button', { type: 'button', class: 'icon-btn', title: 'Move up', 'aria-label': 'Move up', disabled: i === 0, onclick: () => change((s) => moveIn(s.pages[S.page].sections, i, i - 1)) }, '↑'),
    h('button', { type: 'button', class: 'icon-btn', title: 'Move down', 'aria-label': 'Move down', disabled: i === page.sections.length - 1, onclick: () => change((s) => moveIn(s.pages[S.page].sections, i, i + 1)) }, '↓'),
    h('button', { type: 'button', class: 'icon-btn', title: sec.hidden ? 'Show this block' : 'Hide this block', 'aria-label': sec.hidden ? 'Show block' : 'Hide block', onclick: () => change(() => { sec.hidden = !sec.hidden; }) }, sec.hidden ? '◌' : '👁'),
    h('button', { type: 'button', class: 'icon-btn', title: 'Duplicate', 'aria-label': 'Duplicate block', disabled: !!def.unique, onclick: () => {
      const copy = clone(sec);
      copy.id = 's-' + newId().replace(/-/g, '').slice(0, 10);
      delete copy.anchor;
      change((s) => s.pages[S.page].sections.splice(i + 1, 0, copy));
    } }, '⧉'),
    sec.type === 'confirm' ? null : h('button', { type: 'button', class: 'icon-btn is-danger', title: 'Delete', 'aria-label': 'Delete block', onclick: () => {
      if (S.open === sec.id) S.open = null;
      change((s) => s.pages[S.page].sections.splice(i, 1));
      toast(`“${def.label}” block deleted.`, { action: { label: 'Undo', fn: undo } });
    } }, '🗑'));
  const li = h('li', { class: 'sec' + (open ? ' is-open' : '') + (sec.hidden ? ' is-hidden' : ''), dataset: { id: sec.id } },
    h('div', { class: 'sec__head' }, handle(),
      h('button', { type: 'button', class: 'sec__title', 'aria-expanded': String(open), onclick: toggle },
        h('span', { class: 'ico', 'aria-hidden': 'true' }, def.icon),
        h('span', { class: 'txt' }, h('strong', null, def.label, sec.hidden ? ' (hidden)' : ''), h('small', null, sectionSummary(sec) || '—'))),
      tools));
  if (open) {
    const common = [];
    if (def.tintable) common.push(fieldEl({ key: 'tint', label: 'Shaded background', kind: 'bool' }, sec));
    const anchorInput = h('input', { type: 'text', value: sec.anchor || '', placeholder: 'e.g. rsvp' });
    anchorInput.addEventListener('input', () => {
      const v = anchorInput.value.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/^-+/, '');
      change(() => { if (v) sec.anchor = v; else delete sec.anchor; }, { key: 'anchor' + sec.id, rerender: false });
    });
    if (sec.type !== 'confirm') {
      common.push(h('label', { class: 'f' }, h('span', null, 'Link name (optional)'), anchorInput,
        h('p', { class: 'tip' }, 'Lets you link straight to this block, e.g. ', h('code', null, `${pageHref(S.page).split('?')[0]}#${sec.anchor || 'name'}`))));
    }
    li.append(h('div', { class: 'sec__body' }, def.fields.map((f) => fieldEl(f, sec.data)), common));
  }
  return li;
}

async function addPage() {
  const name = await ask({ title: 'New page', body: 'What should the page be called? (It is added to the menu.)', input: { placeholder: 'e.g. Travel & Stay' }, ok: 'Create page' });
  if (!name) return;
  let slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'page';
  if (CORE_PAGES[slug] || S.site.pages[slug]) { let n = 2; while (S.site.pages[slug + '-' + n]) n += 1; slug = slug + '-' + n; }
  change((site) => {
    site.pages[slug] = { title: `${name} | ${site.settings.fullNames}`, sections: [
      { id: 's-' + newId().replace(/-/g, '').slice(0, 10), type: 'pageHero', data: { eyebrow: site.settings.brandName, title: name, lead: '' } },
      { id: 's-' + newId().replace(/-/g, '').slice(0, 10), type: 'text', data: clone(SECTION_TYPES.text.defaults) }
    ] };
    site.nav.push({ page: slug, label: name, show: true });
  });
  S.page = slug;
  S.open = null;
  renderPanel();
  loadPreview();
  toast(`Page “${name}” created.`);
}
async function deletePage() {
  const name = pageName(S.page);
  if (!(await ask({ title: `Delete the page “${name}”?`, body: 'Its blocks are removed and it disappears from the menu. You can undo this.', ok: 'Delete page', danger: true }))) return;
  const key = S.page;
  change((site) => { delete site.pages[key]; site.nav = site.nav.filter((n) => n.page !== key); });
  S.page = 'index';
  renderPanel();
  loadPreview();
}

/* ----- Theme ----- */

function luminance(hex) {
  const n = hex.replace('#', '');
  const full = n.length === 3 ? n.split('').map((c) => c + c).join('') : n;
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(full.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a, b) => { const x = luminance(a); const y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

function viewTheme() {
  const theme = S.site.theme;
  const presets = h('div', { class: 'presets' }, THEME_PRESETS.map((p) => h('button', { type: 'button', class: 'preset', onclick: () => {
    change(() => { theme.colors = clone(p.colors); });
    toast(`“${p.name}” colours applied.`, { action: { label: 'Undo', fn: undo } });
  } }, h('span', { class: 'swatches' }, ['greenDark', 'green', 'greenSoft', 'red', 'cream'].map((k) => h('span', { style: `background:${p.colors[k]}` }))), p.name)));

  const rows = COLOR_FIELDS.map((cf) => {
    const key = 'color-' + cf.key;
    const picker = h('input', { type: 'color', value: theme.colors[cf.key], 'aria-label': cf.label });
    const text = h('input', { type: 'text', value: theme.colors[cf.key], 'aria-label': cf.label + ' (hex code)', maxlength: 7, spellcheck: 'false' });
    picker.addEventListener('input', () => {
      text.value = picker.value;
      text.classList.remove('is-bad');
      change(() => { theme.colors[cf.key] = picker.value; }, { key, rerender: false });
      updateContrast();
    });
    text.addEventListener('input', () => {
      let v = text.value.trim();
      if (v && v[0] !== '#') v = '#' + v;
      const ok = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v);
      text.classList.toggle('is-bad', !ok);
      if (!ok) return;
      if (v.length === 4) v = '#' + v.slice(1).split('').map((c) => c + c).join('');
      picker.value = v.toLowerCase();
      change(() => { theme.colors[cf.key] = v.toLowerCase(); }, { key, rerender: false });
      updateContrast();
    });
    const reset = h('button', { type: 'button', class: 'icon-btn', title: 'Back to the original colour', 'aria-label': 'Reset ' + cf.label, onclick: () => change(() => { theme.colors[cf.key] = DEFAULT_THEME.colors[cf.key]; }) }, '↺');
    return h('div', { class: 'color-row' }, h('div', null, h('b', null, cf.label), cf.hint ? h('small', null, cf.hint) : null), picker, text, reset);
  });

  const warn = h('div');
  function updateContrast() {
    const c = theme.colors;
    const problems = [];
    if (contrast(c.white, c.green) < 4.5) problems.push('white button text on the main colour');
    if (contrast(c.ink, c.cream) < 4.5) problems.push('body text on the page background');
    if (contrast(c.white, c.greenDark) < 4.5) problems.push('menu text on the dark header');
    if (contrast(c.greenDark, c.greenSoft) < 4.5) problems.push('headings on the pale shaded sections');
    warn.replaceChildren(problems.length
      ? h('div', { class: 'notice' }, 'Some text may be hard to read: ', problems.join('; '), '. Try a darker or lighter shade.')
      : h('div', { class: 'notice notice--ok' }, '✓ Text contrast looks good.'));
  }
  updateContrast();

  const fontSelect = (prop, label) => {
    const known = FONT_CHOICES.some((f) => f.value === theme[prop]);
    const sel = h('select', { class: 'input' },
      known ? null : h('option', { value: theme[prop] }, 'Custom'),
      FONT_CHOICES.map((f) => h('option', { value: f.value, selected: f.value === theme[prop] }, f.label)));
    sel.value = theme[prop];
    sel.addEventListener('change', () => change(() => { theme[prop] = sel.value; }, { rerender: false }));
    return h('label', { class: 'f' }, h('span', null, label), sel);
  };
  const radius = h('input', { type: 'range', min: 0, max: 28, value: theme.radius, style: 'width:100%' });
  const radiusOut = h('output', null, theme.radius + ' px');
  radius.addEventListener('input', () => { radiusOut.textContent = radius.value + ' px'; change(() => { theme.radius = Number(radius.value); }, { key: 'radius', rerender: false }); });

  return h('div', null,
    h('div', { class: 'card' }, h('h2', null, 'Ready-made colour schemes'), h('p', null, 'Click one to apply it, then fine-tune any colour below.'), presets),
    h('div', { class: 'card' }, h('h2', null, 'Colours'), h('p', null, 'Pick a colour or type a hex code such as #1c5c3b. The preview updates as you go.'), warn, rows),
    h('div', { class: 'card' }, h('h2', null, 'Fonts & shape'), fontSelect('headingFont', 'Headings font'), fontSelect('bodyFont', 'Body text font'),
      h('label', { class: 'f' }, h('span', null, 'Corner roundness ', radiusOut), radius)),
    h('button', { type: 'button', class: 'btn btn--danger', onclick: () => change(() => { S.site.theme = clone(DEFAULT_THEME); }) }, 'Reset all colours and fonts'));
}

/* ----- Guests ----- */

async function loadRsvps() {
  try { S.rsvps = await admin.rsvps(); S.rsvpError = ''; } catch (e) {
    S.rsvpError = e.message;
    if (e.status === 401) { toast('Your login expired. Please log in again.', { bad: true }); setTimeout(() => window.location.reload(), 1800); }
  }
  if (S.view === 'guests') renderPanel();
}

const statusOf = (a) => (a === true ? 'yes' : a === false ? 'no' : 'pending');
const statusVal = (v) => (v === 'yes' ? true : v === 'no' ? false : null);
const statusPill = (a) => (a === true ? h('span', { class: 'pill pill--yes' }, 'Attending')
  : a === false ? h('span', { class: 'pill pill--no' }, 'Declined') : h('span', { class: 'pill pill--wait' }, 'Awaiting reply'));

function guestForm(g, onSave, onCancel, submitLabel) {
  const v = Object.assign({ name: '', relationship: 'friend', role: '', phone: '', email: '', attending: null, partySize: 1, note: '' }, g || {});
  const inp = (name, label, type, extra) => h('label', { class: 'f' + (extra && extra.span ? ' span2' : '') }, h('span', null, label),
    h('input', { type: type || 'text', name, value: v[name] == null ? '' : v[name], required: extra && extra.required, maxlength: extra && extra.max, min: extra && extra.min, 'data-g': name }));
  const sel = (name, label, options, value) => h('label', { class: 'f' }, h('span', null, label),
    h('select', { name, 'data-g': name, value }, options.map(([val, l]) => h('option', { value: val, selected: val === value }, l))));
  const err = h('p', { class: 'notice notice--bad', hidden: true, role: 'alert' });
  const form = h('form', { class: 'grid2' },
    inp('name', 'Full name *', 'text', { required: true, max: 100 }),
    sel('relationship', 'Connection *', Object.entries(REL_LABELS), v.relationship),
    inp('role', 'Role (e.g. Aunt of the bride)', 'text', { max: 100 }),
    sel('attending', 'Status', [['pending', 'Awaiting reply'], ['yes', 'Attending'], ['no', 'Declined']], statusOf(v.attending)),
    inp('partySize', 'Party size (seats)', 'number', { min: 1 }),
    inp('phone', 'Phone', 'tel', { max: 40 }),
    inp('email', 'Email', 'email', { max: 200, span: true }),
    h('label', { class: 'f span2' }, h('span', null, 'Note (diet, plus-one, seating wishes…)'), h('textarea', { 'data-g': 'note', rows: 2, value: v.note || '' })),
    h('div', { class: 'span2' }, err),
    h('div', { class: 'row span2' }, h('button', { type: 'submit', class: 'btn btn--primary' }, submitLabel),
      onCancel ? h('button', { type: 'button', class: 'btn', onclick: onCancel }, 'Cancel') : null));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const get = (k) => $(`[data-g="${k}"]`, form).value;
    const name = get('name').trim().replace(/\s+/g, ' ');
    const out = {
      name, relationship: get('relationship'), role: get('role').trim(), phone: get('phone').trim(), email: get('email').trim(),
      attending: statusVal(get('attending')), partySize: Math.max(1, Math.floor(Number(get('partySize'))) || 1), note: get('note').trim()
    };
    const clash = S.site.guests.find((x) => normName(x.name) === normName(name) && (!g || x !== g));
    const problem = !name ? 'Please enter a name.'
      : clash ? `“${clash.name}” is already on the invited list. Use a slightly different name (e.g. add a surname) so seats are not mixed up.`
        : out.email && !/^\S+@\S+\.\S+$/.test(out.email) ? 'That email address does not look right.'
          : out.partySize > 50 ? 'Party size must be 50 or fewer.' : '';
    if (problem) { err.hidden = false; err.textContent = problem; return; }
    onSave(out);
  });
  return form;
}

function viewGuests() {
  const site = S.site;
  const s = site.settings;
  const merged = mergeGuests(site.guests, S.rsvps);
  const plan = buildPlan(merged, s.maxSeats, s.seatsPerRow);
  const needed = seatsNeeded(merged);
  const coming = merged.filter((g) => g.attending === true);
  const stat = (n, label) => h('div', { class: 'stat' }, h('b', null, n), h('span', null, label));

  const stats = h('div', { class: 'stats' },
    stat(site.guests.length, 'on the invited list'), stat(coming.length, 'replies: attending'),
    stat(merged.filter((g) => g.attending === null).length, 'awaiting reply'), stat(merged.filter((g) => g.attending === false).length, 'declined'),
    stat(`${Math.min(needed, s.maxSeats)} / ${s.maxSeats}`, 'seats filled'));
  const over = needed > s.maxSeats
    ? h('div', { class: 'notice notice--bad' }, `${needed - s.maxSeats} attending ${needed - s.maxSeats === 1 ? 'person has' : 'people have'} no seat because more people are attending than the ${s.maxSeats} seats. Raise “Total seats” in Settings or change someone’s status.`)
    : null;

  // Add form
  const addCard = h('details', { class: 'card', open: site.guests.length === 0 },
    h('summary', null, h('strong', null, '+ Add a person to the invited list')),
    h('div', { style: 'margin-top:.8rem' }, guestForm(null, (g) => {
      const ids = site.guests.map((x) => Number(x.id)).filter(Number.isFinite);
      const guest = Object.assign({ id: (ids.length ? Math.max(...ids) : 0) + 1 }, g);
      change((st) => st.guests.push(guest));
      toast(`${g.name} added to the invited list.`);
    }, null, 'Add to invited list')));

  // Search & filter
  const q = h('input', { class: 'input grow', type: 'search', placeholder: 'Search names, roles, notes…', value: S.guestQuery, 'aria-label': 'Search the invited list' });
  q.addEventListener('input', () => { S.guestQuery = q.value; drawRows(); });
  const rel = h('select', { class: 'input', style: 'width:auto', 'aria-label': 'Filter by connection' },
    [['all', 'Everyone'], ...Object.entries(REL_LABELS)].map(([v, l]) => h('option', { value: v, selected: v === S.guestRel }, l)));
  rel.addEventListener('change', () => { S.guestRel = rel.value; drawRows(); });

  const tbody = h('tbody');
  const countEl = h('span', { class: 'muted' });
  function drawRows() {
    const term = normName(S.guestQuery);
    const rows = site.guests.filter((g) => (S.guestRel === 'all' || g.relationship === S.guestRel) &&
      (!term || normName([g.name, g.role, g.note, g.email, g.phone].join(' ')).includes(term)));
    countEl.textContent = ` — showing ${rows.length} of ${site.guests.length}`;
    tbody.replaceChildren(...(rows.length ? rows.map((g) => {
      const m = merged.find((x) => normName(x.name) === normName(g.name)) || g;
      const seat = plan.get(normName(g.name));
      if (S.editingGuest === g) {
        return h('tr', { class: 'is-editing' }, h('td', { colspan: 6 }, guestForm(g, (out) => {
          S.editingGuest = null;
          change(() => Object.assign(g, out));
          toast('Guest updated.');
        }, () => { S.editingGuest = null; renderPanel(); }, 'Save changes')));
      }
      return h('tr', null,
        h('td', null, h('strong', null, g.name), g.role ? h('div', { class: 'muted' }, g.role) : null,
          m.replied ? h('div', { class: 'muted' }, '↳ replied on the website') : null),
        h('td', null, REL_LABELS[g.relationship] || '—'),
        h('td', null, statusPill(m.attending)),
        h('td', null, m.attending === true ? String(m.partySize) : '—'),
        h('td', null, seat ? (seat.seatStart ? `${seat.seatStart}${seat.seatEnd > seat.seatStart ? '–' + seat.seatEnd : ''}` : 'No seat') : '—'),
        h('td', { class: 'actions' },
          h('button', { type: 'button', class: 'btn btn--small', onclick: () => { S.editingGuest = g; renderPanel(); } }, 'Edit'), ' ',
          h('button', { type: 'button', class: 'btn btn--small btn--danger', onclick: async () => {
            if (!(await ask({ title: `Remove ${g.name}?`, body: `${g.name} will be taken off the invited list and their seat freed. You can undo this.`, ok: 'Remove', danger: true }))) return;
            if (S.editingGuest === g) S.editingGuest = null;
            change((st) => { st.guests = st.guests.filter((x) => x !== g); });
            toast(`${g.name} removed from the invited list.`, { action: { label: 'Undo', fn: undo } });
          } }, 'Remove')));
    }) : [h('tr', null, h('td', { colspan: 6, class: 'muted' }, site.guests.length ? 'No one matches this search.' : 'The invited list is empty. Add someone above.'))]));
  }
  drawRows();

  const invitedCard = h('div', { class: 'card' },
    h('h2', null, 'Invited list', countEl),
    h('div', { class: 'row', style: 'margin-bottom:.6rem' }, q, rel,
      h('button', { type: 'button', class: 'btn btn--small', onclick: () => exportCsv(merged, plan) }, '⬇ Export CSV')),
    h('div', { class: 'table-wrap' }, h('table', null,
      h('thead', null, h('tr', null, ['Name', 'Connection', 'Status', 'Party', 'Seat', ''].map((t) => h('th', null, t)))), tbody)));

  // Website replies
  const replies = S.rsvps.slice().sort((a, b) => String(b.submitted || '').localeCompare(String(a.submitted || '')));
  const repliesCard = h('div', { class: 'card' },
    h('div', { class: 'row' }, h('h2', { class: 'grow', style: 'margin:0' }, `Replies through the website (${replies.length})`),
      h('button', { type: 'button', class: 'btn btn--small', onclick: () => { loadRsvps(); sendPreview({ refreshRsvps: true }); } }, '↻ Refresh')),
    h('p', null, S.mode !== 'static'
      ? 'Every RSVP sent through the website. Removing one frees its seats straight away (no need to publish).'
      : 'Local mode: static hosting cannot collect replies centrally, so only replies sent from this browser are shown (as in the original site). Run server.js to collect everyone’s replies.'),
    S.rsvpError ? h('p', { class: 'notice notice--bad' }, 'Could not load replies: ' + S.rsvpError) : null,
    h('div', { class: 'table-wrap' }, h('table', null,
      h('thead', null, h('tr', null, ['Name', 'Contact', 'Reply', 'Message', 'Sent', ''].map((t) => h('th', null, t)))),
      h('tbody', null, replies.length ? replies.map((r) => h('tr', null,
        h('td', null, h('strong', null, r.name), h('div', { class: 'muted' }, REL_LABELS[r.relationship] || ''),
          site.guests.some((g) => normName(g.name) === normName(r.name)) ? h('div', { class: 'muted' }, '✓ on invited list') : null),
        h('td', null, r.email || '—', r.phone ? h('div', { class: 'muted' }, r.phone) : null),
        h('td', null, r.attending === 'yes' ? h('span', { class: 'pill pill--yes' }, `Yes · ${r.partySize}`) : h('span', { class: 'pill pill--no' }, 'No')),
        h('td', null, r.reason || '—'),
        h('td', null, r.submitted ? new Date(r.submitted).toLocaleString() : '—'),
        h('td', { class: 'actions' }, h('button', { type: 'button', class: 'btn btn--small btn--danger', onclick: async () => {
          if (!(await ask({ title: `Delete the reply from ${r.name}?`, body: 'This permanently deletes this RSVP and frees its seats. It cannot be undone.', ok: 'Delete reply', danger: true }))) return;
          try {
            await admin.deleteRsvp(r.id);
            toast('Reply deleted.');
            await loadRsvps();
            sendPreview({ refreshRsvps: true });
          } catch (e) { toast('Could not delete: ' + e.message, { bad: true }); }
        } }, 'Delete')))) : h('tr', null, h('td', { colspan: 6, class: 'muted' }, 'No replies yet.'))))));

  return h('div', null, h('h2', null, 'Guests & RSVPs'), stats, over,
    h('p', { class: 'tip', style: 'margin:-.4rem 0 1rem' }, 'Changes to the invited list are part of your draft — press ', h('strong', null, 'Publish'), ' to make them live. Seats are given out automatically: immediate family first, then extended family, then friends.'),
    addCard, invitedCard, repliesCard);
}

function exportCsv(merged, plan) {
  const cell = (v) => {
    let s = String(v == null ? '' : v);
    if (/^[=+\-@]/.test(s)) s = "'" + s; // stop spreadsheet formulas
    return '"' + s.replace(/"/g, '""') + '"';
  };
  const rows = [['Name', 'Connection', 'Role', 'Status', 'Party size', 'Seat', 'Phone', 'Email', 'Note', 'Source']].concat(merged.map((g) => {
    const e = plan.get(normName(g.name));
    return [g.name, REL_LABELS[g.relationship] || '', g.role, g.attending === true ? 'Attending' : g.attending === false ? 'Declined' : 'Awaiting reply',
      g.attending === true ? g.partySize : '', g.attending === true ? seatSentence(e, plan.perRow) : '', g.phone, g.email, g.note, g.source];
  }));
  download('guest-list.csv', '﻿' + rows.map((r) => r.map(cell).join(',')).join('\r\n'), 'text/csv');
}

/* ----- Settings ----- */

async function loadAdmins() {
  if (S.mode !== 'firebase') return;
  try { [S.admins, S.me] = await Promise.all([admin.listAdmins(), admin.currentAdmin()]); S.adminsError = ''; } catch (e) { S.adminsError = e.message; }
  if (S.view === 'settings') renderPanel();
}

function adminsCard() {
  const rows = S.admins.map((a) => {
    const mine = S.me && a.uid === S.me.uid;
    return h('tr', null,
      h('td', null, h('strong', null, a.email || '(email not recorded yet)'), mine ? h('span', { class: 'pill pill--yes', style: 'margin-left:.4rem' }, 'You') : null,
        h('div', { class: 'muted' }, a.addedBy ? `Added by ${a.addedBy}` : a.uid)),
      h('td', { class: 'actions' }, mine ? null : h('button', { type: 'button', class: 'btn btn--small btn--danger', onclick: async () => {
        if (!(await ask({ title: `Remove ${a.email || 'this admin'}?`, body: 'They will no longer be able to edit the website or see guests’ details. Their login stays, but it has no admin rights. You can add them again later.', ok: 'Remove admin', danger: true }))) return;
        try { await admin.removeAdmin(a.uid); toast('Admin removed.'); } catch (e) { toast('Could not remove: ' + e.message, { bad: true }); }
        loadAdmins();
      } }, 'Remove')));
  });
  const email = h('input', { type: 'email', autocomplete: 'off', placeholder: 'name@example.com', required: true });
  const pw = h('input', { type: 'password', autocomplete: 'new-password', required: true, minlength: 8 });
  const form = h('form', { class: 'grid2', onsubmit: async (e) => {
    e.preventDefault();
    const address = email.value.trim();
    if (!/^\S+@\S+\.\S+$/.test(address)) { toast('Please enter a valid email address.', { bad: true }); return; }
    if (pw.value.length < 8) { toast('The temporary password needs at least 8 characters.', { bad: true }); return; }
    const btn = $('button[type=submit]', form);
    btn.disabled = true;
    try {
      await admin.addAdmin(address, pw.value);
      toast(`${address} is now an admin. Tell them the password so they can log in.`, { ms: 6000 });
      email.value = pw.value = '';
    } catch (ex) { toast(ex.message, { bad: true, ms: 8000 }); }
    btn.disabled = false;
    loadAdmins();
  } },
  h('label', { class: 'f' }, h('span', null, 'New admin’s email'), email),
  h('label', { class: 'f' }, h('span', null, 'Temporary password (8+ characters)'), pw),
  h('div', { class: 'span2' }, h('button', { type: 'submit', class: 'btn btn--primary' }, 'Add admin'),
    h('p', { class: 'tip' }, 'They can change the password themselves under “Admin password”. If the email already has a login, type that account’s current password instead.')));
  return h('div', { class: 'card' }, h('h2', null, 'Administrators'),
    h('p', null, 'Anyone listed here can edit the website, manage guests and see replies. You cannot remove yourself, so there is always at least one admin.'),
    S.adminsError ? h('p', { class: 'notice notice--bad' }, 'Could not load admins: ' + S.adminsError) : null,
    h('div', { class: 'table-wrap', style: 'margin-bottom:1rem' }, h('table', null, h('tbody', null, rows.length ? rows : h('tr', null, h('td', { class: 'muted' }, 'Loading…'))))),
    form);
}

function viewSettings() {
  const s = S.site.settings;
  const groups = SETTINGS_GROUPS.map((g) => h('div', { class: 'card' }, h('h2', null, g.title), g.fields.map((f) => fieldEl(f, s))));

  const cur = h('input', { type: 'password', autocomplete: 'current-password' });
  const next = h('input', { type: 'password', autocomplete: 'new-password' });
  const next2 = h('input', { type: 'password', autocomplete: 'new-password' });
  const pwCard = h('form', { class: 'card', onsubmit: async (e) => {
    e.preventDefault();
    if (next.value !== next2.value) { toast('The new passwords do not match.', { bad: true }); return; }
    try { await admin.changePassword(cur.value, next.value); toast('Password changed.'); cur.value = next.value = next2.value = ''; } catch (ex) { toast(ex.message, { bad: true }); }
  } }, h('h2', null, 'Admin password'),
  h('label', { class: 'f' }, h('span', null, 'Current password'), cur),
  h('div', { class: 'grid2' }, h('label', { class: 'f' }, h('span', null, 'New password'), next), h('label', { class: 'f' }, h('span', null, 'New password again'), next2)),
  h('button', { type: 'submit', class: 'btn' }, 'Change password'));

  const importInput = h('input', { type: 'file', accept: '.json,application/json', 'aria-label': 'Import site.json' });
  importInput.addEventListener('change', async () => {
    const file = importInput.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!data || !data.pages || !data.settings) throw new Error('That file is not a website backup.');
      change((site) => { Object.keys(site).forEach((k) => delete site[k]); Object.assign(site, normalizeSite(data)); });
      S.page = 'index';
      loadPreview();
      toast('Backup imported. Check the preview, then Publish.');
    } catch (e) { toast('Import failed: ' + e.message, { bad: true }); }
    importInput.value = '';
  });
  const backupCard = h('div', { class: 'card' }, h('h2', null, 'Backup'),
    h('p', null, 'Download everything (content, colours and the invited list) as site.json, or load a backup.'),
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'btn', onclick: () => download('site.json', JSON.stringify(S.site, null, 2), 'application/json') }, '⬇ Download backup'),
      h('span', { class: 'btn upload' }, '⬆ Import backup…', importInput),
      h('button', { type: 'button', class: 'btn btn--danger', onclick: async () => {
        if (!(await ask({ title: 'Reset the whole website to the original content?', body: 'All pages, colours, settings and the invited list go back to the original. Website replies are kept. You can undo this until you leave the editor.', ok: 'Reset everything', danger: true }))) return;
        change((site) => { Object.keys(site).forEach((k) => delete site[k]); Object.assign(site, normalizeSite(clone(DEFAULT_SITE))); });
        S.page = 'index';
        loadPreview();
      } }, 'Reset to original')));

  return h('div', null, h('p', { class: 'tip', style: 'margin-top:0' }, 'Placeholders like ', h('code', null, '{date}'), ' in your page text are filled in from these settings.'),
    groups, S.mode === 'firebase' ? adminsCard() : null, pwCard, backupCard);
}

boot();

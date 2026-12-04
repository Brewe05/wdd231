// Per-element text styles and positions ("visual edits") set by clicking things in the editor preview.
// Pure DOM + data helpers, shared by the public pages, the editor preview and normalizeSite().
//
// Where they are stored:  section.edits[path]  for blocks,  site.siteEdits['@header' | '@footer' | '@menu'][path]  for the
// parts that appear on every page.  `path` locates the element inside its block, e.g.
// "div:nth-child(1)>h2:nth-child(2)".  Each entry may hold:
//   font (a FONTS key), size (px), color, bg (hex), bold, italic, align ('left'|'center'|'right'),
//   x (distance moved sideways, in vw), y (distance moved down, in px), hide,
//   m: { x, y, size }  = the same position / size, used on phone-width screens.
import { FONTS } from './defaults.js';

export const GLOBAL_SCOPES = { '@header': '.site-header', '@footer': '.site-footer', '@menu': '.bottom-nav' };
export const MOBILE_MAX = 700; // px: at or below this width the phone values are used

const PATH_RE = /^[a-z][a-z0-9-]*:nth-child\(\d{1,3}\)(>[a-z][a-z0-9-]*:nth-child\(\d{1,3}\)){0,19}$/;
const HEX_RE = /^#[0-9a-f]{6}$/i;
const num = (v, min, max) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n * 10) / 10)) : undefined;
};

function cleanEntry(e) {
  if (!e || typeof e !== 'object') return null;
  const o = {};
  if (FONTS[e.font]) o.font = e.font;
  const size = num(e.size, 8, 220); if (size !== undefined) o.size = size;
  if (HEX_RE.test(e.color || '')) o.color = e.color.toLowerCase();
  if (HEX_RE.test(e.bg || '')) o.bg = e.bg.toLowerCase();
  if (typeof e.bold === 'boolean') o.bold = e.bold;
  if (typeof e.italic === 'boolean') o.italic = e.italic;
  if (['left', 'center', 'right'].includes(e.align)) o.align = e.align;
  const x = num(e.x, -100, 100); if (x !== undefined && x !== 0) o.x = x;
  const y = num(e.y, -3000, 3000); if (y !== undefined && y !== 0) o.y = y;
  if (e.hide === true) o.hide = true;
  if (e.m && typeof e.m === 'object') {
    const m = {};
    const ms = num(e.m.size, 8, 220); if (ms !== undefined) m.size = ms;
    const mx = num(e.m.x, -100, 100); if (mx !== undefined && mx !== 0) m.x = mx;
    const my = num(e.m.y, -3000, 3000); if (my !== undefined && my !== 0) m.y = my;
    if (Object.keys(m).length) o.m = m;
  }
  return Object.keys(o).length ? o : null;
}

/** Keeps only well-formed entries (used when a site is loaded, so bad data can never reach the page). */
export function cleanEdits(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  Object.keys(raw).slice(0, 120).forEach((path) => {
    if (!PATH_RE.test(path)) return;
    const e = cleanEntry(raw[path]);
    if (e) out[path] = e;
  });
  return out;
}
export function cleanSiteEdits(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  Object.keys(GLOBAL_SCOPES).forEach((k) => { const e = cleanEdits(raw[k]); if (Object.keys(e).length) out[k] = e; });
  return out;
}

/* ---------- finding elements ---------- */

/** The block (or header / footer / menu) an element belongs to: { id, root } or null. */
export function scopeOf(el) {
  if (!el || !el.closest) return null;
  const sec = el.closest('[data-section-id]');
  if (sec) return { id: sec.dataset.sectionId, root: sec };
  for (const id of Object.keys(GLOBAL_SCOPES)) {
    const root = el.closest(GLOBAL_SCOPES[id]);
    if (root) return { id, root };
  }
  return null;
}

/** Where an element is inside its block, as a path that findByPath() understands. Empty string for the block itself. */
export function pathOf(el, root) {
  const parts = [];
  for (let n = el; n && n !== root; n = n.parentElement) {
    if (!n.parentElement) return null;
    const idx = Array.prototype.indexOf.call(n.parentElement.children, n) + 1;
    parts.unshift(`${n.tagName.toLowerCase()}:nth-child(${idx})`);
  }
  return parts.join('>');
}
export function findByPath(root, path) {
  if (!root || !path || !PATH_RE.test(path)) return null;
  try { return root.querySelector(':scope > ' + path); } catch (e) { return null; }
}
export function scopeRoot(rootEl, id) {
  if (GLOBAL_SCOPES[id]) return rootEl.querySelector(GLOBAL_SCOPES[id]);
  return rootEl.querySelector(`[data-section-id="${CSS.escape(id)}"]`);
}

/** The editable-edits object for a scope, optionally created. `site.pages` sections or `site.siteEdits`. */
export function editsFor(site, id, create) {
  if (GLOBAL_SCOPES[id]) {
    if (create) { site.siteEdits = site.siteEdits || {}; site.siteEdits[id] = site.siteEdits[id] || {}; }
    return (site.siteEdits || {})[id] || null;
  }
  for (const key of Object.keys(site.pages || {})) {
    const sec = site.pages[key].sections.find((s) => s.id === id);
    if (sec) { if (create) sec.edits = sec.edits || {}; return sec.edits || null; }
  }
  return null;
}
/** Removes empty containers after an edit was deleted. */
export function tidyEdits(site, id) {
  if (GLOBAL_SCOPES[id]) {
    if (site.siteEdits && site.siteEdits[id] && !Object.keys(site.siteEdits[id]).length) delete site.siteEdits[id];
    if (site.siteEdits && !Object.keys(site.siteEdits).length) delete site.siteEdits;
    return;
  }
  for (const key of Object.keys(site.pages || {})) {
    const sec = site.pages[key].sections.find((s) => s.id === id);
    if (sec && sec.edits && !Object.keys(sec.edits).length) delete sec.edits;
  }
}
export function countEdits(site) {
  let n = 0;
  Object.keys(site.pages || {}).forEach((k) => site.pages[k].sections.forEach((s) => { n += Object.keys(s.edits || {}).length; }));
  Object.keys(site.siteEdits || {}).forEach((k) => { n += Object.keys(site.siteEdits[k]).length; });
  return n;
}
export function clearAllEdits(site) {
  Object.keys(site.pages || {}).forEach((k) => site.pages[k].sections.forEach((s) => { delete s.edits; }));
  delete site.siteEdits;
}

/* ---------- applying them ---------- */

export const isMobileWidth = () => window.innerWidth <= MOBILE_MAX;
const CSS_PROPS = ['font-family', 'font-size', 'color', 'background-color', 'font-weight', 'font-style', 'text-align', 'translate', 'display', 'opacity', 'visibility'];

/** The CSS an entry produces on a desktop-width or phone-width screen. */
export function cssFor(e, mobile) {
  const css = {};
  if (e.font && FONTS[e.font]) css['font-family'] = FONTS[e.font].css;
  const m = (mobile && e.m) || {};
  const size = m.size != null ? m.size : e.size;
  if (size != null) {
    css['font-size'] = mobile && m.size == null
      ? `clamp(${Math.round(size * 0.6)}px, ${(size / 12.8).toFixed(2)}vw, ${size}px)` // a desktop size shrinks smoothly on phones
      : size + 'px';
  }
  if (e.color) css.color = e.color;
  if (e.bg) css['background-color'] = e.bg;
  if (e.bold != null) css['font-weight'] = e.bold ? '700' : '400';
  if (e.italic != null) css['font-style'] = e.italic ? 'italic' : 'normal';
  if (e.align) css['text-align'] = e.align;
  const x = m.x != null ? m.x : e.x;
  const y = m.y != null ? m.y : e.y;
  if (x || y) css.translate = `${x || 0}vw ${y || 0}px`;
  return css;
}

function applyOne(el, e, mobile, preview) {
  CSS_PROPS.forEach((p) => el.style.removeProperty(p));
  const css = cssFor(e, mobile);
  Object.keys(css).forEach((p) => el.style.setProperty(p, css[p]));
  // Moving only works on boxes, so a plain inline link or word is turned into one.
  if (css.translate && getComputedStyle(el).display === 'inline') el.style.setProperty('display', 'inline-block');
  if (e.hide) {
    if (preview) el.style.setProperty('opacity', '.25'); // still visible in the editor so it can be brought back
    else el.style.setProperty('display', 'none', 'important');
  }
  el.setAttribute('data-edited', '');
}

/** Applies every saved edit that belongs to the page currently drawn inside `rootEl`. */
export function applyEdits(rootEl, site, pageKey, preview) {
  const mobile = isMobileWidth();
  rootEl.querySelectorAll('[data-edited]').forEach((el) => {
    CSS_PROPS.forEach((p) => el.style.removeProperty(p));
    el.removeAttribute('data-edited');
  });
  const page = site.pages[pageKey];
  const scopes = [];
  if (page) page.sections.forEach((s) => { if (!s.hidden && s.edits) scopes.push([s.id, s.edits]); });
  Object.keys(site.siteEdits || {}).forEach((id) => scopes.push([id, site.siteEdits[id]]));
  scopes.forEach(([id, edits]) => {
    const root = scopeRoot(rootEl, id);
    if (!root) return;
    Object.keys(edits).forEach((path) => {
      const el = findByPath(root, path);
      if (el) applyOne(el, edits[path], mobile, preview);
    });
  });
}

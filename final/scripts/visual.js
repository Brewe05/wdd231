// Editor side of the visual tools: the colour picker (screen eyedropper, hex code, recent colours)
// and the style bar that appears when you click something in the preview.
import { FONTS, COLOR_FIELDS, darkKey } from './defaults.js';
import { editsFor, tidyEdits } from './edits.js';

function h(tag, props, ...children) {
  const el = document.createElement(tag);
  Object.entries(props || {}).forEach(([k, v]) => {
    if (v == null || v === false) return;
    if (k === 'class') el.className = v;
    else if (k === 'value') el.value = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'disabled' || k === 'hidden') el[k] = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  });
  children.flat(Infinity).forEach((c) => { if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c))); });
  return el;
}

/* ---------- colour history (kept in this browser) ---------- */

const HISTORY_KEY = 'wedding.colorHistory';
const HISTORY_MAX = 24;

/** '#abc', 'ABCDEF' or '#AbCdEf' -> '#abcdef'; anything else -> ''. */
export function toHex(v) {
  let s = String(v || '').trim().toLowerCase();
  if (s && s[0] !== '#') s = '#' + s;
  if (/^#[0-9a-f]{3}$/.test(s)) s = '#' + s.slice(1).split('').map((c) => c + c).join('');
  return /^#[0-9a-f]{6}$/.test(s) ? s : '';
}
export function getHistory() {
  try { const l = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); return Array.isArray(l) ? l.map(toHex).filter(Boolean).slice(0, HISTORY_MAX) : []; } catch (e) { return []; }
}
/** Puts a colour at the front of the recent colours. Call it when a colour is chosen for good, not on every drag. */
export function addToHistory(hex) {
  const c = toHex(hex);
  if (!c) return;
  const list = [c].concat(getHistory().filter((x) => x !== c)).slice(0, HISTORY_MAX);
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(list)); } catch (e) { /* ignore */ }
  window.dispatchEvent(new CustomEvent('colorhistory'));
}
export function clearHistory() {
  try { localStorage.removeItem(HISTORY_KEY); } catch (e) { /* ignore */ }
  window.dispatchEvent(new CustomEvent('colorhistory'));
}

/* ---------- picking a colour from the screen ---------- */

export const canPickFromScreen = () => typeof window.EyeDropper === 'function';
/** Opens the browser's eyedropper (Chrome / Edge): click any pixel on the screen, in any window. Returns '#rrggbb' or '' if cancelled. */
export async function pickFromScreen() {
  try { return toHex((await new window.EyeDropper().open()).sRGBHex); } catch (e) { return ''; }
}
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) {
    try { const t = h('textarea', { value: text, style: 'position:fixed;opacity:0' }); document.body.append(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok; } catch (e2) { return false; }
  }
}
/** Pick from the screen, remember it and copy the hex code. */
export async function pickAndCopy(toast) {
  const hex = await pickFromScreen();
  if (!hex) return '';
  addToHistory(hex);
  const copied = await copyText(hex);
  if (toast) toast(copied ? `Picked ${hex} and copied it.` : `Picked ${hex}.`);
  return hex;
}

/* ---------- the colour picker pop-up ---------- */

let pop = null;
export function closeColorPicker() {
  if (!pop) return;
  pop.cleanup();
  pop.el.remove();
  pop = null;
}

/**
 * Opens the colour picker next to `anchor`.
 *   onInput(hex)  - called while the colour changes (live preview)
 *   onCommit(hex) - called when a colour is chosen for good (it is then added to the recent colours)
 *   siteColors    - [{ label, value }] shown as "Website colours"
 */
export function openColorPicker(opts) {
  closeColorPicker();
  let cur = toHex(opts.value) || '#000000';
  let picking = false;
  const hexInput = h('input', { type: 'text', class: 'cp__hex', maxlength: 7, spellcheck: 'false', 'aria-label': 'Hex colour code', value: cur });
  const now = h('span', { class: 'cp__now', style: `background:${cur}` });
  const wheel = h('input', { type: 'color', class: 'cp__wheel', value: cur, 'aria-label': 'Colour wheel' });
  const recents = h('div', { class: 'cp__grid' });
  const copyBtn = h('button', { type: 'button', class: 'cp__btn', title: 'Copy the hex code' }, 'Copy');

  const swatch = (hex, label) => h('button', { type: 'button', class: 'cp__sw' + (hex === cur ? ' is-on' : ''), style: `background:${hex}`, title: (label ? label + ' · ' : '') + hex,
    'aria-label': (label || 'Colour') + ' ' + hex, onclick: () => set(hex, true) });

  function paintRecents() {
    const list = getHistory();
    recents.replaceChildren(...(list.length ? list.map((c) => swatch(c)) : [h('span', { class: 'cp__empty' }, 'Colours you pick will appear here.')]));
  }
  function set(hex, commit, keepText) {
    cur = hex;
    now.style.background = hex;
    wheel.value = hex;
    if (!keepText) hexInput.value = hex;
    hexInput.classList.remove('is-bad');
    if (opts.onInput) opts.onInput(hex);
    if (commit) { addToHistory(hex); if (opts.onCommit) opts.onCommit(hex); }
    paintRecents();
  }
  wheel.addEventListener('input', () => set(wheel.value, false));
  wheel.addEventListener('change', () => set(wheel.value, true));
  hexInput.addEventListener('input', () => {
    const v = toHex(hexInput.value);
    hexInput.classList.toggle('is-bad', !v && !!hexInput.value.trim());
    if (v) set(v, false, true);
  });
  hexInput.addEventListener('change', () => { const v = toHex(hexInput.value); if (v) set(v, true); else hexInput.value = cur; });
  hexInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); hexInput.blur(); } });
  copyBtn.addEventListener('click', async () => {
    const ok = await copyText(cur);
    if (opts.toast) opts.toast(ok ? `Copied ${cur}` : 'Could not copy. Select the code and press Ctrl+C.');
  });

  const eye = h('button', { type: 'button', class: 'cp__eye', disabled: !canPickFromScreen(),
    title: canPickFromScreen() ? 'Click any colour on your screen, in any window' : 'Picking from the screen needs Chrome or Edge' },
    '💧 Pick a colour from the screen');
  eye.addEventListener('click', async () => {
    picking = true;
    const hex = await pickFromScreen();
    setTimeout(() => { picking = false; }, 100);
    if (!hex) return;
    set(hex, true);
    const copied = await copyText(hex);
    if (opts.toast) opts.toast(copied ? `Picked ${hex} and copied it.` : `Picked ${hex}.`);
  });

  const site = (opts.siteColors || []).filter((c) => toHex(c.value));
  const el = h('div', { class: 'cp', role: 'dialog', 'aria-label': opts.title || 'Pick a colour' },
    h('div', { class: 'cp__top' }, now, hexInput, copyBtn),
    h('div', { class: 'cp__row' }, wheel, eye),
    h('p', { class: 'cp__h' }, 'Recent colours',
      h('button', { type: 'button', class: 'cp__clear', onclick: () => { clearHistory(); paintRecents(); } }, 'Clear')),
    recents,
    site.length ? h('p', { class: 'cp__h' }, 'Website colours') : null,
    site.length ? h('div', { class: 'cp__grid' }, site.map((c) => swatch(toHex(c.value), c.label))) : null,
    !canPickFromScreen() ? h('p', { class: 'cp__note' }, 'Tip: Chrome and Edge can pick any colour from your screen.') : null);
  document.body.append(el);
  paintRecents();

  const place = () => {
    const a = opts.anchor.getBoundingClientRect();
    const w = el.offsetWidth; const hgt = el.offsetHeight;
    let left = Math.min(Math.max(8, a.left), window.innerWidth - w - 8);
    let top = a.bottom + 8;
    if (top + hgt > window.innerHeight - 8) top = Math.max(8, a.top - hgt - 8);
    el.style.left = left + 'px'; el.style.top = top + 'px';
  };
  place();
  const onDown = (e) => { if (picking || el.contains(e.target) || opts.anchor.contains(e.target)) return; closeColorPicker(); };
  const onKey = (e) => { if (e.key === 'Escape') closeColorPicker(); };
  document.addEventListener('pointerdown', onDown, true);
  document.addEventListener('keydown', onKey);
  window.addEventListener('resize', place);
  const onHistory = () => paintRecents();
  window.addEventListener('colorhistory', onHistory);
  pop = { el, cleanup: () => {
    document.removeEventListener('pointerdown', onDown, true); document.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', place); window.removeEventListener('colorhistory', onHistory);
  } };
  hexInput.focus({ preventScroll: true }); hexInput.select();
}

/** The website's own colours, offered in the picker. */
export function siteColorList(theme) {
  const seen = new Set(); const out = [];
  COLOR_FIELDS.forEach((cf) => {
    [[cf.key, cf.label], [darkKey(cf.key), cf.label + ' (night)']].forEach(([k, label]) => {
      const v = toHex(theme.colors[k]);
      if (v && !seen.has(v)) { seen.add(v); out.push({ label, value: v }); }
    });
  });
  return out;
}

/** A small round colour button that opens the picker. `button.setColor(hex)` updates it from outside. */
export function colorButton(opts) {
  let value = toHex(opts.value) || '#000000';
  const dot = h('span', { class: 'cbtn__dot', style: `background:${value}` });
  const btn = h('button', { type: 'button', class: 'cbtn' + (opts.class ? ' ' + opts.class : ''), title: opts.title || 'Choose a colour', 'aria-label': opts.title || 'Choose a colour' },
    dot, opts.label ? h('span', { class: 'cbtn__label' }, opts.label) : null);
  btn.setColor = (hex) => { value = toHex(hex) || value; dot.style.background = value; };
  btn.addEventListener('click', () => {
    openColorPicker({
      anchor: btn, value, title: opts.title, toast: opts.toast, siteColors: opts.siteColors ? opts.siteColors() : [],
      onInput: (hex) => { btn.setColor(hex); if (opts.onInput) opts.onInput(hex); },
      onCommit: opts.onCommit
    });
  });
  return btn;
}

/** The "Colour history" card for the Design tab: recent colours (click one to copy its code) and the screen picker. */
export function historyCard(toast) {
  const grid = h('div', { class: 'cp__grid cp__grid--wide' });
  const wrap = h('div', null, grid);
  const paint = () => {
    const list = getHistory();
    grid.replaceChildren(...(list.length ? list.map((c) => h('button', { type: 'button', class: 'cp__sw cp__sw--big', style: `background:${c}`, title: `${c} · click to copy`, 'aria-label': 'Copy ' + c,
      onclick: async () => { const ok = await copyText(c); toast(ok ? `Copied ${c}` : c); } }, h('span', { class: 'cp__code' }, c)))
      : [h('span', { class: 'cp__empty' }, 'No colours yet. Pick one in the editor and it will be kept here.')]));
  };
  const eye = h('button', { type: 'button', class: 'btn btn--small', disabled: !canPickFromScreen(),
    title: canPickFromScreen() ? 'Click any colour on your screen' : 'Needs Chrome or Edge' }, '💧 Pick from screen');
  eye.addEventListener('click', async () => { await pickAndCopy(toast); });
  wrap.append(h('div', { class: 'row', style: 'margin-top:.8rem' }, eye,
    h('button', { type: 'button', class: 'btn btn--small btn--danger', onclick: () => clearHistory() }, 'Clear history')));
  paint();
  const onChange = () => { if (!wrap.isConnected) window.removeEventListener('colorhistory', onChange); else paint(); };
  window.addEventListener('colorhistory', onChange);
  return wrap;
}

/* ---------- the style bar for the selected item ---------- */

const ALIGNS = [['left', '⇤', 'Align left'], ['center', '↔', 'Centre'], ['right', '⇥', 'Align right']];

/**
 * deps: { mount, getSite, change, sendToFrame, toast, editBlock, siteColors }
 * Returns { show(msg), hide(), move(msg) }.
 */
export function createElementBar(deps) {
  const bar = deps.mount;
  let cur = null;

  const label = h('span', { class: 'elbar__label' });
  const where = h('span', { class: 'elbar__where' });
  const font = h('select', { class: 'elbar__font', 'aria-label': 'Font' },
    h('option', { value: '' }, 'Font…'), ...Object.keys(FONTS).map((k) => h('option', { value: k }, FONTS[k].label.replace(/ \(.*\)/, ''))));
  const size = h('input', { type: 'number', class: 'elbar__size', min: 8, max: 220, step: 1, 'aria-label': 'Text size in pixels' });
  const less = h('button', { type: 'button', class: 'elbar__btn', title: 'Smaller text', 'aria-label': 'Smaller text' }, 'A−');
  const more = h('button', { type: 'button', class: 'elbar__btn', title: 'Bigger text', 'aria-label': 'Bigger text' }, 'A+');
  const bold = h('button', { type: 'button', class: 'elbar__btn elbar__btn--b', title: 'Bold', 'aria-label': 'Bold' }, 'B');
  const italic = h('button', { type: 'button', class: 'elbar__btn elbar__btn--i', title: 'Italic', 'aria-label': 'Italic' }, 'I');
  const aligns = ALIGNS.map(([v, ch, t]) => h('button', { type: 'button', class: 'elbar__btn', title: t, 'aria-label': t, onclick: () => patch({ align: v }) }, ch));
  const textColor = colorButton({ label: 'Text', title: 'Text colour', toast: deps.toast, siteColors: deps.siteColors, onInput: (hex) => patch({ color: hex }) });
  const fillColor = colorButton({ label: 'Fill', title: 'Background colour', toast: deps.toast, siteColors: deps.siteColors, onInput: (hex) => patch({ bg: hex }) });
  const noFill = h('button', { type: 'button', class: 'elbar__btn', title: 'Remove the fill colour', 'aria-label': 'Remove fill colour' }, '✕');
  const parent = h('button', { type: 'button', class: 'elbar__btn elbar__btn--wide', title: 'Select the box around this item' }, '↑ Parent');
  const edit = h('button', { type: 'button', class: 'elbar__btn elbar__btn--wide', title: 'Change the words and pictures of this block' }, '✎ Edit block');
  const hide = h('button', { type: 'button', class: 'elbar__btn elbar__btn--wide' }, 'Hide');
  const reset = h('button', { type: 'button', class: 'elbar__btn elbar__btn--wide', title: 'Put this item back to normal' }, '↺ Reset');
  const close = h('button', { type: 'button', class: 'elbar__btn', title: 'Done (Esc)', 'aria-label': 'Done' }, '✕');

  const group = (...kids) => h('span', { class: 'elbar__group' }, ...kids);
  const row1 = h('div', { class: 'elbar__row' }, label, where,
    group(font), group(less, size, more), group(bold, italic), group(...aligns), group(textColor, fillColor, noFill));
  const row2 = h('div', { class: 'elbar__row elbar__row--sub' }, parent, edit, hide, reset, close,
    h('span', { class: 'elbar__hint' }, 'Drag it to move · arrow keys nudge (Shift = 10) · Esc when done · Ctrl+click opens a link'));
  bar.replaceChildren(row1, row2);

  /** Saves a change for the selected item. Position and size are kept separately for phone and computer layouts. */
  function patchFor(m, changes) {
    deps.change((s) => {
      const edits = editsFor(s, m.id, true);
      const e = edits[m.path] || (edits[m.path] = {});
      Object.keys(changes).forEach((k) => {
        const v = changes[k];
        const gone = v === undefined || v === null || (v === 0 && (k === 'x' || k === 'y'));
        if (m.mobile && (k === 'size' || k === 'x' || k === 'y')) {
          e.m = e.m || {};
          if (gone) delete e.m[k]; else e.m[k] = v;
          if (!Object.keys(e.m).length) delete e.m;
        } else if (gone) delete e[k]; else e[k] = v;
      });
      if (!Object.keys(e).length) delete edits[m.path];
      tidyEdits(s, m.id);
    }, { key: 'edit-' + m.id + m.path + Object.keys(changes).join(','), rerender: false });
  }
  const patch = (changes) => { if (cur) patchFor(cur, changes); };

  font.addEventListener('change', () => patch({ font: font.value || undefined }));
  const setSize = (n) => { if (Number.isFinite(n)) patch({ size: Math.min(220, Math.max(8, Math.round(n))) }); };
  size.addEventListener('input', () => { const n = Number(size.value); if (n >= 8) setSize(n); });
  less.addEventListener('click', () => cur && setSize(cur.style.size - 2));
  more.addEventListener('click', () => cur && setSize(cur.style.size + 2));
  bold.addEventListener('click', () => cur && patch({ bold: !cur.style.bold }));
  italic.addEventListener('click', () => cur && patch({ italic: !cur.style.italic }));
  noFill.addEventListener('click', () => patch({ bg: undefined }));
  parent.addEventListener('click', () => deps.sendToFrame({ type: 'selectParent' }));
  edit.addEventListener('click', () => cur && deps.editBlock(cur.id));
  hide.addEventListener('click', () => cur && patch({ hide: cur.edit && cur.edit.hide ? undefined : true }));
  reset.addEventListener('click', () => {
    if (!cur) return;
    const m = cur;
    deps.change((s) => { const edits = editsFor(s, m.id); if (edits) delete edits[m.path]; tidyEdits(s, m.id); }, { rerender: false });
    deps.toast('Item put back to normal.', { action: { label: 'Undo', fn: deps.undo } });
  });
  close.addEventListener('click', () => { deps.sendToFrame({ type: 'clearSelection' }); hideBar(); });

  function show(msg) {
    cur = msg;
    bar.hidden = false;
    label.textContent = msg.label;
    where.textContent = msg.mobile ? '📱 Phone layout' : '💻 Computer layout';
    where.title = 'Size and position are saved separately for phones and computers. Switch with the Desktop / Phone buttons.';
    const active = document.activeElement;
    if (active !== font) font.value = msg.style.font || '';
    if (active !== size) size.value = Math.round(msg.style.size);
    bold.classList.toggle('is-on', !!msg.style.bold);
    italic.classList.toggle('is-on', !!msg.style.italic);
    ALIGNS.forEach(([v], i) => aligns[i].classList.toggle('is-on', msg.style.align === v));
    textColor.setColor(msg.style.color);
    fillColor.setColor(msg.style.bg || '#ffffff');
    fillColor.classList.toggle('is-unset', !msg.style.bg);
    noFill.hidden = !(msg.edit && msg.edit.bg);
    const texty = !!msg.hasText;
    [font, less, size, more, bold, italic, ...aligns, textColor].forEach((c) => { c.hidden = !texty; });
    parent.hidden = !msg.hasParent;
    edit.hidden = msg.id.startsWith('@');
    hide.textContent = msg.edit && msg.edit.hide ? 'Show' : 'Hide';
    reset.disabled = !msg.edit;
  }
  function hideBar() { cur = null; bar.hidden = true; closeColorPicker(); }
  return {
    show, hide: hideBar, current: () => cur,
    move(m) { patchFor(m, { x: m.x, y: m.y }); }
  };
}

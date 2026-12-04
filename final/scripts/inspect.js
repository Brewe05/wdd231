// Preview-only (runs inside the editor's preview frame): click any text or picture to select it,
// drag it to a new position, or nudge it with the arrow keys. The editor shows the style bar for the selection.
import { FONTS } from './defaults.js';
import { scopeOf, pathOf, findByPath, scopeRoot, editsFor, isMobileWidth } from './edits.js';

const TAG_NAMES = {
  h1: 'Heading', h2: 'Heading', h3: 'Heading', h4: 'Heading', h5: 'Heading', h6: 'Heading', p: 'Paragraph', a: 'Link', button: 'Button',
  li: 'List item', img: 'Picture', svg: 'Icon', span: 'Text', div: 'Box', label: 'Label', dt: 'Label', dd: 'Text', legend: 'Label',
  input: 'Field', select: 'Field', textarea: 'Field', strong: 'Text', em: 'Text', small: 'Small text', time: 'Text', ul: 'List', ol: 'List',
  section: 'Section', nav: 'Menu', header: 'Header', footer: 'Footer', figure: 'Picture', blockquote: 'Quote', output: 'Text', dl: 'List'
};
const hexOf = (n) => '#' + n.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
function colorOf(css) {
  const m = /rgba?\(([^)]+)\)/.exec(css || '');
  if (!m) return null;
  const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
  if (p.length >= 4 && p[3] === 0) return null; // transparent
  return hexOf(p.slice(0, 3));
}
const round1 = (n) => Math.round(n * 10) / 10;

export function initInspector({ getSite, toParent, onBlock }) {
  const mk = (cls) => { const d = document.createElement('div'); d.className = cls; document.body.append(d); return d; };
  const hoverBox = mk('inspect-hover');
  const selBox = mk('inspect-sel');
  const chip = document.createElement('span'); chip.className = 'inspect-chip'; selBox.append(chip);
  const place = (box, el) => {
    if (!el || !el.isConnected) { box.style.display = 'none'; return; }
    const r = el.getBoundingClientRect();
    Object.assign(box.style, { display: 'block', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  };

  let sel = null;       // { id, path, el, pos }
  let press = null;     // a pointer is down on an element
  let dragging = false;
  let swallowClick = false;

  /** The text/picture under a node: the nearest box that is not inline, inside a block / header / footer / menu. */
  function pick(node) {
    let el = node && node.nodeType === 1 ? node : node && node.parentElement;
    while (el && el !== document.body && el !== document.documentElement) {
      if (el.classList && (el.classList.contains('inspect-hover') || el.classList.contains('inspect-sel'))) return null;
      const sc = scopeOf(el);
      if (!sc || el === sc.root) return null;
      const d = getComputedStyle(el).display;
      if (d !== 'inline' && d !== 'contents') return { el, sc };
      el = el.parentElement;
    }
    return null;
  }

  const current = (id, path) => {
    const e = (editsFor(getSite(), id) || {})[path] || {};
    const m = (isMobileWidth() && e.m) || {};
    return { x: m.x != null ? m.x : (e.x || 0), y: m.y != null ? m.y : (e.y || 0) };
  };

  function snapshot() {
    const { el, id, path } = sel;
    const cs = getComputedStyle(el);
    const fam = cs.fontFamily.split(',')[0].replace(/["']/g, '').trim().toLowerCase();
    const font = Object.keys(FONTS).find((k) => FONTS[k].css.split(',')[0].replace(/["']/g, '').trim().toLowerCase() === fam) || '';
    const tag = el.tagName.toLowerCase();
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    const align = cs.textAlign === 'center' ? 'center' : cs.textAlign === 'right' || cs.textAlign === 'end' ? 'right' : 'left';
    const parent = pick(el.parentElement);
    const e = (editsFor(getSite(), id) || {})[path] || {};
    const phone = isMobileWidth() && e.m ? e.m : {};
    // A saved edit wins over the computed style, which can still be mid-transition right after the page was redrawn.
    const pickVal = (saved, computed) => (saved !== undefined && saved !== null ? saved : computed);
    return {
      type: 'element', id, path, tag, mobile: isMobileWidth(),
      label: (TAG_NAMES[tag] || 'Item') + (text ? ' · ' + (text.length > 26 ? text.slice(0, 26) + '…' : text) : ''),
      hasText: !!text && tag !== 'img', isLink: tag === 'a' || !!el.closest('a'), hasParent: !!parent,
      style: {
        font: pickVal(e.font, font), size: pickVal(phone.size !== undefined ? phone.size : e.size, Math.round(parseFloat(cs.fontSize) * 10) / 10),
        color: pickVal(e.color, colorOf(cs.color) || '#000000'), bg: pickVal(e.bg, colorOf(cs.backgroundColor)),
        bold: pickVal(e.bold, parseInt(cs.fontWeight, 10) >= 600), italic: pickVal(e.italic, cs.fontStyle === 'italic'), align: pickVal(e.align, align)
      },
      edit: (editsFor(getSite(), id) || {})[path] || null
    };
  }

  function mark() {
    document.querySelectorAll('[data-inspect-sel]').forEach((n) => n.removeAttribute('data-inspect-sel'));
    if (sel && sel.el) sel.el.setAttribute('data-inspect-sel', '');
    place(selBox, sel && sel.el);
    if (sel) chip.textContent = (TAG_NAMES[sel.el.tagName.toLowerCase()] || 'Item');
  }

  function select(el, sc) {
    const path = pathOf(el, sc.root);
    if (path == null) return;
    sel = { id: sc.id, path, el, pos: null };
    mark();
    toParent(snapshot());
  }
  function clear(notify) {
    sel = null; dragging = false; press = null;
    mark();
    if (notify !== false) toParent({ type: 'element', none: true });
  }
  /** After the page was redrawn: find the selected item again (by its path) and refresh the style bar. */
  function refresh() {
    hoverBox.style.display = 'none';
    if (!sel) return;
    const root = scopeRoot(document, sel.id);
    const el = root && findByPath(root, sel.path);
    if (!el) { clear(true); return; }
    sel.el = el; sel.pos = null;
    mark();
    toParent(snapshot());
  }

  /* ----- clicking & dragging ----- */
  document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.ctrlKey || e.metaKey) return;
    const p = pick(e.target);
    if (!p) { press = null; return; }
    e.preventDefault(); // no text selection while dragging
    if (!sel || sel.el !== p.el) select(p.el, p.sc);
    const base = sel.pos || current(sel.id, sel.path);
    press = { x: e.clientX, y: e.clientY, base, id: sel.id, path: sel.path, id2: e.pointerId };
  }, true);

  window.addEventListener('pointermove', (e) => {
    if (press && sel) {
      const dx = e.clientX - press.x; const dy = e.clientY - press.y;
      if (!dragging && Math.hypot(dx, dy) < 5) return;
      dragging = true;
      const nx = round1(press.base.x + (dx / window.innerWidth) * 100);
      const ny = Math.round(press.base.y + dy);
      sel.pos = { x: nx, y: ny };
      if (getComputedStyle(sel.el).display === 'inline') sel.el.style.display = 'inline-block';
      sel.el.style.translate = `${nx}vw ${ny}px`;
      place(selBox, sel.el);
      document.body.classList.add('is-dragging');
      return;
    }
    if (e.buttons) return;
    const p = pick(e.target);
    if (p && (!sel || p.el !== sel.el)) place(hoverBox, p.el); else hoverBox.style.display = 'none';
  }, true);

  window.addEventListener('pointerup', () => {
    document.body.classList.remove('is-dragging');
    if (press && dragging && sel) {
      swallowClick = true;
      toParent({ type: 'move', id: sel.id, path: sel.path, x: sel.pos.x, y: sel.pos.y, mobile: isMobileWidth() });
    }
    press = null; dragging = false;
  }, true);
  window.addEventListener('pointercancel', () => { press = null; dragging = false; document.body.classList.remove('is-dragging'); }, true);

  // A click that selected something should not follow a link, submit a form, etc. (Ctrl/Cmd+click still follows links.)
  document.addEventListener('click', (e) => {
    if (swallowClick) { swallowClick = false; e.preventDefault(); e.stopPropagation(); return; }
    if (e.ctrlKey || e.metaKey) return;
    const p = pick(e.target);
    if (!p) { if (sel) clear(true); return; } // the block's own background: just select the block (handled by the page)
    e.preventDefault(); e.stopPropagation();
    if (onBlock && !p.sc.id.startsWith('@')) onBlock(p.sc.id);
  }, true);

  document.addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
    if ((e.ctrlKey || e.metaKey) && ['z', 'y'].includes(e.key.toLowerCase())) {
      e.preventDefault(); toParent({ type: 'key', key: e.key.toLowerCase(), shift: e.shiftKey }); return;
    }
    if (!sel) return;
    if (e.key === 'Escape') { clear(true); return; }
    const step = e.shiftKey ? 10 : 1;
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!dir) return;
    e.preventDefault();
    const base = sel.pos || current(sel.id, sel.path);
    const nx = round1(base.x + (dir[0] * step / window.innerWidth) * 100);
    const ny = base.y + dir[1] * step;
    sel.pos = { x: nx, y: ny };
    if (getComputedStyle(sel.el).display === 'inline') sel.el.style.display = 'inline-block';
    sel.el.style.translate = `${nx}vw ${ny}px`;
    place(selBox, sel.el);
    toParent({ type: 'move', id: sel.id, path: sel.path, x: nx, y: ny, mobile: isMobileWidth() });
  }, true);

  const reposition = () => { place(selBox, sel && sel.el); hoverBox.style.display = 'none'; };
  window.addEventListener('scroll', reposition, { passive: true, capture: true });
  window.addEventListener('resize', reposition);

  /** Messages from the editor: 'selectParent' | 'clearSelection'. */
  function handleMessage(m) {
    if (m.type === 'clearSelection') clear(false);
    else if (m.type === 'selectParent' && sel) {
      const p = pick(sel.el.parentElement);
      if (p) select(p.el, p.sc);
    }
  }
  return { refresh, clear, handleMessage, current: () => sel };
}

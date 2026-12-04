// Entry point for every public page. Add ?preview=1 to show the admin's unpublished draft.
import { renderPage, refreshNight } from './render.js';
import { loadPublishedSite, readDraft, KEYS, forgetRsvpCache } from './store.js';
import { normalizeSite, CORE_PAGES } from './defaults.js';
import { initInspector } from './inspect.js';

const params = new URLSearchParams(window.location.search);
const preview = params.get('preview') === '1';
const pageKey = document.body.dataset.page || params.get('p') || 'index';
const root = document.getElementById('site-root');

let site = null;
let selected = null;
let nightOverride = null; // the editor can preview day or night colours
let inspector = null;     // preview only: click-to-select, drag and style (see inspect.js)

async function draw(keepScroll) {
  const y = window.scrollY;
  const done = await renderPage(root, site, pageKey, { preview, night: nightOverride });
  if (!done) return;
  if (keepScroll) window.scrollTo(0, y);
  if (selected) markSelected(selected, false);
  if (inspector) inspector.refresh();
}

function markSelected(id, scroll) {
  selected = id;
  document.querySelectorAll('.is-selected').forEach((el) => el.classList.remove('is-selected'));
  const el = id && document.querySelector(`[data-section-id="${CSS.escape(id)}"]`);
  if (!el) return;
  el.classList.add('is-selected');
  if (scroll) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Turns a link inside the preview into a page key, or null for other links.
function linkedPage(a) {
  const url = new URL(a.getAttribute('href'), window.location.href);
  if (url.origin !== window.location.origin) return null;
  const file = url.pathname.split('/').pop() || 'index.html';
  if (file === 'page.html') return { page: url.searchParams.get('p') || '', hash: url.hash };
  const key = Object.keys(CORE_PAGES).find((k) => CORE_PAGES[k] === file);
  return key ? { page: key, hash: url.hash } : null;
}

function setupPreview() {
  document.documentElement.classList.add('is-preview');
  const toParent = (msg) => { if (window.parent !== window) window.parent.postMessage(msg, window.location.origin); };

  window.addEventListener('message', (e) => {
    if (e.origin !== window.location.origin || !e.data || typeof e.data !== 'object') return;
    if (e.data.type === 'site') {
      if (e.data.night !== undefined) nightOverride = e.data.night;
      site = normalizeSite(e.data.site);
      if (e.data.refreshRsvps) forgetRsvpCache(true);
      draw(true);
    } else if (e.data.type === 'select') {
      markSelected(e.data.id, true);
    } else if (inspector) {
      inspector.handleMessage(e.data);
    }
  });
  // A preview opened in its own tab follows the editor through localStorage.
  window.addEventListener('storage', (e) => {
    if (e.key === KEYS.draft && e.newValue) {
      try { site = normalizeSite(JSON.parse(e.newValue)); draw(true); } catch (err) { /* ignore */ }
    }
  });

  root.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (a) {
      const target = linkedPage(a);
      const sameAnchor = a.getAttribute('href').startsWith('#');
      if (sameAnchor) return;
      e.preventDefault();
      if (target && target.page) {
        if (window.parent !== window) toParent({ type: 'navigate', page: target.page });
        else window.location.href = a.getAttribute('href') + (a.getAttribute('href').includes('?') ? '&' : '?') + 'preview=1';
      } else {
        window.open(a.href, '_blank', 'noopener');
      }
      return;
    }
    const sec = e.target.closest('[data-section-id]');
    if (sec) { markSelected(sec.dataset.sectionId, false); toParent({ type: 'selected', id: sec.dataset.sectionId }); }
  });
  inspector = initInspector({
    getSite: () => site, toParent,
    onBlock: (id) => { markSelected(id, false); toParent({ type: 'selected', id, fromElement: true }); }
  });
  toParent({ type: 'ready', page: pageKey });
}

window.setInterval(refreshNight, 60000); // switches to the night colours in the evening

(async function start() {
  if (preview) {
    setupPreview();
    const draft = readDraft();
    site = draft ? normalizeSite(draft) : await loadPublishedSite();
  } else {
    site = await loadPublishedSite();
  }
  await draw(false);
  if (window.location.hash && !preview) {
    const el = document.getElementById(window.location.hash.slice(1));
    if (el) el.scrollIntoView();
  }
})();

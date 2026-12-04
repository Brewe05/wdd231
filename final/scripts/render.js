// Builds every public page from the site data and wires up the interactive parts.
import {
  esc, inline, rich, safeUrl, setTokens, fillTokens, normName, REL_LABELS,
  mergeGuests, buildPlan, seatsNeeded, seatSentence, checkRsvp,
  isOnGuestList, unlistedMembers, unlistedMessage, NOT_ON_LIST_NOTE
} from './core.js';
import { applyEdits, isMobileWidth } from './edits.js';
import { pageHref, SECTION_TYPES, FONTS, darkKey, isNightNow } from './defaults.js';
import { getAllRsvps, getMyReplies, submitRsvp, getVisits, bumpVisits, newId, forgetRsvpCache, preloadPhotos, photoSrc } from './store.js';

const $ = (s, c) => (c || document).querySelector(s);
const $$ = (s, c) => Array.from((c || document).querySelectorAll(s));
const safeSrc = (src) => (/^\s*javascript:/i.test(String(src || '')) ? '' : photoSrc(src));

/* ---------- small icons (stroke style, like the Wedding Lens app) ---------- */

const ICONS = {
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>'
};
const icon = (name) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.star}</svg>`;
const ORNAMENT = `<div class="ornament" aria-hidden="true"><span></span>${icon('heart')}<span></span></div>`;
const PAGE_ICONS = { index: 'heart', story: 'book', details: 'pin' };

/** The link to the Wedding Lens app, or null when none is set. */
function lensInfo(site) {
  const s = site.settings;
  const href = String(s.lensUrl || '').trim();
  if (!/^https?:\/\//i.test(href)) return null;
  return { href: esc(href), attrs: s.lensNewTab ? ' target="_blank" rel="noopener"' : '', label: esc(s.lensLabel || 'Wedding Lens') };
}

function cssUrl(src) {
  const s = String(src || '').trim();
  if (!s || /^\s*(javascript|vbscript):/i.test(s)) return '';
  const resolved = photoSrc(s).replace(/["\\\r\n]/g, '');
  if (!resolved || /^(https?:|data:|blob:)/i.test(resolved)) return resolved;
  try { return new URL(resolved, document.baseURI).href; } catch (e) { return ''; } // relative to the page, not the stylesheet
}

/** Pushes the theme into CSS variables (the same approach as the Wedding Lens app). */
export function applyTheme(theme, night, el) {
  const root = el || document.documentElement;
  const c = theme.colors;
  const pick = (k) => (night ? c[darkKey(k)] : c[k]);
  const set = (name, value) => root.style.setProperty(name, value);
  set('--primary', pick('primary'));
  set('--on-primary', pick('buttonText'));
  set('--bg', pick('background'));
  set('--card', pick('card'));
  set('--text', pick('text'));
  set('--muted', pick('muted'));
  set('--accent', pick('accent'));
  set('--heading-font', (FONTS[theme.headingFont] || FONTS.classic).css);
  set('--body-font', (FONTS[theme.bodyFont] || FONTS.baskerville).css);
  set('--radius', theme.radius + 'px');
  root.style.fontSize = theme.baseFontSize + 'px';
  root.style.colorScheme = night ? 'dark' : 'light';
  root.dataset.night = night ? '1' : '0';
  root.dataset.underline = theme.headingUnderline;
  const url = cssUrl(theme.backgroundImageUrl);
  set('--bg-image', url ? `url("${url}")` : 'none');
  set('--bg-blur', theme.backgroundBlur + 'px');
  set('--bg-opacity', String(theme.backgroundOpacity));
  set('--veil', String(theme.backgroundVeil));
  set('--hero-overlay', String(theme.heroOverlay));
  root.classList.toggle('has-bg', !!url);
  if (!el) {
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', pick('background'));
    let style = document.getElementById('admin-custom-css');
    if (!style) { style = document.createElement('style'); style.id = 'admin-custom-css'; document.head.appendChild(style); }
    const css = String(theme.customCss || '').replace(/<\/style/gi, '');
    if (style.textContent !== css) style.textContent = css;
  }
}

let lastTheme = null; // { theme, night } so the page can switch to night colours without a reload
export function refreshNight() {
  if (!lastTheme || lastTheme.forced != null) return;
  const night = isNightNow(lastTheme.theme);
  if (night !== lastTheme.night) { lastTheme.night = night; applyTheme(lastTheme.theme, night); }
}

const NEEDS_RSVPS = new Set(['rsvp', 'guestList', 'seatingChart', 'confirm']);
let cleanups = [];
let ticket = 0;

/** Render one page into root. Returns false when a newer render replaced this one. */
export async function renderPage(root, site, pageKey, opts) {
  const options = opts || {};
  const mine = ++ticket;
  // Replies are only fetched for pages that show them (RSVP form, guest list, seating chart, confirmation).
  const pageData = site.pages[pageKey];
  const wantsRsvps = !!pageData && pageData.sections.some((x) => !x.hidden && NEEDS_RSVPS.has(x.type));
  const [rsvps] = await Promise.all([wantsRsvps ? getAllRsvps() : Promise.resolve([]), preloadPhotos(site)]);
  if (mine !== ticket) return false;

  cleanups.forEach((fn) => { try { fn(); } catch (e) { /* ignore */ } });
  cleanups = [];

  const page = site.pages[pageKey];
  setTokens(site.settings);
  const night = options.night != null ? !!options.night : isNightNow(site.theme);
  applyTheme(site.theme, night);
  lastTheme = { theme: site.theme, night, forced: options.night != null ? night : null };
  document.title = page ? fillTokens(page.title) : 'Page not found';

  const guests = mergeGuests(site.guests, rsvps);
  const plan = buildPlan(guests, site.settings.maxSeats, site.settings.seatsPerRow);
  const ctx = { site, pageKey, guests, plan, preview: !!options.preview };

  const sections = page ? page.sections.filter((s) => !s.hidden) : [];
  let body;
  if (!page) {
    body = `<section class="page-hero"><div class="wrap"><h1 class="page-hero__title">Page not found</h1>
      <p class="page-hero__lead">This page does not exist. <a class="light-link" href="index.html">Go to the home page</a>.</p></div></section>`;
  } else if (!sections.length) {
    body = `<section class="section"><div class="wrap"><p class="empty">${ctx.preview
      ? 'This page has no visible blocks yet. Drag a block from the editor onto the page list.'
      : 'Nothing here yet.'}</p></div></section>`;
  } else {
    body = sections.map((s) => renderSection(s, ctx)).join('');
  }
  const firstType = sections[0] && sections[0].type;
  const hasHero = !page || firstType === 'hero' || firstType === 'pageHero' || firstType === 'confirm';
  root.innerHTML = '<div class="bg-image" aria-hidden="true"></div><div class="bg-veil" aria-hidden="true"></div>' +
    `<div class="site">${header(site, pageKey, hasHero)}<main id="main">${body}</main>${footer(site)}</div>${bottomNav(site, pageKey)}`;

  initChrome(root, ctx);
  initCountdown(root, site);
  initRsvp(root, ctx);
  initGuestList(root, ctx);
  initChart(root, ctx);
  await initConfirm(root, ctx);
  initReveal(root, ctx);
  applyEdits(root, site, pageKey, !!options.preview); // text styles / positions set in the editor
  lastEdit = { root, site, pageKey, preview: !!options.preview, mobile: isMobileWidth() };
  return true;
}

// Phone and computer layouts can have different sizes and positions, so re-apply when the screen crosses that line.
let lastEdit = null;
window.addEventListener('resize', () => {
  if (lastEdit && isMobileWidth() !== lastEdit.mobile) {
    lastEdit.mobile = isMobileWidth();
    applyEdits(lastEdit.root, lastEdit.site, lastEdit.pageKey, lastEdit.preview);
  }
});

/* ---------- Header, footer & mobile bar ---------- */

function header(site, pageKey, hasHero) {
  const s = site.settings;
  const L = lensInfo(site);
  const items = site.nav.filter((n) => n.show !== false && site.pages[n.page]).map((n) =>
    `<li><a href="${pageHref(n.page)}"${n.page === pageKey ? ' aria-current="page"' : ''}>${esc(fillTokens(n.label))}</a></li>`).join('');
  const pill = L && s.lensInHeader !== false
    ? `<a class="lens-pill" href="${L.href}"${L.attrs}>${icon('camera')}<span>${L.label}</span></a>` : '';
  return `<a class="skip-link" href="#main">Skip to main content</a>
  <header class="site-header${hasHero ? ' has-hero' : ''}">
    <div class="header-inner">
      <a class="brand" href="index.html" aria-label="${esc(s.brandName)} – home">
        <span class="brand-mark" aria-hidden="true">${esc(s.monogram)}</span>
        <span class="brand-text"><span class="brand-name">${esc(s.brandName)}</span><span class="brand-sub">${esc(fillTokens(s.brandSub))}</span></span>
      </a>
      <nav class="site-nav" id="site-nav" aria-label="Main"><ul>${items}</ul></nav>
      ${pill}
    </div>
  </header>`;
}

/** Phone-style tab bar, like the Wedding Lens app. */
function bottomNav(site, pageKey) {
  const L = lensInfo(site);
  const items = site.nav.filter((n) => n.show !== false && site.pages[n.page]).map((n) =>
    `<a href="${pageHref(n.page)}"${n.page === pageKey ? ' aria-current="page"' : ''}>${icon(PAGE_ICONS[n.page] || 'star')}<span>${esc(fillTokens(n.label))}</span></a>`);
  if (L) items.push(`<a href="${L.href}"${L.attrs}>${icon('camera')}<span>${L.label}</span></a>`);
  return `<nav class="bottom-nav" aria-label="Quick menu">${items.join('')}</nav>`;
}

function footer(site) {
  const s = site.settings;
  const L = lensInfo(site);
  const links = (s.footerLinks || []).filter((l) => l && l.label).map((l) => (l.href
    ? `<li><a href="${esc(safeUrl(l.href))}">${inline(l.label)}</a></li>`
    : `<li><span>${inline(l.label)}</span></li>`));
  if (L && s.lensInFooter !== false) links.push(`<li><a href="${L.href}"${L.attrs}>${icon('camera')} ${L.label}</a></li>`);
  return `<footer class="site-footer"><div class="wrap footer-inner">
      <div class="footer-mark" aria-hidden="true">${esc(s.monogram)}</div>
      <p class="footer-names">${inline(s.brandName)}</p>
      ${ORNAMENT}
      <p class="footer-couple">${inline(s.footerCouple)}</p>
      ${links.length ? `<ul class="footer-links">${links.join('')}</ul>` : ''}
      <p class="footer-copy">&copy; ${new Date().getFullYear()} ${inline(s.copyright)}</p>
    </div></footer>`;
}

/* ---------- Sections ---------- */

function attrs(sec, ctx, cls) {
  const label = SECTION_TYPES[sec.type] ? SECTION_TYPES[sec.type].label : sec.type;
  const anchorId = sec.anchor || (sec.type === 'rsvp' ? 'rsvp' : '');
  const anchor = anchorId ? ` id="${esc(anchorId)}"` : '';
  const preview = ctx.preview ? ` data-section-label="${esc(label)}"` : '';
  return `class="${cls}${sec.tint ? ' section--tint' : ''}"${anchor} data-section-id="${esc(sec.id)}"${preview}`;
}
const title = (text, tag) => (text ? `<${tag || 'h2'} class="section__title">${inline(text)}</${tag || 'h2'}>` : '');
const eyebrow = (text) => (text ? `<p class="eyebrow">${inline(text)}</p>` : '');
const lead = (text) => (text ? `<div class="section__lead">${rich(text)}</div>` : '');
const facts = (list) => (list && list.length ? `<dl class="event-facts">${list.map((f) =>
  `<div><dt>${inline(f.label)}</dt><dd>${inline(f.value)}</dd></div>`).join('')}</dl>` : '');
const figure = (src, alt, caption, cls) => (safeSrc(src) ? `<figure class="${cls}">
  <img src="${esc(safeSrc(src))}" alt="${esc(fillTokens(alt))}" loading="lazy" decoding="async">
  ${caption ? `<figcaption>${inline(caption)}</figcaption>` : ''}</figure>` : '');

const RENDERERS = {
  hero(sec, ctx, d) {
    const names = inline(d.names).replace(/ &amp; /g, ' <span class="amp">&amp;</span> ');
    const L = lensInfo(ctx.site);
    const rsvpSec = ((ctx.site.pages.index || {}).sections || []).find((x) => x.type === 'rsvp' && !x.hidden);
    const rsvpHref = rsvpSec ? (ctx.pageKey === 'index' ? '' : pageHref('index')) + '#' + (rsvpSec.anchor || 'rsvp') : '';
    const actions = [
      d.rsvpButton && rsvpHref ? `<a class="btn btn--light" href="${esc(rsvpHref)}">${inline(d.rsvpButton)}</a>` : '',
      d.lensButton && L ? `<a class="btn btn--glass" href="${L.href}"${L.attrs}>${icon('camera')} ${inline(d.lensButton)}</a>` : ''
    ].join('');
    return `<section ${attrs(sec, ctx, 'hero')}>
      <div class="hero__inner">
        <div class="hero__top">
          ${d.eyebrow ? `<p class="hero__eyebrow">${inline(d.eyebrow)}</p>` : ''}
          <h1 class="hero__names">${names}</h1>
          ${ORNAMENT}
          ${d.details ? `<p class="hero__details">${inline(d.details)}</p>` : ''}
        </div>
        <div class="hero__bottom">
          ${d.countdown ? '<ul class="countdown" data-countdown aria-label="Countdown to the wedding day"></ul>' : ''}
          ${d.note ? `<p class="hero__note">${inline(d.note)}</p>` : ''}
          ${actions ? `<div class="hero__actions">${actions}</div>` : ''}
        </div>
      </div>
      ${d.scrollCue ? `<button class="scroll-cue" type="button" data-scroll-cue aria-label="Scroll down">${icon('chevron')}</button>` : ''}
    </section>`;
  },
  pageHero(sec, ctx, d) {
    return `<section ${attrs(sec, ctx, 'page-hero')}><div class="wrap">
      ${d.eyebrow ? `<p class="hero__eyebrow">${inline(d.eyebrow)}</p>` : ''}
      <h1 class="page-hero__title">${inline(d.title)}</h1>
      ${ORNAMENT}
      ${d.lead ? `<p class="page-hero__lead">${inline(d.lead)}</p>` : ''}
    </div></section>`;
  },
  lens(sec, ctx, d) {
    const L = lensInfo(ctx.site);
    const art = safeSrc(d.src)
      ? `<img src="${esc(safeSrc(d.src))}" alt="${esc(fillTokens(d.alt))}" loading="lazy" decoding="async">`
      : `<div class="lens-art" aria-hidden="true"><span class="lens-art__ring lens-art__ring--1"></span><span class="lens-art__ring lens-art__ring--2"></span><span class="lens-art__core">${icon('camera')}</span></div>`;
    return `<section ${attrs(sec, ctx, 'section lens-section')}><div class="wrap"><div class="lens-card">
      <div class="lens-card__text">
        ${eyebrow(d.eyebrow)}${title(d.title)}${rich(d.body)}
        ${L && d.buttonLabel ? `<a class="btn btn--primary btn--inline" href="${L.href}"${L.attrs}>${icon('camera')} ${inline(d.buttonLabel)} ${icon('arrow')}</a>` : ''}
        ${!L && ctx.preview ? '<p class="hint">Add the Wedding Lens link under Settings → Wedding Lens app to show the button.</p>' : ''}
      </div>
      <div class="lens-card__art">${art}</div>
    </div></div></section>`;
  },
  rsvp(sec, ctx, d) {
    const s = ctx.site.settings;
    return `<section ${attrs(sec, ctx, 'section section--rsvp')}>
      <div class="wrap"><div class="welcome-back" data-welcome hidden aria-live="polite">
        <h2 data-welcome-title>Welcome back</h2><p data-welcome-text></p></div></div>
      <div class="wrap rsvp-layout">
        <div class="rsvp-intro">
          ${title(d.title)}
          ${rich(d.intro)}
          ${facts(d.facts)}
          ${d.deadline ? `<p class="note">${inline(d.deadline)}</p>` : ''}
          <p class="capacity" data-capacity aria-live="polite">Checking how many seats are still open&hellip;</p>
        </div>
        <form class="rsvp-form box" data-rsvp-form action="${pageHref('confirm')}" method="get">
          <h2 class="form-title">${inline(d.formTitle)}</h2>
          <fieldset class="form-step" data-step-main>
          <div class="field"><label for="name">Full name</label>
            <input type="text" id="name" name="name" required maxlength="100" autocomplete="name"></div>
          <div class="field"><label for="email">Email address</label>
            <input type="email" id="email" name="email" required maxlength="200" autocomplete="email"></div>
          <div class="field"><label for="phone">Mobile number <span class="hint-inline">(optional)</span></label>
            <input type="tel" id="phone" name="phone" maxlength="40" autocomplete="tel"></div>
          <div class="field"><label for="relationship">How do you know us?</label>
            <select id="relationship" name="relationship" required>
              <option value="">Please choose one</option>
              <option value="immediate">Immediate family</option>
              <option value="extended">Extended family</option>
              <option value="friend">Friend</option>
            </select></div>
          <fieldset class="field">
            <legend>${inline(d.attendQuestion)}</legend>
            <div class="radio-row">
              <label><input type="radio" name="attending" value="yes" required> ${inline(d.yesLabel)}</label>
              <label><input type="radio" name="attending" value="no" required> ${inline(d.noLabel)}</label>
            </div>
          </fieldset>
          <div class="field" data-party-field><label for="partySize">How many people are in your party?</label>
            <input type="number" id="partySize" name="partySize" min="1" max="${Number(s.maxPartySize) || 10}" value="1" required>
            ${d.partyHint ? `<p class="hint">${inline(d.partyHint)}</p>` : ''}</div>
          <div class="field">
            <label for="reason" data-reason-label><span data-reason-text>A message for the couple</span> <span class="hint-inline" data-reason-optional>(optional)</span></label>
            <textarea id="reason" name="reason" rows="4" maxlength="1000" aria-describedby="reason-hint"></textarea>
            <p class="hint" id="reason-hint" data-reason-hint>Dietary needs, a song request, or a note for us.</p>
          </div>
          </fieldset>
          <fieldset class="form-step" data-step-members hidden disabled>
            <h3 class="form-subtitle">Who is coming with you?</h3>
            <p class="hint" data-members-intro></p>
            <div data-members-list></div>
          </fieldset>
          <div class="alert" data-form-message hidden role="alert"></div>
          <button class="btn btn--ghost" type="button" data-members-back hidden>&larr; Back</button>
          <button class="btn btn--primary" type="submit" data-submit>${inline(d.submitLabel)}</button>
          ${d.formNote ? `<p class="form-note">${inline(d.formNote)}</p>` : ''}
        </form>
      </div>
    </section>`;
  },
  text(sec, ctx, d) {
    return `<section ${attrs(sec, ctx, 'section')}><div class="wrap prose${d.align === 'center' ? ' prose--center' : ''}">
      ${title(d.title)}${rich(d.body)}</div></section>`;
  },
  image(sec, ctx, d) {
    return `<section ${attrs(sec, ctx, 'section')}><div class="wrap${d.wide ? '' : ' wrap--narrow'}">
      ${title(d.title)}${figure(d.src, d.alt, d.caption, 'photo-figure box')}</div></section>`;
  },
  gallery(sec, ctx, d) {
    const imgs = (d.images || []).map((i) => figure(i.src, i.alt, i.caption, 'photo-figure box')).join('');
    return `<section ${attrs(sec, ctx, 'section')}><div class="wrap">
      ${title(d.title)}${lead(d.lead)}<div class="gallery">${imgs}</div></div></section>`;
  },
  storyBlock(sec, ctx, d) {
    return `<section ${attrs(sec, ctx, 'story-section')}><div class="wrap">
      <article class="story-block${d.side === 'right' ? ' story-block--reverse' : ''}">
        ${figure(d.src, d.alt, d.caption, 'story-figure')}
        <div class="story-text">${d.title ? `<h2>${inline(d.title)}</h2>` : ''}${rich(d.body)}</div>
      </article></div></section>`;
  },
  timeline(sec, ctx, d) {
    const items = (d.items || []).map((i) => `<li><time>${inline(i.time)}</time><div>
      <h3>${inline(i.title)}</h3>${i.text ? `<p>${inline(i.text)}</p>` : ''}</div></li>`).join('');
    return `<section ${attrs(sec, ctx, 'section')}><div class="wrap">${title(d.title)}<ol class="timeline">${items}</ol></div></section>`;
  },
  venue(sec, ctx, d) {
    return `<section ${attrs(sec, ctx, 'section')}><div class="wrap venue-layout">
      <div>${title(d.title)}${rich(d.body)}${facts(d.facts)}</div>
      ${figure(d.src, d.alt, d.caption, 'venue-figure')}</div></section>`;
  },
  rules(sec, ctx, d) {
    const items = (d.items || []).map((i) => `<li class="box"><strong>${inline(i.bold)}</strong> ${inline(i.text)}</li>`).join('');
    return `<section ${attrs(sec, ctx, 'section')}><div class="wrap">${title(d.title)}${lead(d.lead)}<ul class="rules-list">${items}</ul></div></section>`;
  },
  guestList(sec, ctx, d) {
    return `<section ${attrs(sec, ctx, 'section')}><div class="wrap">
      ${title(d.title)}${lead(d.lead)}
      <p class="capacity" data-guest-summary aria-live="polite">Loading the guest list&hellip;</p>
      <div class="filter-bar" data-guest-filters role="group" aria-label="Filter the guest list by relationship">
        <button class="filter-btn is-active" type="button" data-filter="all" aria-pressed="true">All guests</button>
        <button class="filter-btn" type="button" data-filter="immediate" aria-pressed="false">Immediate family</button>
        <button class="filter-btn" type="button" data-filter="extended" aria-pressed="false">Extended family</button>
        <button class="filter-btn" type="button" data-filter="friend" aria-pressed="false">Friends</button>
      </div>
      <p class="status-line" data-guest-status role="status"></p>
      <div class="guest-grid" data-guest-grid></div>
    </div>
    <dialog class="modal" data-guest-modal aria-labelledby="guest-modal-title">
      <div class="modal__head"><h2 id="guest-modal-title">Guest</h2>
        <button class="modal__close" type="button" data-modal-close aria-label="Close this window">&times;</button></div>
      <div class="modal__body" data-modal-body></div>
    </dialog></section>`;
  },
  seatingChart(sec, ctx, d) {
    return `<section ${attrs(sec, ctx, 'section')}><div class="wrap">
      ${title(d.title)}${lead(d.lead)}
      <div class="seat-legend">
        <span><span class="seat seat--immediate" aria-hidden="true"></span> Immediate family</span>
        <span><span class="seat seat--extended" aria-hidden="true"></span> Extended family</span>
        <span><span class="seat seat--friend" aria-hidden="true"></span> Friends</span>
        <span><span class="seat seat--empty" aria-hidden="true"></span> Open seat</span>
      </div>
      <div class="seat-chart box" data-seat-chart></div>
      ${d.note ? `<p class="chart-note">${inline(d.note)}</p>` : ''}
    </div></section>`;
  },
  attributions(sec, ctx, d) {
    const groups = (d.groups || []).map((g) => `${g.heading ? `<h3>${inline(g.heading)}</h3>` : ''}
      <ul>${String(g.items || '').split('\n').filter((l) => l.trim()).map((l) => `<li>${inline(l)}</li>`).join('')}</ul>`).join('');
    return `<section ${attrs(sec, ctx, 'section')}><div class="wrap">${title(d.title)}${groups}</div></section>`;
  },
  confirm(sec, ctx, d) {
    return `<div data-section-id="${esc(sec.id)}"${ctx.preview ? ' data-section-label="RSVP confirmation"' : ''} data-confirm>
      <section class="page-hero"><div class="wrap">
        <p class="hero__eyebrow">${inline(d.eyebrow)}</p>
        <h1 class="page-hero__title" data-confirm-heading>Your RSVP has been received</h1>
        <p class="page-hero__lead" data-confirm-lead>Here is a copy of everything you sent us.</p>
      </div></section>
      <section class="section"><div class="wrap">
        <div class="alert alert--success" data-confirm-message role="status"></div>
        <h2 class="section__title">${inline(d.listTitle)}</h2>
        <dl class="confirm-list" data-confirm-list></dl>
        <p class="confirm-actions">
          <a class="btn btn--primary" href="${pageHref('details')}">${inline(d.seatingButton)}</a>
          <a class="btn btn--ghost" href="${pageHref('index')}">${inline(d.backButton)}</a>
          ${lensInfo(ctx.site) ? `<a class="btn btn--ghost" href="${lensInfo(ctx.site).href}"${lensInfo(ctx.site).attrs}>${icon('camera')} ${lensInfo(ctx.site).label}</a>` : ''}
        </p>
      </div></section></div>`;
  }
};

function renderSection(sec, ctx) {
  const r = RENDERERS[sec.type];
  if (!r) return '';
  try { return r(sec, ctx, sec.data || {}); } catch (e) { console.error('Block failed to render:', sec, e); return ''; }
}

/* ---------- Behaviour ---------- */

function initChrome(root, ctx) {
  const header = $('.site-header', root);
  if (header) {
    const onScroll = () => header.classList.toggle('is-solid', !header.classList.contains('has-hero') || window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    cleanups.push(() => window.removeEventListener('scroll', onScroll));
  }
  const cue = $('[data-scroll-cue]', root);
  if (cue) {
    cue.addEventListener('click', () => {
      const next = cue.closest('section').nextElementSibling;
      if (next) next.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    });
  }
}

/** Sections fade up as they scroll into view (not in the editor preview, and not for people who prefer less motion). */
function initReveal(root, ctx) {
  if (ctx.preview || !('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const targets = $$('.section > .wrap, .story-block, .page-hero .wrap, .lens-card, .site-footer .wrap', root);
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  targets.forEach((el) => { el.setAttribute('data-reveal', ''); io.observe(el); });
  cleanups.push(() => io.disconnect());
}

export function weddingTime(settings) {
  const local = String(settings.weddingDate || '').slice(0, 16);
  const t = Date.parse(local + ':00' + (settings.utcOffset || '+00:00'));
  return Number.isFinite(t) ? t : NaN;
}

function initCountdown(root, site) {
  const el = $('[data-countdown]', root);
  if (!el) return;
  const target = weddingTime(site.settings);
  if (!Number.isFinite(target)) { el.hidden = true; return; }
  function tick() {
    const d = target - Date.now();
    if (d <= 0) { el.innerHTML = '<li><span class="num">&#10003;</span><span class="lbl">Married</span></li>'; return false; }
    const parts = [[Math.floor(d / 86400000), 'Days'], [Math.floor((d % 86400000) / 3600000), 'Hours'],
      [Math.floor((d % 3600000) / 60000), 'Minutes'], [Math.floor((d % 60000) / 1000), 'Seconds']];
    el.innerHTML = parts.map(([n, l]) => `<li><span class="num">${n}</span><span class="lbl">${l}</span></li>`).join('');
    return true;
  }
  if (tick()) {
    const id = window.setInterval(tick, 1000);
    cleanups.push(() => window.clearInterval(id));
  }
}

function capacityText(guests, settings) {
  const max = Number(settings.maxSeats) || 60;
  const used = Math.min(seatsNeeded(guests), max);
  const remaining = max - used;
  return { used, remaining, max, text: `${used} of ${max} seats are taken. ${remaining === 1 ? '1 seat is' : remaining + ' seats are'} still open.` };
}

function initRsvp(root, ctx) {
  const form = $('[data-rsvp-form]', root);
  if (!form) return;
  const { site } = ctx;
  const s = site.settings;
  const msg = $('[data-form-message]', form);
  const reason = $('#reason', form);
  const capacityNote = $('[data-capacity]', root);

  const showMsg = (type, text) => { msg.hidden = false; msg.className = 'alert alert--' + type; msg.textContent = text; };
  const clearMsg = () => { msg.hidden = true; msg.textContent = ''; };
  if (capacityNote) capacityNote.textContent = capacityText(ctx.guests, s).text;

  function syncReason() {
    const att = form.querySelector('input[name="attending"]:checked');
    const no = att && att.value === 'no';
    reason.required = no;
    if (no) reason.setAttribute('aria-required', 'true'); else reason.removeAttribute('aria-required');
    $('[data-reason-text]', form).textContent = no ? 'Please tell us why you cannot make it' : 'A message for the couple';
    $('[data-reason-optional]', form).hidden = no;
    $('[data-reason-hint]', form).textContent = no
      ? 'We would love to know so we can keep you in our thoughts.'
      : 'Dietary needs, a song request, or a note for us.';
    const party = $('#partySize', form);
    party.disabled = no; // not needed when not attending
    $('[data-party-field]', form).classList.toggle('is-disabled', no);
  }
  $$('input[name="attending"]', form).forEach((r) => r.addEventListener('change', syncReason));
  syncReason();

  // Welcome back (counts visits to the RSVP page on this device, as before)
  (async () => {
    if (ctx.preview) return;
    const prior = getVisits();
    bumpVisits();
    const mineList = await getMyReplies();
    const previous = mineList[mineList.length - 1];
    const box = $('[data-welcome]', root);
    if (!box || prior < 1 || !previous) return;
    const entry = ctx.plan.get(normName(previous.name));
    box.hidden = false;
    const titleEl = $('[data-welcome-title]', box);
    const textEl = $('[data-welcome-text]', box);
    if (previous.attending === 'yes') {
      titleEl.textContent = 'Welcome back, ' + previous.name + '!';
      textEl.innerHTML = `You have already told us you will be joining us on <strong>${esc(s.dateLabel)}</strong>. ` +
        `Please arrive by <strong>${esc(s.arrivalTime)}</strong> so you are seated before the ${esc(s.ceremonyTime)} ceremony. ` +
        (entry && entry.seatStart
          ? `Your seat is <strong>number ${entry.seatStart}</strong>${entry.seatEnd > entry.seatStart ? ` (seats ${entry.seatStart}&ndash;${entry.seatEnd})` : ''}. ${esc(seatSentence(entry, ctx.plan.perRow))}`
          : 'Your seat will be confirmed shortly.');
    } else {
      titleEl.textContent = 'Welcome back, ' + previous.name;
      textEl.textContent = `We have you down as unable to attend on ${s.dateLabel}. You will be missed. ` +
        `If plans change, send us another reply${s.contactEmail ? ' or email ' + s.contactEmail : ''}.`;
    }
  })();

  /* ---------- Step 2: details of everyone else in the party ---------- */
  const stepMain = $('[data-step-main]', form);
  const stepMembers = $('[data-step-members]', form);
  const membersList = $('[data-members-list]', form);
  const backBtn = $('[data-members-back]', form);
  const submitBtn = $('[data-submit]', form);
  let pending = null; // the main guest's reply, kept while the party details are being entered

  const memberBlock = (i) => `<div class="member box" data-member>
      <h4 class="member__title">Guest ${i + 2}</h4>
      <div class="field"><label for="m${i}-name">Full name</label>
        <input type="text" id="m${i}-name" data-m="name" required maxlength="100" autocomplete="off"></div>
      <div class="field"><label for="m${i}-email">Email address</label>
        <input type="email" id="m${i}-email" data-m="email" required maxlength="200" autocomplete="off"></div>
      <div class="field"><label for="m${i}-phone">Cell number</label>
        <input type="tel" id="m${i}-phone" data-m="phone" required maxlength="40" autocomplete="off"></div>
      <div class="field"><label for="m${i}-rel">How do you know us?</label>
        <select id="m${i}-rel" data-m="relationship" required>
          <option value="">Please choose one</option>
          <option value="immediate">Immediate family</option>
          <option value="extended">Extended family</option>
          <option value="friend">Friend</option>
        </select></div>
    </div>`;

  function showMembersStep(count) {
    membersList.innerHTML = Array.from({ length: count }, (_, i) => memberBlock(i)).join('');
    $('[data-members-intro]', form).textContent = `Please give us the details of the other ${count === 1 ? 'person' : count + ' people'} in your party.`;
    stepMain.disabled = true; stepMain.hidden = true;
    stepMembers.disabled = false; stepMembers.hidden = false;
    backBtn.hidden = false;
    submitBtn.textContent = 'Send my RSVP';
    stepMembers.scrollIntoView({ block: 'start', behavior: 'smooth' });
    const first = $('input', membersList); if (first) first.focus({ preventScroll: true });
  }
  function showMainStep() {
    stepMembers.disabled = true; stepMembers.hidden = true;
    stepMain.disabled = false; stepMain.hidden = false;
    backBtn.hidden = true; pending = null;
    submitBtn.innerHTML = submitLabel;
    clearMsg();
  }
  const submitLabel = submitBtn.innerHTML;
  backBtn.addEventListener('click', showMainStep);

  function readMembers() {
    return $$('[data-member]', membersList).map((box) => {
      const get = (k) => String(($('[data-m="' + k + '"]', box) || {}).value || '').trim();
      return { name: get('name').replace(/\s+/g, ' '), email: get('email'), phone: get('phone'), relationship: get('relationship') };
    });
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearMsg();
    if (ctx.preview) { showMsg('info', 'This is the editor preview, so replies are not sent. The form works normally on the live site.'); return; }
    const inMembersStep = !stepMembers.hidden && !!pending;
    let entry;
    if (inMembersStep) {
      entry = Object.assign({}, pending, { members: readMembers() });
      $$('[data-m="name"]', membersList).forEach((el) => el.removeAttribute('aria-invalid'));
    } else {
      const fd = new FormData(form);
      const attending = String(fd.get('attending') || '');
      entry = {
        id: newId(),
        name: String(fd.get('name') || '').trim().replace(/\s+/g, ' '),
        email: String(fd.get('email') || '').trim(),
        phone: String(fd.get('phone') || '').trim(),
        relationship: String(fd.get('relationship') || ''),
        attending,
        partySize: attending === 'yes' ? Math.max(1, Math.floor(Number(fd.get('partySize'))) || 1) : 0,
        reason: String(fd.get('reason') || '').trim(),
        submitted: new Date().toISOString()
      };
    }
    const button = submitBtn;
    const label = button.innerHTML;
    button.disabled = true;
    button.textContent = 'Sending…';
    const restore = () => { button.disabled = false; button.innerHTML = label; };
    forgetRsvpCache();
    const guestsNow = mergeGuests(site.guests, await getAllRsvps());

    // 1. The person replying must be on the guest list: otherwise a kind note, nothing is stored.
    if (!isOnGuestList(site, entry.name)) {
      showMsg('info', NOT_ON_LIST_NOTE);
      restore();
      return;
    }
    // 2. Extra party members must be on the list too: otherwise nothing is stored, and we show who is not.
    if (inMembersStep) {
      const unlisted = unlistedMembers(entry.members, site);
      if (unlisted.length) {
        const bad = new Set(unlisted.map(normName));
        $$('[data-member]', membersList).forEach((box) => {
          const input = $('[data-m="name"]', box);
          if (bad.has(normName(input.value))) input.setAttribute('aria-invalid', 'true');
        });
        showMsg('error', unlistedMessage(unlisted));
        restore();
        return;
      }
    }
    const needsMembers = entry.attending === 'yes' && entry.partySize > 1;
    const problem = checkRsvp(entry, site, guestsNow, { skipMembers: needsMembers && !inMembersStep });
    if (problem) {
      showMsg('error', problem);
      restore();
      if (capacityNote) capacityNote.textContent = capacityText(guestsNow, s).text;
      return;
    }
    // 3. A party of more than one: now ask for each extra person's details.
    if (needsMembers && !inMembersStep) {
      pending = entry;
      restore();
      showMembersStep(entry.partySize - 1);
      return;
    }
    if (entry.attending !== 'yes') delete entry.members;
    const res = await submitRsvp(entry);
    if (!res.ok) { showMsg('error', res.error); restore(); return; }
    window.location.href = pageHref('confirm') + '?id=' + encodeURIComponent(res.id || entry.id);
  });
}

const statusWord = (a) => (a === true ? 'Yes' : a === false ? 'No' : 'Awaiting reply');

function initGuestList(root, ctx) {
  const grid = $('[data-guest-grid]', root);
  if (!grid) return;
  const { guests, plan, site } = ctx;
  const s = site.settings;
  const showContacts = !!s.showGuestContacts;
  const summary = $('[data-guest-summary]', root);
  const status = $('[data-guest-status]', root);
  const filterBar = $('[data-guest-filters]', root);
  const modal = $('[data-guest-modal]', root);

  if (!guests.length) {
    summary.textContent = 'No one is on the guest list yet.';
    grid.innerHTML = '<p class="empty">The guest list will appear here.</p>';
    return;
  }
  const cap = capacityText(guests, s);
  const coming = guests.filter((g) => g.attending === true).length;
  const waiting = guests.filter((g) => g.attending === null).length;
  summary.textContent = `${guests.length} people are on the list. ${coming} have confirmed they are coming, using ${cap.used} of the ${cap.max} seats. ` +
    `${cap.remaining === 1 ? '1 seat is' : cap.remaining + ' seats are'} still open.` + (waiting ? ` ${waiting} still to reply.` : '');

  const seatLabel = (g) => {
    const e = plan.get(normName(g.name));
    if (!e) return 'Not seated';
    if (!e.seatStart) return 'Waiting list';
    return 'Seat ' + e.seatStart + (e.seatEnd > e.seatStart ? '&ndash;' + e.seatEnd : '');
  };
  let filter = 'all';
  function renderGuests() {
    const visible = filter === 'all' ? guests : guests.filter((g) => g.relationship === filter);
    if (!visible.length) {
      grid.innerHTML = '<p class="empty">No guests match this filter yet.</p>';
      status.textContent = 'Showing 0 guests.';
      return;
    }
    grid.innerHTML = visible.map((g) => `
      <article class="guest-card box guest-card--${esc(g.relationship)}">
        <h3>${esc(g.name)}</h3>
        <p class="role">${esc(g.role)}</p>
        <ul class="meta">
          <li><span>Connection</span> ${esc(REL_LABELS[g.relationship] || 'Guest')}</li>
          ${showContacts && g.phone ? `<li><span>Phone</span> ${esc(g.phone)}</li>` : ''}
          <li><span>Seat</span> ${seatLabel(g)}</li>
          <li><span>Attending</span> ${statusWord(g.attending)}</li>
        </ul>
        <button class="btn btn--ghost" type="button" data-guest="${esc(g.id)}">More details</button>
      </article>`).join('');
    status.textContent = `Showing ${visible.length} of ${guests.length} guests.`;
  }
  function openModal(id) {
    const g = guests.find((x) => x.id === id);
    if (!g || !modal) return;
    const e = plan.get(normName(g.name));
    $('#guest-modal-title', modal).textContent = g.name;
    $('[data-modal-body]', modal).innerHTML = `<dl class="modal-list">
      <dt>Connection</dt><dd>${esc(REL_LABELS[g.relationship] || 'Guest')}</dd>
      <dt>Role</dt><dd>${esc(g.role)}</dd>
      ${showContacts ? `<dt>Phone</dt><dd>${esc(g.phone) || '&mdash;'}</dd><dt>Email</dt><dd>${esc(g.email) || '&mdash;'}</dd>` : ''}
      <dt>Attending</dt><dd>${g.attending === true ? 'Yes &mdash; ' + esc(s.dateLabel) : g.attending === false ? 'No &mdash; cannot attend' : 'Awaiting reply'}</dd>
      ${g.attending === true ? `<dt>Party size</dt><dd>${g.partySize}</dd>` : ''}
      <dt>Seating</dt><dd>${esc(g.attending === true ? seatSentence(e, plan.perRow) : 'Not seated')}</dd>
      <dt>Note</dt><dd>${esc(g.note) || '&mdash;'}</dd>
      <dt>Source</dt><dd>${esc(g.source)}</dd>
    </dl>`;
    if (typeof modal.showModal === 'function') modal.showModal(); else modal.setAttribute('open', '');
  }
  const closeModal = () => { if (typeof modal.close === 'function') modal.close(); else modal.removeAttribute('open'); };

  filterBar.addEventListener('click', (e) => {
    const btn = e.target.closest('.filter-btn');
    if (!btn) return;
    filter = btn.dataset.filter;
    $$('.filter-btn', filterBar).forEach((b) => {
      b.classList.toggle('is-active', b === btn);
      b.setAttribute('aria-pressed', String(b === btn));
    });
    renderGuests();
  });
  grid.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-guest]');
    if (btn) openModal(btn.dataset.guest);
  });
  $('[data-modal-close]', modal).addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
  cleanups.push(() => { if (modal.open) closeModal(); });
  renderGuests();
}

function initChart(root, ctx) {
  const chart = $('[data-seat-chart]', root);
  if (!chart) return;
  const { plan } = ctx;
  const max = plan.max;
  const perRow = plan.perRow;
  const owner = new Map();
  plan.forEach((e) => { if (e.seatStart) for (let n = e.seatStart; n <= e.seatEnd; n += 1) owner.set(n, e); });
  const seat = (n) => {
    const o = owner.get(n);
    const label = o ? `Seat ${n} — ${o.name} (${REL_LABELS[o.relationship] || 'Guest'})` : `Seat ${n} — open`;
    return `<span class="seat ${o ? 'seat--' + esc(o.relationship) : 'seat--empty'}" title="${esc(label)}" aria-label="${esc(label)}">${n}</span>`;
  };
  let html = '';
  for (let row = 1; row <= Math.ceil(max / perRow); row += 1) {
    const nums = [];
    for (let n = (row - 1) * perRow + 1; n <= Math.min(row * perRow, max); n += 1) nums.push(n);
    const half = Math.ceil(perRow / 2);
    html += `<div class="seat-row"><span class="seat-row__label">Row ${row}</span>
      <div class="seat-line">${nums.slice(0, half).map(seat).join('')}</div>
      <div class="aisle" aria-hidden="true"></div>
      <div class="seat-line">${nums.slice(half).map(seat).join('')}</div></div>`;
  }
  chart.innerHTML = html;
}

async function initConfirm(root, ctx) {
  const wrapEl = $('[data-confirm]', root);
  if (!wrapEl) return;
  const { site, plan } = ctx;
  const s = site.settings;
  const d = (site.pages.confirm.sections.find((x) => x.type === 'confirm') || {}).data || {};
  const params = new URLSearchParams(window.location.search);
  const mine = await getMyReplies();
  let reply = params.get('id') ? mine.find((r) => String(r.id) === params.get('id')) : null;
  if (!reply && params.get('name')) { // links in the original format
    reply = { name: params.get('name'), email: params.get('email') || '', phone: params.get('phone') || '',
      relationship: params.get('relationship') || '', attending: params.get('attending') || '',
      partySize: params.get('partySize') || '1', reason: params.get('reason') || '' };
  }
  if (!reply) reply = mine[mine.length - 1] || null;
  if (!reply && ctx.preview) {
    reply = { name: 'Sample Guest', email: 'guest@example.com', phone: '', relationship: 'friend', attending: 'yes', partySize: 2, reason: 'This is how a reply will look.' };
  }
  const heading = $('[data-confirm-heading]', wrapEl);
  const leadEl = $('[data-confirm-lead]', wrapEl);
  const banner = $('[data-confirm-message]', wrapEl);
  const list = $('[data-confirm-list]', wrapEl);
  if (!reply) {
    heading.textContent = 'We could not find your reply';
    leadEl.textContent = 'Replies are remembered on the device they were sent from.';
    banner.className = 'alert alert--error';
    banner.innerHTML = `Please <a href="${pageHref('index')}">send your RSVP</a> from this device, or contact us${s.contactEmail ? ' at ' + esc(s.contactEmail) : ''}.`;
    list.innerHTML = '';
    return;
  }
  const yes = reply.attending === 'yes';
  const extra = { name: reply.name };
  const entry = plan.get(normName(reply.name));
  heading.innerHTML = inline(yes ? d.yesTitle : d.noTitle, extra);
  leadEl.innerHTML = inline(yes ? d.yesLead : d.noLead, extra);
  banner.innerHTML = inline(yes ? d.yesBanner : d.noBanner, extra);
  const row = (term, value) => `<div><dt>${term}</dt><dd>${value}</dd></div>`;
  list.innerHTML = [
    row('Name', esc(reply.name)),
    row('Email', esc(reply.email) || '&mdash;'),
    row('Mobile', esc(reply.phone) || '&mdash;'),
    row('Connection', esc(REL_LABELS[reply.relationship] || 'Not given')),
    row('Attending', yes ? 'Yes, on ' + esc(s.dateLabel) : 'No, unable to attend'),
    row('Party size', yes ? esc(reply.partySize) : '0'),
    ...(yes && Array.isArray(reply.members) && reply.members.length
      ? [row('Your party', reply.members.map((m) => esc(m.name)).join('<br>'))] : []),
    row('Seating', yes ? esc(entry ? seatSentence(entry, plan.perRow) : 'Your seat will be confirmed shortly.') : 'Not applicable'),
    row('Arrival time', yes ? `${esc(s.arrivalTime)} (ceremony at ${esc(s.ceremonyTime)})` : 'Not applicable'),
    row('Message', esc(reply.reason) || 'No message left')
  ].join('');
}

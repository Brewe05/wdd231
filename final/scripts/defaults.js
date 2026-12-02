// Default content, block types and themes for the wedding website.
// Pure module: used by the browser (site + admin) and by server.js.

export const IMAGE_LIBRARY = [
  'after_mission.webp', '1000095419.webp', 'snowman.webp', 'SheSaidYes.webp', '1000184109.webp',
  '1000151532.webp', 'at_live_play.webp', 'becca_graduate.webp', 'caving.webp', '80299.webp',
  '1000000915.webp', '1000062748.webp', '1000065084.webp', '1000076292.webp', '1000180471.webp',
  '1000184052.webp', '1000184056.webp', '0a0c8ae8-5241-4845-9ac4-39c142acd080-1_all_5307.webp',
  'gecko-ridge-wedding-venue-guesthouse-country-wedding-venue-pretoria-c3.webp'
].map((f) => 'images/' + f);

/* ---------- Theme (same system as the Wedding Lens app) ---------- */

export const FONTS = {
  classic: { label: 'Cormorant Garamond (classic serif)', css: '"Cormorant Garamond", Georgia, serif' },
  modern: { label: 'Playfair Display (modern serif)', css: '"Playfair Display", Georgia, serif' },
  baskerville: { label: 'Libre Baskerville (book serif)', css: '"Libre Baskerville", Georgia, serif' },
  script: { label: 'Dancing Script (handwritten)', css: '"Dancing Script", cursive' },
  calligraphy: { label: 'Great Vibes (calligraphy)', css: '"Great Vibes", cursive' },
  minimal: { label: 'Inter (clean sans)', css: '"Inter", system-ui, sans-serif' },
  montserrat: { label: 'Montserrat (geometric sans)', css: '"Montserrat", system-ui, sans-serif' }
};
export const FONT_CHOICES = Object.keys(FONTS).map((value) => ({ value, label: FONTS[value].label }));

export const DEFAULT_THEME = {
  colors: {
    primary: '#5a5a40', buttonText: '#ffffff', background: '#f5f5f0', card: '#ffffff', text: '#1a1a1a', muted: '#6b6b60', accent: '#b08d57',
    darkPrimary: '#c9c99a', darkButtonText: '#161613', darkBackground: '#161613', darkCard: '#24241f', darkText: '#f5f5f0', darkMuted: '#a8a89a', darkAccent: '#d4b57a'
  },
  themeMode: 'auto', // 'auto' = night colours in the evening, 'day', or 'night'
  nightStartHour: 19,
  nightEndHour: 6,
  headingFont: 'classic',
  bodyFont: 'baskerville',
  baseFontSize: 16,
  radius: 28,
  headingUnderline: 'fancy', // none | fancy | double | wave
  backgroundImageUrl: 'images/1000184052.webp',
  backgroundBlur: 0,
  backgroundOpacity: 1,
  backgroundVeil: 0.9, // how much the page colour covers the picture behind the text
  heroOverlay: 0.45, // darkness over the picture in the top banner
  customCss: ''
};

export const COLOR_FIELDS = [
  { key: 'primary', label: 'Accent / buttons' },
  { key: 'buttonText', label: 'Button text' },
  { key: 'background', label: 'Page background' },
  { key: 'card', label: 'Cards & boxes' },
  { key: 'text', label: 'Main text' },
  { key: 'muted', label: 'Soft text' },
  { key: 'accent', label: 'Highlight (gold touches)' }
];
export const darkKey = (k) => 'dark' + k[0].toUpperCase() + k.slice(1);

const preset = (name, day, night, headingFont, bodyFont) => ({
  name, headingFont, bodyFont,
  colors: {
    primary: day[0], buttonText: day[1], background: day[2], card: day[3], text: day[4], muted: day[5], accent: day[6],
    darkPrimary: night[0], darkButtonText: night[1], darkBackground: night[2], darkCard: night[3], darkText: night[4], darkMuted: night[5], darkAccent: night[6]
  }
});
export const THEME_PRESETS = [
  preset('Sage & Olive', ['#5a5a40', '#ffffff', '#f5f5f0', '#ffffff', '#1a1a1a', '#6b6b60', '#b08d57'], ['#c9c99a', '#161613', '#161613', '#24241f', '#f5f5f0', '#a8a89a', '#d4b57a'], 'classic', 'baskerville'),
  preset('Blush Rose', ['#b5657a', '#ffffff', '#fbf3f1', '#ffffff', '#3a2228', '#8a6a70', '#c49a6c'], ['#e9a8b8', '#1d1416', '#1d1416', '#2b1e21', '#fbecef', '#b9969d', '#e0bd90'], 'calligraphy', 'classic'),
  preset('Navy & Gold', ['#1f3557', '#f3d98b', '#f7f4ec', '#ffffff', '#14213d', '#5f6b80', '#b8913a'], ['#d9b85c', '#0d1626', '#0d1626', '#172238', '#f3eee0', '#9ea8bb', '#e3c777'], 'modern', 'baskerville'),
  preset('Terracotta', ['#b3542f', '#ffffff', '#f8efe6', '#fffaf5', '#3b2418', '#8b6b5a', '#6f7d4a'], ['#e69a72', '#1c120d', '#1c120d', '#2a1c15', '#f8ebe0', '#b99886', '#a5b27a'], 'script', 'classic'),
  preset('Forest & Claret', ['#1c5c3b', '#ffffff', '#faf7f2', '#ffffff', '#1b211d', '#5a6a60', '#9b2226'], ['#7fc29a', '#0f1a14', '#0f1a14', '#1a2820', '#eef5f0', '#9db5a6', '#e0777b'], 'classic', 'baskerville'),
  preset('Black & White', ['#111111', '#ffffff', '#fafafa', '#ffffff', '#111111', '#6b6b6b', '#8c7853'], ['#f2f2f2', '#0b0b0b', '#0b0b0b', '#1a1a1a', '#f2f2f2', '#a0a0a0', '#c9b48a'], 'minimal', 'montserrat')
];

/** Pictures offered as backgrounds (your own photos, so nothing is loaded from other websites). */
export const BACKGROUND_PRESETS = [
  { name: 'Meadow', url: 'images/1000184052.webp' },
  { name: 'Engagement', url: 'images/1000184109.webp' },
  { name: 'Proposal', url: 'images/SheSaidYes.webp' },
  { name: 'The venue', url: 'images/gecko-ridge-wedding-venue-guesthouse-country-wedding-venue-pretoria-c3.webp' },
  { name: 'Under the tree', url: 'images/after_mission.webp' }
];

export function isNightNow(theme, date) {
  if (theme.themeMode === 'night') return true;
  if (theme.themeMode === 'day') return false;
  const h = (date || new Date()).getHours();
  const start = theme.nightStartHour;
  const end = theme.nightEndHour;
  if (start === end) return false;
  return start < end ? h >= start && h < end : h >= start || h < end;
}

const num = (v, fallback, min, max) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback);

/** Fills in anything missing and upgrades themes saved by the first version of the website. */
export function normalizeTheme(raw) {
  const t = raw && typeof raw === 'object' ? raw : {};
  let colors = t.colors && typeof t.colors === 'object' ? { ...t.colors } : {};
  if (colors.green !== undefined && colors.primary === undefined) { // first-version palette
    const untouched = colors.green === '#1c5c3b' && colors.red === '#9b2226'; // the old default: use the new look
    colors = untouched ? {} : { primary: colors.green, background: colors.cream, card: colors.white, text: colors.ink, muted: colors.muted, accent: colors.red };
  }
  const fontKey = (v, fallback) => {
    if (FONTS[v]) return v;
    const first = String(v || '').split(',')[0].replace(/["']/g, '').trim().toLowerCase();
    if (!first || first === 'system-ui' || first === 'georgia') return fallback; // the first version's defaults
    return Object.keys(FONTS).find((k) => FONTS[k].css.toLowerCase().includes(first) && first) || fallback;
  };
  const out = { ...DEFAULT_THEME, ...t, colors: { ...DEFAULT_THEME.colors } };
  Object.keys(DEFAULT_THEME.colors).forEach((k) => { if (/^#[0-9a-f]{3,8}$/i.test(colors[k] || '')) out.colors[k] = colors[k]; });
  out.themeMode = ['auto', 'day', 'night'].includes(t.themeMode) ? t.themeMode : DEFAULT_THEME.themeMode;
  out.headingFont = fontKey(t.headingFont, DEFAULT_THEME.headingFont);
  out.bodyFont = fontKey(t.bodyFont, DEFAULT_THEME.bodyFont);
  out.headingUnderline = ['none', 'fancy', 'double', 'wave'].includes(t.headingUnderline) ? t.headingUnderline : DEFAULT_THEME.headingUnderline;
  out.baseFontSize = num(t.baseFontSize, DEFAULT_THEME.baseFontSize, 13, 20);
  out.radius = num(t.radius, DEFAULT_THEME.radius, 0, 48);
  out.backgroundBlur = num(t.backgroundBlur, DEFAULT_THEME.backgroundBlur, 0, 20);
  out.backgroundOpacity = num(t.backgroundOpacity, DEFAULT_THEME.backgroundOpacity, 0.05, 1);
  out.backgroundVeil = num(t.backgroundVeil, DEFAULT_THEME.backgroundVeil, 0, 0.95);
  out.heroOverlay = num(t.heroOverlay, DEFAULT_THEME.heroOverlay, 0, 0.9);
  out.nightStartHour = num(t.nightStartHour, DEFAULT_THEME.nightStartHour, 0, 23);
  out.nightEndHour = num(t.nightEndHour, DEFAULT_THEME.nightEndHour, 0, 23);
  out.backgroundImageUrl = typeof t.backgroundImageUrl === 'string' ? t.backgroundImageUrl : DEFAULT_THEME.backgroundImageUrl;
  out.customCss = typeof t.customCss === 'string' ? t.customCss : '';
  return out;
}

/* ---------- Block (section) types ---------- */
// Field kinds: text, textarea, bool, select, number, image, list (with itemFields)

const t = (key, label, extra) => Object.assign({ key, label, kind: 'text' }, extra);
const ta = (key, label, extra) => Object.assign({ key, label, kind: 'textarea' }, extra);
const b = (key, label) => ({ key, label, kind: 'bool' });
const img = (key, label) => ({ key, label, kind: 'image' });
const list = (key, label, itemLabel, itemFields, newItem) => ({ key, label, kind: 'list', itemLabel, itemFields, newItem });

const factsList = list('facts', 'Fact list', 'Fact', [t('label', 'Label'), t('value', 'Value')], { label: 'New item', value: '' });

export const SECTION_TYPES = {
  hero: {
    label: 'Welcome banner', icon: '★', unique: true, tintable: false,
    fields: [t('eyebrow', 'Small heading'), t('names', 'Names (an “&” is styled automatically)'), t('details', 'Date & place line'), b('countdown', 'Show the countdown'), ta('note', 'Note under the countdown'),
      t('rsvpButton', 'RSVP button text (empty = no button)'), t('lensButton', 'Wedding Lens button text (empty = no button)'), b('scrollCue', 'Show the little scroll arrow')],
    defaults: { eyebrow: 'Together with our families', names: '{couple}', details: '{date}', countdown: true, note: '', rsvpButton: 'RSVP now', lensButton: 'Share your photos', scrollCue: true }
  },
  pageHero: {
    label: 'Page banner', icon: '▭', tintable: false,
    fields: [t('eyebrow', 'Small heading'), t('title', 'Title'), ta('lead', 'Intro line')],
    defaults: { eyebrow: 'A new section', title: 'Page title', lead: '' }
  },
  rsvp: {
    label: 'RSVP form', icon: '✉', unique: true, tintable: true,
    fields: [
      t('title', 'Heading'), ta('intro', 'Introduction'), factsList, ta('deadline', 'Reply-by note'),
      t('formTitle', 'Form heading'), t('attendQuestion', 'Attendance question'), t('yesLabel', '“Yes” answer'), t('noLabel', '“No” answer'),
      ta('partyHint', 'Party size hint'), t('submitLabel', 'Button text'), ta('formNote', 'Note under the button')
    ],
    defaults: {
      title: 'Please RSVP', intro: 'Let us know if you can make it.', facts: [], deadline: '',
      formTitle: 'Your reply', attendQuestion: 'Will you be available on {date}?', yesLabel: 'Yes, I will be there', noLabel: 'No, I cannot make it',
      partyHint: 'Include yourself. The venue holds a maximum of {maxSeats} guests.', submitLabel: 'Send my RSVP', formNote: ''
    }
  },
  lens: {
    label: 'Wedding Lens banner', icon: '◎', tintable: true,
    fields: [t('eyebrow', 'Small heading'), t('title', 'Heading'), ta('body', 'Text'), t('buttonLabel', 'Button text'), img('src', 'Picture (optional)'), t('alt', 'Picture description')],
    defaults: { eyebrow: 'On the day', title: 'Capture the day with the Wedding Lens', body: 'Our digital disposable camera. Scan the code, snap photos, record a voice note and leave us a message. Every moment you share is saved for us to treasure.', buttonLabel: 'Open the Wedding Lens', src: '', alt: '' }
  },
  text: {
    label: 'Text', icon: '¶', tintable: true,
    fields: [t('title', 'Heading'), ta('body', 'Text'), { key: 'align', label: 'Alignment', kind: 'select', options: [['left', 'Left'], ['center', 'Centred']] }],
    defaults: { title: 'New heading', body: 'Write something here. Use **bold**, *italic* and [links](story.html).', align: 'left' }
  },
  image: {
    label: 'Photo', icon: '▣', tintable: true,
    fields: [t('title', 'Heading (optional)'), img('src', 'Photo'), t('alt', 'Description for screen readers'), t('caption', 'Caption'), b('wide', 'Full width')],
    defaults: { title: '', src: 'images/1000151532.webp', alt: 'Brent and Rebecca', caption: '', wide: false }
  },
  gallery: {
    label: 'Photo gallery', icon: '▦', tintable: true,
    fields: [t('title', 'Heading'), ta('lead', 'Intro'), list('images', 'Photos', 'Photo', [img('src', 'Photo'), t('alt', 'Description'), t('caption', 'Caption')], { src: 'images/1000151532.webp', alt: '', caption: '' })],
    defaults: { title: 'Gallery', lead: '', images: [
      { src: 'images/caving.webp', alt: 'Caving adventure', caption: 'Cave adventure' },
      { src: 'images/at_live_play.webp', alt: 'At a live play', caption: 'Date night at the theatre' },
      { src: 'images/becca_graduate.webp', alt: 'Rebecca graduating', caption: 'Graduation day' }
    ] }
  },
  storyBlock: {
    label: 'Story chapter', icon: '❦', tintable: true,
    fields: [t('title', 'Heading'), ta('body', 'Story text'), img('src', 'Photo'), t('alt', 'Photo description'), t('caption', 'Caption'),
      { key: 'side', label: 'Photo position', kind: 'select', options: [['left', 'Photo on the left'], ['right', 'Photo on the right']] }],
    defaults: { title: 'A new chapter', body: 'Tell this part of the story.', src: 'images/1000151532.webp', alt: '', caption: '', side: 'left' }
  },
  timeline: {
    label: 'Timeline', icon: '⏱', tintable: true,
    fields: [t('title', 'Heading'), list('items', 'Moments', 'Moment', [t('time', 'Time'), t('title', 'Title'), ta('text', 'Description')], { time: '00:00', title: 'New moment', text: '' })],
    defaults: { title: 'The day at a glance', items: [{ time: '15:00', title: 'Ceremony', text: '' }] }
  },
  venue: {
    label: 'Venue', icon: '⌂', tintable: true,
    fields: [t('title', 'Heading'), ta('body', 'Description'), factsList, img('src', 'Photo'), t('alt', 'Photo description'), t('caption', 'Caption')],
    defaults: { title: 'The venue', body: '', facts: [], src: 'images/gecko-ridge-wedding-venue-guesthouse-country-wedding-venue-pretoria-c3.webp', alt: 'The venue', caption: '' }
  },
  rules: {
    label: 'Rules / tips list', icon: '☰', tintable: true,
    fields: [t('title', 'Heading'), ta('lead', 'Intro'), list('items', 'Items', 'Item', [t('bold', 'Bold start'), ta('text', 'Rest of the text')], { bold: 'New rule.', text: '' })],
    defaults: { title: 'Good to know', lead: '', items: [{ bold: 'Something important.', text: 'More detail.' }] }
  },
  guestList: {
    label: 'Guest list', icon: '☺', unique: true, tintable: true,
    fields: [t('title', 'Heading'), ta('lead', 'Intro')],
    defaults: { title: 'Guest list', lead: '' }
  },
  seatingChart: {
    label: 'Seating chart', icon: '▤', unique: true, tintable: true,
    fields: [t('title', 'Heading'), ta('lead', 'Intro'), ta('note', 'Note under the chart')],
    defaults: { title: 'The seating chart', lead: 'Row 1 is closest to the front.', note: '' }
  },
  attributions: {
    label: 'Credits list', icon: '©', tintable: true,
    fields: [t('title', 'Heading'), list('groups', 'Groups', 'Group', [t('heading', 'Group heading'), ta('items', 'Lines (one per line)')], { heading: 'New group', items: '' })],
    defaults: { title: 'Attributions & sources', groups: [] }
  },
  confirm: {
    label: 'RSVP confirmation', icon: '✓', unique: true, tintable: false, pages: ['confirm'],
    fields: [t('eyebrow', 'Small heading'), t('yesTitle', 'Heading if attending ({name} = guest)'), t('noTitle', 'Heading if not attending'),
      ta('yesLead', 'Intro if attending'), ta('noLead', 'Intro if not attending'), ta('yesBanner', 'Banner if attending'), ta('noBanner', 'Banner if not attending'),
      t('listTitle', 'Summary heading'), t('seatingButton', 'Seating button text'), t('backButton', 'Back button text')],
    defaults: {}
  }
};

/* ---------- Settings fields (admin) ---------- */

export const SETTINGS_GROUPS = [
  { title: 'Couple & header', fields: [
    t('brandName', 'Couple name in header ({couple})'), t('monogram', 'Monogram (max 4 letters)', { maxlength: 4 }),
    t('brandSub', 'Line under the name'), t('fullNames', 'Full names (footer & titles)')] },
  { title: 'Date, time & place', fields: [
    t('dateLabel', 'Wedding date as written ({date})'), { key: 'weddingDate', label: 'Countdown target (local time)', kind: 'datetime' },
    { key: 'utcOffset', label: 'Time zone', kind: 'select', options: ['-08:00', '-05:00', '+00:00', '+01:00', '+02:00', '+03:00', '+05:30', '+08:00', '+10:00', '+12:00'].map((o) => [o, 'UTC' + o]) },
    t('arrivalTime', 'Arrival time ({arrival})'), t('ceremonyTime', 'Ceremony time ({ceremony})'),
    t('venueName', 'Venue ({venue})'), t('rsvpBy', 'Reply-by date ({rsvpBy})')] },
  { title: 'Contact (used in RSVP messages)', fields: [t('contactEmail', 'Email ({email})'), t('contactPhone', 'Phone ({phone})')] },
  { title: 'Seating & RSVP rules', fields: [
    { key: 'maxSeats', label: 'Total seats ({maxSeats})', kind: 'number', min: 1, max: 1000 },
    { key: 'seatsPerRow', label: 'Seats per row', kind: 'number', min: 2, max: 40, step: 2 },
    { key: 'maxPartySize', label: 'Largest party one reply can bring', kind: 'number', min: 1, max: 50 },
    b('inviteOnly', 'Only people on the invited list may RSVP'),
    b('showGuestContacts', 'Show guests’ phone numbers and emails on the public guest list')] },
  { title: 'Wedding Lens app (photo sharing)', fields: [
    t('lensUrl', 'Link to the Wedding Lens app'), t('lensLabel', 'Button text in the menu'),
    b('lensInHeader', 'Show a Wedding Lens button in the top menu'), b('lensInFooter', 'Show a Wedding Lens link in the footer'),
    b('lensNewTab', 'Open the app in a new tab')] },
  { title: 'Footer', fields: [
    t('footerCouple', 'Footer line'),
    list('footerLinks', 'Footer links', 'Link', [t('label', 'Text'), t('href', 'Link (leave empty for plain text)')], { label: 'New link', href: '' }),
    t('copyright', 'Copyright line (after © year)')] }
];

export const TOKEN_HELP = '{couple} {date} {arrival} {ceremony} {venue} {rsvpBy} {email} {phone} {maxSeats}';

/* ---------- Pages ---------- */

export const CORE_PAGES = {
  index: 'index.html', story: 'story.html', details: 'details.html', confirm: 'rsvp_recieved.html'
};

export function pageHref(key) {
  return CORE_PAGES[key] || ('page.html?p=' + encodeURIComponent(key));
}

/* ---------- Default site (content of the original website) ---------- */

export const DEFAULT_SITE = {
  version: 2,
  settings: {
    brandName: 'Brent & Rebecca', monogram: 'B&R', brandSub: '21 October 2027', fullNames: 'Brent & Rebecca Welsford',
    dateLabel: 'Thursday, 21 October 2027', weddingDate: '2027-10-21T15:00', utcOffset: '+02:00',
    arrivalTime: '14:30', ceremonyTime: '15:00', venueName: 'Geko Ridge Wedding Venue', rsvpBy: '21 August 2027',
    contactEmail: 'brentwelsford@gmail.com', contactPhone: '072 527 3575',
    maxSeats: 60, seatsPerRow: 8, maxPartySize: 10, inviteOnly: false, showGuestContacts: false,
    lensUrl: 'https://brewe05.github.io/wedding-lense/', lensLabel: 'Wedding Lens', lensInHeader: true, lensInFooter: true, lensNewTab: false,
    footerCouple: 'Brent & Rebecca Welsford · 21 October 2027 · Geko Ridge, Pretoria',
    footerLinks: [
      { label: 'Attributions', href: 'details.html#attributions' }
    ],
    copyright: 'Brent & Rebecca Welsford. All rights reserved.'
  },
  theme: DEFAULT_THEME,
  nav: [
    { page: 'index', label: 'RSVP', show: true },
    { page: 'story', label: 'Our Story', show: true },
    { page: 'details', label: 'Details & Seating', show: true }
  ],
  pages: {
    index: {
      title: 'RSVP | Brent & Rebecca Welsford — 21 October 2027',
      sections: [
        { id: 'idx-hero', type: 'hero', data: {
          eyebrow: 'Together with our families', names: 'Brent & Rebecca',
          details: 'Thursday, 21 October 2027 · Geko Ridge Wedding Venue, Pretoria', countdown: true,
          note: '',
          rsvpButton: 'RSVP now', lensButton: 'Share your photos', scrollCue: true } },
        { id: 'idx-rsvp', type: 'rsvp', anchor: 'rsvp', data: {
          title: 'Welcome — please RSVP',
          intro: 'Every seat at Geko Ridge has a name on it, and we would love yours to be one of them. Fill in the form and we will reserve your place, assign your seat according to how you know us, and add you to the guest list.',
          facts: [
            { label: 'Date', value: 'Thursday, 21 October 2027' },
            { label: 'Arrival', value: '14:30 — please be seated by 14:50' },
            { label: 'Ceremony', value: '15:00' },
            { label: 'Venue', value: 'Geko Ridge Wedding Venue, near Pretoria, Gauteng' },
            { label: 'Dress code', value: 'Semi-formal — deep greens, warm reds and neutrals welcome' }
          ],
          deadline: 'Please reply by **{rsvpBy}** so we can finalise the seating plan.',
          formTitle: 'Your reply', attendQuestion: 'Will you be available on 21 October 2027?',
          yesLabel: 'Yes, I will be there', noLabel: 'No, I cannot make it',
          partyHint: 'Include yourself. The venue holds a maximum of {maxSeats} guests.',
          submitLabel: 'Send my RSVP', formNote: 'Your reply is saved and shown on the confirmation page.' } },
        { id: 'idx-lens', type: 'lens', tint: true, data: { eyebrow: 'On the day', title: 'Capture the day with the Wedding Lens',
          body: 'Our digital disposable camera. Scan the code, snap photos, record a voice note and leave us a message. Every moment you share is saved for us to treasure.',
          buttonLabel: 'Open the Wedding Lens', src: '', alt: '' } }
      ]
    },
    story: {
      title: 'Our Story | Brent & Rebecca Welsford',
      sections: [
        { id: 'st-hero', type: 'pageHero', data: { eyebrow: 'How we got here', title: 'Our Story',
          lead: 'Seven years, two countries, a snowman in Clarence, and one very important question asked on 11 July.' } },
        { id: 'st-1', type: 'storyBlock', data: { title: '1. The most amazing girl', side: 'left',
          body: 'I was two months after my two-year mission when I met her. She walked in, said something clever, and completely rearranged my priorities. I have never met anyone like Rebecca — the most amazing girl I have ever known.',
          src: 'images/after_mission.webp', alt: 'Brent and Rebecca talking together for the first time', caption: 'The day we met after mission' } },
        { id: 'st-2', type: 'storyBlock', data: { title: '2. Two trips, then a moving truck', side: 'right',
          body: 'The day my mission ended I started planning. I flew up twice just to spend time with her — long weekends, terrible road-trip playlists, and the growing certainty that I did not want to drive home again.\n\nTwo months later I packed everything I owned and moved across the country to be with her. Best decision I have ever made.',
          src: 'images/1000095419.webp', alt: 'Brent travelling back to visit Rebecca after his mission', caption: 'Two trips back to see her the moment my service was finished.' } },
        { id: 'st-3', type: 'storyBlock', data: { title: '3. Adventures, big and small', side: 'left',
          body: 'Since then we have collected a ridiculous number of memories. There was the trip to Clarence where it snowed properly for the first time, and we built a snowman with a carrot we had to borrow from a very confused guesthouse owner.\n\nThere was the quad-biking safari where Rebecca out-rode me on every single dune. There were the little date nights at restaurants far too nice for our budget, and the live plays where we whispered predictions about the ending and were almost always wrong.\n\nAnd there was the cave adventure — headlamps, tight passages, and one moment of complete darkness where she laughed instead of panicking. That is when I knew.',
          src: 'images/snowman.webp', alt: 'Brent and Rebecca building snowmen in Clarence', caption: 'Clarence, in the snow — our first proper snowman.' } },
        { id: 'st-4', type: 'storyBlock', data: { title: '4. 11 July — she said yes', side: 'right',
          body: 'On 11 July I asked Rebecca to marry me. I had rehearsed it about forty times and forgot every word the moment she looked at me. It did not matter. She said yes.\n\nWe are now planning our wedding at Geko Ridge Wedding Venue near Pretoria, surrounded by green hills and everyone we love.',
          src: 'images/SheSaidYes.webp', alt: 'Brent and Rebecca at their engagement', caption: 'She said yes — our engagement moment.' } },
        { id: 'st-5', type: 'storyBlock', data: { title: '5. What comes next', side: 'left',
          body: 'On 21 October 2027 we will stand in front of our families and friends at Geko Ridge and promise each other the rest of our lives.\n\nWe would love nothing more than to have you there with us. Please [send us your RSVP](index.html) and find your seat on the [details page](details.html).',
          src: 'images/1000184109.webp', alt: 'Brent and Rebecca on a quad-biking safari', caption: 'Quad-biking safari — Rebecca won.' } }
      ]
    },
    details: {
      title: 'Details, Venue & Seating | Brent & Rebecca Welsford',
      sections: [
        { id: 'dt-hero', type: 'pageHero', data: { eyebrow: 'Everything you need to know', title: 'The Day, The Venue & Your Seat',
          lead: 'Thursday, 21 October 2027 at Geko Ridge Wedding Venue, near Pretoria, Gauteng.' } },
        { id: 'dt-timeline', type: 'timeline', data: { title: 'The day at a glance', items: [
          { time: '13:45', title: 'Gates open & parking', text: 'Please follow the attendant\'s directions. Parking is on the lawn to the left of the main gate.' },
          { time: '14:30', title: 'Guests arrive & are seated', text: 'Welcome drinks are served on the ridge terrace. Ushers will help you find your seat.' },
          { time: '15:00', title: 'Ceremony', text: 'The ceremony takes place in the open-air chapel. Please be seated by 14:50.' },
          { time: '16:00', title: 'Photos & canapés', text: 'Family photographs on the ridge, with canapés and a live acoustic duo on the terrace.' },
          { time: '18:00', title: 'Reception & dinner', text: 'Guests move into the glasshouse reception hall for speeches and a plated dinner.' },
          { time: '20:00', title: 'Dancing', text: 'First dance, then the floor is yours. The bar closes at 23:30.' },
          { time: '00:00', title: 'Music ends & guests depart', text: 'Strict venue curfew. Shuttle details will be shared closer to the day.' }
        ] } },
        { id: 'dt-venue', type: 'venue', tint: true, data: { title: 'Geko Ridge Wedding Venue',
          body: 'Geko Ridge sits on a working farm on the ridge line north-east of Pretoria, about 45 minutes from the city centre. The ceremony takes place in an open-air chapel facing the valley, and the reception is held in the adjoining glasshouse hall.',
          facts: [
            { label: 'Address', value: 'Geko Ridge Wedding Venue, Ridge Road, near Pretoria, Gauteng' },
            { label: 'Travel time', value: 'Approximately 45 minutes from Pretoria CBD' },
            { label: 'Parking', value: 'Free on-site parking with an attendant, including accessible bays' },
            { label: 'Accessibility', value: 'Step-free route from parking to the chapel and reception hall' },
            { label: 'Weather plan', value: 'The chapel has a covered canopy; the reception is fully indoors' },
            { label: 'Accommodation', value: 'Six guest cottages on the farm — ask us before you book' }
          ],
          src: 'images/gecko-ridge-wedding-venue-guesthouse-country-wedding-venue-pretoria-c3.webp',
          alt: 'Geko Ridge wedding chapel and landscaped grounds', caption: 'Geko Ridge chapel where we will be married.' } },
        { id: 'dt-rules', type: 'rules', data: { title: 'Venue rules at Geko Ridge',
          lead: 'Geko Ridge is a family farm as well as a wedding venue. A few house rules keep it that way.', items: [
          { bold: 'No outside alcohol.', text: 'The venue is fully licensed and holds a strict corkage policy.' },
          { bold: 'Music ends at midnight.', text: 'The farm\'s noise curfew is 00:00 and is enforced by the venue.' },
          { bold: 'No confetti, rice or glitter.', text: 'Please use the dried petals and bubbles provided.' },
          { bold: 'Smoking only in designated areas.', text: 'There is a marked smoking terrace beside the reception hall.' },
          { bold: 'No open flames or candles', text: 'without written approval. Battery tea lights are welcome.' },
          { bold: 'Children are welcome', text: 'but must be supervised by a parent at all times.' },
          { bold: 'No drones', text: 'without prior permission — the neighbouring property is a working farm.' },
          { bold: 'Decor setup', text: 'is allowed from 09:00 on the day. Nothing may be nailed, stapled or glued.' },
          { bold: 'Please take your belongings home.', text: 'The venue is not responsible for items left behind.' }
        ] } },
        { id: 'dt-guests', type: 'guestList', tint: true, data: { title: 'Guest list & seating plan',
          lead: 'Seats are assigned by how you know us: immediate family sits closest to the front, extended family behind them, and friends behind that. There are {maxSeats} seats in total — eight per row, four on each side of the aisle.' } },
        { id: 'dt-chart', type: 'seatingChart', data: { title: 'The seating chart',
          lead: 'Row 1 is closest to the front. Coloured seats are confirmed, dashed seats are still open.',
          note: 'The pulpit and aisle run down the centre between the two blocks of seats.' } },
        { id: 'dt-attr', type: 'attributions', tint: true, anchor: 'attributions', data: { title: 'Attributions & sources', groups: [
          { heading: 'Images', items: '**Story photographs:** Personal photographs supplied by Brent and Rebecca Welsford, used with permission.\n**Venue photograph:** Geko Ridge Wedding Venue.\n**favicon.svg:** Created for this project by Brent Welsford.' },
          { heading: 'Venue information', items: 'General venue details, the open-air chapel description and the house rules were summarised from information supplied by Geko Ridge Wedding Venue.\nTravel times and accessibility notes are the couple\'s own estimates.' },
          { heading: 'Code and other resources', items: '**MDN Web Docs** — reference material for the Fetch API, the <dialog> element and localStorage, [https://developer.mozilla.org/](https://developer.mozilla.org/).\nAll HTML, CSS and JavaScript on this site was written by Brent Welsford for WDD 231. No frameworks, templates or libraries were used.' }
        ] } }
      ]
    },
    confirm: {
      title: 'RSVP Received | Brent & Rebecca Welsford',
      sections: [
        { id: 'cf-main', type: 'confirm', data: {
          eyebrow: 'Thank you', yesTitle: 'Thank you, {name}!', noTitle: 'Thank you for letting us know, {name}',
          yesLead: 'We cannot wait to celebrate with you on {date}.',
          noLead: 'We are sorry you cannot make it on {date}, but we are grateful that you told us.',
          yesBanner: 'Your place is confirmed. Please arrive by {arrival} for the {ceremony} ceremony.',
          noBanner: 'If your plans change, you are always welcome to send us another reply.',
          listTitle: 'Your reply', seatingButton: 'See the seating chart', backButton: 'Back to the RSVP page' } }
      ]
    }
  },
  guests: [
    { id: 1, name: 'Joanne van Helsdingen', relationship: 'immediate', role: 'Mother of the groom', phone: '012-555-0101', email: 'joanne.vh@gmail.com', attending: true, partySize: 1, note: 'Helping with the flowers and the guest book.' },
    { id: 2, name: 'Pieter van Helsdingen', relationship: 'immediate', role: 'Father of the groom', phone: '012-555-0102', email: 'pieter.vh@gmail.com', attending: true, partySize: 1, note: 'Doing the welcome speech.' },
    { id: 3, name: 'Marlene Welsford', relationship: 'immediate', role: 'Mother of the bride', phone: '012-555-0103', email: 'marlene.w@gmail.com', attending: true, partySize: 1, note: 'Walking Rebecca down the aisle.' },
    { id: 4, name: 'Trevor Welsford', relationship: 'immediate', role: 'Father of the bride', phone: '012-555-0104', email: 'trevor.w@gmail.com', attending: true, partySize: 1, note: 'Bringing the family photo album for the display table.' },
    { id: 5, name: 'Elsa Welsford', relationship: 'immediate', role: 'Sister of the bride, maid of honour', phone: '012-555-0105', email: 'elsa.w@gmail.com', attending: true, partySize: 1, note: 'Organising the bridal party.' },
    { id: 6, name: 'Daniel van Helsdingen', relationship: 'immediate', role: 'Brother of the groom, best man', phone: '012-555-0106', email: 'daniel.vh@gmail.com', attending: true, partySize: 1, note: 'Best man speech is apparently a surprise.' },
    { id: 7, name: 'Sarie Botha', relationship: 'extended', role: 'Grandmother of the groom', phone: '012-555-0107', email: 'sarie.b@gmail.com', attending: true, partySize: 1, note: 'Would like a soft seat near the aisle.' },
    { id: 8, name: 'Koos Botha', relationship: 'extended', role: 'Grandfather of the groom', phone: '012-555-0108', email: 'koos.b@gmail.com', attending: true, partySize: 1, note: 'Bringing the camera.' },
    { id: 9, name: 'Rentia Fourie', relationship: 'extended', role: 'Aunt of the bride', phone: '012-555-0109', email: 'rentia.f@gmail.com', attending: true, partySize: 1, note: 'Vegetarian meal please.' },
    { id: 10, name: 'Kobus Fourie', relationship: 'extended', role: 'Uncle of the bride', phone: '012-555-0110', email: 'kobus.f@gmail.com', attending: false, partySize: 1, note: 'Working overseas, sends his love.' },
    { id: 11, name: 'Anja Fourie', relationship: 'extended', role: 'Cousin of the bride', phone: '012-555-0111', email: 'anja.f@gmail.com', attending: true, partySize: 1, note: 'Would love a plus one if space allows.' },
    { id: 12, name: 'Samkelo Ntamane', relationship: 'friend', role: 'Best friend of the groom', phone: '012-555-0112', email: 'samkelo.n@gmail.com', attending: true, partySize: 1, note: 'Requesting something with a beat after the first dance.' },
    { id: 13, name: 'Lerato Mokoena', relationship: 'friend', role: 'University friend of the bride', phone: '012-555-0113', email: 'lerato.m@gmail.com', attending: true, partySize: 1, note: 'Gluten free meal please.' },
    { id: 14, name: 'Megan Oosthuizen', relationship: 'friend', role: 'Friend of the bride', phone: '012-555-0114', email: 'megan.o@gmail.com', attending: true, partySize: 1, note: 'Bringing the confetti bubbles.' },
    { id: 15, name: 'Jarryd Bothma', relationship: 'friend', role: 'Friend from the mission', phone: '012-555-0115', email: 'jarryd.b@gmail.com', attending: false, partySize: 1, note: 'Cannot travel that week, but will celebrate from afar.' },
    { id: 16, name: 'Nikita Pillay', relationship: 'friend', role: 'Work friend of the groom', phone: '012-555-0116', email: 'nikita.p@gmail.com', attending: true, partySize: 1, note: 'Happy to help with the seating on the day.' }
  ]
};

export function clone(v) { return JSON.parse(JSON.stringify(v)); }

/** Fill in anything missing from a stored/imported site so old files keep working. */
export function normalizeSite(raw) {
  const d = clone(DEFAULT_SITE);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return d;
  const pages = raw.pages && typeof raw.pages === 'object' && !Array.isArray(raw.pages) ? clone(raw.pages) : {};
  for (const key of Object.keys(CORE_PAGES)) {
    if (!pages[key] || !Array.isArray(pages[key].sections)) pages[key] = d.pages[key];
  }
  for (const key of Object.keys(pages)) {
    const p = pages[key];
    if (!p || typeof p !== 'object' || !Array.isArray(p.sections)) { delete pages[key]; continue; }
    p.title = String(p.title || key);
    p.sections = p.sections.filter((s) => s && SECTION_TYPES[s.type]).map((s) => ({
      ...s, id: String(s.id || ('s-' + Math.random().toString(36).slice(2, 9))),
      data: { ...SECTION_TYPES[s.type].defaults, ...(s.data || {}) }
    }));
  }
  const settings = { ...d.settings, ...(raw.settings || {}) };
  if (!(Number(raw.version) >= 2)) { // upgrade a site saved by the first version
    settings.footerLinks = (settings.footerLinks || []).filter((l) => !/walkthrough video/i.test((l && l.label) || ''));
    if (/Built by hand with HTML/i.test(settings.copyright || '')) settings.copyright = d.settings.copyright;
    const home = pages.index;
    (home ? home.sections : []).forEach((x) => { // the long hero note is repeated in the RSVP introduction
      if (x.type === 'hero' && /We are so glad you found your way here/.test((x.data || {}).note || '')) x.data.note = '';
    });
    if (home && !home.sections.some((x) => x.type === 'lens')) {
      const at = home.sections.findIndex((x) => x.type === 'rsvp');
      const lens = clone(d.pages.index.sections.find((x) => x.type === 'lens'));
      home.sections.splice(at >= 0 ? at + 1 : home.sections.length, 0, lens);
    }
  }
  const nav = (Array.isArray(raw.nav) ? raw.nav : d.nav).filter((n) => n && pages[n.page] && n.page !== 'confirm');
  return {
    version: 2,
    settings,
    theme: normalizeTheme(raw.theme),
    nav,
    pages,
    guests: Array.isArray(raw.guests) ? raw.guests.filter((g) => g && g.name) : d.guests
  };
}

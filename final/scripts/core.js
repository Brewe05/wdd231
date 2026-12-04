// Shared logic: escaping, simple text formatting, guest merging and seat assignment.
// Pure module: used by the browser and by server.js.

export const REL_LABELS = { immediate: 'Immediate family', extended: 'Extended family', friend: 'Friend' };
export const REL_RANK = { immediate: 1, extended: 2, friend: 3 };

export const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (ch) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

export const normName = (n) => String(n == null ? '' : n).trim().replace(/\s+/g, ' ').toLowerCase();

/* ---------- {tokens} and **simple** formatting ---------- */

let TOKENS = {};
export function setTokens(settings, extra) {
  const s = settings || {};
  TOKENS = Object.assign({
    couple: s.brandName, date: s.dateLabel, arrival: s.arrivalTime, ceremony: s.ceremonyTime,
    venue: s.venueName, rsvpBy: s.rsvpBy, email: s.contactEmail, phone: s.contactPhone, maxSeats: s.maxSeats
  }, extra || {});
}
export function fillTokens(text, extra) {
  const all = extra ? Object.assign({}, TOKENS, extra) : TOKENS;
  return String(text == null ? '' : text).replace(/\{(\w+)\}/g, (m, k) => (all[k] != null ? String(all[k]) : m));
}

export function safeUrl(u) {
  const url = String(u).trim();
  if (/^[a-z][a-z0-9+.-]*:/i.test(url) && !/^(https?|mailto|tel):/i.test(url)) return '#';
  return url;
}

/** One line of text: escapes HTML, then **bold**, *italic* and [text](link). */
export function inline(text, extra) {
  let s = esc(fillTokens(text, extra));
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, url) => {
    const href = safeUrl(url);
    const ext = /^https?:/i.test(href) ? ' target="_blank" rel="noopener"' : '';
    return `<a href="${href}"${ext}>${label}</a>`;
  });
  s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  return s;
}

/** Multi-paragraph text: blank line = new paragraph, single newline = line break. */
export function rich(text, extra) {
  const src = String(text == null ? '' : text).trim();
  if (!src) return '';
  return src.split(/\n\s*\n/).map((p) => `<p>${inline(p, extra).replace(/\n/g, '<br>')}</p>`).join('');
}

/* ---------- Guests and seating ---------- */

const toSize = (v, fallback) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n >= 1 ? n : fallback;
};
const toStatus = (v) => (v === true || v === 'yes' ? true : v === false || v === 'no' ? false : null);

/**
 * Combine the invited list with website replies. A reply whose name matches an
 * invited guest updates that guest instead of adding a duplicate; a later reply
 * from the same name replaces an earlier one.
 */
export function mergeGuests(invited, rsvps) {
  const out = [];
  const byName = new Map();
  (invited || []).forEach((g, i) => {
    if (!g || !normName(g.name)) return;
    const e = {
      id: String(g.id != null ? g.id : 'inv-' + i), name: String(g.name).trim(),
      relationship: REL_LABELS[g.relationship] ? g.relationship : 'friend',
      role: g.role || 'Invited guest', phone: g.phone || '', email: g.email || '',
      attending: toStatus(g.attending), partySize: toSize(g.partySize, 1), note: g.note || '',
      source: 'Invitation list', invited: true
    };
    if (byName.has(normName(e.name))) return; // ignore exact duplicates on the invited list
    byName.set(normName(e.name), e);
    out.push(e);
  });
  (rsvps || []).slice()
    .sort((a, b) => String(a.submitted || '').localeCompare(String(b.submitted || '')))
    .forEach((r, i) => {
      const key = normName(r && r.name);
      if (!key) return;
      const attending = r.attending === 'yes' || r.attending === true;
      const update = {
        attending, partySize: attending ? toSize(r.partySize, 1) : 1,
        rsvpId: r.id || null, replied: r.submitted || true
      };
      const existing = byName.get(key);
      if (existing && existing.invited) {
        Object.assign(existing, update, {
          note: r.reason || existing.note, source: 'Invitation list · replied online',
          phone: existing.phone || r.phone || '', email: existing.email || r.email || ''
        });
      } else if (existing) {
        Object.assign(existing, update, {
          name: String(r.name).trim(), relationship: REL_LABELS[r.relationship] ? r.relationship : existing.relationship,
          note: r.reason || '', phone: r.phone || '', email: r.email || ''
        });
      } else {
        const e = Object.assign({
          id: 'web-' + (r.id || i), name: String(r.name).trim(),
          relationship: REL_LABELS[r.relationship] ? r.relationship : 'friend',
          role: 'Replied through the website', phone: r.phone || '', email: r.email || '',
          note: r.reason || '', source: 'Website RSVP', invited: false
        }, update);
        byName.set(key, e);
        out.push(e);
      }
    });
  return out;
}

/** Seats are given out in order: immediate family, extended family, friends; then by name. */
export function buildPlan(guests, maxSeats, seatsPerRow) {
  const max = toSize(maxSeats, 60);
  const ordered = guests.filter((g) => g.attending === true).sort((x, y) => {
    const d = (REL_RANK[x.relationship] || 9) - (REL_RANK[y.relationship] || 9);
    return d !== 0 ? d : x.name.localeCompare(y.name);
  });
  const plan = new Map();
  let next = 1;
  ordered.forEach((g) => {
    const size = toSize(g.partySize, 1);
    if (next > max) {
      plan.set(normName(g.name), Object.assign({}, g, { seatStart: null, seatEnd: null, unseated: size }));
      return;
    }
    const end = Math.min(next + size - 1, max);
    plan.set(normName(g.name), Object.assign({}, g, { seatStart: next, seatEnd: end, unseated: size - (end - next + 1) }));
    next = end + 1;
  });
  plan.perRow = toSize(seatsPerRow, 8);
  plan.max = max;
  return plan;
}

export function seatsUsed(plan) {
  let used = 0;
  plan.forEach((e) => { if (e.seatStart) used += e.seatEnd - e.seatStart + 1; });
  return used;
}
export function seatsNeeded(guests, exceptName) {
  const skip = exceptName ? normName(exceptName) : null;
  return guests.reduce((n, g) => (g.attending === true && normName(g.name) !== skip ? n + toSize(g.partySize, 1) : n), 0);
}

export function describeSeat(seat, perRow) {
  const row = Math.ceil(seat / perRow);
  const pos = ((seat - 1) % perRow) + 1;
  return { row, side: pos <= Math.ceil(perRow / 2) ? 'left' : 'right' };
}

export function seatSentence(entry, perRow) {
  if (!entry) return 'Seat not yet assigned.';
  if (!entry.seatStart) return 'The venue is full, so a seat has not been assigned yet. We will be in touch.';
  const d = describeSeat(entry.seatStart, perRow);
  let s = entry.seatEnd > entry.seatStart
    ? `Seats ${entry.seatStart} to ${entry.seatEnd}, starting in row ${d.row} on the ${d.side} side of the aisle.`
    : `Seat ${entry.seatStart}, in row ${d.row} on the ${d.side} side of the aisle.`;
  if (entry.unseated > 0) s += ` ${entry.unseated} of your party could not be seated because the venue is full.`;
  return s;
}

/* ---------- Closed guest list ---------- */
export const CONTACT_EMAIL = 'brentwelsford@gmail.com';
export const CONTACT_PHONE = '+27725273575';

export const NOT_ON_LIST_NOTE = 'We are so sorry we couldn’t have you attend this special event with us, ' +
  'but we hope you will join us virtually.';

/** True when the name is on the invited list (spacing and capital letters are ignored). */
export function isOnGuestList(site, name) {
  const key = normName(name);
  return !!key && ((site && site.guests) || []).some((g) => g && normName(g.name) === key);
}

/** The extra party members whose names are not on the invited list (returns the names as typed). */
export function unlistedMembers(members, site) {
  return (members || []).map((m) => String((m && m.name) || '').trim().replace(/\s+/g, ' '))
    .filter((n) => n && !isOnGuestList(site, n));
}

export function unlistedMessage(names) {
  const who = names.map((n) => `“${n}”`).join(', ');
  return `${names.length === 1 ? 'Guest' : 'Guests'} ${who} ${names.length === 1 ? 'is' : 'are'} not on the guest list. ` +
    'Due to the finite seats available we cannot have everyone attend. ' +
    `Please contact ${CONTACT_EMAIL} or call or WhatsApp on ${CONTACT_PHONE} to check if we have an extra space for ` +
    `${names.length === 1 ? 'this person' : 'these people'}.`;
}

/** Validate an RSVP. Returns an error message, or '' when the reply is fine. */
export function checkRsvp(entry, site, guestsNow, opts) {
  const s = site.settings;
  if (!normName(entry.name)) return 'Please enter your full name.';
  if (String(entry.name).length > 100) return 'That name is too long.';
  // Only people on the invited list may reply (the guest list is closed: seats are limited).
  if (!isOnGuestList(site, entry.name)) return NOT_ON_LIST_NOTE;
  if (!/^\S+@\S+\.\S+$/.test(entry.email || '') || entry.email.length > 200) return 'Please enter a valid email address.';
  if (String(entry.phone || '').length > 40) return 'That phone number is too long.';
  if (!REL_LABELS[entry.relationship]) return 'Please choose how you know us.';
  if (entry.attending !== 'yes' && entry.attending !== 'no') return 'Please tell us whether you can attend.';
  if (entry.attending === 'no' && !String(entry.reason || '').trim()) return 'Please tell us why you cannot make it.';
  if (String(entry.reason || '').length > 1000) return 'Your message is too long (1000 characters at most).';
  const maxParty = toSize(s.maxPartySize, 10);
  if (entry.attending === 'yes' && (entry.partySize < 1 || entry.partySize > maxParty)) {
    return `Party size must be between 1 and ${maxParty}.`;
  }
  // Everyone else in the party must be on the list too, and each needs their own details.
  if (entry.attending === 'yes' && entry.partySize > 1 && !(opts && opts.skipMembers)) {
    const members = Array.isArray(entry.members) ? entry.members : [];
    if (members.length !== entry.partySize - 1) return 'Please enter the details of everyone in your party.';
    const seen = new Set([normName(entry.name)]);
    for (const m of members) {
      if (!normName(m && m.name)) return 'Please enter the name of every person in your party.';
      if (String(m.name).length > 100) return 'A party member’s name is too long.';
      if (!/^\S+@\S+\.\S+$/.test(m.email || '') || m.email.length > 200) return `Please enter a valid email address for ${m.name}.`;
      if (!String(m.phone || '').trim()) return `Please enter a cell number for ${m.name}.`;
      if (String(m.phone).length > 40) return `The cell number for ${m.name} is too long.`;
      if (!REL_LABELS[m.relationship]) return `Please choose how ${m.name} knows us.`;
      if (seen.has(normName(m.name))) return `${m.name} has been entered more than once.`;
      seen.add(normName(m.name));
    }
    const unlisted = unlistedMembers(entry.members, site);
    if (unlisted.length) return unlistedMessage(unlisted);
  }
  if (entry.attending === 'yes') {
    const max = toSize(s.maxSeats, 60);
    const remaining = Math.max(0, max - seatsNeeded(guestsNow, entry.name));
    const contact = `${CONTACT_EMAIL} or call or WhatsApp on ${CONTACT_PHONE}`;
    if (remaining === 0) {
      return 'We are so sorry, and we truly wish we could say yes. Our wedding is a very small, intimate celebration, ' +
        `and every one of our ${max} seats has now been taken, so we cannot fit anyone else in. ` +
        'Please know this is not an easy thing for us to say, and it is no reflection on how much you mean to us. ' +
        'We would love for you to join us virtually, and we are grateful for your understanding. ' +
        `If you would like to talk to us, you are welcome to reach us at ${contact}.`;
    }
    if (entry.partySize > remaining) {
      return `We are so sorry, our wedding is a very small celebration and there ${remaining === 1 ? 'is only 1 seat' : 'are only ' + remaining + ' seats'} ` +
        `left out of ${max}, so we cannot fit a party of ${entry.partySize}. ` +
        `Please reduce the number of people in your party, or contact us at ${contact} and we will try our best to make a plan. ` +
        'Thank you so much for understanding.';
    }
  }
  return '';
}

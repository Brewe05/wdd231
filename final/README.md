# Brent & Rebecca — wedding website (with admin editor)

A rebuild of `wdd231/final` that keeps every original feature, looks like a designer-made wedding website, and adds an admin editor at **`admin.html`** that works like the Wedding Lens dashboard.

## What visitors get
- A full-screen photo banner with the names, the date, a live countdown, an **RSVP** button and a **Wedding Lens** button.
- A glass header that turns solid as you scroll, and on phones an app-style **tab bar** at the bottom (RSVP, Our Story, Details, Wedding Lens).
- **Day and night colours** (automatic by time of day, like the Wedding Lens app), elegant serif headings (the same fonts as the Wedding Lens), a soft background photo, and gentle fade-in animations.
- The RSVP form with a live seat counter, a required "why not" message when someone can't come, a second step for the rest of a party, a "welcome back" box with their seat, and a confirmation page. See **RSVP rules** below.
- Our Story, a timeline, venue details and rules, a guest list with filters and a details popup, and the 60-seat chart that fills automatically.
- **A link to the Wedding Lens app** in the header, the banner, a banner block on the home page, the footer, the phone tab bar and the confirmation page. The address is set in the editor under **Settings → Wedding Lens app** (currently `https://brewe05.github.io/wedding-lense/`).

## The editor (`admin.html`)
It has the same look and the same sections as the Wedding Lens dashboard: **Design · Pages · Guests · Settings**.
- **Design:** Quick Looks (ready-made colour schemes), day and night colours with an "automatic by time" mode, fonts and shape (heading font, body font, heading underline, text size, corner roundness), the **background picture** (your photos, an upload or a link, plus blur, visibility and softening), and an advanced custom-CSS box.
- **Pages:** drag blocks from the palette onto a page and drag the ⠿ handles to reorder. The ↑/↓ buttons do the same on a phone. Edit, hide, copy or delete any block, reorder the menu, and add new pages.
- **Live preview** beside the editor with Auto / Day / Night and Desktop / Tablet / Phone switches. Click anything in the preview to edit it.
- **Click to edit (in the preview):** click any text or picture to select it. A style bar appears above the preview with **font, size (A− / A+ or type a number), bold, italic, alignment, text colour and fill colour**. **Drag** the selected item to move it, or nudge it with the arrow keys (Shift = 10). **↑ Parent** selects the box around it, **Edit block** opens that block's words, **Hide** fades it out (it is hidden on the real site) and **Reset** puts it back. **Esc** deselects. Ctrl+click follows a link. The header, footer and phone menu can be styled too. Everything is part of Undo/redo and **Publish**; **Design → Click to edit → Reset all** clears every change.
  - **Phone and computer layouts are separate** for size and position. Use the Desktop / Phone buttons above the preview, then select and change the item; the style bar shows which layout you are editing. Fonts and colours are shared. A desktop size or position with no phone value shrinks smoothly on phones.
  - Items are found by their place inside the block (for example `div:nth-child(2)>h2:nth-child(1)`), stored in `section.edits` (and `siteEdits` for header/footer/menu). If you later add or remove something *above* an item in the same box, its style may land on a neighbour: select it and press Reset, then style it again.
- **Colour picker:** every colour button opens the same picker: a **hex code box with Copy**, a colour wheel, **"Pick a colour from the screen"** (Chrome and Edge: click any pixel in any window), **Recent colours** and the **website colours**. Each colour you choose is added to **Recent colours** (the last 24, kept in this browser) and shown in **Design → Colour history**, where a click copies its hex code. The Day/Night colour boxes use the same picker.
- **Guests:** add, edit and remove people on the invited list; see and delete website replies; export a CSV.
- **Settings:** names, date, contact details, seat count, the Wedding Lens link, the footer, **Administrators** (add and remove admins), your password, and backup / import / reset.
- **Photos:** everything you upload is resized (1600 px at most) and saved as **WebP**, about 300 KB or less.
- **On a phone** the editor works like the Wedding Lens dashboard: one column, sticky pill tabs, full-width cards, and a floating **Preview** button that opens the live preview full screen. Tap a block in the preview to jump straight to editing it. "Back to editing" returns.
- Undo/redo (Ctrl+Z / Ctrl+Y). Unpublished work is saved automatically as a draft. **Publish** makes it live.

## Three ways to run it
The site picks its mode automatically.

| Mode | When | Where data lives |
|---|---|---|
| **Firebase** (current setup) | `scripts/firebase-config.js` has an `apiKey` | Firebase (Firestore + Authentication). Works from GitHub Pages. |
| Server | no `apiKey`, and you run `node server.js` | the `data/` folder on the computer running the server |
| Static | no `apiKey`, no server | each guest's own browser; the admin downloads `site.json` to publish |

To turn Firebase off, set `apiKey: ''` in `scripts/firebase-config.js`.

---

## RSVP rules
The guest list is **closed**: only people you add in the editor (Guests tab) can RSVP. The site starts with an **empty list**, so nobody can reply until you add guests and press **Publish**. There is no "invited only" switch any more; the rule is always on.

1. **Name not on the list.** Nothing is saved. The visitor sees: *"We are so sorry we couldn't have you attend this special event with us, but we hope you will join us virtually."* Capital letters and extra spaces are ignored; spelling must match, so add each guest exactly as they will type their name.
2. **Party of more than one.** After the first form (name, email, mobile, how they know you, attending, party size, message) a second step asks, for each other person: **full name, email, cell number (all required) and how they know you**. A **Back** button returns to the first form. The party size includes the person replying.
3. **Everyone in the party must be on the list.** If any extra person is not, **nothing is saved** and the error names them: *"Guest "Name" is not on the guest list. Due to the finite seats available we cannot have everyone attend. Please contact brentwelsford@gmail.com or call or WhatsApp on +27725273575 to check if we have an extra space for this person."* To make room for someone, add them to the guest list in the editor and press Publish.
4. **Seats full.** When all seats (Settings → Total seats) are taken, or the party is bigger than the seats left, the visitor gets a warm apology that the wedding is small, that this is no reflection on them, and an invitation to join virtually. Seats are counted from the party size.
5. **Where details go.** The extra people's names, emails and cell numbers are stored with the reply as private data (admins only). The editor shows them under each reply, and the guest's confirmation page lists their party. They are never shown on the public guest list.

The contact email and WhatsApp number in messages 3 and 4 are fixed in `scripts/core.js` (`CONTACT_EMAIL`, `CONTACT_PHONE`), not read from Settings. The wording of every message is in the same file. The checks run in `checkRsvp()`, which the browser and `server.js` share. **`firestore.rules` changed with this feature** (private reply data may carry a `members` list), so paste it into the Firebase console and Publish it again.

---

## Firebase setup (GitHub Pages + Firebase)

The pages stay on GitHub Pages. Only the data (content, invited list, RSVPs, admin login) lives in Firebase. The project is configured in `scripts/firebase-config.js` (project `brwedding-a983e`). Do these once:

1. **Database and login (Firebase console):** Build → Firestore Database → Create database (production mode). Build → Authentication → Get started → Email/Password → Enable.
2. **Security rules:** Firestore Database → Rules → paste the whole of `firestore.rules` → Publish. **Do this again whenever `firestore.rules` changes.**
3. **First admin:** Authentication → Users → Add user. Copy the User UID. In Firestore, create a collection `admins` with a document whose ID is that UID (any field, for example `ok` = `true`). After that, admins can add and remove other admins in **Settings → Administrators**. You cannot remove yourself, so there is always at least one admin.
4. **Allowed domain:** Authentication → Settings → Authorized domains → add `brewe05.github.io`.
5. **Upload the site:** copy this folder into the `final/` folder of your `wdd231` repository, then open `https://brewe05.github.io/wdd231/final/admin.html`.
6. **First login:** log in and press **Publish** once. Until you publish, visitors see the starter content from `data/site.json`.
7. **(Recommended)** Google Cloud console → APIs & Services → Credentials → your browser key → restrict it to the website `https://brewe05.github.io/*`.

### Keeping Firebase's free limits safe
The site is built to use as few reads, writes and connections as possible:
- **No real-time listeners.** Every read is a one-off request, and the connection to Firestore is closed a few seconds after the last one.
- **One document for the whole site.** The content and the invited list are a single document, so a page view costs 1 read, and a visitor who clicks around within 5 minutes costs none (the browser keeps a copy).
- **Replies are only fetched where they are shown** (the RSVP page, the guest list and seating chart, the confirmation page). Pages like Our Story never fetch them.
- **After the first visit, only new replies are fetched.** When an admin deletes a reply, visitors fetch the list once more.
- **Uploaded photos are cached in the browser for good**, because they never change.
- **Editor:** opening it reads only the site and your admin record. Replies (2 reads each) load only when you open the Guests tab, and are reused for 5 minutes. **Publish writes 2 documents, and nothing at all when nothing changed.**
- A wedding-sized site uses a small fraction of the free daily quota. You can see usage in the Firebase console under Usage.

### What visitors can and cannot do
- **Can:** read the website, see the guest list (names, seats, notes), and send **one new RSVP** with valid details.
- **Cannot:** change or delete anything, or read other people's emails, phone numbers or RSVP messages (those are stored separately and only admins can read them).
- Phone numbers and emails on the invited list stay private unless you turn on "Show guests' phone numbers and emails" in Settings.

### Limits to know about (free plan)
- **"The venue is full" is checked in the visitor's browser only.** The free plan has no server code, so a technically skilled person could overbook. The editor warns you when more people are attending than there are seats, and you can delete a reply.
- **The guest list is closed. Firebase itself checks the name of the person replying**, using the names from your last Publish. After adding someone to the list, press Publish so they can reply. The names of the *other* people in a party are checked in the visitor's browser and by `server.js`, but not by Firebase (the free rules cannot check a list of names).
- Anyone can send RSVPs, so spam is possible. You can delete fake ones in the editor.
- Changes you publish can take up to **5 minutes** to appear for visitors who already opened the site, because their browser keeps a copy to save reads.
- Uploaded photos are stored in Firestore (about 300 KB each) because Firebase Storage needs a paid plan.
- Back up from time to time: **Settings → Download backup**.

### Trying it on your own computer (optional)
`firebase.json` is set up for the Firebase emulator, so you can test without touching your real project. It needs Node and Java 11+:
```
npx firebase-tools emulators:start --only firestore,auth --project demo-brwedding
```
Serve this folder with any static web server and open pages with `?emulator=1` on `localhost`. This only works on localhost.

---

## Server mode (optional, without Firebase)
Needs Node.js 18 or newer; nothing to install. Set `apiKey: ''` in `scripts/firebase-config.js`, then:
```
node server.js
```
Site: http://localhost:8080/ · Editor: http://localhost:8080/admin.html. Create the admin password on the computer running the server (or start with `ADMIN_PASSWORD=yourpassword`). Data is in `data/` (`site.json`, `rsvps.json`, `admin.json`), which the server never serves directly. Options: `PORT`, `HOST=0.0.0.0`. Use HTTPS for a public site and back up `data/`.

## Static mode
With no Firebase and no server, the editor runs in "Local mode": edits are saved in your browser, and **Publish downloads `site.json`**. Replace `data/site.json` with that file and push it. RSVPs are saved only on each guest's own device. `data/site.json` is public.

> The pages use JavaScript modules, so open them through a web server or GitHub Pages, not by double-clicking the HTML files.

## Files
`index.html`, `story.html`, `details.html`, `rsvp_recieved.html`, `page.html` (pages you add) and `admin.html` · `scripts/` (`defaults.js` content, blocks and themes, `core.js` seating and formatting, `edits.js` per-item styles and positions, `inspect.js` click/drag inside the preview, `visual.js` style bar and colour picker, `render.js` page building, `store.js` data, `fb.js` Firebase, `firebase-config.js`, `site.js`, `admin.js`) · `styles/` (`site.css`, `admin.css`, `fonts.css`) · `fonts/` (self-hosted, the same families as the Wedding Lens) · `firestore.rules`, `firebase.json` · `server.js`.

# Brent & Rebecca — wedding website (with admin editor)

A rebuild of `wdd231/final` that keeps every original feature and adds an admin editor at **`admin.html`**.

## Features
**Guests (same as the original):** RSVP form with a live seat counter; a required "why not" message when someone can't come; a "welcome back" box with your seat; a confirmation page; a countdown; Our Story; the timeline, venue and rules; a guest list with filters and a details popup; a 60-seat chart that fills automatically (immediate family first, then extended family, then friends); a mobile menu.

**Admin editor (`admin.html`):**
- Password login.
- **Pages & blocks:** drag blocks from the palette onto a page, and drag the ⠿ handles to reorder them (↑/↓ buttons also work, including on touch screens). You can edit, hide, duplicate or delete any block, reorder the top menu, and add new pages.
- **Live preview** beside the editor, with Desktop, Tablet and Phone sizes. Click a block in the preview to edit it. "Open in new window" shows a preview that also updates live.
- **Colours & fonts:** colour pickers with hex boxes, ready-made colour schemes, a contrast warning, fonts and corner roundness.
- **Guests & RSVPs:** add, edit and remove people on the invited list (status, party size, role, contact details, notes). You can see and delete replies sent through the website and export the list as a CSV file.
- **Photos:** every picture you upload is automatically resized (1600 px at most on the longest side) and saved as **WebP**, shrunk to about 300 KB or less. This applies to JPG, PNG, GIF and SVG files too.
- **Settings:** names, date, countdown, contact details, seat count, an "invited guests only" RSVP rule, whether phone numbers are shown publicly, the footer, the password, and backup/import/reset.
- Undo/redo (Ctrl+Z / Ctrl+Y). Unpublished work is saved automatically as a draft. **Publish** makes the changes live.

## Three ways to run it
The site picks its mode automatically.

| Mode | When | Where data lives |
|---|---|---|
| **Firebase** (current setup) | `scripts/firebase-config.js` has an `apiKey` | Firebase (Firestore + Authentication). Works from GitHub Pages. |
| Server | no `apiKey`, and you run `node server.js` | the `data/` folder on the computer running the server |
| Static | no `apiKey`, no server | each guest's own browser; the admin downloads `site.json` to publish |

To turn Firebase off, set `apiKey: ''` in `scripts/firebase-config.js`.

---

## Firebase setup (GitHub Pages + Firebase)

The pages stay on GitHub Pages. Only the data (content, invited list, RSVPs, admin login) lives in Firebase. The project is already configured in `scripts/firebase-config.js` (project `brwedding-a983e`). Do these once:

**1. Turn on the database and login (Firebase console)**
- **Build → Firestore Database → Create database** (production mode, any nearby region).
- **Build → Authentication → Get started → Sign-in method → Email/Password → Enable.**

**2. Publish the security rules** (they are what protects your guests' data)
- Firestore Database → **Rules** tab → delete everything → paste the whole of `firestore.rules` → **Publish**.

**3. Create your admin account**
- Authentication → **Users → Add user** (your email and a strong password).
- Copy that user's **User UID**.
- Firestore Database → **Start collection** → ID `admins` → Document ID = the User UID you copied → add any field (for example `ok` = `true`) → Save.
- This is what makes an account an admin. This first one has to be made by hand; after that, any admin can add or remove other admins from the editor (**Settings → Administrators**: enter the new admin's email and a temporary password). You cannot remove yourself, so there is always at least one admin. Removing an admin takes away their rights; their login stays but cannot change anything.

**4. Allow your GitHub Pages address**
- Authentication → **Settings → Authorized domains → Add domain** → `brewe05.github.io`.

**5. Upload the site to GitHub**
- Copy the contents of this folder into the `final/` folder of your `wdd231` repository (replace the old files and delete the old `styles/small.css`, `styles/large.css`, `styles/normalize.css` and `scripts/wedding*.js`). You don't need `server.js`, `package.json` or `.gitignore` there, but they do no harm.
- Wait for GitHub Pages to update, then open https://brewe05.github.io/wdd231/final/admin.html

**6. First login**
- Log in with your admin email and password, check everything in the preview, then press **Publish**. This copies the content into Firebase. Until you do, visitors see the starter content from `data/site.json`.

**7. (Recommended) Restrict the API key**
- Google Cloud console → APIs & Services → Credentials → your browser key → Application restrictions → **Websites** → add `https://brewe05.github.io/*`. The key is not a secret, but this stops other sites using your quota.

### What visitors can and cannot do
- **Can:** read the website, see the guest list (names, seats, notes), and send **one new RSVP** with valid details.
- **Cannot:** change or delete anything, or read other people's emails, phone numbers or RSVP messages. Those are stored separately and only admins can read them.
- Guests' phone numbers and emails on the invited list are also kept private unless you turn on "Show guests' phone numbers and emails" in Settings.
- Wrong passwords are limited by Firebase itself. "Forgot password?" on the login screen sends a reset email.

### Limits to know about (free plan)
- **"The venue is full" is checked in the visitor's browser only.** Firebase's free plan has no server code, so a technically skilled person could send an RSVP that goes over your seat count. The admin screen warns you when more people are attending than there are seats, and you can delete a reply.
- **The "only invited people may RSVP" rule is enforced by Firebase itself,** using the names from your last Publish. After you add someone to the list, press Publish so they can reply.
- Anyone can send RSVPs, so a spammer could fill the list with fake ones. You can delete them in the editor. Firebase has no rate limit without extra services.
- Free-plan usage limits are far above what a wedding site needs, but check Firebase's current limits.
- Uploaded photos are stored in Firestore (about 300 KB each) rather than Firebase Storage, which needs a paid plan.
- Back up your content from time to time: **Settings → Download backup**.

### Testing the rules on your own computer (optional)
`firebase.json` is set up for the Firebase emulator, so you can try everything without touching your real project. It needs Node and Java 11+:
```
npx firebase-tools emulators:start --only firestore,auth --project demo-brwedding
```
Then serve this folder with any static web server and open the pages with `?emulator=1` on `localhost`. This only works on localhost.

---

## Server mode (optional, without Firebase)
Needs Node.js 18 or newer. There is nothing to install.
```
node server.js
```
Open http://localhost:8080/ for the site and http://localhost:8080/admin.html for the editor. Set `apiKey: ''` in `scripts/firebase-config.js` first.
- Create the admin password **on the computer running the server** (first-time setup only works from localhost), or start the server with `ADMIN_PASSWORD=yourpassword`.
- Data is stored in `data/`: `site.json`, `rsvps.json` and `admin.json` (the hashed password). The server never serves these files directly.
- Options: `PORT=8080`, and `HOST=0.0.0.0` to allow other devices. For a public site, put it behind HTTPS. Back up `data/` regularly.

## Static mode
With no Firebase and no server, the editor runs in "Local mode": your edits are saved in your browser, and **Publish downloads `site.json`**. Replace `data/site.json` with that file and push it. RSVPs are saved only on each guest's own device. `data/site.json` is public, including the invited list's contact details.

> The pages use JavaScript modules, so open them through a web server or GitHub Pages, not by double-clicking the HTML files.

## Files
`index.html`, `story.html`, `details.html`, `rsvp_recieved.html`, `page.html` (pages you add) and `admin.html` · `scripts/` (`defaults.js` content and block types, `core.js` seating and formatting, `render.js` page building, `store.js` data, `fb.js` Firebase, `firebase-config.js`, `site.js`, `admin.js`) · `styles/site.css`, `styles/admin.css` · `firestore.rules`, `firebase.json` · `server.js`.

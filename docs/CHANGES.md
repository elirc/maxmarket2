# FarmLink — second improvement pass, v1.3 (18 December 2026)

This pass added trust and ratings, moderation, nine more crops, a larger sample market, a Prices page, a Learn page, a phone-first layout, and a round of security and UX fixes found by independent review. The report for the previous pass (17 December) follows below, unchanged.

**At a glance:** 18 crops (was 9), 48 sample listings (was 21), 6 pages (was 4), 77 automated tests (was 34), 19 browser checkpoints (was 11). All green on the final code.

Related: [API-CONTRACT.md](API-CONTRACT.md) (v1.3 and the backend's round notes), [screenshots/](screenshots/).

## 1. How the work was done

One orchestrator (Fable) reviewed the code, wrote the v1.3 contract and the shared stubs, decided scope and every fix, and re-ran all gates at the end. Five Opus agents did the rest:

| Agent | Role |
|---|---|
| Backend engineer | v1.3 API, migrations, sample data, tests; then three fix rounds |
| Frontend engineer | App features and phone layout, browser test; then one fix round |
| Content engineer | Prices page, Learn page, guide content, crop illustrations; then two fix rounds |
| Backend and security reviewer (read-only) | Independent review; every finding came with a reproduction script |
| UX, accessibility and visual QA reviewer (read-only) | Walk-through at 360, 390, 768, 1024 and 1440 px with seven accounts |

Each builder was also asked for a second opinion on the plan. The decisions that came out of those opinions and the two reviews are in section 4.

## 2. What is new

### Trust and ratings
- After an offer is accepted, either party can rate the other 1 to 5 stars with an optional comment, and edit it later. Practice deals on sample listings cannot be rated.
- Listings and offers show a trust line: average stars, how many people the member has traded with, and "Member since" (month only).
- You see the other person's rating and comment only after you have rated too. A rating counts toward the public average once both sides have rated, or after 14 days.
- One rating per pair of people counts, and "traded with" counts distinct people, so two accounts cannot inflate each other.

### Moderation
- An operator token (`ADMIN_TOKEN`) enables two operator routes: list reported listings, and dismiss the reports or remove the listing.
- With a token set, a listing reported by `REPORT_HIDE_AFTER` (default 3) registered accounts at least a day old shows "Under review" and leaves the market until checked. Without a token, auto-hiding is off, because nobody could unhide.
- Reports are only accepted on listings the reporter can see, and are limited per user as well as per address.

### Limits and caps
- Price up to ₦100,000/kg and quantity up to 1,000,000 kg, on listings, offers and counters.
- Per user: 10 new listings, 30 offers, 30 ratings and 10 reports an hour.
- Sign-in lock: 10 failed attempts per phone number and address in 15 minutes.
- At most 60 new guest sessions per address per minute; unknown API paths no longer create guests.
- The market payload carries the newest 500 open listings plus your own, saved and offered-on ones.

### Content
- Nine more crops: beans, groundnut, sorghum, millet, soybeans, ginger, okra, sweet potato, pineapple, each with an illustrated tile in the style of the hero artwork.
- 48 sample listings across all 18 crops and 35 states. Databases seeded with the original 21 are topped up at start-up.
- **Prices page:** per crop, what buyers are paying and sellers are asking (range, median, counts, kg), the gap, a per-state breakdown, sorting, a state filter and a "Real listings only" switch. Outlier prices are left out and thin data is marked "Few listings".
- **Learn page:** getting started, safe-trading checklists, 18 crop guides (grading, storage, packing, transport, what buyers look for), a harvest calendar, weights and measures with a converter, 20 FAQ answers and a 23-term glossary, with search and shareable links (`#learn/<crop>`).

### App
- Phones get a fixed bottom tab bar with six tabs and a compact hero, so the first listing is on the first screen at 360 px. The hero illustration is not downloaded on phones.
- Marketplace: crop chips with thumbnails, removable filter chips, a stats strip (desktop), and "Show more" paging.
- My listings shows how many open listings match each active one. The listing detail shows similar listings and a link to that crop's guide.
- Listing and offer forms have a "Convert from bags or baskets" helper and a title character counter.
- The price guide ignores the other party's own listings in the counter dialog and no longer generalises from a single listing.

## 3. Verification (run by the orchestrator on the final code)

| Gate | Result |
|---|---|
| `npm test` | 77 of 77 pass, exit 0 |
| `npm run build` | exit 0 |
| `node test/flows.mjs` | pass twice in a row, exit 0, 19 checkpoints, none skipped |
| Production server on a copy of the real `data/farmlink.sqlite` | migrated and topped up to 48 listings and 18 crops, `integrity_check: ok`, pages and tiles served |

The backend engineer also removed 44 guards one at a time across its rounds; every removal made at least one test fail. The suite includes a performance smoke test (2,000 listings, 10,000 offers, 1,000 reports; market load budget 500 ms). The real database was never modified.

## 4. Findings from review and what was decided

| Finding | Decision |
|---|---|
| Under-review check ran per listing on every market load; 100 reports from fresh accounts took the load from about 0.3 s to 4 s | Computed once per query; back to about 0.3 s; performance test added |
| Three accounts could self-deal, then hide any listing, with nobody able to unhide | Auto-hide needs an operator token; the "has a deal" shortcut was removed |
| One ₦10,000,000/kg listing distorted the price guide and Prices page | Server caps, outlier trimming, headline rules |
| No listing visible on a phone's first screen | Compact phone hero; stats strip and duplicate crop select hidden on phones |
| Rating comments stored but never shown; blind ratings leaked through the average | Comments shown to the two parties; averages wait for both sides or 14 days |
| Keyboard focus hidden behind the tab bar; truncated converter select; tiny select hit areas on Prices | Fixed |
| Prices about 10 screens and Learn about 22 on phones; calendar needed sideways scrolling | Compact and collapsible phone layouts, about 3 screens each; calendar fits 360 px |
| Guest reports moved to the account at sign-in, bypassing the report limit | Reports no longer move; bookmarks still do |
| Parallel sign-ins slipped past the lock; under-review status leaked to strangers | Fixed |
| Two FAQ answers out of date; millet tile unclear | Rewritten; redrawn (sorghum and soybeans too) |

## 5. Known limits

- Operators cannot see rating comments, and there is no moderation screen: the operator routes are used with a tool such as curl.
- The sign-in lock is keyed on phone number and address, so an attacker who rotates addresses is held back only by the per-address limit.
- A person with very few ratings could still work out a 14-day-old one-sided rating from their average.
- Search and filters run in the browser, so with more than 500 open listings older ones are not searched (the page says so).
- Sample prices often have buyers above sellers, so the Prices "gap" reads as buyers offering more.
- Groundnut and ginger tiles are weaker than the rest at thumbnail size.
- Not run this pass: axe-core (not installed), a real screen reader, a real low-end phone.
- Crop guide content is general guidance written without a subject expert's review; unit weights are approximate and marked so.
- The folder is still not its own git repository; `FarmLink-source.zip` and `preview/` are out of date.

---

# FarmLink — review and improvement pass (17 December 2026)

This report covers a full review of FarmLink: new features, UX and UI improvements, bug fixes and security hardening. It also records how each change was checked.

**At a glance:** 8 new features. About 50 UX, accessibility and visual fixes. 14 backend bug fixes and hardening items. The test suite went from 3 API tests plus a 3-step browser flow to 34 API tests plus an 11-checkpoint browser flow. Everything runs green.

Related documents:
- [API-CONTRACT.md](API-CONTRACT.md): the API as it now stands, including the v1.2 amendments that came out of review.
- [screenshots/](screenshots/): key screens after the changes.

---

## 1. How the work was done

The code was small, so I read all of it first and wrote down the defects I could already see. I then wrote the API contract (`docs/API-CONTRACT.md`) before any agent started, so the backend and frontend could be built in parallel against the same spec. Each agent was given its own set of files.

| Wave | Agent (Opus) | Role |
|---|---|---|
| 1 | Backend engineer | Implemented the contract, fixed and hardened the API, wrote the tests |
| 1 | Frontend engineer | Built 8 features and did the UX/accessibility pass, extended the browser test |
| 2 | Backend reviewer (read-only) | Independent review; proved each finding with a script |
| 2 | Frontend reviewer (read-only) | Independent review; proved each finding with Playwright |
| 2 | Visual/accessibility QA (read-only) | About 500 screenshots at 360/390/768/1024/1440 px, axe-core, keyboard, contrast and reduced-motion checks |
| 3 | Backend fixer | Fixed the confirmed backend findings and added v1.2 to the contract |
| 3 | Frontend fixer | Fixed all frontend and QA findings |

The two reviewers worked independently and found the same serious bug, the counter-offer price race in §4.1, one from the server and one from the browser. Afterwards I re-ran every test myself instead of relying on the agents' reports (see §7).

---

## 2. New features

### 2.1 Counter-offers
- **Owner:** on a pending offer, the listing owner can choose **Counter** and propose a new price per kg. The dialog shows the new total and the price guide. The owner can counter again or decline.
  - While a counter is open, the owner cannot accept the original offer. The card reads "You countered at ₦X/kg — waiting for reply".
- **Other party:** sees "Counter-offer: ₦X/kg (total ₦Y)" with **Accept counter** or **Withdraw**.
  - Accepting fills, partially fills or outbids exactly as a normal acceptance does, and shares phone numbers.
- **Price check on accept:** the accept request carries the price the user was shown. If the owner changed the counter in the meantime, the server refuses. The dialog then explains "The counter-offer has changed. Check the new price.", shows the old and new prices, and asks again.
- Counter-offers appear in notifications.

### 2.2 Edit listing and post again
- Owners can edit an open listing.
- Once an offer depends on the listing (pending or accepted), the crop, state, town and transport are locked. A note in the form explains why. Price, quantity, deadline, title and notes can still change.
- Lowering the quantity below a pending offer marks that offer *Outbid*.
- Closed, filled or expired listings get **Post again**, which opens a prefilled form with a new deadline.

### 2.3 Shareable listing links
- Every listing has a deep link, `#listing/<id>`, that opens its detail view directly.
- **Share** uses the phone's native share sheet where there is one. Otherwise it shows **Share on WhatsApp** (title, price, quantity, place and link) and **Copy link**.
- Unknown or closed links show a friendly "no longer available" state.

### 2.4 Price guide
The new-listing, edit, offer and counter forms show a market reference for the same crop. For example: "Buyers are paying ₦850–₦960/kg for Tomatoes (2 open requests) · median ₦900".
- It never counts your own listings or the listing being viewed.
- It respects **Hide sample listings**.
- If there are no real listings for that crop, it falls back to sample listings and labels them "from sample listings".

### 2.5 Profile and password
- The account dialog lets signed-in users change their display name and change their password.
- A password change re-hashes with a fresh salt, signs out every other session and keeps the current one.

### 2.6 Report listing
- Any visitor can report a listing as spam, misleading, duplicate or other, with optional details.
- Reports are stored in a `reports` table for moderation. They are rate-limited per IP and kept even after a guest account is pruned.

### 2.7 My listings dashboard
- Listings are split into **Active** and **Closed and expired**.
- Each own card shows an "N offers" badge that links to the received offers, plus "Edited" when it has been changed.

### 2.8 Offers page and social proof
- **Offers page:**
  - Status filters: All / Pending / Accepted / Closed.
  - A summary line, e.g. "3 pending offers · 2 accepted deals · ₦169,000".
  - Relative times.
  - Offers you can act on are listed first.
- **Listings:**
  - Cards and details show "N offers so far" (real offers only).
  - The detail view shows "Posted 3h ago" and how many days are left.

---

## 3. UX, UI and accessibility improvements

**Interaction**
- The whole listing card can be clicked or opened from the keyboard. The bookmark stays a separate button and is hidden on your own listings.
- Card skeletons replace "Loading marketplace…". A failed first load shows a clear message with **Try again** instead of loading forever.
- The marketplace tab, sort and filters are remembered across reloads.
- Notifications:
  - Each unread item is styled.
  - Times are relative, and there is an empty state.
  - Choosing a notification opens the right Offers tab and focuses that offer.
  - New visitors no longer see an unread dot with nothing behind it.
- Forms:
  - Errors appear inline under the field they belong to, and the first invalid field gets focus.
  - Number fields use numeric keyboards on mobile and accept "1,000".
  - Double submits are blocked.
  - Server errors from sign-in appear on the matching field.
- Placeholders now read as examples ("e.g. 500") so they don't look like real values.
- Negative proceeds read "− ₦…", and only the bottom line turns red.
- Toasts show inside dialogs at the top of the screen, don't block taps on the button underneath, and wrap at a readable width.
- A text-selection drag that ends on the backdrop no longer closes a dialog and loses the draft.
- Leaving a listing dialog for another page no longer leaves it in history, so Back doesn't reopen it.
- A malformed link such as `/#%E0%A4%A` no longer blanks the page.
- The Offers tab chooses Sent or Received again on each visit, so new received offers are not hidden behind "No sent offers yet".
- The listing dialog's heading is now the listing title. Copy and empty states are consistent.

**Accessibility (WCAG AA)**
- **Blocker fixed:** the Withdraw, Decline and Close listing confirm buttons had red text on a red background (contrast 1.06:1) and looked blank. They now have white text.
- Focus:
  - Never drops to the page body after an action. It lands on the affected offer card or the page heading.
  - Dialogs focus their first field or heading, and focus returns to the button that opened them.
- Visible focus rings everywhere, including the search box, which previously had an almost invisible ring.
- Touch targets are at least 40 px on mobile: dialog close, bell, bookmark, chips, text buttons and checkbox rows.
- Toasts use a live region that announces reliably. **Not yet tested with a real screen reader.**
- Heading order is fixed (h1 → h2 → h3). The report reasons are a proper radio group. Decorative icons are hidden from screen readers. There is a "Skip to content" link. `prefers-reduced-motion` is respected.
- axe-core reports **0 violations** at 390 px and 1440 px. That run came just before a few final small CSS tweaks and was not repeated afterwards.

**Visual**
- The design is unchanged: same Fraunces/DM Sans type, deep green, cream hero and photography.
- Offer cards no longer break apart on narrow phones; the status pill now sits under the title.
- Card footers line up across a grid row.
- Status chips wrap instead of being cut off at 360 px.
- The sticky dialog header gets a divider when the content scrolls.
- Phone numbers are formatted (0803 123 4567).

---

## 4. Bug fixes and hardening (backend)

### 4.1 Bugs that came up in review
| # | Problem | Fix |
|---|---|---|
| 1 | **Counter-offer price race.** If the owner re-countered while the other party had the accept dialog open, Accept bound them to the new price, e.g. ₦9,000,000 instead of the ₦920 they saw. | The accept request must name the counter price. A mismatch returns 409 and the UI explains it. |
| 2 | **Editing changed deals already made.** An owner could switch an accepted rice/pickup/Minna deal to yam/delivery/Kano, or switch a pickup listing to delivery after the seller had priced with no transport cost. | While any offer is pending or accepted, crop, town, state and transport are frozen (409). |
| 3 | **Sample market emptied itself.** Sample deadlines were set once at seeding and never refreshed, so a demo site was empty after about 16 days. | Expired sample listings roll forward hourly and on start-up, keeping each one's original spread. |
| 4 | **Unlimited guest rows.** Every visit without a cookie and every logout created a permanent `users` row, so crawlers grew the table forever. | Guest sessions last 7 days and renew with use. Inactive guests are pruned hourly. User ids are no longer reused (`AUTOINCREMENT`). |
| 5 | **Production error pages leaked stack traces** with absolute file paths (e.g. `GET /%E0%A4%A`). | Plain-text 400/404/500 handlers that keep the security headers. |
| 6 | Accepting an offer larger than the remaining quantity was not guarded. | 409 on every acceptance path. |
| 7 | Offers on an expired listing could never be withdrawn or declined; they stayed *Pending* forever. | Withdraw and decline are allowed after the deadline, in both the UI and the API. |
| 8 | Login re-used the account row read before the slow password hash, so a password changed in between could still be accepted. | The row is read again after the hash. |
| 9 | A malformed stored password blob caused a 500. | Treated as a mismatch (401). |
| 10 | The public "offers so far" count included guests' practice offers and offers on expired listings. | Counts real offers on open listings only. |

### 4.2 Hardening
- **Security headers:** `nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY`, `COOP` and `Permissions-Policy` on every response. HSTS when `COOKIE_SECURE=1`. A strict Content-Security-Policy in production (no inline script, no external origins), checked against the built app. `x-powered-by` is off.
- **Rate limits:** the login rate-limit map is now bounded and swept, so it no longer grows forever. Password changes count toward the login limit, and reports have their own limit of 20 per minute per IP (generous because Nigerian mobile networks put many users behind one IP).
- **`TRUST_PROXY`:** a new option so rate limits see real client IPs behind a TLS proxy.
- **API responses:** unknown `/api/*` routes return JSON 404 instead of the app's HTML. Malformed or oversized request bodies return short, clean messages.
- **Database:**
  - Indexes on offers, listings, sessions and reports.
  - `busy_timeout`.
  - Migrations run at start-up and are safe on old databases. A copy of the existing `data/farmlink.sqlite` migrated with all rows kept and `integrity_check: ok`.
- **Sessions:**
  - Signing in moves a guest's bookmarks and reports to the account.
  - Registered sessions renew with use, so active users stay signed in.
  - Password change and logout revoke old sessions.

---

## 5. Files

| Area | Files |
|---|---|
| Backend | `api.js` (rewritten and extended), `maintenance.js` (new: demo rolling, pruning), `server.js` (headers, CSP, error pages, `TRUST_PROXY`), `seed.js` (exports sample metadata). `shared.js` unchanged. |
| Frontend | `src/main.jsx`, `src/ui.jsx`, `src/forms.jsx`, `src/icons.js` (rewritten and extended). New: `src/listing.jsx` (detail, share, report), `src/offers.jsx` (offers page, notifications), `src/lib.js` (helpers, price guide), `src/features.css`. `src/style.css` and `src/responsive.css` adjusted. |
| Tests | `test/market.test.js` (kept), `test/features.test.js` (new, 17 tests), `test/v12.test.js` (new, 14 tests), `test/flows.mjs` (browser flow, much extended) |
| Docs | `README.md` (features, `TRUST_PROXY`, maintenance), `docs/API-CONTRACT.md`, this file, `docs/screenshots/` |

---

## 6. Tests

`npm test` runs 34 tests against in-memory or temporary databases. They cover:
- **Offers:** permissions, partial fills and outbids; the full counter-offer flow, including re-counter races; acceptance quantity guards.
- **Listings and accounts:** edit rules and the term freeze; profile and password change, including session rotation and rate limits; reports, including rate limits, the move to the account at sign-in and keeping them after pruning.
- **Maintenance:** rolling sample deadlines; guest pruning and sliding sessions; no id reuse.
- **Migrations:** from both the original schema and the intermediate schema.
- **Request handling and server:** CSRF guard; 404 and malformed-body handling; security headers and error pages on the real `server.js`.

`npm run build` then `node test/flows.mjs` drives two Chrome sessions, at phone and desktop sizes, through these steps:
1. Search, save, publish (with the sign-in detour) and inline validation.
2. Offer and acceptance, with contacts shared.
3. Deep links, Share → Copy link, and a malformed hash.
4. Editing within the locked fields, and a refused edit.
5. A readable danger button.
6. A re-counter while the accept dialog is open, which must not be accepted silently.
7. Accepting a counter at the price shown, with contacts shared.
8. Focus after a notification is chosen.
9. Reporting a listing.

The backend agent also checked that the tests have teeth: it removed 10 key guards one at a time, and each removal made at least one test fail.

---

## 7. Final verification (run by the orchestrator on the final code)

| Gate | Result |
|---|---|
| `npm test` | **34/34 pass**, exit 0 (run twice: once before my last frontend change, once after) |
| `npm run build` | exit 0 |
| `node test/flows.mjs` | **pass twice in a row**, exit 0, all 11 checkpoints |
| Production server on a copy of the real `data/farmlink.sqlite` | migrated (`AUTOINCREMENT` users, 21 listings kept, `integrity_check: ok`); `/api/market` 200; no page errors at 390 and 1366 px |

I checked real exit codes, never the exit code of a `| tail` pipe. The real `data/farmlink.sqlite` was never modified; every check used a copy or a throwaway database.

---

## 8. Known limits and suggested next steps

- **Screen-reader check:** toast announcements are built to the recommended pattern but have not been tested with NVDA or TalkBack.
- **Guest rows from crawlers:** they still exist for up to 7 days. Creating the guest row only on first write would remove them entirely but needs an API change.
- **Reports:** they are stored but nothing acts on them yet. A moderation view or auto-hide after N reports is the natural next step before launch.
- **Rate limits:** the limit is per IP only. There is no per-phone login limit, and no limit on creating listings or offers.
- **Date input:** it follows the browser's locale, so headless Chrome shows US format.
- **Pre-launch work** (unchanged from the README): phone verification, account recovery, payments/escrow and freight are out of scope for this pilot.
- **Housekeeping:** the folder is not its own git repository; it sits inside a git repository rooted at the home folder. `FarmLink-source.zip` and `preview/` are pre-change artefacts and are out of date.

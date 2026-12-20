# FarmLink API contract (v1.1)

All endpoints live under `/api`. Every POST takes a JSON body and, unless noted,
returns the full market payload (same shape as `GET /api/market`). Errors return
`{error: string}` with a 4xx status, as before. The existing endpoints keep
their current behaviour.

## Market payload additions

```
{
  me:       {id, name, phone, seen},            // unchanged
  listings: [ { ...existing columns,
                pending: number,                 // NEW: count of Pending offers on this listing (visible to everyone)
                updated: number|null } ],        // NEW: ms timestamp of last owner edit, null if never edited
  offers:   [ { ...existing columns,
                counter: number|null } ],        // NEW: counter price (₦/kg) proposed by the listing owner
  saved:    [listingId],                         // unchanged
  reported: [listingId],                         // NEW: listings the current user has reported
  demo:     boolean                              // unchanged
}
```

## New and extended endpoints

### `POST /api/listings/:id` — edit own listing
Body: `{crop, title, qty, price, state, town, method, deadline, notes}`, validated
exactly like creating a listing. `kind` cannot change. Only the owner may edit
(403), and only while the listing is open (409). Sets `updated`. Any Pending
offer whose `qty` exceeds the new `qty` becomes `Outbid`.

### `POST /api/decision/:id` — extended with counter-offers
Existing: sender `Withdrawn`; owner `Accepted` / `Declined`.

New:
- Owner: `{status:'Countered', price}` on a Pending offer. `price` is a whole
  number 1–10,000,000 and must differ from the offer price. Sets `counter=price`
  and `updated`; status stays `Pending`. The owner may counter again.
- Sender: `{status:'Accepted'}` on a Pending offer **with a counter** accepts the
  counter: the offer's `price` becomes `counter`, status `Accepted`, and the
  same quantity deduction / Filled / Outbid logic runs as for owner acceptance.
- While a counter is outstanding the owner can no longer `Accepted` the original
  (409 "Waiting for a reply to your counter-offer."); they can still decline or
  counter again.
- Acceptance (either path) fails with 409 if the offer quantity exceeds the
  listing's remaining quantity.

### `POST /api/account/profile`
Body `{name}` (2–60 chars). Registered users only (401). Updates the display name.

### `POST /api/account/password`
Body `{current, password}`. Registered users only (401). `current` must match
(401 "Your current password is incorrect."). `password` 8–128 chars. Re-hashes
with a fresh salt, deletes every other session for the user and issues a new
session cookie. Counts toward the login rate limit.

### `POST /api/report/:id`
Body `{reason, details?}`; `reason` ∈ `spam | misleading | duplicate | other`,
`details` ≤ 500 chars. Any user, including guests. Cannot report your own
listing (400). One report per user per listing (a repeat is a no-op). Stored in a
`reports` table. The listing id appears in `reported`.

## Behaviour changes (no shape change)
- Sample (demo) listings roll forward: on start-up and periodically, expired
  open demo listings get a fresh deadline so the sample market never empties.
- Guest accounts with no activity and expired sessions are pruned periodically.

## v1.2 amendments (after backend review)

- **Counter acceptance must name the price.** The sender's accept body is
  `{status:'Accepted', price}` and `price` must equal the offer's current
  `counter`; otherwise 409 "The counter-offer has changed. Check the new price."
  This stops a re-counter from binding the sender to a price they never saw.
- **Deal terms are frozen once someone relies on them.** While a listing has any
  Pending or Accepted offer, an edit may change only `qty`, `price`, `deadline`,
  `notes` and `title`. Changing `crop`, `method`, `town` or `state` returns 409
  "Offers already depend on these details. Close this listing and post a new one."
- **`pending` counts only real offers on open listings.** Practice offers from
  guests and offers on expired listings are not counted.
- **Guests are short-lived.** Guest sessions last 7 days and slide forward on use;
  inactive guests are pruned. Reports are kept for moderation even after their
  guest is pruned. (Moving guest reports to the account at sign-in was dropped in
  v1.3; bookmarks still move.)
  Pruned user ids are never reused.

## v1.3 (18 December 2026): trust, moderation, limits, larger sample market

### Crops
`shared.js` now lists 18 crops (9 added: beans, groundnut, sorghum, millet,
soybeans, ginger, okra, sweetpotato, pineapple). `cropArt(crop)` gives the image path.

### Market payload additions
```
listings: [ { ...,
    since:   number|null,   // ms timestamp the OWNER's row was created (users.created); null on old rows
    deals:   number,        // owner's count of Accepted offers on non-sample listings, as owner or sender
    rating:  number|null,   // owner's average stars received, 1 decimal; null when no reviews
    ratings: number,        // how many reviews that average is from
    hidden:  0|1 } ],       // 1 = under review after reports (only ever visible to people who can still see it, see below)
offers:   [ { ...,
    deals, rating, ratings, // same three stats, for the offer's SENDER (the `name` on the offer)
    rated:    number|null,  // stars the current user gave for this deal
    received: number|null   // stars the other party gave the current user for this deal
  } ]
```

### `POST /api/review/:offerId` — rate the other party after a deal
Body `{stars, comment?}`; `stars` whole number 1–5, `comment` ≤ 300 chars.
Only the listing owner or the sender of an **Accepted** offer on a non-sample
listing (403 otherwise; 409 "You can rate a deal once the offer is accepted."
when not Accepted). One review per user per offer; posting again replaces it.
The subject is the other party. Stored in `reviews(id, offer, author, subject,
stars, comment, created, UNIQUE(offer, author))`. Returns the market payload.

### Reports hide a listing
When a non-sample listing has reports from `REPORT_HIDE_AFTER` (default 3; `0`
disables) distinct **registered** users, it is *under review*: it leaves the
public market (visible only to its owner and to people who saved it or have an
offer on it, with `hidden:1`), and new offers and saves are refused with 409
"This listing is under review." Existing offers can still be withdrawn/declined.

### Moderation (operator only)
Enabled only when the `ADMIN_TOKEN` environment variable is set (≥ 16 chars);
otherwise these routes are 404. Auth: `Authorization: Bearer <ADMIN_TOKEN>`
(constant-time compare; 401 on mismatch). They do not create guest sessions and
are exempt from the JSON/CSRF guard only as far as needed for GET.
- `GET /api/admin/reports` → `{listings:[{id,title,kind,crop,town,state,owner,ownerName,closed,hidden,reports:[{reason,details,created,registered}]}]}`, most-reported first.
- `POST /api/admin/reports/:listingId` body `{action}`: `dismiss` deletes the
  listing's reports (it becomes visible again); `remove` closes the listing
  (pending offers → `Closed`) and keeps the reports.

### Write limits
Per registered user, in memory: 10 new listings / hour, 30 offers / hour,
30 reviews / hour → 429 with a clear message. Logins: besides the per-IP limit,
10 failed attempts per phone number per 15 minutes → 429 (a correct password
during the lock is still refused; the counter clears on success).
`createApi(path, demo, options)` may take overrides for tests.

### Accounts
`users.created` (ms) is set for every new row (guests too; registering keeps
the guest's value **reset to the registration time**). Old rows keep NULL.

### Sample market
About 48 sample listings covering all 18 crops and at least 20 states. An
existing database that was seeded with the original 21 is topped up at start-up
(samples are matched on kind + title + town, never duplicated, never re-added
after `DEMO=0`). Rolling deadlines keep working for all of them.

### v1.3 notes from backend (what the implementation does where the text above is silent or differs; current as of round 3)

**Round 4 changes (final):**
- **Caps.** New listings, edits, offers and counter prices refuse a price above ₦100,000 per kg
  and a quantity above 1,000,000 kg, with 400 and exactly these messages:
  "Enter a price up to ₦100,000 per kg." and "Enter a quantity up to 1,000,000 kg."
  A price or quantity that is not a whole number of at least 1 (0, negative, decimal, text,
  missing) gets 400 "Enter a whole number of at least 1." An offer quantity above the listing's
  open quantity still gets the old message ("Enter a whole number between 1 and <qty>.").
  Rows stored before the caps are left alone: they can still be accepted (including a counter
  above the cap), declined, withdrawn and closed; an edit must bring them under the caps.
- **Averages wait for both sides.** A review counts in `rating`/`ratings` only once the other
  party of that deal has also rated it, or 14 days after it was written (a re-rating restarts
  that clock). Per pair of people, the latest *counted* review is used, so a newer one-sided
  rating does not replace an older counted one until it counts itself. `rated` (your own stars)
  shows immediately; `received` stays blind as in round 3. Option: `revealAfter` (ms).

**Round 3 payload changes (frontend, please check these first):**
- `offers[]` gain `ratedComment` (your own comment on that deal, `''` if you left none, `null`
  if you have not rated it; use it to prefill the edit form) and `receivedComment`.
- **Ratings are blind:** `received` and `receivedComment` are `null` until *you* have rated that
  deal. After you rate, the other side's stars and comment (if they rated) appear. Copy idea:
  "Rate this deal to see how they rated you." Comments appear nowhere else (not on listings,
  not to operators, not to anyone else).
- `since` (on listings and offers) is now **the first day of the member's join month, UTC**
  (ms). Show it as a month, e.g. "Member since Mar 2026". `null` for old real accounts.
- New top-level `more: boolean`. The public part of `listings` is capped at the newest 500 open
  listings that are not under review; your own, saved and offered-on listings are always
  included on top. `more` is `true` when the cap left listings out (filters run client-side, so
  a hint such as "Showing the newest 500 listings" is enough).
- **Guest reports no longer move to the account at sign-in** (bookmarks still do). After
  signing in, `reported` lists only the account's own reports.
- New error: 429 "Too many new visits. Try again in a minute." on the first `GET /api/market`
  without a session when one address opens more than 60 new guest sessions a minute.
- A stranger acting on a listing under review (offer, save) now gets the same 409 "This listing
  is no longer open." as for a closed one; only its owner, savers and offer senders get "This
  listing is under review."

**Rules in force:**
- **Trust stats.** Listings carry `since, deals, rating, ratings, hidden`; offers carry the same
  stats for the sender (`since, deals, rating, ratings`) plus `rated, ratedComment, received,
  receivedComment`. `deals` is the number of *different people* the user has completed an
  Accepted deal with on real listings (two deals with the same person = 1). `rating`/`ratings`
  use only each author's latest *counted* review of that user (ties: the later row; see round 4
  for when a review counts), so `ratings` is the number of different people who rated them. `rating` has at most one decimal (`4`, `4.3`);
  `ratings` is 0 when `rating` is null. UI copy: "Traded with 3 people" rather than "3 deals".
- **Hiding is off unless `ADMIN_TOKEN` is configured** (≥ 16 chars), whatever `REPORT_HIDE_AFTER`
  says, because only an operator can undo it; `server.js` logs one line at start-up saying
  which. When on, a real listing is hidden once `REPORT_HIDE_AFTER` (default 3) reports count.
  A report counts only if its author is registered **and** the account is at least 24 hours old
  (accounts from before v1.3, with no date, count as old). There is no "completed a deal"
  exemption (self-dealing is cheap). A newer account's report is stored and shown to operators,
  and starts counting once the account is old enough (checked on every request).
- **Under review means frozen, not just hidden.** On a hidden listing these return 409: new
  offer, save (unsave still works), owner accept, sender accepting a counter, owner counter, and
  **edit** (so the listing keeps what the reporters saw until an operator decides). The message
  is "This listing is under review." for its owner, savers and offer senders, and "This listing
  is no longer open." for anyone else. Still allowed: withdraw, decline, close by the owner,
  reporting (by people who can still see it), and rating a deal accepted before it was hidden.
  `pending` keeps counting on a hidden listing. A deep link to a hidden listing behaves like any
  listing the viewer cannot see: it is simply not in `listings`.
- **Who can report.** `POST /api/report/:id` only accepts a listing that is in the reporter's
  own `listings` (open and not under review, or their own, saved, or one they have an offer on);
  otherwise 404 "This listing is no longer available." (your own listing is still 400). Each user
  may file 10 new reports an hour (429 "You can send up to 10 reports an hour. Try again later.");
  repeating a report is a no-op and does not count. The per-IP limit (20/min) applies first.
- **`dismiss` marks the reports as dismissed instead of deleting them.** They stop counting and
  leave the queue, but the same people cannot report the listing again (their repeat is the usual
  no-op and the id stays in their `reported`), so they cannot re-hide a listing an operator has
  cleared. New reporters can still report it.
- **Admin responses.** Both admin routes return the queue `{listings:[...]}`. By default it lists
  only listings that are still open (not closed, not expired) and have undismissed reports, with
  only those reports. `?all=1` (on GET, and on POST to get the full queue back) lists every
  reported listing with all its reports. Order: open listings first, then most reports, then most
  recent report. Each report is `{reason, details, created, dismissed, registered}` (`dismissed`
  is a timestamp or null; `registered` a boolean). Wrong or missing token: 401
  `{error:"Invalid operator token."}` with `WWW-Authenticate: Bearer`; failed attempts count
  toward the per-IP sign-in limit (15/min, then 429 "Too many attempts. Try again in a minute.").
  Admin POSTs need `Content-Type: application/json`. Unknown `/api/admin/*` paths return 404
  without creating a guest. Admin `remove` also works on sample listings (a removed sample is not
  re-added by the top-up).
- **Ratings.** A non-existent offer, a stranger, a guest, or an offer on a sample listing all get
  403 "You cannot rate this deal." Invalid `stars` or a comment over 300 chars: 400.
- **Limits.** Only requests that pass validation count (a rejected form does not use up the
  allowance). Messages: "You can post up to 10 listings an hour. Try again later.", "You can send
  up to 30 offers an hour. Try again later.", "You can leave up to 30 ratings an hour. Try again
  later.", "Too many failed sign-ins for this number. Try again in 15 minutes." The offer limit
  applies to every user id, including guests' practice offers. **The sign-in lock is per phone
  number and client address**: 10 attempts for a number from one address lock that number on that
  address only. Each attempt takes its slot *before* the password is checked (so a parallel burst
  cannot get past) and a successful sign-in frees the slots. A wrong *current* password on
  `POST /api/account/password` counts toward the same number + address lock.
- **Top-up** runs on every start with demo on: any sample whose kind + title + town is not stored
  as a sample listing (open, closed or filled) is added. Started with `DEMO=0`, nothing is added.
  Every sample owner gets a `created` 6 weeks to 17 months in the past; sample owners from an
  older database that have none are backfilled, so upgraded and fresh databases look the same.
- **Unknown GET paths.** A GET to an unknown `/api/*` path without a session returns 404
  `{error:"Not found."}` and creates no guest; only `GET /api/market` starts a guest session.
- **Proxy warning.** If a request arrives with `X-Forwarded-For` while `TRUST_PROXY` is unset, the
  server logs one warning (rate limits and locks would otherwise all key on the proxy address).
- **`createApi(path, demo, options)`**: `adminToken`, `hideAfter` (whole number, default 3, `0` =
  off; ignored without a valid `adminToken`), `reporterAge` (ms, default 24 h), `revealAfter`
  (ms, default 14 days), `marketCap`
  (default 500) and `limits` (`listings`, `offers`, `reviews`, `reports`, `lockout`,
  `lockoutWindow` in ms). The returned router exposes `hideAfter` (the effective value).
  `server.js` fills the first two from `ADMIN_TOKEN` and `REPORT_HIDE_AFTER`.

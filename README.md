# FarmLink

A Nigerian crop marketplace where producers can check demand, agree on transport and secure an offer before dispatch. The app uses React, Vite, Express and Node’s built-in SQLite driver.

## Local setup

Use Node.js 22.16 or later. From this directory run `npm install` and `npm run dev`, then open the address printed in the terminal, normally http://localhost:5182. For a production build run `npm run build` followed by `npm start`. Both modes include the API. Vite preview alone does not serve the API.

The app stores data in `data/farmlink.sqlite`. For a separate database set `DB_PATH` to a file in an existing directory. Set `PORT` to change the port and `HOST` to change the bind address. The default bind address is 127.0.0.1.

## Trying the marketplace

- The first run adds 26 sample buyer requests and 22 sample harvests covering all 18 crops in 35 states. A database seeded by an earlier release gets the missing samples at start-up; nothing is duplicated, and a sample you closed stays closed. Prices, identities and quantities are fictional. Crop images illustrate the crop type. The [artwork notes](ASSETS.md) include file paths and generation prompts.
- Guests can filter, bookmark listings, estimate their proceeds and send practice offers to sample listings. No real buyer receives a practice offer.
- For a full exchange, use two separate browser profiles. In one, post a buyer request and create an account when prompted. Submit the restored draft. In the other, offer to supply part of the request. Open Offers → Received in the first profile to accept. Open tabs refresh within 30 seconds or when refocused.
- Listings and offers use whole kilograms and naira, up to ₦100,000 per kg and 1,000,000 kg. Dates follow Nigerian time. Seller delivery estimates are private to the farmer sending the offer. Proceeds exclude costs other than the seller’s transport estimate.
- Listing owners can answer an offer with a counter price. The other party accepts the counter at the price they were shown; if it changes in the meantime they are asked to check the new price.
- Owners can edit an open listing. Once an offer depends on it, the crop, place and transport are locked; close the listing and post a new one to change them. Closed or expired listings can be posted again from a prefilled form.
- Every listing has a link (`#listing/<id>`) that can be shared on WhatsApp or copied. Listing, offer and counter forms show a price guide built from open listings of the same crop.
- Signed-in users can change their display name and password from the account menu. Anyone can report a listing they can see; reports are stored for moderation in the `reports` table. When `ADMIN_TOKEN` is set (see below), a listing reported by 3 different registered users whose accounts are at least a day old (set `REPORT_HIDE_AFTER`, `0` turns this off) leaves the public market until an operator dismisses the reports; its owner can still see and close it. Without `ADMIN_TOKEN` nothing is hidden automatically, since no one could undo it.
- After an accepted deal on a real listing, each side can rate the other from 1 to 5 stars with an optional comment. Each side sees the other's rating of that deal only after leaving their own, and a rating counts in the average once both sides have rated or after 14 days. Listings and offers show the month the person joined, how many different people they have completed deals with, and their average rating (each person's latest rating counts once).
- Each account may post 10 listings, send 30 offers, leave 30 ratings and file 10 reports per hour. After 10 failed sign-ins for a phone number from one address, that number is locked on that address for 15 minutes. One address can open at most 60 new guest sessions a minute. The market shows the newest 500 open listings plus your own, saved and offered-on ones.
- Acceptance shares both numbers and reduces the open quantity. The parties arrange payment, quality checks and transport themselves. An accepted offer does not guarantee payment or collection.

## Verification

`npm test` runs 77 tests against in-memory or temporary databases: marketplace and offer rules, counter-offers, accounts and sessions, ratings and trust stats, reports, hiding and operator moderation, rate limits and sign-in locks, migrations from every earlier database version, sample seeding and top-up, maintenance, security headers, and the crop guides, measures and artwork. With Chrome installed, run `npm run build` and `node test/flows.mjs` to exercise registration, posting and acceptance across two browser sessions. The browser test also uses an isolated in-memory database.

## Before inviting real users

Set `DEMO=0` to hide the sample market and prevent seeding. Example PowerShell launch after building:

```powershell
$env:DEMO = '0'
$env:DB_PATH = 'data/pilot.sqlite'
npm start
```

Set `ADMIN_TOKEN` (16 or more random characters) to enable automatic hiding of reported listings and the operator moderation routes: `GET /api/admin/reports` and `POST /api/admin/reports/<listing id>` with `{"action":"dismiss"}` or `{"action":"remove"}`, both with the header `Authorization: Bearer <ADMIN_TOKEN>`. Without it those routes return 404. Use HTTPS and set `COOKIE_SECURE=1` behind a TLS proxy. Set `TRUST_PROXY` (for example `1`) so rate limits see real client addresses behind that proxy. The production server sends a strict Content-Security-Policy and other security headers. Keep the SQLite files on persistent storage outside the web root and back them up. Use the production server for public traffic. This is a pilot implementation. Account numbers are self-reported. Add phone verification and account recovery, a moderation screen for the operator routes, and ongoing privacy controls before a public launch. No SMS, payment or freight service is connected.

## Maintenance

On start-up and every hour the server rolls expired sample listings forward so the demo market never empties, removes expired sessions, and prunes inactive guest accounts. Guest sessions last 7 days and registered sessions 30 days, both renewed with use. Existing databases are migrated automatically on start-up. See [docs/CHANGES.md](docs/CHANGES.md) for the full list of changes in this release and [docs/API-CONTRACT.md](docs/API-CONTRACT.md) for the API.

## Deploying on Vercel

`vercel.json` builds the front end with Vite and routes `/api/*` to `api/index.js`, which runs the same Express API as a serverless function. The database then lives in `/tmp`, which Vercel wipes whenever the function instance is recycled, and separate instances do not share it. Accounts, listings and offers created on a Vercel deployment are therefore temporary; the sample listings are re-seeded each time. Treat a Vercel deployment as a demo. For data that must last, run `npm start` on a host with a persistent disk and point `DB_PATH` at it.

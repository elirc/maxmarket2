import express from 'express'
import { DatabaseSync } from 'node:sqlite'
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { crops, day, states, transport } from './shared.js'
import { seed } from './seed.js'
import { maintain } from './maintenance.js'

export { maintain, pruneGuests, rollDemo } from './maintenance.js'

const hash = promisify(scrypt)
const token = () => randomBytes(32).toString('hex')
const requireValue = (ok, message, status=400) => {
  if (!ok) throw Object.assign(new Error(message), {status})
}
function field(val, max, min=1) {
  requireValue(typeof val === 'string' && val.trim().length >= min && val.trim().length <= max, 'Check the length of your entries.')
  return val.trim()
}
function number(val, max=10000000, min=1) {
  const n = Number(val)
  requireValue(Number.isSafeInteger(n) && n >= min && n <= max, 'Enter a whole number between '+min+' and '+max+'.')
  return n
}
function newPassword(val) {
  requireValue(typeof val==='string' && val.length>=8 && val.length<=128,'Use 8 to 128 characters for your password.')
  return val
}
// Sanity caps on what a person can type; rows stored before the caps are left alone.
function capped(val, max, message) {
  const n = Number(val)
  requireValue(Number.isSafeInteger(n) && n>=1,'Enter a whole number of at least 1.')
  requireValue(n<=max, message)
  return n
}
const price = val => capped(val, 100000, 'Enter a price up to ₦100,000 per kg.')
const quantity = val => capped(val, 1000000, 'Enter a quantity up to 1,000,000 kg.')
function listingFields(b) {
  requireValue(Object.hasOwn(crops,b.crop) && states.includes(b.state) && Object.hasOwn(transport,b.method),'Choose a crop, state and transport option.')
  requireValue(typeof b.deadline==='string' && /^\d{4}-\d{2}-\d{2}$/.test(b.deadline) && b.deadline>=day() && b.deadline<=day(365) && Number.isFinite(Date.parse(b.deadline)) && new Date(b.deadline).toISOString().startsWith(b.deadline),'Choose a valid deadline within the next year.')
  return [b.crop,field(b.title,48,2),quantity(b.qty),price(b.price),field(b.town,48,2),b.state,b.method,b.deadline,field(b.notes,500,0)]
}
const reasons = ['spam','misleading','duplicate','other']
const hour = 3600000, days = 86400000
// Guests are cheap to create (every cookieless visit makes one), so they expire quickly.
const lifetime = me => me.phone ? 30*days : 7*days
// A stored password blob of the wrong size (corrupt or legacy row) is a mismatch, not a crash.
const matches = (stored,digest) => ArrayBuffer.isView(stored) && stored.byteLength===digest.byteLength && timingSafeEqual(stored,digest)

// AUTOINCREMENT so a pruned guest's id is never handed to someone else.
const usersColumns = 'id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, phone TEXT UNIQUE, salt TEXT, password BLOB, seen INTEGER DEFAULT 0, created INTEGER'
// Reports outlive pruned guests: their reporter is set to NULL, which UNIQUE allows.
// A dismissed report is kept (not deleted) so the same person cannot simply report again.
const reportsColumns = 'id INTEGER PRIMARY KEY, user INTEGER, listing INTEGER NOT NULL, reason TEXT, details TEXT, created INTEGER, dismissed INTEGER, UNIQUE(user, listing)'

// Rebuild tables created by older versions (baseline or v1.1). SQLite cannot add
// AUTOINCREMENT or change a primary key in place, so copy into a new table.
function migrate(db, transaction) {
  const schema = name => db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name=?").get(name)?.sql || ''
  const usersOld = () => !/\bAUTOINCREMENT\b/i.test(schema('users'))
  const reportsOld = () => !db.prepare('PRAGMA table_info(reports)').all().some(c=>c.name==='id')
  if (!usersOld() && !reportsOld()) return
  transaction(()=>{
    // Checked again inside the write lock in case another process migrated first.
    if (usersOld()) {
      db.exec(`
        DROP TABLE IF EXISTS users_new;
        CREATE TABLE users_new(${usersColumns});
        INSERT INTO users_new(id,name,phone,salt,password,seen,created) SELECT id,name,phone,salt,password,seen,created FROM users;
        DROP TABLE users;
        ALTER TABLE users_new RENAME TO users;
      `)
      // Ids may already be referenced by rows whose user was deleted: never reissue those either.
      const top = db.prepare(`SELECT max(coalesce((SELECT max(id) FROM users),0), coalesce((SELECT max(user) FROM sessions),0),
        coalesce((SELECT max(owner) FROM listings),0), coalesce((SELECT max(sender) FROM offers),0),
        coalesce((SELECT max(user) FROM saved),0), coalesce((SELECT max(user) FROM reports),0)) AS n`).get().n
      db.prepare("DELETE FROM sqlite_sequence WHERE name='users'").run()
      db.prepare("INSERT INTO sqlite_sequence(name,seq) VALUES ('users',?)").run(top)
    }
    if (reportsOld()) {
      db.exec(`
        DROP TABLE IF EXISTS reports_new;
        CREATE TABLE reports_new(${reportsColumns});
        INSERT OR IGNORE INTO reports_new(user,listing,reason,details,created,dismissed) SELECT user,listing,reason,details,created,dismissed FROM reports ORDER BY created;
        DROP TABLE reports;
        ALTER TABLE reports_new RENAME TO reports;
      `)
    }
  })
}

// At most `max` hits per key (an address, user id or phone number) in a sliding window.
function limiter(max, message, window=60000) {
  const hits = new Map()
  const recent = (key,now) => (hits.get(key)||[]).filter(t=>now-t<window)
  function sweep(now=Date.now()) {
    for (const [key,times] of hits) if (now-times.at(-1)>=window) hits.delete(key)
  }
  const check = key => requireValue(recent(key,Date.now()).length<max, message, 429)
  function hit(key) {
    const now = Date.now()
    const times = recent(key,now)
    requireValue(times.length<max, message, 429)
    // Capped in size so a flood of addresses cannot grow it without bound.
    if (hits.size>=10000 && !hits.has(key)) {
      sweep(now)
      if (hits.size>=10000) hits.delete(hits.keys().next().value)
    }
    hits.delete(key)
    hits.set(key, [...times,now])
  }
  return {hit, check, clear:key=>hits.delete(key), sweep}
}

const sha = text => createHash('sha256').update(text).digest()
const underReview = 'This listing is under review.'
// A review counts toward averages once both sides of that deal have rated, or once it
// is older than `cutoff` (so a late rater cannot read the score before rating back).
const revealed = (r,cutoff) => `(${r}.created<=${cutoff} OR EXISTS (SELECT 1 FROM reviews z WHERE z.offer=${r}.offer AND z.author=${r}.subject))`
// Of those, only each author's latest rating of a subject counts (ties: the later row), so
// repeat deals between the same two people cannot pile up stars.
// (v is always counted itself: it has to be the latest counted review of its pair.)
const latest = cutoff => `FROM reviews v WHERE v.subject=people.id
  AND v.id=(SELECT w.id FROM reviews w WHERE w.subject=v.subject AND w.author=v.author AND ${revealed('w',cutoff)} ORDER BY w.created DESC, w.id DESC LIMIT 1)`
// Trust stats once per person listed in a `people(id)` CTE, not once per row. Deals
// count distinct counterparties on real listings; each branch is one indexed equality.
const stats = cutoff => `stats AS (SELECT id,
  (SELECT COUNT(*) FROM (
    SELECT y.sender FROM listings x JOIN offers y ON y.listing=x.id WHERE x.owner=people.id AND x.demo=0 AND y.status='Accepted'
    UNION SELECT x.owner FROM offers y JOIN listings x ON x.id=y.listing WHERE y.sender=people.id AND y.status='Accepted' AND x.demo=0)) AS deals,
  (SELECT round(avg(v.stars),1) ${latest(cutoff)}) AS rating,
  (SELECT COUNT(*) ${latest(cutoff)}) AS ratings
  FROM people)`
// Member since: the month only, so join times cannot be matched to activity.
const month = t => { if (t==null) return null; const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) }

// options (all optional): adminToken, hideAfter, reporterAge (ms), revealAfter (ms), marketCap,
// limits {listings, offers, reviews, reports, lockout, lockoutWindow}
export function createApi(path, demo, options={}) {
  const api = express.Router()
  const db = new DatabaseSync(path)
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS users(${usersColumns});
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user INTEGER, expires INTEGER);
    CREATE TABLE IF NOT EXISTS listings(id INTEGER PRIMARY KEY, owner INTEGER, kind TEXT, crop TEXT, title TEXT, qty INTEGER, price INTEGER, town TEXT, state TEXT, method TEXT, deadline TEXT, notes TEXT, created INTEGER, demo INTEGER DEFAULT 0, closed INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS saved(user INTEGER, listing INTEGER, PRIMARY KEY(user, listing));
    CREATE TABLE IF NOT EXISTS offers(id INTEGER PRIMARY KEY, listing INTEGER, sender INTEGER, qty INTEGER, price INTEGER, cost INTEGER, note TEXT, status TEXT DEFAULT 'Pending', updated INTEGER);
    CREATE TABLE IF NOT EXISTS reports(${reportsColumns});
    CREATE TABLE IF NOT EXISTS reviews(id INTEGER PRIMARY KEY, offer INTEGER NOT NULL, author INTEGER, subject INTEGER, stars INTEGER, comment TEXT, created INTEGER, UNIQUE(offer, author));
  `)
  const get = (sql,...values) => db.prepare(sql).get(...values)
  const run = (sql,...values) => db.prepare(sql).run(...values)
  const all = (sql,...values) => db.prepare(sql).all(...values)
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE')
    try { const result = fn(); db.exec('COMMIT'); return result }
    catch(e) { db.exec('ROLLBACK'); throw e }
  }
  // Databases from earlier releases lack these columns. They are added before
  // migrate() so its table rebuilds can copy them.
  const addColumn = (table,column,type) => all(`PRAGMA table_info(${table})`).some(c=>c.name===column) || db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`)
  addColumn('listings','updated','INTEGER')
  addColumn('offers','counter','INTEGER')
  addColumn('users','created','INTEGER')
  addColumn('reports','dismissed','INTEGER')
  migrate(db, transaction)
  db.exec(`
    CREATE INDEX IF NOT EXISTS offers_listing ON offers(listing, status);
    CREATE INDEX IF NOT EXISTS offers_sender ON offers(sender);
    CREATE INDEX IF NOT EXISTS listings_owner ON listings(owner);
    CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user);
    CREATE INDEX IF NOT EXISTS sessions_expires ON sessions(expires);
    CREATE INDEX IF NOT EXISTS reports_listing ON reports(listing);
    CREATE INDEX IF NOT EXISTS reviews_pair ON reviews(subject, author, created);
  `)
  // Adds missing samples only, so databases seeded by older releases are topped up.
  if (demo) transaction(()=>seed(db))

  const adminKey = typeof options.adminToken==='string' && options.adminToken.length>=16 ? sha(options.adminToken) : null
  // Reports from this many registered people hide a real listing until an operator looks.
  // Off (0) unless an operator can undo it, i.e. ADMIN_TOKEN is configured.
  const hideAfter = !adminKey ? 0 : /^\d+$/.test(String(options.hideAfter ?? '').trim()) ? Number(options.hideAfter) : 3
  // Only accounts at least this old count, so a burst of fresh sign-ups cannot take a
  // listing down. Pre-v1.3 accounts (no date) count as old.
  const reporterAge = Number.isFinite(options.reporterAge) ? options.reporterAge : days
  const revealAfter = Number.isFinite(options.revealAfter) ? options.revealAfter : 14*days
  // Listings under review, computed once per query (the age cut-off moves with the clock).
  const flagged = () => `flagged(listing) AS (${hideAfter ? `SELECT r.listing FROM reports r JOIN users p ON p.id=r.user JOIN listings f ON f.id=r.listing
    WHERE f.demo=0 AND r.dismissed IS NULL AND p.phone IS NOT NULL AND (p.created IS NULL OR p.created<=${Date.now()-reporterAge})
    GROUP BY r.listing HAVING COUNT(*)>=${hideAfter}` : 'SELECT NULL WHERE 0'})`
  const cap = Number.isSafeInteger(options.marketCap) && options.marketCap>0 ? options.marketCap : 500
  const limits = {listings:10, offers:30, reviews:30, reports:10, lockout:10, lockoutWindow:15*60000, ...options.limits}

  // Per-IP limits over one minute. Many Nigerian mobile users share an address
  // (carrier NAT), so the report limit is generous.
  const logins = limiter(15, 'Too many attempts. Try again in a minute.')
  const reportLimit = limiter(20, 'Too many reports. Try again in a minute.')
  const visits = limiter(60, 'Too many new visits. Try again in a minute.')
  // Per-user write limits over an hour, and failed sign-ins per phone number.
  const postLimit = limiter(limits.listings, `You can post up to ${limits.listings} listings an hour. Try again later.`, hour)
  const offerLimit = limiter(limits.offers, `You can send up to ${limits.offers} offers an hour. Try again later.`, hour)
  const reviewLimit = limiter(limits.reviews, `You can leave up to ${limits.reviews} ratings an hour. Try again later.`, hour)
  const reportUserLimit = limiter(limits.reports, `You can send up to ${limits.reports} reports an hour. Try again later.`, hour)
  // Keyed on number + address, so a stranger elsewhere cannot lock a farmer out.
  const lockout = limiter(limits.lockout, `Too many failed sign-ins for this number. Try again in ${Math.max(1,Math.round(limits.lockoutWindow/60000))} minutes.`, limits.lockoutWindow)
  const limiters = [logins, reportLimit, visits, postLimit, offerLimit, reviewLimit, reportUserLimit, lockout]
  const lockKey = (phone,req) => phone+'|'+req.ip
  const housekeeping = () => {
    try { for (const l of limiters) l.sweep(); return maintain(db, demo) }
    catch(e) { console.error(e) }
  }
  housekeeping()
  setInterval(housekeeping, hour).unref()
  api.db = db
  api.maintain = housekeeping
  api.hideAfter = hideAfter

  const cookie = (res,key,life) => res.cookie('farmlink',key,{httpOnly:true, sameSite:'lax',maxAge:life,secure:process.env.COOKIE_SECURE === '1'})
  function session(req,res,id) {
    const key = token()
    const me = get('SELECT id,name,phone,seen FROM users WHERE id=?',id)
    const life = lifetime(me)
    run('DELETE FROM sessions WHERE token=?',req.key)
    run('INSERT INTO sessions VALUES (?,?,?)',key,id,Date.now()+life)
    cookie(res,key,life)
    req.key = key
    req.me = me
  }
  const live = req => get('SELECT user FROM sessions WHERE token=? AND expires>?',req.key,Date.now())?.user===req.me.id
  let proxyWarned = false
  api.use((req,res,next)=>{
    if (!proxyWarned && req.headers['x-forwarded-for'] && !req.app.get('trust proxy')) {
      proxyWarned = true
      console.warn('X-Forwarded-For is present but TRUST_PROXY is not set: rate limits and sign-in locks see the proxy address, not the visitor. Set TRUST_PROXY.')
    }
    next()
  })
  api.use(express.json({limit:'12kb'}))
  const guard = (req,res) => {
    res.set('Cache-Control','no-store')
    if (req.method !== 'GET') requireValue(req.is('application/json') && req.get('sec-fetch-site') !== 'cross-site','Invalid request.',403)
  }
  // Mounted before the session middleware so operator requests never mint a guest.
  api.use('/admin',(req,res,next)=>{
    requireValue(adminKey,'Not found.',404)
    guard(req,res)
    const given = req.get('authorization')?.match(/^Bearer +(.+)$/)?.[1]
    // Both sides hashed to 32 bytes: equal-length buffers, and the token length does not leak.
    if (!(given && timingSafeEqual(sha(given),adminKey))) {
      res.set('WWW-Authenticate','Bearer')
      logins.hit(req.ip)
      requireValue(false,'Invalid operator token.',401)
    }
    next()
  },admin())
  api.use((req,res,next)=>{
    guard(req,res)
    req.key = req.headers.cookie?.match(/(?:^|; *)farmlink=([a-f0-9]{64})/)?.[1] || ''
    const now = Date.now()
    const found = get('SELECT id,name,phone,seen,expires FROM users JOIN sessions ON users.id=sessions.user WHERE token=? AND expires>?',req.key,now)
    if (found) {
      const {expires,...me} = found
      req.me = me
      // Sessions slide forward on use, but are only rewritten once less than half
      // their life remains. Guest sessions left over from v1.1 (30 days) are cut
      // down to the guest lifetime here too.
      const life = lifetime(me)
      if (expires-now < life/2 || expires-now > life) {
        run('UPDATE sessions SET expires=? WHERE token=?',now+life,req.key)
        cookie(res,req.key,life)
      }
    }
    if(!req.me) {
      requireValue(req.method==='GET','Session expired. Refresh the page.',401)
      // Only the market page starts a guest; unknown paths (crawlers, probes) do not.
      requireValue(/^\/market\/?$/i.test(req.path),'Not found.',404)
      visits.hit(req.ip)
      session(req,res,newGuest())
    }
    next()
  })
  const newGuest = () => run('INSERT INTO users(created) VALUES (?)',Date.now()).lastInsertRowid
  const respond = (req,res) => {
    const id = req.me.id
    const p = {me:id, demo:Number(demo), today:day()}
    // The public market is the newest `cap` open listings that are not under review; the
    // user's own, saved and offered-on listings always come too. Visibility is decided
    // first, so the per-person stats only run for what is sent.
    // pending counts real offers (registered senders) on listings that are still open.
    const listings = all(`WITH ${flagged()},
        mine(id) AS (SELECT id FROM listings WHERE owner=:me UNION SELECT listing FROM offers WHERE sender=:me UNION SELECT listing FROM saved WHERE user=:me),
        pub(id) AS (SELECT id FROM listings WHERE demo<=:demo AND closed=0 AND deadline>=:today
          AND id NOT IN (SELECT listing FROM flagged) AND id NOT IN mine ORDER BY created DESC, id DESC LIMIT :more),
        picked(id,pub) AS (SELECT id,1 FROM pub UNION ALL SELECT id,0 FROM mine),
        people(id) AS (SELECT DISTINCT l.owner FROM picked JOIN listings l ON l.id=picked.id),
        ${stats(Date.now()-revealAfter)}
      SELECT l.*,u.name,u.created AS since,s.deals,s.rating,s.ratings,picked.pub,
        (l.id IN (SELECT listing FROM flagged)) AS hidden,
        CASE WHEN l.closed=0 AND l.deadline>=:today THEN
        (SELECT COUNT(*) FROM offers o JOIN users b ON b.id=o.sender WHERE o.listing=l.id AND o.status='Pending' AND b.phone IS NOT NULL)
        ELSE 0 END AS pending
      FROM picked JOIN listings l ON l.id=picked.id JOIN users u ON u.id=l.owner JOIN stats s ON s.id=l.owner
      WHERE l.demo<=:demo ORDER BY l.created DESC, l.id DESC`, {...p, more:cap+1})
    // One extra public row was fetched only to learn whether the cap cut something.
    const more = listings.filter(l=>l.pub).length>cap
    if (more) listings.splice(listings.findLastIndex(l=>l.pub),1)
    for (const l of listings) { delete l.pub; l.since = month(l.since) }
    // Ratings are blind: the other side's stars and comment show once you have rated that deal too.
    const offers = all(`WITH mine(id) AS (SELECT y.id FROM listings x JOIN offers y ON y.listing=x.id WHERE x.owner=:me AND x.demo<=:demo
          UNION SELECT y.id FROM offers y JOIN listings x ON x.id=y.listing WHERE y.sender=:me AND x.demo<=:demo),
        people(id) AS (SELECT DISTINCT o.sender FROM mine JOIN offers o ON o.id=mine.id),
        ${stats(Date.now()-revealAfter)}
      SELECT o.*, u.name, u.created AS since, s.deals, s.rating, s.ratings,
        CASE WHEN o.status='Accepted' THEN CASE WHEN o.sender=:me THEN p.phone ELSE u.phone END END AS contact,
        mr.stars AS rated, mr.comment AS ratedComment, tr.stars AS received, tr.comment AS receivedComment
      FROM mine JOIN offers o ON o.id=mine.id JOIN users u ON o.sender=u.id JOIN listings l ON l.id=o.listing JOIN users p ON l.owner=p.id
        JOIN stats s ON s.id=o.sender
        LEFT JOIN reviews mr ON mr.offer=o.id AND mr.author=:me
        LEFT JOIN reviews tr ON tr.offer=o.id AND tr.subject=:me AND mr.id IS NOT NULL
      ORDER BY o.updated DESC, o.id DESC`, {me:id, demo:p.demo})
    for(const offer of offers) {
      if(offer.sender!==id) delete offer.cost
      offer.since = month(offer.since)
    }
    res.json({me:req.me,listings,more,offers,
      saved:all('SELECT listing FROM saved WHERE user=?',id).map(x=>x.listing),
      reported:all('SELECT listing FROM reports WHERE user=?',id).map(x=>x.listing),demo})
  }
  api.get('/market',respond)

  api.post('/account/:action',async(req,res)=>{
    const action = req.params.action
    if(action==='logout') {
      session(req,res,newGuest())
      return respond(req,res)
    }
    if(action==='profile') {
      requireValue(req.me.phone,'Create an account first.',401)
      req.me.name = field(req.body.name,60,2)
      run('UPDATE users SET name=? WHERE id=?',req.me.name,req.me.id)
      return respond(req,res)
    }
    if(action==='password') {
      requireValue(req.me.phone,'Create an account first.',401)
      logins.hit(req.ip)
      const current = req.body.current
      const password = newPassword(req.body.password)
      // Guessing the current password here counts toward the same per-number lock as sign-in.
      // The attempt takes its slot before the slow hash, so a parallel burst cannot slip past.
      const key = lockKey(req.me.phone,req)
      lockout.hit(key)
      const account = get('SELECT salt,password FROM users WHERE id=?',req.me.id)
      const digest = await hash(typeof current==='string' ? current.slice(0,128) : '',account.salt,64)
      requireValue(typeof current==='string' && current.length<=128 && matches(account.password,digest),'Your current password is incorrect.',401)
      lockout.clear(key)
      const salt = token()
      const fresh = await hash(password,salt,64)
      // Both hashes awaited: make sure the session and the old password still stand.
      requireValue(live(req),'Session expired. Refresh the page.',401)
      transaction(()=>{
        requireValue(run('UPDATE users SET salt=?,password=? WHERE id=? AND salt=?',salt,fresh,req.me.id,account.salt).changes,'Your password was just changed. Sign in again.',409)
        run('DELETE FROM sessions WHERE user=? AND token<>?',req.me.id,req.key)
        session(req,res,req.me.id)
      })
      return respond(req,res)
    }
    requireValue(['login','register'].includes(action),'Not found.',404)
    requireValue(!req.me.phone, 'Sign out before switching accounts.')
    logins.hit(req.ip)
    const phone = field(req.body.phone,24).replace(/[ ()-]/g,'').replace(/^\+?234/,'0')
    requireValue(/^0[789][0-9]{9}$/.test(phone), 'Enter a Nigerian mobile number, e.g. 08012345678.')
    const password = newPassword(req.body.password)
    const name = action==='register' ? field(req.body.name,60,2) : ''
    // Each sign-in takes a slot before the slow hash (so a parallel burst cannot slip past)
    // and while a number is locked even the right password is refused. Success frees it.
    const key = lockKey(phone,req)
    if(action==='login') lockout.hit(key)
    const salt = get('SELECT salt FROM users WHERE phone=?',phone)?.salt || token()
    const digest = await hash(password,salt,64)
    if(action==='register') {
      requireValue(!get('SELECT id FROM users WHERE phone=?',phone),'That number already has an account. Sign in instead.')
      // The account's age starts at registration, not at the guest visit before it.
      const changed = run('UPDATE users SET name=?,phone=?,salt=?,password=?,created=? WHERE id=? AND phone IS NULL',name,phone,salt,digest,Date.now(),req.me.id)
      requireValue(changed.changes,'Please refresh and sign in.')
      session(req,res,req.me.id)
    } else {
      // Re-read after the await so a password changed meanwhile is not accepted.
      const account = get('SELECT * FROM users WHERE phone=?',phone)
      requireValue(account && account.salt===salt && matches(account.password,digest),'Incorrect phone number or password.',401)
      lockout.clear(key)
      // The guest's bookmarks move to the account; the guest is then prunable. Its reports
      // stay with the guest: moving them would let throwaway guests feed one account's allowance.
      const guest = req.me.id
      transaction(()=>{
        run('INSERT OR IGNORE INTO saved SELECT ?,listing FROM saved WHERE user=?',account.id,guest)
        session(req,res,account.id)
      })
    }
    respond(req,res)
  })
  api.post('/seen',(req,res)=>{
    req.me.seen = Date.now()
    run('UPDATE users SET seen=? WHERE id=?',req.me.seen,req.me.id)
    respond(req,res)
  })
  api.post('/listings',(req,res)=>{
    const b = req.body
    requireValue(req.me.phone,'Create an account to publish.',401)
    requireValue(['request','produce'].includes(b.kind),'Choose a crop, state and transport option.')
    const values = listingFields(b)
    postLimit.hit(req.me.id)
    run('INSERT INTO listings (owner,kind,crop,title,qty,price,town,state,method,deadline,notes,created) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', req.me.id,b.kind,...values,Date.now())
    respond(req,res)
  })
  const isOpen = l => l && !l.closed && l.deadline>=day()
  const find = id => get(`WITH ${flagged()} SELECT l.*,(l.id IN (SELECT listing FROM flagged)) AS hidden FROM listings l WHERE id=? AND demo<=?`,number(id),Number(demo))
  // People who still see a listing whatever its state: its owner, savers and offer senders.
  const participant = (l,me) => l.owner===me || get('SELECT 1 FROM saved WHERE listing=? AND user=?',l.id,me)
    || get('SELECT 1 FROM offers WHERE listing=? AND sender=?',l.id,me)
  // Strangers are not told a listing is under review: to them it is simply gone.
  const visible = (l,me) => requireValue(!l.hidden,participant(l,me) ? underReview : 'This listing is no longer open.',409)
  function active(id) {
    const l = find(id)
    requireValue(isOpen(l),'This listing is no longer open.',409)
    return l
  }
  api.post('/listings/:id',(req,res)=>{
    transaction(()=>{
      const l = find(req.params.id)
      requireValue(l,'This listing is no longer open.',409)
      requireValue(l.owner===req.me.id,'Only the listing owner can edit it.',403)
      requireValue(isOpen(l),'This listing is no longer open.',409)
      // Kept as reported until an operator has looked; the owner can still close it.
      visible(l,req.me.id)
      const values = listingFields(req.body)
      const [crop,,,,town,state,method] = values
      // Deal terms are frozen once a live or accepted offer relies on them.
      if (crop!==l.crop || town!==l.town || state!==l.state || method!==l.method)
        requireValue(!get("SELECT 1 FROM offers WHERE listing=? AND status IN ('Pending','Accepted')",l.id),'Offers already depend on these details. Close this listing and post a new one.',409)
      const now = Date.now()
      run('UPDATE listings SET crop=?,title=?,qty=?,price=?,town=?,state=?,method=?,deadline=?,notes=?,updated=? WHERE id=?',...values,now,l.id)
      run("UPDATE offers SET status='Outbid',updated=? WHERE listing=? AND status='Pending' AND qty>?",now,l.id,values[2])
    })
    respond(req,res)
  })
  api.post('/saved/:id',(req,res)=>{
    const id = number(req.params.id)
    if (req.body.save) {
      const l = active(id)
      visible(l,req.me.id)
      run('INSERT OR IGNORE INTO saved VALUES (?,?)',req.me.id,l.id)
    }
    else run('DELETE FROM saved WHERE user=? AND listing=?',req.me.id,id)
    respond(req,res)
  })
  api.post('/report/:id',(req,res)=>{
    reportLimit.hit(req.ip)
    const l = find(req.params.id), me = req.me.id
    // Only listings in the reporter's own market: ids are guessable.
    requireValue(l && ((isOpen(l) && !l.hidden) || participant(l,me)),'This listing is no longer available.',404)
    requireValue(l.owner!==me,'You cannot report your own listing.')
    const b = req.body
    requireValue(reasons.includes(b.reason),'Choose a reason for your report.')
    const details = b.details==null ? '' : field(b.details,500,0)
    // A repeat is a no-op and does not use up the allowance.
    if (!get('SELECT 1 FROM reports WHERE user=? AND listing=?',me,l.id)) {
      reportUserLimit.hit(me)
      run('INSERT INTO reports(user,listing,reason,details,created) VALUES (?,?,?,?,?)',me,l.id,b.reason,details,Date.now())
    }
    respond(req,res)
  })
  function close(id,status) {
    run('UPDATE listings SET closed=1 WHERE id=?',id)
    run("UPDATE offers SET status=?,updated=? WHERE listing=? AND status='Pending'",status,Date.now(),id)
  }
  api.post('/close/:id',(req,res)=>{
    const l = active(req.params.id)
    requireValue(l.owner===req.me.id,'Only the listing owner can close it.',403)
    transaction(()=>close(l.id,'Closed'))
    respond(req,res)
  })
  api.post('/offers/:id',(req,res)=>{
    transaction(()=>{
      const l = active(req.params.id)
      const b = req.body
      requireValue(req.me.phone || l.demo,'Sign in to send an offer.',401)
      requireValue(l.owner!==req.me.id,'You own this listing.')
      visible(l,req.me.id)
      requireValue(!get("SELECT id FROM offers WHERE listing=? AND sender=? AND status='Pending'",l.id,req.me.id),'You already have an offer here. Withdraw it before sending another.')
      const cost = l.method==='delivery' && l.kind==='request' ? number(b.cost,1000000000,0) : 0
      const values = [number(quantity(b.qty),l.qty),price(b.price),cost,field(b.note,500,0)]
      offerLimit.hit(req.me.id)
      run('INSERT INTO offers(listing,sender,qty,price,cost,note,updated) VALUES (?,?,?,?,?,?,?)',l.id,req.me.id,...values,Date.now())
    })
    respond(req,res)
  })
  api.post('/decision/:id',(req,res)=>{
    transaction(()=>{
      const o = get('SELECT * FROM offers WHERE id=?',number(req.params.id))
      const l = o && find(o.listing)
      const owner = l?.owner===req.me.id, sender = o?.sender===req.me.id
      requireValue(owner || sender,'You cannot change this offer.',403)
      requireValue(o.status==='Pending','This offer has already changed.',409)
      const status = req.body.status, now = Date.now()
      if(status==='Withdrawn' || status==='Declined') {
        // Allowed after the deadline too, so offers on expired listings are not stuck.
        requireValue(status==='Withdrawn' ? sender : owner,'You cannot change this offer.',403)
        run('UPDATE offers SET status=?,updated=? WHERE id=?',status,now,o.id)
      } else if(status==='Countered') {
        requireValue(owner,'You cannot change this offer.',403)
        requireValue(isOpen(l),'This listing is no longer open.',409)
        visible(l,req.me.id)
        const counter = price(req.body.price)
        requireValue(counter!==o.price,'Choose a price different from the offer.')
        run('UPDATE offers SET counter=?,updated=? WHERE id=?',counter,now,o.id)
      } else if(status==='Accepted') {
        // The owner accepts the original offer; the sender accepts the owner's counter.
        requireValue(owner || o.counter!=null,'You cannot change this offer.',403)
        requireValue(!owner || o.counter==null,'Waiting for a reply to your counter-offer.',409)
        // The sender names the counter they saw, so a re-counter cannot bind them to a new price.
        const named = req.body.price
        requireValue(owner || ((typeof named==='number' || typeof named==='string') && named!=='' && Number(named)===o.counter),'The counter-offer has changed. Check the new price.',409)
        requireValue(isOpen(l),'This listing is no longer open.',409)
        visible(l,req.me.id)
        requireValue(o.qty<=l.qty,'This offer is for more than the quantity still open.',409)
        run("UPDATE offers SET status='Accepted',price=?,updated=? WHERE id=?",owner ? o.price : o.counter,now,o.id)
        run('UPDATE listings SET qty=qty-? WHERE id=?',o.qty,l.id)
        if(o.qty===l.qty) close(l.id,'Filled')
        else run("UPDATE offers SET status='Outbid',updated=? WHERE listing=? AND qty>? AND status='Pending'",now,l.id,l.qty-o.qty)
      } else requireValue(false,'You cannot change this offer.',403)
    })
    respond(req,res)
  })
  api.post('/review/:id',(req,res)=>{
    const o = get('SELECT * FROM offers WHERE id=?',number(req.params.id))
    const l = o && find(o.listing)
    const owner = l?.owner===req.me.id, sender = o?.sender===req.me.id
    // Practice deals on sample listings cannot be rated.
    requireValue(l && (owner || sender) && !l.demo,'You cannot rate this deal.',403)
    requireValue(o.status==='Accepted','You can rate a deal once the offer is accepted.',409)
    const stars = number(req.body.stars,5,1)
    const comment = req.body.comment==null ? '' : field(req.body.comment,300,0)
    reviewLimit.hit(req.me.id)
    run(`INSERT INTO reviews(offer,author,subject,stars,comment,created) VALUES (?,?,?,?,?,?)
      ON CONFLICT(offer,author) DO UPDATE SET stars=excluded.stars,comment=excluded.comment,created=excluded.created`,
      o.id,req.me.id,owner ? o.sender : l.owner,stars,comment,Date.now())
    respond(req,res)
  })
  function admin() {
    const router = express.Router()
    // By default only what needs a decision: undismissed reports on open listings. ?all=1 shows everything.
    const queue = everything => {
      const listings = all(`WITH ${flagged()} SELECT l.id,l.title,l.kind,l.crop,l.town,l.state,l.owner,u.name AS ownerName,l.closed,
          (l.id IN (SELECT listing FROM flagged)) AS hidden,
          COUNT(*) AS n, max(r.created) AS latest
        FROM listings l JOIN reports r ON r.listing=l.id LEFT JOIN users u ON u.id=l.owner
        ${everything ? '' : 'WHERE r.dismissed IS NULL AND l.closed=0 AND l.deadline>=?'}
        GROUP BY l.id ORDER BY l.closed, n DESC, latest DESC`, ...(everything ? [] : [day()]))
      const reports = Map.groupBy(all(`SELECT r.listing,r.reason,r.details,r.created,r.dismissed,p.phone IS NOT NULL AS registered
        FROM reports r LEFT JOIN users p ON p.id=r.user ${everything ? '' : 'WHERE r.dismissed IS NULL'} ORDER BY r.created DESC, r.id DESC`), r=>r.listing)
      return {listings:listings.map(({n,latest,...l})=>({...l,reports:reports.get(l.id).map(({listing,registered,...r})=>({...r,registered:!!registered}))}))}
    }
    const everything = req => req.query.all==='1'
    router.get('/reports',(req,res)=>res.json(queue(everything(req))))
    router.post('/reports/:id',(req,res)=>{
      const l = get('SELECT id FROM listings WHERE id=?',number(req.params.id))
      requireValue(l,'This listing is no longer available.',404)
      const action = req.body.action
      requireValue(['dismiss','remove'].includes(action),'Choose dismiss or remove.')
      // Dismissed reports stay on record but no longer count, so the same people cannot re-hide it.
      if (action==='dismiss') run('UPDATE reports SET dismissed=? WHERE listing=? AND dismissed IS NULL',Date.now(),l.id)
      else transaction(()=>close(l.id,'Closed'))
      res.json(queue(everything(req)))
    })
    router.use(()=>requireValue(false,'Not found.',404))
    return router
  }
  api.use(()=>requireValue(false,'Not found.',404))
  api.use((err,req,res,next)=>{
    if (!err.status) console.error(err)
    const message = err.type ? (err.status===413 ? 'That request is too large.' : 'Invalid request.') : err.message
    res.status(err.status || 500).json({error:err.status ? message : 'Could not complete the request. Please try again.'})
  })
  return api
}

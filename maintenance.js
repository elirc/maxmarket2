import { day } from './shared.js'
import { samples, sampleKey } from './seed.js'

// Each sample keeps its own deadline spread (2 to 16 days) when it rolls forward.
const spread = new Map(samples.map(s => [sampleKey(s), s[7]]))

export function rollDemo(db) {
  const stale = db.prepare('SELECT id,kind,title,town FROM listings WHERE demo=1 AND closed=0 AND deadline<?').all(day())
  const update = db.prepare('UPDATE listings SET deadline=? WHERE id=?')
  for (const l of stale) update.run(day(spread.get(l.kind+'|'+l.title+'|'+l.town) ?? 7), l.id)
  return stale.length
}

// A guest without a live session can never be reached again: drop it with its
// bookmarks and practice offers. Guest sessions last 7 days from last use, so this
// also clears guests minted by crawlers and one-off visits. Its reports are kept
// for moderation with the reporter set to NULL (users ids are AUTOINCREMENT, so a
// pruned id is never reissued). Keep anyone who owns listings or has offers on
// real listings.
const dead = `SELECT id FROM users u WHERE phone IS NULL
  AND NOT EXISTS (SELECT 1 FROM sessions WHERE user=u.id)
  AND NOT EXISTS (SELECT 1 FROM listings WHERE owner=u.id)
  AND NOT EXISTS (SELECT 1 FROM offers o WHERE o.sender=u.id AND NOT EXISTS (SELECT 1 FROM listings l WHERE l.id=o.listing AND l.demo=1))`

export function pruneGuests(db, now=Date.now()) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const sessions = db.prepare('DELETE FROM sessions WHERE expires<=?').run(now).changes
    db.exec(`DELETE FROM saved WHERE user IN (${dead}); DELETE FROM offers WHERE sender IN (${dead}); UPDATE reports SET user=NULL WHERE user IN (${dead})`)
    const guests = db.prepare(`DELETE FROM users WHERE id IN (${dead})`).run().changes
    db.exec('COMMIT')
    return {sessions, guests}
  } catch(e) { db.exec('ROLLBACK'); throw e }
}

export function maintain(db, demo, now=Date.now()) {
  return {rolled: demo ? rollDemo(db) : 0, ...pruneGuests(db, now)}
}

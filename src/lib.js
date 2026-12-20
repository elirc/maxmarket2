import { crops, day } from '../shared.js'

export const money = n => '₦' + Number(n).toLocaleString('en-NG')
export const kg = n => Number(n).toLocaleString('en-NG')+' kg'
export const plural = (n, word, many=word+'s') => n+' '+(n===1?word:many)
export const open = l => !!l && !l.closed && l.deadline>=day()
export const daysLeft = l => Math.round((Date.parse(l.deadline)-Date.parse(day()))/86400000)

// Closed listings: Filled when accepted offers used up the quantity, Closed by the owner, Expired after the deadline.
export const ended = l => open(l) ? null : l.closed ? (l.qty<=0 ? 'Filled' : 'Closed') : 'Expired'

export function ago(ms, now=Date.now()) {
  if (!ms) return ''
  const s = Math.max(0,(now-ms)/1000)
  if (s<60) return 'just now'
  const m = Math.floor(s/60)
  if (m<60) return m+' min ago'
  const h = Math.floor(m/60)
  if (h<24) return h+'h ago'
  const d = Math.floor(h/24)
  if (d===1) return 'yesterday'
  if (d<7) return d+' days ago'
  return 'on '+new Date(ms).toLocaleDateString('en-GB',{day:'numeric',month:'short'})
}

// Whole numbers typed with spaces or commas ("1,000") are accepted.
export const whole = v => {
  const s = String(v??'').replace(/[\s,]/g,'')
  return /^\d+$/.test(s) ? Number(s) : NaN
}
export function checkWhole(v, {min=1, max=10000000, what='a number', unit='', over}={}) {
  if (String(v??'').trim()==='') return 'Enter '+what+'.'
  const n = whole(v)
  if (Number.isNaN(n)) return 'Use whole numbers only, e.g. 500.'
  if (n<min) return 'Enter at least '+min.toLocaleString('en-NG')+unit+'.'
  if (n>max) return over || 'Enter no more than '+max.toLocaleString('en-NG')+unit+'.'
}
export const checkText = (v, min, max, what) => {
  const t = String(v??'').trim()
  if (!t) return 'Enter '+what+'.'
  if (t.length<min) return 'Use at least '+min+' characters.'
  if (t.length>max) return 'Use no more than '+max+' characters.'
}
export const normalPhone = v => String(v??'').replace(/[ ()-]/g,'').replace(/^\+?234/,'0')
export const formatPhone = v => String(v??'').replace(/^(\d{4})(\d{3})(\d{4})$/,'$1 $2 $3')
export const checkPhone = v => /^0[789][0-9]{9}$/.test(normalPhone(v)) ? undefined : 'Enter a Nigerian mobile number, e.g. 0801 234 5678.'
export const checkPassword = (v, what='a password') => !v ? 'Enter '+what+'.' : v.length<8 ? 'Use at least 8 characters.' : v.length>128 ? 'Use no more than 128 characters.' : undefined

// Market reference for a crop from open listings of one kind. Callers pass only listings that
// should count (not the viewer's own, and sample listings only when comparing with a sample).
const middle = sorted => { const n=sorted.length, mid=n>>1; return n%2 ? sorted[mid] : Math.round((sorted[mid-1]+sorted[mid])/2) }
// With three or more prices, ones more than five times above or below the median are left out,
// so a single mistyped or mischievous listing cannot stretch the range. Takes and returns ascending prices.
export function sane(sorted) {
  if (sorted.length<3) return sorted
  const m = middle(sorted)
  return sorted.filter(p=>p<=m*5 && p*5>=m)
}
export function priceGuide(listings, crop, kind, exclude) {
  if (!crop) return null
  const prices = sane(listings.filter(l=>l.crop===crop && l.kind===kind && l.id!==exclude && open(l)).map(l=>l.price).sort((a,b)=>a-b))
  const count = prices.length
  if (!count) return null
  const mid = count>>1
  return {crop:crops[crop], kind, count, min:prices[0], max:prices[count-1], median:count%2 ? prices[mid] : Math.round((prices[mid-1]+prices[mid])/2)}
}

// Who made the latest change to an offer, so our own actions never show as unread.
export function changedByMe(o, me) {
  const sent = o.sender===me.id
  if (o.status==='Pending') return !sent && o.counter!=null
  if (o.status==='Withdrawn') return sent
  if (o.status==='Accepted') return sent ? o.counter!=null : o.counter==null
  return !sent
}

export function load(key, fallback) {
  try { return JSON.parse(sessionStorage.getItem('farmlink:'+key)) ?? fallback } catch { return fallback }
}
export function store(key, value) {
  try { sessionStorage.setItem('farmlink:'+key, JSON.stringify(value)) } catch {}
}

export async function copyText(text, host=document.body) {
  try { await navigator.clipboard.writeText(text); return true } catch {}
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly','')
  area.style.cssText = 'position:fixed;top:0;left:0;opacity:0'
  host.appendChild(area)
  area.select()
  let ok = false
  try { ok = document.execCommand('copy') } catch {}
  area.remove()
  return ok
}

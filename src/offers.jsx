import React, { useEffect, useRef } from 'react'
import { ArrowLeftRight, ArrowRight, BellOff, CalendarDays, Check, Clock3, Handshake, Leaf, MapPin, Pencil, Phone, Star, Truck } from './icons'
import { TrustLine, Stars, Quote } from './trust'
import { transport } from '../shared.js'
import { image, date, Empty } from './ui'
import { ago, changedByMe, formatPhone, kg, money, open, plural } from './lib'

export const offerStatus = (o,l) => o.status==='Pending' && !open(l) ? 'Expired' : o.status
const group = s => s==='Pending' ? 'Pending' : s==='Accepted' ? 'Accepted' : 'Closed'
const sentBy = (o,me) => o.sender===me.id

// Offers the user should hear about: everything on their listings, and replies to their own offers.
export const notifiable = (o,me) => !sentBy(o,me) || o.counter!=null || !['Pending','Withdrawn'].includes(o.status)
export const isNew = (o,me,seen) => o.updated>seen && !changedByMe(o,me)
// Offers waiting for the current user's reply: received ones they haven't countered, and counters sent to them.
export const awaiting = (offers,listings,me) => offers.filter(o=>{
  const l = listings.find(l=>l.id===o.listing)
  return o.status==='Pending' && open(l) && !l.hidden && (sentBy(o,me) ? o.counter!=null : o.counter==null)
}).length
// API v1.3 reviews: only on accepted real deals, and only once the server sends `rated` (null = not rated yet).
export const reviewable = (o,l) => o.status==='Accepted' && !!l && !l.demo && o.rated!==undefined
export const otherParty = (o,l,me) => sentBy(o,me) ? l.name : o.name

export const defaultTab = (offers,listings,me) =>
  offers.some(o=>!sentBy(o,me) && offerStatus(o,listings.find(l=>l.id===o.listing))==='Pending') || (offers.length && !offers.some(o=>sentBy(o,me))) ? 'Received' : 'Sent'

export function Offers({data,view,setView,decide,counter,explore,openListing,rate}) {
  const {offers,listings,me} = data
  const rows = offers.map(o=>({o,l:listings.find(l=>l.id===o.listing)})).filter(r=>r.l)
  const tab = view.tab || defaultTab(offers,listings,me)
  const inTab = rows.filter(({o})=>sentBy(o,me)===(tab==='Sent'))
  const count = g => g==='All' ? inTab.length : inTab.filter(r=>group(offerStatus(r.o,r.l))===g).length
  // Offers waiting for a reply come first, then the most recently changed.
  const waiting = r => offerStatus(r.o,r.l)==='Pending' ? 0 : 1
  const list = (view.status==='All' ? inTab : inTab.filter(r=>group(offerStatus(r.o,r.l))===view.status)).sort((a,b)=>waiting(a)-waiting(b) || b.o.updated-a.o.updated)
  const accepted = inTab.filter(r=>r.o.status==='Accepted')
  const value = accepted.reduce((sum,r)=>sum+r.o.qty*r.o.price,0)
  useEffect(()=>{
    if (view.focus) document.getElementById('offer-'+view.focus)?.scrollIntoView({block:'center'})
  },[view.focus])
  return <>
    <div className="tabs offerTabs">{['Sent','Received'].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>setView({tab:t,status:'All'})}>{t}<span>{rows.filter(({o})=>sentBy(o,me)===(t==='Sent')).length}</span></button>)}</div>
    {inTab.length>0&&<div className="offerBar">
      <div className="chips" role="group" aria-label="Filter offers by status">{['All','Pending','Accepted','Closed'].map(g=>
        <button key={g} aria-pressed={view.status===g} onClick={()=>setView({...view,tab,status:g,focus:null})}>{g}<span>{count(g)}</span></button>)}</div>
      <p className="offerSummary">{plural(count('Pending'),'pending offer')} · {plural(accepted.length,'accepted deal')}{accepted.length?' · '+money(value):''}</p>
    </div>}
    {!inTab.length?<Empty icon={<Handshake aria-hidden="true"/>} heading={'No '+tab.toLowerCase()+' offers yet'} text={tab==='Sent'?'Choose a listing and send an offer.':'Post a listing to start receiving offers.'}><button className="btn secondary" onClick={explore}>Explore marketplace</button></Empty>
    :!list.length?<Empty small heading={'No '+view.status.toLowerCase()+' offers'}><button className="btn secondary" onClick={()=>setView({...view,tab,status:'All'})}>Show all offers</button></Empty>
    :<div className="offerGrid">{list.map(({o,l})=><OfferCard key={o.id} {...{o,l,me,decide,counter,openListing,rate}} focus={view.focus===o.id}/>)}</div>}
  </>
}

function OfferCard({o,l,me,decide,counter,openListing,rate,focus}) {
  const sent = sentBy(o,me)
  // The other party's record: the listing owner's on sent offers, the sender's on received ones.
  const them = sent ? l : o
  const other = otherParty(o,l,me)
  const status = offerStatus(o,l)
  const pending = status==='Pending'
  const countered = o.counter!=null
  return <article className={'offer stack'+(focus?' focus':'')} id={'offer-'+o.id} tabIndex="-1" aria-label={(sent?'Your offer on ':'Offer on ')+l.title+', '+status}>
    <div className="summary">
      <img src={image(l)} alt=""/>
      <div><strong><button className="linkish" onClick={()=>openListing(l)}>{l.title}</button></strong><p>{l.demo?'Practice · ':''}{sent?'To '+l.name:'From '+o.name} · {ago(o.updated)}</p>{!l.demo&&<TrustLine s={them}/>}</div>
      <b className={'status '+status.toLowerCase()}>{status}</b>
    </div>
    <div className="total">{kg(o.qty)} × {money(o.price)}/kg<strong>{money(o.qty*o.price)}</strong></div>
    {pending&&countered&&(sent
      ?<div className="counterBox"><ArrowLeftRight size={19} aria-hidden="true"/><div><strong>Counter-offer: {money(o.counter)}/kg (total {money(o.counter*o.qty)})</strong><span>{l.name} proposed a new price for your {kg(o.qty)}.</span></div></div>
      :<div className="counterBox mine"><Clock3 size={19} aria-hidden="true"/><div><strong>You countered at {money(o.counter)}/kg — waiting for reply</strong><span>Total {money(o.counter*o.qty)} if they accept.</span></div></div>)}
    <div className="details"><span><MapPin aria-hidden="true"/>{l.town}, {l.state}</span><span><Truck aria-hidden="true"/>{transport[l.method]}</span><span><CalendarDays aria-hidden="true"/>{l.kind==='request'?'Needed':'Sell'} by {date(l.deadline)}</span></div>
    {sent&&l.kind==='request'&&l.method==='delivery'&&o.cost!=null&&<small>After your estimated delivery cost of {money(o.cost)} you keep {money(o.qty*o.price-o.cost)}{pending&&countered?', or '+money(o.qty*o.counter-o.cost)+' at the counter price':''}.</small>}
    {o.status==='Outbid'&&<small>Another accepted offer left less than {kg(o.qty)} on this listing.</small>}
    {o.note&&<p className="notes">{o.note}</p>}
    {pending&&!!l.hidden&&<p className="reviewNote small">This listing is under review, so offers on it can’t be accepted or countered for now.</p>}
    {pending&&(l.hidden
      ?<button className="btn secondary" onClick={()=>decide(o,sent?'Withdrawn':'Declined')}>{sent?'Withdraw offer':'Decline offer'}</button>
      :sent
      ?countered
        ?<div className="actions"><button className="btn secondary" onClick={()=>decide(o,'Withdrawn')}>Withdraw</button><button className="btn" onClick={()=>decide(o,'Accepted',true)}><Check size={17} aria-hidden="true"/>Accept counter</button></div>
        :<button className="btn secondary" onClick={()=>decide(o,'Withdrawn')}>Withdraw offer</button>
      :countered
        ?<div className="actions"><button className="btn secondary" onClick={()=>decide(o,'Declined')}>Decline</button><button className="btn secondary" onClick={()=>counter(o)}><ArrowLeftRight size={17} aria-hidden="true"/>Counter again</button></div>
        :<div className="actions three"><button className="btn secondary" onClick={()=>decide(o,'Declined')}>Decline</button><button className="btn secondary" onClick={()=>counter(o)}>Counter</button><button className="btn" onClick={()=>decide(o,'Accepted')}><Check size={17} aria-hidden="true"/>Accept</button></div>)}
    {status==='Expired'&&<button className="btn secondary" onClick={()=>decide(o,sent?'Withdrawn':'Declined')}>{sent?'Withdraw offer':'Decline offer'}</button>}
    {o.contact&&<><small>Confirm timing, payment and transport before dispatch.</small><a className="btn" href={'tel:'+o.contact}><Phone size={17} aria-hidden="true"/>Call {formatPhone(o.contact)}</a></>}
    {reviewable(o,l)&&<div className="rateBox">
      {o.rated!=null
        ?<div className="rated"><span>You rated {other}</span><Stars n={o.rated}/><button className="textButton" onClick={()=>rate(o)} aria-label={'Edit your rating of '+other}><Pencil size={15} aria-hidden="true"/>Edit</button><Quote text={o.ratedComment}/></div>
        :<div className="rated"><span>How did the deal go?</span><button className="btn secondary small" onClick={()=>rate(o)}><Star size={17} aria-hidden="true"/>Rate {other}</button></div>}
      {/* Ratings are blind (API round 3): theirs arrives only after you have rated. */}
      {o.received!=null?<div className="rated"><span>{other} rated you</span><Stars n={o.received}/><Quote text={o.receivedComment}/></div>
        :<p className="blind">{o.rated==null?'You’ll see '+other+'’s rating after you rate.':other+' hasn’t rated this deal yet.'}</p>}
    </div>}
  </article>
}

// Confirmation for accept / decline / withdraw. It reads the live offer, so if the offer changes while the
// dialog is open (a new counter price, or it was accepted or closed elsewhere) it stops and says so instead
// of confirming something the user never saw. `counter` is the counter price the user was shown.
export function Decision({o,l,status,viaCounter,counter,busy,confirm,cancel,review}) {
  const gone = !o || o.status!=='Pending'
  const moved = !gone && viaCounter && o.counter!==counter
  const target = useRef(), first = useRef(true)
  useEffect(()=>{ if (first.current) first.current=false; else target.current?.focus() },[gone,moved,counter])
  if (gone) return <div className="stack">
    <p className="hint decisionNote" role="alert" tabIndex="-1" ref={target}>{o?'This offer has already changed. It is now '+o.status.toLowerCase()+'.':'This offer is no longer available.'}</p>
    <button className="btn secondary" onClick={cancel}>Close</button>
  </div>
  if (moved) return <div className="stack">
    <div className="counterBox decisionNote" role="alert" tabIndex="-1" ref={target}><ArrowLeftRight size={19} aria-hidden="true"/><div>
      <strong>The counter-offer has changed. Check the new price.</strong>
      <span>{l?.name||'The owner'} now proposes {money(o.counter)}/kg (total {money(o.counter*o.qty)}). You were shown {money(counter)}/kg.</span>
    </div></div>
    <div className="actions"><button className="btn secondary" onClick={cancel}>Cancel</button><button className="btn" onClick={()=>review(o.counter)}>Review new price</button></div>
  </div>
  const price = viaCounter ? counter : o.price
  return <div className="stack">
    <div className="total decisionNote" tabIndex="-1" ref={target}>{kg(o.qty)} at {money(price)}/kg<strong>{money(o.qty*price)}</strong></div>
    {status==='Accepted'&&<p>Once accepted, you’ll both see each other’s phone numbers. {viaCounter?'':'This quantity will be deducted from your listing. '}Confirm transport and payment directly.</p>}
    {status==='Declined'&&o.counter!=null&&<p>This also cancels your counter-offer of {money(o.counter)}/kg.</p>}
    {status==='Withdrawn'&&<p>Your offer will close.{open(l)?' You can send a new offer later while the listing is open.':''}</p>}
    <div className="actions"><button className="btn secondary" onClick={cancel}>Cancel</button><button aria-busy={busy||undefined} className={'btn'+(status==='Accepted'?'':' danger')} onClick={confirm}>Confirm</button></div>
  </div>
}

function describe(o,l,me) {
  const sent = sentBy(o,me)
  const deal = kg(o.qty)+' at '+money(o.price)+'/kg'
  if (o.status==='Pending') {
    if (o.counter==null) return ['New offer', o.name+' · '+deal]
    return sent ? ['Counter-offer', l.name+' proposes '+money(o.counter)+'/kg (total '+money(o.counter*o.qty)+')'] : ['You countered', money(o.counter)+'/kg · waiting for '+o.name]
  }
  const done = {
    Accepted: sent ? (o.counter!=null?'You accepted the counter-offer':'Offer accepted') : (o.counter!=null?'Counter-offer accepted':'You accepted an offer'),
    Declined: sent ? 'Offer declined' : 'You declined an offer',
    Withdrawn: 'Offer withdrawn',
    Closed: 'Listing closed',
    Filled: 'Listing filled',
    Outbid: 'Not enough quantity left'
  }
  return [done[o.status] || o.status, (sent?'':o.name+' · ')+deal]
}

export function Notifications({offers,listings,me,seen,select,help}) {
  const items = offers.filter(o=>notifiable(o,me)).map(o=>({o,l:listings.find(l=>l.id===o.listing)})).filter(r=>r.l)
  return <div className="stack">
    {items.length ? <ul className="notices">{items.map(({o,l})=>{
      const [label,text] = describe(o,l,me)
      const fresh = isNew(o,me,seen)
      return <li key={o.id}><button className={'notice'+(fresh?' unread':'')} onClick={()=>select(o)}>
        <Handshake aria-hidden="true"/>
        <span><strong>{fresh&&<em className="srOnly">New: </em>}{label} · {l.title}</strong>{text}<time dateTime={new Date(o.updated).toISOString()}>{ago(o.updated)}</time></span>
        <ArrowRight aria-hidden="true"/>
      </button></li>
    })}</ul>
    : <div className="noNotices"><BellOff size={28} aria-hidden="true"/><strong>No notifications yet</strong><p>Offers on your listings and replies to your offers will show here.</p></div>}
    <button className="notice" onClick={help}><Leaf aria-hidden="true"/><span><strong>Welcome to FarmLink</strong>See how to find buyers before you ship.</span><ArrowRight aria-hidden="true"/></button>
  </div>
}

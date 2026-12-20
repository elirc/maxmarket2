import React, { useId, useRef, useState } from 'react'
import { BookOpen, ChevronRight, Clock3, Copy, Flag, MessageCircle, Pencil, RefreshCw, RotateCcw, Search, Share2, SearchX, ShieldAlert, UsersRound, WifiOff } from './icons'
import { Details, image } from './ui'
import { TrustLine, hasTrust } from './trust'
import { guides } from './content'
import { crops } from '../shared.js'
import { ago, copyText, ended, kg, money, open, plural } from './lib'

export const listingLink = id => location.origin+location.pathname+'#listing/'+id

export function ShareButton({l, flash}) {
  const [menu,setMenu] = useState(false)
  const button = useRef()
  const id = useId()
  const link = listingLink(l.id)
  const text = (l.kind==='request'?'Buyer request':'For sale')+': '+l.title+' · '+money(l.price)+'/kg · '+kg(l.qty)+' · '+l.town+', '+l.state
  async function share() {
    if (navigator.share) {
      try { await navigator.share({title:l.title+' | FarmLink', text, url:link}); return }
      catch (e) { if (e.name==='AbortError') return }
    }
    setMenu(m=>!m)
  }
  async function copy(e) {
    const ok = await copyText(link, e.currentTarget.closest('dialog')||document.body)
    flash(ok ? 'Link copied' : 'Could not copy. The link is '+link)
    setMenu(false)
    button.current?.focus()
  }
  return <div className="share"
    onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setMenu(false)}}
    onKeyDown={e=>{if(e.key==='Escape'&&menu){e.preventDefault();e.stopPropagation();setMenu(false);button.current.focus()}}}>
    <button ref={button} className="btn secondary small" aria-expanded={menu} aria-controls={menu?id:undefined} onClick={share}><Share2 size={17} aria-hidden="true"/>Share</button>
    {menu&&<div className="shareMenu" id={id}>
      <a href={'https://wa.me/?text='+encodeURIComponent(text+'\n'+link)} target="_blank" rel="noopener noreferrer" onClick={()=>setMenu(false)}><MessageCircle size={18} aria-hidden="true"/>Share on WhatsApp</a>
      <button onClick={copy}><Copy size={18} aria-hidden="true"/>Copy link</button>
    </div>}
  </div>
}

function Meta({l, pending, flash}) {
  return <div className="meta">
    <div>
      <span><Clock3 size={16} aria-hidden="true"/>Posted {ago(l.created)}{l.updated?' · Edited':''}</span>
      {pending>0&&open(l)&&<span className="proof"><UsersRound size={15} aria-hidden="true"/>{plural(pending,'offer')} so far</span>}
    </div>
    {open(l)&&!l.hidden&&<ShareButton l={l} flash={flash}/>}
  </div>
}

const initials = name => String(name||'?').split(/\s+/).filter(Boolean).slice(0,2).map(s=>s[0].toUpperCase()).join('')

// Who posted it and how they have done on FarmLink (API v1.3). Sample listings already carry their own hint.
function Owner({l}) {
  if (l.demo || !l.name) return null
  return <div className="ownerBlock">
    <span className="avatar" aria-hidden="true">{initials(l.name)}</span>
    <div><small>{l.kind==='request'?'Buyer':'Seller'}</small><strong>{l.name}</strong>
      {hasTrust(l)?<TrustLine s={l} full/>:null}</div>
  </div>
}

// Owner sees why the listing left the market; everyone else sees why they can't offer or save.
export function UnderReview({l, mine}) {
  if (!l.hidden || !open(l)) return null
  return <div className="reviewNote" role="note">
    <ShieldAlert size={19} aria-hidden="true"/>
    <div><strong>Under review</strong>
      {mine?<span>This listing was reported and is being checked, so it is hidden from the marketplace for now. Until the check is finished it can’t be edited, and offers can’t be accepted or countered. You can still decline offers or close the listing. If nothing is wrong, it returns to the marketplace.</span>
        :<span>This listing was reported and is being checked. Until the check is finished you can’t send offers, accept a counter-offer or save it. You can still withdraw an offer you sent.</span>}
    </div>
  </div>
}

// Same crop and kind, open, not yours: up to three compact rows. Plus the crop's storage and grading guide.
export function Related({l, similar, openListing, learn}) {
  const guide = guides?.[l.crop]
  if (!similar.length && !guide) return null
  return <div className="related">
    {similar.length>0&&<section aria-labelledby="similar-heading">
      <h3 id="similar-heading">Similar {l.kind==='request'?'buyer requests':'produce'}</h3>
      <ul className="similar">{similar.map(s=><li key={s.id}><button onClick={()=>openListing(s)}>
        <img src={image(s)} alt="" loading="lazy" width="48" height="48"/>
        <span><strong>{s.title}</strong><small>{s.town}, {s.state} · {kg(s.qty)}{s.demo?' · Sample':''}</small></span>
        <b>{money(s.price)}<small>/kg</small></b>
        <ChevronRight size={18} aria-hidden="true"/>
      </button></li>)}</ul>
    </section>}
    {guide&&<a className="learnLink" href={'#learn/'+l.crop} onClick={e=>{e.preventDefault();learn(l.crop)}}>
      <BookOpen size={18} aria-hidden="true"/><span>Storage and grading tips for {crops[l.crop]}</span><ChevronRight size={18} aria-hidden="true"/></a>}
  </div>
}

export function OwnerView({l, pending, flash, edit, find, offers, close, repost, related}) {
  const status = ended(l)
  return <div className="stack">
    <Details l={l}/>
    <UnderReview l={l} mine/>
    <Meta l={l} pending={pending} flash={flash}/>
    {!status?<>
      <div className="actions">
        {!l.hidden&&<button className="btn secondary" onClick={edit}><Pencil size={17} aria-hidden="true"/>Edit listing</button>}
        <button className="btn secondary" onClick={offers}>{pending?'View '+plural(pending,'offer'):'View offers'}</button>
      </div>
      <button className="btn" onClick={find}><Search size={18} aria-hidden="true"/>{l.kind==='produce'?'Find buyers':'Find produce'}</button>
      <button className="textButton danger" onClick={close}>Close listing</button>
    </>:<>
      <p className="hint soft">{status==='Filled'?'This listing is filled. Accepted offers used up the quantity.':status==='Expired'?'This listing has expired and is no longer shown in the market.':'You closed this listing.'}</p>
      <button className="btn" onClick={repost}><RotateCcw size={17} aria-hidden="true"/>Post again</button>
      <button className="btn secondary" onClick={offers}>View offers</button>
    </>}
    {related}
  </div>
}

export function BuyerView({l, pending, flash, reported, report, children, related}) {
  return <div className="stack">
    <Details l={l}/>
    <Owner l={l}/>
    <UnderReview l={l}/>
    <Meta l={l} pending={pending} flash={flash}/>
    {children}
    {related}
    <div className="reportLine">{reported
      ?<span><Flag size={14} aria-hidden="true"/>You reported this listing</span>
      :<button className="textButton quietText" onClick={report}><Flag size={14} aria-hidden="true"/>Report listing</button>}</div>
  </div>
}

export function Unavailable({browse}) {
  return <div className="stack unavailable">
    <SearchX size={34} aria-hidden="true"/>
    <h3>This listing is no longer available</h3>
    <p>It may have been filled, closed by its owner, reached its deadline or be under review.</p>
    <button className="btn" onClick={browse}>Browse the marketplace</button>
  </div>
}

export const LoadFailed = ({retry}) => <div className="stack unavailable" role="alert">
  <WifiOff size={34} aria-hidden="true"/>
  <h3>Unable to reach FarmLink</h3>
  <p>Check your connection and try again.</p>
  <button className="btn" onClick={retry}><RefreshCw size={17} aria-hidden="true"/>Try again</button>
</div>

export const ListingLoading = () => <div className="stack" role="status"><div className="skeletonLine wide"/><div className="skeletonLine"/><p className="srOnly">Loading listing…</p></div>

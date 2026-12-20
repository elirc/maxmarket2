import React, {useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import { Bell, BookOpen, Bookmark, ChartLine, ChevronDown, ClipboardList, Handshake, Plus, RefreshCw, Search, ShoppingBasket, Sprout, Store, UserRound, WifiOff } from './icons'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/fraunces'
import './style.css'
import './responsive.css'
import './features.css'
import {Modal, Card, Empty, Skeletons, Toast, defaults, filtered, MarketTools, MoreFilters, open, kg, money} from './ui'
import {Account, ListingForm, OfferForm, CounterForm, ReportForm} from './forms'
import {Offers, Notifications, Decision, notifiable, isNew, defaultTab, awaiting, otherParty} from './offers'
import {OwnerView, BuyerView, Related, Unavailable, ListingLoading, LoadFailed} from './listing'
import {CropPicker, StatsStrip, ActiveFilters, ShowMore} from './market'
import {ReviewForm} from './trust'
import {ended, load, store} from './lib'
import {Prices} from './prices'
import {Learn} from './learn'
import {crops, day} from '../shared.js'

const pages=['Marketplace','Prices','My listings','Offers','Saved','Learn']
// Short labels and icons for the phone tab bar (and the compact desktop header).
const tabs={Marketplace:['Market',Store],Prices:['Prices',ChartLine],'My listings':['Listings',ClipboardList],Offers:['Offers',Handshake],Saved:['Saved',Bookmark],Learn:['Learn',BookOpen]}
const PAGE=24
const slug=p=>p.toLowerCase().replace(' ','-')
const url=p=>'#'+slug(p)
// Routes: #marketplace, #prices, #my-listings, #offers, #saved, #learn, #learn/<topic> and #listing/<id> (a listing over the current page).
// A malformed escape such as #%E0%A4%A is read as-is and falls back to the marketplace.
function parse() {
  let hash=location.hash.slice(1)
  try {hash=decodeURIComponent(hash)} catch {}
  const match=hash.match(/^listing\/(\d+)$/)
  if(match)return {listing:Number(match[1])}
  const topic=hash.match(/^learn\/([a-z0-9-]+)$/)
  return topic?{page:'Learn',topic:topic[1]}:{page:pages.find(p=>slug(p)===hash)||pages[0]}
}
const blank={listings:[],saved:[],offers:[],reported:[],me:{}}
const allOffers={tab:null,status:'All',focus:null}
const editable=l=>({crop:l.crop,title:l.title,qty:l.qty,price:l.price,state:l.state,town:l.town,method:l.method,deadline:l.deadline,notes:l.notes||''})
// API v1.2: while an offer is pending or accepted, crop, town, state and transport cannot change.
const relied=(offers,id)=>offers.some(o=>o.listing===id&&(o.status==='Pending'||o.status==='Accepted'))
function remembered() {
  const saved=load('market',{})
  const filter=Object.fromEntries(Object.entries(saved.filter||{}).filter(([k,v])=>k in defaults && typeof v===typeof defaults[k]))
  return {kind:saved.kind==='produce'?'produce':'request',filter:{...defaults,...filter}}
}

async function api(path,body) {
  const res = await fetch('/api/'+path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  const data = await res.json().catch(()=>({}))
  if(!res.ok)throw Object.assign(Error(data.error||'Please try again.'),{status:res.status})
  return data
}

function App(){
  const [start]=useState(()=>({...parse(),...remembered()}))
  const [page,setPage]=useState(start.page||pages[0])
  const [topic,setTopic]=useState(start.topic||null)
  const [data,setData]=useState(blank)
  const [loaded,setLoaded]=useState(false)
  const [kind,setKind]=useState(start.kind)
  const [filter,setFilter]=useState(start.filter)
  const [modal,setModal]=useState(start.listing?{type:'view',id:start.listing}:null)
  const [offerView,setOfferView]=useState(allOffers)
  const [limit,setLimit]=useState(PAGE)
  const [toast,setToast]=useState(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [offline,setOffline]=useState(false)
  // A server message worth showing on the failed first load, e.g. 429 "Too many new visits. Try again in a minute."
  const [loadError,setLoadError]=useState('')
  const timer=useRef()
  const version=useRef(0)
  const working=useRef(false)
  const pushed=useRef(false)
  const focusNext=useRef(null)
  const pageRef=useRef(page)
  const modalRef=useRef(modal)
  pageRef.current=page
  modalRef.current=modal
  const {me,listings,saved,offers}=data
  const reported=data.reported||[]
  // Listings under review (hidden:1, API v1.3) never count as part of the open market.
  const market=listings.filter(l=>open(l)&&!l.hidden)
  const visible=page==='Saved'?listings.filter(l=>saved.includes(l.id)):filtered(market.filter(l=>l.kind===kind),filter)
  const mine=listings.filter(l=>l.owner===me.id)
  const activeFilters=Object.keys(defaults).some(k=>k!=='sort' && defaults[k]!==filter[k])
  const unread=offers.some(o=>notifiable(o,me)&&isNew(o,me,me.seen))
  const waiting=awaiting(offers,listings,me)
  const live=market.filter(l=>!filter.live||!l.demo)
  const cropCounts=live.filter(l=>l.kind===kind).reduce((c,l)=>({...c,[l.crop]:(c[l.crop]||0)+1}),{})
  // Open listings of the other kind for the same crop, as the marketplace will show them after find().
  const matchesFor=l=>live.filter(m=>m.kind!==l.kind&&m.crop===l.crop&&m.owner!==me.id).length
  // Same crop and kind, not yours: real listings first, then samples.
  const similarTo=l=>live.filter(m=>m.id!==l.id&&m.crop===l.crop&&m.kind===l.kind&&m.owner!==me.id).sort((a,b)=>a.demo-b.demo||b.created-a.created).slice(0,3)
  const pendingOf=l=>l.pending ?? (l.owner===me.id?offers.filter(o=>o.listing===l.id&&o.status==='Pending').length:0)
  // Price guides compare with other people's listings. Sample listings count only next to a sample listing,
  // and not while "Hide sample listings" is on.
  const pool=sample=>listings.filter(l=>l.owner!==me.id&&!l.hidden&&(!l.demo||sample&&!filter.live))
  const failed=offline&&!loaded

  useEffect(()=>store('market',{kind,filter}),[kind,filter])
  // A new search, tab or page starts again from the first 24 listings.
  useEffect(()=>setLimit(PAGE),[kind,filter,page])
  // Leaving Offers forgets the tab, so the next visit picks the tab that has something to act on.
  useEffect(()=>{if(page!=='Offers')setOfferView(allOffers)},[page])
  // After a navigation or a confirmed action, focus the targeted offer card or the page heading once it has
  // rendered (and any dialog has closed), instead of leaving focus on <body> or an off-screen opener.
  useEffect(()=>{
    const f=focusNext.current
    if(!f||document.querySelector('dialog[open]'))return
    if(Date.now()>f.until){focusNext.current=null;return}
    const el=f.targets.map(s=>document.querySelector(s)).find(Boolean)
    if(el){focusNext.current=null;el.focus({preventScroll:true})}
  })
  const land=(...targets)=>{focusNext.current={targets,until:Date.now()+3000}}
  function show(m=null){setError('');setModal(m)}
  function flash(text){
    clearTimeout(timer.current)
    setToast({text,id:Date.now()})
    timer.current=setTimeout(()=>setToast(null),3600)
  }
  // Keep the newest "seen" time if a slower response carries an older one.
  const put=d=>setData(x=>x.me.id===d.me.id&&x.me.seen>d.me.seen?{...d,me:{...d.me,seen:x.me.seen}}:d)
  async function refresh(){
    const v=version.current
    try {
      const d=await api('market')
      if(v===version.current){put(d);setOffline(false);setLoaded(true)}
    } catch(e) {if(v===version.current){setOffline(true);setLoadError(e.status===429?e.message:'')}}
  }
  // Not routed through change(), which ignores calls while another request is in flight.
  function markSeen(){
    api('seen',{}).then(d=>setData(x=>x.me.id===d.me.id?{...x,me:{...x.me,seen:Math.max(x.me.seen||0,d.me.seen)}}:x)).catch(()=>{})
  }
  useEffect(()=>{
    refresh()
    const route=()=>{
      const r=parse()
      setError('')
      if(r.listing) return setModal({type:'view',id:r.listing})
      pushed.current=false
      setModal(null)
      setTopic(r.topic||null)
      if(r.page!==pageRef.current){setPage(r.page);window.scrollTo(0,0)}
    }
    const reload=()=>{if(!document.hidden)refresh()}
    window.addEventListener('hashchange',route)
    const interval=setInterval(reload,30000)
    document.addEventListener('visibilitychange',reload)
    return ()=>{window.removeEventListener('hashchange',route);clearInterval(interval);document.removeEventListener('visibilitychange',reload)}
  },[])
  // Freeze the default Offers tab once data is in, so accepting the last pending offer doesn't flip tabs.
  useEffect(()=>{
    if(page==='Offers'&&loaded&&!offerView.tab)setOfferView(v=>({...v,tab:defaultTab(offers,listings,me)}))
  },[page,loaded,offerView.tab])
  const current=modal?.id!=null?listings.find(l=>l.id===modal.id):undefined
  useEffect(()=>{
    document.title=(modal?.type==='view'?(current?current.title:loaded?'Listing unavailable':'Loading listing'):page)+' | FarmLink'
  },[page,modal?.type,current?.title])

  // Second clicks while a request is in flight are ignored (the ref updates before React re-renders).
  async function change(path,body,done,fail) {
    if(working.current)return
    working.current=true
    version.current++
    setBusy(true);setError('')
    try {
      const d=await api(path,body)
      version.current++
      put(d);setOffline(false);setLoaded(true)
      done?.(d)
    } catch (e) {
      if(fail)fail(e.message)
      else if(modalRef.current)setError(e.message)
      else flash(e.message)
      refresh()
    } finally {working.current=false;setBusy(false)}
  }
  // In-app navigation. From a listing dialog (#listing/<id>) the history entry is replaced, so Back doesn't reopen it.
  function go(p,sub){
    show()
    setPage(p)
    setTopic(sub||null)
    pageRef.current=p
    const target=url(p)+(sub?'/'+sub:'')
    if(location.hash!==target){
      if(parse().listing)history.replaceState(null,'',target)
      else location.hash=target
    }
    pushed.current=false
    window.scrollTo(0,0)
    land('main h1')
  }
  function toOffers(tab,focus=null){setOfferView({tab,status:'All',focus});go('Offers');if(focus)land('#offer-'+focus,'main h1')}
  // Opening a listing pushes #listing/<id>; closing goes back if we pushed it, otherwise restores the page hash.
  function view(l){
    if(parse().listing===l.id)return show({type:'view',id:l.id})
    pushed.current=true
    location.hash='listing/'+l.id
  }
  // From one listing dialog to a similar one: replace the entry, so Close and Back still lead back to the page.
  function swap(l){
    if(!parse().listing)return view(l)
    history.replaceState(null,'','#listing/'+l.id)
    show({type:'view',id:l.id})
  }
  function dismiss(){
    if(parse().listing){
      if(pushed.current){pushed.current=false;history.back()}
      else history.replaceState(null,'',url(pageRef.current))
    }
    show()
  }
  function post(k){ show({type:'listing',kind:k,title:k==='produce'?'List your produce':'Post a buyer request'}) }
  function submit(draft) {
    const m=modal
    if(m.type==='listing'&&m.mode==='edit')return change('listings/'+m.id,draft,()=>{show({type:'view',id:m.id});flash('Listing updated')})
    const listing=m.type==='listing'
    if(!me.phone&&(listing||!current?.demo))return show({type:'account',register:true,back:{...m,draft}})
    change(listing?'listings':'offers/'+m.id,draft,d=>{
      if(listing)go('My listings')
      else toOffers('Sent',d.offers.find(o=>o.listing===m.id&&o.sender===d.me.id&&o.status==='Pending')?.id)
      flash(listing?'Your listing is live':current?.demo?'Practice offer saved':'Offer sent')
    })
  }
  function toggle(l){
    if(working.current)return flash('Still saving your last change. Try again in a moment.')
    const save=!saved.includes(l.id)
    change('saved/'+l.id,{save},()=>flash(save?'Listing saved':'Removed from saved'))
  }
  // Open the marketplace on one crop: used by the Prices and Learn pages.
  function pick(crop,k){
    if(k)setKind(k)
    setFilter(f=>({...defaults,live:f.live,crop:crop||''}))
    go('Marketplace')
  }
  function find(l){
    setKind(l.kind==='produce'?'request':'produce')
    setFilter(f=>({...defaults,live:f.live,crop:l.crop}))
    go('Marketplace')
  }
  // Clearing keeps the sort order; focus goes to the search box because the filter chips disappear.
  function clearFilters(){
    setFilter(f=>({...defaults,sort:f.sort}))
    land('.search input')
  }
  function more(){
    const first=limit
    setLimit(limit+PAGE)
    land('#listing-grid > article:nth-child('+(first+1)+') h3 button')
  }
  function rate(o){
    const l=listings.find(x=>x.id===o.listing)
    show({type:'review',oid:o.id,title:(o.rated!=null?'Edit your rating of ':'Rate ')+otherParty(o,l,me)})
  }
  // The decision dialog keeps the offer id and the counter price the user was shown; Decision reads the live offer.
  function decide(o,status,viaCounter,back){
    const titles={Accepted:viaCounter?'Accept the counter-offer?':'Accept this offer?',Withdrawn:'Withdraw this offer?',Declined:'Decline this offer?'}
    show({type:'decision',oid:o.id,status,viaCounter,counter:o.counter,title:titles[status],back})
  }
  const done={Accepted:'Offer accepted. Phone numbers are now shared.',Declined:'Offer declined',Withdrawn:'Offer withdrawn'}
  function confirm(){
    const {oid,status,viaCounter,counter,back}=modal
    change('decision/'+oid,viaCounter?{status,price:counter}:{status},()=>{
      if(back)show(back)
      else{show();land('#offer-'+oid,'main h1')}
      flash(viaCounter?'Counter-offer accepted. Phone numbers are now shared.':done[status])
    })
  }
  const deciding=modal?.type==='decision'?offers.find(o=>o.id===modal.oid):undefined
  const stale=modal?.type==='decision'&&(!deciding||deciding.status!=='Pending'||!!modal.viaCounter&&deciding.counter!==modal.counter)
  const viewTitle=!loaded?(failed?'Listing unavailable':'Loading listing'):!current?'Listing unavailable':current.title
  const title=!modal?'':modal.type==='view'?viewTitle:modal.type==='account'?(me.phone?'My account':modal.register?'Create an account':'Sign in'):modal.title
  const myOffer=current&&offers.find(o=>o.listing===current.id&&o.sender===me.id&&o.status==='Pending')
  // One navigation: in the header on wider screens, a fixed bottom tab bar on phones (CSS only).
  const nav=<nav aria-label="Main" className="mainNav">{pages.map(p=>{
    const [short,Icon]=tabs[p]
    return <a key={p} href={url(p)} aria-current={page===p?'page':undefined} onClick={()=>{show();if(p==='Offers')setOfferView(allOffers)}}>
      <Icon className="navIcon" aria-hidden="true"/>
      <span className="long">{p}</span><span className="short">{short}</span>
      {p==='Offers'&&waiting>0&&<span className="navCount">{waiting}<span className="srOnly"> {waiting===1?'offer needs':'offers need'} your reply</span></span>}
    </a>})}</nav>
  const buttons=<div className="heroButtons"><button className="btn" onClick={()=>post('produce')}><Plus size={20} aria-hidden="true"/>List produce</button><button className="btn secondary" onClick={()=>post('request')}><ShoppingBasket size={19} aria-hidden="true"/>Post request</button></div>
  const card=(l,showKind,matches)=><Card key={l.id} l={l} saved={saved.includes(l.id)} onSave={()=>toggle(l)} view={()=>view(l)} showKind={showKind} pending={pendingOf(l)} mine={l.owner===me.id} toOffers={()=>toOffers('Received')} matches={matches}/>
  // My listings: how many open listings of the other kind want the same crop, linking to that filtered market.
  const withMatches=l=>{
    const n=matchesFor(l)
    return card(l,true,n?{text:n+' matching '+(l.kind==='produce'?(n===1?'buyer request':'buyer requests'):(n===1?'produce listing':'produce listings')),go:()=>find(l)}:undefined)
  }
  const related=l=><Related l={l} similar={similarTo(l)} openListing={swap} learn={topic=>go('Learn',topic)}/>
  const reviewing=modal?.type==='review'?offers.find(o=>o.id===modal.oid):undefined
  const reviewListing=reviewing&&listings.find(l=>l.id===reviewing.listing)
  const active=mine.filter(open), closed=mine.filter(l=>!open(l))
  const explore=<button className="btn secondary" onClick={()=>go('Marketplace')}>Explore marketplace</button>
  const counterListing=modal?.type==='counter'?listings.find(l=>l.id===modal.o.listing)||{}:null
  return <>
    <a className="skip" href="#content" onClick={e=>{e.preventDefault();document.getElementById('content').focus()}}>Skip to content</a>
    <header><div className="wrap headerInner">
      <a href="#marketplace" className="brand" onClick={()=>{setKind('request');setFilter(defaults)}}><img src="/mark.svg" alt=""/>FarmLink</a>
      {nav}
      <div className="userArea">
        <button className="icon bell" aria-label={unread?'Notifications, new activity':'Notifications'} onClick={()=>{show({type:'notifications',title:'Notifications',seen:me.seen});markSeen()}}><Bell size={22} aria-hidden="true"/>{unread&&<i/>}</button>
        <span className="divider"/>
        <button className="profile" aria-label={me.phone?'My account, '+me.name:'Sign in or create an account'} onClick={()=>show({type:'account'})}>
          <span>{me.name?me.name.split(/\s+/).filter(Boolean).slice(0,2).map(s=>s[0].toUpperCase()):<UserRound size={21} aria-hidden="true"/>}</span>
          <ChevronDown size={16} aria-hidden="true"/>
        </button>
      </div>
    </div></header>
    <main className="wrap" id="content" tabIndex="-1">
      {offline&&loaded&&<div className="offline" role="alert">Unable to refresh the market. <button className="textButton" onClick={refresh}>Try again</button></div>}
      {page==='Marketplace'?<>
        <section className="hero">
          <div className="heroCopy">
            <h1 tabIndex="-1">Find buyers for your harvest.</h1>
            <p>Connect directly with buyers across Nigeria and plan transport upfront.</p>
            {buttons}
          </div>
        </section>
        {loaded&&<StatsStrip list={live}/>}
        {!failed&&<MarketTools {...{filter,setFilter,kind,setKind,market:live}} showFilters={()=>show({type:'filter',title:'More filters'})}/>}
        {!failed&&<CropPicker value={filter.crop} counts={cropCounts} onChange={crop=>setFilter(f=>({...f,crop}))}/>}
        {activeFilters&&!failed&&<ActiveFilters filter={filter} defaults={defaults} count={visible.length} setFilter={setFilter} clear={clearFilters}/>}
      </>:<div className="pageHead"><h1 tabIndex="-1">{page}</h1>{page==='My listings'&&buttons}</div>}
      {failed?<div role="alert"><Empty icon={<WifiOff aria-hidden="true"/>} heading="Unable to reach FarmLink" text={loadError||'Check your connection and try again.'}><button className="btn secondary" onClick={refresh}><RefreshCw size={18} aria-hidden="true"/>Try again</button></Empty></div>:
       page==='Learn'?<Learn topic={topic} demo={!!data.demo} browse={pick}/>:
       page==='Prices'?(loaded?<Prices listings={listings.filter(l=>!l.hidden)} me={me} hideSamples={filter.live} setHideSamples={v=>setFilter(f=>({...f,live:v}))} demo={!!data.demo} pick={pick}/>:<Skeletons count={2}/>):
       page==='Offers'?(loaded?<Offers data={data} view={{...offerView,tab:offerView.tab||defaultTab(offers,listings,me)}} setView={setOfferView} decide={decide} counter={o=>show({type:'counter',o,title:o.counter!=null?'Counter again':'Counter this offer'})} explore={()=>go('Marketplace')} openListing={view} rate={rate}/>:<Skeletons count={2}/>):
       !loaded?<Skeletons/>:
       page==='My listings'?(mine.length?<>
         <section className="listSection" aria-labelledby="active-heading">
           <h2 id="active-heading">Active <span>{active.length}</span></h2>
           {active.length?<div className="grid">{active.map(withMatches)}</div>:<p className="emptyLine">Nothing is live right now. Post a new listing, or open a closed one below and choose Post again.</p>}
         </section>
         {closed.length>0&&<section className="listSection" aria-labelledby="ended-heading">
           <h2 id="ended-heading">Closed and expired <span>{closed.length}</span></h2>
           <div className="grid">{closed.map(l=>card(l,true))}</div>
         </section>}
       </>:<Empty icon={<Sprout aria-hidden="true"/>} heading="No listings yet" text="List your harvest or post a buyer request.">{explore}</Empty>):
       visible.length?<section aria-labelledby="grid-heading"><h2 id="grid-heading" className="srOnly">{page==='Saved'?'Saved listings':kind==='request'?'Buyer requests':'Available produce'}</h2><div className="grid" id="listing-grid">{visible.slice(0,limit).map(l=>card(l,page!=='Marketplace'))}</div><ShowMore shown={Math.min(limit,visible.length)} total={visible.length} more={more}/></section>:
       page==='Saved'?<Empty icon={<Bookmark aria-hidden="true"/>} heading="No saved listings yet" text="Use the bookmark on a listing to keep it here.">{explore}</Empty>:
       <Empty icon={<Search aria-hidden="true"/>} heading={filter.crop&&!filter.term?'No '+(kind==='request'?'buyer requests':'produce listings')+' for '+crops[filter.crop]+' yet':'No matching listings'} text={filter.crop&&!filter.term?'Post one yourself, or check the other tab.':'Try a different search or post what you need.'}>{activeFilters?<button className="btn secondary" onClick={clearFilters}>Clear filters</button>:<button className="btn secondary" onClick={()=>post(kind)}>{kind==='request'?'Post a buyer request':'List your produce'}</button>}</Empty>}
      {page==='Marketplace'&&loaded&&data.more&&<p className="moreNote">FarmLink loads the newest 500 open listings. Older ones are not shown, and search and filters only look through these 500.</p>}
      <footer><span>FarmLink · Nigeria</span>{data.demo&&<small>Sample listings use illustrative prices and photos.</small>}<button onClick={()=>show({type:'help',title:'How FarmLink works'})} className="textButton">How it works</button></footer>
    </main>
    {modal&&<Modal key={modal.type+(modal.id??'')} title={title} close={()=>modal.back?show(modal.back):dismiss()}>
      {modal.type==='filter'&&<MoreFilters filter={filter} apply={f=>{setFilter(f);show()}}/>}
      {modal.type==='account'&&<Account me={me} busy={busy} reason={modal.back?'Sign in to publish or make an offer.':''}
        register={!!modal.register} setRegister={r=>{setError('');setModal(m=>({...m,register:r}))}}
        logout={()=>change('account/logout',{},()=>{setOfferView(allOffers);go('Marketplace');flash('Signed out')})}
        sign={(action,b,fail)=>change('account/'+action,b,()=>{setOfferView(allOffers);show(modal.back||null);flash(action==='register'?'Account created':'Signed in')},fail)}
        profile={(name,fail)=>change('account/profile',{name},()=>flash('Name updated'),fail)}
        password={(b,reset,fail)=>change('account/password',b,()=>{reset();flash('Password changed')},fail)}/>}
      {modal.type==='listing'&&<ListingForm kind={modal.kind} draft={modal.draft} edit={modal.mode==='edit'} locked={modal.mode==='edit'&&relied(offers,modal.id)} exclude={modal.id} listings={pool(false)} samples={pool(true).filter(l=>l.demo)} busy={busy} submit={submit}/>}
      {modal.type==='view'&&(!loaded?(failed?<LoadFailed retry={refresh}/>:<ListingLoading/>):!current?<Unavailable browse={()=>go('Marketplace')}/>:
        current.owner===me.id?<OwnerView l={current} pending={pendingOf(current)} flash={flash}
          edit={()=>show({type:'listing',mode:'edit',id:current.id,kind:current.kind,draft:editable(current),title:'Edit listing',back:{type:'view',id:current.id}})}
          repost={()=>show({type:'listing',kind:current.kind,draft:{...editable(current),qty:current.qty>0?current.qty:'',deadline:day(7)},title:'Post again',back:{type:'view',id:current.id}})}
          find={()=>find(current)} offers={()=>toOffers('Received')} related={related(current)}
          close={()=>show({type:'close',title:'Close this listing?',id:current.id,back:{type:'view',id:current.id}})}/>:
        <BuyerView l={current} pending={pendingOf(current)} flash={flash} reported={reported.includes(current.id)} related={related(current)} report={()=>show({type:'report',title:'Report listing',id:current.id,back:{type:'view',id:current.id}})}>
          {!open(current)?<div className="stack pendingNote">
             <p>{{Filled:'This listing is filled.',Closed:'This listing is closed.',Expired:'This listing has expired.'}[ended(current)]}{myOffer&&<> Your offer of {kg(myOffer.qty)} at {money(myOffer.price)}/kg is still open.</>}</p>
             {myOffer&&<button className="btn secondary" onClick={()=>decide(myOffer,'Withdrawn',false,{type:'view',id:current.id})}>Withdraw offer</button>}
           </div>:
           myOffer?<div className="stack pendingNote">
             <p>{myOffer.counter!=null?<>{current.name} sent you a counter-offer of <b>{money(myOffer.counter)}/kg</b>.</>:<>You have an offer pending for this listing: {kg(myOffer.qty)} at {money(myOffer.price)}/kg.</>}</p>
             <button className="btn" onClick={()=>toOffers('Sent',myOffer.id)}>{myOffer.counter!=null?'Reply to counter-offer':'View offers'}</button>
           </div>:
           current.hidden?null:
           <OfferForm l={current} draft={modal.draft} busy={busy} submit={submit} listings={pool(current.demo)}/>}
        </BuyerView>)}
      {modal.type==='close'&&<div className="stack"><p>This will remove the listing from the market and close pending offers.</p><div className="actions"><button className="btn secondary" onClick={()=>show(modal.back)}>Keep listing</button><button className="btn danger" aria-busy={busy||undefined} onClick={()=>change('close/'+modal.id,{},()=>{show({type:'view',id:modal.id});flash('Listing closed')})}>Close listing</button></div></div>}
      {modal.type==='report'&&<ReportForm busy={busy} cancel={()=>show(modal.back)} submit={b=>change('report/'+modal.id,b,()=>{show(modal.back);flash('Thanks. Your report has been sent.')})}/>}
      {modal.type==='counter'&&<CounterForm o={offers.find(o=>o.id===modal.o.id)||modal.o} l={counterListing} listings={pool(counterListing.demo).filter(l=>l.owner!==modal.o.sender)} busy={busy} cancel={()=>show()} submit={price=>change('decision/'+modal.o.id,{status:'Countered',price},()=>{show();land('#offer-'+modal.o.id,'main h1');flash('Counter-offer sent')})}/>}
      {modal.type==='review'&&(!reviewing||!reviewListing?<p className="hint">This deal is no longer available to rate.</p>:
        <ReviewForm other={otherParty(reviewing,reviewListing,me)} rated={reviewing.rated} ratedComment={reviewing.ratedComment} busy={busy} cancel={()=>show()}
          deal={kg(reviewing.qty)+' of '+reviewListing.title+' at '+money(reviewing.price)+'/kg.'}
          submit={b=>change('review/'+reviewing.id,b,()=>{show();land('#offer-'+reviewing.id,'main h1');flash(reviewing.rated!=null?'Rating updated':'Thanks. Your rating was saved.')})}/>)}
      {modal.type==='decision'&&<Decision {...modal} o={deciding} l={listings.find(l=>l.id===deciding?.listing)} busy={busy} confirm={confirm}
        cancel={()=>show(modal.back||null)} review={counter=>{setError('');setModal({...modal,counter})}}/>}
      {modal.type==='notifications'&&<Notifications offers={offers} listings={listings} me={me} seen={modal.seen} select={o=>toOffers(o.sender===me.id?'Sent':'Received',o.id)} help={()=>show({type:'help',title:'How FarmLink works'})}/>}
      {modal.type==='help'&&<div className="stack"><h3>1. Find a match</h3><p>Browse buyer requests or available produce. Filter by crop, location and transport. You can also post your own listing.</p><h3>2. Check the numbers</h3><p>Buyer pickup means the buyer arranges collection. For seller delivery, enter your own transport cost to see how much you would keep.</p><h3>3. Agree before dispatch</h3><p>Make an offer, or counter one you receive. Accepting an offer shares phone numbers. Confirm the other party, payment and collection directly. FarmLink does not handle payments or guarantee a sale.</p>{data.demo&&<p className="hint">Sample listings are for practice. Choose Filters → Hide sample listings to see only user posts.</p>}</div>}
      {error&&!stale&&<p className="error" role="alert">{error}</p>}
      <Toast toast={toast}/>
    </Modal>}
    {!modal&&<Toast toast={toast}/>}
  </>
}
createRoot(document.getElementById('root')).render(<App/>)

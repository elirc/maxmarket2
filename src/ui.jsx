import React, { useEffect, useId, useRef, useState } from 'react'
import { ArrowRight, ArrowUpRight, Bookmark, CalendarDays, ChevronDown, CircleAlert, Clock3, Flame, MapPin, Package, Search, ShieldAlert, SlidersHorizontal, Sprout, TrendingUp, Truck, UsersRound, X } from './icons'
import { crops, states, transport, proceeds, cropArt } from '../shared.js'
import { money, kg, plural, open, daysLeft, ended, whole, checkWhole } from './lib'
import { TrustLine } from './trust'

export { money, kg, open, daysLeft } from './lib'
export const date = str => new Date(str+'T12:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short'})
export const when = l => ended(l) || (daysLeft(l)===0 ? 'Ends today' : daysLeft(l)===1 ? '1 day left' : daysLeft(l)+' days left')
export const image = l => cropArt(l.crop)
// Server caps (API v1.3 round 3): price per kg and quantity.
export const PRICE_MAX = 100000, QTY_MAX = 1000000
// The server's own wording for the caps (API round 4).
export const PRICE_OVER = 'Enter a price up to ₦100,000 per kg.', QTY_OVER = 'Enter a quantity up to 1,000,000 kg.'
export const defaults = {term:'',state:'',crop:'',method:'',urgent:false,minQty:'',minPrice:'',maxPrice:'',sort:'Newest first',live:false}

// Focus goes to [data-autofocus] (first field of a form dialog) or the heading, and back to the opener on close
// (or the page heading when the opener is gone). Only a press that starts and ends on the backdrop closes it,
// so a text selection dragged out of the dialog keeps the draft.
export function Modal({children, close, title, wide}) {
  const dialog = useRef()
  const down = useRef(false)
  const [scrolled,setScrolled] = useState(false)
  const id = useId()
  useEffect(()=>{
    const node = dialog.current
    const before = document.activeElement
    node.showModal()
    ;(node.querySelector('[data-autofocus]') || node.querySelector('h2'))?.focus()
    document.body.style.overflow = 'hidden'
    return ()=>{
      document.body.style.overflow = ''
      node.close()
      if (document.querySelector('dialog[open]')) return
      ;(before?.isConnected && before!==document.body ? before : document.querySelector('main h1'))?.focus({preventScroll:true})
    }
  },[])
  return <dialog ref={dialog} aria-labelledby={id} className={(wide?'wide':'')+(scrolled?' scrolled':'')} onScroll={e=>setScrolled(e.currentTarget.scrollTop>2)}
    onCancel={e=>{e.preventDefault();close()}} onPointerDown={e=>{down.current=e.target===dialog.current}}
    onClick={e=>{if(down.current&&e.target===dialog.current)close();down.current=false}}>
    <div className="modalBody">
      <div className="modalHead"><h2 id={id} tabIndex="-1">{title}</h2><button aria-label="Close" className="icon" onClick={close}><X/></button></div>
      {children}
    </div>
  </dialog>
}

// The live region is mounted empty and filled a moment later, so screen readers announce it even when
// it appears together with a new dialog. A modal dialog makes the page inert, so App renders one inside it.
export function Toast({toast}) {
  const [text,setText] = useState('')
  useEffect(()=>{
    setText('')
    if (!toast) return
    const t = setTimeout(()=>setText(toast.text),80)
    return ()=>clearTimeout(t)
  },[toast?.id])
  return <div className="toastSlot" role="status" aria-live="polite">{text&&<div className="toast">{text}</div>}</div>
}

export const Empty = ({icon,heading,text,children,small}) => <section className={'empty'+(small?' small':'')}>{icon}<h2>{heading}</h2>{text&&<p>{text}</p>}{children}</section>

// A labelled form field with its hint and error linked through aria-describedby.
export function Field({label, error, hint, children, className=''}) {
  const id = useId()
  const child = React.Children.only(children)
  const described = [hint&&id+'-hint', error&&id+'-error'].filter(Boolean).join(' ') || undefined
  return <div className={'field '+className}>
    <label htmlFor={id}>{label}</label>
    {React.cloneElement(child,{id, 'aria-invalid':error?true:undefined, 'aria-describedby':described})}
    {hint&&<small id={id+'-hint'}>{hint}</small>}
    {error&&<span className="fieldError" id={id+'-error'}><CircleAlert size={15} aria-hidden="true"/>{error}</span>}
  </div>
}

// Form state helper: validate on submit, focus the first problem, clear a field's error as it is edited.
export function useErrors() {
  const [errors,setErrors] = useState({})
  return {
    errors,
    clear: e => e.target.name && errors[e.target.name] && setErrors(({[e.target.name]:_, ...rest})=>rest),
    check(form, found) {
      const list = Object.entries(found).filter(([,msg])=>msg)
      setErrors(Object.fromEntries(list))
      if (list.length) {
        const el = form.elements[list[0][0]]
        ;(el?.focus ? el : el?.[0])?.focus()
      }
      return !list.length
    },
    set: setErrors
  }
}

export function Select({icon:Icon,label,options,value,onChange,sort,className=''}) {
  return <label className={(sort?'sort select':'select control')+(className?' '+className:'')}>
    {Icon && <Icon size={18} aria-hidden="true"/>}
    {sort && <span className="muted" aria-hidden="true">Sort by</span>}
    <span aria-hidden="true">{options[value] || label}</span>
    <ChevronDown size={16} aria-hidden="true"/>
    <select aria-label={label} value={value} onChange={e=>onChange(e.target.value)}>
      {!sort && <option value="">{label}</option>}
      {Object.entries(options).map(([key,val])=><option key={key} value={key}>{val}</option>)}
    </select>
  </label>
}
export const choices = values=>Object.fromEntries(values.map(v=>[v,v]))
export function MarketTools({filter,setFilter,kind,setKind,market,showFilters}) {
  const update = key => value => setFilter(f=>({...f,[key]:value}))
  const extra = ['urgent','minQty','minPrice','maxPrice','live'].filter(k=>filter[k]).length
  return <>
    <div className="bar">
      <div className="tabs">
        {Object.entries({request:'Buyer requests',produce:'Available produce'}).map(([key,label])=>
          <button key={key} aria-pressed={key===kind} onClick={()=>setKind(key)}>{label}<span>{market.filter(l=>l.kind===key).length}</span></button>)}
      </div>
      <Select label="Sort by" sort options={choices(['Newest first','Closing soon','Highest price','Lowest price','Largest quantity'])} value={filter.sort} onChange={update('sort')}/>
    </div>
    <div className="tools">
      <div className="control search"><Search size={20} aria-hidden="true"/><span className="searchField"><input aria-label="Search" placeholder=" " type="search" value={filter.term} onChange={e=>update('term')(e.target.value)}/><span className="ph" aria-hidden="true"><span className="long">Search crops, buyers or towns</span><span className="short">Search the market</span></span></span></div>
      {/* Phones hide this select: the crop chips below do the same job. */}
      <Select label="All crops" className="cropSelect" options={crops} icon={Sprout} value={filter.crop} onChange={update('crop')}/>
      <Select label="All states" options={choices(states)} icon={MapPin} value={filter.state} onChange={update('state')}/>
      <Select label="Transport" options={transport} icon={Truck} value={filter.method} onChange={update('method')}/>
      <button className={'control filters '+(extra?'on':'')} onClick={showFilters}><SlidersHorizontal size={18} aria-hidden="true"/>Filters{extra ? ' ('+extra+')':''}</button>
    </div>
  </>
}
export function MoreFilters({filter,apply}) {
  const [f,set]=useState(filter)
  const {errors,clear,check}=useErrors()
  const field=(key,label,placeholder)=><Field label={label} error={errors[key]}>
    <input name={key} inputMode="numeric" autoComplete="off" placeholder={placeholder} value={f[key]} onChange={e=>set({...f,[key]:e.target.value})}/>
  </Field>
  function submit(e) {
    e.preventDefault()
    // An empty maximum means no limit, so a typed maximum must be at least 1.
    // Same caps as the server: ₦100,000/kg and 1,000,000 kg.
    const optional = (key,min,max,over) => f[key]==='' ? undefined : checkWhole(f[key],{min,max,over})
    const found = {minPrice:optional('minPrice',0,PRICE_MAX,PRICE_OVER), maxPrice:optional('maxPrice',1,PRICE_MAX,PRICE_OVER), minQty:optional('minQty',0,QTY_MAX,QTY_OVER)}
    if (!found.minPrice && !found.maxPrice && f.maxPrice!=='' && whole(f.maxPrice)<whole(f.minPrice||0)) found.maxPrice='Maximum must be at least the minimum price.'
    if (check(e.target,found)) apply(f)
  }
  return <form noValidate onSubmit={submit} onChange={clear}>
    <div className="pair">{field('minPrice','Minimum price (₦/kg)','Any')}{field('maxPrice','Maximum price (₦/kg)','Any')}</div>
    {field('minQty','Minimum quantity (kg)','Any')}
    <label className="inline"><input type="checkbox" checked={f.urgent} onChange={e=>set({...f,urgent:e.target.checked})}/>Closing within 2 days</label>
    <label className="inline"><input type="checkbox" checked={f.live} onChange={e=>set({...f,live:e.target.checked})}/>Hide sample listings</label>
    <div className="actions"><button type="button" className="btn secondary" onClick={()=>apply(defaults)}>Reset all</button><button className="btn">Apply filters</button></div>
  </form>
}
export function filtered(list,f) {
  const sorts = {
    'Newest first':(a,b)=>b.created-a.created,
    'Closing soon':(a,b)=>daysLeft(a)-daysLeft(b),
    'Highest price':(a,b)=>b.price-a.price,
    'Lowest price':(a,b)=>a.price-b.price,
    'Largest quantity':(a,b)=>b.qty-a.qty
  }
  const num = v => whole(v) || 0
  return list.filter(l=>['crop','state','method'].every(k=>!f[k]||l[k]===f[k])
    && (!f.urgent||daysLeft(l)<=2) && (!f.live||!l.demo)
    && l.qty>=num(f.minQty) && l.price>=num(f.minPrice) && (!num(f.maxPrice)||l.price<=num(f.maxPrice))
    && f.term.trim().toLowerCase().split(/\s+/).every(word=>[l.title,crops[l.crop],l.name,l.state,l.town].join(' ').toLowerCase().includes(word))).sort(sorts[f.sort] || sorts['Newest first'])
}

// The title button stretches over the card (::after), so the whole card opens the listing
// while the bookmark, offers badge and matches link stay separate buttons above it.
// A listing under review (hidden:1) can't be saved again, only unsaved.
export function Card({l,saved,onSave,view,showKind,pending=0,mine,toOffers,matches}) {
  const status = ended(l)
  return <article className={'card'+(status?' ended':'')}>
    <div className="photo">
      <img src={image(l)} alt="" loading="lazy"/>
      {l.hidden&&!status?<span className="badge review"><ShieldAlert size={14} aria-hidden="true"/>Under review</span>
        :status?<span className="badge closed">{status}</span>:daysLeft(l)<=2?<span className="badge urgent"><Flame size={14} fill="currentColor" aria-hidden="true"/>Urgent</span>:null}
      {!mine&&(!l.hidden||saved)&&<button className={'save icon '+(saved?'saved':'')} aria-label={'Save '+l.title} aria-pressed={saved} onClick={onSave}><Bookmark size={19} fill={saved?'currentColor':'none'} aria-hidden="true"/></button>}
    </div>
    <div className="cardBody">
      {showKind&&<small className="kindLine">{l.kind==='request'?'Buyer request':'Available produce'}{mine&&l.updated?' · Edited':''}</small>}
      <div className="titlePrice">
        <h3><button onClick={view}>{l.title}</button></h3>
        <b>{money(l.price)}<span>/kg</span></b>
      </div>
      <div className="location"><MapPin aria-hidden="true"/>{l.town}, {l.state}</div>
      {!mine&&(l.demo?<div className="owner sample">Sample listing</div>
        :l.name&&<div className="owner"><span className="ownerName">{l.name}</span><TrustLine s={l}/></div>)}
      <div className="stats"><span><Package aria-hidden="true"/>{kg(l.qty)}</span><i/><span><Clock3 aria-hidden="true"/>{when(l)}</span></div>
      {matches&&<button className="matches" onClick={matches.go}>{matches.text}<ArrowRight size={16} aria-hidden="true"/></button>}
      <div className="cardBottom">
        <span className={'transport '+l.method}><Truck size={16} aria-hidden="true"/>{transport[l.method]}</span>
        {mine&&pending>0&&!status?<button className="offersBadge" onClick={toOffers} aria-label={plural(pending,'pending offer')+' on '+l.title+'. View offers'}>{plural(pending,'offer')}</button>
        :pending>0&&!status?<span className="proof"><UsersRound size={15} aria-hidden="true"/>{plural(pending,'offer')} so far</span>
        :<ArrowUpRight size={20} aria-hidden="true"/>}
      </div>
    </div>
  </article>
}

export const Skeletons = ({count=8}) => <>
  <p className="srOnly" role="status">Loading listings…</p>
  <section className="grid" aria-hidden="true">{Array.from({length:count},(_,i)=><div className="card skeleton" key={i}>
    <div className="photo"/>
    <div className="cardBody"><i style={{width:'68%'}}/><i style={{width:'44%'}}/><i style={{width:'58%'}}/><i className="pill"/></div>
  </div>)}</section>
</>

// In the detail dialog the title is the dialog heading, so the summary leads with the kind and status instead.
export function ListingSummary({l}) {
  const status = ended(l)
  return <div className="summary">
    <img src={image(l)} alt=""/>
    <div><small className="kindLine">{l.kind==='request'?'Buyer request':'Available produce'}{status?' · '+status:''}</small>
      <p>{l.name} · {l.town}, {l.state}</p>
      <span>{kg(l.qty)} · {money(l.price)}/kg</span>
    </div>
  </div>
}
export function Earnings({qty,price,method,cost}) {
  const {net,gross,shipping}=proceeds(whole(qty)||0,whole(price)||0,method,whole(cost)||0)
  return <div className={'earnings '+(net<=0?'loss':'')} aria-live="polite">
    <div>Sale value <strong>{money(gross)}</strong></div>
    <div>Seller transport <strong>− {money(shipping)}</strong></div>
    <div>After transport <strong>{net<0?'− '+money(-net):money(net)}</strong></div>
    {net<=0 && <small>Transport would use up the entire sale value.</small>}
  </div>
}
export function Details({l}) {
  return <>
    <ListingSummary l={l}/>
    <div className="details">
      <span><CalendarDays size={18} aria-hidden="true"/>{l.kind==='request'?'Needed':'Sell'} by {date(l.deadline)}</span>
      {open(l)&&<span className={daysLeft(l)<=2?'soon':''}>{daysLeft(l)<=2?<Flame size={16} fill="currentColor" aria-hidden="true"/>:<Clock3 size={18} aria-hidden="true"/>}{when(l)}</span>}
      <span><Truck size={18} aria-hidden="true"/>{transport[l.method]}</span>
    </div>
    {l.notes && <p className="notes">{l.notes}</p>}
    {l.demo===1&&<p className="hint">Sample listing · Offers here are for practice. No one will be contacted.</p>}
  </>
}

export function PriceGuide({guide, others}) {
  if (!guide) return null
  const {kind,count,min,max,median,crop} = guide
  const range = min===max ? money(min) : money(min)+'–'+money(max)
  const who = kind==='request' ? (others?'Other buyers are paying':'Buyers are paying') : (others?'Other sellers are asking':'Sellers are asking')
  // One listing is not "what buyers are paying": name it as a single data point.
  if (count===1) return <p className="guide"><TrendingUp size={18} aria-hidden="true"/><span>{others?'1 other ':'1 '}{kind==='request'?'open buyer request':'listing for sale'} for {crop} at <b>{range}/kg</b>{guide.sample&&' · sample listing'}</span></p>
  return <p className="guide"><TrendingUp size={18} aria-hidden="true"/><span>{who} <b>{range}/kg</b> for {crop} ({kind==='request'?plural(count,'open request'):plural(count,'listing')}){count>2&&<> · median <b>{money(median)}</b></>}{guide.sample&&' · from sample listings'}</span></p>
}

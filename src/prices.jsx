import React, { useId, useMemo, useState } from 'react'
import ArrowRight from 'lucide-react/dist/esm/icons/arrow-right.js'
import ChevronDown from 'lucide-react/dist/esm/icons/chevron-down.js'
import Info from 'lucide-react/dist/esm/icons/info.js'
import MapPin from 'lucide-react/dist/esm/icons/map-pin.js'
import Scale from 'lucide-react/dist/esm/icons/scale.js'
import ShoppingBasket from 'lucide-react/dist/esm/icons/shopping-basket.js'
import Sprout from 'lucide-react/dist/esm/icons/sprout.js'
import TrendingUp from 'lucide-react/dist/esm/icons/trending-up.js'
import { crops, cropArt } from '../shared.js'
import { money, kg, open, plural, priceGuide, sane } from './lib'
import './pages.css'

const sorts = {activity:'Most activity', crop:'Crop name', buy:'Highest buyer price', sell:'Highest seller price'}
const FEW = 3

// One side of the market (buyer requests or available produce) for a crop. Prices far from the
// middle are left out by sane() (as in the forms' price guide), and every figure here (range, median,
// count, kg, samples) uses only the listings that remain, so one odd listing cannot skew the page.
function side(list, crop, kind) {
  const all = list.filter(l=>l.crop===crop && l.kind===kind && open(l))
  const guide = priceGuide(all, crop, kind)
  if (!guide) return null
  const kept = sane(all.map(l=>l.price).sort((a,b)=>a-b))
  const used = all.filter(l=>l.price>=kept[0] && l.price<=kept[kept.length-1])
  const samples = used.filter(l=>l.demo).length
  const qtys = used.map(l=>l.qty).sort((a,b)=>a-b)
  return {...guide, kg:used.reduce((t,l)=>t+l.qty,0), typicalQty:qtys[qtys.length>>1], samples, allSamples:samples===used.length, dropped:all.length-used.length, few:used.length<FEW}
}
function summarise(list, crop) {
  const buy = side(list,crop,'request'), sell = side(list,crop,'produce')
  const gap = buy && sell ? sell.median-buy.median : null
  return {crop, buy, sell, gap, pct:gap==null?null:Math.round(gap/buy.median*100), activity:(buy?.count||0)+(sell?.count||0)}
}
const byName = (a,b)=>crops[a.crop].localeCompare(crops[b.crop])
const order = {
  activity:(a,b)=>b.activity-a.activity || byName(a,b),
  crop:byName,
  buy:(a,b)=>(b.buy?.median??-1)-(a.buy?.median??-1) || byName(a,b),
  sell:(a,b)=>(b.sell?.median??-1)-(a.sell?.median??-1) || byName(a,b)
}
const range = s => s.min===s.max ? money(s.min) : money(s.min)+'–'+money(s.max)
const sampleTag = s => s?.samples ? <span className="pricesSample">{s.allSamples?'Sample':'Incl. samples'}</span> : null
const merge = (...sides) => { const xs = sides.filter(Boolean); return {samples:xs.reduce((t,x)=>t+x.samples,0), allSamples:xs.every(x=>x.allSamples)} }
const fewTag = s => s?.few ? <span className="pricesFew">Few listings</span> : null

export function Prices({listings, me, hideSamples, setHideSamples, demo, pick}) {
  const [sort,setSort] = useState('activity')
  const [state,setState] = useState('')
  const [expanded,setExpanded] = useState(()=>new Set())
  const [openRows,setOpenRows] = useState(()=>new Set())
  const canSwitch = !!demo && typeof setHideSamples==='function'
  const pool = useMemo(()=>listings.filter(l=>open(l) && (!hideSamples || !l.demo)),[listings,hideSamples])
  const stateCounts = useMemo(()=>{
    const counts = {}
    for (const l of pool) counts[l.state] = (counts[l.state]||0)+1
    return Object.entries(counts).sort(([a],[b])=>a.localeCompare(b))
  },[pool])
  const place = state && stateCounts.some(([s])=>s===state) ? state : ''
  const scoped = place ? pool.filter(l=>l.state===place) : pool
  const rows = Object.keys(crops).map(c=>summarise(scoped,c))
  const live = rows.filter(r=>r.activity).sort(order[sort])
  const quiet = rows.filter(r=>!r.activity).sort(byName)
  const samples = live.reduce((t,r)=>t+(r.buy?.samples||0)+(r.sell?.samples||0),0)
  const dropped = live.reduce((t,r)=>t+(r.buy?.dropped||0)+(r.sell?.dropped||0),0)
  const own = scoped.filter(l=>l.owner===me?.id).length
  const flip = set => c => set(s=>{const n=new Set(s); n.has(c)?n.delete(c):n.add(c); return n})
  const statesOf = c => {
    const here = pool.filter(l=>l.crop===c)
    return [...new Set(here.map(l=>l.state))].sort().map(st=>{
      const list = here.filter(l=>l.state===st)
      return {state:st, buy:side(list,c,'request'), sell:side(list,c,'produce')}
    })
  }
  const ui = {expanded, toggle:flip(setExpanded), statesOf, pick, place}
  const sortLabel = sorts[sort], stateLabel = place || 'All states'

  return <div className="prices">
    <p className="pricesIntro">What buyers are offering and sellers are asking per kilogram, from the open listings on FarmLink right now.</p>

    <div className="pricesBar">
      <label className="pricesSelect"><MapPin size={18} aria-hidden="true"/><span aria-hidden="true">{stateLabel}</span><ChevronDown size={16} aria-hidden="true"/>
        <select aria-label="State" value={place} onChange={e=>setState(e.target.value)}>
          <option value="">All states</option>
          {stateCounts.map(([s,n])=><option key={s} value={s}>{s} ({n})</option>)}
        </select>
      </label>
      <label className="pricesSelect"><span className="muted pricesSortLabel" aria-hidden="true">Sort by</span><span aria-hidden="true">{sortLabel}</span><ChevronDown size={16} aria-hidden="true"/>
        <select aria-label="Sort by" value={sort} onChange={e=>setSort(e.target.value)}>
          {Object.entries(sorts).map(([k,v])=><option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      {canSwitch&&<label className="pricesSwitch"><input type="checkbox" role="switch" checked={!!hideSamples} onChange={e=>setHideSamples(e.target.checked)}/><span className="pricesSwitchTrack" aria-hidden="true"/>Real listings only</label>}
      <p className="srOnly" role="status">{live.length?plural(live.length,'crop')+' with open listings'+(place?' in '+place:''):'No open listings'+(place?' in '+place:'')}</p>
    </div>

    <p className="pricesCaveat"><Info size={18} aria-hidden="true"/><span>These are <b>asking and offer prices in open listings</b>, not completed sales. They change as listings open and close, and do not include transport or other costs.{dropped>0&&<> {plural(dropped,'listing')} with an unusually high or low price {dropped===1?'is':'are'} left out.</>}{samples>0&&<> {plural(samples,'sample listing')} with illustrative prices {samples===1?'is':'are'} included and marked <span className="pricesSample">Sample</span>.{canSwitch?' Switch on Real listings only to leave them out.':' To leave them out, choose Filters → Hide sample listings on the Marketplace.'}</>}{own>0&&<> Your own {own===1?'listing is':'listings are'} included.</>}</span></p>

    {live.length>0?<>
      <Headline rows={live} place={place}/>
      <h2 className="srOnly">Prices by crop</h2>
      <PriceTable rows={live} sort={sort} setSort={setSort} {...ui}/>
      <ul className="pricesList">{live.map(r=><PriceRow key={r.crop} r={r} open={openRows.has(r.crop)} flip={()=>flip(setOpenRows)(r.crop)} {...ui}/>)}</ul>
    </>:<div className="empty small pricesEmpty"><Scale aria-hidden="true"/>{hideSamples&&listings.some(l=>l.demo&&open(l))?<><h2>No real listings{place?' in '+place:''} yet</h2><p>Only sample listings are open right now. Switch off Real listings only to see their illustrative prices.</p></>:<><h2>No open listings{place?' in '+place:''}</h2><p>Prices appear here as buyers and sellers post listings.</p></>}{place&&<button className="btn secondary" onClick={()=>setState('')}>Show all states</button>}</div>}

    {quiet.length>0&&<section className="pricesQuiet" aria-labelledby="prices-quiet">
      <h2 id="prices-quiet">No open listings{place?' in '+place:''} yet</h2>
      <ul>{quiet.map(r=><li key={r.crop}><button className="pricesChip" onClick={()=>pick(r.crop,'request')}><img src={cropArt(r.crop)} alt=""/>{crops[r.crop]}</button></li>)}</ul>
      <p className="learnFine">Choose a crop to open the marketplace for it, where you can post the first listing.</p>
    </section>}
  </div>
}

// Headline cards only name a crop when it has at least two listings on that side, and rank by the
// number of listings (then the typical listing size), so one very large or odd listing cannot own a card.
function Headline({rows, place}) {
  const requested = rows.filter(r=>r.buy), offered = rows.filter(r=>r.sell)
  const rankBy = key => (a,b)=>(b[key].count-a[key].count) || (b[key].typicalQty-a[key].typicalQty) || byName(a,b)
  const cards = []
  const requests = requested.reduce((t,r)=>t+r.buy.count,0), produce = offered.reduce((t,r)=>t+r.sell.count,0)
  cards.push(<div key="all" className="pricesStat"><small><TrendingUp aria-hidden="true"/>Open listings{place?' in '+place:''}</small><strong>{plural(requests+produce,'listing')}</strong><span>{plural(requests,'buyer request')} and {plural(produce,'produce listing')} across {plural(rows.length,'crop')}</span></div>)
  const wanted = requested.filter(r=>r.buy.count>=2).sort(rankBy('buy'))
  if (requested.length>=2 && wanted.length) {
    const r = wanted[0]
    cards.push(<div key="req" className="pricesStat"><small><ShoppingBasket aria-hidden="true"/>Most requested</small><strong>{crops[r.crop]}</strong><span>{plural(r.buy.count,'open request')}, {kg(r.buy.kg)} wanted in all</span></div>)
  }
  const onOffer = offered.filter(r=>r.sell.count>=2).sort(rankBy('sell'))
  if (offered.length>=2 && onOffer.length) {
    const r = onOffer[0]
    cards.push(<div key="sell" className="pricesStat"><small><Sprout aria-hidden="true"/>Most on offer</small><strong>{crops[r.crop]}</strong><span>{plural(r.sell.count,'produce listing')}, {kg(r.sell.kg)} for sale in all</span></div>)
  }
  const both = rows.filter(r=>r.gap!=null && r.buy.count>=2 && r.sell.count>=2)
  if (both.length) {
    const r = both.reduce((a,b)=>Math.abs(b.pct)>Math.abs(a.pct)?b:a)
    cards.push(<div key="gap" className="pricesStat"><small><Scale aria-hidden="true"/>{both.length>1?'Widest price gap':'Price gap'}</small><strong>{crops[r.crop]}</strong><span>{gapText(r)}</span></div>)
  }
  return <div className="pricesStats">{cards}</div>
}

function gapText(r, short) {
  if (r.gap==null) return short ? '—' : ''
  if (r.gap===0) return 'Medians match'
  const more = money(Math.abs(r.gap))+'/kg'
  if (short) return (r.gap>0?'Sellers ask ':'Buyers offer ')+more+' more'
  return r.gap>0 ? 'Sellers ask '+more+' more than buyers pay ('+Math.abs(r.pct)+'%), comparing medians'
    : 'Buyers offer '+more+' more than sellers ask ('+Math.abs(r.pct)+'%), comparing medians'
}

function Side({s, kind, crop, pick}) {
  if (!s) return <span className="pricesNone">{kind==='request'?'No open requests':'No produce listed'}</span>
  return <div className="pricesSide">
    <span className="pricesMedian">{money(s.median)}<small>/kg</small>{sampleTag(s)}{fewTag(s)}</span>
    <span className="pricesRange">{s.count>1?range(s):'One listing'} · {kg(s.kg)} {kind==='request'?'wanted':'for sale'}</span>
    <button className="textButton pricesLink" onClick={()=>pick(crop,kind)}>{kind==='request'?'See '+plural(s.count,'request'):'See '+plural(s.count,'listing')}<ArrowRight size={15} aria-hidden="true"/></button>
  </div>
}

function StateList({rows, compact}) {
  const noun = (s, kind) => s.count+' '+(kind==='request'?(s.count===1?'request':'requests'):(s.count===1?'listing':'listings'))
  if (compact) return <table className="pricesStates compact">
    <thead><tr><th scope="col">State</th><th scope="col">Buyers pay</th><th scope="col">Sellers ask</th></tr></thead>
    <tbody>{rows.map(x=><tr key={x.state}><th scope="row">{x.state}{sampleTag(merge(x.buy,x.sell))}</th>
      {[[x.buy,'request'],[x.sell,'produce']].map(([s,kind])=><td key={kind}>{s?<><b>{money(s.median)}</b><small>{noun(s,kind)}</small></>:<span className="pricesNone">—</span>}</td>)}</tr>)}</tbody>
  </table>
  const cell = (s, kind) => s ? <>{money(s.median)}<small> ({s.count} {kind==='request'?(s.count===1?'request':'requests'):(s.count===1?'listing':'listings')})</small>{sampleTag(s)}</> : <span className="pricesNone">—</span>
  return <table className={'pricesStates'+(compact?' compact':'')}>
    <thead><tr><th scope="col">State</th><th scope="col">Buyers pay (median)</th><th scope="col">Sellers ask (median)</th></tr></thead>
    <tbody>{rows.map(x=><tr key={x.state}><th scope="row">{x.state}</th><td>{cell(x.buy,'request')}</td><td>{cell(x.sell,'produce')}</td></tr>)}</tbody>
  </table>
}

function StatesToggle({r, expanded, toggle, statesOf, place, id}) {
  if (place) return null
  const list = statesOf(r.crop)
  if (list.length<2) return <span className="pricesOne"><MapPin size={14} aria-hidden="true"/>{list[0]?.state}</span>
  const on = expanded.has(r.crop)
  return <button className="pricesToggle" aria-expanded={on} aria-controls={on?id:undefined} onClick={()=>toggle(r.crop)}>
    <ChevronDown size={16} aria-hidden="true"/>{on?'Hide states':'By state ('+list.length+')'}
  </button>
}

function PriceTable({rows, sort, setSort, ...ui}) {
  const head = (key, label) => <th scope="col" aria-sort={sort===key?(key==='crop'?'ascending':'descending'):'none'}>
    <button className="pricesSort" onClick={()=>setSort(key)}>{label}<ChevronDown size={14} aria-hidden="true" className={sort===key?'on':''}/></button>
  </th>
  return <div className="pricesTableWrap">
    <table className="pricesTable">
      <caption className="srOnly">Prices per kilogram by crop. Buyer prices come from open buyer requests, seller prices from open produce listings.</caption>
      <thead><tr>{head('crop','Crop')}{head('buy','Buyers are paying')}{head('sell','Sellers are asking')}<th scope="col">Gap (medians)</th></tr></thead>
      {rows.map(r=><Row key={r.crop} r={r} {...ui}/>)}
    </table>
  </div>
}

function Row({r, ...ui}) {
  const id = useId()
  const open = ui.expanded.has(r.crop) && !ui.place
  return <tbody className={open?'open':undefined}>
    <tr>
      <th scope="row"><div className="pricesCrop"><img src={cropArt(r.crop)} alt=""/><span><strong>{crops[r.crop]}</strong><small>{plural(r.activity,'open listing')}</small><StatesToggle r={r} id={id} {...ui}/></span></div></th>
      <td><Side s={r.buy} kind="request" crop={r.crop} pick={ui.pick}/></td>
      <td><Side s={r.sell} kind="produce" crop={r.crop} pick={ui.pick}/></td>
      <td className={'pricesGap'+(r.gap==null?' none':'')}>{gapText(r,true)}</td>
    </tr>
    {open&&<tr className="pricesStatesRow" id={id}><td colSpan="4"><StateList rows={ui.statesOf(r.crop)}/></td></tr>}
  </tbody>
}

// Phones: one compact row per crop that expands to the full detail.
function PriceRow({r, open, flip, ...ui}) {
  const id = useId()
  const short = s => s ? money(s.median) : '—'
  return <li className={'pricesItem'+(open?' open':'')}>
    <h3><button className="pricesItemHead" aria-expanded={open} aria-controls={id} onClick={flip}>
      <img src={cropArt(r.crop)} alt=""/>
      <span className="pricesItemText"><strong>{crops[r.crop]}{sampleTag(merge(r.buy,r.sell))}</strong><small>Buyers {short(r.buy)} · Sellers {short(r.sell)}<span className="srOnly"> per kg</span></small></span>
      <ChevronDown size={20} aria-hidden="true"/>
    </button></h3>
    <div id={id} className="pricesItemBody" hidden={!open}>
      <div className="pricesCardSides">
        <div><small className="pricesLabel">Buyers are paying</small><Side s={r.buy} kind="request" crop={r.crop} pick={ui.pick}/></div>
        <div><small className="pricesLabel">Sellers are asking</small><Side s={r.sell} kind="produce" crop={r.crop} pick={ui.pick}/></div>
      </div>
      {r.gap!=null&&<p className="pricesCardGap"><Scale size={16} aria-hidden="true"/>{gapText(r)}</p>}
      <StatesToggle r={r} id={id+'s'} {...ui}/>
      {ui.expanded.has(r.crop)&&!ui.place&&<div id={id+'s'}><StateList rows={ui.statesOf(r.crop)} compact/></div>}
    </div>
  </li>
}

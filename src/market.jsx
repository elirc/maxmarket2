import React, { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, LayoutGrid, X } from './icons'
import { crops, transport, cropArt } from '../shared.js'
import { money, kg, plural, whole } from './lib'

// Horizontally scrolling crop chips. One Tab stop (roving tabindex); arrow keys, Home and End move between chips,
// Enter or Space toggles the crop filter. It reads and writes the same filter.crop as the "All crops" select.
export function CropPicker({value, onChange, counts}) {
  const row = useRef()
  const keys = ['', ...Object.keys(crops)]
  const current = Math.max(0, keys.indexOf(value))
  // Edge state for the fades and the mouse arrows (keyboard users use the arrow keys instead).
  const [edge,setEdge] = useState({start:true,end:false})
  const measure = () => { const r=row.current; if (r) setEdge({start:r.scrollLeft<=2, end:r.scrollLeft+r.clientWidth>=r.scrollWidth-2}) }
  useEffect(()=>{ measure(); addEventListener('resize',measure); return ()=>removeEventListener('resize',measure) },[])
  const nudge = dir => row.current.scrollBy({left:dir*row.current.clientWidth*.8, behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})
  // Keep the chosen chip visible (it may have been chosen in the select) without scrolling the page itself.
  useEffect(()=>{
    const r = row.current, el = r?.children[current]
    if (!el) return
    // 52px clears the scroll arrows and edge fades on either side.
    if (el.offsetLeft-52 < r.scrollLeft || el.offsetLeft+el.offsetWidth+52 > r.scrollLeft+r.clientWidth)
      r.scrollTo({left:Math.max(0,el.offsetLeft-52), behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})
  },[current])
  function key(e) {
    const buttons = [...row.current.querySelectorAll('button')]
    const i = buttons.indexOf(document.activeElement)
    const next = {ArrowRight:i+1, ArrowLeft:i-1, Home:0, End:buttons.length-1}[e.key]
    if (next==null || i<0) return
    e.preventDefault()
    buttons[(next+buttons.length)%buttons.length].focus()
  }
  return <div className={'cropPicker'+(edge.start?' atStart':'')+(edge.end?' atEnd':'')}>
    <button className="nudge prev" tabIndex="-1" aria-hidden="true" onClick={()=>nudge(-1)}><ChevronLeft size={20}/></button>
    <div className="cropRow" ref={row} role="toolbar" aria-label="Filter by crop" onKeyDown={key} onScroll={measure}>
      {keys.map((k,i)=><button key={k||'all'} tabIndex={i===current?0:-1} aria-pressed={value===k}
        className={k&&!counts[k]?'none':''} onClick={()=>onChange(value===k||!k?'':k)}>
        {k?<img src={cropArt(k)} alt="" loading="lazy" width="32" height="32"/>:<span className="allIcon"><LayoutGrid size={17} aria-hidden="true"/></span>}
        {k?crops[k]:'All crops'}
        {k&&<span className="n">{counts[k]||0}<span className="srOnly"> {counts[k]===1?'listing':'listings'}</span></span>}
      </button>)}
    </div>
    <button className="nudge next" tabIndex="-1" aria-hidden="true" onClick={()=>nudge(1)}><ChevronRight size={20}/></button>
  </div>
}

export function StatsStrip({list}) {
  if (!list.length) return null
  const count = key => new Set(list.map(l=>l[key])).size
  const requests = list.filter(l=>l.kind==='request').length
  return <ul className="statsStrip" aria-label="Market at a glance">
    <li><b>{list.length}</b> open {list.length===1?'listing':'listings'}</li>
    <li><b>{requests}</b> buyer {requests===1?'request':'requests'}</li>
    <li><b>{count('crop')}</b> {count('crop')===1?'crop':'crops'}</li>
    <li><b>{count('state')}</b> {count('state')===1?'state':'states'}</li>
  </ul>
}

// One removable chip per active filter (sort is not a filter).
export function filterChips(f, defaults) {
  const n = v => whole(v)
  const label = {
    term: v=>'“'+v.trim()+'”', crop: v=>crops[v], state: v=>v, method: v=>transport[v],
    urgent: ()=>'Closing within 2 days', minQty: v=>'At least '+kg(n(v)), minPrice: v=>'From '+money(n(v))+'/kg',
    maxPrice: v=>'Up to '+money(n(v))+'/kg', live: ()=>'Hiding sample listings'
  }
  return Object.keys(label).filter(k=>f[k]!==defaults[k] && (k!=='term'||f.term.trim())).map(k=>[k,label[k](f[k])])
}

export function ActiveFilters({filter, defaults, count, setFilter, clear}) {
  const chips = filterChips(filter, defaults)
  const row = useRef(), refocus = useRef(null)
  useEffect(()=>{
    if (refocus.current==null) return
    const buttons = row.current?.querySelectorAll('button')
    buttons?.[Math.min(refocus.current, buttons.length-1)]?.focus()
    refocus.current = null
  })
  return <div className="resultLine">
    <span role="status">{plural(count,'result')}</span>
    {chips.length>0&&<div className="filterChips" ref={row} role="group" aria-label="Active filters">
      {chips.map(([k,text],i)=><button key={k} onClick={()=>{if(chips.length===1)return clear();refocus.current=i;setFilter(f=>({...f,[k]:defaults[k]}))}} aria-label={'Remove filter: '+text}>
        {text}<X size={14} aria-hidden="true"/></button>)}
      <button className="textButton clearAll" onClick={clear}>Clear all</button>
    </div>}
  </div>
}

export function ShowMore({shown, total, more}) {
  if (shown>=total) return total>24 ? <p className="moreLine">Showing all {total} listings</p> : null
  return <div className="moreLine">
    <p>Showing {shown} of {total}</p>
    <button className="btn secondary" onClick={more}>Show {Math.min(24,total-shown)} more</button>
  </div>
}

import React, { useEffect, useId, useMemo, useRef, useState } from 'react'
import ArrowRight from 'lucide-react/dist/esm/icons/arrow-right.js'
import ArrowUp from 'lucide-react/dist/esm/icons/arrow-up.js'
import Ban from 'lucide-react/dist/esm/icons/ban.js'
import BadgeCheck from 'lucide-react/dist/esm/icons/badge-check.js'
import Boxes from 'lucide-react/dist/esm/icons/boxes.js'
import CalendarDays from 'lucide-react/dist/esm/icons/calendar-days.js'
import Calculator from 'lucide-react/dist/esm/icons/calculator.js'
import ChevronDown from 'lucide-react/dist/esm/icons/chevron-down.js'
import ChevronLeft from 'lucide-react/dist/esm/icons/chevron-left.js'
import ChevronRight from 'lucide-react/dist/esm/icons/chevron-right.js'
import Eye from 'lucide-react/dist/esm/icons/eye.js'
import Handshake from 'lucide-react/dist/esm/icons/handshake.js'
import ListChecks from 'lucide-react/dist/esm/icons/list-checks.js'
import Search from 'lucide-react/dist/esm/icons/search.js'
import ShieldCheck from 'lucide-react/dist/esm/icons/shield-check.js'
import ShoppingBasket from 'lucide-react/dist/esm/icons/shopping-basket.js'
import Sprout from 'lucide-react/dist/esm/icons/sprout.js'
import Truck from 'lucide-react/dist/esm/icons/truck.js'
import Warehouse from 'lucide-react/dist/esm/icons/warehouse.js'
import X from 'lucide-react/dist/esm/icons/x.js'
import { crops, cropArt } from '../shared.js'
import { units, unitNote, guides, harvestMonths, calendarNote, gettingStarted, safety, faq, glossary } from './content.js'
import './pages.css'

// #learn/<topic>: a section id, a crop key (opens that crop's guide) or faq-<id> (opens that question).
const sections = [
  {id:'getting-started', label:'Getting started'},
  {id:'safe-trading', label:'Safe trading'},
  {id:'crop-guides', label:'Crop guides'},
  {id:'harvest-calendar', label:'Harvest calendar'},
  {id:'weights-and-measures', label:'Weights and measures'},
  {id:'faq', label:'FAQ'},
  {id:'glossary', label:'Glossary'}
]
const months = ['January','February','March','April','May','June','July','August','September','October','November','December']
const cropKeys = Object.keys(crops)
const href = topic => '#learn/'+topic
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const heroCrops = ['beans','tomatoes','millet','yam','okra','pineapple']
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')

// Runs of months, wrapping round the year: [10,11,12,1,2] → "October to February".
function monthText(list, short=false) {
  if (!list?.length) return ''
  if (list.length===12) return 'All year'
  const set = new Set(list), name = m => short ? months[m-1].slice(0,3) : months[m-1]
  const runs = []
  for (const m of [...set].sort((a,b)=>a-b)) {
    if (set.has(m===1?12:m-1)) continue
    let end = m
    while (set.has(end===12?1:end+1) && (end===12?1:end+1)!==m) end = end===12?1:end+1
    runs.push(end===m ? name(m) : name(m)+(short?'–':' to ')+name(end))
  }
  return runs.join(', ')
}
const about = n => 'about '+(n<10 ? Number(n.toFixed(1)).toLocaleString('en-NG') : Math.round(n).toLocaleString('en-NG'))+' kg'

// Which section a topic lives in, so a deep link or search hit can open it on phones.
const sectionOf = t => !t ? null : crops[t] ? 'crop-guides' : t.startsWith('faq-') ? 'faq' : sections.some(s=>s.id===t) ? t : null
const bare = name => name.replace(/\s*\(.*\)$/,'')
function useNarrow(q='(max-width: 740px)') {
  const [m,setM] = useState(()=>!!window.matchMedia?.(q).matches)
  useEffect(()=>{
    const mq = window.matchMedia?.(q)
    if (!mq) return
    const f = () => setM(mq.matches)
    f(); mq.addEventListener('change', f)
    return ()=>mq.removeEventListener('change', f)
  },[q])
  return m
}

// A guide section. On phones each one folds under its heading (Getting started starts open).
function Section({id, hid, title, narrow, shown, toggle, children}) {
  const open = !narrow || shown.has(id)
  return <section id={'learn-'+id} className={'learnSection'+(narrow?' fold':'')+(open?' open':'')} aria-labelledby={hid}>
    <h2 id={hid} tabIndex="-1">{narrow?<button type="button" className="learnFold" aria-expanded={open} aria-controls={'learn-body-'+id} onClick={()=>toggle(id)}><span>{title}</span><ChevronDown size={22} aria-hidden="true"/></button>:title}</h2>
    <div id={'learn-body-'+id} className="learnBody" hidden={!open}>{children}</div>
  </section>
}

function words(q) { return q.toLowerCase().split(/\s+/).filter(Boolean) }
function hit(text, terms) { const t = text.toLowerCase(); return terms.every(w=>t.includes(w)) }
// Section headings count too, so "storage" finds every guide's storage box.
const guideText = c => [crops[c], ...Object.values(guides[c]).flat(), ...units[c].map(u=>u.name), 'season harvest packaging weights measures', ...parts.map(p=>p[1])].join(' ')

function scrollTo(el, focus, instant) {
  if (!el) return
  el.scrollIntoView({behavior:instant||reduced()?'auto':'smooth', block:'start'})
  if (focus) focus.focus({preventScroll:true})
}

// In-page link that also works when the hash is already the target (a second click scrolls again).
function TopicLink({topic, reveal, className, children, ...rest}) {
  return <a href={href(topic)} className={className} {...rest} onClick={e=>{
    if (e.metaKey||e.ctrlKey||e.shiftKey||e.button) return
    if (location.hash===href(topic)) { e.preventDefault(); reveal(topic) }
  }}>{children}</a>
}

export function Learn({topic, demo, browse}) {
  const [query,setQuery] = useState('')
  const [active,setActive] = useState(null)
  const root = useRef()
  const selected = topic && crops[topic] ? topic : null
  const faqOpen = topic?.startsWith('faq-') ? topic.slice(4) : null
  const narrow = useNarrow()
  const [shown,setShown] = useState(()=>new Set(['getting-started', sectionOf(topic)].filter(Boolean)))
  const toggle = id => setShown(s=>{const n=new Set(s); n.has(id)?n.delete(id):n.add(id); return n})
  const nav = useRef()
  const [edges,setEdges] = useState('')

  // Opens the topic's section first (phones), then scrolls once it has rendered.
  function reveal(t, instant) {
    const sec = sectionOf(t)
    if (sec) setShown(s=>s.has(sec)?s:new Set(s).add(sec))
    requestAnimationFrame(()=>requestAnimationFrame(()=>go(t, instant)))
  }
  function go(t, instant) {
    const node = root.current
    if (!t || !node) return window.scrollTo({top:0, behavior:instant||reduced()?'auto':'smooth'})
    if (crops[t]) return scrollTo(node.querySelector('#learn-guide'), node.querySelector('#learn-guide h3'), instant)
    if (t.startsWith('faq-')) {
      const d = node.querySelector('#learn-faq-'+CSS.escape(t.slice(4)))
      if (d) { d.open = true; return scrollTo(d, d.querySelector('summary'), instant) }
    }
    const section = node.querySelector('#learn-'+CSS.escape(t))
    if (section) return scrollTo(section, section.querySelector('h2 button')||section.querySelector('h2'), instant)
    window.scrollTo(0,0)
  }
  // On arrival (a shared link) jump straight there once the web fonts have settled the layout;
  // later topic changes scroll smoothly after a frame so a newly opened guide has rendered.
  const first = useRef(true)
  useEffect(()=>{
    const arriving = first.current
    first.current = false
    if (arriving && !topic) return
    let live = true, id
    const go = () => { if (live) id = requestAnimationFrame(()=>reveal(topic, arriving)) }
    if (arriving && document.fonts?.ready) document.fonts.ready.then(go); else go()
    return ()=>{ live = false; cancelAnimationFrame(id) }
  },[topic])

  // Highlight the section being read in the section menu: the last one whose top has passed the menu.
  useEffect(()=>{
    let frame = 0
    const check = () => {
      frame = 0
      const line = 130
      let now = null
      for (const s of sections) { const el = document.getElementById('learn-'+s.id); if (el && el.getBoundingClientRect().top<=line) now = s.id }
      setActive(now)
    }
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(check) }
    check()
    window.addEventListener('scroll', onScroll, {passive:true})
    window.addEventListener('resize', onScroll)
    return ()=>{ cancelAnimationFrame(frame); window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll) }
  },[])

  // Keep the current section's chip visible in the sideways-scrolling menu without moving the page,
  // and fade whichever edge has more chips beyond it.
  const edgeCheck = () => {
    const ul = nav.current
    if (!ul) return
    const more = ul.scrollWidth-ul.clientWidth
    setEdges((ul.scrollLeft>4?'l':'')+(more-ul.scrollLeft>4?'r':''))
  }
  useEffect(()=>{
    const ul = nav.current, a = ul?.querySelector('[aria-current]')
    if (ul && a && ul.scrollWidth>ul.clientWidth) {
      const r = a.getBoundingClientRect(), box = ul.getBoundingClientRect()
      const left = ul.scrollLeft+(r.left-box.left)-(box.width-r.width)/2
      ul.scrollTo({left:Math.max(0,left), behavior:reduced()?'auto':'smooth'})
    }
    edgeCheck()
  },[active, narrow])
  useEffect(()=>{ window.addEventListener('resize', edgeCheck); return ()=>window.removeEventListener('resize', edgeCheck) },[])

  const terms = words(query)
  const results = useMemo(()=>terms.length ? {
    crops: cropKeys.filter(c=>hit(guideText(c),terms)),
    faq: faq.filter(f=>hit(f.q+' '+f.a,terms)),
    glossary: glossary.filter(g=>hit(g.term+' '+g.def,terms))
  } : null,[query])
  const total = results ? results.crops.length+results.faq.length+results.glossary.length : 0

  return <div className="learn" ref={root}>
    <div className="learnHero">
    <div className="learnHeroText">
    <p className="learnIntro">Practical guidance for selling and buying crops on FarmLink: how the marketplace works, how to trade safely, and how to grade, store, pack and move each crop.</p>

    <div className="learnSearch">
      <div className="control learnSearchBox">
        <Search size={20} aria-hidden="true"/>
        <input type="search" aria-label="Search the guides" placeholder="Search guides, questions and terms" value={query} onChange={e=>setQuery(e.target.value)}/>
        {query&&<button className="icon learnClear" aria-label="Clear search" onClick={()=>setQuery('')}><X size={18} aria-hidden="true"/></button>}
      </div>
      <p className="srOnly" role="status">{results?(total?plural(total,'result')+' for '+query:'No results for '+query):''}</p>
    </div>
    </div>
    <div className="learnHeroArt" aria-hidden="true">{heroCrops.map(c=><img key={c} src={cropArt(c)} alt=""/>)}</div>
    </div>

    {results&&<section className="learnResults" aria-label="Search results">
      {!total?<p className="learnNone">Nothing matches “{query}”. Try a crop name or a simpler word, such as “storage” or “payment”.</p>:<>
        {results.crops.length>0&&<div><h2 className="learnResultsHead">Crop guides <span>{results.crops.length}</span></h2>
          <ul className="learnResultCrops">{results.crops.map(c=><li key={c}><TopicLink topic={c} reveal={reveal}><img src={cropArt(c)} alt=""/>{crops[c]}</TopicLink></li>)}</ul></div>}
        {results.faq.length>0&&<div><h2 className="learnResultsHead">Questions <span>{results.faq.length}</span></h2>
          <ul className="learnResultList">{results.faq.map(f=><li key={f.id}><TopicLink topic={'faq-'+f.id} reveal={reveal}>{f.q}<ArrowRight size={16} aria-hidden="true"/></TopicLink></li>)}</ul></div>}
        {results.glossary.length>0&&<div><h2 className="learnResultsHead">Terms <span>{results.glossary.length}</span></h2>
          <dl className="learnResultTerms">{results.glossary.map(g=><div key={g.term}><dt>{g.term}</dt><dd>{g.def}</dd></div>)}</dl></div>}
      </>}
    </section>}

    <nav className={'learnNav'+(edges.includes('l')?' fadeL':'')+(edges.includes('r')?' fadeR':'')} aria-label="Guide sections">
      <ul ref={nav} onScroll={edgeCheck}>{sections.map(s=><li key={s.id}><TopicLink topic={s.id} reveal={reveal} aria-current={active===s.id?'true':undefined}>{s.label}</TopicLink></li>)}</ul>
    </nav>

    <Section id="getting-started" hid="learn-h-start" title="Getting started" narrow={narrow} shown={shown} toggle={toggle}>
      <p className="learnLead">FarmLink connects farmers with buyers. You agree the price on FarmLink, then confirm quality, weighing, payment and transport directly with the other person.</p>
      <div className="learnTwo">
        <Steps icon={<Sprout aria-hidden="true"/>} title="If you are selling" steps={gettingStarted.sellers}/>
        <Steps icon={<ShoppingBasket aria-hidden="true"/>} title="If you are buying" steps={gettingStarted.buyers}/>
      </div>
      {demo&&<div className="hint soft learnPractice"><span><b>Practise first.</b> Listings marked as samples accept practice offers. No one is contacted, so you can try the whole offer flow safely.</span><button className="btn secondary small" onClick={()=>browse('','request')}>Open the marketplace</button></div>}
    </Section>

    <Section id="safe-trading" hid="learn-h-safe" title="Safe trading" narrow={narrow} shown={shown} toggle={toggle}>
      <p className="learnLead">{safety.intro}</p>
      <div className="learnSafety">
        <Checklist icon={<ShoppingBasket aria-hidden="true"/>} title="For buyers" items={safety.buyers}/>
        <Checklist icon={<Sprout aria-hidden="true"/>} title="For sellers" items={safety.sellers}/>
        <Checklist icon={<Handshake aria-hidden="true"/>} title="For everyone" items={safety.both}/>
        <div className="learnNot">
          <h3><Ban aria-hidden="true"/>What FarmLink does not do</h3>
          <ul>{safety.farmlink.map(t=><li key={t}>{t}</li>)}</ul>
        </div>
      </div>
    </Section>

    <Section id="crop-guides" hid="learn-h-guides" title="Crop guides" narrow={narrow} shown={shown} toggle={toggle}>
      <p className="learnLead">Grading, storage, packing and transport for each crop, and what buyers check. Choose a crop to read its guide.</p>
      {selected&&<CropGuide crop={selected} browse={browse} reveal={reveal}/>}
      <ul className="learnCrops">
        {cropKeys.map(c=><li key={c}>
          <TopicLink topic={c} reveal={reveal} className="learnCrop" aria-current={selected===c?'true':undefined}>
            <span className="learnCropArt"><img src={cropArt(c)} alt="" loading="lazy"/></span>
            <span className="learnCropText"><strong>{crops[c]}</strong><small>{guides[c].summary}</small></span>
          </TopicLink>
        </li>)}
      </ul>
    </Section>

    <Section id="harvest-calendar" hid="learn-h-calendar" title="Harvest calendar" narrow={narrow} shown={shown} toggle={toggle}><Calendar reveal={reveal}/></Section>

    <Section id="weights-and-measures" hid="learn-h-measures" title="Weights and measures" narrow={narrow} shown={shown} toggle={toggle}><Measures narrow={narrow}/></Section>

    <Section id="faq" hid="learn-h-faq" title="Frequently asked questions" narrow={narrow} shown={shown} toggle={toggle}>
      <div className="learnFaq">
        {faq.map(f=><details key={f.id} id={'learn-faq-'+f.id} className="learnQ" open={faqOpen===f.id||undefined}>
          <summary><span>{f.q}</span><ChevronDown size={20} aria-hidden="true"/></summary>
          <p>{f.a}</p>
        </details>)}
      </div>
    </Section>

    <Section id="glossary" hid="learn-h-glossary" title="Glossary" narrow={narrow} shown={shown} toggle={toggle}>
      <p className="learnLead">Trade terms you will hear in markets and on FarmLink.</p>
      <dl className="learnGlossary">
        {glossary.map(g=><div key={g.term} id={'learn-term-'+slug(g.term)}><dt>{g.term}</dt><dd>{g.def}</dd></div>)}
      </dl>
    </Section>

    <p className="learnTop"><a href="#learn" onClick={e=>{e.preventDefault();window.scrollTo({top:0,behavior:reduced()?'auto':'smooth'});document.querySelector('main h1')?.focus({preventScroll:true})}}><ArrowUp size={16} aria-hidden="true"/>Back to top</a></p>
  </div>
}

const plural = (n, w) => n+' '+(n===1?w:w+'s')

function Steps({icon, title, steps}) {
  return <div className="learnSteps">
    <h3>{icon}{title}</h3>
    <ol>{steps.map(s=><li key={s.title}><strong>{s.title}</strong><span>{s.text}</span></li>)}</ol>
  </div>
}

function Checklist({icon, title, items}) {
  return <div className="learnCheck">
    <h3>{icon}{title}</h3>
    <ul>{items.map(t=><li key={t}><BadgeCheck aria-hidden="true"/><span>{t}</span></li>)}</ul>
  </div>
}

const parts = [
  ['grading','Grading and sorting',ListChecks],
  ['storage','Storage',Warehouse],
  ['packaging','Packing',Boxes],
  ['transport','Transport',Truck],
  ['buyersLookFor','What buyers look for',Eye]
]

function CropGuide({crop, browse, reveal}) {
  const g = guides[crop], list = harvestMonths[crop]
  const i = cropKeys.indexOf(crop)
  const prev = cropKeys[(i+cropKeys.length-1)%cropKeys.length], next = cropKeys[(i+1)%cropKeys.length]
  return <article id="learn-guide" className="learnGuide" aria-labelledby="learn-guide-title">
    <div className="learnGuideHead">
      <img src={cropArt(crop)} alt=""/>
      <div>
        <small className="kindLine">Crop guide</small>
        <h3 id="learn-guide-title" tabIndex="-1">{crops[crop]}</h3>
        <p className="learnSummary">{g.summary}</p>
        <p className="learnSeason"><CalendarDays size={18} aria-hidden="true"/><span><b>Season.</b> {g.season}</span></p>
        <div className="learnGuideActions">
          <button className="btn small" onClick={()=>browse(crop,'request')}>See buyer requests<ArrowRight size={17} aria-hidden="true"/></button>
          <button className="btn secondary small" onClick={()=>browse(crop,'produce')}>See available produce</button>
        </div>
      </div>
      <TopicLink topic="crop-guides" reveal={reveal} className="icon learnClose" aria-label={'Close the '+crops[crop]+' guide'}><X size={20} aria-hidden="true"/></TopicLink>
    </div>
    <div className="learnMonths">
      <p><b>Main harvest:</b> {monthText(list)}</p>
      <ol aria-hidden="true">{months.map((m,k)=><li key={m} className={list.includes(k+1)?'on':''}>{m[0]}</li>)}</ol>
    </div>
    <div className="learnParts">
      {parts.map(([key,label,Icon])=><div key={key} className="learnPart">
        <h4><Icon aria-hidden="true"/>{label}</h4>
        <ul>{g[key].map(t=><li key={t}>{t}</li>)}</ul>
      </div>)}
      <div className="learnPart">
        <h4><Calculator aria-hidden="true"/>Common measures</h4>
        <ul className="learnUnitList">{units[crop].map(u=><li key={u.name}><span>{u.name}</span><b>{about(u.kg)}</b></li>)}</ul>
        <p className="learnFine">Rough weights only. Weigh before you agree a price per kg.</p>
      </div>
    </div>
    <nav className="learnPager" aria-label="Other crop guides">
      <TopicLink topic={prev} reveal={reveal}><ChevronLeft size={18} aria-hidden="true"/>{crops[prev]}</TopicLink>
      <TopicLink topic={next} reveal={reveal}>{crops[next]}<ChevronRight size={18} aria-hidden="true"/></TopicLink>
    </nav>
  </article>
}

function Calendar({reveal}) {
  const now = new Date().getMonth()+1
  const inSeason = cropKeys.filter(c=>harvestMonths[c].includes(now) && harvestMonths[c].length<12)
  return <>
    <p className="learnLead">When each crop is mainly harvested and supply is highest. Prices are often lowest at the peak of harvest and rise as stocks run down.</p>
    {inSeason.length>0&&<p className="learnNow"><CalendarDays size={18} aria-hidden="true"/><span><b>Main harvest in {months[now-1]}:</b> {inSeason.map((c,i)=><React.Fragment key={c}>{i>0&&', '}<TopicLink topic={c} reveal={reveal}>{crops[c]}</TopicLink></React.Fragment>)}. Cassava, plantain and pineapple come to market most of the year.</span></p>}
    <div className="learnTableWrap" tabIndex="0" role="region" aria-labelledby="learn-calendar-caption">
      <table className="learnCalendar">
        <caption id="learn-calendar-caption">Main harvest months by crop. A filled cell marks a main harvest month.</caption>
        <thead><tr><th scope="col">Crop</th>{months.map((m,k)=><th scope="col" key={m} className={k+1===now?'now':undefined}><span aria-hidden="true" className="mMid">{m.slice(0,3)}</span><span aria-hidden="true" className="mOne">{m[0]}</span><span className="srOnly">{m}</span>{k+1===now&&<span className="srOnly"> (this month)</span>}</th>)}</tr></thead>
        <tbody>{cropKeys.map(c=><tr key={c}>
          <th scope="row"><TopicLink topic={c} reveal={reveal}>{crops[c]}</TopicLink><small>{monthText(harvestMonths[c],true)}</small></th>
          {months.map((m,k)=>{const on=harvestMonths[c].includes(k+1);return <td key={m} className={(on?'on':'')+(k+1===now?' now':'')}>{on?<span className="srOnly">Harvest</span>:<span className="srOnly">–</span>}</td>})}
        </tr>)}</tbody>
      </table>
    </div>
    <p className="learnFine">{calendarNote}</p>
  </>
}

function Measures({narrow}) {
  const [crop,setCrop] = useState('maize')
  const [unit,setUnit] = useState(0)
  const [count,setCount] = useState('10')
  const id = useId()
  const u = units[crop][Math.min(unit,units[crop].length-1)]
  const n = Number(String(count).replace(/[\s,]/g,''))
  const valid = Number.isFinite(n) && n>0 && n<=100000
  return <>
    <p className="learnLead">FarmLink prices and quantities are in kilograms. Use these rough weights to turn the bags, baskets and bowls you trade in into kilograms.</p>
    <p className="hint">{unitNote}</p>
    <form className="learnConvert" onSubmit={e=>e.preventDefault()} aria-labelledby={id}>
      <h3 id={id}><Calculator aria-hidden="true"/>Quick converter</h3>
      <div className="learnConvertRow">
        <label>Crop<select value={crop} onChange={e=>{setCrop(e.target.value);setUnit(0)}}>{cropKeys.map(c=><option key={c} value={c}>{crops[c]}</option>)}</select></label>
        <label>Measure<select value={unit} onChange={e=>setUnit(Number(e.target.value))}>{units[crop].map((x,k)=><option key={x.name} value={k}>{bare(x.name)}</option>)}</select></label>
        <label>How many<input inputMode="numeric" value={count} onChange={e=>setCount(e.target.value)} autoComplete="off"/></label>
      </div>
      <output className="learnResult" aria-live="polite">{valid?<>{n.toLocaleString('en-NG')} × {u.name.toLowerCase()} ≈ <b>{about(n*u.kg)}</b> of {crops[crop].toLowerCase()}</>:'Enter a number of units, e.g. 10.'}</output>
    </form>
    {narrow?<div className="learnUnitOne">
      <h3><img src={cropArt(crop)} alt=""/>Common measures: {crops[crop]}</h3>
      <table>
        <caption className="srOnly">Rough weights of common measures of {crops[crop].toLowerCase()}. Choose another crop in the converter above.</caption>
        <thead><tr><th scope="col">Measure</th><th scope="col">Rough weight</th></tr></thead>
        <tbody>{units[crop].map(x=><tr key={x.name}><th scope="row">{x.name}</th><td>{about(x.kg)}</td></tr>)}</tbody>
      </table>
      <p className="learnFine">Choose a crop in the converter to see its measures.</p>
    </div>:<ul className="learnUnits">
      {cropKeys.map(c=><li key={c}>
        <h3><img src={cropArt(c)} alt="" loading="lazy"/>{crops[c]}</h3>
        <ul className="learnUnitList">{units[c].map(x=><li key={x.name}><span>{x.name}</span><b>{about(x.kg)}</b></li>)}</ul>
      </li>)}
    </ul>}
  </>
}

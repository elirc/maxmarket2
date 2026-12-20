import React, { useId, useState } from 'react'
import { Scale } from './icons'
import { units } from './content'
import { kg, whole } from './lib'

// "Convert from bags or baskets": pick a trade measure, type how many, and the kg field is filled.
// Weights come from units[crop] in content.js and are approximate, so the result reads "about".
export function UnitHelper({crop, fill}) {
  const list = (crop && units?.[crop]) || []
  const [unit,setUnit] = useState(0)
  const [count,setCount] = useState('')
  const id = useId()
  if (!list.length) return null
  const u = list[Math.min(unit, list.length-1)]
  const n = whole(count)
  const total = n>0 ? Math.round(n*u.kg) : 0
  function update(nextUnit, nextCount) {
    setUnit(nextUnit); setCount(nextCount)
    const c = whole(nextCount), w = list[Math.min(nextUnit,list.length-1)].kg
    if (c>0) fill(Math.round(c*w))
  }
  return <details className="units">
    <summary><Scale size={16} aria-hidden="true"/>Convert from bags or baskets</summary>
    <div className="unitBody">
      <div className="unitFields">
        <div><label htmlFor={id+'-n'}>How many</label>
          <input id={id+'-n'} inputMode="numeric" autoComplete="off" placeholder="e.g. 12" value={count} onChange={e=>update(unit,e.target.value)} onKeyDown={e=>{if(e.key==='Enter')e.preventDefault()}}/></div>
        <div><label htmlFor={id+'-u'}>Measure</label>
          <select id={id+'-u'} value={unit} onChange={e=>update(Number(e.target.value),count)}>
            {list.map((x,i)=><option key={x.name} value={i}>{x.name}</option>)}
          </select></div>
      </div>
      <p className="unitResult" aria-live="polite">{total
        ?<>{n.toLocaleString('en-NG')} × {u.name} (about {kg(u.kg)} each) ≈ <b>{kg(total)}</b>. Quantity filled in.</>
        :<>One {u.name.toLowerCase()} is about {kg(u.kg)}. Weights are approximate: check on a scale before you agree a price.</>}</p>
    </div>
  </details>
}

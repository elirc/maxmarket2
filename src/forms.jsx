import React, { useState } from 'react'
import { ArrowLeftRight, ArrowRight, CircleAlert, Lock, LogOut, Send } from './icons'
import { crops, states, day } from '../shared'
import { Earnings, Field, PriceGuide, useErrors, kg, money, PRICE_MAX, QTY_MAX, PRICE_OVER, QTY_OVER } from './ui'
import { UnitHelper } from './units'
import { checkPassword, checkPhone, checkText, checkWhole, formatPhone, normalPhone, priceGuide, whole } from './lib'

const opposite = kind => kind==='request' ? 'produce' : 'request'
const initials = name => name.split(/\s+/).filter(Boolean).slice(0,2).map(s=>s[0].toUpperCase()).join('')

// Sign in / create account. The mode lives in App so the dialog title can follow it.
// Server errors land on the field they are about, or above the submit button.
export function Account({me,sign,logout,reason,busy,profile,password,register,setRegister}) {
  const {errors,clear,check,set} = useErrors()
  if(me.phone) return <Profile {...{me,logout,busy,profile,password}}/>
  function submit(e) {
    e.preventDefault()
    const form = e.target
    const b = Object.fromEntries(new FormData(form))
    const ok = check(form,{
      name: register ? checkText(b.name,2,60,'your name or business name') : undefined,
      phone: checkPhone(b.phone),
      password: checkPassword(b.password)
    })
    if (ok) sign(register?'register':'login',{...b,phone:normalPhone(b.phone)},message=>{
      const field = /already has an account|mobile number/i.test(message) ? 'phone' : /incorrect/i.test(message) ? 'password' : 'form'
      set({[field]:message})
      if (field!=='form') form.elements[field].focus()
    })
  }
  return <form noValidate onSubmit={submit} onChange={clear}>
    {reason && <p>{reason} Your draft is saved while you sign in.</p>}
    {register&&<Field label="Your name or business" error={errors.name}><input name="name" data-autofocus maxLength="60" autoComplete="name" placeholder="Name shown on listings"/></Field>}
    <Field label="Mobile number" error={errors.phone}><input type="tel" data-autofocus={register?undefined:true} placeholder="0801 234 5678" name="phone" autoComplete="tel" inputMode="tel"/></Field>
    <Field label="Password" error={errors.password} hint={register?'At least 8 characters.':undefined}><input type="password" maxLength="128" name="password" autoComplete={register?'new-password':'current-password'}/></Field>
    {register && <small>Your number is shared with the other party only after an offer is accepted.</small>}
    {errors.form&&<p className="error" role="alert">{errors.form}</p>}
    <button aria-busy={busy||undefined} className="btn">{register?'Create account':'Sign in'}</button>
    <button type="button" className="textButton" onClick={()=>{setRegister(!register);set({})}}>{register?'Already registered? Sign in':'New to FarmLink? Create an account'}</button>
  </form>
}

function Profile({me,logout,busy,profile,password}) {
  const [name,setName] = useState(me.name||'')
  const names = useErrors()
  const keys = useErrors()
  function saveName(e) {
    e.preventDefault()
    if (name.trim()===me.name) return
    if (names.check(e.target,{name:checkText(name,2,60,'your name or business name')}))
      profile(name.trim(), message=>names.set({name:message}))
  }
  function savePassword(e) {
    e.preventDefault()
    const form = e.target
    const b = Object.fromEntries(new FormData(form))
    const ok = keys.check(form,{
      current: b.current ? undefined : 'Enter your current password.',
      password: checkPassword(b.password,'a new password') || (b.password===b.current ? 'Choose a password different from your current one.' : undefined),
      confirm: b.confirm===b.password ? undefined : 'The passwords do not match.'
    })
    if (ok) password({current:b.current,password:b.password}, ()=>form.reset(), message=>{
      const field = /current/i.test(message) ? 'current' : 'password'
      keys.set({[field]:message})
      form.elements[field].focus()
    })
  }
  return <div className="stack profileView">
    <div className="who"><span aria-hidden="true">{initials(me.name||'?')}</span><div><strong>{me.name}</strong><p>{formatPhone(me.phone)}</p></div></div>
    <p className="hint soft">Your number is only shared with the other party when an offer is accepted.</p>
    <form noValidate onSubmit={saveName} onChange={names.clear} className="section">
      <h3>Display name</h3>
      <Field label="Name or business" error={names.errors.name} hint="Shown on your listings and offers."><input name="name" maxLength="60" autoComplete="name" value={name} onChange={e=>setName(e.target.value)}/></Field>
      <button className="btn secondary" aria-disabled={name.trim()===me.name||undefined} aria-busy={busy||undefined}>Save name</button>
    </form>
    <form noValidate onSubmit={savePassword} onChange={keys.clear} className="section">
      <h3>Change password</h3>
      <Field label="Current password" error={keys.errors.current}><input type="password" name="current" maxLength="128" autoComplete="current-password"/></Field>
      <Field label="New password" error={keys.errors.password} hint="At least 8 characters. Other devices will be signed out."><input type="password" name="password" maxLength="128" autoComplete="new-password"/></Field>
      <Field label="Confirm new password" error={keys.errors.confirm}><input type="password" name="confirm" maxLength="128" autoComplete="new-password"/></Field>
      <button className="btn secondary" aria-busy={busy||undefined}>Change password</button>
    </form>
    <button className="btn quiet" aria-busy={busy||undefined} onClick={logout}><LogOut size={18} aria-hidden="true"/>Sign out</button>
  </div>
}

// locked: offers already rely on this listing, so crop, location and transport cannot change (API v1.2).
const sampled=g=>g&&{...g,sample:true}

export function ListingForm({kind,draft,submit,busy,listings,samples=[],exclude,edit,locked}) {
  const request = kind==='request'
  const [title,setTitle]=useState(draft?.title||'')
  const [crop,setCrop]=useState(draft?.crop||'')
  const [qty,setQty]=useState(draft?.qty!=null?String(draft.qty):'')
  const {errors,clear,check,set}=useErrors()
  const fillQty=n=>{setQty(String(n));set(({qty,...rest})=>rest)}
  function send(e) {
    e.preventDefault()
    const b = Object.fromEntries(new FormData(e.target))
    if (locked) Object.assign(b,{crop:draft.crop,state:draft.state,town:draft.town,method:draft.method})
    const ok = check(e.target,{
      crop: b.crop ? undefined : 'Choose a crop.',
      title: checkText(b.title,2,48,'a title'),
      qty: checkWhole(b.qty,{max:QTY_MAX,over:QTY_OVER,what:'the quantity in kg'}),
      price: checkWhole(b.price,{max:PRICE_MAX,over:PRICE_OVER,what:'a price per kg'}),
      state: b.state ? undefined : 'Choose a state.',
      town: checkText(b.town,2,48,'a town or city'),
      deadline: !b.deadline ? 'Choose a date.' : b.deadline<day() ? 'Choose today or a later date.' : b.deadline>day(365) ? 'Choose a date within the next year.' : undefined
    })
    if (ok) submit({...b,title:b.title.trim(),town:b.town.trim(),qty:whole(b.qty),price:whole(b.price),kind})
  }
  // Locked fields are remounted (key) so they show the saved values again after a refused edit.
  const lock = {disabled:!!locked, key:locked?'locked':'open'}
  return <form noValidate onSubmit={send} onChange={clear}>
    {locked&&<p className="hint soft lockNote"><Lock size={17} aria-hidden="true"/><span>Offers already depend on the crop, location and transport, so those stay as they are. To change them, close this listing and post a new one.</span></p>}
    <div className="pair">
      <Field label="Crop" error={errors.crop}><select name="crop" data-autofocus={locked?undefined:true} key={lock.key} disabled={lock.disabled} value={locked?draft.crop:crop} onChange={e=>{setCrop(e.target.value);if(!title||Object.values(crops).includes(title))setTitle(crops[e.target.value])}}>
        <option disabled value="">Select crop</option>
        {Object.entries(crops).map(([key,val])=><option key={key} value={key}>{val}</option>)}
      </select></Field>
      <Field label="Listing title" error={errors.title} hint={(48-title.length)+' characters left'}><input maxLength="48" name="title" data-autofocus={locked?true:undefined} placeholder="e.g. Roma Tomatoes" value={title} onChange={e=>setTitle(e.target.value)}/></Field>
    </div>
    <div className="pair">
      <Field label="Quantity (kg)" error={errors.qty}><input inputMode="numeric" autoComplete="off" name="qty" placeholder="e.g. 500" value={qty} onChange={e=>setQty(e.target.value)}/></Field>
      <Field label={(request?'Buying':'Asking')+' price (₦/kg)'} error={errors.price}><input inputMode="numeric" autoComplete="off" placeholder="e.g. 850" name="price" defaultValue={draft?.price}/></Field>
    </div>
    <UnitHelper key={crop} crop={crop} fill={fillQty}/>
    <PriceGuide guide={priceGuide(listings,crop,opposite(kind),exclude)||sampled(priceGuide(samples,crop,opposite(kind),exclude))}/>
    <div className="pair">
      <Field label="State" error={errors.state}><select name="state" key={lock.key} disabled={lock.disabled} defaultValue={draft?.state||''}><option disabled value="">Select state</option>{states.map(s=><option key={s}>{s}</option>)}</select></Field>
      <Field label="Town or city" error={errors.town}><input name="town" maxLength="48" key={lock.key} disabled={lock.disabled} defaultValue={draft?.town} placeholder="e.g. Ibadan" autoComplete="address-level2"/></Field>
    </div>
    <div className="pair">
      <Field label="Transport"><select name="method" key={lock.key} disabled={lock.disabled} defaultValue={draft?.method||'pickup'}><option value="pickup">Buyer pickup</option><option value="delivery">Seller delivery</option></select></Field>
      <Field label={request?'Needed by':'Sell by'} error={errors.deadline}><input type="date" name="deadline" min={day()} max={day(365)} defaultValue={draft?.deadline||day(7)}/></Field>
    </div>
    <Field label="More details (optional)"><textarea name="notes" rows="3" maxLength="500" placeholder="Quality, packaging, harvest date or transport details" defaultValue={draft?.notes}/></Field>
    {edit?<small>Pending offers for more than the new quantity will be closed.</small>:<small>Listings are public. Leave out private contact details. A sample crop photo will appear with your listing.</small>}
    <button aria-busy={busy||undefined} className="btn">{edit?'Save changes':request?'Post buyer request':'List produce'}<ArrowRight size={18} aria-hidden="true"/></button>
  </form>
}

export function OfferForm({l,draft,submit,busy,listings}) {
  const seller = l.kind==='request'
  const [qty,setQty]=useState(String(draft?.qty??l.qty))
  const [price,setPrice]=useState(String(draft?.price??l.price))
  const [cost,setCost]=useState(String(draft?.cost??''))
  const {errors,clear,check,set}=useErrors()
  const delivery = seller && l.method==='delivery'
  function send(e) {
    e.preventDefault()
    const ok = check(e.target,{
      qty: checkWhole(qty,{max:l.qty,what:'a quantity in kg',unit:' kg'}),
      price: checkWhole(price,{max:PRICE_MAX,over:PRICE_OVER,what:'a price per kg'}),
      cost: delivery ? checkWhole(cost,{min:0,max:1000000000,what:'your delivery cost estimate'}) : undefined
    })
    if (ok) submit({qty:whole(qty),price:whole(price),cost:delivery?whole(cost):'',note:e.target.elements.note.value})
  }
  const total = (whole(qty)||0)*(whole(price)||0)
  return <form noValidate onSubmit={send} onChange={clear}>
    <h3>{seller?'Your supply offer':'Your purchase offer'}</h3>
    <div className="pair">
      <Field label="Quantity (kg)" error={errors.qty} hint={'Up to '+kg(l.qty)}><input name="qty" inputMode="numeric" autoComplete="off" value={qty} onChange={e=>setQty(e.target.value)}/></Field>
      <Field label="Price (₦/kg)" error={errors.price}><input name="price" inputMode="numeric" autoComplete="off" value={price} onChange={e=>setPrice(e.target.value)}/></Field>
    </div>
    <UnitHelper crop={l.crop} fill={n=>{setQty(String(n));set(({qty,...rest})=>rest)}}/>
    <PriceGuide guide={priceGuide(listings,l.crop,l.kind,l.id)} others/>
    {delivery&&<Field label="Estimated delivery cost (₦)" error={errors.cost} hint="Only you can see this estimate."><input name="cost" inputMode="numeric" autoComplete="off" placeholder="Enter your total estimate" value={cost} onChange={e=>setCost(e.target.value)}/></Field>}
    {seller && (l.method==='pickup'||cost!=='') ? <Earnings qty={qty} price={price} method={l.method} cost={cost}/>:
    <div className="total">Offer total <strong>{money(total)}</strong></div>}
    <Field label="Message (optional)"><textarea name="note" maxLength="500" defaultValue={draft?.note} placeholder={seller?'Share your farm location and harvest date':'Suggest a collection or delivery date'} rows="2"/></Field>
    {!l.demo&&<small>When accepted, both parties can see each other’s mobile numbers. Confirm details by phone before shipping.</small>}
    <button className="btn" aria-busy={busy||undefined}><Send size={17} aria-hidden="true"/>{l.demo?'Send practice offer':'Send offer'}</button>
  </form>
}

export function CounterForm({o,l,listings,submit,cancel,busy}) {
  const [price,setPrice]=useState('')
  const {errors,clear,check}=useErrors()
  function send(e) {
    e.preventDefault()
    let problem = checkWhole(price,{max:PRICE_MAX,over:PRICE_OVER,what:'your counter price per kg'})
    if (!problem && whole(price)===o.price) problem = 'That is the price they offered. Accept the offer instead.'
    if (!problem && whole(price)===o.counter) problem = 'You have already countered at this price.'
    if (check(e.target,{price:problem})) submit(whole(price))
  }
  const n = whole(price)
  return <form noValidate onSubmit={send} onChange={clear} className="counterForm">
    <div className="total">Their offer<strong>{kg(o.qty)} × {money(o.price)}/kg</strong></div>
    {o.counter!=null&&<p className="muted">Your last counter was {money(o.counter)}/kg.</p>}
    <Field label="Your price (₦/kg)" error={errors.price} hint={'For the same '+kg(o.qty)+'. Your listing price is '+money(l.price)+'/kg. They can accept or withdraw.'}><input name="price" data-autofocus inputMode="numeric" autoComplete="off" value={price} onChange={e=>setPrice(e.target.value)}/></Field>
    <PriceGuide guide={priceGuide(listings,l.crop,opposite(l.kind),l.id)}/>
    <div className="total" aria-live="polite">New total<strong>{n?money(n*o.qty):'—'}</strong></div>
    <div className="actions"><button type="button" className="btn secondary" onClick={cancel}>Cancel</button><button className="btn" aria-busy={busy||undefined}><ArrowLeftRight size={17} aria-hidden="true"/>Send counter</button></div>
  </form>
}

const reasons = {spam:'Spam or scam', misleading:'Misleading price, crop or photo', duplicate:'Duplicate listing', other:'Something else'}
export function ReportForm({submit,cancel,busy}) {
  const [reason,setReason]=useState('')
  const {errors,clear,check}=useErrors()
  function send(e) {
    e.preventDefault()
    if (check(e.target,{reason:reason?undefined:'Choose a reason.'})) submit({reason,details:e.target.elements.details.value.trim()})
  }
  return <form noValidate onSubmit={send} onChange={clear}>
    <fieldset className="choices" role="radiogroup" aria-labelledby="report-legend" aria-required="true" aria-describedby={errors.reason?'report-error':undefined} aria-invalid={errors.reason?true:undefined}>
      <legend id="report-legend">What is wrong with this listing?</legend>
      {Object.entries(reasons).map(([key,label],i)=><label className="choice" key={key}>
        <input type="radio" name="reason" value={key} checked={reason===key} data-autofocus={i===0?true:undefined} onChange={()=>setReason(key)}/>{label}
      </label>)}
      {errors.reason&&<span className="fieldError" id="report-error"><CircleAlert size={15} aria-hidden="true"/>{errors.reason}</span>}
    </fieldset>
    <Field label="Details (optional)" hint="Up to 500 characters."><textarea name="details" rows="3" maxLength="500" placeholder="What should we check?"/></Field>
    <div className="actions"><button type="button" className="btn secondary" onClick={cancel}>Cancel</button><button className="btn" aria-busy={busy||undefined}>Send report</button></div>
  </form>
}


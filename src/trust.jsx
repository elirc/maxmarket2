import React, { useState } from 'react'
import { CircleAlert, Star } from './icons'
import { Field, useErrors } from './ui'
import { plural } from './lib'

// API v1.3 trust stats: {deals, rating, ratings, since}. `deals` counts different people traded with (API round 2),
// `ratings` different people who rated them. Older APIs send none of them, so every field is optional
// and nothing renders until at least one arrives. A user with no reviews is "new" or "not rated yet", never "0 stars".
export const hasTrust = s => !!s && (s.deals!=null || s.ratings!=null || s.rating!=null)
// `since` is the first day of the join month in UTC (API round 3), so format it in UTC too.
const month = ms => new Date(ms).toLocaleDateString('en-GB',{month:'short',year:'numeric',timeZone:'UTC'})
const one = n => Number(n).toFixed(1)

export function TrustLine({s, full, className=''}) {
  if (!hasTrust(s)) return null
  const deals = s.deals ?? 0, ratings = s.ratings ?? 0
  const rated = ratings>0 && s.rating!=null
  const parts = []
  if (rated) parts.push(<span className="rating" key="r">
    <Star size={14} fill="currentColor" aria-hidden="true"/>
    <span aria-hidden="true"><b>{one(s.rating)}</b> ({ratings})</span>
    <span className="srOnly">Rated {one(s.rating)} out of 5 from {plural(ratings,'rating')}</span>
  </span>)
  else if (deals>0 || full) parts.push(<span key="r">{full&&!deals?'No ratings or deals yet':'No ratings yet'}</span>)
  if (deals>0) parts.push(<span key="d">Traded with {plural(deals,'person','people')}</span>)
  if (!parts.length) parts.push(<span key="n">New member</span>)
  // Each separator travels with the item after it, so a wrapped line never ends on a dangling "·".
  return <span className={'trust '+className}>{parts.map((p,i)=><span className="part" key={i}>{i>0&&<i aria-hidden="true">·</i>}{p}</span>)}
    {full && s.since ? <span className="since">Member since {month(s.since)}</span> : null}</span>
}

// Read-only stars, e.g. "You rated them 4 out of 5".
export function Stars({n}) {
  return <span className="stars" role="img" aria-label={n+' out of 5 stars'}>
    {[1,2,3,4,5].map(i=><Star key={i} size={16} fill={i<=n?'currentColor':'none'} className={i<=n?'lit':''} aria-hidden="true"/>)}
  </span>
}

const words = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent']

// A real radio group: Tab reaches it once, arrow keys change the rating, each star is a 44px target.
export function StarInput({value, onChange, error}) {
  const [hover,setHover] = useState(0)
  const shown = hover || value
  return <fieldset className="starInput" aria-describedby={error?'stars-error':'stars-word'} aria-invalid={error?true:undefined}>
    <legend>Your rating</legend>
    <div className="starRow" onMouseLeave={()=>setHover(0)}>
      {[1,2,3,4,5].map(n=><label key={n} className={n<=shown?'lit':''} onMouseEnter={()=>setHover(n)}>
        <input type="radio" name="stars" value={n} checked={value===n} onChange={()=>onChange(n)}
          data-autofocus={(value?value===n:n===1)?true:undefined}/>
        <Star size={30} fill={n<=shown?'currentColor':'none'} aria-hidden="true"/>
        <span className="srOnly">{plural(n,'star')}, {words[n]}</span>
      </label>)}
      {(shown||!error)&&<span className="starWord" id="stars-word" aria-hidden="true">{shown?words[shown]:'Choose 1 to 5 stars'}</span>}
    </div>
    {error&&<span className="fieldError" id="stars-error"><CircleAlert size={15} aria-hidden="true"/>{error}</span>}
  </fieldset>
}

// Shown on offer cards: a short quoted comment after the stars.
export const Quote = ({text}) => text ? <q className="quote">{text}</q> : null

export function ReviewForm({other, deal, rated, ratedComment, busy, submit, cancel}) {
  const [stars,setStars] = useState(rated||0)
  const [comment,setComment] = useState(ratedComment||'')
  const {errors,clear,check} = useErrors()
  function send(e) {
    e.preventDefault()
    if (check(e.target,{stars:stars?undefined:'Choose 1 to 5 stars.'})) submit({stars, comment:comment.trim()})
  }
  return <form noValidate onSubmit={send} onChange={clear} className="reviewForm">
    <p>How did your deal with <b>{other}</b> go? {deal}</p>
    <StarInput value={stars} onChange={setStars} error={errors.stars}/>
    <Field label="Comment (optional)" hint={(300-comment.length)+' characters left. Keep it about the deal: quality, timing, payment.'}>
      <textarea name="comment" rows="3" maxLength="300" value={comment} onChange={e=>setComment(e.target.value)} placeholder="e.g. Paid on time and collected as agreed"/>
    </Field>
    <small>{rated?'Your changes replace your earlier rating.':'Your stars count toward '+other+'’s average once they have rated too, or after 14 days. Only '+other+' will see your comment, once they have rated the deal too.'}</small>
    <div className="actions"><button type="button" className="btn secondary" onClick={cancel}>Cancel</button><button className="btn" aria-busy={busy||undefined}>{rated?'Update rating':'Submit rating'}</button></div>
  </form>
}

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {setTimeout as sleep} from 'node:timers/promises'
import {rmSync, mkdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import express from 'express'
import {createApi} from '../api.js'
import {samples, sampleKey} from '../seed.js'
import {crops, day, states, transport} from '../shared.js'

const days=86400000, hour=3600000
async function setup(t,demo=false,path=':memory:',options={},proxy=false) {
  const api=createApi(path,demo,options)
  // With proxy on, X-Forwarded-For sets the client address (as behind TRUST_PROXY).
  const server=express().set('trust proxy',proxy).use('/api',api).listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{server.closeAllConnections();server.close()})
  const url='http://127.0.0.1:'+server.address().port+'/api/'
  const user=async (phone,cookie='',extra={})=>{
    async function client(path='market',body,status=200) {
      const response=await fetch(url+path,{
        method:body?'POST':'GET',headers:{cookie,'content-type':'application/json',...extra},
        body:JSON.stringify(body)
      })
      const result=await response.json()
      assert.equal(response.status,status,path+' '+(result.error||''))
      cookie=response.headers.get('set-cookie')?.split(';')[0]||cookie
      client.cookie=cookie
      return result
    }
    await client()
    if(phone) await client('account/register',{name:'User '+phone.slice(-2),phone,password:'somethingsafe'})
    return client
  }
  // Operator requests: no cookie, optional bearer token.
  const operator=token=>async function call(path,body,status=200,headers={}) {
    const response=await fetch(url+'admin/'+path,{
      method:body?'POST':'GET',
      headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{}),...headers},
      body:body&&JSON.stringify(body)
    })
    const result=await response.json()
    assert.equal(response.status,status,path+' '+(result.error||''))
    call.response=response
    return result
  }
  return {user,operator,api,db:api.db,url}
}
const scratch=process.env.FARMLINK_TEST_DIR || join(tmpdir(),'farmlink-tests')
const listing={title:'Local rice',crop:'rice',kind:'request',qty:100,price:950,state:'Niger',town:'Minna',method:'delivery',deadline:day(3),notes:''}
const offer={qty:60,price:900,cost:10000,note:'Can deliver'}
const mine=(d,id)=>d.offers.find(o=>o.id===id)
const find=(d,id)=>d.listings.find(l=>l.id===id)
const count=(db,sql,...v)=>db.prepare(sql).get(...v).n
const review='This listing is under review.'
const token='operator-token-0123456789'
// Hiding needs an operator (ADMIN_TOKEN); accounts in most tests are minutes old, so
// reporterAge 0 lets their reports count.
const moderated={adminToken:token,reporterAge:0}
const monthStart=t=>{const d=new Date(t);return Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1)}
const gone='This listing is no longer open.'

test('listings and offers carry trust stats for owner and sender',async t=>{
  const {user}=await setup(t)
  const before=Date.now()
  const buyer=await user('08000000001'),farmer=await user('08000000002'),other=await user('08000000003')
  await buyer('listings',listing)
  let l=(await other()).listings[0]
  // Member since: the month only (UTC).
  assert.equal(l.since,monthStart(before),'since '+l.since)
  assert.deepEqual([l.deals,l.rating,l.ratings,l.hidden],[0,null,0,0])
  await farmer('offers/1',offer)
  let o=mine(await buyer(),1)
  assert.deepEqual([o.deals,o.rating,o.ratings,o.rated,o.received],[0,null,0,null,null])
  assert.equal(o.since,monthStart(before))
  await buyer('decision/1',{status:'Accepted'})
  assert.equal((await other()).listings[0].deals,1)
  assert.equal(mine(await buyer(),1).deals,1)
  // A second deal with the roles swapped is still one counterparty each.
  await farmer('listings',{...listing,kind:'produce',title:'Paddy',method:'pickup'})
  const second=(await farmer()).listings.find(x=>x.title==='Paddy').id
  await buyer('offers/'+second,{...offer,cost:0})
  const id=(await buyer()).offers.find(x=>x.listing===second).id
  await farmer('decision/'+id,{status:'Accepted'})
  assert.equal(find(await other(),second).deals,1)
  assert.equal(mine(await farmer(),id).deals,1)
  // Pending offers are not deals; a deal with someone new is.
  await other('offers/'+second,{...offer,qty:10,cost:0})
  assert.equal(find(await other(),second).deals,1)
  const third=(await other()).offers[0].id
  await farmer('decision/'+third,{status:'Accepted'})
  assert.equal(find(await buyer(),second).deals,2)
  assert.equal(mine(await farmer(),third).deals,1)
})

// revealAfter 0: one-sided ratings count at once, so these tests can look at averages directly.
test('a rating counts once per author and subject: the latest one',async t=>{
  const {user,db}=await setup(t,false,':memory:',{revealAfter:0})
  const buyer=await user('08000000001'),farmer=await user('08000000002'),other=await user()
  await buyer('listings',listing)
  await farmer('offers/1',{...offer,qty:10})
  await buyer('decision/1',{status:'Accepted'})
  await farmer('offers/1',{...offer,qty:10})
  await buyer('decision/2',{status:'Accepted'})
  await farmer('review/1',{stars:5})
  await farmer('review/2',{stars:1})
  const stamp=(offer,created)=>db.prepare('UPDATE reviews SET created=? WHERE offer=?').run(created,offer)
  const shown=async()=>{const l=(await other()).listings[0];return [l.rating,l.ratings]}
  // Same timestamp: the later row wins (deterministic, no clock involved).
  stamp(1,1000); stamp(2,1000)
  assert.deepEqual(await shown(),[1,1])
  // Otherwise the most recent one wins, whichever row it is.
  stamp(1,2000)
  assert.deepEqual(await shown(),[5,1])
  // Re-rating through the API stamps it now, so it becomes the latest.
  stamp(1,1000); stamp(2,2000)
  await farmer('review/1',{stars:3})
  assert.deepEqual(await shown(),[3,1])
  // Per-offer values stay per offer.
  const d=await farmer()
  assert.deepEqual([mine(d,1).rated,mine(d,2).rated],[3,1])
  // Blind until you rate: the buyer sees the farmer's stars only on the deal they rated.
  assert.deepEqual([mine(await buyer(),1).received,mine(await buyer(),2).received],[null,null])
  await buyer('review/1',{stars:4})
  assert.deepEqual([mine(await buyer(),1).received,mine(await buyer(),2).received],[3,null])
})

test('ratings: the two parties of an accepted deal, once each, replaced on repeat',async t=>{
  const {user,db}=await setup(t,false,':memory:',{revealAfter:0})
  const buyer=await user('08000000001'),farmer=await user('08000000002'),other=await user('08000000003'),third=await user('08000000004'),guest=await user()
  await buyer('listings',listing)
  await farmer('offers/1',offer)
  await other('offers/1',{...offer,qty:30})
  assert.equal((await farmer('review/1',{stars:4},409)).error,'You can rate a deal once the offer is accepted.')
  await buyer('decision/1',{status:'Accepted'})
  for(const c of [other,third,guest]) assert.equal((await c('review/1',{stars:1},403)).error,'You cannot rate this deal.')
  await farmer('review/999',{stars:4},403)
  for(const stars of [0,6,3.5,'five',null,undefined]) await farmer('review/1',{stars},400)
  await farmer('review/1',{stars:4,comment:'x'.repeat(301)},400)
  await farmer('review/1',{stars:4,comment:'x'.repeat(300)})
  let d=await other()
  assert.deepEqual([d.listings[0].rating,d.listings[0].ratings],[4,1])
  assert.deepEqual([mine(await farmer(),1).rated,mine(await farmer(),1).received],[4,null])
  // The buyer has not rated yet, so the farmer's stars stay hidden from them.
  assert.deepEqual([mine(await buyer(),1).rated,mine(await buyer(),1).received,mine(await buyer(),1).receivedComment],[null,null,null])
  // Posting again replaces the earlier rating.
  await farmer('review/1',{stars:2,comment:'Late pickup'})
  assert.deepEqual([(await other()).listings[0].rating,(await other()).listings[0].ratings],[2,1])
  assert.deepEqual({...db.prepare('SELECT author,subject,stars,comment FROM reviews').get()},{author:(await farmer()).me.id,subject:(await buyer()).me.id,stars:2,comment:'Late pickup'})
  assert.equal(mine(await farmer(),1).ratedComment,'Late pickup')
  // The owner rates the sender: the subject is the other party, and both sides now see both.
  await buyer('review/1',{stars:5,comment:'Fair weight'})
  d=await buyer()
  assert.deepEqual([mine(d,1).rating,mine(d,1).ratings,mine(d,1).rated,mine(d,1).received],[5,1,5,2])
  assert.deepEqual([mine(d,1).ratedComment,mine(d,1).receivedComment],['Fair weight','Late pickup'])
  assert.deepEqual([mine(await farmer(),1).received,mine(await farmer(),1).receivedComment],[5,'Fair weight'])
  assert.equal(d.listings[0].rating,2)
  // Comments appear nowhere else: not on listings, not to third parties.
  for(const c of [other,third,guest]) assert.doesNotMatch(JSON.stringify(await c()),/Late pickup|Fair weight/)
  // Averages over several deals, to one decimal.
  await buyer('decision/2',{status:'Accepted'})
  await other('review/2',{stars:5})
  assert.equal((await third()).listings[0].rating,3.5)
  await farmer('review/1',{stars:4})
  await third('offers/1',{...offer,qty:10})
  await buyer('decision/3',{status:'Accepted'})
  await third('review/3',{stars:4})
  d=await guest()
  assert.equal(count(db,'SELECT COUNT(*) n FROM reviews'),4)
  void d
  const l=(await third()).listings[0]
  assert.deepEqual([l.rating,l.ratings,l.closed],[4.3,3,1])
  // A declined offer cannot be rated.
  await buyer('listings',{...listing,title:'More rice'})
  const more=(await buyer()).listings.find(x=>x.title==='More rice').id
  await farmer('offers/'+more,offer)
  const declined=(await farmer()).offers.find(x=>x.listing===more).id
  await buyer('decision/'+declined,{status:'Declined'})
  await farmer('review/'+declined,{stars:5},409)
})

test('sample owners have a join date but no deals or ratings, and practice deals never count',async t=>{
  const {user,db}=await setup(t,true)
  const farmer=await user('08000000002')
  const d=await farmer()
  assert.equal(d.listings.length,samples.length)
  for(const l of d.listings) {
    assert.ok(l.since<Date.now()-30*days && l.since>Date.now()-600*days && l.since===monthStart(l.since),l.title+' since')
    assert.deepEqual([l.deals,l.rating,l.ratings,l.hidden],[0,null,0,0],l.title)
  }
  await farmer('offers/1',{qty:10,price:500,note:''})
  const id=(await farmer()).offers[0].id
  // Even if a practice offer were accepted, it is not a deal and cannot be rated.
  db.prepare("UPDATE offers SET status='Accepted' WHERE id=?").run(id)
  assert.equal((await farmer('review/'+id,{stars:5},403)).error,'You cannot rate this deal.')
  const o=mine(await farmer(),id)
  assert.deepEqual([o.deals,find(await farmer(),1).deals],[0,0])
})

test('reports from enough registered people hide a listing from the public market',async t=>{
  const {user}=await setup(t,false,':memory:',moderated)
  const owner=await user('08000000001'),saver=await user('08000000002'),sender=await user('08000000003')
  const r1=await user('08000000004'),r2=await user('08000000005'),stranger=await user()
  await owner('listings',listing)
  await saver('saved/1',{save:true})
  await sender('offers/1',offer)
  const guests=[await user(),await user(),await user(),await user()]
  for(const g of guests) await g('report/1',{reason:'spam'})
  await r1('report/1',{reason:'misleading'})
  await r2('report/1',{reason:'spam'})
  // Four guests and two accounts: still public.
  assert.equal(find(await stranger(),1).hidden,0)
  // A guest who reported and then registers now counts as a registered reporter.
  await guests[0]('account/register',{name:'Late joiner',phone:'08000000006',password:'somethingsafe'})
  assert.equal(find(await stranger(),1),undefined)
  assert.equal(find(await r1(),1),undefined)
  for(const c of [owner,saver,sender]) assert.equal(find(await c(),1).hidden,1)
  // The owner still sees the pending offer.
  assert.equal(find(await owner(),1).pending,1)
  assert.equal((await sender()).offers[0].status,'Pending')
})

test('nothing moves forward on a listing under review; withdraw, decline and close still work',async t=>{
  const {user}=await setup(t,false,':memory:',{hideAfter:1,...moderated})
  const owner=await user('08000000001'),a=await user('08000000002'),b=await user('08000000003'),done=await user('08000000004'),reporter=await user('08000000005')
  await owner('listings',listing)
  await done('offers/1',{...offer,qty:10})
  await owner('decision/1',{status:'Accepted'})
  await a('offers/1',{...offer,qty:20})
  await b('offers/1',{...offer,qty:20})
  await owner('decision/3',{status:'Countered',price:930})
  await a('saved/1',{save:true})
  await reporter('report/1',{reason:'misleading'})
  assert.equal(find(await owner(),1).hidden,1)
  const refused=async(c,path,body)=>assert.equal((await c(path,body,409)).error,review,path)
  // A stranger (here the reporter) is not told it is under review: it is simply gone.
  for(const [path,body] of [['offers/1',{...offer,qty:5}],['saved/1',{save:true}]]) assert.equal((await reporter(path,body,409)).error,gone,path)
  assert.equal((await (await user())('saved/1',{save:true},409)).error,gone)
  await refused(owner,'decision/2',{status:'Accepted'})
  await refused(owner,'decision/2',{status:'Countered',price:990})
  await refused(b,'decision/3',{status:'Accepted',price:930})
  await refused(owner,'listings/1',{...listing,notes:'Fixed now'})
  // Unsaving is fine; saving again is not.
  assert.deepEqual((await a('saved/1',{save:false})).saved,[])
  await refused(a,'saved/1',{save:true})
  // The earlier deal can still be rated.
  await done('review/1',{stars:5})
  await a('decision/2',{status:'Withdrawn'})
  await owner('decision/3',{status:'Declined'})
  let d=await owner()
  assert.deepEqual([mine(d,2).status,mine(d,3).status,d.listings[0].qty,d.listings[0].notes],['Withdrawn','Declined',90,''])
  await refused(b,'offers/1',{...offer,qty:5})
  d=await owner('close/1',{})
  assert.equal(d.listings[0].closed,1)
})

test('REPORT_HIDE_AFTER=0 never hides, and sample listings are never hidden',async t=>{
  const off=await setup(t,false,':memory:',{hideAfter:0,...moderated})
  const owner=await off.user('08000000001')
  await owner('listings',listing)
  for(const phone of ['08000000002','08000000003','08000000004','08000000005']) await (await off.user(phone))('report/1',{reason:'spam'})
  const d=await (await off.user())()
  assert.equal(find(d,1).hidden,0)
  const demo=await setup(t,true,':memory:',{hideAfter:1,...moderated})
  const reporter=await demo.user('08000000001')
  await reporter('report/1',{reason:'spam'})
  assert.equal(find(await (await demo.user())(),1).hidden,0)
  await reporter('offers/1',{qty:10,price:500,note:''})
})

test('a rating counts in averages only once both sides rated, or after the reveal delay',async t=>{
  const {user,db}=await setup(t,false,':memory:',{revealAfter:hour})
  const buyer=await user('08000000001'),farmer=await user('08000000002'),other=await user()
  await buyer('listings',listing)
  for(const id of [1,2,3]) { await farmer('offers/1',{...offer,qty:10}); await buyer('decision/'+id,{status:'Accepted'}) }
  const buyerStats=async()=>{const l=(await other()).listings[0];return [l.rating,l.ratings]}
  const farmerStats=async()=>{const o=mine(await buyer(),1);return [o.rating,o.ratings]}
  // One side rated: their own `rated` shows, but the average does not move yet.
  await farmer('review/1',{stars:2})
  assert.equal(mine(await farmer(),1).rated,2)
  assert.deepEqual(await buyerStats(),[null,0])
  // Both sides rated deal 1: both reviews count.
  await buyer('review/1',{stars:5})
  assert.deepEqual([await buyerStats(),await farmerStats()],[[2,1],[5,1]])
  // A newer one-sided rating does not replace the revealed one until it is revealed.
  await farmer('review/2',{stars:4})
  assert.deepEqual(await buyerStats(),[2,1])
  // After the delay it counts on its own (and, being the latest from that author, replaces 2).
  db.prepare('UPDATE reviews SET created=? WHERE offer=1').run(Date.now()-3*hour)
  db.prepare('UPDATE reviews SET created=? WHERE offer=2').run(Date.now()-2*hour)
  assert.deepEqual(await buyerStats(),[4,1])
  // Default delay is 14 days.
  const fresh=await setup(t)
  const b=await fresh.user('08000000001'),f=await fresh.user('08000000002'),o=await fresh.user()
  await b('listings',listing); await f('offers/1',{...offer,qty:10}); await b('decision/1',{status:'Accepted'})
  await f('review/1',{stars:3})
  const shown=async()=>{const l=(await o()).listings[0];return [l.rating,l.ratings]}
  assert.deepEqual(await shown(),[null,0])
  fresh.db.prepare('UPDATE reviews SET created=?').run(Date.now()-13*days)
  assert.deepEqual(await shown(),[null,0])
  fresh.db.prepare('UPDATE reviews SET created=?').run(Date.now()-14*days-1000)
  assert.deepEqual(await shown(),[3,1])
})

test('prices and quantities are capped on new listings, edits, offers and counters',async t=>{
  const {user,db}=await setup(t)
  const buyer=await user('08000000001'),farmer=await user('08000000002')
  const priceCap='Enter a price up to ₦100,000 per kg.', qtyCap='Enter a quantity up to 1,000,000 kg.'
  const refused=async(c,path,body,message)=>assert.equal((await c(path,body,400)).error,message,path+' '+JSON.stringify(body))
  await refused(buyer,'listings',{...listing,price:100001},priceCap)
  await refused(buyer,'listings',{...listing,qty:1000001},qtyCap)
  for(const bad of [0,-5,1.5,'abc',null]) assert.equal((await buyer('listings',{...listing,price:bad},400)).error,'Enter a whole number of at least 1.')
  await buyer('listings',{...listing,price:100000,qty:1000000})
  await refused(buyer,'listings/1',{...listing,price:100001},priceCap)
  await refused(buyer,'listings/1',{...listing,qty:1000001},qtyCap)
  await refused(farmer,'offers/1',{...offer,price:100001},priceCap)
  await refused(farmer,'offers/1',{...offer,qty:1000001},qtyCap)
  await farmer('offers/1',{...offer,price:100000})
  await refused(buyer,'decision/1',{status:'Countered',price:100001},priceCap)
  await buyer('decision/1',{status:'Countered',price:99999})
  // Rows stored before the caps still work: accept, decline and close.
  db.prepare('UPDATE listings SET qty=5000000,price=900000 WHERE id=1').run()
  db.prepare("INSERT INTO offers(listing,sender,qty,price,cost,note,updated,counter) SELECT 1,sender,2000000,500000,0,'',1,NULL FROM offers WHERE id=1").run()
  db.prepare("INSERT INTO offers(listing,sender,qty,price,cost,note,updated,counter) SELECT 1,sender,3000000,700000,0,'',1,NULL FROM offers WHERE id=1").run()
  db.prepare("UPDATE offers SET status='Withdrawn' WHERE id=1").run()
  let d=await buyer('decision/2',{status:'Accepted'})
  assert.deepEqual([mine(d,2).status,mine(d,2).price,d.listings[0].qty],['Accepted',500000,3000000])
  d=await buyer('decision/3',{status:'Declined'})
  assert.equal(mine(d,3).status,'Declined')
  // An edit has to come down under the caps; closing does not.
  await refused(buyer,'listings/1',{...listing,qty:3000000},qtyCap)
  d=await buyer('close/1',{})
  assert.equal(d.listings[0].closed,1)
})

test('auto-hide is off without an operator token, whatever REPORT_HIDE_AFTER says',async t=>{
  for(const [options,expected] of [[{hideAfter:1,reporterAge:0},0],[{hideAfter:1,reporterAge:0,adminToken:'fifteen-chars!!'},0],[{adminToken:token},3],[{adminToken:token,hideAfter:'abc'},3],[{adminToken:token,hideAfter:'0'},0]])
    assert.equal(createApi(':memory:',false,options).hideAfter,expected,JSON.stringify(options))
  const {user}=await setup(t,false,':memory:',{hideAfter:1,reporterAge:0})
  const owner=await user('08000000001'),reporter=await user('08000000002')
  await owner('listings',listing)
  await reporter('report/1',{reason:'spam'})
  assert.equal(find(await (await user())(),1).hidden,0)
})

test('repeated bad operator tokens hit the per-address limit',async t=>{
  const {operator}=await setup(t,false,':memory:',{adminToken:token})
  const wrong=operator('operator-token-9999999999')
  for(let i=0;i<15;i++) await wrong('reports',undefined,401)
  assert.equal((await wrong('reports',undefined,429)).error,'Too many attempts. Try again in a minute.')
  // The real token is not affected (only failures are counted).
  await operator(token)('reports')
})

test('operator routes: off unless ADMIN_TOKEN has 16+ chars, bearer auth, never mint guests',async t=>{
  for(const adminToken of [undefined,'','fifteen-chars!!']) {
    const {operator,db}=await setup(t,false,':memory:',{adminToken})
    const users=count(db,'SELECT COUNT(*) n FROM users')
    const call=operator(adminToken||token)
    assert.equal((await call('reports',undefined,404)).error,'Not found.')
    await call('reports/1',{action:'dismiss'},404)
    assert.equal(call.response.headers.get('set-cookie'),null)
    assert.equal(count(db,'SELECT COUNT(*) n FROM users'),users)
  }
  const {operator,db}=await setup(t,false,':memory:',{adminToken:token})
  const users=count(db,'SELECT COUNT(*) n FROM users')
  for(const wrong of ['operator-token-0123456780','short','x'.repeat(200),'']) {
    const call=operator(wrong)
    assert.equal((await call('reports',undefined,401)).error,'Invalid operator token.')
    assert.equal(call.response.headers.get('www-authenticate'),'Bearer')
  }
  await operator()('reports',undefined,401,{authorization:'Basic '+token})
  await operator()('reports',undefined,401,{authorization:token})
  const call=operator(token)
  assert.deepEqual(await call('reports'),{listings:[]})
  assert.equal(call.response.headers.get('set-cookie'),null)
  assert.equal(call.response.headers.get('cache-control'),'no-store')
  await call('nothing',undefined,404)
  await call('reports/1',{action:'dismiss'},403,{'content-type':'text/plain'})
  await call('reports/1',{action:'dismiss'},404)
  assert.equal(count(db,'SELECT COUNT(*) n FROM users'),users)
  assert.equal(count(db,'SELECT COUNT(*) n FROM sessions'),0)
})

test('operators see the report queue, dismiss reports and remove listings',async t=>{
  const {user,operator,db}=await setup(t,false,':memory:',{adminToken:token,...moderated})
  const call=operator(token)
  const owner=await user('08000000001'),buyer=await user('08000000002'),stranger=await user()
  const reporters=[await user('08000000003'),await user('08000000004'),await user('08000000005')]
  await owner('listings',listing)
  await owner('listings',{...listing,title:'Second rice'})
  const second=(await owner()).listings.find(l=>l.title==='Second rice').id
  await buyer('offers/'+second,offer)
  await stranger('report/1',{reason:'spam'})
  for(const r of reporters) await r('report/1',{reason:'misleading',details:'Wrong price'})
  // Once hidden, people who cannot see it can no longer report it.
  await (await user())('report/1',{reason:'spam'},404)
  await reporters[0]('report/'+second,{reason:'duplicate'})
  let q=await call('reports')
  assert.deepEqual(q.listings.map(l=>[l.id,l.reports.length,l.hidden,l.closed]),[[1,4,1,0],[second,1,0,0]])
  const first=q.listings[0]
  assert.deepEqual([first.title,first.kind,first.crop,first.town,first.state,first.owner,first.ownerName],['Local rice','request','rice','Minna','Niger',(await owner()).me.id,'User 01'])
  assert.deepEqual(first.reports.map(r=>r.registered),[true,true,true,false])
  assert.deepEqual(Object.keys(first.reports[0]).sort(),['created','details','dismissed','reason','registered'])
  assert.equal(first.reports[0].dismissed,null)
  assert.equal(find(await stranger(),1),undefined)
  await call('reports/1',{action:'ban'},400)
  await call('reports/999',{action:'dismiss'},404)
  // Dismiss: visible again, off the queue, and the same people cannot hide it again.
  q=await call('reports/1',{action:'dismiss'})
  assert.deepEqual(q.listings.map(l=>l.id),[second])
  assert.equal(find(await stranger(),1).hidden,0)
  for(const r of reporters) await r('report/1',{reason:'spam'})
  assert.equal(find(await stranger(),1).hidden,0)
  assert.equal(count(db,'SELECT COUNT(*) n FROM reports WHERE listing=1'),4)
  assert.deepEqual((await reporters[0]()).reported.sort((a,b)=>a-b),[1,second])
  // Remove: closed, pending offers closed, reports kept for the record.
  q=await call('reports/'+second,{action:'remove'})
  assert.deepEqual(q.listings,[])
  const d=await buyer()
  assert.equal(find(d,second).closed,1)
  assert.equal(d.offers[0].status,'Closed')
  assert.equal(count(db,'SELECT COUNT(*) n FROM reports WHERE listing=?',second),1)
  assert.equal(find(await stranger(),second),undefined)
  // An expired listing also leaves the default queue.
  await owner('listings',{...listing,title:'Third rice'})
  const third=(await owner()).listings.find(l=>l.title==='Third rice').id
  await stranger('report/'+third,{reason:'spam'})
  assert.deepEqual((await call('reports')).listings.map(l=>l.id),[third])
  db.prepare('UPDATE listings SET deadline=? WHERE id=?').run(day(-1),third)
  assert.deepEqual((await call('reports')).listings,[])
  // ?all=1 shows everything, dismissed reports included, open listings first.
  q=await call('reports?all=1')
  assert.deepEqual(q.listings.map(l=>[l.id,l.closed,l.reports.length]),[[1,0,4],[third,0,1],[second,1,1]])
  assert.ok(q.listings[0].reports.every(r=>r.dismissed>0))
  assert.equal(q.listings[1].reports[0].dismissed,null)
  assert.deepEqual((await call('reports/'+third+'?all=1',{action:'dismiss'})).listings.map(l=>l.id),[1,third,second])
})

test('only registered reporters whose accounts are a day old count toward hiding',async t=>{
  const {user,db}=await setup(t,false,':memory:',{hideAfter:2,adminToken:token})
  const owner=await user('08000000001'),young=await user('08000000002'),dealer=await user('08000000003'),stranger=await user()
  const idOf=async c=>(await c()).me.id
  const age=(c,ms)=>idOf(c).then(id=>db.prepare('UPDATE users SET created=? WHERE id=?').run(ms==null?null:Date.now()-ms,id))
  await owner('listings',listing)
  await owner('listings',{...listing,title:'Deal rice'})
  await young('report/1',{reason:'spam'})
  await dealer('report/1',{reason:'spam'})
  const hidden=async()=>find(await stranger(),1)?.hidden ?? 'gone'
  assert.equal(await hidden(),0)
  // 23 hours is not old enough; 25 hours is.
  await age(young,23*3600000)
  assert.equal(await hidden(),0)
  await age(young,25*3600000)
  assert.equal(await hidden(),0)
  // A completed deal does not make a new account count (self-dealing is cheap).
  await dealer('offers/2',{...offer,qty:10})
  await owner('decision/1',{status:'Accepted'})
  assert.equal(await hidden(),0)
  await age(dealer,25*3600000)
  assert.equal(await hidden(),'gone')
  // An account from before v1.3 (no date) counts as old.
  await age(young,null)
  assert.equal(await hidden(),'gone')
  await age(young,0)
  assert.equal(await hidden(),0)
})

test('reports are only accepted for listings the reporter can see',async t=>{
  const {user,db}=await setup(t,false,':memory:',{hideAfter:1,...moderated})
  const owner=await user('08000000001'),sender=await user('08000000002'),saver=await user('08000000003'),stranger=await user()
  for(const title of ['Open','Closed','Expired','Hidden']) await owner('listings',{...listing,title})
  const id=Object.fromEntries((await owner()).listings.map(l=>[l.title,l.id]))
  await sender('offers/'+id.Closed,offer)
  await saver('saved/'+id.Closed,{save:true})
  await saver('saved/'+id.Expired,{save:true})
  await owner('close/'+id.Closed,{})
  db.prepare('UPDATE listings SET deadline=? WHERE id=?').run(day(-1),id.Expired)
  await saver('report/'+id.Hidden,{reason:'spam'})
  const gone='This listing is no longer available.'
  for(const k of ['Closed','Expired','Hidden']) assert.equal((await stranger('report/'+id[k],{reason:'spam'},404)).error,gone,k)
  await stranger('report/999',{reason:'spam'},404)
  await stranger('report/'+id.Open,{reason:'spam'})
  // People who still see a listing in their market can report it.
  await sender('report/'+id.Closed,{reason:'misleading'})
  await saver('report/'+id.Closed,{reason:'misleading'})
  await saver('report/'+id.Expired,{reason:'other'})
  assert.equal(count(db,'SELECT COUNT(*) n FROM reports WHERE user IS NOT NULL'),5)
})

test('each user may file 10 new reports an hour; repeats do not count',async t=>{
  const {user}=await setup(t,false,':memory:',{limits:{reports:2}})
  const owner=await user('08000000001'),guest=await user()
  for(let i=0;i<3;i++) await owner('listings',{...listing,title:'Rice '+i})
  await guest('report/1',{reason:'spam'})
  await guest('report/1',{reason:'spam'})
  await guest('report/2',{reason:'rude'},400)
  await guest('report/2',{reason:'spam'})
  assert.equal((await guest('report/3',{reason:'spam'},429)).error,'You can send up to 2 reports an hour. Try again later.')
  await (await user())('report/3',{reason:'spam'})
  const defaults=await setup(t)
  const many=await defaults.user('08000000001'),reporter=await defaults.user()
  for(let i=0;i<11;i++) await many('listings',{...listing,title:'Rice '+i},i<10?200:429)
  await defaults.user('08000000002').then(c=>c('listings',{...listing,title:'Rice 10'}))
  for(let i=1;i<=10;i++) await reporter('report/'+i,{reason:'spam'})
  assert.equal((await reporter('report/11',{reason:'spam'},429)).error,'You can send up to 10 reports an hour. Try again later.')
})

test('the sign-in lock is per number and address: elsewhere the farmer can still sign in',async t=>{
  const {user}=await setup(t,false,':memory:',{limits:{lockout:3}},true)
  const phone='08000000001'
  const at=ip=>({'x-forwarded-for':ip})
  const farmer=await user(phone,'',at('10.0.0.1'))
  const attacker=await user(null,'',at('10.0.0.66'))
  for(let i=0;i<3;i++) await attacker('account/login',{phone,password:'wrong-password'},401)
  await attacker('account/login',{phone,password:'somethingsafe'},429)
  // The farmer's own phone, on its own address, is not locked.
  await farmer('account/logout',{})
  await farmer('account/login',{phone,password:'somethingsafe'})
  // Wrong current passwords lock that number on that address only.
  for(let i=0;i<3;i++) await farmer('account/password',{current:'nope-nope',password:'newpassword'},401)
  await farmer('account/password',{current:'somethingsafe',password:'newpassword'},429)
  await (await user(null,'',at('10.0.0.2')))('account/login',{phone,password:'somethingsafe'})
})

test('a parallel burst of sign-ins cannot get past the lock',async t=>{
  const {user}=await setup(t,false,':memory:',{limits:{lockout:2}})
  const phone='08000000001'
  await user(phone)
  const clients=[]
  for(let i=0;i<10;i++) clients.push(await user())
  const statuses=await Promise.all(clients.map(async(c,i)=>{
    try { await c('account/login',{phone,password:i===9?'somethingsafe':'wrong-password-'+i},429); return 429 }
    catch { return 'passed' }
  }))
  // Only the two reserved attempts get to the password check; everything else is refused at once.
  assert.equal(statuses.filter(s=>s===429).length,8)
})

test('new guests are limited per address and sign-in leaves session cleanup to housekeeping',async t=>{
  const {db,url}=await setup(t)
  for(let i=0;i<60;i++) assert.equal((await fetch(url+'market')).status,200)
  const r=await fetch(url+'market')
  assert.equal(r.status,429)
  assert.equal((await r.json()).error,'Too many new visits. Try again in a minute.')
  assert.equal(count(db,'SELECT COUNT(*) n FROM users'),60)
  // A visitor who already has a session is unaffected.
  const known=await fetch(url+'market',{headers:{cookie:'farmlink='+db.prepare('SELECT token FROM sessions LIMIT 1').get().token}})
  assert.equal(known.status,200)
  const fresh=await setup(t)
  fresh.db.prepare('INSERT INTO sessions VALUES (?,?,?)').run('c'.repeat(64),999,Date.now()-1)
  await fresh.user('08000000001')
  assert.equal(count(fresh.db,'SELECT COUNT(*) n FROM sessions WHERE expires<=?',Date.now()),1)
  assert.equal(fresh.api.maintain().sessions,1)
  assert.ok(fresh.db.prepare("SELECT name FROM sqlite_master WHERE name='sessions_expires'").get())
})

test('the public market is capped; own, saved and offered-on listings always come',async t=>{
  const {user}=await setup(t,false,':memory:',{marketCap:3})
  const owner=await user('08000000001'),visitor=await user('08000000002')
  for(let i=1;i<=5;i++) await owner('listings',{...listing,title:'Rice '+i})
  let d=await visitor()
  assert.deepEqual([d.listings.map(l=>l.title),d.more],[['Rice 5','Rice 4','Rice 3'],true])
  // Listing 1 is past the cap but the visitor saved it; listing 2 has their offer.
  await visitor('saved/1',{save:true})
  await visitor('offers/2',{...offer,qty:5})
  d=await visitor()
  assert.deepEqual([d.listings.map(l=>l.title),d.more],[['Rice 5','Rice 4','Rice 3','Rice 2','Rice 1'],false])
  // The owner always sees all of their own.
  assert.deepEqual([(await owner()).listings.length,(await owner()).more],[5,false])
  await visitor('listings',{...listing,title:'Mine'})
  d=await visitor()
  assert.deepEqual([d.listings.length,d.more],[6,false])
  await owner('listings',{...listing,title:'Rice 6'})
  d=await visitor()
  assert.deepEqual([d.listings.map(l=>l.title),d.more],[['Rice 6','Mine','Rice 5','Rice 4','Rice 2','Rice 1'],true])
})

test('X-Forwarded-For without TRUST_PROXY is warned about once',async t=>{
  const warn=t.mock.method(console,'warn',()=>{})
  const plain=await setup(t)
  for(let i=0;i<3;i++) await (await fetch(plain.url+'market',{headers:{'x-forwarded-for':'10.1.1.'+i}})).arrayBuffer()
  assert.equal(warn.mock.callCount(),1)
  assert.match(warn.mock.calls[0].arguments[0],/TRUST_PROXY/)
  const proxied=await setup(t,false,':memory:',{},true)
  await (await fetch(proxied.url+'market',{headers:{'x-forwarded-for':'10.1.1.9'}})).arrayBuffer()
  assert.equal(warn.mock.callCount(),1)
})

test('the market stays fast with thousands of listings, offers and reports',async t=>{
  const {user,db}=await setup(t,false,':memory:',moderated)
  const now=Date.now(), people=300
  db.exec('BEGIN')
  const u=db.prepare("INSERT INTO users(name,phone,salt,password,created) VALUES (?,?,'s',x'00',?)")
  for(let i=0;i<people;i++) u.run('U'+i,'0809'+String(1000000+i),now-(i%2)*30*days)
  const l=db.prepare("INSERT INTO listings(owner,kind,crop,title,qty,price,town,state,method,deadline,notes,created,closed) VALUES (?,'request','rice',?,1000,900,'Minna','Niger','pickup',?,'',?,?)")
  for(let i=0;i<2000;i++) l.run(1+i%people,'L'+i,day(5),now-i*1000,i%4===0?1:0)
  const o=db.prepare("INSERT INTO offers(listing,sender,qty,price,cost,note,status,updated) VALUES (?,?,1,900,0,'',?,?)")
  for(let i=0;i<10000;i++) o.run(1+(i*7)%2000,1+(i*13)%people,['Pending','Accepted','Declined','Withdrawn'][i%4],now-i)
  const v=db.prepare("INSERT INTO reviews(offer,author,subject,stars,comment,created) SELECT id,sender,(SELECT owner FROM listings WHERE id=listing),1+id%5,'',? FROM offers WHERE status='Accepted' AND id%3=0")
  v.run(now)
  const r=db.prepare("INSERT OR IGNORE INTO reports(user,listing,reason,details,created) VALUES (?,?,'spam','',?)")
  for(let i=0;i<1000;i++) r.run(1+(i*17)%people,1+i%400,now)
  db.exec('COMMIT')
  const visitor=await user('08000000001')
  await visitor()
  const times=[]
  for(let i=0;i<3;i++) { const start=performance.now(); const d=await visitor(); times.push(performance.now()-start); assert.equal(d.listings.length,500); assert.equal(d.more,true) }
  times.sort((a,b)=>a-b)
  // About 150 ms on the slow development laptop, also under the full parallel suite; the
  // budget is roughly 3x that. Before round 3 this shape of data took several seconds.
  assert.ok(times[1]<500,'median GET /market took '+times[1].toFixed(0)+' ms')
  t.diagnostic('median GET /market ms: '+times[1].toFixed(0))
})

test('unknown GET paths answer 404 without creating a guest',async t=>{
  const {db,url,user}=await setup(t)
  const users=()=>count(db,'SELECT COUNT(*) n FROM users')
  for(const path of ['nothing','wp-login.php','market/extra','admin']) {
    const r=await fetch(url+path)
    assert.equal(r.status,404,path)
    assert.equal((await r.json()).error,'Not found.')
    assert.equal(r.headers.get('set-cookie'),null,path)
  }
  assert.equal(users(),0)
  const r=await fetch(url+'market/')
  assert.equal(r.status,200)
  assert.ok(r.headers.get('set-cookie'))
  assert.equal(users(),1)
  // With a session, unknown paths are still 404 and add nobody.
  const guest=await user()
  await guest('nothing',undefined,404)
  assert.equal(users(),2)
})

test('per-user write limits: listings, offers and ratings',async t=>{
  const {user}=await setup(t,false,':memory:',{limits:{offers:2,reviews:2}})
  const buyer=await user('08000000001'),farmer=await user('08000000002'),other=await user('08000000003')
  // Refused posts do not count toward the limit.
  await buyer('listings',{...listing,crop:'gold'},400)
  for(let i=0;i<10;i++) await buyer('listings',{...listing,title:'Rice '+i})
  assert.equal((await buyer('listings',listing,429)).error,'You can post up to 10 listings an hour. Try again later.')
  await other('listings',listing)
  await farmer('offers/1',{...offer,qty:1000},400)
  await farmer('offers/1',offer)
  await farmer('decision/1',{status:'Withdrawn'})
  await farmer('offers/1',offer)
  assert.equal((await farmer('offers/2',offer,429)).error,'You can send up to 2 offers an hour. Try again later.')
  await other('offers/2',offer)
  await buyer('decision/2',{status:'Accepted'})
  await farmer('review/2',{stars:9},400)
  await farmer('review/2',{stars:4})
  await farmer('review/2',{stars:5})
  assert.equal((await farmer('review/2',{stars:3},429)).error,'You can leave up to 2 ratings an hour. Try again later.')
  await buyer('review/2',{stars:5})
})

test('failed sign-ins lock a phone number; the right password is refused while locked',async t=>{
  const {user}=await setup(t)
  const phone='08000000001'
  await user(phone)
  await user('08000000002')
  const visitor=await user()
  for(let i=0;i<10;i++) await visitor('account/login',{phone,password:'wrong-password'},401)
  assert.equal((await visitor('account/login',{phone:'+234 800 000 0001',password:'somethingsafe'},429)).error,'Too many failed sign-ins for this number. Try again in 15 minutes.')
  // Another number from the same address is unaffected.
  await visitor('account/login',{phone:'08000000002',password:'somethingsafe'})
})

test('the lock clears on a successful sign-in',async t=>{
  const {user}=await setup(t,false,':memory:',{limits:{lockout:3}})
  const phone='08000000001'
  await user(phone)
  const visitor=await user()
  const login=(password,status=200)=>visitor('account/login',{phone,password},status)
  for(let round=0;round<2;round++) {
    await login('wrong-password',401); await login('wrong-password',401)
    await login('somethingsafe')
    await visitor('account/logout',{})
  }
  for(let i=0;i<3;i++) await login('wrong-password',401)
  await login('somethingsafe',429)
})

test('the lock expires after its window',async t=>{
  // scrypt is slow on some machines, so one failure locks and the window is checked right after.
  const {user}=await setup(t,false,':memory:',{limits:{lockout:1,lockoutWindow:1500}})
  const phone='08000000001'
  await user(phone)
  const visitor=await user()
  await visitor('account/login',{phone,password:'wrong-password'},401)
  await visitor('account/login',{phone,password:'somethingsafe'},429)
  await sleep(1600)
  assert.equal((await visitor('account/login',{phone,password:'somethingsafe'})).me.phone,phone)
})

test('wrong current passwords count toward the same lock',async t=>{
  const {user}=await setup(t,false,':memory:',{limits:{lockout:3}})
  const phone='08000000001'
  const farmer=await user(phone)
  for(let i=0;i<3;i++) await farmer('account/password',{current:'nope-nope',password:'newpassword'},401)
  await farmer('account/password',{current:'somethingsafe',password:'newpassword'},429)
  await (await user())('account/login',{phone,password:'somethingsafe'},429)
})

test('users.created is set for guests and reset at registration',async t=>{
  const {user,db}=await setup(t)
  const before=Date.now()
  const visitor=await user()
  const id=(await visitor()).me.id
  const created=()=>db.prepare('SELECT created FROM users WHERE id=?').get(id).created
  assert.ok(created()>=before && created()<=Date.now())
  db.prepare('UPDATE users SET created=1 WHERE id=?').run(id)
  const registered=Date.now()
  await visitor('account/register',{name:'New farmer',phone:'08000000001',password:'somethingsafe'})
  assert.ok(created()>=registered,'reset to registration time')
  await visitor('account/logout',{})
  const guest=(await visitor()).me.id
  assert.ok(db.prepare('SELECT created FROM users WHERE id=?').get(guest).created>=registered)
  assert.equal(db.prepare('SELECT COUNT(*) n FROM users WHERE created IS NULL').get().n,0)
})

// Schemas exactly as earlier releases created them.
const baselineSchema=`
  PRAGMA journal_mode=WAL;
  CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT, phone TEXT UNIQUE, salt TEXT, password BLOB, seen INTEGER DEFAULT 0);
  CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user INTEGER, expires INTEGER);
  CREATE TABLE IF NOT EXISTS listings(id INTEGER PRIMARY KEY, owner INTEGER, kind TEXT, crop TEXT, title TEXT, qty INTEGER, price INTEGER, town TEXT, state TEXT, method TEXT, deadline TEXT, notes TEXT, created INTEGER, demo INTEGER DEFAULT 0, closed INTEGER DEFAULT 0);
  CREATE TABLE IF NOT EXISTS saved(user INTEGER, listing INTEGER, PRIMARY KEY(user, listing));
  CREATE TABLE IF NOT EXISTS offers(id INTEGER PRIMARY KEY, listing INTEGER, sender INTEGER, qty INTEGER, price INTEGER, cost INTEGER, note TEXT, status TEXT DEFAULT 'Pending', updated INTEGER);
`
const v11Schema=baselineSchema+`
  CREATE TABLE IF NOT EXISTS reports(user INTEGER, listing INTEGER, reason TEXT, details TEXT, created INTEGER, PRIMARY KEY(user, listing));
  ALTER TABLE listings ADD COLUMN updated INTEGER;
  ALTER TABLE offers ADD COLUMN counter INTEGER;
`
const v12Schema=`
  PRAGMA journal_mode=WAL;
  CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, phone TEXT UNIQUE, salt TEXT, password BLOB, seen INTEGER DEFAULT 0);
  CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user INTEGER, expires INTEGER);
  CREATE TABLE IF NOT EXISTS listings(id INTEGER PRIMARY KEY, owner INTEGER, kind TEXT, crop TEXT, title TEXT, qty INTEGER, price INTEGER, town TEXT, state TEXT, method TEXT, deadline TEXT, notes TEXT, created INTEGER, demo INTEGER DEFAULT 0, closed INTEGER DEFAULT 0, updated INTEGER);
  CREATE TABLE IF NOT EXISTS saved(user INTEGER, listing INTEGER, PRIMARY KEY(user, listing));
  CREATE TABLE IF NOT EXISTS offers(id INTEGER PRIMARY KEY, listing INTEGER, sender INTEGER, qty INTEGER, price INTEGER, cost INTEGER, note TEXT, status TEXT DEFAULT 'Pending', updated INTEGER, counter INTEGER);
  CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY, user INTEGER, listing INTEGER NOT NULL, reason TEXT, details TEXT, created INTEGER, UNIQUE(user, listing));
`
function oldFile(name,schema,fill) {
  mkdirSync(scratch,{recursive:true})
  const path=join(scratch,'v13-'+name+'-'+process.pid+'.sqlite')
  const files=[path,path+'-wal',path+'-shm']
  for(const f of files) rmSync(f,{force:true})
  const old=new DatabaseSync(path)
  old.exec(schema)
  fill(old)
  old.close()
  return {path,files}
}
const later=()=>Date.now()+days

for(const [name,schema] of [['baseline',baselineSchema],['v11',v11Schema],['v12',v12Schema]]) {
  test(`a ${name} database gains users.created, reviews and dismissed reports`,async t=>{
    const {path,files}=oldFile(name,schema,old=>{
      old.prepare("INSERT INTO users(id,name,phone,salt,password) VALUES (1,'Old buyer','08000000001','x',x'00'),(2,'Old farmer','08000000002','y',x'00')").run()
      old.prepare('INSERT INTO sessions VALUES (?,1,?),(?,2,?)').run('a'.repeat(64),later(),'b'.repeat(64),later())
      old.prepare("INSERT INTO listings(id,owner,kind,crop,title,qty,price,town,state,method,deadline,notes,created) VALUES (1,1,'request','rice','Old rice',100,900,'Minna','Niger','pickup',?,'',1)").run(day(4))
      old.prepare("INSERT INTO offers(listing,sender,qty,price,cost,note,updated) VALUES (1,2,40,850,0,'',1)").run()
      if(name!=='baseline') old.prepare("INSERT INTO reports(user,listing,reason,details,created) VALUES (2,1,'spam','',1)").run()
    })
    const {user,db}=await setup(t,false,path,{hideAfter:1,adminToken:token,revealAfter:0})
    t.after(()=>{db.close();for(const f of files) rmSync(f,{force:true})})
    const cols=table=>db.prepare(`PRAGMA table_info(${table})`).all().map(c=>c.name)
    assert.ok(cols('users').includes('created'))
    assert.ok(cols('reports').includes('dismissed'))
    assert.match(db.prepare("SELECT sql FROM sqlite_master WHERE name='users'").get().sql,/AUTOINCREMENT/)
    assert.deepEqual(db.prepare('SELECT created FROM users ORDER BY id').all().map(u=>u.created),[null,null])
    const buyer=await user(null,'farmlink='+'a'.repeat(64)),farmer=await user(null,'farmlink='+'b'.repeat(64))
    let d=await buyer()
    assert.deepEqual([d.listings[0].since,d.listings[0].deals,d.listings[0].rating,d.listings[0].hidden],[null,0,null,name==='baseline'?0:1])
    assert.ok((await (await user())()).me.id>2)
    // The old report by a registered user counts toward hiding; clear it to go on.
    if(name!=='baseline') db.prepare('DELETE FROM reports').run()
    assert.equal(db.prepare('SELECT COUNT(*) n FROM users WHERE created IS NULL').get().n,2)
    // The migrated deal works end to end with the new features.
    d=await buyer('decision/1',{status:'Accepted'})
    assert.equal(d.offers[0].deals,1)
    await farmer('review/1',{stars:4})
    assert.equal((await buyer()).listings[0].rating,4)
  })
}

test('created values survive the users rebuild',async t=>{
  // Not a released schema: a baseline users table that already has the column.
  const {path,files}=oldFile('rebuild',baselineSchema+'ALTER TABLE users ADD COLUMN created INTEGER;',old=>{
    old.prepare("INSERT INTO users(id,name,created) VALUES (1,'Early',12345),(2,'Unknown',NULL)").run()
    old.prepare('INSERT INTO sessions VALUES (?,1,?),(?,2,?)').run('a'.repeat(64),later(),'b'.repeat(64),later())
  })
  const {db}=await setup(t,false,path)
  t.after(()=>{db.close();for(const f of files) rmSync(f,{force:true})})
  assert.match(db.prepare("SELECT sql FROM sqlite_master WHERE name='users'").get().sql,/AUTOINCREMENT/)
  assert.deepEqual(db.prepare('SELECT id,created FROM users ORDER BY id').all().map(u=>[u.id,u.created]),[[1,12345],[2,null]])
})

// The sample list as v1.2 shipped it: the first 21 rows, kind by position.
function seedOld(db) {
  samples.slice(0,21).forEach(([crop,title,qty,price,town,state,method,days,name,notes],i)=>{
    const owner=db.prepare('INSERT INTO users(name) VALUES (?)').run(name).lastInsertRowid
    db.prepare('INSERT INTO listings (owner,kind,crop,title,qty,price,town,state,method,deadline,notes,created,demo) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,1)')
      .run(owner,i<12?'request':'produce',crop,title,qty,price,town,state,method,day(days),notes,Date.now()-(i+1)*2700000)
  })
}

test('a database seeded with the original 21 samples is topped up once',async t=>{
  const {path,files}=oldFile('topup',v12Schema,old=>{
    seedOld(old)
    // One sample was filled and one closed by hand; neither comes back.
    old.prepare('UPDATE listings SET closed=1,qty=0 WHERE id=2').run()
    old.prepare('UPDATE listings SET closed=1 WHERE id=5').run()
    old.prepare("INSERT INTO users(id,name,phone) VALUES (100,'Real buyer','08000000009')").run()
    old.prepare("INSERT INTO listings(id,owner,kind,crop,title,qty,price,town,state,method,deadline,notes,created) VALUES (30,100,'request','rice','Real rice',100,900,'Minna','Niger','pickup',?,'',1)").run(day(4))
  })
  t.after(()=>{for(const f of files) rmSync(f,{force:true})})
  const keys=db=>db.prepare('SELECT kind,title,town FROM listings WHERE demo=1 ORDER BY id').all().map(l=>l.kind+'|'+l.title+'|'+l.town)
  const before=new DatabaseSync(path)
  const oldRows=before.prepare('SELECT * FROM listings ORDER BY id').all().map(r=>({...r}))
  before.close()
  // DEMO=0 adds nothing.
  let api=createApi(path,false)
  assert.equal(keys(api.db).length,21)
  api.db.close()
  api=createApi(path,true)
  const db=api.db
  assert.deepEqual(keys(db).sort(),samples.map(sampleKey).sort())
  assert.equal(new Set(keys(db)).size,samples.length)
  // Old rows are untouched (same ids, deadlines, closed flags); the real listing is still there.
  const same=db.prepare('SELECT * FROM listings WHERE id<=30 ORDER BY id').all().map(r=>({...r}))
  assert.deepEqual(same,oldRows)
  assert.deepEqual([find({listings:same},2).closed,find({listings:same},5).closed],[1,1])
  // Every sample owner, old ones included, now has a join date in the past, as on a fresh database.
  const joined=db=>db.prepare('SELECT u.id,u.created FROM users u JOIN listings l ON l.owner=u.id WHERE l.demo=1 ORDER BY u.id').all().map(u=>[u.id,u.created])
  const dates=joined(db)
  assert.equal(dates.length,samples.length)
  for(const [,created] of dates) assert.ok(created<Date.now()-30*days && created>Date.now()-600*days,String(created))
  // The real account is not touched.
  assert.equal(db.prepare('SELECT created FROM users WHERE id=100').get().created,null)
  const users=count(db,'SELECT COUNT(*) n FROM users')
  db.close()
  // Starting again changes nothing, dates included.
  api=createApi(path,true)
  assert.equal(keys(api.db).length,samples.length)
  assert.equal(count(api.db,'SELECT COUNT(*) n FROM users'),users)
  assert.deepEqual(joined(api.db),dates)
  api.db.close()
})

test('a fresh database with DEMO=0 gets no samples; with demo it gets all of them in order',async t=>{
  const off=createApi(':memory:',false)
  assert.equal(count(off.db,'SELECT COUNT(*) n FROM listings'),0)
  const on=createApi(':memory:',true)
  const rows=on.db.prepare('SELECT kind,title,town,deadline FROM listings ORDER BY id').all()
  assert.deepEqual(rows.map(r=>r.kind+'|'+r.title+'|'+r.town),samples.map(sampleKey))
  rows.forEach((r,i)=>assert.equal(r.deadline,day(samples[i][7])))
})

test('the sample market covers every crop and at least 20 states with valid rows',()=>{
  assert.ok(samples.length>=45 && samples.length<=52,'about 48 samples')
  for(const crop of Object.keys(crops)) {
    const kinds=samples.filter(s=>s[0]===crop).map(s=>s[10])
    assert.ok(kinds.includes('request') && kinds.includes('produce'),crop+' has a request and a harvest')
  }
  assert.equal(new Set(samples.map(sampleKey)).size,samples.length,'kind + title + town is unique')
  assert.ok(new Set(samples.map(s=>s[5])).size>=20,'at least 20 states')
  for(const s of samples) {
    const [crop,title,qty,price,town,state,method,deadline,name,notes,kind]=s
    const label=sampleKey(s)
    assert.equal(s.length,11,label)
    assert.ok(Object.hasOwn(crops,crop),label)
    assert.ok(['request','produce'].includes(kind),label)
    assert.ok(title.trim()===title && title.length>=2 && title.length<=48,label)
    assert.ok(town.trim()===town && town.length>=2 && town.length<=48,label)
    assert.ok(states.includes(state),label+' state')
    assert.ok(Object.hasOwn(transport,method),label)
    assert.ok(Number.isSafeInteger(qty) && qty>0 && Number.isSafeInteger(price) && price>0,label)
    assert.ok(Number.isInteger(deadline) && deadline>=2 && deadline<=16,label+' deadline')
    assert.ok(name.trim().length>=2 && notes.length>0 && notes.length<=500,label)
  }
})

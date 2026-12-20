import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {rmSync, mkdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import express from 'express'
import {createApi} from '../api.js'
import {day} from '../shared.js'

const days=86400000
async function setup(t,demo=false,path=':memory:') {
  const api=createApi(path,demo)
  const server=express().use('/api',api).listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{server.closeAllConnections();server.close()})
  const url='http://127.0.0.1:'+server.address().port+'/api/'
  const user=async (phone,cookie='')=>{
    async function client(path='market',body,status=200) {
      const response=await fetch(url+path,{
        method:body?'POST':'GET',headers:{cookie,'content-type':'application/json'},
        body:JSON.stringify(body)
      })
      const result=await response.json()
      assert.equal(response.status,status,path+' '+(result.error||''))
      client.setCookie=response.headers.get('set-cookie')
      cookie=client.setCookie?.split(';')[0]||cookie
      client.cookie=cookie
      return result
    }
    await client()
    if(phone) await client('account/register',{name:'Test user',phone,password:'somethingsafe'})
    return client
  }
  return {user,api,db:api.db,url}
}
const scratch=process.env.FARMLINK_TEST_DIR || join(tmpdir(),'farmlink-tests')
const listing={title:'Local rice',crop:'rice',kind:'request',qty:100,price:950,state:'Niger',town:'Minna',method:'delivery',deadline:day(3),notes:''}
const offer={qty:60,price:900,cost:10000,note:'Can deliver'}
const mine=(d,id)=>d.offers.find(o=>o.id===id)
const tokenOf=client=>client.cookie.split('=')[1]
const changed='The counter-offer has changed. Check the new price.'
const frozen='Offers already depend on these details. Close this listing and post a new one.'

test('writes need a JSON body and are refused cross-site',async t=>{
  const {user,url}=await setup(t)
  const guest=await user()
  const post=headers=>fetch(url+'seen',{method:'POST',headers:{cookie:guest.cookie,...headers},body:'{}'})
  for(const headers of [{'content-type':'text/plain'},{'content-type':'application/x-www-form-urlencoded'},{'content-type':'application/json','sec-fetch-site':'cross-site'}]) {
    const r=await post(headers)
    assert.equal(r.status,403,JSON.stringify(headers))
    assert.equal((await r.json()).error,'Invalid request.')
  }
  assert.equal((await post({'content-type':'application/json','sec-fetch-site':'same-origin'})).status,200)
})

test('the sender must accept the counter they saw',async t=>{
  const {user}=await setup(t)
  const buyer=await user('08000000001'),farmer=await user('08000000002')
  await buyer('listings',listing)
  await farmer('offers/1',offer)
  await buyer('decision/1',{status:'Countered',price:920})
  assert.equal(mine(await farmer(),1).counter,920)
  await buyer('decision/1',{status:'Countered',price:99000})
  // The farmer clicks "accept ₦920" after the owner re-countered.
  assert.equal((await farmer('decision/1',{status:'Accepted',price:920},409)).error,changed)
  for(const price of [undefined,null,'',true,'abc']) await farmer('decision/1',{status:'Accepted',price},409)
  let d=await farmer()
  assert.deepEqual([mine(d,1).status,mine(d,1).price,d.listings[0].qty],['Pending',900,100])
  d=await farmer('decision/1',{status:'Accepted',price:99000})
  assert.deepEqual([mine(d,1).status,mine(d,1).price,d.listings[0].qty],['Accepted',99000,40])
})

test('deal terms freeze while offers are pending or accepted',async t=>{
  const {user}=await setup(t)
  const buyer=await user('08000000001'),farmer=await user('08000000002'),other=await user('08000000003')
  await buyer('listings',listing)
  await farmer('offers/1',offer)
  for(const change of [{crop:'yam'},{method:'pickup'},{town:'Bida'},{state:'Kano'}])
    assert.equal((await buyer('listings/1',{...listing,...change},409)).error,frozen,JSON.stringify(change))
  // Quantity, price, notes, title and deadline may still change.
  let d=await buyer('listings/1',{...listing,title:'Rice, milled',qty:80,price:990,notes:'Bags',deadline:day(6)})
  assert.deepEqual([d.listings[0].title,d.listings[0].qty,d.listings[0].price,d.listings[0].notes,d.listings[0].deadline],['Rice, milled',80,990,'Bags',day(6)])
  assert.equal(mine(d,1).status,'Pending')
  // An accepted (partial) deal keeps the terms frozen even with no pending offers.
  await buyer('decision/1',{status:'Accepted'})
  await buyer('listings/1',{...listing,qty:20,town:'Bida'},409)
  await buyer('listings/1',{...listing,qty:20,notes:'Still open'})

  // A listing whose offers were all declined or withdrawn can be reworked.
  await buyer('listings',{...listing,title:'Second rice'})
  const second=(await buyer()).listings.find(l=>l.title==='Second rice').id
  await farmer('offers/'+second,offer)
  await other('offers/'+second,{...offer,qty:10})
  const farmers=(await farmer()).offers.find(o=>o.listing===second).id
  const others=(await other()).offers.find(o=>o.listing===second).id
  await buyer('listings/'+second,{...listing,title:'Second rice',crop:'maize'},409)
  await buyer('decision/'+farmers,{status:'Declined'})
  await buyer('listings/'+second,{...listing,title:'Second rice',crop:'maize'},409)
  await other('decision/'+others,{status:'Withdrawn'})
  d=await buyer('listings/'+second,{...listing,title:'Second rice',crop:'maize',method:'pickup',town:'Bida',state:'Kano'})
  const l=d.listings.find(l=>l.id===second)
  assert.deepEqual([l.crop,l.method,l.town,l.state],['maize','pickup','Bida','Kano'])
})

test('pending counts only registered senders on open listings',async t=>{
  const {user,db}=await setup(t,true)
  const guest=await user(),buyer=await user('08000000001'),farmer=await user('08000000002')
  await guest('offers/1',{qty:10,price:500,note:''})
  assert.equal((await guest()).listings.find(l=>l.id===1).pending,0)
  await farmer('offers/1',{qty:10,price:500,note:''})
  assert.equal((await guest()).listings.find(l=>l.id===1).pending,1)
  await buyer('listings',listing)
  const id=(await buyer()).listings.find(l=>!l.demo).id
  await farmer('offers/'+id,offer)
  assert.equal((await buyer()).listings.find(l=>l.id===id).pending,1)
  db.prepare('UPDATE listings SET deadline=? WHERE id=?').run(day(-1),id)
  const d=await buyer()
  assert.equal(d.listings.find(l=>l.id===id).pending,0)
  // The offer itself is left as is; the UI shows it as expired.
  assert.equal(d.offers.find(o=>o.listing===id).status,'Pending')
})

test('guests cannot counter, accept, edit or close',async t=>{
  const {user}=await setup(t)
  const buyer=await user('08000000001'),farmer=await user('08000000002'),guest=await user()
  await buyer('listings',listing)
  await farmer('offers/1',offer)
  await guest('offers/1',offer,401)
  await guest('decision/1',{status:'Countered',price:990},403)
  await guest('decision/1',{status:'Accepted'},403)
  await guest('decision/1',{status:'Declined'},403)
  await guest('listings/1',listing,403)
  await guest('close/1',{},403)
  await guest('listings',listing,401)
  const d=await buyer()
  assert.deepEqual([d.listings[0].closed,mine(d,1).status,mine(d,1).counter],[0,'Pending',null])
})

test('the old cookie stops working after logout',async t=>{
  const {user,db,url}=await setup(t)
  const farmer=await user('08000000002')
  const old=farmer.cookie,id=(await farmer()).me.id
  await farmer('account/logout',{})
  assert.equal(db.prepare('SELECT COUNT(*) n FROM sessions WHERE token=?').get(old.split('=')[1]).n,0)
  // A replayed write with the dead cookie is refused instead of acting for the account.
  const r=await fetch(url+'account/profile',{method:'POST',headers:{cookie:old,'content-type':'application/json'},body:JSON.stringify({name:'Hijack'})})
  assert.equal(r.status,401)
  assert.equal((await r.json()).error,'Session expired. Refresh the page.')
  assert.equal(db.prepare('SELECT name FROM users WHERE id=?').get(id).name,'Test user')
  // A page load with it gets a fresh guest, not the account.
  const d=await (await user(null,old))()
  assert.equal(d.me.phone,null)
  assert.notEqual(d.me.id,id)
})

test('sessions last 7 days for guests, 30 for accounts, and slide on use',async t=>{
  const {user,db}=await setup(t)
  const expires=c=>db.prepare('SELECT expires FROM sessions WHERE token=?').get(tokenOf(c)).expires
  const setExpires=(c,at)=>db.prepare('UPDATE sessions SET expires=? WHERE token=?').run(at,tokenOf(c))
  const near=(a,b)=>assert.ok(Math.abs(a-b)<60000,a+' vs '+b)
  const guest=await user()
  near(expires(guest),Date.now()+7*days)
  assert.match(guest.setCookie,/Max-Age=604800/)
  // More than half the life left: nothing is rewritten.
  setExpires(guest,Date.now()+5*days)
  await guest()
  assert.equal(guest.setCookie,null)
  near(expires(guest),Date.now()+5*days)
  // Under half left: the same token is renewed for another 7 days.
  const token=tokenOf(guest)
  setExpires(guest,Date.now()+2*days)
  await guest('seen',{})
  assert.match(guest.setCookie,/Max-Age=604800/)
  assert.equal(tokenOf(guest),token)
  near(expires(guest),Date.now()+7*days)
  // A guest session left over from v1.1 (30 days) is cut to the guest lifetime.
  setExpires(guest,Date.now()+29*days)
  await guest()
  near(expires(guest),Date.now()+7*days)

  const farmer=await user('08000000002')
  near(expires(farmer),Date.now()+30*days)
  setExpires(farmer,Date.now()+20*days)
  await farmer()
  assert.equal(farmer.setCookie,null)
  setExpires(farmer,Date.now()+10*days)
  await farmer()
  assert.match(farmer.setCookie,/Max-Age=2592000/)
  near(expires(farmer),Date.now()+30*days)
})

test('crawler guests are pruned once their session lapses; active guests stay',async t=>{
  const {user,db,api,url}=await setup(t,true)
  const before=db.prepare('SELECT COUNT(*) n FROM users').get().n
  for(let i=0;i<10;i++) await (await fetch(url+'market')).arrayBuffer()
  const crawlers=db.prepare('SELECT COUNT(*) n FROM users').get().n-before
  assert.equal(crawlers,10)
  const visitor=await user()
  await visitor('saved/1',{save:true})
  // Seven days pass. The visitor came back on day 5, which slid the session forward.
  db.prepare('UPDATE sessions SET expires=?').run(Date.now()-1)
  db.prepare('UPDATE sessions SET expires=? WHERE token=?').run(Date.now()+2*days,tokenOf(visitor))
  await visitor()
  const result=api.maintain()
  assert.equal(result.guests,10)
  assert.equal(db.prepare('SELECT COUNT(*) n FROM users').get().n,before+1)
  assert.deepEqual((await visitor()).saved,[1])
})

// v1.3: guest reports no longer move to the account at sign-in (bookmarks still do).
test('reports survive guest pruning and stay with the guest at sign-in',async t=>{
  const {user,db,api}=await setup(t,true)
  const reports=()=>db.prepare('SELECT user,listing,reason FROM reports ORDER BY listing,user').all().map(r=>({...r}))
  const account=await user('08000000001')
  const accountId=(await account()).me.id
  await account('listings',listing)
  const own=(await account()).listings.find(l=>!l.demo).id
  await account('report/1',{reason:'spam'})
  const visitor=await user()
  const visitorId=(await visitor()).me.id
  await visitor('report/1',{reason:'misleading'})
  await visitor('report/2',{reason:'duplicate'})
  await visitor('report/'+own,{reason:'other'})
  const drifter=await user()
  const drifterId=(await drifter()).me.id
  await drifter('report/3',{reason:'spam'})

  const d=await visitor('account/login',{phone:'08000000001',password:'somethingsafe'})
  assert.deepEqual(d.reported,[1])
  const before=[
    {user:accountId,listing:1,reason:'spam'},
    {user:visitorId,listing:1,reason:'misleading'},
    {user:visitorId,listing:2,reason:'duplicate'},
    {user:drifterId,listing:3,reason:'spam'},
    {user:visitorId,listing:own,reason:'other'}
  ]
  assert.deepEqual(reports(),before)
  db.prepare('UPDATE sessions SET expires=? WHERE user<>?').run(Date.now()-1,accountId)
  assert.equal(api.maintain().guests,2)
  assert.equal(db.prepare('SELECT COUNT(*) n FROM users WHERE id IN (?,?)').get(visitorId,drifterId).n,0)
  // Detached reports sort first within a listing (NULL user).
  assert.deepEqual(reports(),[
    {user:null,listing:1,reason:'misleading'},
    {user:accountId,listing:1,reason:'spam'},
    {user:null,listing:2,reason:'duplicate'},
    {user:null,listing:3,reason:'spam'},
    {user:null,listing:own,reason:'other'}
  ])
  // A detached report does not count as anyone's: a new visitor can still report listing 3.
  const next=await user()
  assert.deepEqual((await next()).reported,[])
  await next('report/3',{reason:'spam'})
  assert.equal(db.prepare('SELECT COUNT(*) n FROM reports WHERE listing=3').get().n,2)
})

test('report submissions are rate limited per address',async t=>{
  const {user}=await setup(t,true)
  const guest=await user()
  for(let i=0;i<20;i++) await guest('report/'+(1+i%5),{reason:'spam'})
  assert.equal((await guest('report/6',{reason:'spam'},429)).error,'Too many reports. Try again in a minute.')
  // Other actions from the same address are unaffected.
  await guest('saved/6',{save:true})
})

test('pruned user ids are never reused',async t=>{
  const {user,db,api}=await setup(t)
  assert.match(db.prepare("SELECT sql FROM sqlite_master WHERE name='users'").get().sql,/AUTOINCREMENT/)
  const a=await user(),b=await user()
  const top=(await b()).me.id
  db.prepare('UPDATE sessions SET expires=?').run(Date.now()-1)
  assert.equal(api.maintain().guests,2)
  assert.equal(db.prepare('SELECT COUNT(*) n FROM users').get().n,0)
  const c=await user()
  assert.ok((await c()).me.id>top)
  void a
})

test('a stored password of the wrong size is a mismatch, not a crash',async t=>{
  const {user,db}=await setup(t)
  const farmer=await user('08000000002')
  db.prepare("UPDATE users SET password=x'00' WHERE phone='08000000002'").run()
  await farmer('account/password',{current:'somethingsafe',password:'newpassword'},401)
  const other=await user()
  await other('account/login',{phone:'08000000002',password:'somethingsafe'},401)
  db.prepare("UPDATE users SET password='text' WHERE phone='08000000002'").run()
  await other('account/login',{phone:'08000000002',password:'somethingsafe'},401)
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
  CREATE INDEX IF NOT EXISTS offers_listing ON offers(listing, status);
  CREATE INDEX IF NOT EXISTS offers_sender ON offers(sender);
  CREATE INDEX IF NOT EXISTS listings_owner ON listings(owner);
  CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user);
  CREATE INDEX IF NOT EXISTS reports_listing ON reports(listing);
`
async function migrated(t,name,schema,extra) {
  mkdirSync(scratch,{recursive:true})
  const path=join(scratch,name+'-'+process.pid+'.sqlite')
  const files=[path,path+'-wal',path+'-shm']
  for(const f of files) rmSync(f,{force:true})
  const old=new DatabaseSync(path)
  old.exec(schema)
  const later=Date.now()+days
  // 1 is an account, 2 a guest with a live session, 3 a guest whose session lapsed.
  old.prepare("INSERT INTO users(id,name,phone,salt,password) VALUES (1,'Old buyer','08000000001','x',x'00'),(2,NULL,NULL,NULL,NULL),(3,NULL,NULL,NULL,NULL)").run()
  old.prepare('INSERT INTO sessions VALUES (?,1,?),(?,2,?)').run('a'.repeat(64),later,'b'.repeat(64),later)
  old.prepare("INSERT INTO listings(id,owner,kind,crop,title,qty,price,town,state,method,deadline,notes,created) VALUES (1,1,'request','rice','Old rice',100,900,'Minna','Niger','pickup',?,'',1)").run(day(4))
  // A bookmark left behind by user 7, deleted long ago: id 7 must not be handed out again.
  old.prepare('INSERT INTO saved VALUES (7,1)').run()
  extra?.(old)
  old.close()
  createApi(path,false).db.close()
  // Opening it again must not rebuild anything.
  const second=createApi(path,false)
  const sql=second.db.prepare("SELECT sql FROM sqlite_master WHERE name='users'").get().sql
  second.db.close()
  const ctx=await setup(t,false,path)
  t.after(()=>{ctx.db.close();for(const f of files) rmSync(f,{force:true})})
  return {...ctx,sql}
}
async function checkMigrated({user,db,api,sql}) {
  assert.match(sql,/AUTOINCREMENT/)
  assert.match(db.prepare("SELECT sql FROM sqlite_master WHERE name='users'").get().sql,/AUTOINCREMENT/)
  assert.ok(db.prepare('PRAGMA table_info(reports)').all().some(c=>c.name==='id'))
  assert.equal(db.prepare("SELECT name FROM sqlite_master WHERE name IN ('users_new','reports_new')").get(),undefined)
  assert.ok(db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name='reports_listing'").get())
  const buyer=await user(null,'farmlink='+'a'.repeat(64))
  assert.equal((await buyer()).me.name,'Old buyer')
  assert.equal((await buyer()).me.phone,'08000000001')
  const guest=await user(null,'farmlink='+'b'.repeat(64))
  assert.equal((await guest()).me.id,2)
  // The old password blob is one byte: a sign-in attempt is refused, not a crash.
  const visitor=await user()
  assert.ok((await visitor()).me.id>7)
  await visitor('account/login',{phone:'08000000001',password:'whatever-it-was'},401)
  // Guest 3 had no session: start-up housekeeping already pruned it.
  assert.equal(db.prepare('SELECT id FROM users WHERE id=3').get(),undefined)
  await guest('report/1',{reason:'spam'})
  db.prepare('UPDATE sessions SET expires=? WHERE user=2').run(Date.now()-1)
  assert.equal(api.maintain().guests,1)
  assert.equal(db.prepare('SELECT COUNT(*) n FROM reports WHERE user=2').get().n,0)
  assert.ok(db.prepare('SELECT COUNT(*) n FROM reports WHERE user IS NULL AND listing=1').get().n>=1)
  const fresh=await user()
  assert.ok((await fresh()).me.id>(await visitor()).me.id)
}

test('the original baseline database migrates to AUTOINCREMENT users',async t=>{
  const ctx=await migrated(t,'baseline',baselineSchema)
  await checkMigrated(ctx)
})

test('a v1.1 database migrates users and keeps its reports',async t=>{
  const ctx=await migrated(t,'v11',v11Schema,old=>{
    old.prepare("INSERT INTO reports VALUES (2,1,'spam','',1),(3,1,'misleading','Wrong price',2)").run()
    old.prepare("INSERT INTO offers(listing,sender,qty,price,cost,note,updated,counter) VALUES (1,1,10,800,0,'',1,850)").run()
  })
  const {db}=ctx
  // Guest 3 (no session) was pruned at start-up; its report stays, detached.
  assert.deepEqual(db.prepare('SELECT user,listing,reason,details FROM reports ORDER BY created').all().map(r=>({...r})),[
    {user:2,listing:1,reason:'spam',details:''},{user:null,listing:1,reason:'misleading',details:'Wrong price'}])
  assert.equal(db.prepare('SELECT counter FROM offers').get().counter,850)
  await checkMigrated(ctx)
  assert.deepEqual(db.prepare('SELECT user,reason FROM reports ORDER BY created').all().map(r=>({...r})),[
    {user:null,reason:'spam'},{user:null,reason:'misleading'}])
})

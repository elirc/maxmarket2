import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {rmSync, mkdirSync, existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {DatabaseSync} from 'node:sqlite'
import express from 'express'
import {createApi, maintain} from '../api.js'
import {samples} from '../seed.js'
import {day} from '../shared.js'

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
      cookie=response.headers.get('set-cookie')?.split(';')[0]||cookie
      client.cookie=cookie
      return result
    }
    await client()
    if(phone) await client('account/register',{name:'Test user',phone,password:'somethingsafe'})
    return client
  }
  return {user,api,db:api.db,url}
}
// File databases go here; set FARMLINK_TEST_DIR to keep them somewhere specific.
const scratch=process.env.FARMLINK_TEST_DIR || join(tmpdir(),'farmlink-tests')
const listing={title:'Local rice',crop:'rice',kind:'request',qty:100,price:950,state:'Niger',town:'Minna',method:'delivery',deadline:day(3),notes:''}
const offer={qty:60,price:900,cost:10000,note:'Can deliver'}
const mine=(d,id)=>d.offers.find(o=>o.id===id)

test('market payload carries pending, updated, counter and reported',async t=>{
  const {user}=await setup(t)
  const buyer=await user('08000000001'),farmer=await user('08000000002'),other=await user('08000000003')
  await buyer('listings',listing)
  let d=await other()
  assert.equal(d.listings[0].pending,0)
  assert.equal(d.listings[0].updated,null)
  assert.deepEqual(d.reported,[])
  await farmer('offers/1',offer)
  await other('offers/1',{...offer,qty:10})
  assert.equal((await other()).listings[0].pending,2)
  assert.equal((await buyer()).listings[0].pending,2)
  assert.equal(mine(await farmer(),1).counter,null)
  await other('decision/2',{status:'Withdrawn'})
  assert.equal((await buyer()).listings[0].pending,1)
})

test('only the owner can edit an open listing and oversized offers are outbid',async t=>{
  const {user,db}=await setup(t)
  const buyer=await user('08000000001'),farmer=await user('08000000002'),other=await user('08000000003')
  await buyer('listings',listing)
  await farmer('offers/1',offer)
  await other('offers/1',{...offer,qty:30})
  const edit={...listing,kind:'produce',title:'Rice, parboiled',qty:50,price:1000,notes:'Bags please'}
  await farmer('listings/1',edit,403)
  await buyer('listings/1',{...edit,deadline:day(-1)},400)
  await buyer('listings/1',{...edit,qty:0},400)
  await buyer('listings/1',{...edit,crop:'gold'},400)
  await buyer('listings/99',edit,409)
  const before=Date.now()
  const d=await buyer('listings/1',edit)
  const l=d.listings[0]
  assert.equal(l.kind,'request')
  assert.deepEqual([l.title,l.qty,l.price,l.town,l.notes],['Rice, parboiled',50,1000,'Minna','Bags please'])
  assert.ok(l.updated>=before)
  assert.equal(l.pending,1)
  assert.equal(mine(d,1).status,'Outbid')
  assert.equal(mine(d,2).status,'Pending')
  await buyer('close/1',{})
  await buyer('listings/1',edit,409)
  db.prepare('UPDATE listings SET closed=0,deadline=? WHERE id=1').run(day(-1))
  await buyer('listings/1',{...edit,deadline:day(2)},409)
})

test('counter-offer flow from counter to acceptance',async t=>{
  const {user}=await setup(t)
  const buyer=await user('08000000001'),farmer=await user('08000000002'),other=await user('08000000003')
  await buyer('listings',listing)
  await farmer('offers/1',offer)
  await other('offers/1',{...offer,qty:50})
  await farmer('decision/1',{status:'Accepted'},403)
  await other('decision/1',{status:'Countered',price:950},403)
  await farmer('decision/1',{status:'Countered',price:950},403)
  await buyer('decision/1',{status:'Countered',price:900},400)
  await buyer('decision/1',{status:'Countered',price:0},400)
  await buyer('decision/1',{status:'Countered',price:10000001},400)
  await buyer('decision/1',{status:'Countered',price:980})
  let d=await buyer('decision/1',{status:'Countered',price:940})
  assert.equal(mine(d,1).counter,940)
  assert.equal(mine(d,1).status,'Pending')
  assert.equal(mine(d,1).contact,null)
  assert.equal(mine(await farmer(),1).counter,940)
  await buyer('decision/1',{status:'Accepted'},409)
  assert.equal((await farmer('decision/1',{status:'Accepted'},409)).error,'The counter-offer has changed. Check the new price.')
  await farmer('decision/1',{status:'Accepted',price:980},409)
  d=await farmer('decision/1',{status:'Accepted',price:940})
  const o=mine(d,1)
  assert.deepEqual([o.status,o.price,o.contact],['Accepted',940,'08000000001'])
  assert.equal(mine(await buyer(),1).contact,'08000000002')
  assert.equal(d.listings[0].qty,40)
  assert.equal(mine(await other(),2).status,'Outbid')
  await farmer('decision/1',{status:'Accepted'},409)
})

test('owner can still decline a countered offer and countered acceptance can fill',async t=>{
  const {user}=await setup(t)
  const buyer=await user('08000000001'),farmer=await user('08000000002'),other=await user('08000000003')
  await buyer('listings',{...listing,qty:60})
  await farmer('offers/1',offer)
  await other('offers/1',{...offer,qty:20})
  await buyer('decision/1',{status:'Countered',price:990})
  await buyer('decision/1',{status:'Declined'})
  await farmer('decision/1',{status:'Accepted'},409)
  await farmer('offers/1',offer)
  await buyer('decision/3',{status:'Countered',price:990})
  const d=await farmer('decision/3',{status:'Accepted',price:990})
  assert.equal(d.listings[0].closed,1)
  assert.equal(d.listings[0].qty,0)
  assert.equal(mine(await other(),2).status,'Filled')
})

test('acceptance cannot exceed the remaining quantity',async t=>{
  const {user,db}=await setup(t)
  const buyer=await user('08000000001'),farmer=await user('08000000002'),other=await user('08000000003')
  await buyer('listings',listing)
  await farmer('offers/1',offer)
  await other('offers/1',{...offer,qty:30})
  db.prepare('UPDATE listings SET qty=50 WHERE id=1').run()
  await buyer('decision/1',{status:'Accepted'},409)
  await buyer('decision/2',{status:'Countered',price:950})
  db.prepare('UPDATE listings SET qty=20 WHERE id=1').run()
  assert.equal((await other('decision/2',{status:'Accepted',price:950},409)).error,'This offer is for more than the quantity still open.')
  assert.equal((await buyer()).listings[0].qty,20)
  assert.ok((await buyer()).offers.every(o=>o.status==='Pending'))
})

test('offers on expired listings can be withdrawn or declined but not accepted',async t=>{
  const {user,db}=await setup(t)
  const buyer=await user('08000000001'),farmer=await user('08000000002'),other=await user('08000000003')
  await buyer('listings',listing)
  await farmer('offers/1',offer)
  await other('offers/1',{...offer,qty:10})
  db.prepare('UPDATE listings SET deadline=? WHERE id=1').run(day(-1))
  await buyer('decision/1',{status:'Accepted'},409)
  await buyer('decision/1',{status:'Countered',price:990},409)
  await farmer('decision/1',{status:'Withdrawn'})
  await buyer('decision/2',{status:'Bogus'},403)
  await buyer('decision/2',{status:'Declined'})
  assert.deepEqual((await buyer()).offers.map(o=>o.status).sort(),['Declined','Withdrawn'])
})

test('profile name update',async t=>{
  const {user}=await setup(t)
  const guest=await user(),farmer=await user('08000000002')
  await guest('account/profile',{name:'Guest'},401)
  await farmer('account/profile',{name:'A'},400)
  await farmer('account/profile',{name:'x'.repeat(61)},400)
  const d=await farmer('account/profile',{name:'  Amina Bello '})
  assert.equal(d.me.name,'Amina Bello')
  assert.equal((await farmer()).me.name,'Amina Bello')
  await farmer('account/unknown',{},404)
})

test('password change verifies, rotates sessions and counts toward the rate limit',async t=>{
  const {user,db}=await setup(t)
  const guest=await user()
  await guest('account/password',{current:'somethingsafe',password:'newpassword'},401)
  const phone='08000000002'
  const farmer=await user(phone)
  const laptop=await user()
  await laptop('account/login',{phone,password:'somethingsafe'})
  const old=db.prepare('SELECT salt FROM users WHERE phone=?').get(phone).salt
  await farmer('account/password',{current:'wrongpassword',password:'newpassword'},401)
  await farmer('account/password',{current:'somethingsafe',password:'short'},400)
  const cookie=farmer.cookie
  const d=await farmer('account/password',{current:'somethingsafe',password:'newpassword'})
  assert.equal(d.me.phone,phone)
  assert.notEqual(farmer.cookie,cookie)
  assert.notEqual(db.prepare('SELECT salt FROM users WHERE phone=?').get(phone).salt,old)
  assert.equal(db.prepare('SELECT COUNT(*) n FROM sessions WHERE user=?').get(d.me.id).n,1)
  assert.equal((await farmer()).me.phone,phone)
  assert.equal((await laptop()).me.phone,null)
  await farmer('account/logout',{})
  await farmer('account/login',{phone,password:'somethingsafe'},401)
  await farmer('account/login',{phone,password:'newpassword'})
  // 1 register, 3 logins and 3 password changes so far: 7 of the 15 allowed per minute.
  for(let i=0;i<8;i++) await farmer('account/password',{current:'nope-nope',password:'newpassword'},401)
  await farmer('account/password',{current:'newpassword',password:'another-one'},429)
  await laptop('account/login',{phone,password:'newpassword'},429)
})

test('the error for a wrong current password is plain',async t=>{
  const {user}=await setup(t)
  const farmer=await user('08000000002')
  const r=await farmer('account/password',{current:'wrongpassword',password:'newpassword'},401)
  assert.equal(r.error,'Your current password is incorrect.')
  await farmer('account/password',{password:'newpassword'},401)
})

test('reports from guests and users',async t=>{
  const {user,db}=await setup(t,true)
  const guest=await user(),buyer=await user('08000000001')
  await guest('report/1',{reason:'spam'})
  await guest('report/1',{reason:'other',details:'Second try'})
  assert.deepEqual((await guest()).reported,[1])
  assert.equal(db.prepare('SELECT COUNT(*) n FROM reports').get().n,1)
  assert.equal(db.prepare('SELECT reason FROM reports').get().reason,'spam')
  await guest('report/2',{reason:'rude'},400)
  await guest('report/2',{reason:'other',details:'x'.repeat(501)},400)
  await guest('report/2',{reason:'misleading',details:'Price looks wrong'})
  await guest('report/999',{reason:'spam'},404)
  await buyer('listings',listing)
  const id=(await buyer()).listings.find(l=>!l.demo).id
  await buyer('report/'+id,{reason:'duplicate'},400)
  await guest('report/'+id,{reason:'duplicate'})
  assert.deepEqual((await guest()).reported.sort((a,b)=>a-b),[1,2,id])
  assert.deepEqual((await buyer()).reported,[])
})

test('expired sample listings roll forward with their own spread',async t=>{
  const {user,db}=await setup(t,true)
  const guest=await user()
  db.prepare('UPDATE listings SET deadline=? WHERE demo=1').run(day(-3))
  db.prepare('UPDATE listings SET closed=1 WHERE id=5').run()
  assert.equal((await guest()).listings.length,0)
  assert.equal(maintain(db,true).rolled,samples.length-1)
  const listings=(await guest()).listings
  assert.equal(listings.length,samples.length-1)
  const deadlines=db.prepare('SELECT id,deadline FROM listings WHERE demo=1 ORDER BY id').all()
  deadlines.forEach((l,i)=>assert.equal(l.deadline,i===4?day(-3):day(samples[i][7]),'listing '+l.id))
  assert.equal(maintain(db,true).rolled,0)
  db.prepare('UPDATE listings SET deadline=? WHERE id=1').run(day(-1))
  assert.equal(maintain(db,false).rolled,0)
})

test('the api rolls demo listings when it starts',async t=>{
  const dir=join(scratch,'roll-'+process.pid)
  mkdirSync(dir,{recursive:true})
  const path=join(dir,'roll.sqlite')
  rmSync(path,{force:true})
  const first=createApi(path,true)
  first.db.prepare('UPDATE listings SET deadline=? WHERE demo=1').run(day(-1))
  first.db.close()
  const {user,db}=await setup(t,true,path)
  t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true})})
  assert.equal((await (await user())()).listings.length,samples.length)
})

test('guest pruning keeps owners, live sessions and real offers, and detaches reports',async t=>{
  const {user,db,api}=await setup(t,true)
  const count=sql=>db.prepare(sql).get().n
  const live=await user()
  const idle=await user()
  const reporter=await user(); await reporter('report/1',{reason:'spam'})
  const saver=await user(); await saver('saved/2',{save:true}); await saver('offers/3',{qty:10,price:100,note:''})
  const buyer=await user('08000000001'); await buyer('listings',listing)
  const realId=(await buyer()).listings.find(l=>!l.demo).id
  const seller=await user('08000000002')
  // A registered user who later logs out leaves a guest; a guest whose offer is on a real listing is kept.
  db.prepare("INSERT INTO users(id) VALUES (900)").run()
  db.prepare('INSERT INTO offers(listing,sender,qty,price,cost,note,updated) VALUES (?,?,?,?,?,?,?)').run(realId,900,1,1,0,'',Date.now())
  const ids={}
  for(const [k,c] of Object.entries({live,idle,reporter,saver,buyer,seller})) ids[k]=(await c()).me.id
  const expire=id=>db.prepare('UPDATE sessions SET expires=? WHERE user=?').run(Date.now()-1,id)
  for(const k of ['idle','reporter','saver','buyer','seller']) expire(ids[k])
  assert.equal(count('SELECT COUNT(*) n FROM offers WHERE listing=3'),1)
  const result=api.maintain()
  assert.equal(result.sessions,5)
  assert.equal(result.guests,3)
  const left=new Set(db.prepare('SELECT id FROM users').all().map(u=>u.id))
  for(const k of ['live','buyer','seller']) assert.ok(left.has(ids[k]),k+' kept')
  for(const k of ['idle','saver','reporter']) assert.ok(!left.has(ids[k]),k+' pruned')
  // The report outlives its guest, detached from the pruned id.
  assert.deepEqual(db.prepare('SELECT user,listing,reason FROM reports').all().map(r=>({...r})),[{user:null,listing:1,reason:'spam'}])
  assert.ok(left.has(900))
  assert.equal(count('SELECT COUNT(*) n FROM users WHERE phone IS NULL AND id IN (SELECT owner FROM listings WHERE demo=1)'),samples.length)
  assert.equal(count('SELECT COUNT(*) n FROM saved WHERE user='+ids.saver),0)
  assert.equal(count('SELECT COUNT(*) n FROM offers WHERE listing=3'),0)
  assert.equal(count('SELECT COUNT(*) n FROM sessions WHERE expires<='+Date.now()),0)
  // The pruned guest's browser gets a fresh guest on the next load.
  assert.equal((await idle()).me.phone,null)
  assert.notEqual((await idle()).me.id,ids.idle)
  await saver('saved/2',{save:true},401)
})

test('logging in moves bookmarks and leaves the old guest prunable',async t=>{
  const {user,db,api}=await setup(t,true)
  await user('08000000002')
  const visitor=await user()
  await visitor('saved/4',{save:true})
  const guestId=(await visitor()).me.id
  const d=await visitor('account/login',{phone:'08000000002',password:'somethingsafe'})
  assert.deepEqual(d.saved,[4])
  api.maintain()
  assert.equal(db.prepare('SELECT id FROM users WHERE id=?').get(guestId),undefined)
})

test('an existing pre-1.1 database migrates in place',async t=>{
  mkdirSync(scratch,{recursive:true})
  const path=join(scratch,'old-'+process.pid+'.sqlite')
  for(const f of [path,path+'-wal',path+'-shm']) rmSync(f,{force:true})
  const old=new DatabaseSync(path)
  old.exec(`
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT, phone TEXT UNIQUE, salt TEXT, password BLOB, seen INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user INTEGER, expires INTEGER);
    CREATE TABLE IF NOT EXISTS listings(id INTEGER PRIMARY KEY, owner INTEGER, kind TEXT, crop TEXT, title TEXT, qty INTEGER, price INTEGER, town TEXT, state TEXT, method TEXT, deadline TEXT, notes TEXT, created INTEGER, demo INTEGER DEFAULT 0, closed INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS saved(user INTEGER, listing INTEGER, PRIMARY KEY(user, listing));
    CREATE TABLE IF NOT EXISTS offers(id INTEGER PRIMARY KEY, listing INTEGER, sender INTEGER, qty INTEGER, price INTEGER, cost INTEGER, note TEXT, status TEXT DEFAULT 'Pending', updated INTEGER);
  `)
  const owner='a'.repeat(64),seller='b'.repeat(64),later=Date.now()+86400000
  old.prepare("INSERT INTO users(id,name,phone,salt,password) VALUES (1,'Old buyer','08000000001','x',x'00'),(2,'Old farmer','08000000002','y',x'00')").run()
  old.prepare('INSERT INTO sessions VALUES (?,1,?),(?,2,?)').run(owner,later,seller,later)
  old.prepare("INSERT INTO listings(id,owner,kind,crop,title,qty,price,town,state,method,deadline,notes,created) VALUES (1,1,'request','rice','Old rice',100,900,'Minna','Niger','pickup',?,'',1)").run(day(4))
  old.prepare("INSERT INTO offers(listing,sender,qty,price,cost,note,updated) VALUES (1,2,40,850,0,'',1)").run()
  old.close()
  createApi(path,false).db.close()
  const {user,db}=await setup(t,false,path)
  t.after(()=>{db.close();for(const f of [path,path+'-wal',path+'-shm']) rmSync(f,{force:true})})
  const cols=table=>db.prepare(`PRAGMA table_info(${table})`).all().map(c=>c.name)
  assert.ok(cols('listings').includes('updated'))
  assert.ok(cols('offers').includes('counter'))
  assert.ok(db.prepare("SELECT name FROM sqlite_master WHERE name='reports'").get())
  const buyer=await user(null,'farmlink='+owner),farmer=await user(null,'farmlink='+seller)
  let d=await buyer()
  assert.equal(d.me.name,'Old buyer')
  assert.deepEqual([d.listings[0].pending,d.listings[0].updated,d.offers[0].counter],[1,null,null])
  assert.deepEqual(d.reported,[])
  await buyer('decision/1',{status:'Countered',price:880})
  d=await farmer('decision/1',{status:'Accepted',price:880})
  assert.deepEqual([d.offers[0].price,d.listings[0].qty],[880,60])
  await buyer('listings/1',{...listing,qty:60,deadline:day(5)},409)
  await buyer('listings/1',{...listing,method:'pickup',qty:60,deadline:day(5)})
  await farmer('report/1',{reason:'other'})
  assert.deepEqual((await farmer()).reported,[1])
})

test('unknown routes and malformed bodies get short JSON errors',async t=>{
  const {user,url}=await setup(t)
  const guest=await user()
  assert.equal((await guest('nothing-here',undefined,404)).error,'Not found.')
  const r=await fetch(url+'seen',{method:'POST',headers:{cookie:guest.cookie,'content-type':'application/json'},body:'{bad'})
  assert.equal(r.status,400)
  assert.equal((await r.json()).error,'Invalid request.')
  const big=await fetch(url+'seen',{method:'POST',headers:{cookie:guest.cookie,'content-type':'application/json'},body:JSON.stringify({x:'y'.repeat(20000)})})
  assert.equal(big.status,413)
})

test('the production server sends security headers',async t=>{
  const dir=join(scratch,'headers-'+process.pid)
  mkdirSync(dir,{recursive:true})
  const port=String(20000+Math.floor(Math.random()*20000))
  const child=spawn(process.execPath,['server.js'],{cwd:fileURLToPath(new URL('..',import.meta.url)),env:{...process.env,PORT:port,DB_PATH:join(dir,'h.sqlite'),DEMO:'0'},stdio:['ignore','pipe','pipe']})
  t.after(async()=>{if(child.exitCode===null && child.signalCode===null){child.kill();await once(child,'exit')};rmSync(dir,{recursive:true,force:true})})
  await new Promise((resolve,reject)=>{
    child.stdout.on('data',b=>String(b).includes('running') && resolve())
    child.once('exit',code=>reject(new Error('server exited '+code)))
  })
  // The built page is only checked when dist/ exists (the frontend build owns it).
  const built=existsSync(fileURLToPath(new URL('../dist/index.html',import.meta.url)))
  // A malformed path outside /api gets a short plain page: no stack trace, no file paths.
  const bad=await fetch('http://127.0.0.1:'+port+'/%E0%A4%A')
  const body=await bad.text()
  assert.equal(bad.status,400)
  assert.match(bad.headers.get('content-type'),/^text\/plain/)
  assert.equal(body,'Bad request.')
  assert.doesNotMatch(body,/ at |node_modules|[A-Za-z]:[\\/]|\/Users\//)
  for(const path of built ? ['/api/market','/api/missing','/','/%E0%A4%A'] : ['/api/market','/api/missing','/%E0%A4%A']) {
    const r=await fetch('http://127.0.0.1:'+port+path)
    const h=r.headers
    assert.equal(h.get('x-content-type-options'),'nosniff')
    assert.equal(h.get('referrer-policy'),'same-origin')
    assert.equal(h.get('x-frame-options'),'DENY')
    assert.match(h.get('permissions-policy'),/camera=\(\)/)
    assert.match(h.get('content-security-policy'),/frame-ancestors 'none'/)
    assert.equal(h.get('x-powered-by'),null)
    await r.arrayBuffer()
  }
})

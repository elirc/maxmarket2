import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import express from 'express'
import {createApi} from '../api.js'
import {day,proceeds} from '../shared.js'
import {samples} from '../seed.js'

test('seller proceeds reflect who pays for transport',()=>{
  assert.equal(proceeds(100,400,'delivery',20000).net,20000)
  assert.equal(proceeds(100,400,'pickup',20000).net,40000)
  assert.equal(proceeds(100,400,'delivery',50000).net,-10000)
})

async function setup(t,demo=false) {
  const server=express().use('/api',createApi(':memory:',demo)).listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{server.closeAllConnections();server.close()})
  const url='http://127.0.0.1:'+server.address().port+'/api/'
  return async (phone)=>{
    let cookie=''
    async function client(path='market',body,status=200) {
      const response = await fetch(url+path,{
        method:body?'POST':'GET',headers:{cookie,'content-type':'application/json'},
        body:JSON.stringify(body)
      })
      const result=await response.json()
      assert.equal(response.status,status,path+' '+(result.error||''))
      cookie=response.headers.get('set-cookie')?.split(';')[0]||cookie
      return result
    }
    await client()
    if(phone) await client('account/register',{name:'Test user',phone,password:'somethingsafe'})
    return client
  }
}

const listing={title:'Local rice',crop:'rice',kind:'request',qty:100,price:950,state:'Niger',town:'Minna',method:'delivery',deadline:day(3),notes:''}
test('offer permissions, private costs, partial fill, closing and sessions',async t=>{
  const user=await setup(t)
  const buyer=await user('08000000001'),farmer=await user('08000000002'),other=await user('08000000003')
  await buyer('listings',{...listing,deadline:day(-1)},400)
  await buyer('listings',listing)
  assert.equal((await farmer()).listings.length,1)
  await other('close/1',{},403)
  const offer={qty:60,price:900,cost:10000,note:'Can deliver'}
  await farmer('offers/1',{...offer,qty:101},400)
  await farmer('offers/1',offer)
  await farmer('offers/1',offer,400)
  const pending=(await buyer()).offers[0]
  assert.equal(pending.contact,null)
  assert.equal(pending.cost,undefined)
  assert.equal((await farmer()).offers[0].cost,10000)
  assert.deepEqual((await other()).offers,[])
  await other('offers/1',offer)
  await other('decision/1',{status:'Accepted'},403)
  const accepted=await buyer('decision/1',{status:'Accepted'})
  assert.equal(accepted.listings[0].qty,40)
  assert.equal(accepted.offers.find(o=>o.id===1).contact,'08000000002')
  assert.equal((await farmer()).offers[0].contact,'08000000001')
  assert.equal((await other()).offers[0].status,'Outbid')
  await buyer('decision/1',{status:'Accepted'},409)
  await other('offers/1',{...offer,qty:40})
  await buyer('decision/3',{status:'Accepted'})
  assert.equal((await buyer()).listings[0].closed,1)
  await farmer('offers/1',offer,409)
  const guest=await farmer('account/logout',{})
  assert.equal(guest.offers.length,0)
  const returning=await farmer('account/login',{phone:'+2348000000002',password:'somethingsafe'})
  assert.equal(returning.offers[0].status,'Accepted')
})
test('guests can save, practice and withdraw, but cannot publish',async t=>{
  const user=await setup(t,true)
  const guest=await user()
  assert.equal((await guest()).listings.length,samples.length)
  await guest('listings',listing,401)
  await guest('saved/1',{save:true})
  assert.deepEqual((await guest()).saved,[1])
  await guest('offers/1',{qty:100,price:500,note:''})
  await guest('decision/1',{status:'Withdrawn'})
  assert.equal((await guest()).offers[0].status,'Withdrawn')
})

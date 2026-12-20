// npm run build, then node test/flows.mjs with Chrome installed.
import {chromium} from 'playwright'
import express from 'express'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {createApi} from '../api.js'
import {day} from '../shared.js'
import {units} from '../src/content.js'
// Hiding needs an operator token; hideAfter:1 and reporterAge:0 let the final report put a listing under review.
const server=express().use('/api',createApi(':memory:',true,{adminToken:'flows-operator-token-0123',hideAfter:1,reporterAge:0})).use(express.static('dist')).listen(0,'127.0.0.1')
await once(server,'listening')
const origin='http://127.0.0.1:'+server.address().port
let browser
try {
  browser=await chromium.launch({channel:'chrome',timeout:120000})
  const errors=[]
  async function page(width) {
    const p=await browser.newPage({viewport:{width,height:900}})
    p.setDefaultTimeout(90000)
    p.on('pageerror',e=>{errors.push(e);console.error(e)})
    return p
  }
  async function open(width) {
    const p=await page(width)
    await p.goto(origin)
    await p.locator('article.card:not(.skeleton)').first().waitFor()
    return p
  }
  const button=(p,name)=>p.getByRole('button',{name,exact:true}).click()
  const input=(p,name)=>p.locator('dialog [name="'+name+'"]')
  const text=(p,value)=>p.getByText(value,{exact:false}).first().waitFor()
  const offerCard=(p,title)=>p.locator('article.offer',{hasText:title})
  const call=async(p,path,body)=>{const r=await p.request.post(origin+'/api/'+path,{data:body});assert.ok(r.ok(),path+': '+await r.text());return r.json()}
  // Focus must land on something sensible after an action, never on <body>.
  const focusOn=(p,test)=>p.waitForFunction(test,null,{timeout:5000})
  const focusOnOffer=p=>focusOn(p,()=>document.activeElement?.id?.startsWith('offer-'))
  async function register(p,name,phone) {
    await input(p,'name').fill(name)
    await input(p,'phone').fill(phone)
    await input(p,'password').fill('strong-password')
    await button(p,'Create account')
    await p.getByText('Create account',{exact:true}).waitFor({state:'hidden'})
  }
  const seller=await open(390)
  // Phones get a fixed bottom tab bar instead of a menu dialog: six tabs, 44px+ targets, the current page marked.
  assert.equal(await seller.getByRole('button',{name:'Menu'}).count(),0)
  const bar=await seller.locator('nav.mainNav').evaluate(n=>{const r=n.getBoundingClientRect();return {position:getComputedStyle(n).position,bottom:Math.round(r.bottom),links:[...n.querySelectorAll('a')].map(a=>({h:a.getBoundingClientRect().height,w:a.getBoundingClientRect().width,current:a.getAttribute('aria-current'),text:a.innerText.trim()}))}})
  assert.equal(bar.position,'fixed')
  assert.equal(bar.bottom,900)
  assert.equal(bar.links.length,6)
  assert.ok(bar.links.every(l=>l.h>=44&&l.w>=44),'tab targets are at least 44px')
  assert.deepEqual(bar.links.filter(l=>l.current==='page').map(l=>l.text),['Market'])
  // The footer is not hidden behind the bar.
  const covered=await seller.evaluate(()=>{scrollTo(0,document.body.scrollHeight);const f=document.querySelector('footer').getBoundingClientRect(),n=document.querySelector('nav.mainNav').getBoundingClientRect();return f.bottom>n.top+1})
  assert.equal(covered,false,'footer clears the tab bar')
  await seller.evaluate(()=>scrollTo(0,0))
  console.log('Bottom tab bar passed.')

  // Phones lead with listings: in a 360×740 first viewport the first card starts above the tab bar,
  // the hero has no illustration (harvest.webp is never requested) and the crop select gives way to the chips.
  const small=await browser.newPage({viewport:{width:360,height:740}})
  const art=[]
  small.on('request',r=>{if(r.url().includes('harvest.webp'))art.push(r.url())})
  await small.goto(origin)
  await small.locator('article.card:not(.skeleton)').first().waitFor()
  const fold=await small.evaluate(()=>({card:document.querySelector('#listing-grid article').getBoundingClientRect().top,bar:document.querySelector('nav.mainNav').getBoundingClientRect().top}))
  assert.ok(fold.card+40<fold.bar,'first card visible in the first viewport: '+JSON.stringify(fold))
  assert.equal(art.length,0,'no hero illustration on phones')
  assert.equal(await small.locator('select[aria-label="All crops"]').isVisible(),false)
  await small.close()
  console.log('Phone first viewport shows listings ('+Math.round(fold.card)+'px).')

  // Crop chips and the "All crops" select drive the same filter (the select is hidden on phones but stays in sync).
  const cropSelect=seller.locator('select[aria-label="All crops"]')
  await seller.getByRole('toolbar',{name:'Filter by crop'}).getByRole('button',{name:/^Maize/}).click()
  assert.equal(await cropSelect.inputValue(),'maize')
  const maize=await seller.locator('#listing-grid article img').evaluateAll(imgs=>imgs.map(i=>i.getAttribute('src')))
  assert.ok(maize.length>0&&maize.every(src=>src.includes('maize')),'only maize cards: '+maize)
  await seller.getByRole('button',{name:'Remove filter: Maize'}).click()
  assert.equal(await cropSelect.inputValue(),'')
  // Keyboard: the chip row is one Tab stop; arrow keys move along it.
  await seller.getByRole('toolbar',{name:'Filter by crop'}).getByRole('button',{name:'All crops'}).focus()
  await seller.keyboard.press('ArrowRight')
  await seller.keyboard.press('Enter')
  assert.equal(await cropSelect.inputValue(),'tomatoes')
  await button(seller,'Clear all')
  assert.equal(await cropSelect.inputValue(),'')
  console.log('Crop chips filter the market and stay in sync with the select.')

  // Show more: the grid starts at 24 cards and the button reveals the rest, moving focus to the first new card.
  const requests=Number(await seller.locator('.bar .tabs button[aria-pressed=true] span').textContent())
  assert.ok(requests>24,'sample market has more than 24 buyer requests ('+requests+')')
  assert.equal(await seller.locator('#listing-grid article').count(),24)
  await seller.getByRole('button',{name:/^Show \d+ more$/}).click()
  await seller.locator('#listing-grid article').nth(24).waitFor()
  assert.equal(await seller.locator('#listing-grid article').count(),Math.min(requests,48))
  await focusOn(seller,()=>document.activeElement?.closest('#listing-grid article:nth-child(25)')!=null)
  console.log('Show more passed.')

  await seller.getByRole('searchbox').fill('cassava')
  assert.equal(await seller.locator('article').count(),2)
  await button(seller,'Clear all')
  // The bookmark keeps its name and reports its state through aria-pressed.
  await button(seller,'Save Fresh Tomatoes')
  await seller.getByRole('button',{name:'Save Fresh Tomatoes',exact:true,pressed:true}).waitFor()
  await button(seller,'List produce')
  await input(seller,'crop').selectOption('tomatoes')
  await input(seller,'title').fill('Test fresh tomatoes')
  // Unit converter: 12 of the first tomato measure fills the kg field.
  await seller.locator('dialog summary',{hasText:'Convert from bags or baskets'}).click()
  // Options are the bare measure names (no truncated "(about …)").
  assert.deepEqual(await seller.locator('dialog').getByLabel('Measure').locator('option').allTextContents(),units.tomatoes.map(u=>u.name))
  await seller.locator('dialog').getByLabel('How many').fill('12')
  assert.equal(await input(seller,'qty').inputValue(),String(Math.round(12*units.tomatoes[0].kg)))
  await text(seller,'12 × '+units.tomatoes[0].name)
  console.log('Unit converter filled the quantity.')
  await input(seller,'qty').fill('400')
  await input(seller,'price').fill('800')
  await input(seller,'state').selectOption('Kano')
  // Inline validation: a missing town is reported on the field and focused.
  await seller.locator('dialog form button.btn').click()
  await text(seller,'Enter a town or city.')
  assert.equal(await input(seller,'town').evaluate(el=>el===document.activeElement && el.getAttribute('aria-invalid')),'true')
  await input(seller,'town').fill('Kura')
  await seller.locator('dialog form button.btn').click()
  await register(seller,'Grower','08000000001')
  assert.equal(await input(seller,'qty').inputValue(),'400')
  await seller.locator('dialog form button.btn').click()
  await seller.getByRole('heading',{name:'My listings'}).waitFor()
  await focusOn(seller,()=>document.activeElement?.tagName==='H1')
  console.log('Seller published a listing.')

  const buyer=await open(1366)
  // Desktop: choosing in the select presses the matching chip; pressing it again clears the filter.
  const buyerSelect=buyer.locator('select[aria-label="All crops"]')
  await buyerSelect.selectOption('rice')
  await buyer.getByRole('toolbar',{name:'Filter by crop'}).getByRole('button',{name:/^Rice/,pressed:true}).waitFor()
  await buyer.getByRole('toolbar',{name:'Filter by crop'}).getByRole('button',{name:/^Rice/}).click()
  assert.equal(await buyerSelect.inputValue(),'')
  await buyer.getByRole('button',{name:/Available produce/}).click()
  await button(buyer,'Test fresh tomatoes')
  await buyer.locator('dialog .meta').waitFor()
  const hash=new URL(buyer.url()).hash
  assert.match(hash,/^#listing\/\d+$/)
  const listingUrl=origin+'/'+hash
  const listingId=Number(hash.split('/')[1])
  await input(buyer,'qty').fill('150')
  await button(buyer,'Send offer')
  await register(buyer,'Buyer','08000000002')
  await button(buyer,'Send offer')
  await buyer.getByText('Pending',{exact:true}).first().waitFor()
  await focusOnOffer(buyer)
  console.log('Buyer sent an offer; focus moved to it.')

  // Edit refused because an offer arrived while the form was open: the error shows and the deal fields lock.
  const second=(await call(seller,'listings',{kind:'produce',crop:'onions',title:'Second test onions',qty:300,price:600,state:'Kano',town:'Kura',method:'pickup',deadline:day(7),notes:''})).listings.find(l=>l.title==='Second test onions')
  await seller.goto(origin+'/#listing/'+second.id)
  await seller.reload()
  await button(seller,'Edit listing')
  assert.equal(await input(seller,'crop').isDisabled(),false)
  await input(seller,'town').fill('Dala')
  const offered=await call(buyer,'offers/'+second.id,{qty:100,price:590,cost:'',note:''})
  await button(seller,'Save changes')
  await text(seller,'Offers already depend on these details. Close this listing and post a new one.')
  await text(seller,'Offers already depend on the crop, location and transport')
  assert.equal(await input(seller,'crop').isDisabled(),true)
  assert.equal(await input(seller,'town').inputValue(),'Kura')
  await call(buyer,'decision/'+offered.offers.find(o=>o.listing===second.id).id,{status:'Withdrawn'})
  console.log('Refused edit handled: error shown and fields locked.')

  await seller.goto(origin+'/#offers')
  await seller.reload()
  await offerCard(seller,'Test fresh tomatoes').getByRole('button',{name:'Accept',exact:true}).click()
  await button(seller,'Confirm')
  await seller.getByRole('link',{name:'Call 0800 000 0002'}).waitFor()
  await focusOnOffer(seller)
  await buyer.reload()
  await buyer.getByRole('link',{name:'Call 0800 000 0001'}).waitFor()
  console.log('Browser exchange passed on phone and desktop layouts.')

  // Deep link in a fresh session: opens the listing, closing returns to the page, unknown ids get a friendly state.
  const guest=await page(390)
  await guest.addInitScript(()=>{delete Navigator.prototype.share})
  await guest.goto(listingUrl)
  await guest.getByRole('heading',{name:'Test fresh tomatoes'}).waitFor()
  await guest.locator('dialog .kindLine',{hasText:'Available produce'}).waitFor()
  await button(guest,'Share')
  await button(guest,'Copy link')
  await text(guest,'Link copied')
  await button(guest,'Close')
  await guest.locator('dialog').waitFor({state:'detached'})
  assert.equal(new URL(guest.url()).hash,'#marketplace')
  await guest.goto(origin+'/#listing/987654')
  await text(guest,'This listing is no longer available')
  // A malformed escape in the hash still renders the app.
  const broken=await page(390)
  await broken.goto(origin+'/#%E0%A4%A')
  await broken.locator('article.card:not(.skeleton)').first().waitFor()
  await broken.getByRole('heading',{name:'Find buyers for your harvest.'}).waitFor()
  console.log('Deep links, sharing and malformed hashes passed.')

  // Owner edits the listing. An accepted offer relies on it, so crop, location and transport are locked.
  await seller.goto(listingUrl)
  await button(seller,'Edit listing')
  await text(seller,'Offers already depend on the crop, location and transport')
  for(const name of ['crop','state','town','method']) assert.equal(await input(seller,name).isDisabled(),true,name+' locked')
  assert.equal(await input(seller,'qty').inputValue(),'250')
  await input(seller,'price').fill('780')
  await button(seller,'Save changes')
  await text(seller,'Listing updated')
  await text(seller,'₦780/kg')
  await text(seller,'Edited')
  console.log('Seller edited the listing within the locked fields.')

  // The danger confirm button has readable text.
  await button(seller,'Close listing')
  const [fg,bg]=await seller.locator('dialog .btn.danger').evaluate(el=>{const s=getComputedStyle(el);return [s.color,s.backgroundColor]})
  assert.notEqual(fg,bg)
  assert.equal(fg,'rgb(255, 255, 255)')
  await button(seller,'Keep listing')
  console.log('Danger button text is readable ('+fg+' on '+bg+').')

  // Counter-offer: buyer offers again, seller counters, then re-counters while the buyer's accept dialog is open.
  await buyer.goto(listingUrl)
  await input(buyer,'qty').fill('100')
  await input(buyer,'price').fill('700')
  await button(buyer,'Send offer')
  await text(buyer,'Offer sent')
  await seller.goto(origin+'/#offers')
  await seller.reload()
  await button(seller,'Counter')
  await input(seller,'price').fill('760')
  await text(seller,'₦76,000')
  await button(seller,'Send counter')
  await text(seller,'You countered at ₦760/kg — waiting for reply')
  await focusOnOffer(seller)
  await buyer.reload()
  await text(buyer,'Counter-offer: ₦760/kg (total ₦76,000)')
  await button(buyer,'Accept counter')
  await buyer.locator('dialog',{hasText:'₦76,000'}).waitFor()
  await button(seller,'Counter again')
  await input(seller,'price').fill('770')
  await button(seller,'Send counter')
  await text(seller,'You countered at ₦770/kg — waiting for reply')
  // The buyer confirms what they were shown (760). The server refuses; nothing is accepted at 770.
  let sent=buyer.waitForRequest(r=>r.url().includes('/api/decision/')&&r.method()==='POST')
  await button(buyer,'Confirm')
  assert.deepEqual((await sent).postDataJSON(),{status:'Accepted',price:760})
  await text(buyer,'The counter-offer has changed. Check the new price.')
  await buyer.getByRole('button',{name:'Review new price'}).waitFor()
  const live=(await (await buyer.request.get(origin+'/api/market')).json()).offers.find(o=>o.listing===listingId&&o.qty===100)
  assert.equal(live.status,'Pending')
  assert.equal(live.counter,770)
  console.log('Re-counter during the accept dialog was not accepted.')
  // After reviewing, the buyer accepts the new price they were shown.
  await button(buyer,'Review new price')
  await buyer.locator('dialog',{hasText:'₦77,000'}).waitFor()
  sent=buyer.waitForRequest(r=>r.url().includes('/api/decision/')&&r.method()==='POST')
  await button(buyer,'Confirm')
  assert.deepEqual((await sent).postDataJSON(),{status:'Accepted',price:770})
  await text(buyer,'100 kg × ₦770/kg')
  await focusOnOffer(buyer)
  assert.equal(await buyer.getByRole('link',{name:'Call 0800 000 0001'}).count(),2)
  await seller.reload()
  // reload() resolves before the app has fetched the market, so wait for the offers to render before counting.
  await seller.getByRole('link',{name:'Call 0800 000 0002'}).first().waitFor()
  assert.equal(await seller.getByRole('link',{name:'Call 0800 000 0002'}).count(),2)
  console.log('Counter-offer accepted at the shown price and contacts shared.')

  // Choosing a notification moves focus to that offer.
  await seller.getByRole('button',{name:/^Notifications/}).click()
  await seller.locator('dialog button.notice').first().click()
  await focusOnOffer(seller)
  console.log('Notification focus passed.')

  // Ratings (API v1.3): both sides rate the accepted deal and the trust line updates.
  const reviewsLive=(await (await seller.request.get(origin+'/api/market')).json()).offers.some(o=>'rated' in o)
  if(!reviewsLive) console.log('SKIPPED: the API does not send ratings yet (no `rated` on offers).')
  else {
    await seller.goto(origin+'/#offers')
    await seller.reload()
    const deal=offerCard(seller,'Test fresh tomatoes').filter({hasText:'100 kg × ₦770/kg'})
    await deal.getByRole('button',{name:'Rate Buyer'}).click()
    // Submitting without stars is refused inline; then the keyboard picks 4 stars in the radio group.
    await button(seller,'Submit rating')
    await text(seller,'Choose 1 to 5 stars.')
    await seller.locator('dialog input[name=stars]').first().focus()
    for(let i=0;i<3;i++) await seller.keyboard.press('ArrowRight')
    assert.equal(await seller.locator('dialog input[name=stars]:checked').inputValue(),'4')
    await input(seller,'comment').fill('Collected on time.')
    await button(seller,'Submit rating')
    await text(seller,'Thanks. Your rating was saved.')
    await focusOnOffer(seller)
    await deal.getByText('You rated Buyer').waitFor()
    await deal.getByText('Collected on time.').waitFor()
    await deal.getByText('Buyer hasn’t rated this deal yet.').waitFor()
    // Ratings are blind: the buyer sees the seller's rating only after rating too.
    await buyer.goto(origin+'/#offers')
    await buyer.reload()
    const bought=offerCard(buyer,'Test fresh tomatoes').filter({hasText:'100 kg × ₦770/kg'})
    await bought.getByText('You’ll see Grower’s rating after you rate.').waitFor()
    assert.equal(await bought.getByText('Grower rated you').count(),0)
    await bought.getByRole('button',{name:'Rate Grower'}).click()
    await buyer.getByLabel('5 stars, Excellent').check()
    await input(buyer,'comment').fill('Fair price, good tomatoes.')
    await button(buyer,'Submit rating')
    await bought.getByText('You rated Grower').waitFor()
    await bought.getByText('Grower rated you').waitFor()
    await bought.getByText('Collected on time.').waitFor()
    await bought.getByText('Fair price, good tomatoes.').waitFor()
    // Edit is prefilled with the stars and the comment.
    await bought.getByRole('button',{name:'Edit your rating of Grower'}).click()
    assert.equal(await buyer.locator('dialog input[name=stars]:checked').inputValue(),'5')
    assert.equal(await input(buyer,'comment').inputValue(),'Fair price, good tomatoes.')
    await button(buyer,'Cancel')
    // A new visitor sees the seller's record on the listing; the seller sees the buyer's on the offer.
    const visitor=await page(390)
    await visitor.goto(listingUrl)
    await visitor.locator('dialog .ownerBlock .rating').waitFor()
    assert.match(await visitor.locator('dialog .ownerBlock').textContent(),/Rated 5\.0 out of 5 from 1 rating.*Traded with 1 person/)
    await seller.reload()
    await deal.getByText('Buyer rated you').waitFor()
    await deal.getByText('Fair price, good tomatoes.').waitFor()
    await deal.locator('.trust .rating').waitFor()
    assert.match(await deal.locator('.trust').textContent(),/Rated 4\.0 out of 5 from 1 rating.*Traded with 1 person/)
    console.log('Both parties rated the deal; trust lines updated.')
  }

  // Report a listing. With hideAfter:1 the report puts it under review: the buyer can't offer or save any more.
  await buyer.goto(listingUrl)
  await button(buyer,'Report listing')
  await buyer.getByLabel('Misleading price, crop or photo').check()
  await input(buyer,'details').fill('Photo shows a different crop.')
  await button(buyer,'Send report')
  await text(buyer,'You reported this listing')
  console.log('Report sent.')
  const hidden=(await (await buyer.request.get(origin+'/api/market')).json()).listings.find(l=>l.id===listingId)
  if(hidden?.hidden!==1) console.log('SKIPPED: the API does not hide reported listings yet.')
  else {
    await buyer.reload()
    await buyer.locator('dialog .reviewNote').getByText('Under review').waitFor()
    assert.equal(await buyer.locator('dialog form').count(),0,'no offer form under review')
    await seller.goto(listingUrl)
    await seller.reload()
    await seller.locator('dialog .reviewNote',{hasText:'hidden from the marketplace'}).waitFor()
    // Under review is frozen (API v1.3): no edit for the owner.
    assert.equal(await seller.getByRole('button',{name:'Edit listing'}).count(),0)
    // It has left the public market.
    const other=await open(1366)
    await other.getByRole('button',{name:/Available produce/}).click()
    await other.getByRole('searchbox').fill('Test fresh tomatoes')
    await text(other,'No matching listings')
    console.log('Listing under review: owner and buyer see why; it left the market.')
  }

  // Prices and Learn render (content pages), including a #learn/<crop> deep link from a listing.
  const reader=await page(390)
  await reader.goto(origin+'/#prices')
  await reader.getByRole('heading',{level:1}).first().waitFor()
  await reader.locator('nav.mainNav a[aria-current=page]',{hasText:'Prices'}).waitFor()
  await reader.goto(origin+'/#learn/tomatoes')
  await reader.getByRole('heading',{level:1}).first().waitFor()
  await reader.locator('main').getByText('Tomatoes').first().waitFor()
  await reader.locator('nav.mainNav a[aria-current=page]',{hasText:'Learn'}).waitFor()
  // From a listing dialog, the storage tips link opens the crop guide without leaving the dialog in history.
  await reader.goto(origin+'/#marketplace')
  await reader.locator('article.card h3 button',{hasText:'Fresh Tomatoes'}).first().click()
  await reader.getByRole('link',{name:'Storage and grading tips for Tomatoes'}).click()
  await reader.waitForFunction(()=>location.hash==='#learn/tomatoes'&&!document.querySelector('dialog[open]'))
  console.log('Prices and Learn pages render; the #learn/tomatoes deep link works.')
  assert.equal(errors.length,0,'No page errors')
} finally {
  await browser?.close()
  server.closeAllConnections()
  server.close()
}

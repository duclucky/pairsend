// Import Playwright after configuring the event-local browser cache.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {existsSync} from 'node:fs'
import {serve} from './server.mjs'
const path=resolve('../.cache/browsers')
if(!process.env.PLAYWRIGHT_BROWSERS_PATH&&existsSync(path))process.env.PLAYWRIGHT_BROWSERS_PATH=path
const {chromium}=await import('@playwright/test')
const b=await chromium.launch()
const app=await serve(0)
const errors=[],requests=[],secrets=[]
async function page(width,height){
  const ctx=await b.newContext({viewport:{width,height},permissions:['clipboard-read','clipboard-write']})
  const p=await ctx.newPage()
  p.setDefaultTimeout(7500)
  p.on('pageerror',e=>errors.push(e.name))
  p.on('request',r=>{requests.push(r.url(),r.postData()||'')})
  await p.goto(app.url)
  await p.waitForSelector('.person')
  return p
}
const fit=async p=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
async function create(p,amount,blocks,recipient,via=false){
  await p.fill('#amount',amount)
  await p.click('[data-name="'+recipient+'"]')
  await p.selectOption('#blocks',blocks)
  await p.click('#sendForm .primary')
  await p.waitForSelector('#confirm')
  if(via)assert.match(await p.innerText('#detail'),/Verified route/)
  await p.click('#confirm')
  await p.waitForSelector('#issued')
  const value=await p.inputValue('#issued')
  assert.ok(value.startsWith('ps1.'))
  secrets.push(value.split('.')[2])
  assert.equal(await p.locator('#issued').evaluate(e=>getComputedStyle(e).webkitTextSecurity),'disc')
  await p.click('#copy')
  await p.waitForFunction(()=>document.getElementById('copy').textContent==='Copied')
  await p.click('#done')
  return value
}
async function redeem(p,value,name,expect){
  await p.selectOption('#actor',name)
  await p.click('#receiveTab')
  await p.fill('#ticket',value)
  await p.click('#receiveForm .primary')
  if(expect){
    await p.waitForSelector('#error')
    assert.match(await p.innerText('#error'),expect)
    return
  }
  await p.waitForSelector('#confirm')
  await fit(p)
  assert.match(await p.innerText('#heading'),/Ticket verified/)
  await p.click('#confirm')
  await p.waitForFunction(()=>document.getElementById('detail').innerText.includes('Collected'))
  await p.click('#closeModal')
}
try {
  const sender=await page(1280,940),receiver=await page(375,812)
  await fit(sender);await fit(receiver)
  await sender.screenshot({path:'../.cache/desktop.png'})
  await receiver.screenshot({path:'../.cache/mobile.png',fullPage:true})
  const blocked=await fetch(app.url+'/sign',{method:'POST',headers:{Origin:'http://example.invalid','content-type':'application/json'},body:'{}'})
  assert.equal(blocked.status,403)
  await sender.fill('#amount','0.0000001')
  await sender.click('#sendForm .primary')
  assert.match(await sender.innerText('#error'),/six decimal/)
  const first=await create(sender,'12.25','60','Bao')
  assert.equal(await app.c.custody(),12250000)
  await redeem(receiver,first,'Minh',/different wallet/)
  assert.equal((await app.c.receipt(1)).status,'locked')
  await redeem(receiver,first,'Bao')
  assert.equal((await app.c.receipt(1)).status,'paid')
  await redeem(receiver,first,'Bao',/settled/)
  console.log('PASS two browser contexts, wrong wallet, correct claim, replay, precise amount and cross-origin rejection')
  await sender.waitForSelector('[data-name="Bao"] svg')
  const second=await create(sender,'3','60','Bao',true)
  await redeem(receiver,second.replace('ps1.2.','ps1.1.'),'Bao',/settled/)
  await redeem(receiver,first.replace('ps1.1.','ps1.2.'),'Bao',/does not match/)
  await redeem(receiver,second,'Bao')
  assert.equal((await app.c.receipt(2)).via,1)
  console.log('PASS verified route and fresh ticket')
  const third=await create(sender,'9','12','Minh')
  await redeem(receiver,third,'Bao',/different wallet/)
  await sender.click('[data-id="3"]')
  await sender.waitForSelector('#remaining')
  assert.equal(await sender.locator('#confirm').count(),0)
  await sender.waitForSelector('#confirm',{timeout:26000})
  assert.match(await sender.innerText('#confirm'),/Refund 9 GNOT/)
  await sender.click('#confirm')
  await sender.waitForFunction(()=>document.getElementById('detail').innerText.includes('Refunded'))
  await sender.click('#closeModal')
  await sender.click('#all')
  await sender.fill('#search input','1')
  await sender.click('#search button')
  await sender.waitForFunction(()=>document.getElementById('heading').innerText==='Transfer #1')
  await sender.click('#closeModal')
  assert.equal(await app.c.custody(),0)
  assert.equal((await app.c.receipt(3)).status,'refunded')
  console.log('PASS deadline refresh, sender refund, receipt lookup, zero custody')
  for(const [page,widths] of [[sender,[1280,900,782]],[receiver,[414,375,320]]]){
    for(const width of widths){await page.setViewportSize({width,height:850});await fit(page)}
    const storage=await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage]))
    assert.ok(secrets.every(k=>!storage.includes(k)))
  }
  assert.ok(secrets.every(k=>requests.every(r=>!r.includes(k))))
  assert.deepEqual(errors,[])
  assert.equal(await sender.getAttribute('#realm','href'),app.c.web)
  const response=await fetch(app.c.web)
  assert.equal(response.status,200)
  assert.match(await response.text(),/PairSend/)
  console.log('PASS gnoweb, six widths, no ticket secrets in captured URLs, request bodies or web storage')
} finally {await b.close();app.close()}

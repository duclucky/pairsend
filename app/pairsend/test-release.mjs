// Anonymous read-only browser checks for both static sites.
import {existsSync,readFileSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {preview} from './preview.mjs'
import assert from 'node:assert/strict'
if(existsSync('../.cache/browsers'))process.env.PLAYWRIGHT_BROWSERS_PATH ||=resolve('../.cache/browsers')
const {chromium}=await import('@playwright/test')
const prod=process.argv.includes('--production')
const app=prod?null:await preview(0,'mainnet')
const url=prod?'https://pairsend.vercel.app':app.url
const browser=await chromium.launch()
const errors=[]
const out='dist/screens'
mkdirSync(out,{recursive:true})
try{
 for(const site of ['mainnet','onyx']){
  const {rpcUrl,explorer,demoRecipient,network,chain}=await import('./dist/'+site+'/network.mjs')
  const prefix=site==='mainnet'?'/':'/onyx/'
  const target=url+prefix
  for(const name of ['index.html','onyx.css','base.mjs','client.mjs','network.mjs','qr.mjs','ticket.mjs','manrope.woff2','wallet.svg','share.png','mark.svg','LICENSES.txt']){
    const res=await fetch(target+(name==='index.html'?'':name))
    assert.equal(res.status,200,name)
    assert.ok(Buffer.from(await res.arrayBuffer()).equals(readFileSync('dist/'+site+'/'+name)),name)
    if(prod)assert.equal(res.headers.get('x-frame-options'),'DENY')
  }
  console.log('PASS byte match for all 12 assets at '+target)
  const page=await browser.newPage({viewport:{width:1440,height:930}})
  page.setDefaultTimeout(20000)
  page.on('pageerror',e=>errors.push(e.name))
  page.on('request',req=>{
    if(![url,'https://rpc.gno.land','https://rpc.onyx.testnets.gno.land'].some(host=>req.url().startsWith(host+'/')))errors.push('unexpected host')
    if(req.method()==='POST' && !['status','abci_query'].includes(req.postDataJSON().method))errors.push('unexpected RPC')
  })
  await page.goto(target)
  await page.waitForFunction(()=>document.getElementById('height').innerText.includes('#'))
  await page.evaluate(()=>document.fonts.ready)
  assert.ok(await page.evaluate(()=>document.fonts.check('16px Manrope')))
  assert.ok((await page.innerText('#net')).includes(network))
  assert.equal(await page.getAttribute('#realm','href'),explorer)
  if(site==='mainnet'){
    assert.equal(await page.locator('details#net,#switch,a[href*="/onyx/"]').count(),0)
    assert.doesNotMatch(await page.innerText('body'),/Onyx|testnet/i)
    assert.equal(await page.getAttribute('.v2Entry','href'),'/v2/')
  }else assert.equal(await page.getAttribute('#switch','href'),'/')
  for(const width of [1440,1280,1024,820,768,390,375,320]){
    await page.setViewportSize({width,height:width===1280?768:930})
    for(const action of ['request','claim','send']){
      await page.click('[data-tab="'+action+'"]')
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+' '+action)
    }
    if([1440,1280,390].includes(width))await page.screenshot({path:out+'/'+site+'-'+width+'.png',fullPage:true})
  }
  for(const [number,label] of [[1,'Collected'],[2,'Refunded']]){
    await page.fill('#number',String(number))
    await page.click('#search button')
    await page.locator('#detail').getByText(label,{exact:true}).waitFor()
    assert.equal(await page.getAttribute('#detail a','href'),explorer+':'+number)
    await page.click('#closeModal')
  }
  await page.click('#connect')
  await page.locator('#error a').waitFor()
  const link=target+'#request='+demoRecipient+'&ugnot=1234567'
  await page.goto(link+'&network='+(site==='mainnet'?'onyx-1':'gnoland-1'))
  await page.waitForFunction(()=>document.getElementById('error').innerText.includes('another network'))
  assert.equal(await page.inputValue('#to'),'')
  await page.goto(link+'&network='+chain)
  await page.waitForFunction(()=>document.getElementById('amount').value==='1.234567')
  assert.equal(await page.inputValue('#to'),demoRecipient)
  if(site==='onyx'){
    await page.click('summary')
    await page.click('#switch')
  }else await page.click('.v2Entry')
  await page.waitForFunction(()=>document.getElementById('height').innerText.includes('#'))
  assert.equal(new URL(page.url()).pathname,site==='mainnet'?'/v2/':'/')
  assert.equal(await page.innerText('#net'),'Gno Mainnet')
  await page.close()
  console.log('PASS '+network+' two settlements, correct RPC and network routing, eight widths, three tabs, no extension fallback')
 }
 assert.deepEqual(errors,[])
 for(const route of ['/api/transfer','/api/sign','/server.mjs','/onyx/server.mjs','/.env']){
   const res=await fetch(url+route)
   assert.ok([403,404].includes(res.status),route)
 }
 console.log('PASS static-only paths')
}finally{await browser.close();app?.close()}

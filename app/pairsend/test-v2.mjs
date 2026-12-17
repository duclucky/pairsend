import {readFileSync,existsSync,readdirSync} from 'node:fs'
import {resolve} from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import {spawnSync} from 'node:child_process'
import {preview} from './preview.mjs'
import assert from 'node:assert/strict'
if(existsSync('../.cache/browsers'))process.env.PLAYWRIGHT_BROWSERS_PATH ||=resolve('../.cache/browsers')
const {chromium}=await import('@playwright/test')
const prod=process.argv.includes('--production')
const app=prod?null:await preview(0,'mainnet')
const url=prod?'https://pairsend.vercel.app':app.url
const {chain,rpcUrl,realm,demoPayer}=await import('./dist/v2/network.mjs')
const browser=await chromium.launch()
const errors=[]
try{
  const context=await browser.newContext({timezoneId:'Asia/Ho_Chi_Minh',locale:'en-US'})
  const page=await context.newPage()
  page.setDefaultTimeout(18000)
  page.on('pageerror',e=>errors.push(e.name))
  for(const name of readdirSync('dist/v2')){
    const r=await fetch(url+'/v2/'+(name==='index.html'?'':name))
    assert.equal(r.status,200)
    assert.ok(Buffer.from(await r.arrayBuffer()).equals(readFileSync('dist/v2/'+name)),name)
    if(prod)assert.equal(r.headers.get('x-frame-options'),'DENY')
  }
  await page.goto(url+'/#receipt=3&network=gnoland-1')
  await page.locator('#detail').getByText('Refunded',{exact:true}).waitFor()
  assert.equal(await page.getAttribute('#detail a','href'),'https://'+realm.replace('/v2/','/')+':3')
  await page.click('#closeModal')
  assert.equal(await page.locator('.v2Entry').getAttribute('href'),'/v2/')
  assert.ok(await page.locator('.v2Entry').isVisible())
  assert.equal(await page.locator('details#net,#switch,a[href*="/onyx/"]').count(),0)
  await page.click('.v2Entry')
  await page.waitForURL(url+'/v2/')
  await page.waitForFunction(()=>!document.querySelector('#versionRetry').disabled||!document.querySelector('#workspace').hidden)
  const displayed=await page.locator('h1:visible').innerText()
  assert.ok(['V2 is awaiting activation','Protected payments · V2'].includes(displayed),displayed)
  if(displayed==='V2 is awaiting activation'){
    assert.equal(await page.isVisible('#connect'),false)
    assert.match(await page.innerText('#activationTime'),/21:50/)
    assert.equal(await page.getAttribute('#gpas','href'),'https://gpas.gno.land/?path='+realm)
  }else{
    await page.waitForFunction(()=>document.querySelector('#height').innerText.includes('#'))
    assert.equal(await page.getAttribute('#realm','href'),'https://'+realm)
    assert.equal(await page.getAttribute('.versionLink','href'),'/')
    assert.equal(await page.locator('.v2Entry').count(),0)
    assert.equal(await page.locator('details#net,#switch,a[href*="/onyx/"]').count(),0)
    assert.equal(await page.innerText('#net'),'Gno Mainnet')
    await page.click('#help')
    assert.doesNotMatch(await page.innerText('body'),/Onyx|testnet|Switch to V1/i)
    await page.getByRole('button',{name:'View V2 receipt #1'}).click()
    await page.locator('#detail a[href="'+('https://'+realm+':1')+'"]').waitFor()
    await page.click('#closeModal')
    const audit=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()
    assert.deepEqual(audit.violations.map(i=>[i.id,i.nodes[0].target]),[])
    console.log('PASS live V2 automated accessibility scan and mainnet-only navigation')
  }
  console.log('PASS V1 receipt 3, public V2 bundle and chain status:',displayed)
  for(const width of [320,390,820,1280]){
    await page.setViewportSize({width,height:870})
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  }
  if(await page.isVisible('#versionGate')){
    const audit=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()
    assert.deepEqual(audit.violations.map(i=>[i.id,i.nodes[0].target]),[])
    console.log('PASS automated accessibility scan of the activation page')
    await page.screenshot({path:'../../.hackathon/evidence/v2-wait-wide.png',fullPage:true})
    await page.setViewportSize({width:375,height:812})
    await page.screenshot({path:'../../.hackathon/evidence/v2-wait-mobile.png',fullPage:true})
  }
  if(!prod){
    let mode='absent'
    await page.clock.install({time:new Date('2026-12-17T14:45:00Z')})
    await page.route(rpcUrl+'/',async r=>{
      const {method,params}=r.request().postDataJSON()
      let result
      if(method==='status')result={node_info:{network:chain},sync_info:{latest_block_height:'123'}}
      else{
        assert.equal(method,'abci_query')
        let bytes
        if(params.path==='vm/qpkgmeta_json'){
          const meta={height:2349018,pending:mode==='pending',creator:mode==='creator'?'wrong':demoPayer,path:realm,status:mode==='pending'?'inert':['absent','rejected'].includes(mode)?mode:'live'}
          bytes=JSON.stringify(meta)
        }else if(params.path==='vm/qfile'){
          bytes=atob(params.data)===realm?'escrow.gno\ngnomod.toml':mode==='source'?'tampered':readFileSync('realm-v2/escrow.gno')
        }else bytes=atob(params.data).includes('Custody')?'(0 int64)':'("" string)'
        result={response:{ResponseBase:{Data:Buffer.from(bytes).toString('base64')}}}
      }
      await r.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:{result}})
    })
    for(const [state,message] of [['absent','awaiting deployment'],['pending','awaiting activation'],['rejected','not active'],['source','check failed'],['creator','check failed']]){
      mode=state
      await page.reload()
      await page.waitForFunction(m=>document.querySelector('#versionTitle').textContent.includes(m),message)
      assert.equal(await page.isVisible('#connect'),false)
      assert.equal(await page.isVisible('#send'),false)
    }
    mode='pending'
    await page.reload()
    await page.waitForSelector('#activationTime',{timeout:2500})
    assert.match(await page.innerText('#activationTime'),/21:50/)
    assert.equal(await page.getAttribute('#gpas','href'),'https://gpas.gno.land/?path='+realm)
    await page.clock.fastForward(330000)
    await page.waitForFunction(()=>document.querySelector('#versionStatus').textContent.includes('still pending'))
    assert.equal(await page.isVisible('#connect'),false)
    mode='live'
    await page.clock.fastForward(35000)
    console.log('PASS scheduled time does not authorize signing, automatic state refresh and activation')
    await page.waitForSelector('#workspace')
    assert.ok((await page.innerText('#workspace h1')).includes('V2'))
    await page.goto(url+'/v2/#receipt=3&network=gnoland-1')
    await page.waitForFunction(()=>document.querySelector('#error').textContent.includes('another PairSend version'))
    await page.goto(url+'/v2/#request='+demoPayer+'&ugnot=3&network=gnoland-1&version=2&ugnot=900')
    await page.waitForFunction(()=>document.querySelector('#error').textContent.includes('ambiguous'))
    assert.equal(await page.inputValue('#amount'),'')
    await page.goto(url+'/#receipt=3&network=gnoland-1&version=2')
    await page.waitForFunction(()=>document.querySelector('#error').textContent.includes('another PairSend version'))
    console.log('PASS simulated activation states, creator, exact code, retry and cross-version isolation')
  }
  assert.deepEqual(errors,[])
}finally{await browser.close();app?.close()}
if(!prod){
  const r=spawnSync(process.execPath,['test-onyx.mjs','--mainnet','--v2'],{env:{...process.env,PAIRSEND_LOCAL_VERSION:'v2'},stdio:'inherit',windowsHide:true})
  assert.equal(r.status,0)
}

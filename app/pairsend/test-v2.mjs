import {readFileSync,existsSync,readdirSync} from 'node:fs'
import {resolve} from 'node:path'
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
  const page=await browser.newPage()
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
  await page.click('summary')
  await page.click('#compact')
  await page.waitForURL(url+'/v2/')
  await page.waitForFunction(()=>!document.querySelector('#versionRetry').disabled||!document.querySelector('#workspace').hidden)
  console.log('PASS V1 receipt 3, public V2 bundle and chain status:',await page.locator('h1:visible').innerText())
  for(const width of [320,390,820,1280]){
    await page.setViewportSize({width,height:870})
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  }
  if(!prod){
    let mode='absent'
    await page.route(rpcUrl+'/',async r=>{
      const {method,params}=r.request().postDataJSON()
      let result
      if(method==='status')result={node_info:{network:chain},sync_info:{latest_block_height:'123'}}
      else{
        assert.equal(method,'abci_query')
        let bytes
        if(params.path==='vm/qpkgmeta_json'){
          const meta={creator:mode==='creator'?'wrong':demoPayer,path:realm,status:['absent','pending'].includes(mode)?mode:'live'}
          bytes=JSON.stringify(meta)
        }else if(params.path==='vm/qfile'){
          bytes=atob(params.data)===realm?'escrow.gno\ngnomod.toml':mode==='source'?'tampered':readFileSync('realm-v2/escrow.gno')
        }else bytes=atob(params.data).includes('Custody')?'(0 int64)':'("" string)'
        result={response:{ResponseBase:{Data:Buffer.from(bytes).toString('base64')}}}
      }
      await r.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:{result}})
    })
    for(const [state,message] of [['absent','awaiting deployment'],['pending','awaiting activation'],['source','check failed'],['creator','check failed']]){
      mode=state
      await page.reload()
      await page.waitForFunction(m=>document.querySelector('#versionTitle').textContent.includes(m),message)
      assert.equal(await page.isVisible('#connect'),false)
      assert.equal(await page.isVisible('#send'),false)
    }
    mode='live'
    await page.click('#versionRetry')
    await page.waitForSelector('#workspace')
    assert.ok((await page.innerText('#workspace h1')).includes('V2'))
    await page.goto(url+'/v2/#receipt=3&network=gnoland-1')
    await page.waitForFunction(()=>document.querySelector('#error').textContent.includes('another PairSend version'))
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

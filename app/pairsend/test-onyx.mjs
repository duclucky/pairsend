import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {preview} from './preview.mjs'
import {startChain} from './chain.mjs'
const main=process.argv.includes('--mainnet')
const v2=process.argv.includes('--v2')
const site=v2?'v2':main?'mainnet':'onyx'
if(v2&&(!main||process.argv.includes('--live')||process.env.PAIRSEND_LOCAL_VERSION!=='v2'))throw Error('Use a local V2 mainnet build')
const compact=process.env.PAIRSEND_LOCAL_VERSION==='v2'
if(compact&&process.argv.includes('--live'))throw Error('The compact realm is local only.')
const {rpcUrl,explorer,valid,units,display,realm,demoPayer,demoRecipient,chain:networkId}=await import('./dist/'+site+'/network.mjs')
if(existsSync('../.cache/browsers'))process.env.PLAYWRIGHT_BROWSERS_PATH ||=resolve('../.cache/browsers')
const {chromium}=await import('@playwright/test')
const app=await preview(0,v2?'mainnet':site)
const url=app.url+(v2?'/v2/':'/')
const suffix=v2?'&version=2':''
const browser=await chromium.launch()
const live=process.argv.includes('--live')
let local
const errors=[],bodies=[],calls=[]
async function visit(w){
  const page=await browser.newPage({viewport:{width:w,height:925}})
  page.setDefaultTimeout(14000)
  page.on('pageerror',e=>errors.push(e.name))
  page.on('request',r=>bodies.push(r.url(),r.postData()||''))
  if(local){
    // Route the candidate to local signers with local-only deposit caps.
    if(v2)await page.route('**/v2-gate.mjs',r=>r.fulfill({contentType:'text/javascript',body:readFileSync('dist/v2/v2-gate.mjs','utf8')
      .replace("chain!=='gnoland-1'","chain!=='"+local.chain+"'")
      .replace("'gno.land/r/'+demoPayer+'/pairsend/v2/escrow'","'"+local.realm+"'")}))
    await page.route('**/network.mjs',r=>r.fulfill({contentType:'text/javascript',body:readFileSync('dist/'+site+'/network.mjs','utf8')
      .replace("func==='Lock'?280000:5000",compact?"func==='Lock'?125000:1":"func==='Lock'?280000:5000")
      .replaceAll(realm,local.realm).replaceAll(networkId,local.chain)
      .replaceAll(demoPayer,local.accounts.Ana).replaceAll(demoRecipient,local.accounts.Bao)}))
    await page.route(rpcUrl+'/',async r=>{
      if(await page.evaluate(()=>window.down===true))return r.abort()
      const params=r.request().postDataJSON()
      assert.ok(['status','abci_query'].includes(params.method))
      if(v2&&params.params.path==='vm/qpkgmeta_json'){
        // The local package is loaded at genesis and has no public creator metadata.
        const meta={path:local.realm,creator:local.accounts.Ana,status:'live'}
        return r.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:{result:{response:{ResponseBase:{Data:btoa(JSON.stringify(meta))}}}}})
      }
      const res=await fetch(local.endpoint,{method:'POST',body:JSON.stringify(params),headers:{'content-type':'application/json'}})
      await r.fulfill({contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:await res.text()})
    })
    await page.exposeFunction('localTx',request=>{
      const {messages,networkInfo}=request
      assert.equal(messages.length,1)
      assert.equal(networkInfo.chainId,local.chain)
      assert.equal(messages[0].type,'/vm.m_call')
      const {caller,pkg_path,func,send,args}=messages[0].value
      assert.equal(pkg_path,local.realm)
      const who=Object.keys(local.accounts).find(n=>local.accounts[n]===caller)
      assert.ok(who)
      calls.push(JSON.stringify(request))
      const cap=messages[0].value.max_deposit
      const expected=v2?{Lock:125000,Claim:5000,Refund:5000}:compact?{Lock:125000,Claim:1,Refund:1}:{Lock:280000,Claim:5000,Refund:5000}
      assert.equal(cap,expected[func]+'ugnot')
      const tx=local.invoke(who,func,args,send?parseInt(send):0,parseInt(cap))
      assert.ok(tx.ok,tx.error)
      return {status:'success',data:{hash:tx.hash}}
    })
    await page.addInitScript(({accounts,chain})=>{
      window.who='Ana';window.chain=chain
      window.listeners={}
      window.adena={
        On:(event,fn)=>{window.listeners[event]=fn},
        AddEstablish:async()=>({status:'success'}),
        GetAccount:async()=>({status:'success',data:{address:accounts[window.who],chainId:window.chain}}),
        DoContract:async req=>{
          if(window.decline)return {status:'failed',type:'SIGN_REJECTED'}
          const res=await window.localTx(req)
          if(window.drop)window.down=true
          return res
        }
      }
    },{accounts:local.accounts,chain:local.chain})
  }
  await page.goto(url)
  await page.waitForFunction(()=>document.querySelector('#height').innerText.includes('#'))
  return page
}
const fit=async p=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
const wait=(p,id,s)=>p.waitForFunction(([id,s])=>document.getElementById(id).innerText.includes(s),[id,s])
const close=p=>p.click('#closeModal')
const submit=p=>p.click('#detail .primary')
async function switchTo(p,n){
  if(await p.innerText('#connect')==='Disconnect'){
    await p.click('#connect')
    await wait(p,'feed','Live receipts')
  }
  await p.evaluate(x=>window.who=x,n)
  await p.click('#connect')
  await wait(p,'feed','My transfers')
}
try{
  assert(valid(demoPayer)&&valid(demoRecipient))
  assert(!valid(demoPayer.slice(0,-1)+'q'))
  assert.equal(display(units('1.004500')),'1.0045')
  assert.throws(()=>units('0.0000001'))
  if(live){
    const slow=await browser.newPage()
    let release
    const waitForRPC=new Promise(done=>{release=done})
    await slow.route(rpcUrl+'/',async r=>{await waitForRPC;await r.continue()})
    await slow.goto(app.url,{waitUntil:'domcontentloaded'})
    await slow.fill('#amount','1.001')
    await slow.click('[data-tab="request"]')
    await slow.waitForSelector('#ask')
    assert.equal(await slow.getAttribute('#items','aria-busy'),'true')
    release()
    await wait(slow,'items','Collected')
    await slow.click('[data-tab="send"]')
    assert.equal(await slow.inputValue('#amount'),'1.001')
    console.log('PASS slow RPC does not block form input or reset amount')
    await slow.close()
    const p=await visit(1280)
    await wait(p,'items','Collected')
    await wait(p,'items','Refunded')
    await p.click('#connect')
    await wait(p,'error','Adena')
    await p.fill('#number','1')
    await p.click('#search button')
    await wait(p,'detail','Collected')
    assert.equal(await p.getAttribute('#detail a','href'),explorer+':1')
    await close(p)
    await p.reload()
    await wait(p,'items','Collected')
    for(const width of [1280,820,375,320]){
      await p.setViewportSize({width,height:940});await fit(p)
      if([1280,375].includes(width))await p.screenshot({path:'../../.hackathon/evidence/'+site+'-'+width+'.png',fullPage:true})
    }
    console.log('PASS live read-only RPC and browser receipts, no extension fallback, four widths')
  }else{
    local=await startChain()
    const {Ana,Bao,Minh}=local.accounts
    const a=await visit(1280),b=await visit(375)
    await a.evaluate(()=>window.chain='gnoland-1')
    await a.click('#connect')
    await wait(a,'error','Switch Adena')
    await a.evaluate(chain=>window.chain=chain,local.chain)
    await switchTo(a,'Ana');await switchTo(b,'Bao')
    await b.click('[data-tab="request"]')
    await b.fill('#ask','11.000001')
    await b.click('#request button')
    await b.waitForSelector('#detail canvas')
    assert.ok(await b.locator('canvas').evaluate(c=>c.width>130))
    await fit(b);await close(b)
    await a.goto(url+'#request='+Bao+'&ugnot=11000001'+suffix+(main?'':'&network=gnoland-1'))
    await wait(a,'error','another network')
    assert.equal(await a.inputValue('#amount'),'')
    await a.goto(url+'#request='+Bao+'&ugnot=11000001'+suffix+(main?'&network=gnoland-1':''))
    await a.waitForFunction(()=>document.querySelector('#to').value.startsWith('g1'))
    assert.equal(await a.inputValue('#amount'),'11.000001')
    await wait(a,'risk','Large first')
    const review=async()=>{await a.click('#send .primary');await a.waitForSelector('#dialog[open] #detail .primary');await wait(a,'heading','Check recipient')}
    await a.fill('#amount','0.001')
    await review()
    assert.ok((await a.innerText('.costWarning')).includes('could exceed'))
    assert.ok((await a.innerText('#detail')).includes(v2||compact?'0.126 GNOT':'0.281 GNOT'))
    await close(a)
    await a.fill('#amount','11.000001')
    await review()
    assert.ok((await a.innerText('#detail')).includes(v2||compact?'11.125001 GNOT':'11.280001 GNOT'))
    await a.evaluate(()=>window.who='Minh')
    await submit(a);await wait(a,'modalError','changed')
    await close(a)
    await a.evaluate(()=>{window.who='Ana';window.decline=true})
    await review();await submit(a);await wait(a,'detail','declined')
    assert.equal(calls.length,0);await close(a)
    console.log('PASS request QR and prefill, precision, network mismatch, account change, cancellation')
    await a.evaluate(()=>{window.decline=false;window.drop=true})
    await review();await submit(a);await wait(a,'heading','Check payment status')
    await a.evaluate(()=>{window.down=false;window.drop=false})
    await submit(a);await wait(a,'heading','locked')
    await a.click('#detail .secondary')
    const token=await a.innerText('.code')
    assert.ok(token.startsWith(v2?'ps2.1.':'ps1.1.'))
    assert.equal(calls.length,1)
    await a.click('.ticketStatus button')
    await a.waitForFunction(()=>/blocks? left to collect/.test(document.querySelector('.ticketStatus span')?.textContent))
    assert.ok((await a.innerText('.code'))===token)
    assert.equal(calls.length,1)
    console.log('PASS deposit warning, review totals and read-only tracking without extra signatures')
    a.once('dialog',d=>d.dismiss())
    await close(a)
    assert.ok(await a.locator('#dialog').isVisible())
    assert.ok((await a.innerText('.code'))===token,'The displayed private ticket changed')
    assert.equal(await local.custody(),11000001)
    if(!v2){
      a.once('dialog',d=>d.accept())
      await close(a)
    }
    await switchTo(b,'Minh')
    await b.click('[data-tab="claim"]')
    await b.fill('#ticket',(v2?'ps1.':'ps2.')+token.slice(4))
    await b.click('#claim .primary')
    assert.equal(await b.getAttribute('#error a','href'),v2?'/':'/v2/')
    assert.equal(calls.length,1)
    await b.fill('#ticket',token)
    assert.equal(await b.getAttribute('#ticket','type'),'password')
    await b.click('#visibility')
    assert.equal(await b.getAttribute('#ticket','type'),'text')
    await b.click('#visibility')
    await b.click('#claim .primary')
    await wait(b,'error','different wallet')
    await switchTo(b,'Bao')
    await b.fill('#ticket',token)
    await b.click('#claim .primary')
    await wait(b,'heading','Ticket verified')
    await fit(b)
    await submit(b);await wait(b,'detail','Collected')
    assert.equal(await local.custody(),0)
    assert.ok([...bodies,...calls].every(t=>!t.includes(token.split('.')[2])))
    console.log('PASS post-broadcast RPC failure, ticket recovery without duplicate, wrong wallet, correct signed claim, no raw ticket in adapter or requests')
    if(v2){
      await wait(a,'detail','Collected')
      assert.equal(await a.locator('.code').count(),0)
      assert.equal(await a.locator('#detail canvas').count(),0)
      assert.equal(calls.length,2)
      await close(a)
      console.log('PASS sender sees automatic settlement and expired ticket material is removed')
    }
    await a.click('#contacts');await a.waitForSelector('#detail .mono')
    await a.click('#detail .mono')
    assert.equal(await a.inputValue('#to'),Bao)
    await a.fill('#to',Minh);await a.fill('#amount','2')
    await a.click('#send .primary')
    await wait(a,'error','cannot be changed')
    await a.fill('#to',Bao)
    await review();await wait(a,'detail','Paired via');await close(a)
    const fake='aa'.repeat(32)
    assert.ok(local.invoke('Ana','Lock',[Bao,fake,3,1],500000).ok)
    const p=await local.receipt(2)
    for(let i=0;i<20&&await local.height()<p.cutoff;i++)await a.waitForTimeout(500)
    await a.click('#refunds')
    await a.waitForSelector('#detail .secondary')
    await a.click('#detail .secondary')
    await wait(a,'detail','Refundable')
    await submit(a);await wait(a,'detail','Refunded')
    assert.equal(await local.custody(),0)
    await close(a)
    await a.click('[data-show="received"]')
    await wait(a,'items','No matching')
    await a.click('[data-show="sent"]')
    await wait(a,'items','Collected')
    const [download]=await Promise.all([a.waitForEvent('download'),a.click('#export')])
    const csv=readFileSync(await download.path(),'utf8')
    assert.equal(csv.trim().split('\n').length,3)
    assert.ok(csv.includes('Refunded')&&csv.includes('Collected')&&!csv.includes(token.split('.')[2]))
    console.log('PASS private ticket visibility, direction filters and export without secrets')
    await a.evaluate(()=>window.listeners.changedNetwork())
    await a.waitForSelector('#walletWarning')
    const count=calls.length
    await a.click('#send .primary');await wait(a,'error','Wallet changed')
    assert.equal(calls.length,count)
    await a.click('#connect')
    await a.waitForSelector('#walletWarning',{state:'hidden'})
    console.log('PASS provider network events suspend signing until reconnect')
    console.log('PASS verified route, changed recipient blocked, sender refund. Adena API is a test double backed by signed local Gno transactions.')
  }
  assert.deepEqual(errors,[])
}finally{await browser.close();local?.close();app.close()}

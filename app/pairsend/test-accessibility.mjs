// Exercise the public client with a disposable browser. No extension, signing or local keyring.
import assert from 'node:assert/strict'
import {existsSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {preview} from './preview.mjs'
import AxeBuilder from '@axe-core/playwright'
if(existsSync('../.cache/browsers'))process.env.PLAYWRIGHT_BROWSERS_PATH ||=resolve('../.cache/browsers')
const {chromium}=await import('@playwright/test')
const site=process.argv.includes('--mainnet')?'mainnet':'onyx'
const {chain,rpcUrl}=await import('./dist/'+site+'/network.mjs')
const app=await preview(0,site)
const browser=await chromium.launch()
const context=await browser.newContext()
await context.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{
  writeText:async text=>{window.testCopy=text},readText:async()=>window.testCopy
}}))
const page=await context.newPage()
page.setDefaultTimeout(16000)
const problems=new Map()
let states=0
const out='dist/screens'
mkdirSync(out,{recursive:true})
async function scan(name){
 const {violations}=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze()
 for(const issue of violations)for(const n of issue.nodes)problems.set(issue.id+' '+n.target.join(' '),n.failureSummary)
 states++
 await page.screenshot({path:out+'/'+site+'-'+name+'.png',fullPage:true})
}
try{
 await page.goto(app.url)
 await page.waitForFunction(()=>document.getElementById('height').innerText.includes('#'))
 await page.evaluate(()=>document.fonts.ready)
 for(const width of [1280,375]){
   await page.setViewportSize({width,height:width>500?768:812})
   for(const tab of ['send','request','claim']){
     await page.click('[data-tab="'+tab+'"]')
     await scan(tab+width)
   }
   await page.click('#help')
   await scan('guide'+width)
   await page.keyboard.press('Escape')
   await page.click('[data-tab="send"]')
   await page.goto(app.url+'/#receipt=2&network='+chain)
   await page.locator('.outcome.refunded').waitFor()
   await scan('receipt'+width)
   assert.ok(await page.evaluate(()=>document.getElementById('dialog').scrollWidth<=document.getElementById('dialog').clientWidth))
   await page.click('.receipt-link')
   await page.getByText('Copied',{exact:true}).waitFor()
   assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),app.url+'/#receipt=2&network='+chain)
   await page.keyboard.press('Escape')
   await page.waitForFunction(()=>location.hash==='')
 }
 await page.route(rpcUrl+'/',r=>r.abort())
 await page.click('#reload')
 await page.locator('#warning').waitFor()
 await scan('offline')
 await page.unroute(rpcUrl+'/')
 await page.click('#reload')
 await page.locator('#warning').waitFor({state:'hidden'})
 assert.ok(!await page.isVisible('#error'))
 for(const [issue,detail] of problems)console.log(issue,detail)
 assert.equal(problems.size,0)
 console.log('PASS '+site+' automated accessibility scans on '+states+' views, receipt link round trip, network recovery')
}finally{await browser.close();app.close()}

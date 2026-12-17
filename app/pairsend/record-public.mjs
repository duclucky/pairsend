// Record an anonymous, read-only visit to the production site. No local accounts or tickets.
import {resolve} from 'node:path'
import {mkdirSync,existsSync,mkdtempSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {setTimeout as pause} from 'node:timers/promises'
import assert from 'node:assert/strict'
if(existsSync('../.cache/browsers'))process.env.PLAYWRIGHT_BROWSERS_PATH ||=resolve('../.cache/browsers')
const {chromium}=await import('@playwright/test')
const viewport={width:1440,height:844}
mkdirSync('dist',{recursive:true})
const dir=mkdtempSync(resolve('dist/live-'))
const browser=await chromium.launch()
const ctx=await browser.newContext({viewport,recordVideo:{dir,size:viewport}})
const p=await ctx.newPage()
const video=p.video(),start=Date.now(),captions=[]
const mark=text=>captions.push({t:Date.now()-start,text})
const clock=t=>new Date(t).toISOString().slice(11,23).replace('.',',')
const errors=[]
p.on('pageerror',e=>errors.push(e.name))
p.on('request',r=>{
 if(r.method()==='POST'&&!['status','abci_query'].includes(r.postDataJSON().method))errors.push('unexpected request')
})
async function open(id,status){
 const item=p.locator('.item').filter({hasText:'Transfer #'+id})
 await item.hover()
 await pause(450)
 await item.click()
 await p.locator('.outcome').getByText(status,{exact:true}).waitFor()
 assert.equal(await p.locator('#detail .row b').first().innerText(),'Gno Mainnet')
}
try{
 await p.goto('https://pairsend.vercel.app/')
 await p.locator('#items .paid').first().waitFor()
 await p.evaluate(()=>document.fonts.ready)
 assert.ok((await p.innerText('summary')).includes('Gno Mainnet'))
 mark('PairSend   /   Protect a GNOT payment with a wallet and a private ticket.')
 await pause(3900)
 await open(1,'Collected')
 mark('Mainnet   /   The named recipient proved they had the ticket and collected before expiry.')
 await pause(4600)
 await p.click('#closeModal')
 await pause(600)
 await open(2,'Refunded')
 mark('Mainnet   /   Same recipient, fresh ticket. Nobody collected the second payment.')
 await pause(3700)
 await p.hover('#detail a')
 mark('After the cutoff the sender reclaimed the principal. Check either receipt on Gno.land.')
 await pause(4000)
 await p.click('#closeModal')
 await pause(500)
 await p.click('summary')
 mark('Switch to Onyx to explore with test tokens. The two networks have separate receipts.')
 await pause(1800)
 await p.click('#switch')
 await p.locator('#items .refunded').first().waitFor()
 assert.ok((await p.innerText('summary')).includes('Onyx testnet'))
 await pause(2800)
 mark('pairsend.vercel.app    /    Inspect public receipts without connecting a wallet.')
 await pause(3500)
 mark('')
 assert.deepEqual(errors,[])
}finally{await ctx.close();await browser.close()}
const srt=captions.slice(0,-1).map(({t,text},i)=>(i+1)+'\n'+clock(t)+' --> '+clock(captions[i+1].t-1)+'\n'+text+'\n').join('\n')
writeFileSync(resolve(dir,'captions.srt'),srt)
const target=resolve('dist/pairsend-mainnet.mp4')
execFileSync('ffmpeg',['-loglevel','error','-y','-i',await video.path(),'-vf',
  "pad=1440:924:0:0:color=0x063f34,subtitles=captions.srt:force_style='Fontname=Segoe UI,Fontsize=8,PrimaryColour=&H00FFFFFF,Outline=0,Shadow=0,MarginV=8,Alignment=2'",
  '-ss',(captions[0].t/1000).toFixed(3),'-c:v','libx264','-pix_fmt','yuv420p','-crf','16','-movflags','+faststart',target],{cwd:dir,windowsHide:true})
console.log('PASS production receipt walkthrough. Check captions and framing in '+target)

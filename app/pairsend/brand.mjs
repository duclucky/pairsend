// Render the share image locally from the same typeface and mark as the static site.
import {existsSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
if(existsSync('../.cache/browsers'))process.env.PLAYWRIGHT_BROWSERS_PATH ||=resolve('../.cache/browsers')
const {chromium}=await import('@playwright/test')
const browser=await chromium.launch()
try{
 const page=await browser.newPage({viewport:{width:1200,height:630}})
 const font=readFileSync('node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2').toString('base64')
 const logo=readFileSync('onyx/mark.svg','utf8')
 const lines=Array.from({length:65},(_,i)=>`<path d="M 260 ${535+i*5} C 480 ${540-i*4} 620 ${620+i*4} ${740+i*4} ${300+i*5} S ${1050+i*2} ${-130+i*7} 1280 ${120+i*4}" opacity="${.46+Math.sin(i/13)*.3}"/>`).join('')
 await page.setContent(`<style>
 @font-face{font-family:Manrope;src:url(data:font/woff2;base64,${font});font-weight:200 800}
 *{box-sizing:border-box}body{margin:0;color:#fff;font:600 32px Manrope;background:linear-gradient(112deg,#022f28,#02553f 55%,#0e7651);padding:67px 77px;height:630px}
 .waves{position:absolute;inset:0;z-index:-1;mask-image:linear-gradient(90deg,transparent 22%,black)}
 header{display:flex;align-items:center;gap:15px;font-weight:800;font-size:46px;letter-spacing:-2px}header svg{width:60px}
 h1{font-size:86px;letter-spacing:-4px;line-height:1.11;margin:63px 0 53px;font-weight:770}
 em{color:#bafa91;font-style:normal}
 footer{color:#d5efe3;font-size:29px;letter-spacing:-.6px}
 </style><svg class="waves" width="1200" height="630" stroke="#bafa91" stroke-width="1.5" fill="none">${lines}</svg>
 <header>${logo}PairSend</header>
 <h1>One payment.<br><em>Two keys to collect.</em></h1>
 <footer>Wallet + private ticket &nbsp; / &nbsp; Built on Gno.land</footer>`)
 await page.evaluate(()=>document.fonts.ready)
 await page.screenshot({path:'onyx/share.png'})
}finally{await browser.close()}

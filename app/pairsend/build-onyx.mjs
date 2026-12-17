import {mkdirSync,copyFileSync,readFileSync,writeFileSync} from 'node:fs'
const read=file=>readFileSync(file,'utf8')
const base=read('node_modules/@scure/base/LICENSE')
const license='qrcode-generator 2.0.4\n'+base.replace(/Copyright.*$/m,'Copyright (c) 2009 Kazuhiko Arase')+'\n@scure/base 1.2.6\n'+base+'\nManrope\n'+read('node_modules/@fontsource-variable/manrope/LICENSE')
for(const site of ['onyx','mainnet']){
  const main=site==='mainnet',out='dist/'+site
  mkdirSync(out,{recursive:true})
  for(const file of ['index.html','network.mjs']){
    let s=read('onyx/'+file)
    if(main)s=s.replaceAll('https://rpc.onyx.testnets.gno.land','https://rpc.gno.land')
      .replaceAll('https://onyx.testnets.gno.land','https://gno.land')
      .replaceAll('onyx-1','gnoland-1').replaceAll('Onyx testnet','Gno Mainnet')
      .replaceAll('test GNOT','GNOT').replaceAll('Test tokens','Real funds')
      .replace(/<details id="net">.*?<\/details>/,'<span id="net" class="networkLabel"><i></i>Gno Mainnet</span>')
      .replaceAll('Onyx RPC','Mainnet RPC').replaceAll('Onyx realm','mainnet realm')
      .replaceAll('Onyx response','mainnet response').replaceAll('select Onyx','select Gno Mainnet')
      .replaceAll('to Onyx (','to Gno Mainnet (').replaceAll('for Onyx','for mainnet')
      .replaceAll('class="testnet"','class="mainnet"')
    writeFileSync(out+'/'+file,s)
  }
  for(const file of ['client.mjs','onyx.css','mark.svg','wallet.svg','share.png'])copyFileSync('onyx/'+file,out+'/'+file)
  copyFileSync('web/ticket.mjs',out+'/ticket.mjs')
  copyFileSync('node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2',out+'/manrope.woff2')
  copyFileSync('node_modules/qrcode-generator/dist/qrcode.mjs',out+'/qr.mjs')
  copyFileSync('node_modules/@scure/base/lib/esm/index.js',out+'/base.mjs')
  writeFileSync(out+'/LICENSES.txt',license)
  console.log('Built '+out)
}

// Build the compact release in its own directory. Existing URLs always use V1.
const out='dist/v2'
mkdirSync(out,{recursive:true})
for(const f of ['base.mjs','qr.mjs','ticket.mjs','client.mjs','mark.svg','wallet.svg','share.png','manrope.woff2','LICENSES.txt']){
  copyFileSync('dist/mainnet/'+f,out+'/'+f)
}
const mainPage=read('dist/mainnet/index.html')
const v2Page=mainPage.replace('src="./client.mjs"','src="./v2-gate.mjs"')
  .replace('<body class="mainnet">','<body class="mainnet" data-version="2">'+read('onyx/v2-gate.html'))
  .replace('<header>','<header hidden>').replace('<main class="wrap" id="workspace">','<main class="wrap" id="workspace" hidden><a class="versionLink" href="/">← V1 tickets and receipts</a>')
  .replaceAll('PairSend · Gno Mainnet','PairSend V2 · Gno Mainnet')
  .replace('Protected payments','Protected payments · V2')
  .replace('Send GNOT with a private ticket. Reclaim uncollected funds after expiry.', 'Use a private ticket to collect. Reclaim uncollected funds after expiry.')
  .replace('ps1.…','ps2.…')
  .replace('Gno Mainnet · Real funds','Gno Mainnet · V2 · Real funds')
writeFileSync(out+'/index.html',v2Page)
writeFileSync('dist/mainnet/index.html',mainPage
  .replace('<h1>Protected payments</h1>', '<h1>Protected payments · V1</h1>')
  .replace('Send GNOT with a private ticket. Reclaim uncollected funds after expiry.', 'Keep using V1 for existing tickets. <a class="v2Entry" href="/v2/">Start a new payment in V2 →</a>')
)
writeFileSync(out+'/onyx.css',read('dist/mainnet/onyx.css')+'\n'+read('onyx/v2-gate.css'))
const network=read('dist/mainnet/network.mjs')
  .replace('/pairsend/escrow','/pairsend/v2/escrow')
  .replace("func==='Lock'?280000:5000","func==='Lock'?125000:5000")
if(!network.includes('/pairsend/v2/escrow')||!network.includes('?125000:5000'))throw Error('V2 network build failed')
writeFileSync(out+'/network.mjs',network)
const {createHash}=await import('node:crypto')
const digest=createHash('sha256').update(readFileSync('realm-v2/escrow.gno')).digest('hex')
writeFileSync(out+'/v2-gate.mjs',read('onyx/v2-gate.mjs').replace('__ESCROW_SHA256__',digest))
console.log('Built '+out+' with escrow SHA256 '+digest)

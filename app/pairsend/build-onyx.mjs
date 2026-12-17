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
      .replaceAll('href="/" id="switch">Gno Mainnet','href="/onyx/" id="switch">Onyx testnet')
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

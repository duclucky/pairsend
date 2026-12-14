import {mkdirSync,copyFileSync,readFileSync,writeFileSync} from 'node:fs'
const out='dist/onyx'
mkdirSync(out,{recursive:true})
for(const file of ['index.html','client.mjs','network.mjs','onyx.css'])copyFileSync('onyx/'+file,out+'/'+file)
for(const file of ['ticket.mjs','style.css'])copyFileSync('web/'+file,out+'/'+file)
copyFileSync('node_modules/qrcode-generator/dist/qrcode.mjs',out+'/qr.mjs')
copyFileSync('node_modules/@scure/base/lib/esm/index.js',out+'/base.mjs')
const license=readFileSync('node_modules/@scure/base/LICENSE','utf8')
writeFileSync(out+'/LICENSES.txt','qrcode-generator 2.0.4\n'+license.replace(/Copyright.*$/m,'Copyright (c) 2009 Kazuhiko Arase')+'\n@scure/base 1.2.6\n'+license)
console.log('Built static Onyx site in '+out)

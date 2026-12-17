import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {once} from 'node:events'
import {pathToFileURL} from 'node:url'
export async function preview(port=4318,site='onyx'){
 const files=['index.html','mark.svg','wallet.svg','share.png','manrope.woff2','onyx.css','client.mjs','network.mjs','base.mjs','qr.mjs','ticket.mjs','LICENSES.txt']
 const types={png:'image/png',woff2:'font/woff2',svg:'image/svg+xml',html:'text/html',mjs:'text/javascript',css:'text/css',txt:'text/plain'}
 const server=createServer((req,res)=>{
   const onyx=req.url.startsWith('/onyx/')
   const v2=req.url.startsWith('/v2/')
   const file=req.url.slice(onyx?6:v2?4:1)||'index.html'
   if((!files.includes(file)&&!(v2&&file==='v2-gate.mjs'))||req.method!=='GET'){res.writeHead(404);res.end();return}
   res.writeHead(200,{'Content-Type':types[file.split('.').at(-1)]+'; charset=utf-8','Cache-Control':'no-store','X-Frame-Options':'DENY','X-Content-Type-Options':'nosniff'})
   res.end(readFileSync('dist/'+(onyx?'onyx':v2?'v2':site)+'/'+file))
 })
 server.listen(port,'127.0.0.1')
 await once(server,'listening')
 return {url:'http://127.0.0.1:'+server.address().port,close(){server.close();server.closeAllConnections()}}
}
if(import.meta.url===pathToFileURL(process.argv[1]).href)console.log('Preview '+(await preview(4318,process.argv.includes('--mainnet')?'mainnet':'onyx')).url)

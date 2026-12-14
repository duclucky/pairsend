import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {once} from 'node:events'
import {pathToFileURL} from 'node:url'
export async function preview(port=4318){
 const files=['index.html','style.css','onyx.css','client.mjs','network.mjs','base.mjs','qr.mjs','ticket.mjs','LICENSES.txt']
 const types={html:'text/html',mjs:'text/javascript',css:'text/css',txt:'text/plain'}
 const server=createServer((req,res)=>{
   const file=req.url==='/'?'index.html':req.url.slice(1)
   if(!files.includes(file)||req.method!=='GET'){res.writeHead(404);res.end();return}
   res.writeHead(200,{'Content-Type':types[file.split('.').at(-1)]+'; charset=utf-8','Cache-Control':'no-store','X-Frame-Options':'DENY','X-Content-Type-Options':'nosniff'})
   res.end(readFileSync('dist/onyx/'+file))
 })
 server.listen(port,'127.0.0.1')
 await once(server,'listening')
 return {url:'http://127.0.0.1:'+server.address().port,close(){server.close();server.closeAllConnections()}}
}
if(import.meta.url===pathToFileURL(process.argv[1]).href)console.log('Onyx preview '+(await preview()).url)

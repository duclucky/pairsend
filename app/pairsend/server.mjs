// Loopback only. All three accounts are disposable fixtures for a private gnodev chain.
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {once} from 'node:events'
import {startChain,names,fee} from './chain.mjs'
import {pathToFileURL} from 'node:url'

const assets={'/':'index.html','/style.css':'style.css','/app.mjs':'app.mjs','/ticket.mjs':'ticket.mjs'}
const types={html:'text/html',css:'text/css',mjs:'text/javascript'}
const int=(x,max=999999999)=>Number.isSafeInteger(x)&&x>0&&x<=max
const hex=(x,len)=>typeof x==='string'&&x.length===len&&/^[0-9a-f]+$/.test(x)
function argumentsFor(a,c){
  if(!names.includes(a.actor))throw Error('Unknown test wallet')
  if(a.action==='Lock'&&Object.values(c.accounts).includes(a.to)&&c.accounts[a.actor]!==a.to&&
    int(a.amount,1000000000)&&hex(a.ticket,64)&&[12,60,300,900].includes(a.blocks)&&(a.via===0||int(a.via))){
    return [a.actor,'Lock',[a.to,a.ticket,a.blocks,a.via],a.amount]
  }
  if(a.action==='Claim'&&int(a.id)&&hex(a.proof,128))return [a.actor,'Claim',[a.id,a.proof]]
  if(a.action==='Refund'&&int(a.id))return [a.actor,'Refund',[a.id]]
  throw Error('Invalid test payment')
}
export async function serve(port=4317){
  const c=await startChain()
  const txs=new Map()
  let host
  const server=createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'")
    const reply=(status,data)=>{
      res.writeHead(status,{'content-type':'application/json'})
      res.end(JSON.stringify(data))
    }
    try{
      if(req.headers.host!==host || (req.headers['sec-fetch-site']&& !['none','same-origin'].includes(req.headers['sec-fetch-site'])))return reply(403,{error:'Local requests only'})
      if(req.method==='GET'&&Object.hasOwn(assets,req.url)){
        const file=assets[req.url], bytes=readFileSync(new URL('web/'+file,import.meta.url))
        res.writeHead(200,{'content-type':types[file.split('.').pop()]+'; charset=utf-8'})
        return res.end(bytes)
      }
      const annotate=p=>p&&({...p,...txs.get(p.id)})
      if(req.method==='GET'&&req.url==='/state'){
        const [height,records,custody,...balances]=await Promise.all([c.height(),c.recent(),c.custody(),...names.map(c.balance)])
        return reply(200,{chain:c.chain,realm:c.realm,web:c.web,height,records:records.map(annotate),custody,
          accounts:c.accounts,balances:Object.fromEntries(names.map((n,i)=>[n,balances[i]])),fee})
      }
      const id=/^\/receipt\/([1-9]\d{0,8})$/.exec(req.url)?.[1]
      if(req.method==='GET'&&id)return reply(200,annotate(await c.receipt(Number(id))))
      if(req.method!=='POST'||req.url!=='/sign')return reply(404,{error:'Not found'})
      if(req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')
        return reply(403,{error:'Same origin required'})
      let body=''
      for await(const chunk of req){body+=chunk;if(body.length>1200)return reply(413,{error:'Payload too large'})}
      let a,args
      try{a=JSON.parse(body);args=argumentsFor(a,c)}catch{return reply(400,{error:'Invalid local transaction'})}
      const tx=c.invoke(...args)
      if(!tx.ok)return reply(409,{error:tx.error||'Check the latest chain state before retrying'})
      const p=a.action==='Lock'?(await c.recent()).find(p=>p.from===c.accounts[a.actor]&&p.ticket===a.ticket):await c.receipt(a.id)
      if(!p)throw Error()
      const events=(await c.transaction(tx.hash)).ResponseBase.Events||[]
      const storage=events.filter(x=>x['@type']==='/tm.StorageDepositEvent').reduce((n,x)=>n+parseInt(x.fee_delta),0)
      const entry={hash:tx.hash,gas:tx.gas,storage}
      txs.set(p.id,{...txs.get(p.id),[a.action==='Lock'?'lockTx':'closeTx']:entry})
      return reply(200,annotate(p))
    }catch{return reply(503,{error:'Could not confirm the chain response. Check activity before retrying.'})}
  })
  const close=()=>{server.close();server.closeAllConnections();c.close()}
  try{
    server.listen(port,'127.0.0.1')
    await once(server,'listening')
    host='127.0.0.1:'+server.address().port
    return {url:'http://'+host,close,c}
  }catch(err){close();throw err}
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const s=await serve(Number(process.env.PORT||4317))
  console.log('PairSend • disposable local Gno wallets only • '+s.url)
  for(const event of ['SIGINT','SIGTERM'])process.once(event,()=>{s.close();process.exit()})
}

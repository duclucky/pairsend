// Read-only network evidence for the first two PairSend transfers.
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {height,receipt,realm,rpcUrl,explorer,accountPage,demoPayer,demoRecipient,custody,balance} from './dist/onyx/network.mjs'
async function rpc(method,params){
 const response=await fetch(rpcUrl,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:1,jsonrpc:'2.0',method,params}),signal:AbortSignal.timeout(15000)})
 const data=await response.json()
 assert.ok(data.result)
 return data.result
}
async function query(path,s){
 const r=(await rpc('abci_query',{path,data:btoa(s)})).response.ResponseBase
 assert.equal(r.Error,null)
 return Buffer.from(r.Data,'base64').toString('utf8')
}
const meta=JSON.parse(await query('vm/qpkgmeta_json',realm))
assert.equal(meta.status,'live')
assert.equal(meta.creator,demoPayer)
const code=await query('vm/qfile',realm+'/escrow.gno')
assert.equal(code.trim(),readFileSync('realm/escrow.gno','utf8').replaceAll('\r\n','\n').trim())
const hashes=[
 ['faucet',Buffer.from('e0283126792c1b88570a8956f80f925a1fb43cb99ea863a856fdd7ba79d37c4f','hex').toString('base64')],
 ['deploy','E1x2Mxju2piuAqAnQhEeeKTH/C5Q6P9szyLCOPbpL+8='],
 ['fund recipient','L5uLpck9DODPqyU3mQI0xZmgpT4uNuLXOm15wbjPfyc='],
 ['lock 1','R59r7t8X+k79EfIu9kiO1Uv14fKZNejEBQchMV6Rerw='],
 ['claim 1','O0qiw0eX0go/N+8SbI2WsyFExPl+DP9JEclE5Oq1NcM='],
 ['lock 2','9zc60fYhhuEcXm7j2/VYOZ75unnGp8NydPpmt2j+NH4='],
 ['refund 2','Ejc8CcfA7Q9hlAX9oVu8tRjahmQcMoy7zMeobcCJja0=']
]
const transactions=[]
for(const [label,hash] of hashes){
 const r=await rpc('tx',{hash})
 const base=r.tx_result.ResponseBase
 assert.equal(base.Error,null)
 const events=base.Events||[]
 transactions.push({label,height:r.height,hash,events})
}
for(const [index,to,coins] of [[0,demoPayer,50000000],[2,demoRecipient,500000],[4,demoRecipient,100000],[6,demoPayer,50000]]){
 assert.ok(transactions[index].events.some(e=>e.to===to&&e.coins===coins+'ugnot'),transactions[index].label)
}
const receipts=await Promise.all([receipt(1),receipt(2)])
assert.deepEqual(receipts.map(p=>[p.id,p.from,p.to,p.status,p.amount,p.via]),[[1,demoPayer,demoRecipient,'paid','100000',0],[2,demoPayer,demoRecipient,'refunded','50000',1]])
assert.ok(Number(transactions[4].height)<receipts[0].cutoff)
assert.ok(Number(transactions[6].height)>=receipts[1].cutoff)
for(const p of receipts){
 const r=await fetch(explorer+':'+p.id,{signal:AbortSignal.timeout(12000)})
 assert.ok(r.ok&&(await r.text()).includes('PairSend receipt '+p.id))
}
const walletBalances=await Promise.all([balance(demoPayer),balance(demoRecipient)])
const head=await height()
console.log(JSON.stringify({checkedAt:new Date().toISOString(),head,meta,explorer,codeSHA256:createHash('sha256').update(code).digest('hex'),transactions,receipts,walletBalances,custody:await custody()},null,2))

// Read-only network evidence for the first two PairSend transfers.
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {height,receipt,realm,rpcUrl,explorer,accountPage,demoPayer,demoRecipient,custody,balance} from './dist/mainnet/network.mjs'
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
const hashes=JSON.parse(readFileSync('mainnet-transactions.json','utf8'))
assert.deepEqual(hashes.map(([label])=>label),['funding','deploy','fund recipient','lock 1','claim 1','lock 2','refund 2'])
const transactions=[]
for(const [label,hash] of hashes){
 const r=await rpc('tx',{hash})
 const base=r.tx_result.ResponseBase
 assert.equal(base.Error,null)
 assert.equal(r.hash,hash)
 // Keep only PairSend's funding event from the larger distribution.
 const events=(base.Events||[]).filter(e=>label!=='funding'||e.to===demoPayer)
 transactions.push({label,height:r.height,hash,gasUsed:r.tx_result.GasUsed,events})
}
for(const [index,to,coins] of [[0,demoPayer,50000000],[2,demoRecipient,12000],[4,demoRecipient,10000],[6,demoPayer,5000]]){
 assert.ok(transactions[index].events.some(e=>e.to===to&&e.coins===coins+'ugnot'),transactions[index].label)
}
assert.equal(Number(transactions[1].height),Number(meta.height))
assert.equal(meta.path,realm)
for(const i of [3,5]){
  const deposit=transactions[i].events.find(e=>e.from===demoPayer&&e.coins===(i===3?'10000ugnot':'5000ugnot'))
  assert.ok(deposit)
  assert.ok(transactions[i+1].events.some(e=>e.from===deposit.to&&e.coins===deposit.coins))
}
const receipts=await Promise.all([receipt(1),receipt(2)])
assert.deepEqual(receipts.map(p=>[p.id,p.from,p.to,p.status,p.amount,p.via]),[[1,demoPayer,demoRecipient,'paid','10000',0],[2,demoPayer,demoRecipient,'refunded','5000',1]])
assert.equal(Number(transactions[3].height)+60,receipts[0].cutoff)
assert.equal(Number(transactions[5].height)+3,receipts[1].cutoff)
assert.ok(Number(transactions[4].height)<receipts[0].cutoff)
assert.ok(Number(transactions[6].height)>=receipts[1].cutoff)
for(const p of receipts){
 const r=await fetch(explorer+':'+p.id,{signal:AbortSignal.timeout(12000)})
 assert.ok(r.ok&&(await r.text()).includes('PairSend receipt '+p.id))
}
const walletBalances=await Promise.all([balance(demoPayer),balance(demoRecipient)])
const head=await height()
console.log(JSON.stringify({checkedAt:new Date().toISOString(),head,meta,explorer,codeSHA256:createHash('sha256').update(code).digest('hex'),transactions,receipts,walletBalances,custody:await custody()},null,2))

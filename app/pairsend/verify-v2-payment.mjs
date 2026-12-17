// Public transaction and receipt checks only. No keys or payment tickets are loaded.
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {rpcUrl,height,receipt,realm,custody,chain} from './dist/v2/network.mjs'
const sender='g1ghr0ew8cm530t8rfrh7k6dfl23c6umstjhk7jr'
const payee='g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg'
const vault='g1sckl65jt673ws3pc939vfsamjvwd7pg3cu7pz8'
assert.equal(chain,'gnoland-1')
assert.equal(realm,'gno.land/r/'+payee+'/pairsend/v2/escrow')
async function rpc(method,params){
  const r=await fetch(rpcUrl,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:1,jsonrpc:'2.0',method,params}),signal:AbortSignal.timeout(15000)})
  const {result}=await r.json()
  assert.ok(result)
  return result
}
async function check(hash,action){
  const tx=await rpc('tx',{hash})
  const bytes=Buffer.from(tx.tx,'base64')
  assert.equal(createHash('sha256').update(bytes).digest('base64'),hash)
  assert.ok(bytes.includes(realm)&&bytes.includes('PairSend '+action))
  const {block}=await rpc('block',{height:String(tx.height)})
  assert.equal(block.header.chain_id,chain)
  assert.equal(block.data.txs[Number(tx.index)],tx.tx)
  const {Error:error,Events:events}=tx.tx_result.ResponseBase
  assert.equal(error,null)
  const lock=action==='Lock'
  const transfers=events.filter(e=>e['@type']==='/bank.TransferEvent')
  assert.deepEqual(transfers.map(({from,to,coins})=>[from,to,coins]),[[lock?sender:vault,lock?vault:sender,'1000ugnot']])
  const storage=events.filter(e=>e['@type']==='/tm.StorageDepositEvent')
  assert.ok(storage.every(e=>e.pkg_path===realm))
  const bytesDelta=storage.reduce((s,e)=>s+Number(e.bytes_delta),0)
  const deposit=storage.reduce((s,e)=>s+parseInt(e.fee_delta,10),0)
  const coins=Array.from(bytes.toString('latin1').matchAll(/([0-9]+)ugnot/g),m=>Number(m[1]))
  const fee=coins.pop()
  assert.deepEqual(coins,lock?[1000,125000]:[5000])
  assert.equal(deposit,bytesDelta*100)
  assert.ok(deposit<=(lock?125000:5000))
  return {action,hash,height:Number(tx.height),time:block.header.time,fee,deposit,bytesDelta,gasUsed:tx.tx_result.GasUsed,transfers}
}
const lock=await check('PyxvfNDwqSLAdTS99befWJcFRh8l/GAzF6BpHr9fFjw=','Lock')
assert.equal(lock.height,2350052)
assert.equal(lock.deposit,86900)
assert.equal(lock.fee,5235)
const head=await height()
const {id,from,to,amount,cutoff,status}=await receipt(1)
assert.deepEqual([id,from,to,amount,cutoff],[1,sender,payee,'1000',lock.height+60])
const refund=await check('ZA3GcrugQHFCwYEPOgZ6GiIWbbQmrrgC4YmdUes8Fhs=','Refund')
assert.equal(refund.height,2350117)
assert.ok(refund.height>=cutoff)
assert.equal(refund.deposit,0)
assert.equal(refund.fee,3947)
assert.equal(status,'refunded')
const txs=[lock,refund]
const fees=txs.reduce((s,x)=>s+x.fee,0)
const deposits=txs.reduce((s,x)=>s+x.deposit,0)
const held=Number(await custody())
const gasUsed=txs.reduce((s,x)=>s+Number(x.gasUsed),0)
console.log(JSON.stringify({checkedAt:new Date().toISOString(),head,chain,realm,id,from,to,amount,cutoff,status,unit:'ugnot',custodyAtCheck:held,fees,deposits,gasUsed,txs},null,2))

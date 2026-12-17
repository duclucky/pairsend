// Read-only deployment verification. Never loads a keyring or broadcasts.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {chain,realm,demoPayer,rpcUrl} from './dist/v2/network.mjs'

const expectedPath='gno.land/r/g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg/pairsend/v2/escrow'
const height=2349018
const hash='NqRSv8n7WIcDYwKgF7xjnYbP71WY5BcwAhJBTpCGu08='
const expectedCode='88a491fa794d756966bf6c0ab3b8c8831cb7467e7ecb2047d236b269c05d7f89'
const source=readFileSync('realm-v2/escrow.gno')
const manifest='module = "'+realm+'"\ngno = "0.9"\n'
const digest=(data,format='hex')=>createHash('sha256').update(data).digest(format)
assert.equal(realm,expectedPath)
assert.equal(chain,'gnoland-1')
assert.equal(demoPayer,expectedPath.split('/')[2])
assert.equal(digest(source),expectedCode)
async function check(url){
  async function rpc(method,params={}){
    const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({jsonrpc:'2.0',method,id:1,params}),signal:AbortSignal.timeout(18000)})
    assert.ok(r.ok,'RPC unavailable at '+url)
    const reply=await r.json()
    assert.ok(reply.result,'Missing '+method+' response at '+url)
    return reply.result
  }
  async function query(path,key){
    const r=(await rpc('abci_query',{path,data:btoa(key)})).response.ResponseBase
    assert.equal(r.Error,null)
    return Buffer.from(r.Data,'base64')
  }
  const [status,metaBytes,blockInfo,transaction]=await Promise.all([
    rpc('status'),query('vm/qpkgmeta_json',realm),rpc('block',{height:String(height)}),rpc('tx',{hash})
  ])
  const meta=JSON.parse(metaBytes.toString())
  const {block}=blockInfo
  assert.equal(status.node_info.network,chain)
  assert.equal(status.sync_info.catching_up,false)
  assert.equal(block.header.chain_id,chain)
  assert.equal(Number(block.header.height),height)
  assert.equal(Number(transaction.height),height)
  assert.equal(transaction.tx_result.ResponseBase.Error,null)
  assert.equal(block.data.txs[Number(transaction.index)],transaction.tx)
  const bytes=Buffer.from(transaction.tx,'base64')
  assert.equal(digest(bytes,'base64'),hash)
  assert.ok(bytes.includes(source)&&bytes.includes(manifest))
  assert.deepEqual(bytes.toString('latin1').match(/[0-9]+ugnot/g),['2800000ugnot','19000ugnot'])
  assert.equal(meta.path,realm)
  assert.equal(meta.creator,demoPayer)
  assert.equal(Number(meta.height),height)
  assert.equal(meta.max_deposit,'2800000ugnot')
  const result={url,head:status.sync_info.latest_block_height,status:meta.status,readable:false}
  if(meta.status==='inert'&&meta.pending===true)return result
  assert.equal(meta.status,'live','The package is neither live nor pending')
  const [files,code,mod,custody,recent]=await Promise.all([
    query('vm/qfile',realm),query('vm/qfile',realm+'/escrow.gno'),query('vm/qfile',realm+'/gnomod.toml'),
    query('vm/qeval',realm+'.Custody()'),query('vm/qeval',realm+'.Recent()')
  ])
  assert.deepEqual(files.toString().trim().split(/\r?\n/).sort(),['escrow.gno','gnomod.toml'])
  assert.equal(digest(code),expectedCode)
  const stamp='\n[addpkg]\n  creator = "'+demoPayer+'"\n  height = '+height+'\n  max_deposit = "2800000ugnot"\n'
  assert.equal(mod.toString(),manifest+stamp)
  assert.match(custody.toString().trim(),/^\(\d+ int64\)$/)
  assert.match(recent.toString().trim(),/^\(".*" string\)$/)
  const activationHash='2+0i/2YX6ChyqE+J/LiNW/+GfzjUr8eyWSUJ73NEUGo='
  const [activation,entry]=await Promise.all([rpc('block',{height:'2349940'}),rpc('tx',{hash:activationHash})])
  assert.equal(activation.block.header.chain_id,chain)
  assert.equal(Number(activation.block.header.height),2349940)
  assert.equal(Number(entry.height),2349940)
  assert.equal(activation.block.data.txs[Number(entry.index)],entry.tx)
  assert.equal(digest(Buffer.from(entry.tx,'base64'),'base64'),activationHash)
  assert.equal(entry.tx_result.ResponseBase.Error,null)
  const deposits=entry.tx_result.ResponseBase.Events.filter(e=>e['@type']==='/tm.StorageDepositEvent'&&e.pkg_path===realm)
  assert.equal(deposits.length,1)
  assert.equal(deposits[0].fee_delta,'2540500ugnot')
  assert.equal(Number(deposits[0].bytes_delta),25405)
  return {...result,activation:{height:2349940,hash:activationHash,time:activation.block.header.time,storage:deposits[0].fee_delta},readable:true,sourceSHA256:digest(code),manifestSHA256:digest(mod),custody:custody.toString().trim()}
}
const nodes=await Promise.all([rpcUrl,'https://rpc.onbloc.xyz'].map(check))
const live=nodes.every(n=>n.readable)
console.log(JSON.stringify({checkedAt:new Date().toISOString(),chain,realm,height,hash,expectedCode,live,nodes},null,2))
if(process.argv.includes('--require-live')&&!live)process.exitCode=2

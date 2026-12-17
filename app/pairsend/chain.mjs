import {spawn, spawnSync} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {existsSync, mkdirSync, mkdtempSync, copyFileSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {createServer} from 'node:net'
import {once} from 'node:events'
import {setTimeout as sleep} from 'node:timers/promises'

const version=process.env.PAIRSEND_LOCAL_VERSION||'v1'
const modules={v1:'gno.land/r/pairsend/escrow',v2:'gno.land/r/pairsend/v2/escrow'}
export const realm=modules[version]
export const chain='pairsend-local'
export const root=resolve(process.env.GNOROOT||'../.tools/gno-src')
export function bin(name) {
  const path=resolve('../.tools/bin',name+(process.platform==='win32'?'.exe':''))
  return existsSync(path)?path:name
}
export const names=['Ana','Bao','Minh']
export const fee=50000
const localhost='127.0.0.1'
async function freePort() {
  const s=createServer().listen(0,localhost)
  await once(s,'listening')
  const p=s.address().port
  await new Promise(done=>s.close(done))
  return p
}

export async function startChain(localVersion=version) {
  if(!['v1','v2'].includes(localVersion)) throw Error('Unknown local realm')
  const realm=modules[localVersion]
  const source=localVersion==='v1'?'./realm':'./realm-v2'
  mkdirSync('../.cache',{recursive:true})
  const home=mkdtempSync(resolve('../.cache/pairsend-'))
  const pass=randomBytes(24).toString('hex')
  function key(args,input='') {
    return spawnSync(bin('gnokey'),args,{input,encoding:'utf8',timeout:25000,windowsHide:true})
  }
  const accounts={}
  for(const name of names) {
    const r=key(['add','-home',home,'-insecure-password-stdin','-nobackup',name],pass+'\n'+pass+'\n')
    if(r.status!==0) throw Error('Unable to create local test wallet '+name)
    const line=key(['list','-home',home]).stdout.split(/\r?\n/).find(s=>s.includes(name))
    const addr=line?.match(/g1[a-z0-9]{38}/)?.[0]
    if(!addr) throw Error('No local address for '+name)
    accounts[name]=addr
  }
  const port=await freePort(),webPort=await freePort()
  const endpoint='http://'+localhost+':'+port
  const node=spawn(bin('gnodev'),['local','-root',root,'-home',home,'-no-examples','-no-watch',
    '-empty-blocks','-empty-blocks-interval','1','-unsafe-api=false','-chain-id',chain,
    ...Object.values(accounts).flatMap(a=>['-add-account',a+'=10000000000ugnot']),
    '-node-rpc-listener',localhost+':'+port,'-web-listener',localhost+':'+webPort,source],
    {stdio:['ignore','pipe','pipe'],windowsHide:true})
  let errors=''
  for(const stream of [node.stdout,node.stderr])stream.on('data',d=>{
    for(const line of String(d).split('\n'))if(/escrow\.gno:|compile error|syntax error/i.test(line)&&!/mnemonic|password|seed/i.test(line))errors=(errors+line).slice(-700)
  })
  node.on('error',()=>{errors='Unable to start gnodev'})
  const close=()=>{if(!node.killed)node.kill()}
  process.once('exit',close)
  async function rpc(method,params={}) {
    const res=await fetch(endpoint,{method:'POST',body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),
      headers:{'content-type':'application/json'},signal:AbortSignal.timeout(4000)})
    const data=await res.json()
    if(data.error) throw Error('Local RPC unavailable')
    return data.result
  }
  async function height(){
    const s=await rpc('status')
    if(s.node_info.network!==chain)throw Error('Wrong network')
    return Number(s.sync_info.latest_block_height)
  }
  async function query(expr){
    const q=(await rpc('abci_query',{path:'vm/qeval',data:btoa(realm+'.'+expr)})).response.ResponseBase
    if(q.Error||!q.Data)throw Error('Local realm query failed: '+String(q.Log).slice(0,280))
    const text=atob(q.Data).trim()
    const match=/^\((.*) (string|int64)\)$/.exec(text)
    if(!match)throw Error('Unexpected realm reply: '+text.slice(0,100))
    return JSON.parse(match[1])
  }
  function invoke(name,func,args,amount=0,depositLimit=10000000){
    if(!names.includes(name)||!['Lock','Claim','Refund'].includes(func))throw Error('Invalid action')
    const tx=key(['maketx','call','-home',home,'-remote',endpoint,'-chainid',chain,'-simulate','skip',
      '-insecure-password-stdin','-gas-wanted','30000000','-gas-fee',fee+'ugnot','-max-deposit',depositLimit+'ugnot',
      '-pkgpath',realm,'-func',func,...args.flatMap(v=>['-args',String(v)]),
      ...(amount?['-send',String(amount)+'ugnot']:[]),name],pass+'\n')
    const output=(tx.stdout||'')+(tx.stderr||'')
    const hash=output.match(/TX HASH:\s*(\S+)/i)?.[1]
    const gas=Number(output.match(/GAS USED:\s*(\d+)/i)?.[1]||0)
    const error=['invalid duration','invalid ticket','ticket reused','invalid destination','route mismatch','unknown payment',
      'already settled','claim expired','wallet mismatch','ticket mismatch','sender only','refund too early',
      'unexpected deposit','expected positive ugnot','not enough deposit'].find(reason=>output.includes(reason))
    return {ok:tx.status===0&&!!hash,hash,gas,error:tx.status===0?undefined:error||'Local signing failed'}
  }
  // Measure package activation on this disposable loopback node only.
  async function installCandidate(v2=true){
    const module='gno.land/r/'+accounts.Ana+'/pairsend/'+(v2?'v2/':'')+'escrow'
    const dir=mkdtempSync(join(home,'candidate-'))
    copyFileSync((v2?'realm-v2':'realm')+'/escrow.gno',join(dir,'escrow.gno'))
    writeFileSync(join(dir,'gnomod.toml'),'module = "'+module+'"\ngno = "0.9"\n')
    const before=await balance('Ana')
    const tx=key(['maketx','addpkg','-home',home,'-remote',endpoint,'-chainid',chain,
      '-simulate','test','-insecure-password-stdin','-gas-wanted','30000000','-gas-fee',fee+'ugnot',
      '-max-deposit','6000000ugnot','-pkgpath',module,'-pkgdir',dir,'Ana'],pass+'\n')
    const out=(tx.stdout||'')+(tx.stderr||'')
    const hash=out.match(/TX HASH:\s*(\S+)/i)?.[1]
    if(tx.status!==0||!hash)throw Error('Local addpkg failed: '+out.split('\n').filter(l=>!/password|private|mnemonic|seed/i.test(l)).join(' ').slice(0,400))
    const result=(await rpc('tx',{hash})).tx_result
    const reply=await rpc('abci_query',{path:'vm/qpkgmeta_json',data:btoa(module)})
    const meta=JSON.parse(atob(reply.response.ResponseBase.Data))
    const after=await balance('Ana')
    return {module,hash,status:meta.status,gas:result.GasUsed,events:result.ResponseBase.Events,storage:before-after-fee}
  }
  function decode(s){
    const [id,from,to,amount,cutoff,ticket,status,via]=s.split('|')
    return {id:Number(id),from,to,amount:Number(amount),cutoff:Number(cutoff),ticket,status,via:Number(via)}
  }
  const receipt=async id=>{const r=await query('Receipt('+id+')');return r?decode(r):null}
  const balance=name=>query('Balance("'+accounts[name]+'")')
  const custody=()=>query('Custody()')
  const recent=async()=> (await query('Recent()')).split(';').filter(Boolean).map(decode)
  let last
  for(let i=0;i<85;i++){
    try{
      if(await height()>=1){
        await recent()
        const transaction=async hash=>(await rpc('tx',{hash})).tx_result
        return {endpoint,accounts,chain,realm,web:'http://'+localhost+':'+webPort+realm.slice('gno.land'.length),close,invoke,height,receipt,recent,custody,balance,transaction,query,installCandidate}
      }
    }catch(err){last=err.message}
    if(node.exitCode!==null)break
    await sleep(220)
  }
  close()
  throw Error('Gno startup: '+errors+' '+last)
}

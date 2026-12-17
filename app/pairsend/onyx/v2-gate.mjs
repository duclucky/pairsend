// The ordinary client is never loaded while the new package is absent,
// awaiting activation, on another chain or different from the tested source.
import {height,realm,demoPayer,chain,rpcUrl} from './network.mjs'

const gate=document.getElementById('versionGate')
const title=document.getElementById('versionTitle')
const status=document.getElementById('versionStatus')
const retry=document.getElementById('versionRetry')
const pinned='__ESCROW_SHA256__'
async function query(path,key){
  const res=await fetch(rpcUrl,{method:'POST',credentials:'omit',cache:'no-store',
    headers:{'content-type':'application/json'},signal:AbortSignal.timeout(12000),
    body:JSON.stringify({jsonrpc:'2.0',id:1,method:'abci_query',params:{path,data:btoa(key)}})})
  if(!res.ok)throw Error('RPC')
  const r=(await res.json()).result?.response?.ResponseBase
  if(!r?.Data||r.Error)throw Error('Query')
  return Uint8Array.from(atob(r.Data),s=>s.charCodeAt(0))
}
const read=async(path,key)=>new TextDecoder().decode(await query(path,key))
function unavailable(heading,description){
  title.textContent=heading
  status.textContent=description
  retry.disabled=false
}
async function check(){
  retry.disabled=true
  title.textContent='Checking PairSend V2'
  status.textContent='Looking up the package and its source on Gno Mainnet.'
  try{
    await height()
    const meta=JSON.parse(await read('vm/qpkgmeta_json',realm))
    if(meta.path!==realm||chain!=='gnoland-1'||realm!=='gno.land/r/'+demoPayer+'/pairsend/v2/escrow')throw Error('Realm')
    if(meta.status==='absent')return unavailable('V2 is awaiting deployment','V2 payments are not available yet. You can still send, collect and refund payments with PairSend V1.')
    if(meta.status!=='live')return unavailable('V2 is awaiting activation','The package has not been activated on Gno Mainnet. Your V1 transfers remain available.')
    const files=(await read('vm/qfile',realm)).trim().split(/\r?\n/).sort()
    const data=await query('vm/qfile',realm+'/escrow.gno')
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('')
    if(meta.creator!==demoPayer||files.join(',')!=='escrow.gno,gnomod.toml'||digest!==pinned){
      return unavailable('Package check failed','The deployed source or creator differs from the release. Wallet access is disabled.')
    }
    await import('./client.mjs')
    gate.hidden=true
    document.querySelector('header').hidden=false
    document.getElementById('workspace').hidden=false
  }catch{
    unavailable('Unable to verify V2','Check your network and try again. Wallet access stays disabled until the package is verified.')
  }
}
retry.onclick=check
check()

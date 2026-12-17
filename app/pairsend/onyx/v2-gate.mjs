// The ordinary client is never loaded while the new package is absent,
// awaiting activation, on another chain or different from the tested source.
import {height,realm,demoPayer,chain,rpcUrl} from './network.mjs'

const gate=document.getElementById('versionGate')
const title=document.getElementById('versionTitle')
const status=document.getElementById('versionStatus')
const retry=document.getElementById('versionRetry')
// The GPAS schedule is informational. Only live metadata and matching code unlock payments.
const approvedBlock=2349018
const scheduled='2026-12-17T14:50:07Z'
const activation=document.getElementById('activation')
const hint=document.getElementById('gateHint')
const time=document.getElementById('activationTime')
time.dateTime=scheduled
time.textContent=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',second:'2-digit',timeZoneName:'short'}).format(new Date(scheduled))
document.getElementById('gpas').href='https://gpas.gno.land/?path='+realm
let timer,checking=false,auto=false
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
function unavailable(heading,description,watch=false,showTime=false){
  activation.hidden=!showTime
  auto=watch
  hint.textContent=watch?'Checks every 30s while open':'Wallet access is paused'
  if(watch&&!document.hidden)timer=setTimeout(check,30000)
  title.textContent=heading
  status.textContent=description
  retry.disabled=false
}
async function check(){
  if(checking||gate.hidden)return
  checking=true
  clearTimeout(timer)
  retry.disabled=true
  hint.textContent='Checking the chain…'
  try{
    await height()
    const meta=JSON.parse(await read('vm/qpkgmeta_json',realm))
    if(meta.path!==realm||chain!=='gnoland-1'||realm!=='gno.land/r/'+demoPayer+'/pairsend/v2/escrow')throw Error('Realm')
    if(meta.status==='absent')return unavailable('V2 is awaiting deployment','V2 payments are not available yet. You can still send, collect and refund payments with PairSend V1.')
    if(meta.creator!==demoPayer)return unavailable('Package check failed','The package creator does not match the expected wallet.')
    if(meta.status==='inert'&&meta.pending===true){
      const known=Number(meta.height)===approvedBlock
      document.getElementById('publishBlock').textContent='Block #'+Number(meta.height).toLocaleString('en-US')
      const late=known&&Date.now()>=Date.parse(scheduled)
      return unavailable('V2 is awaiting activation',late?
        'Activation is still pending on Gno Mainnet. This page will open V2 once the network activates the package and its code is verified.':
        'You can leave this tab open. Payments will open automatically once the network activates V2 and its code is verified.',true,known)
    }
    if(meta.status!=='live')return unavailable('V2 is not active','Check the package status before trying again. V1 is available below.')
    const files=(await read('vm/qfile',realm)).trim().split(/\r?\n/).sort()
    const data=await query('vm/qfile',realm+'/escrow.gno')
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('')
    if(meta.creator!==demoPayer||files.join(',')!=='escrow.gno,gnomod.toml'||digest!==pinned){
      return unavailable('Package check failed','The deployed source or creator differs from the release. Wallet access is disabled.')
    }
    auto=false
    await import('./client.mjs')
    gate.hidden=true
    document.querySelector('header').hidden=false
    document.getElementById('workspace').hidden=false
  }catch{
    unavailable('Unable to verify V2','Check your connection. We will retry automatically while this tab is open.',true)
  }finally{checking=false}
}
document.addEventListener('visibilitychange',()=>{
  clearTimeout(timer)
  if(auto&&!document.hidden)check()
})
retry.onclick=check
check()

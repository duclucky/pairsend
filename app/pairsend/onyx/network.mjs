import {bech32} from './base.mjs'
export const chain='onyx-1'
export const realm='gno.land/r/g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg/pairsend/escrow'
export const rpcUrl='https://rpc.onyx.testnets.gno.land'
export const explorer='https://onyx.testnets.gno.land'+realm.slice(8)
export const network='Onyx testnet'
export const scope={realm,chain}
export const demoPayer='g1f2ywmqynvfl6vcc74r5krhnsjzhmz08sw6uucg'
export const demoRecipient='g1ed80r3f5cghmv96v24rfrprcdchpf78cptyzlq'
export function valid(a){
  try{
    const {prefix,words}=bech32.decode(a)
    return prefix==='g'&&bech32.fromWords(words).length===20&&bech32.encode(prefix,words)===a
  } catch{return false}
}
export function integer(x,zero=false){
  if(!/^(0|[1-9][0-9]*)$/.test(String(x))||!Number.isSafeInteger(Number(x))||(!zero&&!Number(x)))throw Error('Invalid number.')
  return Number(x)
}
export function units(value){
  if(!/^[0-9]{1,4}(?:\.[0-9]{1,6})?$/.test(value))throw Error('Use a positive amount with up to six decimal places.')
  const [whole,part='']=value.split('.')
  const n=Number(whole)*1000000+Number(part.padEnd(6,'0'))
  if(!n||n>1000000000)throw Error('Choose an amount from 0.000001 to 1,000 test GNOT.')
  return n
}
export function display(n){
  const v=BigInt(n)
  return String(v/1000000n)+(v%1000000n?'.'+String(v%1000000n).padStart(6,'0').replace(/0+$/,''):'')
}
export function parse(s){
  const [id,from,to,amount,cutoff,ticket,status,via,...rest]=s.split('|')
  if(rest.length||!valid(from)||!valid(to)||!/^[0-9a-f]{64}$/.test(ticket)||!['paid','refunded','locked'].includes(status)||!/^[1-9]\d{0,18}$/.test(amount))throw Error('Invalid receipt.')
  return {id:integer(id),from,to,amount,cutoff:integer(cutoff),ticket,status,via:integer(via,true)}
}
async function rpc(method,params={}){
  const r=await fetch(rpcUrl,{method:'POST',headers:{'content-type':'application/json'},cache:'no-store',referrerPolicy:'no-referrer',credentials:'omit',
    body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(10000)})
  if(!r.ok)throw Error('Onyx RPC unavailable.')
  const data=await r.json()
  if(data.error||!data.result)throw Error('RPC request failed. Check the network and retry.')
  return data.result
}
export async function height(){
  const s=await rpc('status')
  if(s.node_info.network!==chain||s.sync_info.catching_up===true)throw Error('Unexpected or syncing RPC. Signing paused.')
  return integer(s.sync_info.latest_block_height)
}
async function read(expr){
  const r=(await rpc('abci_query',{path:'vm/qeval',data:btoa(realm+'.'+expr)})).response.ResponseBase
  if(r.Error||!r.Data)throw Error('Cannot read the Onyx realm.')
  const line=atob(r.Data).trim()
  const m=/^\((.*) (string|int64)\)$/.exec(line)
  if(!m)throw Error('Invalid Onyx response.')
  return m[2]==='string'?JSON.parse(m[1]):String(BigInt(m[1]))
}
export async function receipt(id){
  const r=await read('Receipt('+integer(id)+')')
  if(!r)throw Error('No transfer with this number.')
  const p=parse(r)
  if(p.id!==Number(id))throw Error('Receipt number mismatch.')
  return p
}
export async function accountPage(a,cursor=0){
  if(!valid(a))throw Error('Invalid address.')
  const [next,...rows]=(await read('History("'+a+'",'+integer(cursor,true)+')')).split(';')
  const items=rows.filter(Boolean).map(parse)
  if(items.some(p=>p.from!==a&&p.to!==a))throw Error('History does not match the account.')
  return {next:integer(next,true),items}
}
export async function balance(a){
  if(!valid(a))throw Error('Invalid address.')
  return read('Balance("'+a+'")')
}
export const recent=async()=> (await read('Recent()')).split(';').filter(Boolean).map(parse)
export const custody=()=>read('Custody()')
export async function account(provider,connect=false){
  if(!provider?.AddEstablish)throw Error('Install or unlock Adena in this browser, then select Onyx.')
  if(connect){
    const r=await provider.AddEstablish('PairSend')
    if(r.status!=='success'&&r.type!=='ALREADY_CONNECTED')throw Error('Connection declined. No transaction was requested.')
  }
  const r=await provider.GetAccount()
  if(r.status!=='success'||!valid(r.data?.address))throw Error('Unlock Adena and reconnect.')
  if(r.data.chainId!==chain)throw Error('Switch Adena to Onyx (onyx-1) and reconnect.')
  return r.data.address
}
const sleep=ms=>new Promise(done=>setTimeout(done,ms))
export async function reconcile(a,action){
  if(action.func==='Lock'){
    if(!valid(a)||!/^[a-f0-9]{64}$/.test(action.key))throw Error('Invalid lookup.')
    const s=await read('Find("'+a+'","'+action.key+'")')
    if(!s)return null
    const p=parse(s)
    if(p.from!==a||p.to!==action.to||p.ticket!==action.key||p.amount!==String(action.amount)||p.via!==action.via)throw Error('Lock differs from the reviewed transaction.')
    return p
  }
  const p=await receipt(action.id)
  const claim=action.func==='Claim'
  if((claim?p.to:p.from)!==a)throw Error('Signer mismatch.')
  return p.status===(claim?'paid':'refunded')?p:null
}
export const depositLimit=func=>func==='Lock'?280000:5000
export async function submit(provider,a,action){
  const h=await height()
  const {func}=action
  let args,send=''
  if(func==='Lock'){
    if(!valid(action.to)||action.to===a||!/^[a-f0-9]{64}$/.test(action.key)||![60,300,900,3600].includes(action.blocks)||integer(action.amount)>1000000000)throw Error('Invalid transfer fields.')
    if(action.via){
      const p=await receipt(action.via)
      if(p.status!=='paid'||p.from!==a||p.to!==action.to)throw Error('Paired address changed. Cancel and verify the recipient.')
    }
    args=[action.to,action.key,String(action.blocks),String(integer(action.via,true))]
    send=action.amount+'ugnot'
  }else{
    const p=await receipt(action.id)
    if(p.status!=='locked')throw Error('Already settled.')
    args=[String(p.id)]
    if(func==='Claim'){
      if(p.to!==a||h>=p.cutoff||!/^[a-f0-9]{128}$/.test(action.proof))throw Error('Invalid or expired claim.')
      args.push(action.proof)
    }else if(func!=='Refund'||p.from!==a||h<p.cutoff)throw Error('Refund unavailable.')
  }
  if(await account(provider)!==a)throw Error('Wallet changed. Reconnect to review the transfer again.')
  const result=await provider.DoContract({messages:[{type:'/vm.m_call',value:{caller:a,send,max_deposit:depositLimit(func)+'ugnot',pkg_path:realm,func,args}}],
    memo:'PairSend '+func,networkInfo:{chainId:chain,rpcUrl}})
  if(['TRANSACTION_REJECTED','SIGN_REJECTED','USER_REJECTED'].includes(result.type))throw Error('Signature declined.')
  if(result.status!=='success')throw Error('Adena could not confirm. Check the receipt before trying again.')
  for(let i=0;i<6;i++){
    const p=await reconcile(a,action)
    if(p)return p
    await sleep(1800)
  }
  throw Error('Still waiting for Onyx. Check the receipt before trying again.')
}

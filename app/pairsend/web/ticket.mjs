// Runs in the buyer's and recipient's browsers. Only public keys and proofs leave the client.
const hex = bytes => Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
const encode = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
const decode = str => Uint8Array.from(atob(str.replaceAll('-','+').replaceAll('_','/')),x=>x.charCodeAt(0))
export async function createTicket(){
  const pair=await crypto.subtle.generateKey('Ed25519',true,['sign','verify'])
  return {ticket:hex(await crypto.subtle.exportKey('raw',pair.publicKey)),secret:encode(await crypto.subtle.exportKey('pkcs8',pair.privateKey))}
}
export function unpack(value){
  const match=/^ps1\.([1-9]\d{0,8})\.([A-Za-z0-9_-]{64})$/.exec(value.trim())
  if(!match)throw Error('Paste a complete PairSend ticket starting with ps1.')
  return {id:Number(match[1]),secret:match[2]}
}
export function payload({chain,realm},p){
  const fields=['pairsend-claim-v1',chain,realm,p.id,p.from,p.to,p.amount,'ugnot',p.cutoff,p.ticket,p.via]
  return new TextEncoder().encode(fields.map(x=>String(x).length+':'+x).join(''))
}
export async function prove(ctx,p,account,secret){
  if(account!==p.to)throw Error('This transfer names a different wallet. No proof was signed.')
  if(p.status!=='locked')throw Error('This transfer has already settled.')
  if(ctx.height>=p.cutoff)throw Error('The claim window has closed.')
  let key
  try{
    key=await crypto.subtle.importKey('pkcs8',decode(secret),'Ed25519',true,['sign'])
    const jwk=await crypto.subtle.exportKey('jwk',key)
    if(hex(decode(jwk.x))!==p.ticket)throw Error()
  }catch{throw Error('This ticket does not match the payment.')}
  return hex(await crypto.subtle.sign('Ed25519',key,payload(ctx,p)))
}

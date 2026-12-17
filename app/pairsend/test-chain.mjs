import assert from 'node:assert/strict'
import {setTimeout as sleep} from 'node:timers/promises'
import {startChain,fee} from './chain.mjs'
import {createTicket,prove,payload,unpack} from './web/ticket.mjs'
const c=await startChain()
const {Ana,Bao,Minh}=c.accounts
const compact=process.env.PAIRSEND_LOCAL_VERSION==='v2'
let n=0
const run=(want,...args)=>{
 const result=c.invoke(...args)
 if(want==='ok')assert.ok(result.ok&&result.hash,result.error)
 else { assert.equal(result.ok,false);assert.equal(result.error,want) }
 assert.ok(result.hash && result.gas>0)
 console.log(++n,args[0],args[1],want,result.gas,result.hash)
 return result.hash
}
try {
 const a=await createTicket(),b=await createTicket(),d=await createTicket()
 const amount=12_000_000
 const lock=(status,dest,ticket,blocks=110,via=0,money=amount)=>run(status,'Ana','Lock',[dest,ticket,blocks,via],money)
 const claim=(status,name,id,sig,send=0)=>run(status,name,'Claim',[id,sig],send)
 const refund=(status,name,id)=>run(status,name,'Refund',[id])
 const start=await c.balance('Ana')
 lock('ok',Bao,a.ticket)
 const p=await c.receipt(1)
 assert.equal(p.to,Bao)
 assert.equal(p.status,'locked')
 assert.equal(await c.custody(),amount)
 assert.ok(await c.balance('Ana')<=start-amount-fee)
 assert.deepEqual(unpack('ps1.1.'+a.secret),{id:1,secret:a.secret})
 assert.throws(()=>unpack('ps1.0.'+a.secret))
 await assert.rejects(prove(c,p,Minh,a.secret),/different wallet/)
 await assert.rejects(prove(c,p,Bao,b.secret),/does not match/)
 const sig=await prove(c,p,Bao,a.secret)
 const wrongDomain=await prove({...c,chain:'another'},p,Bao,a.secret)
 const altered=await prove(c,{...p,amount:1},Bao,a.secret)
 claim('wallet mismatch','Minh',1,sig)
 claim('ticket mismatch','Bao',1,wrongDomain)
 claim('ticket mismatch','Bao',1,altered)
 claim('unexpected deposit','Bao',1,sig,1)
 refund('refund too early','Ana',1)
 lock('ticket reused',Bao,a.ticket)
 lock('invalid destination',Ana,b.ticket)
 lock('expected positive ugnot',Bao,b.ticket,8,0,0)
 lock('invalid duration',Bao,b.ticket,0)
 lock('invalid ticket',Bao,'ff')
 lock('route mismatch',Bao,b.ticket,8,1)
 assert.deepEqual(await c.receipt(1),p)
 assert.equal(await c.custody(),amount)
 const checkCredit=async(name,old,hash)=>{
   const events=(await c.transaction(hash)).ResponseBase.Events
   const transfers=events.filter(x=>x['@type']==='/bank.TransferEvent')
   assert.equal(transfers.length,1)
   assert.equal(transfers[0].to,c.accounts[name])
   assert.equal(transfers[0].coins,amount+'ugnot')
   const deposit=events.filter(x=>x['@type']==='/tm.StorageDepositEvent').reduce((n,x)=>n+parseInt(x.fee_delta),0)
   if(compact)assert.equal(deposit,0)
   const delta=await c.balance(name)-old
   console.log(name,'net change',delta,'gross',amount,'fee',fee,'storage',deposit)
   assert.equal(delta,amount-fee-deposit)
 }
 // V2 updates a byte in place. A failed Lock must roll back the
 // ticket, history and custody even when storage is underfunded.
 if(compact){
   run('not enough deposit','Ana','Lock',[Bao,b.ticket,20,0],amount,1)
   assert.equal(await c.receipt(2),null)
   assert.equal(await c.query('Find("'+Ana+'","'+b.ticket+'")'),'')
   assert.equal(await c.query('History("'+Ana+'",0)'),'0;'+await c.query('Receipt(1)')+';')
 }else run('not enough deposit','Bao','Claim',[1,sig],0,1)
 assert.deepEqual(await c.receipt(1),p)
 assert.equal(await c.custody(),amount)
 const before=await c.balance('Bao')
 await checkCredit('Bao',before,claim('ok','Bao',1,sig))
 assert.equal((await c.receipt(1)).status,'paid')
 assert.equal(await c.custody(),0)
 claim('already settled','Bao',1,sig)
 refund('already settled','Ana',1)
 lock('route mismatch',Minh,b.ticket,20,1)
 run('route mismatch','Minh','Lock',[Bao,b.ticket,20,1],amount)
 lock('ok',Bao,b.ticket,100,1)
 const next=await c.receipt(2)
 assert.equal(next.via,1)
 claim('ticket mismatch','Bao',2,sig)
 claim('ok','Bao',2,await prove(c,next,Bao,b.secret))
 lock('ok',Minh,d.ticket,6)
 const bad=await c.receipt(3)
 await assert.rejects(prove(c,bad,Bao,d.secret),/different wallet/)
 claim('ticket mismatch','Minh',3,'00'.repeat(64))
 const late=await prove(c,bad,Minh,d.secret)
 const until=Date.now()+16000
 while(await c.height()<bad.cutoff){assert.ok(Date.now()<until);await sleep(350)}
 claim('claim expired','Minh',3,late)
 refund('sender only','Minh',3)
 assert.equal(await c.custody(),amount)
 const old=await c.balance('Ana')
 await checkCredit('Ana',old,refund('ok','Ana',3))
 assert.equal((await c.receipt(3)).status,'refunded')
 refund('already settled','Ana',3)
 assert.equal(await c.custody(),0)
 assert.deepEqual((await c.recent()).map(p=>p.status),['refunded','paid','paid'])
 console.log('PASS',n,'signed operations, zero remaining custody. Local chain only.')
}finally{c.close()}

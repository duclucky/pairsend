// Local defensive regression tests. No external RPC, browser wallet or funded keyring.
import assert from 'node:assert/strict'
import {startChain} from './chain.mjs'
import {createTicket,prove,payload} from './web/ticket.mjs'
import {units,valid,parse,account,demoPayer,demoRecipient,depositLimit} from './dist/mainnet/network.mjs'

for(const value of ['0','0.0000001','1000.000001','1e3','-1',' 1','1,5','NaN','Infinity'])assert.throws(()=>units(value))
assert.equal(units('0.000001'),1)
assert.equal(units('1000'),1_000_000_000)
assert.equal(valid(demoPayer.toUpperCase()),false)
const base=['1',demoPayer,demoRecipient,'1000','88','ad'.repeat(32),'locked','0']
for(const [i,v] of [[0,'1.5'],[1,'untrusted'],[2,''],[3,'-1'],[4,'9007199254740992'],[5,'bad'],[6,'unknown'],[7,'-1'],[8,'extra']]){
 const s=[...base];s[i]=v;assert.throws(()=>parse(s.join('|')))
}
await assert.rejects(account({AddEstablish:()=>{},GetAccount:async()=>({status:'success',data:{address:demoPayer,chainId:'onyx-1'}})}),/Switch Adena/)
console.log('PASS decimal boundaries, malformed receipts, wrong wallet network')
const c=await startChain()
try{
 const {Ana,Bao,Minh}=c.accounts
 const {ticket,secret}=await createTicket()
 const tx=c.invoke('Ana','Lock',[Bao,ticket,180,0],12345,depositLimit('Lock'))
 assert.ok(tx.ok)
 const p=await c.receipt(1)
 const proof=await prove(c,p,Bao,secret)
 const failures=[]
 for(const [name,ctx,change] of [['chain',{...c,chain:'dummy'},{}],['realm',{...c,realm:c.realm+'x'},{}],['id',c,{id:2}],['payer',c,{from:Minh}],['recipient',c,{to:Minh}],['amount',c,{amount:12346}],['cutoff',c,{cutoff:p.cutoff+1}],['prior route',c,{via:1}]]){
   const edited={...p,...change}
   assert.notDeepEqual(payload(ctx,edited),payload(c,p))
   const different=await prove(ctx,edited,edited.to,secret)
   const denied=c.invoke('Bao','Claim',[1,different])
   assert.equal(denied.error,'ticket mismatch',name)
   assert.equal(await c.custody(),12345)
   assert.equal((await c.receipt(1)).status,'locked')
   failures.push(name)
 }
 assert.equal(c.invoke('Minh','Claim',[1,proof]).error,'wallet mismatch')
 assert.equal(c.invoke('Ana','Refund',[1]).error,'refund too early')
 assert.ok(c.invoke('Bao','Claim',[1,proof],0,depositLimit('Claim')).ok)
 assert.equal(c.invoke('Bao','Claim',[1,proof]).error,'already settled')
 assert.equal(c.invoke('Ana','Refund',[1]).error,'already settled')
 assert.equal(await c.custody(),0)
 console.log('PASS rejected altered proof fields:',failures.join(', '))
 // Someone copying a public ticket must not block the original sender,
 // and the same sender must never reuse a ticket after settlement.
 assert.equal(c.invoke('Ana','Lock',[Bao,ticket,180,0],1000).error,'ticket reused')
 assert.ok(c.invoke('Minh','Lock',[Bao,ticket,180,0],1000).ok)
 assert.equal(await c.query('Find("'+Ana+'","'+ticket+'")'),await c.query('Receipt(1)'))
 assert.equal(await c.query('Find("'+Minh+'","'+ticket+'")'),await c.query('Receipt(2)'))
 const copied=await c.receipt(2)
 assert.equal(c.invoke('Bao','Claim',[2,proof]).error,'ticket mismatch')
 assert.ok(c.invoke('Bao','Claim',[2,await prove(c,copied,Bao,secret)]).ok)
 assert.equal(await c.custody(),0)
 console.log('PASS sender-scoped lookup, ticket reuse after settlement and cross-transfer replay')
 console.log('PASS signer constraint, cutoff, single settlement, zero remaining custody')
}finally{c.close()}

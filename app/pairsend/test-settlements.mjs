import {startChain} from './chain.mjs'
import {createTicket,prove} from './web/ticket.mjs'
import {setTimeout as wait} from 'node:timers/promises'
import assert from 'node:assert/strict'
const c=await startChain()
const amount=3000000
async function page(w,cursor=0){
  const q={method:'abci_query',jsonrpc:'2.0',id:1,params:{path:'vm/qeval',data:btoa(c.realm+'.History("'+w+'",'+cursor+')')}}
  const result=await fetch(c.endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(q)})
  const value=atob((await result.json()).result.response.ResponseBase.Data)
  const [next,...rows]=JSON.parse(value.substring(1,value.indexOf(' string)'))).split(';')
  return {cursor:Number(next),ids:rows.filter(Boolean).map(s=>parseInt(s))}
}
try {
  const tickets=[]
  for(let i=1;i<=14;i++){
    const t=await createTicket()
    tickets.push(t)
    const to=i%2?c.accounts.Bao:c.accounts.Minh
    const r=c.invoke('Ana','Lock',[to,t.ticket,i<=2?6:180,0],amount)
    assert.ok(r.ok,r.error)
  }
  assert.equal(await c.custody(),14*amount)
  const first=await page(c.accounts.Ana)
  assert.equal(first.cursor,2)
  assert.deepEqual(first.ids,Array.from({length:12},(_,i)=>14-i))
  const extra=await createTicket()
  assert.ok(c.invoke('Ana','Lock',[c.accounts.Bao,extra.ticket,3,0],amount).ok)
  assert.deepEqual((await page(c.accounts.Ana,first.cursor)).ids,[2,1])
  assert.deepEqual((await page(c.accounts.Minh)).ids,[14,12,10,8,6,4,2])
  console.log('PASS page cursor stayed stable through a new lock. Recipient histories are isolated.')
  for(let i=3;i<=14;i++){
    const p=await c.receipt(i)
    const proof=await prove(c,p,p.to,tickets[i-1].secret)
    const name=i%2?'Bao':'Minh'
    const calls=[()=>c.invoke(name,'Claim',[i,proof]),()=>c.invoke(name,'Claim',[i,proof]),()=>c.invoke('Ana','Refund',[i])]
    if(i%2)calls.unshift(calls.pop())
    // Gno transactions are ordered. Exercise both orders and duplicates against the same receipt.
    const outcomes=calls.map(f=>f())
    assert.equal(outcomes.filter(r=>r.ok).length,1)
    assert.equal((await c.receipt(i)).status,'paid')
    assert.equal(await c.custody(),(17-i)*amount)
  }
  for(const i of [1,2,15]){
    const p=await c.receipt(i)
    const until=Date.now()+11000
    while(await c.height()<p.cutoff){assert.ok(Date.now()<until);await wait(250)}
    const sig=await prove(c,p,p.to,(i===15?extra:tickets[i-1]).secret)
    const claim=()=>c.invoke(i===2?'Minh':'Bao','Claim',[i,sig])
    const refund=()=>c.invoke('Ana','Refund',[i])
    const results=(i===1?[claim,refund,refund]:[refund,claim,refund]).map(f=>f())
    assert.equal(results.filter(r=>r.ok).length,1)
    assert.equal((await c.receipt(i)).status,'refunded')
  }
  assert.equal(await c.custody(),0)
  console.log('PASS 15 deposits, 12 claims and 3 refunds. Duplicate and opposing operations in both orders leave zero custody.')
}finally{c.close()}

// Read the node's actual storage events. Local generated accounts only.
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'
import {startChain,fee} from './chain.mjs'
import {createTicket,prove} from './web/ticket.mjs'

const total=26
const sum=a=>a.reduce((n,x)=>n+x,0)
async function measure(version){
  const c=await startChain(version)
  const {Ana,Bao,Minh}=c.accounts
  const rows=[]
  async function tx(actor,action,id,args,amount=0){
    const before=await c.balance(actor)
    const limit=version==='v1'?(action==='Lock'?280000:5000):(action==='Lock'?125000:1)
    const result=c.invoke(actor,action,args,amount,limit)
    assert.ok(result.ok,JSON.stringify({id,action,result}))
    const {ResponseBase:base,GasUsed}=await c.transaction(result.hash)
    assert.equal(base.Error,null)
    const events=base.Events.filter(e=>e['@type']==='/tm.StorageDepositEvent')
    const bytes=sum(events.map(e=>Number(e.bytes_delta)))
    const deposit=sum(events.map(e=>parseInt(e.fee_delta)))
    const delta=await c.balance(actor)-before
    assert.equal(delta,(action==='Lock'?-amount:1000)-fee-deposit)
    assert.equal(deposit,bytes*100)
    rows.push({id,action,bytes,deposit,gas:Number(GasUsed)})
  }
  try{
    const keys=[]
    for(let i=1;i<=total;i++){
      const k=await createTicket()
      keys.push(k)
      const to=i===3?Minh:Bao
      await tx('Ana','Lock',i,[to,k.ticket,i===1?4:600,0],1000)
      const p=await c.receipt(i)
      assert.equal(p.ticket,k.ticket)
      assert.equal(p.to,to)
      assert.equal(p.from,Ana)
      assert.equal(p.amount,1000)
      assert.equal(p.status,'locked')
      assert.equal(await c.query('Find("'+Ana+'","'+k.ticket+'")'),await c.query('Receipt('+i+')'))
      assert.equal(await c.query('Find("'+to+'","'+k.ticket+'")'),'')
      if(i===13)assert.match(await c.query('History("'+Ana+'",0)'),/^1;13\|/)
    }
    const ids=Array.from({length:total},(_,i)=>i+1)
    async function checkHistory(wallet,list){
      for(const cursor of [0,1,2,11,12,13,14,23,24,25]){
        const end=cursor||list.length
        const [next,...records]=(await c.query('History("'+wallet+'",'+cursor+')')).split(';')
        assert.equal(+next,Math.max(0,end-12))
        assert.deepEqual(records.filter(Boolean).map(x=>parseInt(x)),list.slice(+next,end).reverse())
      }
    }
    await checkHistory(Ana,ids)
    await checkHistory(Bao,ids.filter(i=>i!==3))
    assert.match(await c.query('History("'+Minh+'",0)'),/^0;3\|[^;]+;$/)
    assert.equal(await c.custody(),total*1000)
    const end=Date.now()+10000
    while(await c.height()<(await c.receipt(1)).cutoff){assert.ok(Date.now()<end);await wait(200)}
    await tx('Ana','Refund',1,[1])
    for(let i=2;i<=total;i++){
      const p=await c.receipt(i)
      const proof=await prove(c,p,p.to,keys[i-1].secret)
      await tx(i===3?'Minh':'Bao','Claim',i,[i,proof])
    }
    assert.equal(await c.custody(),0)
    const recent=await c.recent()
    assert.equal(recent.length,total)
    for(const p of recent){
      assert.equal(p.status,p.id===1?'refunded':'paid')
      assert.equal(p.ticket,keys[p.id-1].ticket)
    }
    await checkHistory(Ana,ids)
    const locks=rows.filter(x=>x.action==='Lock')
    const settled=rows.slice(total)
    const stats={first:locks[0].bytes,repeat:locks[1].bytes,newRecipient:locks[2].bytes,
      maxLock:Math.max(...locks.map(x=>x.bytes)),settlementBytes:sum(settled.map(x=>x.bytes)),
      totalBytes:sum(rows.map(x=>x.bytes)),depositUgnot:sum(rows.map(x=>x.deposit)),gas:sum(rows.map(x=>x.gas)),
      maxGas:Math.max(...rows.map(x=>x.gas))}
    console.log(JSON.stringify({version,stats,rows}))
    return stats
  }finally{c.close()}
}
const baseline=await measure('v1')
if(!process.argv.includes('--baseline')){
  const compact=await measure('v2')
  assert.ok(compact.first<baseline.first&&compact.repeat<baseline.repeat)
  assert.ok(compact.maxLock<baseline.first)
  assert.ok(compact.totalBytes<baseline.totalBytes/2)
  assert.equal(compact.settlementBytes,0)
  assert.ok(compact.gas<baseline.gas*1.2,'Gas regression above 20%')
  console.log('PASS signed storage comparison, history cursors, sender-scoped lookup, settlement and zero custody.')
}

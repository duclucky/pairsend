import {createTicket,unpack,prove} from './ticket.mjs'
const $=id=>document.getElementById(id)
const icon=n=>'<svg aria-hidden="true"><use href="#'+n+'"/></svg>'
const short=s=>s.slice(0,6)+'…'+s.slice(-4)
const money=n=>(n/1e6).toLocaleString('en-US',{maximumFractionDigits:6})
const tag=n=>money(n)+' GNOT'
const row=(k,v,mono=false)=>'<div class="row"><span>'+k+'</span><b'+(mono?' class="mono"':'')+'>'+v+'</b></div>'
const modal=$('dialog')
let state,actor='Ana',dest='',busy=false,connected=false,timer,handle,modalRecord,revision=0,secretTicket=''
const address=()=>state.accounts[actor]
const who=a=>Object.keys(state.accounts).find(n=>state.accounts[n]===a)
const mine=p=>[p.from,p.to].includes(address())
const route=()=>state.records.find(p=>p.from===address()&&p.to===state.accounts[dest]&&p.status==='paid')?.id||0
function phase(p){
  if(p.status==='paid')return 'Collected'
  if(p.status==='refunded')return 'Refunded'
  if(state.height>=p.cutoff)return 'Refundable'
  return 'Locked'
}
function error(text=''){
  const el=$(modal.open?'dialogError':'error')
  el.hidden=!text
  el.textContent=text
}
function notify(text){
  clearTimeout(timer)
  $('toast').hidden=false
  $('toast').textContent=text
  timer=setTimeout(()=>$('toast').hidden=true,2800)
}
async function copy(v){
  try{await navigator.clipboard.writeText(v);notify('Copied to clipboard');return true}
  catch{error('Clipboard unavailable. Select and copy the text manually.');return false}
}
async function request(path,body){
  const res=await fetch(path,{...(body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{}),
    signal:AbortSignal.timeout(body?35000:10000)})
  const data=await res.json()
  if(!res.ok)throw Error(data.error)
  return data
}
function lockUI(flag){
  busy=flag
  for(const el of document.querySelectorAll('#actor, #dialog button, form button, nav button'))el.disabled=flag
}
async function action(work){
  if(busy)return
  lockUI(true);error()
  try{await work()}catch(e){error(e.message)}finally{lockUI(false)}
}
function open(title,content,confirm='',callback=null){
  modalRecord=null
  $('dialogError').hidden=true
  $('detail').innerHTML='<h2 id="heading">'+title+'</h2>'+content+(confirm?'<button id="confirm" class="primary">'+confirm+'</button>':'')
  if(confirm)$('confirm').onclick=()=>action(callback)
  if(!modal.open)modal.showModal()
  modal.scrollTop=0
}
function close(){
  if(busy)return
  if(secretTicket&&!window.confirm('Discard the only displayed copy? An unclaimed payment can only be recovered after expiry.'))return
  finish()
}
function finish(){
  secretTicket=''
  modalRecord=null
  modal.close()
  $('detail').replaceChildren()
}
modal.oncancel=e=>{e.preventDefault();close()}
$('closeModal').onclick=close
function changeTab(receive){
  $('sendForm').hidden=receive
  $('receiveForm').hidden=!receive
  $('sendTab').setAttribute('aria-pressed',!receive)
  $('receiveTab').setAttribute('aria-pressed',receive)
  $('ticket').value=''
  error()
}
$('sendTab').onclick=()=>changeTab(false)
$('receiveTab').onclick=()=>changeTab(true)
function recipientList(){
  const others=Object.keys(state.accounts).filter(n=>n!==actor)
  if(!others.includes(dest))dest=others[0]
  const items=others.map(name=>{
    const addr=state.accounts[name]
    const paired=state.records.some(p=>p.from===address()&&p.to===addr&&p.status==='paid')
    return '<button type="button" class="person" data-name="'+name+'" aria-pressed="'+(name===dest)+'"><span class="avatar '+name+'">'+name[0]+'</span><span><b>'+name+(paired?' '+icon('check'):'')+'</b><small>'+short(addr)+'</small></span></button>'
  }).join('')
  if($('recipients').dataset.items!==items){
    $('recipients').innerHTML=items
    $('recipients').dataset.items=items
  }
}
$('recipients').onclick=e=>{
  const btn=e.target.closest('[data-name]')
  if(btn&&!busy){dest=btn.dataset.name;recipientList()}
}
$('actor').onchange=()=>{
  actor=$('actor').value
  dest=''
  $('ticket').value=''
  $('amount').value=''
  $('avatar').textContent=actor[0]
  $('avatar').className='avatar '+actor
  error()
  if(state)render()
}
$('address').onclick=()=>state&&copy(address())
function list(records){
  return records.map(p=>{
    const outgoing=p.from===address()
    return '<button class="item" data-id="'+p.id+'"><span class="direction">'+icon(outgoing?'send':'receive')+
    '</span><span>'+(outgoing?'To '+who(p.to):'From '+who(p.from))+
    '<small>Transfer #'+p.id+'</small></span><span>'+tag(p.amount)+'<small class="'+(p.status==='locked'?'open':p.status)+'">'+phase(p)+'</small></span></button>'
  }).join('')
}
const empty='<div class="empty"><svg viewBox="0 0 100 78" aria-hidden="true"><rect x="14" y="13" width="57" height="43" rx="8" transform="rotate(-14 43 34)" fill="#d4efae" stroke="#387658"/><rect x="27" y="21" width="58" height="44" rx="8" fill="#f4f9ef" stroke="#225744"/><path d="M35 34h20M35 42h13M24 3v5m-5-2h10M87 10v8m-4-4h8" stroke="#225744"/><circle cx="76" cy="55" r="16" fill="#125740" stroke="#125740"/><path d="M69 55h14m-6-6 6 6-6 6" stroke="white"/></svg><b>No payments yet</b><p>Transfers you send or receive will appear here.</p></div>'
function render(){
  $('height').textContent='Block #'+state.height.toLocaleString('en-US')
  $('balance').textContent=money(state.balances[actor])
  $('owner').textContent=actor+'’s available balance'
  $('address').innerHTML=short(address())+' '+icon('copyGlyph')
  $('escrow').textContent=tag(state.custody)
  // gnoweb serves realm routes below /r even for a fully qualified package path.
  const web=new URL(state.web)
  web.pathname=web.pathname.replace(/^\/gno\.land\/r\//,'/r/')
  $('realm').href=web.href
  recipientList()
  const items=list(state.records.filter(mine).slice(0,4))||empty
  if($('activity').dataset.items!==items){
    $('activity').dataset.items=items
    $('activity').innerHTML=items
  }
  if(modal.open&&modalRecord&&!busy){
    const p=state.records.find(p=>p.id===modalRecord.id)||modalRecord
    if(phase(p)!==modalRecord.previous)details(p)
    else if($('remaining'))$('remaining').textContent=left(p)
  }
}
async function refresh(){
  const stamp=++revision
  try{
    const data=await request('/state')
    if(stamp!==revision)return
    if(state&&state.accounts.Ana!==data.accounts.Ana){
      finish();changeTab(false);$('amount').value='';notify('New local chain. Previous test wallets are gone.')
    }
    state=data
    connected=true
    $('offline').hidden=true
    $('net').textContent='Local Gno'
    render()
  }catch{
    if(stamp!==revision)return
    connected=false
    $('net').textContent='Offline'
    $('offline').hidden=false
    $('offline').textContent='Local Gno unavailable. Displayed values may be stale. Waiting to reconnect…'
  }
}
function ready(){
  if(!state||!connected)throw Error('Wait for the local chain to connect.')
}
async function sign(fields){
  ready()
  const button=$('confirm')
  const title=button?.textContent
  if(button)button.textContent='Signing on local Gno…'
  try{
    const p=await request('/sign',{actor,...fields})
    await refresh()
    return p
  }finally{if(button)button.textContent=title}
}
function left(p){return Math.max(0,p.cutoff-state.height)+' blocks left'}
function summary(p){
  return row('Amount',tag(p.amount))+row('From',who(p.from)+' · '+short(p.from))+row('To',who(p.to)+' · '+short(p.to))+
    row('Cutoff','Block #'+p.cutoff)+(p.via?row('Paired via','Transfer #'+p.via):'')
}
function details(p){
  const refund=p.from===address()&&phase(p)==='Refundable'
  const receive=p.to===address()&&phase(p)==='Locked'
  const tx=p.closeTx||p.lockTx
  const live=p.status==='locked'?'<p id="remaining">'+left(p)+'</p>':''
  open('Transfer #'+p.id,row('Status',phase(p))+summary(p)+live+
    (tx?row('Latest tx',tx.hash,true)+row('Gas used',tx.gas)+row('Storage deposit',tag(tx.storage)):'')+
    (refund?'<p>Recover the full principal to '+actor+'’s wallet. Chain fees apply.</p>':'')+
    (p.to===address()&&phase(p)==='Refundable'?'<p>Only the sender can refund this expired payment.</p>':''),
    refund?'Refund '+tag(p.amount):receive?'Enter ticket':'',async()=>{
      if(receive){finish();changeTab(true);$('ticket').focus();return}
      const paid=await sign({action:'Refund',id:p.id})
      details(paid)
    })
  modalRecord={...p,previous:phase(p)}
}
async function showReceipt(id){
  const p=await request('/receipt/'+id)
  if(!p||!mine(p))throw Error('No matching transfer for this wallet.')
  details(p)
}
document.addEventListener('click',e=>{
  const btn=e.target.closest('[data-id]')
  if(btn)action(()=>showReceipt(btn.dataset.id))
})
$('all').onclick=()=>{
  if(!state)return
  open('Wallet activity','<p>Showing this wallet’s payments among the last 30 transfers. Find an older payment by number.</p><form id="search"><input type="number" min="1" max="999999999" required placeholder="Transfer number" aria-label="Transfer number"><button class="primary">Find</button></form><div id="historyList">'+(list(state.records.filter(mine))||empty)+'</div>')
  $('search').onsubmit=e=>{e.preventDefault();action(()=>showReceipt(Number(e.target.elements[0].value)))}
}
$('sendForm').onsubmit=e=>{
  e.preventDefault()
  action(async()=>{
    ready()
    const value=$('amount').value.trim()
    if(!/^\d{1,4}(\.\d{1,6})?$/.test(value))throw Error('Use up to six decimal places, for example 12.50.')
    const amount=Math.round(Number(value)*1e6)
    if(amount<1||amount>1e9)throw Error('Enter a positive amount up to 1,000 GNOT.')
    if(amount+state.fee>=state.balances[actor])throw Error('Leave room for the network fee and storage deposit.')
    const blocks=Number($('blocks').value),to=state.accounts[dest],via=route()
    open('Review transfer',row('Sender',actor)+row('Recipient',dest)+row('Wallet',to,true)+
      row('You lock',tag(amount))+row('Claim window',blocks+' blocks')+row('Network fee',tag(state.fee))+
      (via?row('Verified route','Transfer #'+via):'')+
      '<p>A separate storage deposit applies. This test transfer cannot be cancelled before expiry. Send the ticket privately to your intended contact.</p>',
      'Lock '+tag(amount),async()=>{
        const key=await createTicket()
        const p=await sign({action:'Lock',to,ticket:key.ticket,amount,blocks,via})
        $('amount').value=''
        secretTicket='ps1.'+p.id+'.'+key.secret
        open('Transfer #'+p.id+' locked',summary(p)+'<p>Send this ticket through a separate trusted channel. This is the only copy displayed. Anyone controlling both the ticket and the named wallet can collect.</p>'+
        '<textarea id="issued" aria-label="Private ticket" readonly rows="3" spellcheck="false"></textarea><button id="reveal" class="link">Show ticket</button><button id="copy" class="primary">'+icon('copyGlyph')+'Copy ticket</button><button id="done" class="secondary">Done</button>')
        $('issued').value=secretTicket
        $('reveal').onclick=()=>{
          const on=$('issued').classList.toggle('visible')
          $('reveal').textContent=on?'Hide ticket':'Show ticket'
        }
        $('copy').onclick=async()=>{
          if(await copy($('issued').value)){
            secretTicket=''
            $('copy').textContent='Copied'
          }
        }
        $('done').onclick=close
      })
  })
}
$('receiveForm').onsubmit=e=>{
  e.preventDefault()
  action(async()=>{
    ready()
    const {id,secret}=unpack($('ticket').value)
    const p=await request('/receipt/'+id)
    if(!p)throw Error('Transfer not found on this chain.')
    const proof=await prove(state,p,address(),secret)
    $('ticket').value=''
    open('Ticket verified',summary(p)+'<p>Only '+actor+' can collect before block '+p.cutoff+'. Fees and a storage deposit apply.</p>',
      'Collect '+tag(p.amount),async()=>{
        const settled=await sign({action:'Claim',id,proof})
        details(settled)
      })
  })
}
$('guide').onclick=()=>open('Try a protected payment','<p><b>1. Lock test coins.</b> Use Ana to send a small amount to Bao. Copy the ticket before closing the receipt.</p><p><b>2. Check the second factor.</b> Switch the top-right wallet to Minh and paste the ticket under Receive. A different wallet cannot sign. Now switch to Bao and collect with the same ticket.</p><p><b>3. Try a refund.</b> Send another transfer with a 12-block window. Leave it unclaimed. Open the transfer as Ana after the cutoff and choose Refund.</p><p>The three accounts are disposable local fixtures controlled by this server. A restart clears this chain. Never use real keys or funds. Protection only covers transfers opened here.</p>')
for(let i=0;i<34;i++){
  const ellipse=document.createElementNS('http://www.w3.org/2000/svg','ellipse')
  for(const [k,v] of Object.entries({cx:i*1.8,cy:i*.5,rx:58+i*1.3,ry:145-i*2.5,transform:'rotate('+(i*2)+')'}))ellipse.setAttribute(k,v)
  $('curves').appendChild(ellipse)
}
await refresh()
handle=setInterval(()=>{if(!busy&&!document.hidden)refresh()},1350)
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!busy)refresh()})

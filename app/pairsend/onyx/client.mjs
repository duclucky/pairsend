import {valid,units,display,height,receipt,accountPage,balance,account,submit,reconcile,custody,scope,explorer,demoPayer,demoRecipient} from './network.mjs'
import {createTicket,prove,unpack} from './ticket.mjs'
import qr from './qr.mjs'

const $=id=>document.getElementById(id)
const modal=$('dialog'), detail=$('detail')
const short=a=>a.slice(0,7)+'…'+a.slice(-5)
const price=x=>display(x)+' GNOT'
const safe=async work=>{
  if(busy)return
  busy=true
  document.body.setAttribute('aria-busy','true')
  for(const el of document.querySelectorAll('button,input,textarea,select'))el.disabled=true
  $('error').hidden=$('modalError').hidden=true
  try{await work()}catch(e){
    const msg=$(modal.open?'modalError':'error')
    msg.hidden=false
    msg.textContent=e.message||'Action unavailable. Please recheck your wallet.'
  }finally{
    busy=false
    for(const el of document.querySelectorAll('button,input,textarea,select'))el.disabled=false
    document.body.removeAttribute('aria-busy')
  }
}
let user='',block=0,rows=[],cursor=0,busy=false,secret='',selected=null,toastTimer
function note(text){
  clearTimeout(toastTimer)
  $('toast').textContent=text
  $('toast').hidden=false
  toastTimer=setTimeout(()=>$('toast').hidden=true,3600)
}
function node(parent,tag,text,cls=''){
  const el=document.createElement(tag)
  el.className=cls
  el.textContent=text
  parent.append(el)
  return el
}
function row(k,v,mono=false){
  const r=node(detail,'div','','row')
  node(r,'span',k)
  node(r,'b',v,mono?'mono':'')
}
function button(label,run,cls='primary',parent=detail){
  const b=node(parent,'button',label,cls)
  b.type='button'
  b.onclick=()=>safe(run)
  return b
}
function start(title){
  $('heading').textContent=title
  $('modalError').hidden=true
  detail.replaceChildren()
  if(!modal.open)modal.showModal()
  modal.scrollTop=0
}
function dismiss(){
  secret=''
  modal.close()
  detail.replaceChildren()
}
function close(){
  if(!busy&&(!secret||confirm('Discard the only displayed ticket? You can reclaim unclaimed funds only after expiry.')))dismiss()
}
modal.oncancel=e=>{e.preventDefault();close()}
$('closeModal').onclick=close
function tab(id){
  for(const b of document.querySelectorAll('[data-tab]')){
    $(b.dataset.tab).hidden=b.dataset.tab!==id
    b.setAttribute('aria-pressed',b.dataset.tab===id)
  }
  $('ticket').value=''
  $('error').hidden=true
}
for(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>tab(b.dataset.tab)
function resetWallet(){
  user='';rows=[];selected=null;cursor=0
  $('connect').textContent='Connect Adena'
  $('ticket').value=$('amount').value=$('to').value=''
  $('balance').textContent='—'
  $('address').textContent='View public realm ↗'
  $('owner').textContent='Total in escrow · all wallets'
  $('items').replaceChildren()
  $('risk').textContent=''
}
const phase=p=>p.status==='paid'?'Collected':p.status==='refunded'?'Refunded':block>=p.cutoff?'Refundable':'Locked'
function list(){
  $('items').replaceChildren()
  $('feed').textContent=user?'My transfers':'Live receipts'
  $('origin').textContent=user?'Read directly from your Onyx history.':'Public test payments between two project wallets.'
  $('more').hidden=!cursor
  if(!rows.length)node($('items'),'p','No transfers found.','empty')
  for(const p of rows){
    const out=p.from===user
    const item=button('',()=>inspect(p.id),'item',$('items'))
    const text=node(item,'span',user?((out?'To ':'From ')+short(out?p.to:p.from)):'Transfer #'+p.id)
    node(text,'small',user?'#'+p.id:'Onyx · '+short(p.from))
    const v=node(item,'span',price(p.amount))
    node(v,'small',phase(p),p.status==='locked'?'open':p.status)
  }
  $('summary').textContent=user?rows.filter(p=>p.from===user&&phase(p)==='Refundable').length+' refundable here':'Read-only access'
}
async function refresh(){
  const [h,total,page]=await Promise.all([height(),user?balance(user):custody(),accountPage(user||demoPayer)])
  block=h
  $('height').textContent='Onyx · Block #'+block
  rows=user?page.items:page.items.filter(p=>p.from===demoPayer&&p.to===demoRecipient&&p.id<=2)
  cursor=user?page.next:0
  $('owner').textContent=user?'Wallet balance':'Total in escrow · all wallets'
  $('balance').textContent=display(total)
  $('address').textContent=user?short(user)+' · Copy':'View public realm ↗'
  $('connect').textContent=user?'Disconnect':'Connect Adena'
  $('warning').hidden=true
  list();risk()
}
async function checked(){
  if(!user)throw Error('Connect your Onyx wallet with Adena first.')
  if(await account(window.adena)!==user)throw Error('Selected wallet changed. Disconnect, then reconnect.')
  return user
}
$('connect').onclick=()=>safe(async()=>{
  if(user)resetWallet()
  else user=await account(window.adena,true)
  $('connect').textContent=user?'Disconnect':'Connect Adena'
  await refresh()
})
$('reload').onclick=()=>safe(refresh)
$('more').onclick=()=>safe(async()=>{
  const page=await accountPage(user,cursor)
  rows.push(...page.items)
  cursor=page.next;list()
})
$('realm').href=explorer
$('address').onclick=()=>user?safe(()=>copy(user)):window.open(explorer,'_blank','noopener,noreferrer')
async function copy(text){
  await navigator.clipboard.writeText(text)
  if(secret===text)secret=''
  note('Copied')
}
function contacts(){
  const map=new Map()
  for(const p of rows)if(p.from===user&&p.status==='paid'&&!map.has(p.to))map.set(p.to,p)
  return map
}
function risk(){
  const a=$('to').value.trim()
  const warnings=[]
  if(a){
    if(!valid(a))warnings.push('Check the full address and checksum.')
    else if(a===user)warnings.push('Choose a different wallet.')
    else if(selected&&a!==selected.to)warnings.push('Address changed. Clear the saved route before using another wallet.')
    else if(contacts().has(a))warnings.push('Previously paid · paired through #'+contacts().get(a).id)
    else{
      const similar=[...contacts().keys()].find(b=>a.slice(0,6)===b.slice(0,6)||a.slice(-4)===b.slice(-4))
      if(similar)warnings.push('Lookalike address. Compare every character with '+similar+'.')
      if(Number($('amount').value)>=10)warnings.push('Large first payment. Confirm the address separately.')
      else warnings.push('No completed payment found in loaded history.')
    }
  }
  $('risk').textContent=warnings.join(' ')
  return warnings.join(' ')
}
$('to').oninput=$('amount').oninput=risk
function choose(p){
  selected=p
  $('to').value=p?.to||''
  dismiss();tab('send');risk()
}
async function allHistory(){
  await checked()
  const all=[]
  let next=0
  do{
    const page=await accountPage(user,next)
    if(next&&page.next>=next)throw Error('Invalid history cursor.')
    all.push(...page.items)
    next=page.next
  }while(next)
  rows=all;cursor=0;block=await height();list()
}
$('contacts').onclick=()=>safe(async()=>{
  await allHistory()
  start('Verified contacts')
  node(detail,'p','These wallets collected your earlier payments. A completed transfer does not prove someone’s identity.')
  for(const p of contacts().values())button('#'+p.id+' · '+p.to,()=>choose(p),'secondary mono')
  if(!contacts().size)node(detail,'p','No successful transfers yet.')
  button('Use another address',()=>choose(null),'secondary')
})
$('refunds').onclick=()=>safe(async()=>{
  await allHistory()
  start('Refund center')
  const pending=rows.filter(p=>p.status==='locked'&&p.from===user)
  node(detail,'p','Unclaimed payments return only after a signed refund. Check each transfer’s deadline.')
  for(const p of pending)button('#'+p.id+' · '+price(p.amount)+' · '+phase(p),()=>inspect(p.id),'secondary')
  if(!pending.length)node(detail,'p','No unclaimed outgoing payments.')
})
function facts(p){
  row('From',p.from,true);row('To',p.to,true);row('Amount',price(p.amount))
  if(p.cutoff)row('Claim before','Block #'+p.cutoff)
  if(p.via)row('Paired via','#'+p.via)
}
function showReceipt(p){
  start('Transfer #'+p.id)
  row('Status',phase(p))
  facts(p)
  const link=node(detail,'a','Check independently on Gno ↗','link')
  link.href=explorer+':'+p.id;link.target='_blank';link.rel='noreferrer'
  if(phase(p)==='Refundable'&&p.from===user){
    node(detail,'p','The claim window has closed. Review the network fee in Adena.')
    button('Refund '+price(p.amount),()=>send({func:'Refund',id:p.id}))
  }else if(phase(p)==='Locked'){
    row('Remaining',p.cutoff-block+' blocks')
    if(p.to===user)button('Enter ticket',()=>{dismiss();tab('claim')})
    button('Refresh receipt',()=>inspect(p.id),'secondary')
  }else if(p.status==='paid'&&p.from===user)button('Send again',()=>choose(p))
}
async function inspect(id){
  block=await height()
  const p=await receipt(id)
  showReceipt(p)
}
function draw(text){
  const matrix=qr(0,'M')
  matrix.addData(text,'Byte');matrix.make()
  const canvas=node(detail,'canvas','')
  canvas.setAttribute('aria-label','Locally generated QR code')
  const n=matrix.getModuleCount(),size=5
  canvas.width=canvas.height=(n+8)*size
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.fillStyle='#102b22'
  for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(matrix.isDark(i,j))ctx.fillRect((j+4)*size,(i+4)*size,size,size)
}
function issued(p,key){
  const text='ps1.'+p.id+'.'+key.secret
  secret=text
  start('Transfer #'+p.id+' locked')
  facts(p)
  node(detail,'p','Share only with the intended person. The QR and ticket are private. A refresh loses this copy.')
  button('Copy ticket',()=>copy(text))
  const reveal=button('Reveal ticket and QR',()=>{
    node(detail,'div',text,'code')
    draw(text);reveal.remove()
  },'secondary')
}
async function after(){
  try{await refresh()}catch{note('Refresh activity to update balances.')}
}
async function send(action,key){
  const a=await checked()
  const b=detail.querySelector('.primary')
  if(b)b.textContent='Awaiting wallet and chain…'
  try{
    const p=await submit(window.adena,a,action)
    if(key){issued(p,key);$('amount').value=''}
    else showReceipt(p)
  }catch(e){
    start('Check payment status')
    node(detail,'p',e.message)
    node(detail,'p','If you signed, check Onyx before creating another transfer. Keep this tab open while waiting.')
    button('Check on chain',async()=>{
      const p=await reconcile(a,action)
      if(!p)throw Error('No matching settlement confirmed yet.')
      if(key&&p.status==='locked')issued(p,key)
      else showReceipt(p)
      await after()
    })
    return
  }
  await after()
}
function form(id,work){
  $(id).onsubmit=e=>{e.preventDefault();safe(work)}
}
form('send',async()=>{
  const a=await checked()
  const to=$('to').value.trim(),amount=units($('amount').value.trim()),blocks=Number($('blocks').value)
  if(!valid(to)||a===to)throw Error('Enter a valid Gno recipient other than yourself.')
  if(selected&&selected.to!==to)throw Error('A paired destination cannot be changed. Clear it in Verified contacts.')
  if(BigInt(await balance(a))<=BigInt(amount))throw Error('Insufficient test GNOT for the transfer and fees.')
  const via=selected?.id||contacts().get(to)?.id||0
  start('Check recipient')
  facts({from:a,to,amount,via})
  row('Claim window',blocks+' blocks')
  node(detail,'p',risk())
  node(detail,'p','Adena displays network charges. No early cancellation. A private ticket will be generated on this device.')
  button('Lock '+price(amount),async()=>{
    const key=await createTicket()
    await send({func:'Lock',to,amount,blocks,via,key:key.ticket},key)
  })
})
form('claim',async()=>{
  const a=await checked()
  const {id,secret:material}=unpack($('ticket').value)
  const [p,h]=await Promise.all([receipt(id),height()])
  const proof=await prove({...scope,height:h},p,a,material)
  $('ticket').value=''
  start('Ticket verified')
  facts(p)
  button('Collect '+price(p.amount),()=>send({func:'Claim',id,proof}))
})
form('request',async()=>{
  const a=await checked()
  const amount=units($('ask').value.trim())
  const url=new URL(location.pathname,location.origin)
  url.hash='request='+a+'&ugnot='+amount
  start('Request '+price(amount))
  row('Recipient',a,true)
  draw(url.href)
  node(detail,'p','The link pre-fills a payment. It does not sign anything. A localhost link works only on this machine.')
  button('Copy request link',()=>copy(url.href))
})
form('search',()=>inspect($('number').value))
$('help').onclick=()=>safe(()=>{
  start('How it works')
  node(detail,'p','Use two self-custody wallets on Onyx. Both need test GNOT for fees. Connect Adena, enter the recipient address, and check the exact amount and network in the wallet.')
  node(detail,'p','Share the ticket over a separate trusted channel. A person who controls both the named wallet and the ticket can collect. A transfer made outside PairSend cannot be recovered here.')
  node(detail,'p','If this site goes offline, open the realm on gnoweb, look up the number and sign Refund with that number from the original wallet at or after cutoff. Never enter the ticket in gnoweb.')
  const link=node(detail,'a','Open the realm ↗','link')
  link.href=explorer;link.rel='noreferrer';link.target='_blank'
})
$('curves').replaceChildren(...Array.from({length:34},(_,i)=>{
  const el=document.createElementNS('http://www.w3.org/2000/svg','ellipse')
  for(const [k,v] of Object.entries({cx:i*1.8,cy:i*.5,rx:58+i*1.3,ry:145-i*2.5,transform:'rotate('+(i*2)+')'}))el.setAttribute(k,v)
  return el
}))
function requestLink(){
  const params=new URLSearchParams(location.hash.slice(1))
  if(params.has('request')){
    const a=params.get('request'),v=params.get('ugnot')
    if(valid(a)&&/^[1-9]\d{0,9}$/.test(v)&&Number(v)<=1e9){
      selected=null;tab('send');$('to').value=a;$('amount').value=display(v)
      risk();note('Unverified payment request. Confirm the full address separately.')
    }else note('Invalid payment request.')
  }
}
requestLink()
addEventListener('hashchange',()=>{if(!busy&&!modal.open)requestLink()})
function offline(){
  $('warning').hidden=false
  $('warning').textContent='Cannot refresh Onyx. Displayed receipts may be stale. Check the connection and refresh.'
}
try{await refresh()}catch{offline()}
setInterval(async()=>{
  if(document.hidden||busy||modal.open)return
  try{
    const h=await height()
    if(!busy&&!modal.open){
      block=h;$('height').textContent='Onyx · Block #'+block
      list()
    }
  }catch{offline()}
},7000)

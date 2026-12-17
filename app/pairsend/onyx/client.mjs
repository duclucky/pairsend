import {valid,units,display,height,receipt,accountPage,balance,account,submit,reconcile,custody,scope,explorer,network,recent,depositLimit} from './network.mjs'
import {createTicket,prove,unpack} from './ticket.mjs'
import qr from './qr.mjs'

const $=id=>document.getElementById(id)
const modal=$('dialog'), detail=$('detail')
const short=a=>a.slice(0,7)+'…'+a.slice(-5)
const main=document.body.classList.contains('mainnet')
const v2=document.body.dataset.version==='2'
const versionSuffix=v2?'&version=2':''
const networkId=main?'gnoland-1':'onyx-1'
if(network!==(main?'Gno Mainnet':'Onyx testnet')){
  $('warning').hidden=false
  $('warning').textContent='Network configuration mismatch. Reload the site before continuing.'
  document.querySelector('.grid').inert=true
  $('connect').disabled=true
  throw Error('Network configuration mismatch')
}
const currency=main?'GNOT':'test GNOT'
const price=x=>display(x)+' GNOT'
const safe=async work=>{
  if(busy)return
  busy=true
  document.body.setAttribute('aria-busy','true')
  const controls=[...document.querySelectorAll('button:enabled,input:enabled,textarea:enabled,select:enabled')]
  for(const el of controls)el.disabled=true
  $('error').hidden=$('modalError').hidden=true
  try{await work()}catch(e){
    const msg=$(modal.open?'modalError':'error')
    msg.hidden=false
    msg.textContent=e.message||'Action unavailable. Please recheck your wallet.'
    if(!window.adena && msg.textContent.includes('Adena')){
      const link=node(msg,'a','Get Adena ↗')
      link.href='https://adena.app/';link.target='_blank';link.rel='noreferrer'
    }
    if(!modal.open && /RPC|network unavailable|Failed to fetch|timeout|cannot read the .*realm/i.test(msg.textContent))offline()
    msg.scrollIntoView({block:'nearest'})
  }finally{
    busy=false
    for(const el of controls)el.disabled=false
    document.body.removeAttribute('aria-busy')
  }
}
let user='',block=0,rows=[],cursor=0,busy=false,secret='',pending=false,selected=null,toastTimer
function note(text){
  clearTimeout(toastTimer)
  const parent=modal.open?modal:document.body
  parent.append($('toast'))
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
let issuedRecord=null
function start(title){
  issuedRecord=null
  $('toast').hidden=true
  $('heading').textContent=title
  $('modalError').hidden=true
  detail.replaceChildren()
  if(!modal.open)modal.showModal()
  modal.scrollTop=0
}
function dismiss(){
  secret='';pending=false;issuedRecord=null
  $('toast').hidden=true
  modal.close()
  detail.replaceChildren()
  if(new URLSearchParams(location.hash.slice(1)).has('receipt'))history.replaceState(null,'',location.pathname)
}
function close(){
  if(busy)return
  if(secret&&!confirm('Close and lose this ticket? Save a copy first. You can reclaim uncollected funds only after expiry.'))return
  if(pending&&!confirm('Leave this transfer check? A payment may have gone through. Check your history before trying again.'))return
  dismiss()
}
addEventListener('beforeunload',e=>{if(secret||pending){e.preventDefault();e.returnValue=true}})
modal.oncancel=e=>{e.preventDefault();close()}
$('closeModal').onclick=close
function hideTicket(){
  $('ticket').type='password'
  $('visibility').textContent='Show'
  $('visibility').setAttribute('aria-pressed','false')
}
$('visibility').onclick=()=>{
  if($('ticket').type==='text')return hideTicket()
  $('ticket').type='text'
  $('visibility').textContent='Hide'
  $('visibility').setAttribute('aria-pressed','true')
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
    hideTicket()
    const code=detail.querySelector('.code')
    if(secret&&code){
      code.remove()
      detail.querySelector('canvas')?.remove()
      detail.querySelector('.ticketReveal')?.removeAttribute('hidden')
    }
  }
})
function tab(id){
  hideTicket()
  for(const b of document.querySelectorAll('[data-tab]')){
    $(b.dataset.tab).hidden=b.dataset.tab!==id
    b.setAttribute('aria-pressed',b.dataset.tab===id)
  }
  $('ticket').value=''
  $('error').hidden=true
  $('requestNotice').hidden=true
}
for(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>tab(b.dataset.tab)
let stale=false
function changed(){
  if(!user)return
  stale=true
  $('walletWarning').hidden=false
  if(modal.open&&!secret&&!pending){
    $('modalError').textContent='Wallet changed. Close this view and reconnect to review the new account.'
    $('modalError').hidden=false
  }
}
let boundWallet
function bindChanges(){
  if(!window.adena?.On||boundWallet===window.adena)return
  boundWallet=window.adena
  for(const event of ['changedAccount','changedNetwork'])boundWallet.On(event,changed)
}
function resetWallet(){
  hideTicket()
  filter='all'
  $('activity').hidden=true
  stale=false
  $('walletWarning').hidden=true
  user='';rows=[];selected=null;cursor=0
  $('connect').classList.remove('connected')
  $('connect').title='Connect an Adena wallet'
  $('connect').textContent='Connect wallet'
  $('requestNotice').hidden=true
  $('ticket').value=$('amount').value=$('to').value=''
  $('balance').textContent='—'
  $('address').textContent='View realm ↗'
  $('owner').textContent='Total in escrow'
  $('items').replaceChildren()
  $('items').setAttribute('aria-busy','true')
  $('risk').textContent=''
}
const phase=p=>p.status==='paid'?'Collected':p.status==='refunded'?'Refunded':block>=p.cutoff?'Refundable':'Locked'
let filter='all'
for(const option of document.querySelectorAll('[data-show]'))option.onclick=()=>{
  filter=option.dataset.show
  list()
}
function list(){
  $('activity').hidden=!user
  for(const option of document.querySelectorAll('[data-show]'))option.setAttribute('aria-pressed',String(option.dataset.show===filter))
  const shown=rows.filter(p=>!user||filter==='all'||(filter==='sent'&&p.from===user)||(filter==='received'&&p.to===user)||(filter==='pending'&&p.status==='locked'))
  $('items').replaceChildren()
  $('feed').textContent=user?'My transfers':'Live receipts'
  $('origin').textContent=user?'Your activity on '+network:'Latest public transfers on '+network
  $('more').hidden=!cursor
  if(!shown.length)node($('items'),'p',cursor?'No matches here. Load earlier transfers to keep looking.':filter==='all'?'No transfers yet.':'No matching transfers.','empty')
  for(const p of shown){
    const out=p.from===user
    const item=button('',()=>inspect(p.id),'item',$('items'))
    const cls=p.status==='locked'?'open':p.status
    const symbol=p.status==='refunded'?'#refunds':p.status==='locked'?'.window':out?'[data-tab="send"]':'[data-tab="claim"]'
    node(item,'span','','badge '+cls).append(document.querySelector(symbol+' .ico').cloneNode(true))
    const text=node(item,'span',user?((out?'To ':'From ')+short(out?p.to:p.from)):'Transfer #'+p.id)
    node(text,'small',user?'#'+p.id:'From '+short(p.from))
    const v=node(item,'span',price(p.amount))
    node(v,'small',phase(p),cls)
  }
  const count=rows.filter(p=>p.from===user&&phase(p)==='Refundable').length
  $('summary').textContent=user?count+(cursor?'+':'')+' refundable':'All wallets'
}
function updateHeight(h){
  block=h
  $('height').textContent='Block #'+h.toLocaleString('en-US')
}
let latest=0
async function refresh(){
  const id=++latest
  const who=user
  const [h,total,page]=await Promise.all([height(),who?balance(who):custody(),who?accountPage(who):recent()])
  if(id!==latest||who!==user)return
  updateHeight(h)
  rows=user?page.items:page.slice(0,6)
  cursor=user?page.next:0
  $('owner').textContent=user?'Wallet balance':'Total in escrow'
  $('balance').textContent=display(total)
  $('balance').classList.toggle('compact',$('balance').textContent.length>9)
  $('address').textContent=user?short(user)+' · Copy':'View realm ↗'
  $('connect').title=user?'Disconnect this view from '+short(user):'Connect an Adena wallet'
  $('connect').classList.toggle('connected',Boolean(user))
  $('connect').textContent=user?'Disconnect':'Connect wallet'
  $('warning').hidden=true
  $('items').removeAttribute('aria-busy')
  $('height').parentNode.classList.add('online')
  list();risk()
}
async function checked(){
  if(stale)throw Error('Wallet changed. Disconnect and reconnect before continuing.')
  if(!user)await connect()
  if(await account(window.adena)!==user)throw Error('Selected wallet changed. Disconnect, then reconnect.')
  return user
}
async function connect(){
  bindChanges()
  const address=await account(window.adena,true)
  user=address
  try{await refresh()}catch(e){
    user=''
    offline()
    throw e
  }
}
$('connect').onclick=()=>safe(async()=>{
  if(!user)return connect()
  resetWallet()
  $('requestNotice').hidden=true
  history.replaceState(null,'',location.pathname)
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
  note(secret===text?'Ticket copied. Keep it private.':'Copied')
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
$('export').onclick=()=>safe(async()=>{
  await allHistory()
  if(!rows.length)throw Error('No transfers to export yet.')
  if(stale)throw Error('Reconnect your wallet to export.')
  const lines=['network,id,from,to,amount_gnot,claim_before_block,status,paired_via,receipt_url']
  for(const p of rows){
    lines.push([networkId,p.id,p.from,p.to,display(p.amount),p.cutoff,phase(p),p.via||'',explorer+':'+p.id].join(','))
  }
  const file=URL.createObjectURL(new Blob([lines.join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'}))
  const a=document.createElement('a')
  a.href=file
  a.download=(v2?'pairsend-v2-':'pairsend-')+networkId+'-'+user.slice(-6)+'-block-'+block+'.csv'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(file),30000)
  note('Exported '+rows.length+' transfers')
})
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
function facts(p,amount=true){
  row('Network',v2?network+' · PairSend V2':network)
  row('From',p.from,true);row('To',p.to,true)
  if(amount)row('Amount',price(p.amount))
  if(p.cutoff)row(p.status==='locked'?'Claim before':'Cutoff','Block #'+p.cutoff)
  if(p.via)row('Paired via','#'+p.via)
}
function costs(func,amount=0,available){
  const limit=BigInt(depositLimit(func))
  const principal=BigInt(amount)
  row('Storage limit',price(limit))
  if(func==='Lock'){
    row('Max before gas',price(principal+limit))
    if(available<=principal+limit){
      node(detail,'p','Your balance is '+price(available)+'. It may not cover the full deposit and network fee. Check the total in Adena.','costWarning')
    }else if(principal<limit){
      node(detail,'p','The storage deposit could exceed this payment. Check the final cost in Adena.','costWarning')
    }
    node(detail,'p','Actual storage can be lower than the limit. A refund returns the principal only. Network fees apply separately.')
  }else{
    node(detail,'p','The storage limit is a maximum. Check the separate network fee in Adena. You may receive less after fees.')
  }
}
function showReceipt(p){
  start('Transfer #'+p.id)
  const state=node(detail,'div','','outcome '+(p.status==='locked'?'open':p.status))
  const glyph=p.status==='refunded'?'#refunds':p.status==='locked'?'.window':'[data-tab="claim"]'
  state.append(document.querySelector(glyph+' .ico').cloneNode(true))
  node(state,'strong',phase(p))
  node(state,'span',price(p.amount))
  facts(p,false)
  const link=node(detail,'a','Check independently on Gno ↗','link')
  link.href=explorer+':'+p.id;link.target='_blank';link.rel='noreferrer'
  const publicUrl=new URL(location.pathname,location.origin)
  publicUrl.hash='receipt='+p.id+'&network='+networkId+versionSuffix
  button('Copy public receipt link',()=>copy(publicUrl.href),'secondary receipt-link')
  if(!user&&p.status==='locked')button('Connect to manage',async()=>{await connect();await inspect(p.id)})
  if(phase(p)==='Refundable'&&p.from===user){
    costs('Refund')
    button('Refund '+price(p.amount),()=>send({func:'Refund',id:p.id}))
  }else if(phase(p)==='Locked'){
    row('Remaining',p.cutoff-block+' blocks')
    if(p.to===user)button('Enter ticket',()=>{dismiss();tab('claim')})
    button('Refresh receipt',()=>inspect(p.id),'secondary')
  }else if(p.status==='paid'&&p.from===user)button('Send again',()=>choose(p))
}
async function inspect(id){
  const [h,p]=await Promise.all([height(),receipt(id)])
  updateHeight(h)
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
  $('amount').value=''
  $('requestNotice').hidden=true
  history.replaceState(null,'',location.pathname)
  const text=(v2?'ps2.':'ps1.')+p.id+'.'+key.secret
  secret=text
  start('Transfer #'+p.id+' locked')
  facts(p)
  node(detail,'p','Share only with the intended person. The QR and ticket are private. A refresh loses this copy.')
  button('Copy ticket',()=>copy(text))
  const reveal=button('Reveal ticket and QR',()=>{
    node(detail,'div',text,'code')
    draw(text);reveal.hidden=true
  },'secondary ticketReveal')
  button('I saved the ticket',()=>{dismiss();note('Ticket cleared from this view.')},'link')
  const tracker=node(detail,'div','','ticketStatus')
  const label=node(tracker,'span','Waiting for collection')
  label.setAttribute('role','status')
  issuedRecord={payment:p,label}
  button('Check status',()=>trackIssued(true),'link',tracker)
}
// Keep the only copy while the payment can still be collected. Once the
// chain confirms expiry, show a fresh receipt without starting a refund.
async function trackIssued(manual=false){
  const current=issuedRecord
  if(!current||current.reading||!secret)return
  const {payment:prior,label}=current
  current.reading=true
  try{
    const [h,p]=await Promise.all([height(),receipt(prior.id)])
    if(issuedRecord!==current||!modal.open||!secret)return
    if(['id','from','to','cutoff','amount','ticket','via'].some(k=>p[k]!==prior[k]))throw Error('Receipt changed. Keep the ticket and verify on Gno.')
    if(p.status==='locked'&&h<p.cutoff){
      const left=p.cutoff-h
      label.textContent=left+' block'+(left===1?'':'s')+' left to collect'
      return
    }
    if(!manual&&busy)return
    updateHeight(h)
    secret=''
    showReceipt(p)
    await after()
  }catch(e){
    if(issuedRecord!==current)return
    label.textContent='Status unavailable. Keep this ticket.'
    if(manual)throw e
  }finally{current.reading=false}
}
async function after(){
  try{await refresh()}catch{note('Refresh activity to update balances.')}
}
async function send(action,key){
  const a=await checked()
  const b=detail.querySelector('.primary')
  if(b)b.textContent='Awaiting wallet and chain…'
  pending=true
  try{
    const p=await submit(window.adena,a,action)
    pending=false
    if(key)issued(p,key)
    else showReceipt(p)
  }catch(e){
    if(/declined/i.test(e.message)){
      pending=false
      start('Signature declined')
      node(detail,'p','You declined the wallet request. No payment was submitted by PairSend.')
      button('Back to payments',dismiss,'secondary')
      return
    }
    start('Check payment status')
    node(detail,'p',e.message)
    node(detail,'p','If you signed, check '+network+' before creating another transfer. Keep this tab open while waiting.')
    button('Check on chain',async()=>{
      const p=await reconcile(a,action)
      if(!p)throw Error('No matching settlement confirmed yet.')
      pending=false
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
  const to=$('to').value.trim(),amount=units($('amount').value.trim()),blocks=Number($('blocks').value)
  if(!valid(to))throw Error('Check the full Gno address and its checksum.')
  const a=await checked()
  if(a===to)throw Error('Enter a valid Gno recipient other than yourself.')
  if(selected&&selected.to!==to)throw Error('A paired destination cannot be changed. Clear it in Verified contacts.')
  const available=BigInt(await balance(a))
  if(available<=BigInt(amount))throw Error('Insufficient '+currency+' for the transfer and fees.')
  const via=selected?.id||contacts().get(to)?.id||0
  start('Check recipient')
  facts({from:a,to,amount,via})
  row('Claim window',blocks+' blocks')
  costs('Lock',amount,available)
  node(detail,'p',risk())
  node(detail,'p',(main?'Real GNOT will be locked on mainnet. ':'Test tokens only. ')+'Use a self-custody wallet. No early cancellation. Refunds require a separate transaction.')
  button('Lock '+price(amount),async()=>{
    const key=await createTicket()
    await send({func:'Lock',to,amount,blocks,via,key:key.ticket},key)
  })
})
form('claim',async()=>{
  const token=$('ticket').value.trim()
  if((v2&&token.startsWith('ps1.'))||(!v2&&token.startsWith('ps2.'))){
    hideTicket()
    $('error').hidden=false
    $('error').textContent='This ticket belongs to '+(v2?'V1':'V2')+'. Paste it again on the matching page.'
    const link=node($('error'),'a',v2?'Open V1':'Open V2')
    link.href=v2?'/':'/v2/'
    link.rel='noreferrer'
    return
  }
  if(v2&&!token.startsWith('ps2.'))throw Error('Paste a complete PairSend V2 ticket.')
  const {id,secret:material}=unpack(v2?'ps1.'+token.slice(4):token)
  const a=await checked()
  const [p,h]=await Promise.all([receipt(id),height()])
  const proof=await prove({...scope,height:h},p,a,material)
  $('ticket').value=''
  hideTicket()
  start('Ticket verified')
  facts(p)
  costs('Claim')
  button('Collect '+price(p.amount),()=>send({func:'Claim',id,proof}))
})
form('request',async()=>{
  const amount=units($('ask').value.trim())
  const a=await checked()
  const url=new URL(location.pathname,location.origin)
  url.hash='request='+a+'&ugnot='+amount+'&network='+networkId+versionSuffix
  start('Request '+price(amount))
  row('Recipient',a,true)
  draw(url.href)
  node(detail,'p','The link pre-fills a payment on '+network+'. Confirm the wallet address separately.')
  button('Copy request link',()=>copy(url.href))
})
form('search',()=>inspect($('number').value))
$('help').onclick=()=>safe(()=>{
  start('How it works')
  node(detail,'p','Use two self-custody wallets on '+network+'. Both need '+currency+' for fees. Connect Adena, enter the recipient address, and check the exact amount and network in the wallet.')
  node(detail,'p','Share the ticket over a separate trusted channel. A person who controls both the named wallet and the ticket can collect. A transfer made outside PairSend cannot be recovered here.')
  node(detail,'p','If this site goes offline, open the realm on gnoweb, look up the number and sign Refund with that number from the original wallet at or after cutoff. Never enter the ticket in gnoweb.')
  if(main)node(detail,'p','This app is unaudited. Gno Mainnet uses real GNOT. Check the recipient, storage deposit and network fee before signing.')
  if(v2)button('View V2 receipt #1',()=>inspect(1),'secondary')
  if(!v2)button('View a collected payment',()=>inspect(1),'secondary')
  if(!v2)button('View a refunded payment',()=>inspect(2),'secondary')
  const link=node(detail,'a','Open the realm ↗','link')
  link.href=explorer;link.rel='noreferrer';link.target='_blank'
})
$('curves').replaceChildren(...Array.from({length:53},(_,i)=>{
  const el=document.createElementNS('http://www.w3.org/2000/svg','path')
  el.setAttribute('d',`M 40 ${160+i*2} C 170 ${190-i*1.8} 210 ${190+i*2} ${284+i*2} ${88+i*2} S ${393+i*1.5} ${-64+i*3} 527 ${49+i*2.1}`)
  el.setAttribute('opacity',.38+Math.sin(i/12)*.25)
  return el
}))
if(!main){
  $('net').addEventListener('keydown',e=>{if(e.key==='Escape')$('net').open=false})
  document.addEventListener('click',e=>{if(!$('net').contains(e.target))$('net').open=false})
}
$('paste').onclick=()=>safe(async()=>{
  let a
  try{a=(await navigator.clipboard.readText()).trim()}catch{throw Error('Paste the recipient address directly in the address field.')}
  if(!valid(a))throw Error('The clipboard does not contain a valid Gno address.')
  $('to').value=a
  risk()
})
function duration(){
  const mins=Math.round(Number($('blocks').value)*4/60)
  $('duration').textContent='≈ '+(mins>=60?mins/60+' hr':mins+' min')
}
$('blocks').onchange=duration
duration()
function requestLink(){
  const params=new URLSearchParams(location.hash.slice(1))
  const ambiguous=['network','request','receipt','ugnot','version'].some(k=>params.getAll(k).length>1)
    ||(params.has('receipt')&&(params.has('request')||params.has('ugnot')))
  if(ambiguous){
    selected=null;tab('send');$('amount').value=$('to').value='';risk()
    $('error').hidden=false
    $('error').textContent='This link is ambiguous. Ask for a new payment request or receipt.'
    return
  }
  if((params.has('receipt')||params.has('request'))&&
    (params.get('version')??'1')!==(v2?'2':'1')){
    selected=null;tab('send');$('amount').value=$('to').value='';risk()
    $('error').hidden=false
    $('error').textContent='This link belongs to another PairSend version. Open the original link.'
    return
  }
  if(params.has('receipt')){
    if(params.get('network')!==networkId || !/^[1-9]\d{0,8}$/.test(params.get('receipt'))){
      $('error').hidden=false
      $('error').textContent='This receipt link is incomplete or belongs to another network.'
      return
    }
    return inspect(params.get('receipt'))
  }
  if(params.has('request')){
    const a=params.get('request'),v=params.get('ugnot')
    const target=params.get('network')??'onyx-1'
    if(target!==networkId){
      selected=null;tab('send');$('amount').value=$('to').value='';risk()
      $('error').hidden=false
      $('error').textContent='This request is for another network. Open it on the original network and check the recipient.'
      return
    }
    if(valid(a)&&/^[1-9]\d{0,9}$/.test(v)&&Number(v)<=1e9){
      selected=null;tab('send');$('to').value=a;$('amount').value=display(v)
      risk();$('requestNotice').hidden=false
    }else{
      selected=null;tab('send');$('amount').value=$('to').value='';risk()
      $('error').hidden=false
      $('error').textContent='Invalid payment request. Ask the recipient for a new link.'
    }
  }
}
addEventListener('hashchange',()=>{if(!busy&&!modal.open)safe(requestLink)})
function offline(){
  $('items').removeAttribute('aria-busy')
  if(!$('items').childElementCount)node($('items'),'p','Receipts unavailable. Use Refresh to retry.','empty')
  $('height').parentNode.classList.remove('online')
  $('height').textContent='Refresh needed'
  $('warning').hidden=false
  $('warning').textContent='Cannot refresh '+network+'. Displayed receipts may be stale. Check the connection and refresh.'
}
// Initial reads must not block typing, guide access or tab navigation.
refresh().catch(()=>{if(latest===1)offline()})
if(location.hash)await safe(requestLink)
let polls=0
setInterval(async()=>{
  if(document.hidden||busy)return
  if(modal.open){
    if(issuedRecord)await trackIssued()
    return
  }
  try{
    const h=await height()
    if(!busy&&!modal.open){
      if(!$('warning').hidden||++polls%5===0&&!user)await refresh()
      else{
        const changed=rows.some(p=>p.status==='locked'&&block<p.cutoff&&h>=p.cutoff)
        updateHeight(h)
        if(changed)list()
      }
    }
  }catch{offline()}
},7000)

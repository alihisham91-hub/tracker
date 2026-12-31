// Variables used by Scriptable.
// icon-color: teal; icon-glyph: calendar-check;
// Payments Tracker • Run once in Scriptable before adding to the Home Screen.
// The signed-in tracker supplies this setting automatically via Copy widget script.
let project=Keychain.contains('payments.project')?Keychain.get('payments.project'):''
if(!project && config.runsInApp){
  const a=new Alert()
  a.title='Tracker project'
  a.addTextField('Firebase project ID')
  a.addAction('Continue')
  a.addCancelAction('Cancel')
  if(await a.presentAlert()===0)project=a.textFieldValue(0).trim()
  if(/^[a-z0-9-]{5,35}$/.test(project))Keychain.set('payments.project',project)
}
if(!/^[a-z0-9-]{5,35}$/.test(project))throw Error('Run in Scriptable and enter your Firebase project ID.')
const home='https://tracker.alihisham91.workers.dev/#project='+project
const key='payments.widget.'+project+'.v1'
const api='AIzaSyBeuVR3yGpchzm-UpMrzgbUkKJOjNMDMqI'
const w = new ListWidget()
w.url=home
w.backgroundColor=new Color('#101929')
w.setPadding(12,14,12,14)
const green='#6EE7B7', white='#F9FAFB', muted='#B8C5D9'
function label(parent,s,size,color=white,bold=false){
  const t=parent.addText(String(s))
  t.font=bold?Font.boldSystemFont(size):Font.systemFont(size)
  t.textColor=new Color(color)
  t.lineLimit=1
  t.minimumScaleFactor=0.7
  return t
}
function symbol(i){
  const n=(i.name+' '+(i.iconType||'')).toLowerCase()
  if(/s[ou]+h[ou]+la/.test(n))return 'creditcard.fill'
  if(/gym/.test(n))return 'dumbbell.fill'
  if(/talab[ao]t/.test(n))return 'bag.fill'
  if(/gemini|google ai/.test(n))return 'sparkles'
  if(/icloud/.test(n))return 'icloud.fill'
  if(/cloud/.test(n))return 'cloud.fill'
  return 'calendar'
}
function schedule(data,now){
  const y=now.getFullYear(),m=now.getMonth()
  const key=y+'-'+String(m+1).padStart(2,'0')
  const last=new Date(y,m+1,0).getDate()
  const rows=[]
  for(const item of data.items||[]){
    if(!item||item.status!=='active')continue
    const [year,month]=String(item.startMonth).split('-').map(Number)
    const age=(y-year)*12+m+1-month
    const plan=item.type==='installment', count=Number(item.totalInstallments)||1
    if(!Number.isFinite(age)||age<0||(plan?age>=count:age%(Number(item.cycleMonths)||1)!==0))continue
    rows.push({item,day:Math.min(last,Math.max(1,Number(item.day)||1)),amount:Number(item.amount)||0,
      paid:data.paid?.[key]?.[item.id]===true, suffix:plan?' '+(age+1)+'/'+count:''})
  }
  return rows.sort((a,b)=>Number(a.paid)-Number(b.paid)||a.day-b.day)
}
async function post(url,body,type){
  const r=new Request(url+'?key='+api)
  r.method='POST'
  r.timeoutInterval=10
  r.headers={'Content-Type':type}
  r.body=body
  const v=await r.loadJSON()
  if(r.response.statusCode!==200||v.error){
    if(['TOKEN_EXPIRED','USER_NOT_FOUND','INVALID_REFRESH_TOKEN','USER_DISABLED'].includes(v.error?.message))throw Error('expired')
    throw Error('network')
  }
  return v
}
async function session(){
  let saved=Keychain.contains(key)?JSON.parse(Keychain.get(key)):null
  if(saved && saved.until>Date.now()+120000)return saved
  if(!saved&&!config.runsInApp)throw Error('pair')
  const v=saved?await post('https://securetoken.googleapis.com/v1/token',
    'grant_type=refresh_token&refresh_token='+encodeURIComponent(saved.refresh),
    'application/x-www-form-urlencoded'):await post('https://identitytoolkit.googleapis.com/v1/accounts:signUp',
    '{"returnSecureToken":true}','application/json')
  const next={uid:v.user_id||v.localId,refresh:v.refresh_token||v.refreshToken,
    token:v.id_token||v.idToken,until:Date.now()+Number(v.expires_in||v.expiresIn||3600)*1000}
  if(!next.token||!next.refresh||!/^[-_a-zA-Z0-9]{20,64}$/.test(next.uid)||(saved&&saved.uid!==next.uid))throw Error('network')
  Keychain.set(key,JSON.stringify(next))
  return next
}
async function connect(uid){
  const a=new Alert()
  a.title='Pair this iPhone'
  a.message='Your device ID ends in '+uid.slice(-6)+'. Paste the copied ID in your tracker and tap Approve. Then run this script again.'
  a.addAction('Copy ID & open tracker')
  a.addCancelAction('Cancel')
  if(await a.presentAlert()===0){
    Pasteboard.copyString(uid)
    Safari.open(home+'&widget=pair')
  }
}
async function loadPayments(){
  const device=await session()
  const r=new Request('https://'+project+'-default-rtdb.firebaseio.com/trackerData.json?auth='+encodeURIComponent(device.token))
  r.headers={'Cache-Control':'no-cache'}
  r.timeoutInterval=10
  const data=await r.loadJSON()
  if([401,403].includes(r.response.statusCode)||data?.error==='Permission denied'){
    if(config.runsInApp)await connect(device.uid)
    throw Error('pair')
  }
  if(r.response.statusCode!==200||!data||data.error||!Array.isArray(data.items||[]))throw Error('network')
  return data
}
function draw(data){
  const now=new Date(),rows=schedule(data,now)
  const money=n=>n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
  const open=rows.filter(r=>!r.paid)
  const total=list=>list.reduce((s,r)=>s+r.amount,0)
  const small=config.widgetFamily==='small',large=config.widgetFamily==='large'
  const limit=small?2:large?10:3
  const month=now.toLocaleString('en-US',{month:small?'short':'long'})
  const head=w.addStack()
  label(head,month.toUpperCase()+'  /  LEFT',10,muted,true)
  head.addSpacer()
  if(!small)label(head,now.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}),10,muted)
  w.addSpacer(2)
  label(w,(data.currency||'EGP')+' '+money(total(open)),small?18:23,white,true)
  label(w,'✓ '+(rows.length-open.length)+' of '+rows.length+' paid'+(small?'':'   ·   '+money(total(rows)-total(open))),11,green)
  w.addSpacer(6)
  for(const row of rows.slice(0,limit)){
    const line=w.addStack()
    line.centerAlignContent()
    const icon=SFSymbol.named(symbol(row.item))||SFSymbol.named('calendar')
    const image=line.addImage(icon.image)
    image.imageSize=new Size(13,13)
    image.tintColor=new Color(row.paid?green:muted)
    line.addSpacer(5)
    label(line,row.day+'  '+row.item.name+row.suffix,12,row.paid?green:white)
    line.addSpacer()
    if(row.paid||!small)label(line,row.paid?' ✓ Paid':money(row.amount),11,row.paid?green:white,true)
    w.addSpacer(large?5:2)
  }
  if(!rows.length)label(w,'No payments due',12,muted)
  else if(rows.length>limit)label(w,'+'+(rows.length-limit)+' more',10,muted)
  w.addSpacer()
}
let show=true
try {
  draw(await loadPayments())
}catch(e){
  const setup=['pair','expired'].includes(e.message)
  if(e.message==='expired'&&Keychain.contains(key))Keychain.remove(key)
  label(w,setup?'Pair your tracker':'Unable to refresh',15,white,true)
  w.addSpacer(5)
  label(w,setup?'Run Tracker in Scriptable':'Tap to open the tracker',11,muted)
  if(config.runsInApp&&e.message==='pair')show=false
}
w.refreshAfterDate=new Date(Date.now()+15*60000)
Script.setWidget(w)
if(config.runsInApp&&show)await w.presentMedium()
Script.complete()

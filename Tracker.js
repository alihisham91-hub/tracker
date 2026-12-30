// Scriptable • Run once in the app to save your database URL on this device.
const settingsKey = 'personal-tracker.databaseURL'
let base = Keychain.contains(settingsKey) ? Keychain.get(settingsKey) : ''
if (!base && config.runsInApp) {
  const setup = new Alert()
  setup.title = 'Connect Tracker'
  setup.message = 'Paste the same Firebase database URL you use in the web tracker.'
  setup.addTextField('https://your-project.firebaseio.com')
  setup.addAction('Connect')
  setup.addCancelAction('Cancel')
  if (await setup.presentAlert() === 0) {
    const input = setup.textFieldValue(0).trim().replace(/\/(trackerData\.json)?$/i,'')
    if (/^https:\/\/[a-z0-9-]+(?:\.firebaseio\.com|\.[a-z0-9-]+\.firebasedatabase\.app)$/i.test(input)) base = input
  }
}
const endpoint = base + '/trackerData.json'
const w = new ListWidget()
w.url = 'https://alihisham91-hub.github.io/tracker/'
w.backgroundColor = new Color('#111827')
w.setPadding(13,14,13,14)
const green='#6EE7B7', white='#F9FAFB', muted='#CBD5E1'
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
try{
  if(!base)throw Error()
  const req=new Request(endpoint)
  req.timeoutInterval=12
  req.headers={'Cache-Control':'no-cache'}
  const data=await req.loadJSON()
  if(req.response.statusCode!==200||!data||data.error||!Array.isArray(data.items||[]))throw Error()
  const now=new Date(),rows=schedule(data,now)
  if(config.runsInApp) Keychain.set(settingsKey,base)
  const money=n=>n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
  const open=rows.filter(r=>!r.paid)
  const total=list=>list.reduce((s,r)=>s+r.amount,0)
  const small=config.widgetFamily==='small', limit=small?2:config.widgetFamily==='large'?10:3
  label(w,now.toLocaleString('en-US',{month:'short'}).toUpperCase()+'   /   REMAINING',11,muted,true)
  w.addSpacer(3)
  label(w,(data.currency||'EGP')+' '+money(total(open)),small?18:23,white,true)
  label(w,'✓ '+(rows.length-open.length)+' of '+rows.length+' paid'+(small?'':'   ·   '+money(total(rows)-total(open))),11,green)
  w.addSpacer(7)
  for(const row of rows.slice(0,limit)){
    const line=w.addStack()
    line.centerAlignContent()
    const icon=SFSymbol.named(symbol(row.item))||SFSymbol.named('calendar')
    const image=line.addImage(icon.image)
    image.imageSize=new Size(14,14)
    image.tintColor=new Color(row.paid?green:muted)
    line.addSpacer(5)
    label(line,row.day+'  '+row.item.name+row.suffix,12,row.paid?green:white)
    line.addSpacer()
    if(row.paid||!small)label(line,row.paid?' ✓ Paid':money(row.amount),11,row.paid?green:white,true)
    w.addSpacer(3)
  }
  if(!rows.length)label(w,'No payments due',12,muted)
  else if(rows.length>limit)label(w,'+'+(rows.length-limit)+' more',10,muted)
  w.addSpacer()
}catch{
  label(w,'Tracker unavailable',15,white,true)
  w.addSpacer(5)
  label(w,base?'Check connection or access':'Run in Scriptable to set up',11,muted)
}
w.refreshAfterDate=new Date(Date.now()+15*60000)
Script.setWidget(w)
if(!config.runsInWidget)await w.presentMedium()
Script.complete()

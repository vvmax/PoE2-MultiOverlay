import {parseItem,matchStats,tradeQuery,suggestTradeStats,defaultRules,checkMap,campaignFocus,parseLog,parseRates,inventory,inventoryValue,regexFor,parsePob} from './domain.mjs'
import {translate,translateTree} from './english.mjs'
import {craft} from './data.mjs'

const app=document.querySelector('#app')
const toast=document.querySelector('#toast')
const params=new URLSearchParams(location.search)
const mode=params.get('mode')||'main'
const bridge=window.overlay
const token=location.hash.slice(1)
document.body.dataset.mode=mode
const nav=[
 ['home','◇','Обзор'],['item','◈','Оценка предметов'],['rates','◉','Валюты'],['maps','⬡','Проверка карт'],
 ['campaign','⌖','Кампания'],['runs','◷','Журнал забегов'],['trades','⇄','Сделки'],['stash','▤','Поиск и тайник'],
 ['build','♜','Билд'],['craft','✦','Крафт'],['notes','▧','Фильтры и заметки']
]
const modules=nav.filter(([key])=>key!=='home')
const defaultState={
  modules:{},
  league:'Standard',path:'',language:'ru',lastLoggedZone:null,profile:'По умолчанию',profiles:{'По умолчанию':defaultRules},
  hotkeys:{item:'Ctrl+D',maps:'Ctrl+Shift+D',campaign:'Ctrl+Shift+G',runs:'Ctrl+Shift+R',trades:'Ctrl+Shift+T',rates:'Ctrl+Shift+Y'},
  pinned:false,opacity:.94,scale:1,corner:'top-right',anchor:'cursor',
  history:[],favorites:[],rates:[],rateFavorites:[],trades:[],runs:[],active:null,zone:'',character:'Основной',progress:{},
  routeCustom:[],build:null,gear:'',checklist:[],equipment:[],queries:[],snapshots:[],notes:[],filterName:'',filterBody:'',craftNotes:[],
}
let state=structuredClone(defaultState)
const enabled=key=>state.modules?.[key]!==false
let view='home', copied='', item=null, comparison=null, selected={}, stats=null, listings=null, leagueList=[]
let rateType='Currency', rateFilter='', rateFavoritesOnly=false, guide=[], guideQuery='', activeRoute='', pendingInstance=null, lastLine=0
let panelObserver, saving=Promise.resolve(), eventBusy=false, toastTimer, busy='', logError='', logStatus='', lastPollError=''
let tradeOptions={}, catalogRequest, catalogError='', itemRevision=0, tradeLeague=''
let captureError='', pendingAutoSearch=false
let tradeError='', craftPool=null, craftBase='', affixQuery='', craftItemLevel=0
const readChannel=new BroadcastChannel('poe-overlay-local')
const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]))
const e=escape
const id=()=>crypto.randomUUID()
const decimal=value=>value==null?'—':Number(value).toLocaleString(state.language==='en'?'en-GB':'ru-RU',{maximumFractionDigits:4})
const date=value=>value?new Date(value).toLocaleString(state.language==='en'?'en-GB':'ru-RU'):'—'
const tag=value=>'<span class="tag">'+e(value)+'</span>'
const empty=value=>'<p class="empty">'+e(value)+'</p>'
const btn=(label,action,primary=false,extra='')=>'<button type="button" class="btn '+(primary?'primary':'')+'" data-action="'+e(action)+'" '+extra+'>'+e(label)+'</button>'
const field=(label,name,value='',attrs='')=>'<label class="field">'+e(label)+'<input name="'+e(name)+'" value="'+e(value)+'" '+attrs+'></label>'
const area=(label,name,value='',attrs='')=>'<label class="field">'+e(label)+'<textarea name="'+e(name)+'" '+attrs+'>'+e(value)+'</textarea></label>'
const select=(label,name,options,selectedValue)=>'<label class="field">'+e(label)+'<select name="'+e(name)+'">'+options.map(([value,label])=>'<option value="'+e(value)+'" '+(value===selectedValue?'selected':'')+'>'+e(label)+'</option>').join('')+'</select></label>'
const card=(heading,body)=>'<section class="card"><h2>'+e(heading)+'</h2>'+body+'</section>'
const listing=(rows,placeholder)=>rows.length?'<div class="list">'+rows.join('')+'</div>':empty(placeholder)
const entry=(text,controls='')=>'<div class="entry row spread"><div>'+text+'</div>'+controls+'</div>'
const listRow=(title,summary,controls='')=>entry('<strong>'+e(title)+'</strong>'+(summary?'<small>'+e(summary)+'</small>':''),controls)
const form=(name,body,label)=>'<form data-form="'+e(name)+'" class="stack">'+body+'<div>'+submit(label)+'</div></form>'
const submit=label=>'<button class="btn primary" type="submit">'+e(label)+'</button>'
const heading=(title,description)=>'<header class="heading"><h1>'+e(title)+'</h1><p>'+e(description)+'</p></header>'
const actionValue=(label,action,value)=>btn(label,action,false,'data-id="'+e(value)+'"')
const external=(label,url)=>btn(label,'external',false,'data-url="'+e(url)+'"')
const allRates=()=>state.rates.filter(rate=>rate.league===state.league)

function local(message){return state.language==='en'?translate(message):message}
function notify(message){toast.textContent=local(message);clearTimeout(toastTimer);toastTimer=setTimeout(()=>{toast.textContent=''},4200)}
async function api(path,method='GET',data,signal){
  const response=await fetch('/api/'+path,{method,headers:{'X-Overlay-Key':token,...(data===undefined?{}:{'Content-Type':'application/json'})},body:data===undefined?undefined:JSON.stringify(data),cache:'no-store',signal})
  if(!response.ok)throw Error((await response.text()).trim()||'HTTP '+response.status)
  return response.json()
}
function store(){
  if(mode!=='main')return
  const snapshot=structuredClone(state)
  saving=saving.catch(()=>{}).then(()=>api('state','PUT',snapshot)).then(()=>readChannel.postMessage({type:'state',state:snapshot}))
    .catch(error=>notify('Хранилище: '+error.message))
 return saving
}
async function saveSettings(persist=true){
  if(persist)store()
  await api('config','PUT',{path:state.path})
  const failures=await bridge?.configure(state)
  if(failures?.length)notify('Хоткеи заняты или неверны: '+failures.join(', '))
}
function navigate(next){
  if(!enabled(next))return
  view=next
  render()
  window.scrollTo(0,0)
}
async function copy(text){
  if(bridge)await bridge.copy(text)
  else await navigator.clipboard.writeText(text)
  notify('Скопировано')
}
async function readClipboard(){return bridge?bridge.clipboard():navigator.clipboard.readText()}
function openLink(url){return bridge?bridge.open(url):window.open(url,'_blank','noopener,noreferrer')}

const intro={
 item:['Оценка предметов','Вставьте английский текст предмета. Выберите аффиксы и уточните пороги перед поиском.'],
 rates:['Валюты','Курсы обмена для выбранной лиги. Данные poe.ninja.'],
 maps:['Проверка карт','Проверьте Waystone или Tablet по профилю вашего билда.'],
 campaign:['Кампания','Цели по текущей зоне, постоянные награды и прогресс персонажей.'],
 runs:['Журнал забегов','Время на карте, расходы и результат в Divine Orb.'],
 trades:['Сделки','Торговые сообщения из Client.txt и очередь покупателей.'],
 stash:['Поиск и тайник','Сохраните строки поиска и сравнивайте снимки стоимости вкладок.'],
 build:['Билд и экипировка','Импортируйте билд PoB2, ведите список камней и сравнивайте предметы.'],
 craft:['Крафт','Проверяйте применимость валюты и сохраняйте шаги крафта.'],
 notes:['Фильтры и заметки','Редактируйте свой .filter, держите под рукой заметки и чек-листы.'],
 settings:['Настройки','Подключите игровой журнал и настройте положение панелей и клавиши.']
}
function home(){
 const tiles=nav.slice(1,7).filter(([key])=>enabled(key))
 const shortcuts=Object.entries(state.hotkeys).filter(([key,value])=>enabled(key)&&value)
 return '<section class="hero"><h1>Торговля и карты под рукой</h1><div class="row">'+
  (enabled('item')?btn('Оценить предмет','nav-item',true):'')+btn('Настроить оверлей','nav-settings')+'</div></section>'+
  (tiles.length?'<div class="grid three">'+tiles.map(([key,icon,label])=>'<button class="tile" data-action="nav-'+key+'"><span class="icon" aria-hidden="true">'+icon+'</span><strong>'+e(label)+'</strong><small>'+e(intro[key][1])+'</small></button>').join('')+'</div>':'')+
  '<div class="grid two">'+card('Игровой журнал','<p class="muted" data-live="log">'+e(logStatus||'Client.txt ещё не подключён')+'</p>'+btn('Настроить журнал','nav-settings'))+
  (shortcuts.length?card('В игре','<div class="tag-list">'+shortcuts.map(([,value])=>tag(value)).join('')+'</div>'):'')+'</div>'
}
function itemInput(label='Вставьте текст предмета'){
 if(mode==='panel')return item?'':empty(captureError||'Наведите курсор на предмет и нажмите хоткей оценки.')
 return '<div class="stack">'+area(label,'item-text',copied,'spellcheck="false" placeholder="Item Class: …"')+'<div class="row">'+btn('Разобрать текст','parse-item',true)+btn('Вставить из буфера','paste-item')+'</div></div>'
}
const displayFields=()=>item?Object.entries(item.fields).filter(([key])=>['Item Level','Waystone Tier','Tablet Tier','Quality','Level','Sockets','Armour','Evasion Rating','Energy Shield'].includes(key)):[]
function itemCard(){
 if(!item)return ''
 const tags=[item.rarity,...displayFields().map(([key,value])=>key+' '+value),...item.flags,...[['pDPS',item.pdps],['eDPS',item.edps],['cDPS',item.cdps]].filter(([,value])=>value>0).map(([key,value])=>key+' '+decimal(value))]
 return '<div class="row spread"><div><h2>'+e(item.name)+'</h2>'+(item.base!==item.name?'<p class="muted">'+e(item.base)+'</p>':'')+'</div><div class="tag-list">'+tags.map(tag).join('')+'</div></div>'
}
function statRows(){
 const rows=stats?matchStats(item,stats):item.mods
 return listing(rows.map((mod,index)=>{
  const bounds=selected[index]
  const label=mod.id||!stats?(mod.tier?'T'+mod.tier:''):'Нет фильтра Trade'
  return '<div class="entry statline">'+(mod.id?'<input aria-label="Включить мод в поиск" type="checkbox" data-stat="'+index+'" '+(bounds?'checked':'')+'>':'<span aria-hidden="true">·</span>')+
    '<span>'+e(mod.text)+(label?'<small>'+e(label)+'</small>':'')+'</span>'+
    (mod.id&&mod.min!==null?['min','max'].map(bound=>'<input aria-label="'+(bound==='min'?'Минимум для ':'Максимум для ')+e(mod.text)+'" name="'+bound+'-'+index+'" placeholder="'+(bound==='min'?'Мин.':'Макс.')+'" type="number" step="any" value="'+e(bounds?.[bound]??'')+'">').join(''):'')+'</div>'
 }),'Модификаторы в тексте отсутствуют.')
}
function checkOption(name,label){
 return '<label><input type="checkbox" data-trade-option="'+name+'" '+(tradeOptions[name]?'checked':'')+'> '+e(label)+'</label>'
}
function tradeControls(){
 const options=(item.rarity==='Rare'?checkOption('sameBase','Та же база'):'')+
  (item.fields['Item Level']?checkOption('itemLevel','Не ниже уровня предмета'):'')+
  checkOption('corrupted','То же осквернение')+
  (item.pdps+item.edps+item.cdps>0?checkOption('weaponDps','Похожий DPS'):'')
 const catalog=stats?'':catalogRequest?empty('Загрузка фильтров Trade…'):catalogError?
   '<p class="warn">'+e(catalogError)+'</p>'+btn('Повторить загрузку фильтров','get-stats'):''
 return '<div class="stack"><div class="row">'+select('Лига поиска','trade-league',
  [...new Set([state.league,...leagueList])].map(league=>[league,league]),tradeLeague||state.league)+
 '<label><input type="checkbox" data-trade-option="offline" '+(tradeOptions.offline?'checked':'')+'> Включить офлайн</label></div>'+
 '<div class="row">'+options+'</div>'+catalog+
 '<details '+(item.rarity==='Rare'?'open':'')+'><summary>Модификаторы и фильтры</summary>'+
 (stats&&item.rarity==='Rare'?'<div class="row">'+btn('Подобрать моды','suggest-stats')+btn('Сбросить моды','reset-stats')+'</div>':'')+
 statRows()+'</details></div>'
}
function listingResults(){
 if(tradeError)return '<section data-trade-result><p class="danger">'+e(tradeError)+'</p>'+external('Открыть официальный Trade',tradeSite())+'</section>'
 if(!listings)return ''
 const rows=(listings.listings?.result||[]).filter(row=>row?.listing?.price)
 const buckets=new Map()
 for(const row of rows){
  const price=row.listing.price
  if(!buckets.has(price.currency))buckets.set(price.currency,[])
  buckets.get(price.currency).push(price.amount)
 }
 const sellers=new Set(rows.map(row=>row.listing.account?.name).filter(Boolean))
 const summaries=[...buckets].map(([currency,amounts])=>{
   amounts.sort((a,b)=>a-b)
   return tag(decimal(amounts[0])+(amounts.length>1&&amounts.at(-1)!==amounts[0]?'–'+decimal(amounts.at(-1)):'')+' '+currency+' · '+amounts.length)
 }).join('')
 return '<section class="stack" data-trade-result><div><strong>'+e(listings.total)+' совпадений · '+e(listings.league)+'</strong><small class="muted"> · '+date(listings.time)+'</small></div>'+
  '<div class="tag-list">'+summaries+'</div>'+
  (rows.length?'<small>'+e(rows.length)+' лотов в выборке · '+e(sellers.size)+' продавцов</small>':'')+
  (listings.broad?'<p class="warn">Поиск без аффиксов. Цены показывают общий рынок, а редкие вещи могут стоить иначе.</p>':'')
  +(listings.warning?'<p class="warn">'+e(listings.warning)+'</p>':'')
  +listing(rows.map(row=>listRow(row.item?.name||row.item?.typeLine||'Выставленный лот',row.listing.price.amount+' '+row.listing.price.currency+' · '+(row.listing.account?.name||'')+(row.listing.indexed?' · '+date(row.listing.indexed):''))),'Нет лотов с опубликованной ценой.')
  +external('Открыть этот поиск',listings.url)+'</section>'
}
function tradeSite(){return 'https://www.pathofexile.com/trade2/search/poe2/'+encodeURIComponent(tradeLeague||state.league)}
function itemView(){
 const result=item?'<div class="stack">'+itemCard()+'<div class="row">'+btn(busy==='trade'?'Поиск…':'Найти похожие лоты','trade-search',true,(busy||(catalogRequest&&item.rarity==='Rare'))?'disabled':'')+btn('☆','favorite-item',false,'aria-label="Сохранить в избранное"')+external('Trade',tradeSite())+'</div>'
  +listingResults()+tradeControls()+'</div>':''
 if(mode==='panel')return itemInput()+result
 return '<div class="grid two">'+card('Предмет',itemInput()+result)+card('Избранное и история',listing(state.favorites.slice(0,12).map(row=>listRow(row.name,date(row.time),'<div class="row">'+actionValue('Открыть','history-item',row.id)+actionValue('Убрать','remove-favorite',row.id)+'</div>')),'Избранных предметов пока нет.')+'<h3>Последние запросы</h3>'+listing(state.history.slice(0,15).map(row=>listRow(row.name,date(row.time),actionValue('Открыть','history-item',row.id))),'История пока пуста.'))+'</div>'
}
function mapsView(){
 const status={danger:'⛔ Опасно',warn:'△ С риском',clear:'✓ Подходит',unknown:'◇ Требуется проверка',ignore:'✓ Разрешено'}
 const check=item&&item.kind!=='item'?checkMap(item,state.profiles[state.profile]||[]):null
 const result=check?'<div class="stack">'+itemCard()+'<strong class="'+check.status+'">'+status[check.status]+'</strong>'+listing(check.rows.map(row=>entry('<span class="'+e(row.level)+'">'+e(status[row.level]||status.unknown)+'</span> <strong>'+e(row.text)+'</strong>'+(row.reason?'<small>'+e(row.reason)+'</small>':''))),'В тексте карты нет распознанных модификаторов.')+'</div>':item?empty('Этот предмет не распознан как Waystone или Tablet.'):''
 const choose=form('profile-select',select('Профиль','name',Object.keys(state.profiles).map(name=>[name,name]),state.profile),'Применить')
 if(mode==='panel')return '<div class="stack">'+itemInput()+tag(state.profile)+result+'</div>'
 const ruleRows=(state.profiles[state.profile]||[]).map((row,index)=>listRow(row.pattern,(status[row.level]||'')+' · '+row.reason,actionValue('Удалить','remove-rule',index)))
 return '<div class="grid two">'+card('Проверка предмета','<div class="stack">'+itemInput('Текст Waystone или Tablet')+result+'</div>')+
  card('Правила билда','<div class="stack">'+choose+form('new-profile',field('Новый профиль','name','','required maxlength="48"'),'Создать')+listing(ruleRows,'Правил пока нет.')+
  form('rule',field('Регулярное выражение · && для сочетаний','pattern','','required maxlength="160" placeholder="recovery && critical"')+select('Уровень','level',[['danger','Опасно'],['warn','С риском'],['ignore','Разрешить']],'warn')+field('Почему это важно','reason','','maxlength="150"'),'Добавить правило')+'</div>')+'</div>'
}
function ratesView(){
 const rows=allRates().filter(row=>row.type===rateType && (!rateFavoritesOnly||state.rateFavorites.includes(row.id)) && (row.name+' '+row.id).toLowerCase().includes(rateFilter.toLowerCase()))
 const updated=rows[0]?.updated||allRates().find(row=>row.type===rateType)?.updated
 if(mode==='panel')return '<div class="stack"><div class="row">'+tag(state.league)+btn('Обновить','refresh-rates',false,busy?'disabled':'')+'<small>'+date(updated)+'</small></div>'+
 field('Фильтр','rate-filter',rateFilter,'placeholder="Chaos, Exalted…"')+'<div id="rate-table">'+rateTable(rows)+'</div></div>'
 return '<div class="grid two">'+card('Биржа валют','<div class="stack"><div class="row">'+btn(busy==='rates'?'Обновление…':'Обновить','refresh-rates',true,busy?'disabled':'')+tag(state.league)+'<small>'+date(updated)+'</small></div>'
  +'<div class="formrow">'+select('Категория','rate-type',[['Currency','Валюта'],['Fragments','Фрагменты']],rateType)+field('Фильтр','rate-filter',rateFilter,'placeholder="Chaos, Exalted…"')+'</div>'
  +'<label><input type="checkbox" name="rate-favorites-only" '+(rateFavoritesOnly?'checked':'')+'> Только избранное</label><div id="rate-table">'+rateTable(rows)+'</div></div>')
  +card('Конвертер',form('convert','<div class="formrow">'+field('Количество','quantity','1','type="number" min="0" step="any" required')+field('Валюта или ID','currency','chaos','required')+'</div><output id="converted"></output>','Рассчитать'))+'</div>'
}
function rateTable(rows){
 return rows.length?'<div class="table-wrap"><table><thead><tr><th>Предмет</th><th>Divine</th><th>Chaos</th><th></th></tr></thead><tbody>'+rows.map(row=>'<tr><td>'+e(row.name)+'</td><td class="num">'+decimal(row.divine)+'</td><td class="num">'+decimal(row.chaos)+'</td><td>'+btn(state.rateFavorites.includes(row.id)?'★':'☆','toggle-rate',false,'data-id="'+e(row.id)+'" aria-label="Избранное · '+e(row.name)+'"')+'</td></tr>').join('')+'</tbody></table></div>':empty('Нет курсов по этому запросу. Обновите данные для выбранной лиги.')
}
const elapsed=run=>Math.max(0,(run?.seconds||0)+(run?.enteredAt?Math.max(0,(Date.now()-run.enteredAt)/1000):0))
function duration(seconds){
  const value=Math.floor(seconds||0)
  return [Math.floor(value/3600),Math.floor(value/60)%60,value%60].map(value=>String(value).padStart(2,'0')).join(':')
}
function routes(){return [...guide,...state.routeCustom]}
function isCurrentRoute(row){return row.zone.toLowerCase()===state.zone.toLowerCase()}
function campaignSelection(){
 return campaignFocus(routes(),state.zone,state.progress[state.character])
}
function campaignGoal(){
 const {current,next}=campaignSelection()
 return current[0]?.goal||(next?next.zone+' · '+next.goal:'')
}
function trackingStatus(){
 if(!state.path)return 'Автоотслеживание выключено. Подключите Client.txt в настройках.'
 const zone=state.lastLoggedZone
 if(logError)return 'Журнал: '+logError
 return zone?'Последний переход: '+zone.name+' · '+new Date(zone.time).toLocaleTimeString(state.language==='en'?'en':'ru'):
  'Ожидание перехода из Client.txt. Если зона не меняется, проверьте путь к журналу английского клиента.'
}
function campaignView(){
 const completion=Object.hasOwn(state.progress,state.character)?state.progress[state.character]:{}
 const route=routes()
 const {current,next}=campaignSelection()
 const filtered=route.filter(row=>(!activeRoute||row.act===activeRoute)&&(!guideQuery||[row.zone,row.goal,row.reward].join(' ').toLowerCase().includes(guideQuery.toLowerCase())))
 const rowHTML=row=>'<div class="entry row spread"><div><strong>'+e(row.zone)+'</strong> '+(isCurrentRoute(row)?tag('Текущая зона'):'')+'<small>'+e(row.goal)+'</small>'+(row.reward?'<small class="clear">'+e(row.reward)+'</small>':'')+(row.hint?'<small>'+e(row.hint)+'</small>':'')+'</div><label><input type="checkbox" data-progress="'+e(row.id)+'" '+(completion[row.id]?'checked':'')+'> Выполнено</label></div>'
 const summary='<div class="stack" data-campaign-summary><div>'+tag(state.character)+' '+tag(state.zone||'Зона неизвестна')+'</div>'+
  (current.length?current.map(rowHTML).join(''):next?'<div>'+tag('Следующий шаг')+rowHTML(next)+'</div>':
   empty(route.some(isCurrentRoute)?'Задачи этой зоны отмечены.':state.zone?'Для этой зоны нет подсказки. Можно добавить свою.':'Подключите Client.txt или выберите зону вручную.'))+
  '<small data-live="tracking">'+e(trackingStatus())+'</small></div>'
 if(mode==='panel')return summary
 const acts=[...new Set(route.map(row=>row.act))]
 return '<div class="grid two">'+card('Сейчас',summary+(bridge?btn('Показать карточку кампании','preview-campaign'):'')+'<div class="stack settings-foot">'+form('character',field('Профиль персонажа','name',state.character,'required maxlength="48"'),'Переключить')+
 form('manual-zone',field('Название зоны','zone',state.zone,'required maxlength="100"'),'Выбрать зону')+'</div>')
 +card('Маршрут',form('guide-filter','<div class="formrow">'+select('Акт','act',[['','Все акты'],...acts.map(act=>[act,act])],activeRoute)+field('Название или награда','query',guideQuery)+'</div>','Найти')+
 '<p class="muted">Отмечено '+route.filter(row=>completion[row.id]).length+' из '+route.length+'</p>'+listing(filtered.map(rowHTML),'По этому запросу ничего нет.'))+
 card('Своя подсказка',form('route',field('Акт','act','','required maxlength="48"')+field('Зона','zone','','required maxlength="100"')+
 field('Цель','goal','','required maxlength="240"')+field('Награда','reward','','maxlength="150"'),'Добавить'))+'</div>'
}
function finishRun(time=Date.now()){
 if(!state.active)return
 const run=state.active
 const seconds=run.seconds+(run.enteredAt?Math.max(0,(time-run.enteredAt)/1000):0)
 state.runs.unshift({...run,seconds,enteredAt:null,end:time})
 state.runs=state.runs.slice(0,1000)
 state.active=null
}
function startRun(zone,strategy,cost,time=Date.now(),key=''){
 state.active={id:id(),zone,strategy,cost,loot:0,seconds:0,enteredAt:time,start:time,key,deaths:0,league:state.league}
}
function runsView(){
 const active=state.active
 const runs=state.runs.filter(row=>row.league===state.league)
 const secs=runs.reduce((sum,row)=>sum+row.seconds,0)
 const profit=runs.reduce((sum,row)=>sum+row.loot-row.cost,0)
 const activeView='<div class="stack"><div class="row spread"><div><span class="muted">'+e(active?.zone||state.zone||'Ожидание карты')+'</span><div class="clock" data-live="timer">'+duration(elapsed(active))+'</div></div>'+tag(active?(active.enteredAt?'Забег идёт':'На паузе'):'Ожидание')+'</div>'+(active?'<div class="row">'+btn('Завершить','end-run',true)+'<span class="muted">Смертей: '+e(active.deaths)+'</span></div>':'')+'</div>'
 if(mode==='panel')return activeView
 return '<div class="grid two">'+card('Текущий забег',activeView+'<div class="stack settings-foot">'+(active?form('run-loot',field('Добыча, Divine','loot',active.loot,'type="number" min="0" step="any" required')+
 field('Расходы, Divine','cost',active.cost,'type="number" min="0" step="any" required')+field('Стратегия','strategy',active.strategy,'maxlength="80"'),'Сохранить расчёт'):
 form('run-start',field('Карта','zone',state.zone,'required maxlength="100"')+field('Стратегия','strategy','','maxlength="80"')+
 field('Расходы, Divine','cost','0','type="number" min="0" step="any" required'),'Начать забег'))+
 (active?form('run-items',area('Добавить лут по курсу · предмет; количество','loot','','required placeholder="Exalted Orb; 15"'),'Оценить добычу'):'')+'</div>')
 +card('Результат · '+state.league,'<div class="tag-list">'+[runs.length+' забегов','Среднее '+duration(runs.length?secs/runs.length:0),decimal(profit)+' Divine прибыли',decimal(secs?profit*3600/secs:0)+' Divine/ч'].map(tag).join('')+'</div>'+
 listing([...new Set(runs.map(run=>run.strategy||'Без стратегии'))].map(strategy=>{
   const group=runs.filter(run=>(run.strategy||'Без стратегии')===strategy)
   return listRow(strategy,group.length+' забегов · '+decimal(group.reduce((sum,run)=>sum+run.loot-run.cost,0))+' Divine')
 }),'Пока нет завершённых забегов.')+
 '<h3>Последние забеги</h3>'+listing(runs.slice(0,35).map(run=>listRow(run.zone,duration(run.seconds)+' · '+decimal(run.loot-run.cost)+' Divine · '+date(run.end),actionValue('Исправить','edit-run',run.id))),'История пуста.'))+'</div>'
}
let editRun=''
function runEdit(){
 const run=state.runs.find(row=>row.id===editRun)
 return run?card('Правка · '+run.zone,form('run-edit',field('Стратегия','strategy',run.strategy,'maxlength="80"')+
 field('Лут, Divine','loot',run.loot,'type="number" min="0" step="any" required')+
 field('Расходы, Divine','cost',run.cost,'type="number" min="0" step="any" required'),'Сохранить')):''
}
function tradesView(){
 const statuses={new:'Новая',waiting:'В очереди',done:'Завершена',dismissed:'Закрыта'}
 const sorted=[...state.trades].sort((a,b)=>Number(['done','dismissed'].includes(a.status))-Number(['done','dismissed'].includes(b.status)))
 const visible=mode==='panel'?sorted.filter(row=>['new','waiting'].includes(row.status)).slice(0,12):sorted.slice(0,70)
 const queue=listing(visible.map(row=>'<div class="entry stack"><div class="row spread"><strong>'+e(row.item)+'</strong>'+tag(statuses[row.status])+'</div><small>'+
 e([row.player,row.price,row.league,row.tab?(row.tab+' · '+row.x+':'+row.y):'',date(row.time)].filter(Boolean).join(' · '))+'</small><div class="row">'+
 actionValue('Копировать ответ','trade-reply',row.id)+actionValue('В очередь','trade-queue',row.id)+actionValue('Готово','trade-done',row.id)+actionValue('Закрыть','trade-dismiss',row.id)+'</div></div>'),'Новых запросов пока нет.')
 if(mode==='panel')return queue
 return '<div class="grid two">'+card('Покупатели',queue)+card('Шаблон ответа',form('reply-template',field('Текст · {player}, {item}, {price}','text',state.reply||'@{player} Hi! One moment, please.','required maxlength="250"'),'Сохранить')+
 '<p class="muted">Ответ копируется в буфер. Вставьте его в игровой чат.</p>')+'</div>'
}
let regexResult=''
function stashView(){
 const snapshots=state.snapshots.filter(row=>row.league===state.league)
 return '<div class="grid two">'+card('Поисковые строки','<div class="stack">'+form('regex',field('Имя пресета','name','','maxlength="60"')+
 area('Один фрагмент на строку · ! исключает','terms','','required placeholder="maximum life&#10;!reflect"'),'Собрать строку')+
 (regexResult?'<code class="mono">'+e(regexResult)+'</code>'+btn('Скопировать последнюю','copy-regex'):'')+
 listing(state.queries.map(row=>listRow(row.name,row.regex,'<div class="row">'+actionValue('Копировать','copy-query',row.id)+actionValue('Удалить','delete-query',row.id)+'</div>')),'Сохранённых строк пока нет.')+'</div>')
 +card('Снимок тайника',form('snapshot',field('Вкладка','name','','required maxlength="90"')+
 area('Список · предмет; количество','contents','','required placeholder="Divine Orb; 4&#10;Exalted Orb; 100"'),'Сохранить снимок')+
 '<p class="muted">Оценка использует курс выбранной лиги. Предметы без курса перечисляются отдельно.</p>'+
 listing(snapshots.slice(0,30).map((row,index)=>{
   const previous=snapshots.slice(index+1).find(candidate=>candidate.name===row.name)
   return listRow(row.name,decimal(row.total)+' Divine'+(previous?' · Δ '+decimal(row.total-previous.total):'')+' · '+date(row.time)+(row.unknown.length?' · Без курса: '+row.unknown.join(', '):''),actionValue('Удалить','delete-snapshot',row.id))
 }),'Снимков в этой лиге пока нет.'))+'</div>'
}
function buildView(){
 const baseline=parseItem(state.gear), after=comparison
 const attributes=['Physical Damage','Elemental Damage','Attacks per Second','Armour','Evasion Rating','Energy Shield']
 return '<div class="grid two">'+card('Path of Building 2','<div class="stack">'+form('pob',area('Код экспорта или XML','code','','required spellcheck="false"'),'Импортировать')+
 (state.build?'<p>'+tag(state.build.character||'Билд')+' '+tag(state.build.gems.length+' камней')+' '+tag(state.build.items.length+' предметов')+'</p>':'')+
 listing(state.checklist.map(row=>entry('<label><input type="checkbox" data-build-check="'+e(row.id)+'" '+(row.done?'checked':'')+'> '+e(row.name)+'</label>'+(row.level?'<small>Требуемый уровень '+row.level+'</small>':''),actionValue('Удалить','delete-checklist',row.id))),'Добавьте камни или импортируйте билд.')+
 form('add-checklist','<div class="formrow">'+field('Камень или предмет','name','','required maxlength="110"')+field('Уровень','level','','type="number" min="1" max="100"')+'</div>','Добавить в список')+
 form('character-level',field('Уровень персонажа','level',state.characterLevel||1,'type="number" min="1" max="100" required'),'Сохранить уровень')+
 listing(state.checklist.filter(row=>!row.done&&row.level&&row.level<=(state.characterLevel||1)).map(row=>listRow(row.name,'Уже доступен')),'Новых предметов по уровню нет.')+'</div>')
 +card('Сравнение экипировки','<div class="stack">'+form('gear',area('Текущий предмет','gear',state.gear,'spellcheck="false"')+
 area('Новый предмет','next',comparison?.raw||'','required spellcheck="false"'),'Сравнить')+
 (after&&baseline?'<div class="table-wrap"><table><thead><tr><th>Параметр</th><th>'+e(baseline.base)+'</th><th>'+e(after.base)+'</th></tr></thead><tbody>'+
 [...attributes.filter(key=>baseline.fields[key]||after.fields[key]).map(key=>[key,baseline.fields[key]||'—',after.fields[key]||'—']),['pDPS',decimal(baseline.pdps),decimal(after.pdps)],['eDPS',decimal(baseline.edps),decimal(after.edps)]].map(row=>'<tr>'+row.map(value=>'<td>'+e(value)+'</td>').join('')+'</tr>').join('')+
 '</tbody></table></div><details><summary>Сравнить моды</summary>'+listing(after.mods.map(mod=>listRow(mod.text,baseline.mods.some(old=>old.text===mod.text)?'Есть у текущего предмета':'Отличается')),'У нового предмета модов нет.')+'</details>':'')+
 listing((state.build?.items||[]).map((text,index)=>listRow(text.split(/\r?\n/).slice(0,3).join(' · '),'Из импорта',actionValue('В сравнение','use-pob-item',index))),'Импортированных предметов пока нет.')+'</div>')+'</div>'
}
function poolTable(){
 if(!craftPool)return ''
 if(!craftPool.base)return listing((craftPool.suggestions||[]).map(name=>listRow(name,'',actionValue('Открыть','craft-base',name))),'База не найдена.')
 const mods=(craftPool.mods||[]).filter(mod=>mod.level<=craftItemLevel && (mod.text+' '+mod.group+' '+mod.name).toLowerCase().includes(affixQuery.toLowerCase()))
 return '<div class="tag-list">'+[craftPool.base.name,craftPool.base.item_class,'Drop level '+craftPool.base.drop_level].map(tag).join('')+'</div>'+
 (craftPool.implicit?.length?'<p class="muted">'+e(craftPool.implicit.join(' · '))+'</p>':'')+
 '<div class="formrow">'+field('Поиск по аффиксам','affix-filter',affixQuery,'placeholder="maximum life"')+
 field('Уровень предмета','craft-level',craftItemLevel,'type="number" min="1" max="100"')+'</div>'+
 '<div id="pool-rows">'+poolRows(mods)+'</div><small>RePoE · '+date(craftPool.updated)+'</small>'
}
function poolRows(mods){
 return mods.length?'<div class="table-wrap"><table><thead><tr><th>Аффикс</th><th>Группа</th><th>Мин. iLvl</th></tr></thead><tbody>'+
 mods.map(mod=>'<tr><td><strong>'+e(mod.text)+'</strong><br><small>'+e(mod.side)+' · '+e(mod.name)+'</small></td><td>'+e(mod.group)+'</td><td class="num">'+e(mod.level)+'</td></tr>').join('')+'</tbody></table></div>':
 empty('Нет аффиксов по этим условиям.')
}
async function loadPool(base){
 if(!base)throw Error('Укажите название базы.')
 craftBase=base;craftPool=null;busy='craft';render()
 try {
   craftPool=await api('craft?'+new URLSearchParams({base}))
   if(!craftItemLevel)craftItemLevel=Number(item?.fields['Item Level'])||100
 }catch(error){notify('RePoE: '+error.message)}
 finally{busy='';render()}
}
function craftView(){
 return '<div class="grid two">'+card('Проверка базы','<div class="stack">'+itemInput('Текст базы')+itemCard()+
 (item?listing(craft.map(row=>{
   const blocked=item.flags.some(flag=>/^(corrupted|mirrored|unmodifiable)$/i.test(flag))
   const likely=!blocked&&row.rarity.includes(item.rarity)&&!/Gem|Stackable Currency|Fragment|Token/i.test(item.itemClass)
   return listRow(row.name,row.text,tag(likely?'Проверьте условия':'Ограничено'))
 }),'Данные недоступны.'):'')+
 '<p class="muted">Чек-лист проверяет редкость и состояние базы. Свободные слоты и особые ограничения сверяйте в игре.</p><div class="row">'+
 (item?btn('Пул этой базы','craft-current',false,busy?'disabled':''):'')+external('Базы и пулы модов · PoE2DB','https://poe2db.tw/us/')+external('Справочник · PoE2 Wiki','https://www.poe2wiki.net/wiki/Crafting')+'</div></div>')
 +card('План крафта',form('craft-note',field('Название','title','','required maxlength="90"')+
 area('Шаги','text','','required maxlength="3000"'),'Добавить план')+
 listing(state.craftNotes.map(row=>entry('<strong>'+e(row.title)+'</strong><small class="mono">'+e(row.text)+'</small>',actionValue('Удалить','delete-craft',row.id))), 'Сохранённых планов пока нет.'))+card('Пул аффиксов','<div class="stack">'+form('craft-search',field('Поиск по базам','base',craftBase,'required maxlength="150"'),busy==='craft'?'Загрузка…':'Найти')+poolTable()+'</div>')+'</div>'
}
function notesView(){
 return '<div class="grid two">'+card('Лут-фильтр','<div class="stack">'+form('filter',field('Имя файла','name',state.filterName,'required maxlength="80" placeholder="MyFilter.filter"')+
 area('Текст .filter','text',state.filterBody,'spellcheck="false" maxlength="500000" required'),'Сохранить')+
 '<label class="field">Загрузить файл<input type="file" name="filter-file" accept=".filter,text/plain"></label>'+
 '<div class="row">'+btn('Скачать .filter','download-filter',false,state.filterBody?'':'disabled')+external('Открыть FilterBlade','https://www.filterblade.xyz/')+'</div></div>')
 +card('Заметки и чек-листы',form('note',field('Заголовок','title','','required maxlength="100"')+
 area('Заметка или одна задача','text','','maxlength="5000"')+'<label><input name="pin" type="checkbox"> Закрепить в игровом HUD</label>','Добавить')+
 listing(state.notes.map(row=>entry('<label><input type="checkbox" data-note-check="'+e(row.id)+'" '+(row.done?'checked':'')+'> '+e(row.title)+'</label><small class="mono">'+e(row.text)+'</small>',
 '<div class="row">'+actionValue(row.pin?'Открепить':'Закрепить','pin-note',row.id)+actionValue('Удалить','delete-note',row.id)+'</div>')),'Заметок пока нет.'))+'</div>'
}
const corners=[['top-right','Правый верхний'],['top-left','Левый верхний'],['bottom-right','Правый нижний'],['bottom-left','Левый нижний']]
function settingsView(){
 const switches=modules.map(([key,,label])=>'<label class="module-toggle"><input type="checkbox" name="'+key+'" '+(enabled(key)?'checked':'')+'> '+e(label)+'</label>').join('')
 return '<div class="grid two">'+card('Модули',form('modules','<p class="muted">Выберите модули для меню, хоткеев и оверлея. История и настройки сохраняются.</p><div class="module-toggles">'+switches+'</div>','Применить'))+card('Игра и лига','<div class="stack">'+form('settings',field('Client.txt','path',state.path,'placeholder="C:\\…\\Path of Exile 2\\logs\\Client.txt" maxlength="2000"')+
 (bridge?btn('Выбрать Client.txt','choose-log'):'')+
 select('Интерфейс','language',[['ru','Русский'],['en','English']],state.language)+field('Лига','league',state.league,'required list="league-options" maxlength="100"')+
 '<datalist id="league-options">'+[...new Set(['Standard','Hardcore',...leagueList])].map(league=>'<option value="'+e(league)+'">').join('')+'</datalist>','Применить')+
 '<p class="muted" data-live="log">'+e(logStatus||'Ожидание Client.txt')+'</p></div>')
 +card('Игровые панели','<div class="stack">'+form('overlay','<label><input type="checkbox" name="pinned" '+(state.pinned?'checked':'')+'> Закрепить HUD поверх игры</label>'+
 '<div class="formrow">'+select('Угол HUD','corner',corners,state.corner)+select('Открывать карточки','anchor',[['cursor','У курсора'],...corners],state.anchor)+'</div>'+
 '<div class="formrow">'+field('Масштаб HUD','scale',state.scale,'type="number" step=".05" min=".75" max="1.35" required')+
 field('Непрозрачность HUD','opacity',state.opacity,'type="number" step=".01" min=".3" max="1" required')+'</div>'+
 '<div class="formrow">'+Object.entries(state.hotkeys).filter(([key])=>enabled(key)).map(([key,value])=>field(intro[key][0],key,value,'maxlength="40"')).join('')+'</div>','Применить')+
 (bridge?'<div class="row">'+(enabled('item')?btn('Пример игровой панели','preview'):'')+btn('Разместить HUD','position-hud')+'</div>':'')+
 '<small>Наведите курсор на предмет и нажмите хоткей оценки. Esc закрывает карточку. Пустой хоткей отключает действие.</small></div>')+'</div>'
}
const screens={home,item:itemView,rates:ratesView,maps:mapsView,campaign:campaignView,runs:()=>runsView()+runEdit(),trades:tradesView,stash:stashView,build:buildView,craft:craftView,notes:notesView,settings:settingsView}
function render(){
 if(mode==='hud')return
 document.documentElement.lang=state.language
 const active=screens[view]||screens.home
 if(mode==='panel'){
   app.innerHTML='<main class="overlay-card" aria-label="'+e(intro[view]?.[0]||'Оверлей')+'"><div class="overlay-sheet"><div class="row spread"><span class="eyebrow">'+e(intro[view]?.[0]||'PoE 2')+'</span>'+btn('×','close',false,'aria-label="Закрыть"')+'</div>'+active()+'</div></main>'
   if(state.language==='en')translateTree(app)
   panelObserver?.disconnect()
   const frame=app.querySelector('.overlay-card')
   const sheet=frame.firstElementChild
   const fit=()=>bridge?.size(sheet.getBoundingClientRect().height+42)
   panelObserver=new ResizeObserver(fit)
   panelObserver.observe(sheet)
   fit()
   return
 }
 const menu=nav.filter(([key])=>enabled(key)).map(([key,icon,label])=>'<button data-action="nav-'+key+'" '+(view===key?'aria-current="page"':'')+'><span class="icon" aria-hidden="true">'+icon+'</span>'+label+'</button>').join('')
 const title=intro[view]
 app.innerHTML='<div class="layout"><aside class="sidebar"><div class="brand"><img src="icon.png" alt=""><div><strong>All-in-One</strong><small>Path of Exile 2</small></div></div><nav class="nav" aria-label="Модули">'+menu+
 '</nav><div class="side-foot">'+btn('⚙ Настройки','nav-settings')+'</div></aside><main class="main"><div class="top"><div><strong>'+e(state.league)+'</strong> <span>· EN client</span></div>'+
 '<small data-live="top">'+e(state.zone||'Зона неизвестна')+'</small></div>'+(title?heading(...title):'')+active()+'</main></div>'
 if(state.language==='en')translateTree(app)
}

function setItem(text){
 const next=parseItem(text)
 copied=text
 item=next
 itemRevision++
 tradeOptions={sameBase:true}
 selected=next&&stats?suggestTradeStats(next,matchStats(next,stats)):{}
 if(next && view==='item' && !stats)void getStats()
 listings=null
 tradeError=''
 if(!item&&mode==='main')notify('Нужен английский текст предмета из PoE 2.')
}
async function getStats(){
 if(stats||catalogRequest)return catalogRequest
 catalogError=''
 catalogRequest=api('trade/stats').then(data=>{
  stats=data.result||[]
  if(item)selected=suggestTradeStats(item,matchStats(item,stats))
 }).catch(error=>{catalogError='Справочник Trade: '+error.message}).finally(()=>{
  catalogRequest=null
  if(view==='item')render()
 })
 return catalogRequest
}
function updateTradeFilters(){
 itemRevision++
 listings=null
 tradeError=''
 app.querySelector('[data-trade-result]')?.remove()
}
function pushItem(kind){
 if(!item)return
 const row={name:item.name,time:Date.now(),text:copied,id:id()}
 if(mode==='panel'){readChannel.postMessage({type:kind,row});return}
 addItemRow(kind,row)
}
function addItemRow(kind,row){
 if(!['history','favorites'].includes(kind))return
 state[kind]=[row,...state[kind].filter(old=>old.text!==row.text)].slice(0,kind==='history'?100:80)
 store()
}
async function autoSearch(){
 if(!pendingAutoSearch||view!=='item'||!item||busy)return
 const revision=itemRevision
 if(item.rarity==='Rare'&&!stats)await getStats()
 if(revision!==itemRevision||!pendingAutoSearch||view!=='item'||busy)return
 pendingAutoSearch=false
 await findListings()
}
async function findListings(){
 if(!item||busy)return
 const league=tradeLeague||state.league
 const modifiers=Object.values(selected)
 const search=tradeQuery(item,modifiers,{...tradeOptions,status:tradeOptions.offline?'any':'online'})
 if(tradeOptions.sameBase===false&&!modifiers.length&&!tradeOptions.weaponDps)throw Error('Для поиска по разным базам выберите моды или DPS.')
 const broad=item.rarity==='Rare'&&!modifiers.length&&!tradeOptions.weaponDps
 busy='trade';updateTradeFilters();const revision=itemRevision;render()
 try{
  const response=await api('trade','POST',{league,query:search})
  if(revision!==itemRevision||league!==(tradeLeague||state.league))return
  listings={...response,league,broad,time:Date.now()}
  pushItem('history')
 }catch(error){if(revision===itemRevision)tradeError='Trade недоступен: '+error.message}
 finally {busy='';if(view==='item')render();void autoSearch()}
}
async function refreshRates(){
 busy='rates';render()
 try{
   const league=state.league, type=rateType
   const data=await api('rates?'+new URLSearchParams({league,type}))
   const rates=parseRates({...data,kind:type})
   if(!rates.length)throw Error('В источнике нет данных для этой лиги и категории.')
   const rows=rates.map(row=>({...row,league}))
   mergeRates(league,type,rows)
   if(mode==='panel')readChannel.postMessage({type:'merge-rates',league,category:type,rows})
   else store()
 }catch(error){notify('Курсы: '+error.message)}
 finally {busy='';render()}
}
function mergeRates(league,type,rates){
 state.rates=[...state.rates.filter(row=>row.type!==type||row.league!==league),...rates].slice(-1500)
}
function toggleRate(key){
 state.rateFavorites=state.rateFavorites.includes(key)?state.rateFavorites.filter(value=>value!==key):[...state.rateFavorites,key]
 if(mode==='panel')readChannel.postMessage({type:'toggle-rate',key})
 else store()
}
function setTradeStatus(key,status){
 const row=state.trades.find(row=>row.id===key)
 if(!row)return
 row.status=status
 if(mode==='panel')readChannel.postMessage({type:'trade-status',key,status})
 else store()
}
function download(name,text,type){
 const url=URL.createObjectURL(new Blob([text],{type}))
 const a=Object.assign(document.createElement('a'),{href:url,download:name})
 a.click()
 setTimeout(()=>URL.revokeObjectURL(url),30000)
}
function removeFrom(key,row){state[key]=state[key].filter(item=>item.id!==row)}
function toggleProgress(key,done){
 if(mode==='panel'){readChannel.postMessage({type:'progress',key,done});return}
 state.progress={...state.progress,[state.character]:{...state.progress[state.character],[key]:done}}
 store()
}
function endRun(){
 if(mode==='panel'){readChannel.postMessage({type:'finish-run'});return}
 finishRun();store();render()
}
const actions={
 'parse-item':()=>{setItem(app.querySelector('[name=item-text]')?.value||'');render()},
 'paste-item':async()=>{setItem(await readClipboard());render()},
 'get-stats':()=>{void getStats();render()},
 'suggest-stats':()=>{selected=suggestTradeStats(item,matchStats(item,stats));updateTradeFilters();render()},
 'reset-stats':()=>{selected={};updateTradeFilters();render()},
 'trade-search':findListings,
 'favorite-item':()=>{pushItem('favorites');render();notify('Предмет сохранён')},
 'history-item':key=>{const row=[...state.favorites,...state.history].find(row=>row.id===key);if(row){setItem(row.text);render()}},
 'remove-favorite':key=>{removeFrom('favorites',key);store();render()},
 'remove-rule':key=>{state.profiles[state.profile].splice(Number(key),1);store();render()},
 'refresh-rates':refreshRates,
 'toggle-rate':key=>{
   toggleRate(key);render()
 },
 'end-run':endRun,
 'edit-run':key=>{editRun=key;render();app.querySelector('[data-form=run-edit]')?.scrollIntoView({block:'nearest'})},
 'trade-reply':key=>{
  const row=state.trades.find(row=>row.id===key)
  if(row)return copy((state.reply||'@{player} Hi! One moment, please.').replace(/\{(player|item|price)\}/g,(_,key)=>row[key]))
 },
 'copy-regex':()=>copy(regexResult),
 'copy-query':key=>{const row=state.queries.find(row=>row.id===key);if(row)return copy(row.regex)},
 'use-pob-item':key=>{
   const raw=(state.build?.items||[])[Number(key)]
   if(raw){state.gear=raw;store();render();if(!parseItem(raw))notify('PoB не содержит полного игрового формата. Можно вставить копию из клиента.')}
 },
 'pin-note':key=>{const row=state.notes.find(row=>row.id===key);if(row){row.pin=!row.pin;store();render();tick()}},
 'download-filter':()=>download((state.filterName||'MyFilter').replace(/[^a-z0-9а-яё_. -]/gi,'_').replace(/(?:\.filter)?$/i,'.filter'),state.filterBody,'text/plain;charset=utf-8'),
 'choose-log':async()=>{const path=await bridge?.chooseLog();if(path)app.querySelector('[name=path]').value=path},
 'preview':()=>bridge?.preview('item'),
 'preview-campaign':()=>bridge?.preview('campaign'),
 'position-hud':()=>bridge?.editHUD(true),
 'finish-hud':()=>bridge?.editHUD(false),
 'external':(_,node)=>openLink(node.dataset.url),
 'craft-base':loadPool,
 'craft-current':()=>{craftItemLevel=Number(item?.fields['Item Level'])||100;return loadPool(item?.base)},
 'close':()=>bridge?.hide()
}
for(const [action,status] of Object.entries({'trade-queue':'waiting','trade-done':'done','trade-dismiss':'dismissed'})){
 actions[action]=key=>{setTradeStatus(key,status);render()}
}
for(const [action,key] of Object.entries({'delete-query':'queries','delete-snapshot':'snapshots','delete-checklist':'checklist','delete-craft':'craftNotes','delete-note':'notes'})){
 actions[action]=row=>{removeFrom(key,row);store();render()}
}
const text=(data,key)=>String(data.get(key)||'').trim()
function requireText(data,key){
 const value=text(data,key)
 if(!value)throw Error('Заполните обязательные поля.')
 return value
}
const forms={
 modules:async data=>{
  state.modules=Object.fromEntries(modules.map(([key])=>[key,data.has(key)]))
  if(!enabled('runs')){
    pendingInstance=null
    if(state.active?.enteredAt){
      state.active.seconds=elapsed(state.active)
      state.active.enteredAt=null
    }
  }
  await store()
  await saveSettings(false)
  render()
  tick()
  return false
 },
 settings:async data=>{
  const league=requireText(data,'league')
  if(league!==state.league)finishRun()
  tradeLeague=''
  const path=text(data,'path')
  if(path!==state.path)state.lastLoggedZone=null
  state.league=league;state.path=path;state.language=text(data,'language')
  listings=null;tradeError=''
  await saveSettings()
  notify('Параметры игры обновлены')
 },
 overlay:async data=>{
  state.pinned=data.has('pinned');state.opacity=Number(data.get('opacity'));state.scale=Number(data.get('scale'))
  state.corner=text(data,'corner');state.anchor=text(data,'anchor')
  for(const key of Object.keys(state.hotkeys))if(data.has(key))state.hotkeys[key]=text(data,key)
  await saveSettings()
 },
 'profile-select':data=>{state.profile=requireText(data,'name')},
 'new-profile':data=>{
   const name=requireText(data,'name')
   if(!Object.hasOwn(state.profiles,name))state.profiles={...state.profiles,[name]:structuredClone(defaultRules)}
   state.profile=name
 },
 rule:data=>{
   const pattern=requireText(data,'pattern')
   const parts=pattern.split('&&').map(term=>term.trim())
   if(parts.some(term=>!term))throw Error('Укажите выражение с обеих сторон &&.')
   for(const part of parts)new RegExp(part,'i')
   state.profiles[state.profile].push({pattern,level:text(data,'level'),reason:text(data,'reason')})
 },
 convert:data=>{
   const key=requireText(data,'currency').toLowerCase()
   const rate=allRates().find(row=>row.id.toLowerCase()===key||row.name.toLowerCase()===key)
   if(!rate)throw Error('Обновите курсы или проверьте название валюты.')
   const quantity=Number(data.get('quantity'))
   app.querySelector('#converted').textContent=(rate.divine==null?'—':decimal(quantity*rate.divine))+' Divine · '+(rate.chaos==null?'—':decimal(quantity*rate.chaos))+' Chaos'
   return false
 },
 character:data=>{state.character=requireText(data,'name')},
 'manual-zone':data=>{state.zone=requireText(data,'zone')},
 'guide-filter':data=>{activeRoute=text(data,'act');guideQuery=text(data,'query')},
 route:data=>{state.routeCustom.push({id:id(),act:requireText(data,'act'),zone:requireText(data,'zone'),goal:requireText(data,'goal'),reward:text(data,'reward')})},
 'run-start':data=>{if(!state.active)startRun(requireText(data,'zone'),text(data,'strategy'),Number(data.get('cost')))},
 'run-loot':data=>{
   state.lastStrategy=text(data,'strategy')
   if(state.active)Object.assign(state.active,{loot:Number(data.get('loot')),cost:Number(data.get('cost')),strategy:state.lastStrategy})
 },
 'run-items':data=>{
   const result=inventoryValue(inventory(requireText(data,'loot')),allRates())
   if(result.unknown.length)throw Error('Нет курса для: '+result.unknown.join(', '))
   if(state.active)state.active.loot+=result.total
 },
 'run-edit':data=>{
   const run=state.runs.find(row=>row.id===editRun)
   if(run)Object.assign(run,{loot:Number(data.get('loot')),cost:Number(data.get('cost')),strategy:text(data,'strategy')})
   editRun=''
 },
 'reply-template':data=>{state.reply=requireText(data,'text')},
 regex:data=>{
   regexResult=regexFor(requireText(data,'terms').split(/\r?\n/).map(line=>line.trim()).filter(Boolean))
   if(!regexResult)throw Error('Добавьте текст для поиска.')
   if(text(data,'name'))state.queries.unshift({id:id(),name:text(data,'name'),regex:regexResult})
 },
 snapshot:data=>{
   const name=requireText(data,'name')
   const result=inventoryValue(inventory(requireText(data,'contents')),allRates())
   state.snapshots.unshift({...result,id:id(),name,league:state.league,time:Date.now()})
 },
 pob:async data=>{
   const build=await parsePob(requireText(data,'code'))
   state.build=build
   for(const gem of build.gems)if(!state.checklist.some(row=>row.name===gem))state.checklist.push({id:id(),name:gem,done:false,level:0})
 },
 'add-checklist':data=>{state.checklist.push({id:id(),name:requireText(data,'name'),level:Number(data.get('level')),done:false})},
 'character-level':data=>{state.characterLevel=Number(data.get('level'))},
 gear:data=>{
   const current=requireText(data,'gear'), raw=requireText(data,'next'), candidate=parseItem(raw)
   if(!parseItem(current)||!candidate)throw Error('Оба предмета должны быть в формате английского клиента.')
   state.gear=current
   comparison={...candidate,raw}
 },
 'craft-search':async data=>{craftItemLevel=0;await loadPool(requireText(data,'base'));return false},
 'craft-note':data=>{state.craftNotes.unshift({id:id(),title:requireText(data,'title'),text:requireText(data,'text')})},
 filter:data=>{state.filterName=requireText(data,'name');state.filterBody=requireText(data,'text')},
 note:data=>{state.notes.unshift({id:id(),title:requireText(data,'title'),text:text(data,'text'),pin:data.has('pin'),done:false})}
}
app.addEventListener('submit',async event=>{
 event.preventDefault()
 const handler=forms[event.target.dataset.form]
 if(!handler || mode!=='main')return
 try {
   const result=await handler(new FormData(event.target))
   if(result!==false){store();render();tick()}
 }catch(error){notify(error.message)}
})
app.addEventListener('click',async event=>{
 const node=event.target.closest('[data-action]')
 if(!node)return
 const action=node.dataset.action
 if(action.startsWith('nav-')){navigate(action.slice(4));return}
 try{await actions[action]?.(node.dataset.id,node)}
 catch(error){notify(error.message)}
})
function rateTableRefresh(){
 const container=app.querySelector('#rate-table')
 if(container)container.innerHTML=rateTable(allRates().filter(row=>row.type===rateType&&(!rateFavoritesOnly||state.rateFavorites.includes(row.id))&&(row.name+' '+row.id).toLowerCase().includes(rateFilter.toLowerCase())))
 if(container && state.language==='en')translateTree(container)
}
app.addEventListener('input',event=>{
 const element=event.target
 if(element.name==='affix-filter' || element.name==='craft-level'){
   if(element.name==='affix-filter')affixQuery=element.value
   else craftItemLevel=Number(element.value)||100
   const container=app.querySelector('#pool-rows')
   if(container&&craftPool)container.innerHTML=poolRows((craftPool.mods||[]).filter(mod=>mod.level<=craftItemLevel&&(mod.text+' '+mod.group+' '+mod.name).toLowerCase().includes(affixQuery.toLowerCase())))
   if(container&&state.language==='en')translateTree(container)
 }
 if(element.name==='rate-filter'){rateFilter=element.value;rateTableRefresh()}
 const bound=element.name?.match(/^(min|max)-(\d+)$/)
 if(bound){
   const [,key,index]=bound
   const current=selected[index]||matchStats(item,stats)[index]
   if(!current?.id)return
   selected[index]={...current,...(!selected[index]?{min:'',max:''}:{}),[key]:element.value}
   app.querySelector('[data-stat="'+index+'"]').checked=true
   updateTradeFilters()
 }
})
app.addEventListener('change',async event=>{
 const element=event.target
 if(element.name==='rate-type'){rateType=element.value;render();return}
 if(element.name==='rate-favorites-only'){rateFavoritesOnly=element.checked;rateTableRefresh();return}
 if(element.name==='trade-league'){tradeLeague=element.value;updateTradeFilters();return}
 if(element.dataset.tradeOption){tradeOptions[element.dataset.tradeOption]=element.checked;updateTradeFilters();return}
 if(element.dataset.stat!==undefined){
   const index=Number(element.dataset.stat)
   if(element.checked){
     const mod=matchStats(item,stats)[index]
     selected[index]={...mod,min:app.querySelector('[name=min-'+index+']')?.value||'',max:app.querySelector('[name=max-'+index+']')?.value||''}
   }else delete selected[index]
   updateTradeFilters();return
 }
 if(element.dataset.progress){toggleProgress(element.dataset.progress,element.checked);if(mode==='main')render();return}
 if(element.name==='filter-file'){
   const file=element.files[0]
   if(!file)return
   if(file.size>500000){notify('Файл больше 500 КБ.');return}
   try{
     app.querySelector('[name=name]').value=file.name
     app.querySelector('[name=text]').value=await file.text()
   }catch(error){notify(error.message)}
   return
 }
 const key=element.dataset.buildCheck||element.dataset.noteCheck
 if(key){
   const row=(element.dataset.buildCheck?state.checklist:state.notes).find(row=>row.id===key)
   if(row){row.done=element.checked;store();tick()}
 }
})
function updateZone(event){
 const instance=pendingInstance && Math.abs(event.time-pendingInstance.time)<18000?pendingInstance:null
 pendingInstance=null
 const run=state.active
 const isMap=instance&&/^(map|endgame|atlas)[_a-z0-9]/i.test(instance.area)&&instance.level>=60
 const key=isMap?instance.area+':'+instance.seed:''
 const same=run&&(key?run.key===key:run.zone===event.name&&(!run.enteredAt||!instance))
 state.zone=event.name
 if(run&&same){if(!run.enteredAt)run.enteredAt=event.time;return}
 if(run&&run.enteredAt){
   run.seconds+=Math.max(0,(event.time-run.enteredAt)/1000)
   run.enteredAt=null
 }
 if(isMap){
   if(run)finishRun(event.time)
   startRun(event.name,state.lastStrategy||'',0,event.time,key)
 }
}
async function pollEvents(){
 if(eventBusy)return
 eventBusy=true
 try{
   const event=await api('events')
   let modified=false
   let rerender=false
   logError=event.logError
   logStatus=state.path?(logError?'Журнал: '+logError:'Client.txt подключён'):'Client.txt ещё не подключён'
   for(const line of event.lines||[]){
     if(line.id<=lastLine)continue
     lastLine=line.id
     const parsed=parseLog(line.text)
     if(!parsed)continue
     if(parsed.type==='instance'){if(enabled('runs'))pendingInstance=parsed;continue}
     if(parsed.type==='zone'){state.lastLoggedZone={name:parsed.name,time:parsed.time};if(enabled('runs'))updateZone(parsed);else state.zone=parsed.name;rerender=rerender||['runs','campaign'].includes(view);modified=true}
     if(parsed.type==='death'&&enabled('runs')&&state.active?.enteredAt){state.active.deaths++;modified=true}
     if(parsed.type==='trade'&&enabled('trades')){
       if(!state.trades.some(row=>row.player===parsed.player&&row.message===parsed.message&&Math.abs(parsed.time-row.time)<10000)){
         state.trades=[{...parsed,id:id(),status:'new'},...state.trades].slice(0,250)
         modified=true;rerender=rerender||view==='trades'
         if(view==='trades')notify('Запрос от '+parsed.player)
       }
     }
   }
   if(modified)store()
   if(rerender&& !app.contains(document.activeElement))render()
   else if(rerender && document.activeElement?.matches('button,input[type=checkbox]'))render()
   else if(rerender&&view==='campaign'){
     const content=document.createElement('template')
     content.innerHTML=campaignView()
     const summary=content.content.querySelector('[data-campaign-summary]')
     if(state.language==='en')translateTree(summary)
     app.querySelector('[data-campaign-summary]')?.replaceWith(summary)
   }
   lastPollError=''
 }catch(error){
   if(error.message!==lastPollError){lastPollError=error.message;notify('Локальная служба: '+error.message)}
 }finally {eventBusy=false}
}
function tick(){
 for(const [key,value] of Object.entries({timer:duration(elapsed(state.active)),log:logStatus,tracking:trackingStatus(),top:state.zone||'Зона неизвестна'})){
   for(const node of app.querySelectorAll('[data-live='+key+']'))if(value)node.textContent=local(value)
 }
 if(mode==='main'){
   const note=enabled('notes')?state.notes.find(row=>row.pin&&!row.done):null
   const run=enabled('runs')?state.active:null
   bridge?.hud({time:enabled('runs')?duration(elapsed(run)):'',zone:state.zone||run?.zone||local('Ожидание зоны'),
    goal:note?.title||(enabled('campaign')?campaignGoal():'')||'',language:state.language,status:run?local(run.enteredAt?'Забег':'Пауза'):'PoE 2'})
 }
}
readChannel.onmessage=event=>{
 const message=event.data
 if(mode==='main'){
   if(enabled('item')&&(message.type==='history'||message.type==='favorites'))addItemRow(message.type,message.row)
   if(enabled('runs')&&message.type==='finish-run')endRun()
   if(enabled('rates')&&message.type==='merge-rates' && Array.isArray(message.rows)){mergeRates(message.league,message.category,message.rows);store();if(view==='rates')render()}
   if(enabled('rates')&&message.type==='toggle-rate'){toggleRate(message.key);if(view==='rates')render()}
   if(enabled('trades')&&message.type==='trade-status'){setTradeStatus(message.key,message.status);if(view==='trades')render()}
   if(enabled('campaign')&&message.type==='progress'){toggleProgress(message.key,message.done);if(view==='campaign')render()}
 }else if(mode==='panel'&&message.type==='state'){
   const changedLeague=state.league!==message.state.league
   const changedZone=state.zone!==message.state.zone
   const changedProgress=JSON.stringify(state.progress[state.character])!==JSON.stringify(message.state.progress?.[message.state.character])
   state={...defaultState,...message.state}
   if(!enabled(view)){bridge?.hide();return}
   if(changedLeague){tradeLeague='';updateTradeFilters()}
   if((view==='campaign'&&(changedZone||changedProgress))||(['campaign','runs','maps','trades','rates'].includes(view)&&!app.contains(document.activeElement)))render()
 }
}

export async function start(){
 if(mode==='hud'){
   bridge?.onHud(model=>{
     const label=model.language==='en'?'Save position':'Сохранить положение'
     const control=model.editing?btn(label,'finish-hud',false):''
     document.documentElement.lang=model.language||'ru'
     const variant=String(!!model.editing)+model.language
     if(app.dataset.variant!==variant){
       app.dataset.variant=variant
       app.innerHTML='<main class="hud '+(model.editing?'hud-editing':'')+'"><div class="row spread"><span class="eyebrow" data-hud="status"></span><span class="clock" data-hud="time"></span></div><p data-hud="zone"></p><small data-hud="goal"></small>'+control+'</main>'
     }
     for(const key of ['status','time','zone','goal']){
       const node=app.querySelector('[data-hud='+key+']')
       const value=model[key]||''
       if(node.textContent!==value)node.textContent=value
     }
   })
   return
 }
 if(mode==='panel'){
   bridge?.onView(async payload=>{
      view=Object.hasOwn(screens,payload.view)?payload.view:'item'
      try{state={...defaultState,...await api('state')}}catch(error){notify(error.message)}
      if(!enabled(view)){bridge?.hide();return}
      pendingAutoSearch=false
      if(['item','maps'].includes(view)){
        captureError={
          'keys-held':'Отпустите клавиши хоткея и повторите оценку.',
          blocked:'Игра не приняла команду копирования. Проверьте, что игра и оверлей запущены с одинаковыми правами.',
          empty:'Предмет не скопирован. Наведите курсор на предмет и нажмите хоткей снова.'
        }[payload.capture]||''
        const example='Item Class: Bows\nRarity: Rare\nAsh Branch\nDualstring Bow\n--------\nPhysical Damage: 27-51\nAttacks per Second: 1.45\n--------\nItem Level: 70\n--------\n+42 to maximum Life\n18% increased Attack Speed'
        setItem(payload.preview&&!parseItem(payload.text)?example:payload.text)
      }
      render()
      app.querySelector('.primary')?.focus({preventScroll:true})
      pendingAutoSearch=!!payload.autoSearch&&!!item
      void autoSearch()
   })
 }
 const tasks=await Promise.allSettled([api('state','GET',undefined,AbortSignal.timeout(5000)),fetch('guide.json',{signal:AbortSignal.timeout(5000)}).then(response=>response.json())])
 if(tasks[0].status==='fulfilled')state={...state,...tasks[0].value,hotkeys:{...defaultState.hotkeys,...tasks[0].value.hotkeys}}
 else throw Error('Не удалось прочитать локальное состояние: '+tasks[0].reason.message)
 if(tasks[1].status==='fulfilled'){
   const data=tasks[1].value
   guide=data.steps.filter(row=>row.zone && row.goal).map(row=>({...row,act:data.acts[row.act]||'Campaign',reward:row.permanent?'Постоянный бонус':row.optional?'Необязательная цель':''}))
 }
 api('trade/leagues').then(data=>{leagueList=(data.result||[]).map(row=>row.id);const options=app.querySelector('#league-options');if(options)options.innerHTML=leagueList.map(league=>'<option value="'+e(league)+'">').join('');const control=app.querySelector('[name=trade-league]');if(control){const value=tradeLeague||state.league;control.replaceChildren(...[...new Set([state.league,...leagueList])].map(league=>new Option(league,league)));control.value=value}}).catch(()=>{})
 if(mode==='panel'){view='item';render();setInterval(tick,500);return}
 if(state.active?.enteredAt){state.active.enteredAt=null;store()}
 render()

 saveSettings(false).catch(error=>notify(error.message))
 void pollEvents()
 setInterval(()=>{
    if(state.active?.enteredAt){state.active.seconds=elapsed(state.active);state.active.enteredAt=Date.now();store()}
 },15000)
 setInterval(pollEvents,850)
 setInterval(tick,500)
}

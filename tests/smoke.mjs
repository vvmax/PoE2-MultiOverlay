import {lizardscaleCoat} from './armour-fixture.mjs'
import assert from 'node:assert/strict'
import {writeFile, appendFile, mkdtemp} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {deflateSync} from 'node:zlib'

const endpoint=process.env.POE_CDP||'http://127.0.0.1:9327'
const targets=await (await fetch(endpoint+'/json/list')).json()
const find=(mode)=>targets.find(target=>new URL(target.url).searchParams.get('mode')===mode)

async function connect(target){
 const socket=new WebSocket(target.webSocketDebuggerUrl)
 let seq=0
 const work=new Map(), errors=[]
 socket.onmessage=event=>{
   const result=JSON.parse(event.data)
   if(result.method==='Runtime.exceptionThrown')errors.push(result.params.exceptionDetails)
   if(result.id && work.has(result.id)){const {resolve,reject}=work.get(result.id);work.delete(result.id);result.error?reject(Error(result.error.message)):resolve(result.result)}
 }
 await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true})})
 function send(method,params={}){
   const id=++seq
   return new Promise((resolve,reject)=>{work.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}))})
 }
 await send('Runtime.enable')
 const get=async expression=>{
   const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})
   if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text)
   return result.result.value
 }
 return {send,get,errors,close:()=>socket.close()}
}
const desktop=await connect(find(null))
const panel=find('panel')?await connect(find('panel')):null
const hud=find('hud')?await connect(find('hud')):null
const {get,send}=desktop
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function until(condition,message){
 for(let attempt=0;attempt<80;attempt++){if(await get(condition))return;await delay(180)}
 throw Error(message+': '+await get('document.querySelector("#toast").textContent'))
}
const literal=JSON.stringify
const action=async key=>get('document.querySelector('+literal('[data-action="'+key+'"]')+').click()')
const form=async (key,values)=>get(`(()=>{
 const form=document.querySelector(${literal('[data-form="'+key+'"]')})
 const values=${literal(values)}
 for(const [key,value] of Object.entries(values)){const element=form.elements[key];if(element.type==='checkbox')element.checked=value;else element.value=value}
 form.requestSubmit()
})()`)
const input=async (selector,value)=>get(`document.querySelector(${literal(selector)}).value=${literal(value)}`)
const bodyIncludes=text=>'document.body?.innerText.includes('+literal(text)+')'
const feature=(name)=>console.log('PASS '+name)
const item='Item Class: Bows\nRarity: Rare\nAsh Branch\nDualstring Bow\n--------\nPhysical Damage: 18-36\nAttacks per Second: 1.5\n--------\nItem Level: 75\n--------\n+42 to maximum Life'
const map='Item Class: Waystones\nRarity: Rare\nHex March\nWaystone (Tier 10)\n--------\nWaystone Tier: 10\n--------\nPlayers cannot Regenerate Life and Mana'
const directory=await mkdtemp(join(tmpdir(),'poe2-smoke-'))
const logfile=join(directory,'Client.txt')
await writeFile(logfile,'')
try{
 await until(bodyIncludes('под рукой'),'Dashboard loaded')
 const {data}=await send('Page.captureScreenshot',{format:'png'})
 if(process.env.POE_SCREENSHOT)await writeFile(process.env.POE_SCREENSHOT,Buffer.from(data,'base64'))
 await action('nav-item')
 await input('[name=item-text]',item)
 await action('parse-item')
 assert(await get(bodyIncludes('Ash Branch')))
 assert(await get(bodyIncludes('pDPS 40,5')))
 await until('!!document.querySelector("[data-stat]")','Official stat filter matched')
 await until('!!document.querySelector("[data-stat]:checked")','Suggested rare filters enabled')
 assert.equal(await get('document.querySelectorAll("[data-url*=trade2]").length'),0)
 await action('trade-search')
 await until(bodyIncludes('совпадений')+'||'+bodyIncludes('Trade недоступен'),'Trade returned or explained failure')
 if(process.env.POE_LIVE)assert(await get(bodyIncludes('совпадений')),await get('document.querySelector(".danger")?.textContent'))
 if(await get(bodyIncludes('совпадений'))){
   const links=await get('Array.from(document.querySelectorAll("[data-url*=trade2]"),button=>button.dataset.url)')
   assert.equal(links.length,1)
   const queryId=new URL(links[0]).pathname.split('/').at(-1)
   assert.match(queryId,/^[A-Za-z0-9_-]+$/)
   assert.notEqual(queryId,'Standard')
   await get('document.querySelector("[data-trade-option=offline]").click()')
   assert.equal(await get('document.querySelectorAll("[data-url*=trade2]").length'),0)
 }
 await action('favorite-item')
 assert(await get(bodyIncludes('Ash Branch')))
 feature('item import, DPS, Trade filters, search, favorites')

 if(process.env.POE_LIVE){
   await input('[name=item-text]',lizardscaleCoat)
   await action('parse-item')
   await until('Array.from(document.querySelectorAll("[data-stat]:checked")).length===2','Local armour filters selected')
   await until(`!!document.querySelector('[name="trade-league"] option[value="Forbidden Rites"]')`,'Forbidden Rites is available')
   await get(`(()=>{
     const league=document.querySelector('[name="trade-league"]')
     league.value='Forbidden Rites'
     league.dispatchEvent(new Event('change',{bubbles:true}))
     document.querySelector('[data-trade-option="sameBase"]').click()
     document.querySelector('[data-trade-option="offline"]').click()
   })()`)
   await delay(4100)
   await action('trade-search')
   await until('Boolean(document.querySelector("[data-trade-result] strong") && Number(document.querySelector("[data-trade-result] strong").textContent.match(/^\\d+/)?.[0])>0)','Lizardscale Coat returns matches with both local evasion mods')
   feature('Lizardscale Coat app search returns live matches for the reported filters')
 }

 await action('nav-maps')
 await input('[name=item-text]',map)
 await action('parse-item')
 assert(await get(bodyIncludes('Опасно')))
 await form('new-profile',{name:'Smoke test'})
 await until('document.querySelector(\'[data-form="profile-select"] select\').value==="Smoke test"','New profile saved')
 await form('rule',{pattern:'regenerate',level:'danger',reason:'Test rule'})
 await until(bodyIncludes('Test rule'),'Custom map rule saved')
 feature('map warning, profile, custom rule')

 await action('nav-settings')
 await form('settings',{path:logfile,league:'Standard',language:'en'})
 await until(bodyIncludes('Overlay windows'),'English language enabled')
 await form('settings',{path:logfile,league:'Standard',language:'ru'})
 await until(bodyIncludes('Игровые панели'),'Russian language enabled')
 await delay(1000)
 const parsed=new Date()
 const stamp=parsed.getFullYear()+'/'+String(parsed.getMonth()+1).padStart(2,'0')+'/'+String(parsed.getDate()).padStart(2,'0')+' '+parsed.toTimeString().slice(0,8)
 const prefix=stamp+' 123 [INFO Client 42] '
 await appendFile(logfile,prefix+'You have entered The Riverbank.\n'+prefix+'@From Exile: Hi, I would like to buy your Glass Shank listed for 2 divine in Standard (stash tab "Trade"; position: left 2, top 4)\n')
 await until(bodyIncludes('The Riverbank'),'Client log produced zone')
 await action('nav-campaign')
 assert(await get(bodyIncludes('The Bloated Miller')))
 await get('document.querySelector("[data-progress]").click()')
 await until(bodyIncludes('Следующий шаг'),'Campaign advances after marking an objective')
 if(panel){
   await action('preview-campaign')
   for(let tries=0;tries<30&&!await panel.get('document.body.innerText.includes("Следующий шаг")');tries++)await delay(160)
   assert(await panel.get('document.body.innerText.includes("Следующий шаг")'))
   await panel.get('document.querySelector("[data-progress]").focus()')
   await appendFile(logfile,prefix+'You have entered Clearfell Encampment.\n')
   for(let tries=0;tries<30&&await panel.get('document.body.innerText.includes("Следующий шаг")');tries++)await delay(160)
   assert(await panel.get('document.body.innerText.includes("Clearfell Encampment")'))
   assert(!await panel.get('document.body.innerText.includes("Следующий шаг")'))
   await panel.get('document.querySelector("[data-action=close]").click()')
   feature('open campaign panel follows zone changes while its checkbox has focus')
 }
 await action('nav-trades')
 await until(bodyIncludes('Glass Shank'),'Client log trade')
 await action('trade-queue')
 assert(await get(bodyIncludes('2 divine')))
 feature('log onboarding, localized interface, live campaign and buyer queue')

 await appendFile(logfile,prefix+'Generating level 75 area "MapCrypt" with seed 1234\n'+prefix+'You have entered Crypt.\n')
 await action('nav-runs')
 await until(bodyIncludes('Забег идёт'),'Map run started from log')
 await form('run-loot',{loot:'3',cost:'1',strategy:'Test'})
 await delay(200)
 await action('end-run')
 await until(bodyIncludes('2 Divine прибыли'),'Run saved with profit')
 feature('automatic mapping, duration, costs and profit')

 await action('nav-rates')
 await action('refresh-rates')
 await until(bodyIncludes('Divine Orb'),'Currency rates fetched')
 await form('convert',{quantity:'2',currency:'divine'})
 await until('document.querySelector("#converted").value.includes("2 Divine")','Conversion displayed')
 await action('nav-stash')
 await form('regex',{name:'Test',terms:'life\n!reflect'})
 await until(bodyIncludes('!"reflect"'),'Regex generated')
 await form('snapshot',{name:'Test tab',contents:'Divine Orb; 3'})
 await until(bodyIncludes('3 Divine'),'Snapshot valued')
 feature('market rate, calculator, search preset, stash snapshot')

 await action('nav-build')
 const build=deflateSync(Buffer.from('<PathOfBuilding><Build className="Ranger"/><Skills activeSkillSet="1"><SkillSet id="1"><Skill><Gem nameSpec="Lightning Arrow"/></Skill></SkillSet></Skills><Items/></PathOfBuilding>')).toString('base64url')
 await form('pob',{code:build})
 await until(bodyIncludes('Lightning Arrow'),'PoB imported')
 await form('gear',{gear:item,next:item.replace('18-36','32-48')})
 await until(bodyIncludes('60'),'Gear comparison')
 await action('nav-craft')
 await input('[name=item-text]',item)
 await action('parse-item')
 assert(await get(bodyIncludes('Exalted Orb')))
 await form('craft-search',{base:'Dualstring Bow'})
 await until(bodyIncludes('Min.')+'||'+bodyIncludes('Мин. iLvl'),'Crafting data loaded')
 assert(await get('document.querySelectorAll("#pool-rows tbody tr").length > 10'))
 await form('craft-note',{title:'Test plan',text:'Exalt'})
 await until(bodyIncludes('Test plan'),'Craft plan saved')
 await action('nav-notes')
 await form('filter',{name:'Smoke',text:'Show\n  Rarity >= Rare'})
 await until('!document.querySelector(\'[data-action="download-filter"]\').disabled','Filter saved for export')
 await form('note',{title:'HUD test',text:'Check next map',pin:true})
 await until(bodyIncludes('HUD test'),'Note saved')
 feature('compressed PoB2, gear comparison, craft plans, filter editor, pinned note')

 if(panel){
  await action('nav-settings')
  await action('preview')
  for(let tries=0;tries<30&&!await panel.get('document.body.innerText.includes("Dualstring Bow")');tries++)await delay(160)
  assert(await panel.get('document.body.innerText.includes("Dualstring Bow")'))
  if(process.env.POE_PANEL_SCREENSHOT){
    const shot=await panel.send('Page.captureScreenshot',{format:'png'})
    await writeFile(process.env.POE_PANEL_SCREENSHOT,Buffer.from(shot.data,'base64'))
  }
  await panel.get('document.querySelector(\'[data-action="close"]\').click()')
  assert((await panel.get('innerHeight'))<=560)
  if(hud){
    await action('position-hud')
    for(let tries=0;tries<20&&!await hud.get('!!document.querySelector("[data-action=finish-hud]")');tries++)await delay(160)
    assert(await hud.get('document.body.innerText.includes("Сохранить положение")'))
    await hud.get('document.querySelector("[data-action=finish-hud]").click()')
  }
  feature('native compact overlay panel and HUD positioning controls')
 }
 await action('nav-settings')
 await get(`(()=>{
   const form=document.querySelector('[data-form="modules"]')
   for(const box of form.querySelectorAll('input[type="checkbox"]'))box.checked=false
   form.requestSubmit()
 })()`)
 await until('document.querySelectorAll(".nav button").length===1 && !document.querySelector("[data-action=preview]")','Disabled modules removed from navigation and preview')
 await delay(350)
 await send('Page.reload')
 await until(bodyIncludes('под рукой'),'Dashboard reloaded with modules disabled')
 assert(await get('document.querySelectorAll(".nav button").length===1 && !document.querySelector("[data-action=nav-item]")'))
 await action('nav-settings')
 await get(`(()=>{
   const form=document.querySelector('[data-form="modules"]')
   form.elements.notes.checked=true
   form.requestSubmit()
 })()`)
 await until('!!document.querySelector("[data-action=nav-notes]")','Notes module re-enabled')
 await action('nav-notes')
 await until(bodyIncludes('HUD test'),'Notes preserved when switched off')
 feature('module toggles, settings persistence and preserved module data')
 await action('nav-home')
 await send('Emulation.setDeviceMetricsOverride',{width:760,height:570,deviceScaleFactor:1,mobile:false})
 assert(await get('document.documentElement.scrollWidth<=document.documentElement.clientWidth'))
 await send('Emulation.clearDeviceMetricsOverride')
 await delay(300)
 await send('Page.reload')
 await until(bodyIncludes('под рукой'),'Reload of persisted dashboard')
 await action('nav-notes')
 await until(bodyIncludes('HUD test'),'State persisted after reload')
 assert.deepEqual(desktop.errors,[])
 if(panel)assert.deepEqual(panel.errors,[])
 feature('responsive layout, persistence and no renderer exceptions')
}finally{desktop.close();panel?.close();hud?.close()}

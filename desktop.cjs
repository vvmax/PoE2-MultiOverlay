const {app,BrowserWindow,Tray,Menu,globalShortcut,clipboard,dialog,ipcMain,screen,shell,nativeImage}=require('electron')
const {spawn}=require('node:child_process')
const {join}=require('node:path')
const {createInterface}=require('node:readline')
const {readFileSync,writeFileSync,renameSync}=require('node:fs')

let main, panel, hud, tray, backend, url, poll
let moduleSettings={}
let inGame=false, pinned=false, hudModel={}, quitting=false, checking=false
let gamePoint, editingHud=false, hudDisplay=null, hudPositions={}, positionsFile, movingTimer
let hudOpacity=.94, hudScale=1, hudCorner='top-right', panelAnchor='cursor'
const shortcutDefaults={item:'Ctrl+D',maps:'Ctrl+Shift+D',campaign:'Ctrl+Shift+G',runs:'Ctrl+Shift+R',trades:'Ctrl+Shift+T',rates:'Ctrl+Shift+Y'}
const preload=join(__dirname,'preload.cjs')
const iconPath=join(__dirname,'icon.png')
let panelPoint, settingsReady=false
function make(kind) {
  const dashboard=kind==='main'
  const window=new BrowserWindow({
    width:dashboard?1180:kind==='panel'?480:330, height:dashboard?780:kind==='panel'?220:106,
    minWidth:dashboard?760:1,minHeight:dashboard?565:1,
    show:false, icon:iconPath, frame:dashboard, skipTaskbar:!dashboard, transparent:!dashboard,
    alwaysOnTop:!dashboard, resizable:true, focusable:kind!=='hud',
    backgroundColor:dashboard?'#131618':'#00000000', autoHideMenuBar:true,
    webPreferences:{preload,contextIsolation:true,sandbox:true,nodeIntegration:false}
  })
  window.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  window.webContents.on('will-navigate',event=>event.preventDefault())
  if(kind==='hud')window.setIgnoreMouseEvents(true)
  if(kind==='panel')window.webContents.on('before-input-event',(event,input)=>{
    if(input.type==='keyDown' && input.key==='Escape'){event.preventDefault();window.hide()}
  })
  const address=new URL(url)
  if(!dashboard)address.searchParams.set('mode',kind)
  window.loadURL(address.toString())
  return window
}
function position(window, point, corner) {
  const area=screen.getDisplayNearestPoint(point).workArea
  const [width,height]=window.getSize()
  const right=area.x+area.width-width-14
  const bottom=area.y+area.height-height-14
  const x=corner ? (corner.endsWith('right')?right:area.x+14) : Math.max(area.x,Math.min(right,point.x+16))
  const y=corner ? (corner.startsWith('bottom')?bottom:area.y+14) : Math.max(area.y,Math.min(bottom,point.y+16))
  window.setPosition(Math.round(x),Math.round(y))
}
let panelRequest=0
let copyingItem=false
async function showPanel(view, preview=false) {
  if(moduleSettings[view]===false)return
  if(!preview && panel.isFocused()){panelRequest++;panel.hide();return}
  const takesItem=['item','maps'].includes(view)
  if(!preview && !takesItem && !inGame)return
  if(!preview && takesItem && copyingItem)return
  const request=++panelRequest
  const cursor=screen.getCursorScreenPoint()
  let text=takesItem&&preview?clipboard.readText():''
  let capture=''
  if(!preview && takesItem){
    copyingItem=true
    try {
      const address=new URL(url)
      const response=await fetch(address.origin+'/api/copy-item',{
        method:'POST',headers:{'X-Overlay-Key':address.hash.slice(1)},signal:AbortSignal.timeout(2000)
      })
      if(!response.ok)throw Error('Item capture failed')
      capture=(await response.json()).status
      if(capture==='copied')text=clipboard.readText()
    } catch {capture='blocked'}
    finally {copyingItem=false}
    if(capture==='inactive'||capture==='busy')return
  }
  if(request!==panelRequest||quitting||panel.isDestroyed()||moduleSettings[view]===false)return
  panel.currentModule=view
  panelPoint=cursor
  position(panel,panelPoint,panelAnchor==='cursor'?null:panelAnchor)
  panel.webContents.send('view',{view,text,preview,capture,autoSearch:!preview&&view==='item'&&capture==='copied'})
  panel.preview=preview
  panel.show()
  panel.focus()
}
function placeHUD(point) {
  const display=screen.getDisplayNearestPoint(point)
  const area=display.workArea
  const saved=hudPositions[display.id]
  hudDisplay=display.id
  if(!saved){position(hud,point,hudCorner);return}
  const [width,height]=hud.getSize()
  const x=area.x+Math.max(0,Math.min(area.width-width,saved.x))
  const y=area.y+Math.max(0,Math.min(area.height-height,saved.y))
  hud.setPosition(Math.round(x),Math.round(y))
}
function updateHUD() {
  if(!editingHud && (!pinned || !inGame)){hud.hide();return}
  const point=editingHud?screen.getCursorScreenPoint():gamePoint||screen.getCursorScreenPoint()
  const monitor=screen.getDisplayNearestPoint(point)
  if(!hud.isVisible() || (!editingHud && monitor.id!==hudDisplay)){
    placeHUD(point)
    if(editingHud)hud.show()
    else hud.showInactive()
  }
  hud.webContents.send('hud',{...hudModel,editing:editingHud})
}
function stashHudPosition() {
  const bounds=hud.getBounds()
  const display=screen.getDisplayMatching(bounds)
  const origin=display.workArea
  hudPositions[display.id]={x:bounds.x-origin.x,y:bounds.y-origin.y}
  try {
    writeFileSync(positionsFile+'.tmp',JSON.stringify(hudPositions))
    renameSync(positionsFile+'.tmp',positionsFile)
  } catch(error) { console.warn(error.message) }
}
function editHUD(edit) {
  if(!edit && editingHud)stashHudPosition()
  editingHud=edit
  hud.setIgnoreMouseEvents(!edit)
  hud.setFocusable(edit)
  const [width]=hud.getSize()
  hud.setSize(width,Math.round((edit?128:106)*hudScale))
  hud.hide()
  updateHUD()
}
function applyShortcuts(hotkeys={}) {
  globalShortcut.unregisterAll()
  const failures=[]
  for(const [view,key] of Object.entries({...shortcutDefaults,...hotkeys})) {
    if(!(view in shortcutDefaults)||moduleSettings[view]===false)continue
    if(!key)continue
    try { if(!globalShortcut.register(key,()=>showPanel(view)))failures.push(key) }
    catch { failures.push(key) }
  }
  return failures
}
function route(channel,fn) {
  ipcMain.handle(channel,(event,...args)=>{
    if(![main,panel,hud].some(w=>w?.webContents===event.sender))throw Error('Unknown window')
    return fn(...args)
  })
}
async function boot(){
  const executable=process.env.POE_BACKEND || join(process.resourcesPath,'overlay-core.exe')
  backend=spawn(executable,[],{env:{...process.env,POE_OVERLAY_PARENT:'1'},windowsHide:true,stdio:['pipe','pipe','pipe']})
  url=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Local service startup timed out')),10000)
    const done=fn=>value=>{clearTimeout(timer);fn(value)}
    backend.once('error',done(reject))
    backend.once('exit',done(()=>reject(Error('Local service stopped'))))
    createInterface({input:backend.stdout}).once('line',done(resolve))
  })
  main=make('main')
  panel=make('panel')
  hud=make('hud')
  positionsFile=join(app.getPath('userData'),'hud-positions.json')
  try {hudPositions=JSON.parse(readFileSync(positionsFile,'utf8'))||{}}
  catch {hudPositions={}}
  hud.on('move',()=>{
    if(!editingHud)return
    clearTimeout(movingTimer)
    movingTimer=setTimeout(()=>{if(editingHud)stashHudPosition()},250)
  })
  main.once('ready-to-show',()=>main.show())
  main.on('close',event=>{if(!quitting){event.preventDefault();main.hide()}})
  panel.on('blur',()=>panel.hide())
  panel.on('close',event=>{if(!quitting){event.preventDefault();panel.hide()}})
  route('clipboard-read',()=>clipboard.readText())
  route('clipboard-write',text=>{if(typeof text==='string')clipboard.writeText(text.slice(0,250000))})
  route('choose-log',async()=>{
    const result=await dialog.showOpenDialog(main,{title:'Select Path of Exile 2 Client.txt',properties:['openFile'],filters:[{name:'Game log',extensions:['txt']}]})
    return result.filePaths[0]||''
  })
  route('open-link',value=>{
    const target=new URL(value)
    const allowed=['www.pathofexile.com','pathofexile.com','poe.ninja','poe2wiki.net','www.poe2wiki.net','poe2db.tw','filterblade.xyz','www.filterblade.xyz']
    if(target.protocol==='https:'&&allowed.includes(target.hostname))return shell.openExternal(target.href)
  })
  route('configure',settings=>{
    moduleSettings=settings.modules??{}
    if(panel.isVisible()&&moduleSettings[panel.currentModule]===false)panel.hide()
    pinned=!!settings.pinned&&['runs','campaign','notes'].some(key=>moduleSettings[key]!==false)
    hudOpacity=Math.max(.3,Math.min(1,Number(settings.opacity)||.94))
    hudScale=Math.max(.75,Math.min(1.35,Number(settings.scale)||1))
    const corner=/^(top|bottom)-(left|right)$/.test(settings.corner)?settings.corner:'top-right'
    if(hudCorner!==corner && settingsReady){
      hudPositions={}
      try {writeFileSync(positionsFile,'{}')}
      catch(error) { console.warn(error.message) }
    }
    settingsReady=true
    hudCorner=corner
    panelAnchor=settings.anchor==='cursor'||/^(top|bottom)-(left|right)$/.test(settings.anchor)?settings.anchor:'cursor'
    hud.setOpacity(hudOpacity)
    hud.setSize(Math.round(330*hudScale),Math.round(106*hudScale))
    hud.webContents.setZoomFactor(hudScale)
    hud.hide()
    updateHUD()
    return applyShortcuts(settings.hotkeys)
  })
  ipcMain.on('hud',(event,model)=>{if(event.sender===main.webContents){hudModel=model;updateHUD()}})
  ipcMain.on('preview',(event,view)=>{if(event.sender===main.webContents)showPanel(view,true)})
  ipcMain.on('edit-hud',(event,edit)=>{
    if((edit&&event.sender===main.webContents)||(!edit&&event.sender===hud.webContents))editHUD(!!edit)
  })
  ipcMain.on('hide',event=>{if(event.sender===panel.webContents)panel.hide()})
  ipcMain.on('panel-size',(event,height)=>{
    if(event.sender!==panel.webContents || !Number.isFinite(height))return
    const next=Math.min(560,Math.max(112,Math.ceil(height)))
    if(panel.getSize()[1]===next)return
    panel.setSize(480,next)
    if(panelPoint)position(panel,panelPoint,panelAnchor==='cursor'?null:panelAnchor)
  })
  const icon=nativeImage.createFromPath(iconPath)
  tray=new Tray(icon)
  tray.setToolTip('PoE 2 All-in-One')
  tray.setContextMenu(Menu.buildFromTemplate([{label:'Открыть All-in-One',click:()=>main.show()},{type:'separator'},{label:'Выход',click:()=>app.quit()}]))
  tray.on('double-click',()=>main.show())
  const address=new URL(url)
  const key=address.hash.slice(1)
  poll=setInterval(async()=>{
    if(checking)return
    checking=true
    try {
      const response=await fetch(address.origin+'/api/foreground',{headers:{'X-Overlay-Key':key},signal:AbortSignal.timeout(1000)})
      const next=await response.json()
      inGame=!!next.active
      gamePoint=next.point?{x:next.x,y:next.y}:null
      if(gamePoint && process.platform==='win32')gamePoint=screen.screenToDipPoint(gamePoint)
      updateHUD()
      if(!inGame && panel.isVisible() && !panel.isFocused() && !panel.preview)panel.hide()
    } catch {inGame=false;if(!editingHud)hud.hide()}
    finally {checking=false}
  },250)
}
if(!app.requestSingleInstanceLock())app.quit()
else{
  if(process.platform==='win32')app.setAppUserModelId('PoE2.AllInOne')
  app.on('second-instance',()=>main?.show())
  app.whenReady().then(boot).catch(error=>{dialog.showErrorBox('PoE 2 All-in-One',error.message);app.quit()})
  app.on('before-quit',()=>{quitting=true;clearInterval(poll);globalShortcut.unregisterAll();backend?.stdin.end()})
}

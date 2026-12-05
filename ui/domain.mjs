const numberPattern=/[+-]?\d+(?:\.\d+)?/g
const averageRanges=value=>{
  const ranges=[...value.matchAll(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/g)]
  return ranges.reduce((sum,[,low,high])=>sum+(Number(low)+Number(high))/2,0)
}
export function parseItem(text) {
  const groups=String(text).replace(/^\uFEFF/,'').trim().split(/^\s*-{4,}\s*$/m)
    .map(group=>group.trim().split(/\r?\n/).map(line=>line.trim()).filter(Boolean))
  const [header=[],...sections]=groups
  const rarityLine=header.findIndex(line=>/^Rarity: /i.test(line))
  if(rarityLine<0 || !header[rarityLine+1])return null
  const names=header.slice(rarityLine+1)
  const rawRarity=header[rarityLine].slice(8).toLowerCase()
  const rarity=rawRarity[0]?.toUpperCase()+rawRarity.slice(1)
  const fields={}
  const mods=[]
  const flags=[]
  for(const section of sections){
    let detail=null
    for(const line of section){
      if(/^\{.+\}$/.test(line)){
        detail={tier:Number(line.match(/\(Tier: (\d+)\)/)?.[1])||null,advanced:line.slice(1,-1).trim()}
        continue
      }
      const field=line.match(/^(Item Level|Waystone Tier|Tablet Tier|Physical Damage|Elemental Damage|Chaos Damage|Attacks per Second|Quality|Stack Size|Level|Sockets|Critical Hit Chance|Armour|Evasion Rating|Energy Shield|Block Chance):\s*(.+)$/i)
      if(field){fields[field[1]]=field[2];continue}
      if(/^(Unidentified|Corrupted|Mirrored|Unmodifiable|Fractured Item)$/i.test(line)){flags.push(line);continue}
      if(/^Require(?:s|ments):|^(Str|Dex|Int|Strength|Dexterity|Intelligence):|^(Place|Right click|Right-click|Shift click|Travel to|Can be|This item|Note:|Unusable|Limited to:)/i.test(line))continue
      if(!detail && !/\d|\((?:implicit|enchant|rune|fractured)\)$|^(Players|Monsters|Area|Bosses|Cannot|Hits|Damage|Enemies|Your)\b/i.test(line))continue
      const suffix=line.match(/\((implicit|enchant|rune|fractured|crafted|desecrated|augmented)\)$/i)?.[1]?.toLowerCase()
      const advancedType=detail?.advanced.match(/\b(implicit|fractured|crafted|desecrated|rune)\b/i)?.[1]?.toLowerCase()
      const type=(suffix==='augmented'?null:suffix)||advancedType||'explicit'
      const cleaned=line.replace(/\s*\((?:implicit|enchant|rune|fractured|crafted|desecrated|augmented)\)$/i,'').replace(/(\d)\([+-]?\d+(?:\.\d+)?(?:-[+-]?\d+(?:\.\d+)?)?\)/g,'$1')
      mods.push({text:cleaned,type,tier:detail?.tier||null})
    }
  }
  const attacks=parseFloat(fields['Attacks per Second'])||0
  const itemClass=header.find(line=>line.startsWith('Item Class: '))?.slice(12)||''
  const base=names.at(-1)
  return {name:names[0],base,rarity,itemClass,fields,mods,flags,
    kind:/^Waystones?$/i.test(itemClass)||fields['Waystone Tier']?'waystone':/tablets?$/i.test(itemClass)||/tablet$/i.test(base)?'tablet':'item',
    pdps:attacks*averageRanges(fields['Physical Damage']||''),
    edps:attacks*averageRanges(fields['Elemental Damage']||''),
    cdps:attacks*averageRanges(fields['Chaos Damage']||'')}
}
const armourCategories={
  'body armours':'armour.chest',helmets:'armour.helmet',gloves:'armour.gloves',
  boots:'armour.boots',shields:'armour.shield',foci:'armour.focus',bucklers:'armour.buckler'
}
const armourLocalStat=/^(?:# to (?:armour|evasion rating|maximum energy shield)|#% increased (?:armour|evasion rating|energy shield))$/
function statKey(value){return value.trim().replace(numberPattern,'#').replace(/\+(?=#)/g,'').replace(/\s*#\s*#/g,'#-#').replace(/\s+/g,' ').toLowerCase()}
export function matchStats(item,groups){
  const index=new Map()
  for(const group of groups||[])for(const entry of group.entries||[]){
    const key=group.id+':'+statKey(entry.text||'')
    const list=index.get(key)||[]
    list.push(entry)
    index.set(key,list)
  }
  const armour=armourCategories[item.itemClass.toLowerCase()]
  return item.mods.map(mod=>{
    const key=statKey(mod.text)
    // The item's English tooltip omits “(Local)” from armour bonuses.
    const local=armour && armourLocalStat.test(key) ? index.get(mod.type+':'+key+' (local)') : undefined
    const entries=local||index.get(mod.type+':'+key)||[]
    const matches=[...new Map(entries.map(entry=>[entry.id,entry])).values()]
    const numbers=(mod.text.match(numberPattern)||[]).map(Number)
    return {...mod,id:matches.length===1?matches[0].id:null,local:!!local,min:numbers.length===1?numbers[0]:null}
  })
}
export function suggestTradeStats(item, rows){
  if(item.rarity!=='Rare'||item.kind!=='item')return {}
  const useful=/maximum (life|mana|energy shield)|resistances?|movement speed|attack speed|adds .+ damage|increased physical damage|level of .+ skills/i
  const candidates=rows.map((mod,index)=>({mod,index})).filter(({mod})=>mod.id && ['explicit','fractured'].includes(mod.type) &&
    (mod.tier!==null || useful.test(mod.text)) && (mod.min===null || mod.min>0))
  candidates.sort((a,b)=>(a.mod.tier??99)-(b.mod.tier??99))
  const selected={}
  const seen=new Set()
  for(const {mod,index} of candidates){
    if(seen.has(mod.id))continue
    seen.add(mod.id)
    selected[index]={...mod,min:mod.min==null?'':Math.floor(mod.min*.8*100)/100,max:''}
    if(seen.size===2)break
  }
  return selected
}

export function tradeQuery(item,selected=[],options={}){
  const finite=value=>value!==null&&value!==undefined&&value!==''&&Number.isFinite(Number(value))
  const statFilters=selected.filter(stat=>stat.id).map(stat=>{
    const value={}
    if(finite(stat.min))value.min=Number(stat.min)
    if(finite(stat.max))value.max=Number(stat.max)
    if(value.min>value.max)throw Error('Минимум модификатора больше максимума.')
    return {id:stat.id,...(Object.keys(value).length?{value}:{})}
  })
  const query={status:{option:options.status==='any'?'any':'online'},stats:[{type:'and',filters:statFilters}],filters:{}}
  const add=(group,key,value)=>{
    query.filters[group]??={filters:{}}
    query.filters[group].filters[key]=value
  }
  if(options.sameBase!==false||item.rarity!=='Rare')query.type=item.base
  else{
    const category=armourCategories[item.itemClass.toLowerCase()]
    if(category)add('type_filters','category',{option:category})
  }
  if(item.rarity==='Unique')query.name=item.name
  if(['Rare','Magic','Normal'].includes(item.rarity))add('type_filters','rarity',{option:item.rarity.toLowerCase()})
  const level=parseInt(item.fields['Item Level'],10)
  if(options.itemLevel&&level>0)add('type_filters','ilvl',{min:level})
  const tier=parseInt(item.fields['Waystone Tier'],10)
  if(item.kind==='waystone' && tier>0)add('map_filters','map_tier',{min:tier,max:tier})
  if(options.corrupted)add('misc_filters','corrupted',{option:item.flags.includes('Corrupted')?'true':'false'})
  const gemLevel=parseInt(item.fields.Level,10)
  if(/gems$/i.test(item.itemClass) && gemLevel>0)add('misc_filters','gem_level',{min:gemLevel,max:gemLevel})
  if(options.weaponDps&&item.pdps+item.edps+item.cdps>0){
    add('equipment_filters','dps',{min:Math.floor((item.pdps+item.edps+item.cdps)*.9)})
  }
  return {query,sort:{price:'asc'}}
}
export const defaultRules=[
  {pattern:'cannot regenerate|no regeneration',level:'danger',reason:'Проверьте, откуда билд восстанавливает ресурсы.'},
  {pattern:'recovery rate|less recovery',level:'warn',reason:'Скорость восстановления может упасть.'},
  {pattern:'maximum resistances|penetrates.*resistance',level:'warn',reason:'Получаемый стихийный урон может вырасти.'},
  {pattern:'critical.*(chance|damage)|damage.*as extra',level:'warn',reason:'Выше риск резкого входящего урона.'},
  {pattern:'reflect',level:'danger',reason:'Проверьте защиту билда от отражённого урона.'}
]
export function checkMap(item,rules){
  const rows=item.mods.map(mod=>{
    const matched=rules.filter(rule=>{
      const terms=rule.pattern.split('&&').map(term=>term.trim()).filter(Boolean)
      if(!terms.length)return false
      try{return terms.length===1?new RegExp(terms[0],'i').test(mod.text):terms.some(term=>new RegExp(term,'i').test(mod.text))&&terms.every(term=>item.mods.some(entry=>new RegExp(term,'i').test(entry.text)))}catch{return false}
    })
    matched.sort((a,b)=>({danger:2,warn:1,ignore:0}[b.level]-{danger:2,warn:1,ignore:0}[a.level]))
    return {...mod,level:matched[0]?.level||'unknown',reason:matched[0]?.reason||''}
  })
  return {rows,status:rows.some(row=>row.level==='danger')?'danger':rows.some(row=>row.level==='warn')?'warn':rows.length && rows.every(row=>row.level==='ignore')?'clear':'unknown'}
}
export function campaignFocus(route, zone, completed={}){
  const sameZone=row=>row.zone.trim().toLowerCase()===zone.trim().toLowerCase()
  const current=route.filter(sameZone)
  if(!current.length)return {current:[],next:null}
  const lastDone=route.findLastIndex(row=>sameZone(row)&&completed[row.id])
  const unfinished=current.filter(row=>!completed[row.id])
  if(lastDone<0)return {current:unfinished,next:null}
  const next=route.slice(lastDone+1).find(row=>!completed[row.id])
  if(next&&!sameZone(next))return {current:[],next}
  return {current:unfinished,next:null}
}
export function parseLog(line){
  const timestamp=line.match(/^(\d{4}\/\d\d\/\d\d) (\d\d:\d\d:\d\d)/)
  const time=timestamp?new Date(timestamp[1].replaceAll('/','-')+'T'+timestamp[2]).getTime():Date.now()
  const when=Number.isFinite(time)?time:Date.now()
  const generated=line.match(/Generating level (\d+) area "(.*?)".*?seed\s+(-?\d+)/i)
  if(generated)return {type:'instance',level:Number(generated[1]),area:generated[2],seed:generated[3],time:when}
  const entered=line.match(/You have entered (.+?)\.?\s*$/i)
  if(entered)return {type:'zone',name:entered[1],time:when}
  const whisper=line.match(/@From\s+(?:<[^>]+>\s+)?([^:]+):\s+(.+)/)
  if(whisper){
    const [,player,message]=whisper
    const sale=message.match(/(?:buy|purchase) your (.+?) (?:listed for|for) (.+?) in (.+?)(?:\s+\(|\s*$)/i)
    if(!sale)return null
    const tab=message.match(/stash tab "(.+?)"; position: left (\d+), top (\d+)/i)
    return {type:'trade',player,message,item:sale[1],price:sale[2],league:sale[3],tab:tab?.[1],x:Number(tab?.[2])||null,y:Number(tab?.[3])||null,time:when}
  }
  if(/ has been slain\.?\s*$/.test(line))return {type:'death',time:when}
  return null
}
export function parseRates(response){
  const payload=response?.data||{}
  const items=new Map([...(payload.core?.items||[]),...(payload.items||[])].map(item=>[item.id,item.name]))
  const primary=payload.core?.primary||'divine'
  return (payload.lines||[]).filter(line=>Number.isFinite(line.primaryValue)).map(line=>({
    id:line.id,name:items.get(line.id)||line.id.replaceAll('-',' '),
    divine:primary==='divine'?line.primaryValue:payload.core?.rates?.divine?line.primaryValue*payload.core.rates.divine:null,
    chaos:primary==='chaos'?line.primaryValue:payload.core?.rates?.chaos?line.primaryValue*payload.core.rates.chaos:null,
    updated:response.updated,type:response.kind||'Currency'
  }))
}
export function inventory(text){
  const parts=String(text).trim().split(/\r?\n/).filter(Boolean)
  return parts.map((line,index)=>{
    const match=line.match(/^\s*(.+?)\s*[;,\t]\s*(\d+(?:\.\d+)?)\s*$/)
    if(!match || Number(match[2])<=0 || !Number.isFinite(Number(match[2])))throw Error('Строка '+(index+1)+': используйте «предмет; количество».')
    return {name:match[1].trim(),quantity:Number(match[2])}
  })
}
export function inventoryValue(items,rates){
  return items.reduce((result,item)=>{
    const rate=rates.find(row=>row.id.toLowerCase()===item.name.toLowerCase()||row.name.toLowerCase()===item.name.toLowerCase())
    if(rate?.divine!=null)result.total+=item.quantity*rate.divine
    else result.unknown.push(item.name)
    return result
  },{total:0,unknown:[]})
}
export function regexFor(terms){
  const escape=text=>text.replaceAll('"','').replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
  const included=terms.filter(term=>!term.startsWith('!')).map(escape)
  const excluded=terms.filter(term=>term.startsWith('!')&&term.length>1).map(term=>escape(term.slice(1)))
  return [included.length?'"'+included.join('|')+'"':'',...excluded.map(term=>'!"'+term+'"')].filter(Boolean).join(' ')
}
export async function parsePob(raw){
  let xml=raw.trim()
  if(!xml.startsWith('<')){
    if(xml.length>2000000 || !/^[\w+/=-]+$/.test(xml))throw Error('Вставьте код экспорта PoB2 или XML.')
    const bytes=Uint8Array.from(atob(xml.replaceAll('-','+').replaceAll('_','/')),char=>char.charCodeAt(0))
    const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate')).getReader()
    const decoder=new TextDecoder()
    xml=''
    while(true){
      const {value,done}=await reader.read()
      if(done){xml+=decoder.decode();break}
      xml+=decoder.decode(value,{stream:true})
      if(xml.length>5000000){await reader.cancel();throw Error('Файл билда слишком большой.')}
    }
  }
  if(xml.length>5000000 || !/^\s*(?:<\?xml[^>]*>\s*)?<PathOfBuilding(?:2)?[\s>]/.test(xml))throw Error('Ожидается экспорт Path of Building.')
  const doc=new DOMParser().parseFromString(xml,'application/xml')
  if(doc.querySelector('parsererror'))throw Error('Повреждён XML билда.')
  const skillSets=[...doc.querySelectorAll('Skills SkillSet')]
  const active=doc.querySelector('Skills')?.getAttribute('activeSkillSet')
  const scope=skillSets.find(set=>set.getAttribute('id')===active)||skillSets[0]||doc.querySelector('Skills')
  const gems=[...new Set([...(scope?.querySelectorAll('Gem')||[])].filter(gem=>gem.getAttribute('enabled')!=='false').map(gem=>gem.getAttribute('nameSpec')||gem.getAttribute('skillId')).filter(Boolean))]
  const itemSets=[...doc.querySelectorAll('Items ItemSet')]
  const activeItems=doc.querySelector('Items')?.getAttribute('activeItemSet')
  const activeSet=itemSets.find(set=>set.getAttribute('id')===activeItems)||itemSets[0]
  const ids=new Set([...(activeSet?.querySelectorAll('Slot')||[])].map(slot=>slot.getAttribute('itemId')))
  const items=[...doc.querySelectorAll('Items > Item')].filter(item=>!activeSet||ids.has(item.getAttribute('id'))).map(item=>item.textContent.trim()).filter(Boolean)
  return {gems,items,character:doc.querySelector('Build')?.getAttribute('className')||''}
}

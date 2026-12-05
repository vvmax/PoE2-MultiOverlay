import {lizardscaleCoat} from './armour-fixture.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseItem,matchStats,tradeQuery,suggestTradeStats,checkMap,campaignFocus,parseLog,parseRates,inventory,inventoryValue,regexFor} from '../ui/domain.mjs'

export const weapon=`Item Class: Bows
Rarity: Rare
Ash Branch
Dualstring Bow
--------
Physical Damage: 18-36 (augmented)
Elemental Damage: 10-22 (augmented), 10-22 (augmented)
Attacks per Second: 1.50 (augmented)
--------
Item Level: 75
--------
{ Prefix Modifier "Healthy" (Tier: 2) }
+42(40-49) to maximum Life
{ Suffix Modifier "of Skill" (Tier: 3) }
18(16-20)% increased Attack Speed`
export const waystone=`Item Class: Waystones
Rarity: Rare
Hex March
Waystone (Tier 10)
--------
Waystone Tier: 10
--------
Players cannot Regenerate Life, Mana or Energy Shield
Monsters have 110% increased Critical Hit Chance
25% increased Pack Size
--------`

test('English advanced item copy, range normalization and DPS',()=>{
 const item=parseItem(weapon.replaceAll('\n','\r\n'))
 assert.equal(item.base,'Dualstring Bow')
 assert.equal(item.pdps,40.5)
 assert.equal(item.edps,48)
 assert.deepEqual(item.mods.map(row=>[row.text,row.tier]),[['+42 to maximum Life',2],['18% increased Attack Speed',3]])
 const [life]=matchStats(item,[{id:'explicit',entries:[{id:'explicit.life',text:'# to maximum Life'}]}])
 assert.equal(life.id,'explicit.life')
 assert.deepEqual(tradeQuery(item,[life]).query.stats[0].filters,[{id:'explicit.life',value:{min:42}}])
 assert.equal(parseItem('unrelated log'),null)
})
test('combination warnings attach to matching modifiers',()=>{
 const map=parseItem(waystone)
 assert.equal(map.kind,'waystone')
 const result=checkMap(map,[{pattern:'critical && cannot regenerate',level:'danger',reason:'test'}])
 assert.equal(result.status,'danger')
 assert.deepEqual(result.rows.map(row=>row.level),['danger','danger','unknown'])
})
test('Client.txt instance, zone and trading coordinates',()=>{
 const head='2026/11/30 14:08:26 123 [INFO Client 42] '
 assert.equal(parseLog(head+'You have entered The Riverbank.').name,'The Riverbank')
 assert.equal(parseLog(head+'Generating level 75 area "MapCrypt" with seed 1234').seed,'1234')
 const trade=parseLog(head+'@From <Guild> Exile: Hi, I would like to buy your Glass Shank listed for 2 divine in Standard (stash tab "Trade"; position: left 2, top 4)')
 assert.deepEqual([trade.type,trade.player,trade.item,trade.price,trade.league,trade.tab,trade.x,trade.y],['trade','Exile','Glass Shank','2 divine','Standard','Trade',2,4])
 assert.equal(parseLog(head+'@From Exile: Hi friend'),null)
})
test('currency market conversion and unpriced stock',()=>{
 const rates=parseRates({updated:'2026-11-30',data:{core:{primary:'divine',rates:{chaos:2.5},items:[{id:'exalted',name:'Exalted Orb'}]},lines:[{id:'exalted',primaryValue:.02}]}})
 assert.equal(rates[0].chaos,.05)
 assert.deepEqual(inventoryValue(inventory('Exalted Orb; 30\nUnknown; 2'),rates),{total:.6,unknown:['Unknown']})
 assert.throws(()=>inventory('Unknown; -3'))
})
test('search strings escape regex operators',()=>{
 assert.equal(regexFor(['+Fire','Life','!Reflect']),'"\\+Fire|Life" !"Reflect"')
})


test('price check suggests comparable rare affixes and respects explicit query bounds',()=>{
  const item=parseItem(weapon)
  const groups=[{id:'explicit',entries:[
    {id:'explicit.life',text:'# to maximum Life'},
    {id:'explicit.speed',text:'#% increased Attack Speed'}
  ]}]
  const rows=matchStats(item,groups)
  const selected=Object.values(suggestTradeStats(item,rows))
  assert.deepEqual(selected.map(({id,min})=>[id,min]),[['explicit.life',33.6],['explicit.speed',14.4]])
  selected[0].max=48
  const {query}=tradeQuery(item,selected,{status:'any',sameBase:false,itemLevel:true,weaponDps:true,corrupted:true})
  assert.equal(query.type,undefined)
  assert.equal(query.status.option,'any')
  assert.deepEqual(query.stats[0].filters[0].value,{min:33.6,max:48})
  assert.equal(query.filters.type_filters.filters.ilvl.min,75)
  assert.equal(query.filters.equipment_filters.filters.dps.min,79)
  assert.equal(query.filters.misc_filters.filters.corrupted.option,'false')
  assert.throws(()=>tradeQuery(item,[{id:'explicit.life',min:50,max:40}]))
  assert.deepEqual(suggestTradeStats({...item,rarity:'Unique'},rows),{})
})

test('completed campaign objective points to the next area before travel',()=>{
  const route=[
    {id:'miller',zone:'The Riverbank'},
    {id:'renly',zone:'Clearfell Encampment'},
    {id:'beira',zone:'Clearfell'},
    {id:'renly-runes',zone:'Clearfell Encampment'}
  ]
  assert.deepEqual(campaignFocus(route,'The Riverbank').current,[route[0]])
  assert.deepEqual(campaignFocus(route,'The Riverbank',{miller:true}),{current:[],next:route[1]})
  assert.deepEqual(campaignFocus(route,'Clearfell Encampment',{miller:true,renly:true}),{current:[],next:route[2]})
  assert.deepEqual(campaignFocus(route,'Clearfell Encampment',{miller:true,renly:true,beira:true}).current,[route[3]])
})

test('Lizardscale Coat uses local evasion Trade IDs and keeps the body armour category',()=>{
  const armour=parseItem(lizardscaleCoat)
  const catalog=[{id:'explicit',entries:[
    {id:'explicit.stat_2144192055',text:'# to Evasion Rating'},
    {id:'explicit.stat_2106365538',text:'#% increased Evasion Rating'},
    {id:'explicit.stat_53045048',text:'# to Evasion Rating (Local)'},
    {id:'explicit.stat_124859000',text:'#% increased Evasion Rating (Local)'}
  ]}]
  assert(!armour.mods.some(mod=>mod.text.startsWith('Requires:')))
  const mods=matchStats(armour,catalog)
  const selected=Object.values(suggestTradeStats(armour,mods))
  assert.deepEqual(selected.map(mod=>mod.id),['explicit.stat_53045048','explicit.stat_124859000'])
  const {query}=tradeQuery(armour,selected,{sameBase:false})
  assert.equal(query.type,undefined)
  assert.equal(query.filters.type_filters.filters.category.option,'armour.chest')
  assert.deepEqual(query.stats[0].filters.map(filter=>filter.value.min),[47.2,28.8])
  assert.equal(matchStats({...armour,itemClass:'Rings'},catalog)[1].id,'explicit.stat_2144192055')
})

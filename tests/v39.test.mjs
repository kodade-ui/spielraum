import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blank,validate,totals} from '../dist/planner.js';
import {enhanceState} from '../dist/intelligence.js';
import {reconcileMonth,recordPlannedExpense,partStatus,unpayPart} from '../dist/reconciliation.js';
import {reserveSummary,createPot,correctPot,interestRate} from '../dist/reserves.js';
import {parseRate,rateText,monthlyInterest,setPotRate,interestInfo,ratesOf} from '../dist/interest.js';
import {createDepot,setDepotValue,editDepot,depotResult,depotValue} from '../dist/depot.js';

const M='2026-01';
const base=()=>{
  const s=enhanceState(blank());
  s.items.push({id:'sal',title:'Gehalt',amount:300000,type:'income',category:'c7',frequency:'month',start:M,end:'',note:''});
  return s;
};
const withPot=()=>{
  let s=createPot(base(),{name:'Notgroschen',balance:100000,month:M});
  const a=s.pots[0];
  s.items.push({id:'rate',title:'Sparen Notgroschen',amount:5000,type:'saving',category:'c7',frequency:'month',start:M,end:'',note:'',potId:a.id});
  return {s:validate(s),a};
};
const pot=(s,id,m)=>reserveSummary(s,m).pots.find(p=>p.id===id);

test('Zinssatz: Eingabe in Prozent, ganzzahlig in Basispunkten, ungültiges wird abgelehnt',()=>{
  assert.equal(parseRate('2,5'),250);assert.equal(parseRate('2.5 %'),250);assert.equal(parseRate('0,05'),5);assert.equal(parseRate('25'),2500);
  for(const bad of ['','abc','0','26','2,555','-1'])assert.throws(()=>parseRate(bad),/Zinssatz/,bad);
  assert.equal(rateText(250),'2,5 %');assert.equal(rateText(200),'2 %');
  assert.equal(monthlyInterest(100000,250),208);assert.equal(monthlyInterest(0,250),0);assert.equal(monthlyInterest(-500,250),0);
});

test('Zinsen wachsen jeden Monat von selbst auf den Bestand, mit Zinseszins; feste Raten zählen erst im Folgemonat',()=>{
  const {s,a}=withPot(),z=setPotRate(s,a.id,{rate:250,from:M});
  assert.deepEqual(z.pots[0].rates,[{from:M,rate:250}]);
  const jan=pot(z,a.id,M);
  assert.equal(jan.interest,208,'1.000 € × 2,5 % ÷ 12');
  assert.equal(jan.balance,100000+5000+208);
  const feb=pot(z,a.id,'2026-02');
  assert.equal(feb.opening,105208);
  assert.equal(feb.interest,Math.round(105208*250/120000));
  assert.equal(feb.balance,105208+5000+feb.interest);
  assert.equal(reserveSummary(z,'2026-02').interest,feb.interest);
  for(const m of [M,'2026-02','2026-06'])assert.equal(reconcileMonth(z,m).afterOpen,reconcileMonth(s,m).afterOpen,'Monatsbudget bleibt unberührt '+m);
  assert.equal(interestInfo(z,a.id,'2026-02').amount,feb.interest);
  assert.equal(interestInfo(z,a.id,'2026-02').since,M);
});

test('Einmalige Einzahlung zählt im selben Monat zur Basis; Entnahme mindert sie',()=>{
  const {s,a}=withPot(),z=setPotRate(s,a.id,{rate:300,from:M});
  z.items.push({id:'once',title:'Bonus',amount:20000,type:'saving',category:'c7',frequency:'once',start:'2026-02',end:'',note:'',potId:a.id});
  z.items.push({id:'out',title:'Entnahme',amount:10000,type:'income',category:'c7',frequency:'once',start:'2026-02',end:'',note:'',potId:a.id});
  const feb=pot(validate(z),a.id,'2026-02'),open=pot(validate(z),a.id,'2026-02').opening;
  assert.equal(feb.interest,monthlyInterest(open+20000-10000,300));
});

test('Satz ab einem Monat ändern oder beenden: frühere Monate behalten ihren Satz',()=>{
  const {s,a}=withPot();
  let z=setPotRate(s,a.id,{rate:250,from:M});
  assert.throws(()=>setPotRate(z,a.id,{rate:250,from:'2026-03'}),/gilt bereits/);
  z=setPotRate(z,a.id,{rate:300,from:'2026-03'});
  assert.equal(interestRate(z,z.pots[0],'2026-02'),250);assert.equal(interestRate(z,z.pots[0],'2026-03'),300);
  z=setPotRate(z,a.id,{rate:0,from:'2026-05'});
  assert.equal(pot(z,a.id,'2026-05').interest,0);assert.ok(pot(z,a.id,'2026-04').interest>0);
  z=setPotRate(z,a.id,{rate:200,from:'2026-02'});
  assert.deepEqual(z.pots[0].rates,[{from:M,rate:250},{from:'2026-02',rate:200}],'spätere Einträge entfallen');
  assert.throws(()=>setPotRate(s,a.id,{rate:0,from:M}),/keine Zinsen/);
  assert.throws(()=>setPotRate(s,a.id,{rate:250,from:'2026-13'}),/Monat/);
  assert.throws(()=>setPotRate(s,'gibtsnicht',{rate:250,from:M}),/Rücklage/);
});

test('Bestand anpassen setzt die Rechnung neu auf, auch für Zinsen',()=>{
  const {s,a}=withPot(),z=correctPot(setPotRate(s,a.id,{rate:250,from:M}),a.id,'2026-03',200000);
  const mar=pot(z,a.id,'2026-03');
  assert.equal(mar.opening,200000);assert.equal(mar.interest,monthlyInterest(200000,250));
});

test('Einstellung aus 3.8 gilt weiter; gebuchte Gutschriften ersetzen die Rechnung; Ändern übernimmt sie in den Topf',()=>{
  const {s,a}=withPot(),old=structuredClone(s);
  old.settings.interest={rate:250,potIds:[a.id],since:'2026-02'};
  old.pots[0].credits=[{month:'2026-02',amount:999,kind:'interest'}];
  const v=validate(old);
  assert.equal(pot(v,a.id,M).interest,0,'vor since keine Zinsen');
  assert.equal(pot(v,a.id,'2026-02').interest,999,'gebuchte Gutschrift statt Rechnung, nicht doppelt');
  assert.equal(pot(v,a.id,'2026-03').interest,monthlyInterest(pot(v,a.id,'2026-03').opening,250));
  assert.deepEqual(ratesOf(v,v.pots[0]),[{from:'2026-02',rate:250}]);
  const moved=setPotRate(v,a.id,{rate:300,from:'2026-04'});
  assert.equal(moved.settings.interest,undefined);
  assert.deepEqual(moved.pots[0].rates,[{from:'2026-02',rate:250},{from:'2026-04',rate:300}]);
  assert.equal(pot(moved,a.id,'2026-03').interest,pot(v,a.id,'2026-03').interest);
});

test('Validierung: Zinsverlauf und Depot-Felder',()=>{
  const {s}=withPot();
  for(const bad of [[],[{from:M,rate:-1}],[{from:M,rate:2501}],[{from:M,rate:1.5}],[{from:'x',rate:1}],[{from:M,rate:1},{from:M,rate:2}]]){
    const c=structuredClone(s);c.pots[0].rates=bad;
    assert.throws(()=>validate(c),/Backup/,JSON.stringify(bad));
  }
  const c=structuredClone(s);c.pots[0].values=[{month:M,value:1}];
  assert.throws(()=>validate(c),/Backup/,'Werte nur bei Depots');
  const d=createDepot(s,{name:'Welt-ETF',paid:100000,month:M});
  const r=structuredClone(d);r.pots[1].rates=[{from:M,rate:100}];
  assert.throws(()=>validate(r),/Backup/,'keine Zinsen im Depot');
  const k=structuredClone(d);k.pots[1].kind='aktie';
  assert.throws(()=>validate(k),/Backup/);
});

test('Depot: eingezahlt über Topfstand und Sparplan, Wert selbst eingetragen, Gewinn und Prozent',()=>{
  const {s}=withPot();
  let d=createDepot(s,{name:'Welt-ETF',isin:'ie00b4l5y983',paid:100000,month:M,value:110000});
  const dep=d.pots.find(p=>p.kind==='depot');
  assert.equal(dep.isin,'IE00B4L5Y983');assert.deepEqual(dep.values,[{month:M,value:110000}]);
  assert.throws(()=>createDepot(d,{name:'welt-etf',paid:0,month:M}),/gibt es schon/);
  d.items.push({id:'plan',title:'Sparplan',amount:10000,type:'saving',category:'c7',frequency:'month',start:M,end:'',note:'',potId:dep.id});
  d=validate(d);
  assert.equal(totals(d,'2026-02').saving,totals(s,'2026-02').saving+10000,'Sparplan belastet das Budget wie feste Raten');
  const feb=pot(d,dep.id,'2026-02');
  assert.equal(feb.interest,0);
  assert.equal(feb.balance,120000);
  const res=depotResult(dep,feb.balance,'2026-02');
  assert.deepEqual(res,{value:110000,valueMonth:M,paid:120000,gain:-10000,pct:-8.3});
  d=setDepotValue(d,dep.id,'2026-02',131000);
  d=setDepotValue(d,dep.id,'2026-02',132000);
  const dp=d.pots.find(p=>p.id===dep.id);
  assert.equal(dp.values.length,2);assert.deepEqual(depotValue(dp,'2026-03'),{value:132000,month:'2026-02'});assert.equal(depotValue(dp,'2025-12'),null);
  assert.equal(depotResult(dp,120000,'2026-02').pct,10);
  d=editDepot(d,dep.id,{name:'Welt-ETF Sparplan',isin:''});
  assert.equal(d.pots.find(p=>p.id===dep.id).isin,undefined);
  const legacy=structuredClone(d);legacy.settings.interest={rate:250,potIds:[dep.id],since:M};
  assert.equal(interestRate(validate(legacy),dep,M),0,'Depots bekommen keine Zinsen');
  assert.throws(()=>setDepotValue(d,dep.id,M,-1),/Wert/);
  assert.throws(()=>setDepotValue(d,'x',M,1),/Depot/);
});

test('Einzelposten: einzeln abhaken, ganze Rechnung hakt offene Teile einzeln ab, Rücknahme je Teil',()=>{
  const s=validate({...base(),items:[...base().items,{id:'net',title:'Internet',amount:5000,type:'expense',category:'c6',frequency:'month',start:M,end:'',note:'',pace:'fixed',parts:[{id:'dsl',title:'DSL',amount:3401},{id:'mob',title:'Handy',amount:1599}]}]});
  const item=()=>reconcileMonth(cur,M).links.find(i=>i.id==='net');
  let cur=recordPlannedExpense(s,'net',M,{part:'dsl',date:M+'-05'});
  assert.deepEqual(partStatus(item()).map(p=>[p.key,p.done]),[['dsl',true],['mob',false]]);
  assert.equal(item().open,1599);
  assert.throws(()=>recordPlannedExpense(cur,'net',M,{part:'dsl',date:M+'-05'}),/bereits/);
  assert.throws(()=>recordPlannedExpense(cur,'net',M,{part:'zzz',date:M+'-05'}),/gibt es/);
  cur=recordPlannedExpense(cur,'net',M,{complete:true,date:M+'-06'});
  assert.equal(item().open,0);
  assert.deepEqual(item().payments.map(x=>[x.partKey,x.amount]),[['dsl',3401],['mob',1599]]);
  cur=unpayPart(cur,'net',M,'dsl');
  assert.equal(item().open,3401);
  assert.throws(()=>unpayPart(cur,'net',M,'dsl'),/keine eigene Zahlung/);
  assert.equal(reconcileMonth(cur,'2026-02').links.find(i=>i.id==='net').parts.length,2,'Teile sind jeden Monat wieder da');
  const plain=recordPlannedExpense(s,'net',M,{amount:1000,date:M+'-02'});
  cur=recordPlannedExpense(plain,'net',M,{complete:true,date:M+'-03'});
  assert.deepEqual(reconcileMonth(cur,M).links.find(i=>i.id==='net').payments.map(x=>x.partKey),[undefined,undefined],'passt die Summe der Teile nicht zum offenen Betrag, eine Zahlung ohne Teil');
  assert.ok(partStatus(reconcileMonth(cur,M).links.find(i=>i.id==='net')).every(p=>p.done));
  const bad=structuredClone(s);bad.items[1].parts[0].id='';
  assert.throws(()=>validate(bad),/Backup/);
});

test('Nachprüfung: Werte nicht vor dem Depotstart, 3.8-Zinsen auch früher abschaltbar, Umhängen löst den Teil',async()=>{
  const {s,a}=withPot();
  const d=createDepot(s,{name:'ETF',paid:1000,month:'2026-03'}),dep=d.pots.find(p=>p.kind==='depot');
  assert.throws(()=>setDepotValue(d,dep.id,'2026-02',5),/startet erst später/);
  const old=structuredClone(s);old.settings.interest={rate:250,potIds:[a.id],since:'2026-02'};
  const off=setPotRate(validate(old),a.id,{rate:0,from:M});
  assert.equal(pot(off,a.id,'2026-03').interest,0);
  const {saveActual}=await import('../dist/actuals.js');
  const t=validate({...base(),items:[...base().items,{id:'net',title:'Internet',amount:5000,type:'expense',category:'c6',frequency:'month',start:M,end:'',note:'',pace:'fixed',parts:[{title:'DSL',amount:3000},{title:'Handy',amount:2000}]},{id:'str',title:'Strom',amount:5000,type:'expense',category:'c6',frequency:'month',start:M,end:'',note:'',pace:'fixed',parts:[{title:'A',amount:3000},{title:'B',amount:2000}]}]});
  let cur=recordPlannedExpense(t,'net',M,{part:'#0',date:M+'-05'});
  const x=cur.actualExpenses.at(-1);assert.equal(x.partKey,'#0');
  cur=saveActual(cur,{planItemId:'str',planGroupId:'str'},x.id);
  assert.equal(cur.actualExpenses.find(e=>e.id===x.id).partKey,undefined);
  assert.ok(!partStatus(reconcileMonth(cur,M).links.find(i=>i.id==='str'))[0].done,'Teil A von Strom bleibt offen');
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blank,validate,upsertItem,totals} from '../dist/planner.js';
import {enhanceState} from '../dist/intelligence.js';
import {reconcileMonth} from '../dist/reconciliation.js';
import {reserveSummary,createPot,correctPot} from '../dist/reserves.js';
import {parseRate,rateText,monthlyInterest,interestFor,bookInterest,pendingInterest,bookPending,saveInterest,clearInterest} from '../dist/interest.js';

const M='2026-01';
const base=()=>{
  const s=enhanceState(blank());
  s.items.push({id:'sal',title:'Gehalt',amount:300000,type:'income',category:'c7',frequency:'month',start:M,end:'',note:''});
  return s;
};
const bill=(extra={})=>({id:'tel',title:'Telekom',amount:6000,type:'expense',category:'c6',frequency:'month',start:M,end:'',note:'',pace:'fixed',...extra});

test('Rechnung in Einzelposten: Summe muss genau den Betrag ergeben, mindestens zwei Teile, nur Ausgaben',()=>{
  const ok=base();ok.items.push(bill({parts:[{title:'Mobilfunk',amount:2000},{title:'Internet',amount:4000}]}));
  assert.doesNotThrow(()=>validate(structuredClone(ok)));
  for(const parts of [[{title:'a',amount:2000},{title:'b',amount:3999}],[{title:'nur eins',amount:6000}],[{title:'',amount:3000},{title:'b',amount:3000}],[{title:'a',amount:0},{title:'b',amount:6000}],[{title:'a',amount:3000.5},{title:'b',amount:2999.5}]]){
    const s=base();s.items.push(bill({parts}));
    assert.throws(()=>validate(s),/Backup/,JSON.stringify(parts));
  }
  const inc=base();inc.items.push({...bill({parts:[{title:'a',amount:3000},{title:'b',amount:3000}]}),type:'income',id:'x'});
  assert.throws(()=>validate(inc));
});

test('Einzelposten bleiben beim Planen erhalten, erscheinen im Abgleich und fallen bei einer Änderung ohne Teile weg',()=>{
  let s=base();
  s=upsertItem(s,bill({parts:[{title:'Mobilfunk',amount:2000},{title:'Internet',amount:4000}]}),null,M);
  const id=s.items.find(i=>i.title==='Telekom').id;
  const link=reconcileMonth(s,M).links.find(i=>i.id===id);
  assert.equal(link.parts.length,2);
  assert.equal(link.open,6000);
  // Neue Fassung ab März ohne Gliederung: Januar/Februar behalten ihre Teile.
  const {parts,...flat}=bill({amount:6500});
  s=upsertItem(s,flat,id,'2026-03');
  assert.equal(reconcileMonth(s,'2026-02').links.find(i=>i.title==='Telekom').parts.length,2);
  assert.equal(reconcileMonth(s,'2026-03').links.find(i=>i.title==='Telekom').parts,undefined);
  assert.equal(totals(s,'2026-03').expense,6500);
});

test('Zinssatz: Eingabe in Prozent, ganzzahlig in Basispunkten, ungültiges wird abgelehnt',()=>{
  assert.equal(parseRate('2,5'),250);assert.equal(parseRate('2.5 %'),250);assert.equal(parseRate('3'),300);assert.equal(parseRate('0,05'),5);assert.equal(parseRate('25'),2500);
  for(const bad of ['','abc','0','0,00','26','2,555','-1','1,2,3'])assert.throws(()=>parseRate(bad),/Zinssatz/,bad);
  assert.equal(rateText(250),'2,5 %');assert.equal(rateText(200),'2 %');assert.equal(rateText(5),'0,05 %');assert.equal(rateText(1000),'10 %');
  assert.equal(monthlyInterest(100000,250),208);assert.equal(monthlyInterest(100208,250),209);assert.equal(monthlyInterest(0,250),0);assert.equal(monthlyInterest(-500,250),0);
});

const withPots=()=>{
  let s=createPot(base(),{name:'Notgroschen',balance:100000,month:M});
  s=createPot(s,{name:'Urlaub',balance:50000,month:M});
  const [a,b]=s.pots;
  s.items.push({id:'rate',title:'Sparen Notgroschen',amount:5000,type:'saving',category:'c7',frequency:'month',start:M,end:'',note:'',potId:a.id});
  return {s:validate(s),a,b};
};

test('Zinsen: nur gewählte Töpfe, Basis ist Anfang des Monats, Raten zählen erst im Folgemonat',()=>{
  let {s,a}=withPots();
  s=saveInterest(s,{rate:250,potIds:[a.id],since:M});
  const jan=interestFor(s,M);
  assert.equal(jan.pots.length,1);
  assert.equal(jan.pots[0].basis,100000);
  assert.equal(jan.pots[0].amount,208);
  assert.equal(jan.total,208);
  const feb=interestFor(s,'2026-02');
  assert.equal(feb.pots[0].basis,105000,'Rate von Januar ist im Februar angelegt');
});

test('Gutschrift: einmal je Topf und Monat, erhöht den Topf zum Monatsende, berührt das Monatsbudget nicht',()=>{
  let {s,a,b}=withPots();
  s=saveInterest(s,{rate:250,potIds:[a.id,b.id],since:M});
  const freeBefore=reconcileMonth(s,M).afterOpen,potBefore=reserveSummary(s,M).pots.find(p=>p.id===a.id);
  const r=bookInterest(s,M);
  assert.equal(r.amount,208+104,'Notgroschen 2,08 + Urlaub 1,04');
  const after=reserveSummary(r.state,M).pots.find(p=>p.id===a.id);
  assert.equal(after.opening,potBefore.opening,'Anfang bleibt');
  assert.equal(after.balance,potBefore.balance+208,'Ende enthält die Zinsen');
  assert.equal(after.interest,208);
  assert.equal(reserveSummary(r.state,'2026-02').pots.find(p=>p.id===a.id).opening,potBefore.balance+208,'Anfang Februar enthält sie');
  assert.equal(reconcileMonth(r.state,M).afterOpen,freeBefore,'Budget unverändert');
  assert.equal(totals(r.state,M).remaining,totals(s,M).remaining);
  assert.throws(()=>bookInterest(r.state,M),/nichts gutzuschreiben/,'keine Doppelbuchung');
  assert.equal(r.state.pots.find(p=>p.id===a.id).credits.length,1);
  assert.equal(s.pots.find(p=>p.id===a.id).credits,undefined,'Ausgangsstand unverändert');
});

test('Offene Monate werden der Reihe nach mit Zinseszins gebucht; ausgeschaltet bleibt Gebuchtes',()=>{
  let {s,a}=withPots();
  s=saveInterest(s,{rate:250,potIds:[a.id],since:M});
  const p=pendingInterest(s,'2026-03');
  assert.deepEqual(p.months.map(x=>x.month),['2026-01','2026-02','2026-03']);
  const booked=bookPending(s,'2026-03');
  assert.equal(booked.months,3);assert.equal(booked.amount,p.total);
  const credits=booked.state.pots.find(x=>x.id===a.id).credits;
  assert.deepEqual(credits.map(c=>c.amount),[208,Math.round((105000+208)*250/120000),Math.round((110000+208+Math.round((105000+208)*250/120000))*250/120000)]);
  assert.equal(pendingInterest(booked.state,'2026-03').months.length,0,'danach nichts mehr offen');
  assert.equal(pendingInterest(booked.state,'2026-04').months.length,1);
  const off=clearInterest(booked.state);
  assert.equal(off.settings.interest,undefined);
  assert.equal(off.pots.find(x=>x.id===a.id).credits.length,3);
  assert.equal(pendingInterest(off,'2026-06').months.length,0);
});

test('Zinsen: Prüfung der Einstellung und der gespeicherten Gutschriften; neuer Bestand ersetzt ältere Gutschriften',()=>{
  const {s,a}=withPots();
  assert.throws(()=>saveInterest(s,{rate:0,potIds:[a.id],since:M}),/Zinssatz/);
  assert.throws(()=>saveInterest(s,{rate:250,potIds:[],since:M}),/Rücklage/);
  assert.throws(()=>saveInterest(s,{rate:250,potIds:['gibtsnicht'],since:M}),/Rücklage/);
  assert.throws(()=>saveInterest(s,{rate:250,potIds:[a.id],since:'2026-13'}),/Monat/);
  const dup=structuredClone(s);dup.pots[0].credits=[{month:M,amount:5,kind:'interest'},{month:M,amount:6,kind:'interest'}];
  assert.throws(()=>validate(dup));
  for(const bad of [{month:M,amount:0,kind:'interest'},{month:M,amount:1.5,kind:'interest'},{month:'x',amount:1,kind:'interest'},{month:M,amount:1,kind:'bonus'}]){
    const c=structuredClone(s);c.pots[0].credits=[bad];
    assert.throws(()=>validate(c),/Backup/,JSON.stringify(bad));
  }
  let withC=saveInterest(s,{rate:250,potIds:[a.id],since:M});
  withC=bookInterest(withC,M).state;
  const before=reserveSummary(withC,'2026-03').pots.find(p=>p.id===a.id).balance;
  const fixed=correctPot(withC,a.id,'2026-02',200000);
  const after=reserveSummary(fixed,'2026-03').pots.find(p=>p.id===a.id);
  assert.equal(after.balance,210000,'Anfang Februar 2.000 € plus Raten von Februar und März; Januar-Zinsen zählen nicht mehr');
  assert.notEqual(after.balance,before);
  const rt=validate(JSON.parse(JSON.stringify(withC)));
  assert.equal(rt.settings.interest.rate,250);
});

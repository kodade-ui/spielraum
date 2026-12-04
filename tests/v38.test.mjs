import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blank,validate,upsertItem,totals} from '../dist/planner.js';
import {enhanceState} from '../dist/intelligence.js';
import {reconcileMonth} from '../dist/reconciliation.js';
import {reserveSummary,createPot,correctPot} from '../dist/reserves.js';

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


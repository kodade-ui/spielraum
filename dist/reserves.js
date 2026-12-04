import {validate,uid,currentMonth,shiftMonth,validMonth,projected,legacyAnnual} from './planner.js';
export const RESERVE_BACKUP_KEY='spielraum.before-reserves-2026-09';
export function checkpointFor(pot,month){
  return [...pot.checkpoints].filter(c=>c.month<=month).sort((a,b)=>b.month.localeCompare(a.month))[0]||null;
}
// Ab 3.9: Zinssatz eines Topfs im Monat (Basispunkte pro Jahr). Eigener Verlauf pots[].rates = [{from, rate}];
// ältere Einstellung aus 3.8 (settings.interest mit Auswahl der Töpfe) gilt weiter, solange der Topf keinen eigenen Verlauf hat.
export function interestRate(state,pot,month){
  if(pot.kind==='depot')return 0;
  if(Array.isArray(pot.rates)&&pot.rates.length){
    const r=pot.rates.filter(x=>x.from<=month).sort((a,b)=>b.from.localeCompare(a.from))[0];
    return r?r.rate:0;
  }
  const legacy=state.settings?.interest;
  return legacy&&legacy.rate>0&&Array.isArray(legacy.potIds)&&legacy.potIds.includes(pot.id)&&month>=legacy.since?legacy.rate:0;
}
// Ganzzahlig und kaufmännisch gerundet: Cent × Basispunkte ÷ (12 × 10 000).
export const monthlyInterest=(basis,rate)=>basis>0&&rate>0?Math.round(basis*rate/120000):0;
export function reserveSummary(state,month){
  const pots=(state.pots||[]).map(p=>({...p,checkpoint:checkpointFor(p,month),opening:0,deposits:0,withdrawals:0,interest:0,balance:0,movements:[]}));
  const eligible=pots.filter(p=>p.checkpoint),first=eligible.map(p=>p.checkpoint.month).sort()[0];
  if(first){
    for(const p of eligible)p.balance=p.checkpoint.balance;
    for(let m=first;m<=month;m=shiftMonth(m,1)){
      if(m===month)for(const p of eligible)p.opening=p.balance;
      // Zinsbasis je Topf: Stand zu Monatsbeginn plus einmalige Ein- und Auszahlungen; feste Raten gehen erst Ende M ab.
      const start=new Map(eligible.map(p=>[p.id,p.balance])),oneOff=new Map();
      for(const i of projected(state,m)){
        if(!i.potId)continue;
        const p=pots.find(p=>p.id===i.potId);
        if(!p?.checkpoint||m<p.checkpoint.month)continue;
        const delta=i.type==='saving'?i.monthlyAmount:-i.monthlyAmount;
        p.balance+=delta;
        if(i.type!=='saving'||i.frequency==='once')oneOff.set(p.id,(oneOff.get(p.id)||0)+delta);
        if(m===month){
          p.movements.push(i);
          if(delta>=0)p.deposits+=delta;
          else p.withdrawals-=delta;
        }
      }
      // Ab 3.8: Zinsgutschriften gelten zum Ende ihres Monats, nie vor dem Stand des Topfs und nicht im Monatsbudget.
      for(const p of eligible){
        if(m<p.checkpoint.month)continue;
        const credited=(p.credits||[]).filter(c=>c.month===m);
        for(const c of credited){
          p.balance+=c.amount;
          if(m===month)p.interest+=c.amount;
        }
        // Ab 3.9: Zinsen wachsen von selbst zum Monatsende zu (berechnet, nicht gespeichert). Schon gebuchte Gutschriften aus 3.8 ersetzen die Rechnung.
        if(credited.length)continue;
        const amount=monthlyInterest(Math.max(0,(start.get(p.id)??0)+(oneOff.get(p.id)||0)),interestRate(state,p,m));
        if(!amount)continue;
        p.balance+=amount;
        if(m===month)p.interest+=amount;
      }
    }
  }
  return {pots,interest:pots.reduce((n,p)=>n+p.interest,0),opening:pots.reduce((n,p)=>n+p.opening,0),deposits:pots.reduce((n,p)=>n+p.deposits,0),withdrawals:pots.reduce((n,p)=>n+p.withdrawals,0),balance:pots.reduce((n,p)=>n+p.balance,0)};
}
export function createPot(state,{name,balance=0,month=currentMonth(),color='#7c6bd6',goal=0,note=''}){
  const n=structuredClone(state);
  n.pots??=[];
  name=String(name).trim();
  if(!name)throw Error('Bitte einen Namen für den Topf eingeben.');
  if(n.pots.some(p=>p.name.toLocaleLowerCase('de')===name.toLocaleLowerCase('de')))throw Error('Diesen Topfnamen gibt es schon.');
  n.pots.push({id:uid(),name,color,goal,note,checkpoints:[{month,balance}]});
  return validate(n);
}
export function correctPot(state,id,month,balance){
  const n=structuredClone(state),pot=n.pots.find(p=>p.id===id);
  if(!pot)throw Error('Dieser Topf ist nicht mehr vorhanden.');
  if(!validMonth(month))throw Error('Bitte einen gültigen Monat wählen.');
  // Ein Startbestand von 0 € in einem späteren Monat (z. B. aus dem Wunsch-Fahrplan) ist nur eine Startmarke.
  // Trägt man davor einen echten Bestand ein, würde sie ihn sonst wieder auf 0 € zurücksetzen.
  const first=pot.checkpoints.map(c=>c.month).sort()[0];
  pot.checkpoints=pot.checkpoints.filter(c=>c.month!==month&&!(c.month===first&&first>month&&c.balance===0));
  pot.checkpoints.push({month,balance});
  pot.checkpoints.sort((a,b)=>a.month.localeCompare(b.month));
  return validate(n);
}
// Später eingetragene Bestände: Sie gelten ab ihrem Monat und ersetzen dort den fortgeschriebenen Wert.
export function laterCheckpoints(pot,month){
  return pot.checkpoints.filter(c=>c.month>month).sort((a,b)=>a.month.localeCompare(b.month));
}
export function reserveForecast(state,month,count=6){
  return Array.from({length:count},(_,i)=>shiftMonth(month,i)).filter(validMonth).map(m=>({month:m,...reserveSummary(state,m)}));
}
// Timing is optional and never changes the full-month planning calculation.
export function paymentSchedule(state,month){
  const last=new Date(Number(month.slice(0,4)),Number(month.slice(5)),0).getDate();
  return projected(state,month).filter(i=>i.type!=='income'||i.potId).map(i=>({...i,day:!legacyAnnual(i)&&i.paymentDay?Math.min(last,i.paymentDay):null,kind:i.potId&&i.type==='income'?'withdrawal':i.type==='saving'?'deposit':'expense'})).sort((a,b)=>(a.day??32)-(b.day??32)||a.title.localeCompare(b.title,'de'));
}

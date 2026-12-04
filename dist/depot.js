// Depot (ab 3.9): ein Topf mit kind:'depot'. Geld fließt wie bei Rücklagen über die vorhandenen Wege hinein und heraus
// (Sparplan = feste Rate, Einmalkauf = Einzahlung, Verkauf = Entnahme), es gilt also dasselbe Zeitmodell. Der Topfstand ist
// darum „eingezahlt“. Den Kurswert trägt der Nutzer selbst ein (values = [{month, value}], Cent); die App ruft keine Kurse ab,
// damit kein externer Dienst erfährt, was im Depot liegt. Keine Zinsen auf Depots.
import {validate,validMonth} from './planner.js';
import {createPot} from './reserves.js';

export const isDepot=p=>p?.kind==='depot';
const cleanIsin=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,12);

// Zuletzt eingetragener Wert bis einschließlich month.
export function depotValue(pot,month){
  const v=(pot.values||[]).filter(x=>x.month<=month).sort((a,b)=>b.month.localeCompare(a.month))[0];
  return v?{value:v.value,month:v.month}:null;
}
// Wert gegen eingezahlt; ohne eingetragenen Wert keine Aussage.
export function depotResult(pot,paid,month){
  const v=depotValue(pot,month);
  if(!v)return {value:null,valueMonth:'',paid,gain:null,pct:null};
  const gain=v.value-paid;
  return {value:v.value,valueMonth:v.month,paid,gain,pct:paid>0?Math.round(gain/paid*1000)/10:null};
}

export function createDepot(state,{name,isin='',paid=0,month,value=null}){
  if(!validMonth(month))throw Error('Bitte einen gültigen Monat wählen.');
  if(!Number.isSafeInteger(paid)||paid<0)throw Error('Bitte einen eingezahlten Betrag von 0 oder mehr eingeben.');
  const before=new Set((state.pots||[]).map(p=>p.id)),n=structuredClone(createPot(state,{name,balance:paid,month,color:'#8e3a5c'}));
  const pot=n.pots.find(p=>!before.has(p.id));
  pot.kind='depot';
  const code=cleanIsin(isin);
  if(code)pot.isin=code;
  if(value!==null){
    if(!Number.isSafeInteger(value)||value<0)throw Error('Bitte einen Wert von 0 oder mehr eingeben.');
    pot.values=[{month,value}];
  }
  return validate(n);
}
export function editDepot(state,id,{name,isin=''}){
  const n=structuredClone(state),pot=n.pots.find(p=>p.id===id&&isDepot(p));
  if(!pot)throw Error('Dieses Depot gibt es nicht mehr.');
  const title=String(name||'').trim().slice(0,80);
  if(!title)throw Error('Bitte einen Namen eingeben.');
  if(n.pots.some(p=>p.id!==id&&p.name.toLowerCase()===title.toLowerCase()))throw Error('Diesen Namen gibt es schon.');
  pot.name=title;
  const code=cleanIsin(isin);
  if(code)pot.isin=code;
  else delete pot.isin;
  return validate(n);
}
// Wert für einen Monat eintragen oder ersetzen (je Monat ein Wert).
export function setDepotValue(state,id,month,value){
  if(!validMonth(month))throw Error('Bitte einen gültigen Monat wählen.');
  if(!Number.isSafeInteger(value)||value<0||value>100000000000)throw Error('Bitte einen Wert von 0 oder mehr eingeben.');
  const n=structuredClone(state),pot=n.pots.find(p=>p.id===id&&isDepot(p));
  if(!pot)throw Error('Dieses Depot gibt es nicht mehr.');
  const first=pot.checkpoints.map(c=>c.month).sort()[0];
  if(month<first)throw Error('Das Depot startet erst später. Bitte einen Monat ab dem ersten Bestand wählen.');
  pot.values=[...(pot.values||[]).filter(v=>v.month!==month),{month,value}].sort((a,b)=>a.month.localeCompare(b.month));
  return validate(n);
}

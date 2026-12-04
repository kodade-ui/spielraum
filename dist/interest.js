// Zinsen auf Rücklagen (ab 3.9 automatisch). Jede Rücklage hat ihren eigenen Zinssatz mit Verlauf: pots[].rates = [{from, rate}]
// (rate in Basispunkten pro Jahr, 100 = 1 %; rate 0 = ab diesem Monat keine Zinsen). Die Zinsen werden nicht gespeichert, sondern
// in reserveSummary je Monat berechnet: Basis = „Anfang M“ des Topfs (Monatsbeginn plus einmalige Ein- und Auszahlungen),
// Gutschrift zum Ende von M, mit Zinseszins. Das Monatsbudget („Frei“) bleibt unberührt.
// 3.8 hatte settings.interest (ein Satz für ausgewählte Töpfe) und gebuchte Gutschriften pots[].credits. Beides gilt weiter:
// Gutschriften ersetzen die Rechnung in ihrem Monat, settings.interest gilt für Töpfe ohne eigenen Verlauf.
import {validate,validMonth} from './planner.js';
import {interestRate,reserveSummary} from './reserves.js';
export {monthlyInterest} from './reserves.js';

export const MAX_RATE=2500;
export const PRESETS=[100,150,200,250,300];

// „2,5“ oder „2.5“ oder „2,50 %“ → 250 (Basispunkte). Höchstens zwei Nachkommastellen, 0,01 % bis 25 %.
export function parseRate(text){
  const s=String(text??'').trim().replace(/\s|%/g,'');
  if(!/^\d{1,2}([.,]\d{1,2})?$/.test(s))throw Error('Bitte einen Zinssatz wie 2,5 eingeben (Prozent pro Jahr).');
  const [w,f='']=s.replace(',','.').split('.'),bp=Number(w)*100+Number((f+'00').slice(0,2));
  if(bp<1||bp>MAX_RATE)throw Error('Bitte einen Zinssatz zwischen 0,01 und 25 Prozent eingeben.');
  return bp;
}
export const rateText=bp=>(bp/100).toFixed(2).replace('.',',').replace(/,?0+$/,'').replace(/^$/,'0')+' %';

// Wirksamer Verlauf eines Topfs, auch wenn er noch aus der Einstellung von 3.8 kommt.
export function ratesOf(state,pot){
  if(Array.isArray(pot.rates)&&pot.rates.length)return [...pot.rates].sort((a,b)=>a.from.localeCompare(b.from));
  const legacy=state.settings?.interest;
  return legacy&&Array.isArray(legacy.potIds)&&legacy.potIds.includes(pot.id)?[{from:legacy.since,rate:legacy.rate}]:[];
}

// Für die Anzeige: Satz im Monat, seit wann er gilt, Zinsen dieses Monats (zum Monatsende) und geplante spätere Änderung.
export function interestInfo(state,potId,month){
  const pot=(state.pots||[]).find(p=>p.id===potId);
  if(!pot)return null;
  const rates=ratesOf(state,pot),current=rates.filter(r=>r.from<=month).at(-1)||null,next=rates.find(r=>r.from>month)||null;
  const summary=reserveSummary(state,month).pots.find(p=>p.id===potId);
  return {rate:interestRate(state,pot,month),since:current?.from||'',next,amount:summary?.interest||0};
}

// Satz ab einem Monat festlegen (rate 0 = keine Zinsen mehr). Frühere Monate behalten ihren Satz, spätere Einträge entfallen,
// weil „ab Monat“ ab dann gelten soll. Eine Einstellung aus 3.8 wird für diesen Topf in den eigenen Verlauf übernommen.
export function setPotRate(state,potId,{rate,from}){
  if(!validMonth(from))throw Error('Bitte einen gültigen Monat wählen.');
  if(!Number.isSafeInteger(rate)||rate<0||rate>MAX_RATE)throw Error('Bitte einen Zinssatz zwischen 0,01 und 25 Prozent eingeben.');
  const n=structuredClone(state),pot=n.pots.find(p=>p.id===potId);
  if(!pot)throw Error('Diese Rücklage gibt es nicht mehr.');
  const rates=ratesOf(state,pot).filter(r=>r.from<from);
  const before=rates.at(-1)?.rate||0;
  if(rate===before&&!ratesOf(state,pot).some(r=>r.from>=from))throw Error(rate?'Dieser Zinssatz gilt bereits.':'Für diese Rücklage sind keine Zinsen eingerichtet.');
  if(rate||rates.length)rates.push({from,rate});
  if(rates.length)pot.rates=rates;
  else delete pot.rates;
  const legacy=n.settings.interest;
  if(legacy?.potIds?.includes(potId)){
    legacy.potIds=legacy.potIds.filter(id=>id!==potId);
    if(!legacy.potIds.length)delete n.settings.interest;
  }
  return validate(n);
}

// Zinsen auf Rücklagen (ab 3.8). Der Nutzer wählt den Zinssatz und die Töpfe, die zur verzinsten Summe zählen.
// Die App rechnet vor, bucht aber nichts von selbst: Gutschriften entstehen nur per Tipp und lassen sich rückgängig machen.
// Modell: Zinsen für den Monat M = Basis × Satz ÷ 12, Basis = „Anfang M“ des Topfs (Monatsanfang plus einmalige Ein- und
// Auszahlungen im Monat; die festen Raten gehen erst Ende M ab und zählen erst im Folgemonat). Die Gutschrift gehört zum
// Monat M, erhöht den Topf zum Ende von M (Anfang M+1 enthält sie) und berührt das Monatsbudget nicht.
// Gespeichert: settings.interest = {rate (Basispunkte p. a., 100 = 1 %), potIds, since (erster Monat)}; pots[].credits = [{month, amount, kind:'interest'}].
import {validate,validMonth,shiftMonth,currentMonth} from './planner.js';
import {reserveSummary} from './reserves.js';

export const MAX_RATE=2500;
export const PRESETS=[100,150,200,250,300];

// „2,5“ oder „2.5“ oder „2,50 %“ → 250 (Basispunkte). Höchstens zwei Nachkommastellen, 0,01 % bis 25 %.
export function parseRate(text){
  const s=String(text??'').trim().replace(/\s|%/g,'');
  if(!/^\d{1,2}([.,]\d{1,2})?$/.test(s))throw Error('Bitte einen Zinssatz wie 2,5 eingeben (Prozent pro Jahr).');
  const [w,f=''] =s.replace(',','.').split('.'),bp=Number(w)*100+Number((f+'00').slice(0,2));
  if(bp<1||bp>MAX_RATE)throw Error('Bitte einen Zinssatz zwischen 0,01 und 25 Prozent eingeben.');
  return bp;
}
export const rateText=bp=>(bp/100).toFixed(2).replace('.',',').replace(/,?0+$/,'').replace(/^$/,'0')+' %';
// Ganzzahlig und kaufmännisch gerundet: Cent × Basispunkte ÷ (12 × 10 000).
export const monthlyInterest=(basis,rate)=>basis>0&&rate>0?Math.round(basis*rate/120000):0;
export const basisOf=p=>Math.max(0,p.opening+p.movements.reduce((n,i)=>n+(i.type==='income'?-i.monthlyAmount:i.frequency==='once'?i.monthlyAmount:0),0));
export const interestOn=state=>{
  const c=state.settings?.interest;
  return c&&c.rate>0&&Array.isArray(c.potIds)&&c.potIds.length?c:null;
};

// Was der gewählte Satz für den Monat ergibt, je Topf; booked = für diesen Monat schon gutgeschrieben.
export function interestFor(state,month){
  const c=interestOn(state);
  if(!c)return {rate:0,pots:[],total:0,open:0};
  const sel=new Set(c.potIds),pots=reserveSummary(state,month).pots.filter(p=>sel.has(p.id)&&p.checkpoint).map(p=>{
    const basis=basisOf(p),booked=(p.credits||[]).find(x=>x.month===month);
    return {id:p.id,name:p.name,color:p.color,basis,amount:monthlyInterest(basis,c.rate),booked:!!booked,bookedAmount:booked?.amount||0};
  });
  return {rate:c.rate,pots,total:pots.reduce((n,p)=>n+p.amount,0),open:pots.filter(p=>!p.booked).reduce((n,p)=>n+p.amount,0)};
}

// Zinsen für einen Monat gutschreiben: je gewähltem Topf höchstens einmal, nur wenn der Betrag größer als 0 ist.
export function bookInterest(state,month){
  if(!validMonth(month))throw Error('Bitte einen gültigen Monat wählen.');
  const c=interestOn(state);
  if(!c)throw Error('Es sind keine Zinsen eingerichtet.');
  const n=structuredClone(state),calc=interestFor(state,month);
  let booked=0;
  for(const x of calc.pots){
    if(x.booked||x.amount<=0)continue;
    const pot=n.pots.find(p=>p.id===x.id);
    pot.credits=[...(pot.credits||[]),{month,amount:x.amount,kind:'interest'}].sort((a,b)=>a.month.localeCompare(b.month));
    booked+=x.amount;
  }
  if(!booked)throw Error('Für '+month+' gibt es nichts gutzuschreiben.');
  return {state:validate(n),amount:booked};
}

// Offene Monate (seit „since“ bis einschließlich upto, standardmäßig der letzte volle Monat), der Reihe nach durchgerechnet:
// Zinsen eines Monats erhöhen die Basis des nächsten, sobald sie gutgeschrieben sind. total = Summe über alle offenen Monate.
export function pendingInterest(state,upto=shiftMonth(currentMonth(),-1)){
  const c=interestOn(state);
  if(!c||!validMonth(c.since)||!validMonth(upto))return {months:[],total:0};
  const months=[];
  let cur=state,total=0;
  for(let m=c.since;m<=upto&&months.length<120;m=shiftMonth(m,1)){
    if(interestFor(cur,m).open<=0)continue;
    const r=bookInterest(cur,m);
    months.push({month:m,amount:r.amount});
    total+=r.amount;
    cur=r.state;
  }
  return {months,total};
}
export function bookPending(state,upto){
  const p=pendingInterest(state,upto);
  let cur=state;
  for(const x of p.months)cur=bookInterest(cur,x.month).state;
  return {state:cur,months:p.months.length,amount:p.total};
}

// Einstellung speichern. since = erster Monat, für den Zinsen vorgeschlagen werden (nie vor dem Start der Töpfe sinnvoll).
export function saveInterest(state,{rate,potIds,since}){
  const n=structuredClone(state);
  if(!Number.isSafeInteger(rate)||rate<1||rate>MAX_RATE)throw Error('Bitte einen Zinssatz zwischen 0,01 und 25 Prozent eingeben.');
  const ids=[...new Set(potIds)].filter(id=>n.pots.some(p=>p.id===id));
  if(!ids.length)throw Error('Bitte mindestens eine Rücklage auswählen, die verzinst wird.');
  if(!validMonth(since))throw Error('Bitte einen gültigen Monat wählen.');
  n.settings.interest={rate,potIds:ids,since};
  return validate(n);
}
export function clearInterest(state){
  const n=structuredClone(state);
  delete n.settings.interest;
  return validate(n);
}

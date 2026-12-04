// Bereich „Sparen“ (ab 3.3, Anordnung 3.4): zuerst Rücklagen (Gesamtstand, Aufteilung, Zeilen), dann Ziele als Kacheln mit Ring.
// Geld kommt per fester Monatsrate oder per Einzahlung, wann es passt. Jahreskosten lassen sich glätten.
// Rechnet nur über Fachfunktionen: reserveSummary, goalProgress, reconcileMonth, goals.js (Raten) und sinking.js.
import {euro,amountText,monthName,shiftMonth,currentMonth,totals,projected,money,fieldMoney,validMonth} from './planner.js';
import {reserveSummary} from './reserves.js';
import {goalProgress,monthsBetween,potRate,planRate,applyRate,addDeposit,ensureGoalPot,createGoal,saveGoal,withoutRates,rateMonths,skipRate,resumeRate} from './goals.js';
import {reconcileMonth} from './reconciliation.js';
import {sinkingCandidates,sinkingOptions,applySinking,sinkingStatus} from './sinking.js';
import {interestInfo,setPotRate,parseRate,rateText,PRESETS,monthlyInterest} from './interest.js';
import {isDepot,depotResult,depotValue,createDepot,editDepot,setDepotValue} from './depot.js';

export function createSavingsUI(ctx){
  const {esc,icon}=ctx;
  const S=()=>ctx.state,M=()=>ctx.month;
  const short=m=>new Intl.DateTimeFormat('de-DE',{month:'short',year:'numeric'}).format(new Date(m+'-01T12:00:00')).replace('.','');
  const monthOnly=m=>new Intl.DateTimeFormat('de-DE',{month:'long'}).format(new Date(m+'-01T12:00:00'));
  const money2=v=>{const [w,c]=amountText(v).split(',');return `${w},<small>${c} €</small>`};
  const whole=v=>v%100===0?euro(v).replace(/,00(?=\s?€)/,''):euro(v);
  const euroUp=c=>Math.ceil(c/100)*100;
  const activeGoals=()=>S().goals.filter(g=>g.status==='active');
  const goalOfPot=potId=>S().goals.find(g=>g.status==='active'&&g.potId===potId);
  const getGoal=id=>{const g=S().goals.find(x=>x.id===id);if(!g)throw Error('Dieses Ziel ist nicht mehr vorhanden.');return g};
  const getPot=id=>{const p=S().pots.find(x=>x.id===id);if(!p)throw Error('Dieser Topf ist nicht mehr vorhanden.');return p};
  // Neue Raten und Einzahlungen nie in der Vergangenheit: frühestens der aktuelle Monat.
  const firstMonth=()=>M()<currentMonth()?currentMonth():M();
  const freeIn=(state,m)=>reconcileMonth(state,m).afterOpen;
  const close=()=>ctx.closeDialog();
  // Zeitmodell (ab 3.5.5, bestätigt vom Nutzer): Ein Sparposten steht im Monat der Überweisung. Die festen Raten des
  // Monats M gehen am Ende von M vom neuen Gehalt ab (das Gehalt ist für M+1, darum zählen sie im Budget von M+1, siehe planner.js).
  // Anfang M = Monatsanfang + einmalige Einzahlungen − Entnahmen im Monat; Ende M = nach allen Bewegungen von M (inkl. fester Raten).
  const during=p=>p.opening+p.movements.reduce((n,i)=>n+(i.type==='income'?-i.monthlyAmount:i.frequency==='once'?i.monthlyAmount:0),0);
  const atNow=p=>p?{...p,end:p.balance,balance:during(p)}:p;
  // „Anfang M“ = nach dem Gehalt Ende Vormonat (mit den Raten des Planmonats M) plus Einzahlungen zwischendurch;
  // „Ende M“ = nach dem Gehalt Ende M (mit den Raten des Planmonats M+1).
  const whenLabel=()=>'Anfang '+monthName(M());
  const endLabel=()=>'Ende '+monthName(M());
  // Welcher Dialog gerade offen ist (für die Live-Vorschau): kind = deposit | rate | goal, dazu Ziel bzw. Topf.
  let live={kind:'',goalId:'',potId:''};
  const field=(form,k)=>String(new FormData(form).get(k)||'');
  const readMoney=(v,allowEmpty=true)=>{const s=String(v??'').trim();if(!s)return allowEmpty?0:NaN;try{return money(s)}catch{return NaN}};

  // Fortschrittsring: eine Farbe; erreicht = Gold wie im Logo. Ohne Ziel ein ruhiger Kreis mit Symbol.
  function ring(pct,size,done=false){
    const p=Math.max(0,Math.min(100,pct));
    return `<span class="ring${done?' is-done':''}" style="--size:${size}px" aria-hidden="true"><svg class="ring-svg" viewBox="0 0 40 40"><circle class="ring-track" cx="20" cy="20" r="17"/>${p>0?`<circle class="ring-bar" cx="20" cy="20" r="17" pathLength="100" stroke-dasharray="${p.toFixed(1)} 100"/>`:''}</svg><b>${done?icon('check'):Math.floor(p)+'<small>%</small>'}</b></span>`;
  }
  const badge=(name,size)=>`<span class="ring is-plain" style="--size:${size}px" aria-hidden="true">${icon(name)}</span>`;

  // ---- Zustand je Ziel / Rücklage ----
  function goalInfo(g){
    const m=M(),gp=goalProgress(S(),g,m),rate=g.potId?potRate(S(),g.potId,m):null,missing=gp.missing;
    const until=g.deadline&&g.deadline>=m?monthsBetween(m,g.deadline)+1:0;
    const need=until?euroUp(Math.ceil(Math.max(0,gp.months?g.price-gp.deadlineBalance:missing)/until)):0;
    let kind,line;
    if(missing<=0){kind='done';line='Geschafft'}
    else if(gp.overdue){kind='warn';line='Termin '+short(g.deadline)+' vorbei'}
    else if(rate){
      if(g.deadline&&gp.extra>0){kind='warn';line=whole(euroUp(gp.extra))+' im Monat fehlen'}
      else{kind='rate';line=whole(rate.amount)+' im Monat'+(rate.running?'':' ab '+short(rate.start))}
    }
    else{kind='flex';line=until&&need?'bis '+short(g.deadline):'flexibel'}
    const bal=gp.pot?during(gp.pot):gp.balance,endBal=gp.balance;
    return {gp,rate,missing,kind,line,need,until,balance:bal,end:endBal,pct:g.price?bal/g.price*100:0};
  }
  function potInfo(p){
    const m=M(),sink=sinkingStatus(S(),p.id,m),rate=potRate(S(),p.id,m);
    if(sink&&!sink.done){
      return {sink,rate,target:sink.amount,pct:sink.amount?p.balance/sink.amount*100:0,kind:sink.short?'warn':'rate',line:sink.short?'es fehlen '+whole(sink.short):whole(sink.amount)+' im '+monthOnly(sink.month)};
    }
    if(p.goal)return {rate,target:p.goal,pct:p.balance/p.goal*100,kind:'rate',line:rate?whole(rate.amount)+' im Monat':'Sparziel '+whole(p.goal)};
    return {rate,target:0,pct:0,kind:rate?'rate':'flex',line:rate?'+'+whole(rate.amount)+' im Monat':'ohne feste Rate'};
  }

  // ---- Kacheln ----
  function goalTile(g,pot){
    const i=goalInfo(g),bal=pot?pot.balance:0;
    // Zweite Zeile: bei fester Rate der Termin, bei flexibel mit Termin der nötige Monatsbetrag.
    const sub=i.kind==='rate'&&g.deadline?'bis '+short(g.deadline):i.kind==='flex'&&i.until&&i.need?whole(i.need)+' im Monat nötig':'';
    return `<button class="tile" data-action="goal-open" data-id="${g.id}">${ring(i.pct,48,i.kind==='done')}<span class="tile-name">${esc(g.title)}</span><span class="tile-amount ${bal<0?'is-negative':''}">${whole(bal)}<small> von ${whole(g.price)}</small></span>${pot?`<span class="tile-end">Ende ${esc(monthOnly(M()))}: ${whole(pot.end)}</span>`:''}<span class="tile-line is-${i.kind}">${esc(i.line)}${sub?'<br><span>'+esc(sub)+'</span>':''}</span></button>`;
  }
  // Rücklagen: Gesamtstand, Aufteilungsbalken (Teil vom Ganzen) und Zeilen. Farbe folgt dem Topf (Reihenfolge der Anlage),
  // nicht seiner Größe; ab dem siebten Topf gemeinsam „Weitere“ in Grau. Der Balken zeigt nur positive Bestände.
  const POT_SLOTS=6;
  function reserves(rest){
    const order=S().pots.filter(p=>rest.some(r=>r.id===p.id)).map(p=>p.id);
    const slot=id=>{const i=order.indexOf(id);return i<POT_SLOTS?'var(--pot-'+(i+1)+')':'var(--pot-rest)'};
    const total=rest.reduce((n,p)=>n+p.balance,0),pos=rest.filter(p=>p.balance>0),sum=pos.reduce((n,p)=>n+p.balance,0);
    const segs=[];
    for(const p of [...pos].sort((a,b)=>b.balance-a.balance)){
      const i=order.indexOf(p.id);
      if(i<POT_SLOTS)segs.push({c:slot(p.id),v:p.balance,label:p.name});
      else{const o=segs.find(x=>x.other);if(o)o.v+=p.balance;else segs.push({c:'var(--pot-rest)',v:p.balance,label:'Weitere',other:true})}
    }
    const bar=sum>0&&rest.length>1?`<div class="rbar" role="img" aria-label="Aufteilung: ${esc(segs.map(x=>x.label+' '+euro(x.v)).join(', '))}">${segs.map(x=>`<i style="--c:${x.c};flex-grow:${x.v}" title="${esc(x.label)}: ${euro(x.v)}"></i>`).join('')}</div>`:'';
    const row=p=>{
      const i=potInfo(p),share=sum>0&&p.balance>0?Math.round(p.balance/sum*100):0;
      return `<li class="row"><span class="dot-mark" style="--c:${slot(p.id)}"></span><button class="row-main" data-action="savings-pot" data-id="${p.id}"><span class="row-title">${esc(p.name)}</span><span class="row-sub ${i.kind==='warn'?'is-warn':''}">${esc(i.line+interestTag(p))}${rest.length>1?` · ${share} %`:''}</span></button><span class="row-amount ${p.balance<0?'is-negative':''}">${euro(p.balance)}<small>Ende ${euro(p.end??p.balance)}</small></span></li>`;
    };
    const rows=[...rest].sort((a,b)=>b.balance-a.balance);
    const endSum=rest.reduce((n,p)=>n+(p.end??p.balance),0);
    return {total,html:rest.length?`<div class="rcard"><p class="rcard-label">${esc(whenLabel())}</p><p class="rcard-total ${total<0?'is-negative':''}">${money2(total)}</p><p class="rcard-end">${esc(endLabel())}: <b class="${endSum<0?'is-negative':''}">${euro(endSum)}</b></p>${bar}<ul class="rows rlist">${rows.map(row).join('')}</ul></div>`:''};
  }
  const addLine=(action,label)=>`<button class="add-line" data-action="${action}">${icon('plus')}${label}</button>`;

  // Ab 3.9: Zinsen je Rücklage, wachsen von selbst zum Monatsende zu (siehe interest.js). Kein Tippen nötig.
  const interestTag=p=>{const r=interestInfo(S(),p.id,M())?.rate;return r?' · '+rateText(r)+' Zinsen':''};
  function interestLine(id){
    const f=interestInfo(S(),id,M());
    if(!f)return '';
    if(!f.rate)return f.next?`Zinsen: ab ${esc(monthName(f.next.from))} ${esc(rateText(f.next.rate))} im Jahr.`:'';
    return `Zinsen: <b>${esc(rateText(f.rate))}</b> im Jahr${f.since?' seit '+esc(monthName(f.since)):''}. Ende ${esc(monthOnly(M()))} kommen ${f.amount?'etwa <b>'+euro(f.amount)+'</b>':'noch nichts'} dazu, ganz von selbst.`;
  }
  function interestDialog(id){
    const pot=getPot(id),f=interestInfo(S(),id,M()),revision=S().revision;
    live={kind:'interest',goalId:'',potId:id};
    const from=f.rate?firstMonth():(pot.checkpoints.map(c=>c.month).sort()[0]>firstMonth()?pot.checkpoints.map(c=>c.month).sort()[0]:firstMonth());
    ctx.openDialog('Zinsen · '+esc(pot.name),`<form id="sv-interest-form" class="sv-form" data-live><label><span>Zinssatz pro Jahr (%)</span><input name="rate" inputmode="decimal" placeholder="z. B. 2,5" value="${f.rate?esc(rateText(f.rate).replace(' %','')):''}" required autocomplete="off"></label><div class="seg-buttons" role="group" aria-label="Häufige Zinssätze">${PRESETS.map(b=>`<button type="button" data-action="int-preset" data-rate="${esc(rateText(b).replace(' %',''))}">${esc(rateText(b))}</button>`).join('')}</div><label class="spaced"><span>Gilt ab Monat</span><input name="from" type="month" value="${esc(from)}" min="2000-01" max="2100-12" required></label><p class="sv-preview" id="sv-preview" aria-live="polite"></p><p class="helper spaced">Die Zinsen kommen zum Monatsende von selbst dazu, mit Zinseszins. Frühere Monate behalten ihren Satz, das Monatsbudget bleibt gleich. Weicht der Stand von der Bank ab, nutze „Bestand anpassen“.</p>${footer('Speichern')}${f.rate?`<button type="button" class="textbtn danger" data-action="int-off" data-pot="${id}">Ab diesem Monat keine Zinsen</button>`:''}</form>`,form=>{
      if(S().revision!==revision)throw Error('Der Stand hat sich geändert. Bitte erneut öffnen.');
      const rate=parseRate(field(form,'rate')),from=field(form,'from');
      if(ctx.commitUndo(setPotRate(S(),id,{rate,from}),'Zinsen '+rateText(rate)+' ab '+monthName(from)))close();
    });
    preview(document.querySelector('#dialog form'));
  }

  // ---- Depot (ab 3.9): eingezahlt = Topfstand, Wert = selbst eingetragen ----
  const signed=v=>(v>0?'+':v<0?'−':'')+euro(Math.abs(v));
  const pctText=v=>(v>0?'+':v<0?'−':'')+String(Math.abs(v)).replace('.',',')+' %';
  // Gewinn oder Verlust: Wert gegen das bis zum Ende des Wert-Monats Eingezahlte (sonst zählt eine spätere Rate gegen einen älteren Wert).
  // Eingezahlt = „Anfang“ des Wert-Monats (wie bei Rücklagen): die feste Rate des Monats geht erst Ende des Monats ab.
  const paidAt=(id,m)=>{const p=reserveSummary(S(),m).pots.find(x=>x.id===id);return p?during(p):0};
  // Nach einem Verkauf ist „eingezahlt“ um den Erlös gemindert; eine Prozentangabe wäre dann verzerrt.
  const sold=id=>S().items.some(i=>i.potId===id&&i.type==='income');
  const depotNow=(raw,m)=>{const v=depotValue(raw,m),r=depotResult(raw,v?paidAt(raw.id,v.month):paidAt(raw.id,m),m);return sold(raw.id)?{...r,pct:null}:r};
  function depots(list){
    if(!list.length)return '';
    const res=list.map(p=>({p,r:depotNow(S().pots.find(x=>x.id===p.id),M())})),known=res.filter(x=>x.r.value!==null);
    const total=known.reduce((n,x)=>n+x.r.value,0),paid=known.reduce((n,x)=>n+x.r.paid,0),gain=total-paid;
    const head=known.length?`<p class="rcard-label">Depotwert</p><p class="rcard-total">${money2(total)}</p><p class="rcard-end">Eingezahlt ${euro(paid)} · <b class="${gain<0?'is-negative':'is-positive'}">${signed(gain)}${paid>0&&known.every(x=>x.r.pct!==null)?` (${pctText(Math.round(gain/paid*1000)/10)})`:''}</b></p>`:'<p class="rcard-label">Noch kein Wert eingetragen</p>';
    const row=({p,r})=>{
      const rate=potRate(S(),p.id,M()),sub=[rate?'Sparplan '+whole(rate.amount)+' im Monat':'ohne Sparplan',r.value===null?'Wert noch nicht eingetragen':'Wert vom '+short(r.valueMonth)].join(' · ');
      return `<li class="row"><span class="dot-mark" style="--c:var(--primary)"></span><button class="row-main" data-action="savings-pot" data-id="${p.id}"><span class="row-title">${esc(p.name)}</span><span class="row-sub">${esc(sub)}</span></button><span class="row-amount">${euro(r.value??r.paid)}${r.gain!==null?`<small class="${r.gain<0?'is-negative':'is-positive'}">${signed(r.gain)}</small>`:'<small>eingezahlt</small>'}</span></li>`;
    };
    return `<div class="rcard">${head}<ul class="rows rlist">${res.map(row).join('')}</ul></div>`;
  }
  function depotSheet(id){
    const m=M(),p=reserveSummary(S(),m).pots.find(x=>x.id===id),raw=getPot(id);
    if(!p)throw Error('Dieses Depot ist nicht mehr vorhanden.');
    const r=depotNow(raw,m),rate=potRate(S(),id,m),lines=[];
    if(r.value===null)lines.push('Trage den aktuellen Wert aus Deiner Bank-App ein, dann siehst Du Gewinn oder Verlust.');
    else lines.push(`Wert im ${esc(monthName(r.valueMonth))}: <b>${euro(r.value)}</b>. Bis dahin eingezahlt: ${euro(r.paid)}. Ergebnis: <b class="${r.gain<0?'is-negative':'is-positive'}">${signed(r.gain)}</b>${r.pct!==null?' ('+pctText(r.pct)+')':''}.`);
    lines.push(rate?rateLine(rate).replace('Feste Rate','Sparplan'):'Kein Sparplan. Kaufe einmalig, wann es passt.');
    lines.push('Kurse ruft die App bewusst nicht ab: So erfährt kein fremder Dienst, was in Deinem Depot liegt.');
    ctx.openDialog(esc(raw.name),`<div class="sheet-body"><div class="sv-top">${badge('chart',84)}<div><p class="sv-big">${euro(r.value??r.paid)}</p><p class="sv-of">${r.value===null?'eingezahlt':'Wert'}${raw.isin?' · '+esc(raw.isin):''}</p>${r.gain!==null?`<p class="sv-of"><b class="${r.gain<0?'is-negative':'is-positive'}">${signed(r.gain)}</b></p>`:''}</div></div><div class="sv-text">${lines.map(l=>`<p>${l}</p>`).join('')}</div><div class="sheet-actions"><button class="btn btn-primary" data-action="depot-value" data-id="${id}">Wert eintragen</button><button class="btn btn-outline" data-action="sv-rate" data-pot="${id}">${icon('repeat')}Sparplan</button></div><div class="sheet-links">${rate?`<button class="textbtn" data-action="sv-skip" data-pot="${id}">Einen Monat aussetzen</button>`:''}<button class="textbtn" data-action="sv-deposit" data-pot="${id}">Einmal kaufen</button><button class="textbtn" data-action="pot-withdraw" data-id="${id}">Verkaufen</button><button class="textbtn" data-action="pot-correct" data-id="${id}">Eingezahlt anpassen</button><button class="textbtn" data-action="depot-edit" data-id="${id}">Bearbeiten</button></div>${history(id)}</div>`);
  }
  function depotEditor(id){
    const p=id?getPot(id):null,revision=S().revision;
    ctx.openDialog(p?'Depot bearbeiten':'Neues Depot',`<form id="depot-form"><label><span>Name</span><input name="name" value="${esc(p?.name||'')}" maxlength="80" required placeholder="z. B. Welt-ETF" autocomplete="off"></label><label class="spaced"><span>ISIN (optional)</span><input name="isin" value="${esc(p?.isin||'')}" maxlength="14" placeholder="z. B. IE00B4L5Y983" autocomplete="off" autocapitalize="characters"></label>${p?'':`<div class="form-grid spaced"><label><span>Bisher eingezahlt (€)</span><input name="paid" inputmode="decimal" placeholder="0,00" autocomplete="off"></label><label><span>Wert heute (€, optional)</span><input name="value" inputmode="decimal" placeholder="0,00" autocomplete="off"></label></div><label class="spaced"><span>Stand zu Beginn von</span><input name="month" type="month" value="${esc(firstMonth())}" min="2000-01" max="2100-12" required></label><p class="helper">Den Sparplan legst Du danach im Depot an. Er zählt wie Deine anderen festen Raten.</p>`}${footer(p?'Speichern':'Depot anlegen')}${p?`<button type="button" class="textbtn danger" data-action="pot-delete" data-id="${p.id}">Depot löschen</button>`:''}</form>`,form=>{
      if(S().revision!==revision)throw Error('Der Stand hat sich geändert. Bitte erneut öffnen.');
      const name=field(form,'name'),isin=field(form,'isin');
      if(p){if(ctx.commitUndo(editDepot(S(),p.id,{name,isin}),'Depot gespeichert'))close();return}
      const paid=readMoney(field(form,'paid')),raw=field(form,'value'),value=raw.trim()?readMoney(raw):null;
      if(Number.isNaN(paid)||paid<0)throw Error('Bitte einen gültigen eingezahlten Betrag eingeben.');
      if(value!==null&&(Number.isNaN(value)||value<0))throw Error('Bitte einen gültigen Wert eingeben.');
      if(ctx.commitUndo(createDepot(S(),{name,isin,paid,month:field(form,'month'),value}),'Depot angelegt'))close();
    });
  }
  function depotValueDialog(id){
    const p=getPot(id),r=depotResult(p,0,M()),revision=S().revision,month=M()>currentMonth()?currentMonth():M();
    ctx.openDialog('Wert eintragen',`<form id="depot-value-form"><p class="bodycopy">${esc(p.name)}</p><div class="form-grid spaced"><label><span>Wert laut Bank (€)</span><input name="value" inputmode="decimal" placeholder="0,00" value="${r.value!==null&&r.valueMonth===month?fieldMoney(r.value):''}" required autocomplete="off"></label><label><span>Stand im Monat</span><input name="month" type="month" value="${esc(month)}" min="2000-01" max="2100-12" required></label></div><p class="helper">Je Monat gilt ein Wert. Er ändert weder das Monatsbudget noch den eingezahlten Betrag.</p>${footer('Speichern')}</form>`,form=>{
      if(S().revision!==revision)throw Error('Der Stand hat sich geändert. Bitte erneut öffnen.');
      const value=readMoney(field(form,'value'),false);
      if(Number.isNaN(value)||value<0)throw Error('Bitte einen gültigen Wert eingeben.');
      if(ctx.commitUndo(setDepotValue(S(),id,field(form,'month'),value),'Wert '+euro(value)+' eingetragen'))close();
    });
  }
  function render(){
    const m=M(),s=reserveSummary(S(),m),t=totals(S(),m),free=freeIn(S(),m);
    const goals=activeGoals(),goalPots=new Set(goals.map(g=>g.potId).filter(Boolean)),rest=s.pots.filter(p=>!goalPots.has(p.id)&&!isDepot(p)),depotList=s.pots.filter(isDepot);
    const done=S().goals.filter(g=>g.status==='done'),cands=sinkingCandidates(S(),currentMonth());
    const unlinked=projected(S(),m).filter(i=>i.type==='saving'&&!i.potId);
    const empty=!goals.length&&!s.pots.length;
    const depotHTML=`<section class="sv-group sv-depots"><header class="group-head"><h2>Depot</h2></header>${depots(depotList.map(atNow))}${addLine('depot-new','Neues Depot')}</section>`;
    const hint=cands.length?`<button class="sv-hint" data-action="sinking-open">${icon('calendar')}<span><b>Jahreskosten glätten</b><small>${cands.length===1?esc(cands[0].item.title)+' kostet':cands.length+' Zahlungen kosten'} ${whole(cands.reduce((n,c)=>n+Math.round(c.amount*12/c.interval),0))} im Jahr. Mit ${whole(cands.reduce((n,c)=>n+c.monthly,0))} im Monat trifft Dich kein Zahlungsmonat mehr unvorbereitet.</small></span>${icon('right')}</button>`:'';
    const shownRest=rest.map(atNow),r=reserves(shownRest),inGoals=s.pots.filter(p=>goalPots.has(p.id)).reduce((n,p)=>n+atNow(p).balance,0);
    const nowNote=rest.length||goals.length?`<p class="sv-info">${icon('info')}<span>${esc(whenLabel())}: nach der Überweisung Ende ${esc(monthOnly(shiftMonth(m,-1)))}, dazu was Du zwischendurch ein- oder auszahlst. ${esc(endLabel())}: dazu die festen Sparraten des ${esc(monthOnly(m))}, die Ende ${esc(monthOnly(m))} vom neuen Gehalt abgehen.</span></p>`:'';
    const goalsHTML=`<section class="sv-group sv-goals"><header class="group-head"><h2>Ziele</h2>${goals.length?`<span>${whole(goals.reduce((n,g)=>n+g.price,0))}</span>`:''}</header><div class="tiles">${goals.map(g=>goalTile(g,atNow(s.pots.find(p=>p.id===g.potId)))).join('')}</div>${addLine('goal-new','Neues Ziel')}</section>`;
    return `${unlinked.length?`<div class="notice"><span>${euro(unlinked.reduce((n,i)=>n+i.monthlyAmount,0))} Sparen ohne Topf: im Budget reserviert, aber keinem Topf zugeordnet.</span><button class="textbtn" data-action="pot-link">Zuordnen</button></div>`:''}
${empty?'<p class="sv-intro">Eine Rücklage ist Geld mit Zweck, etwa ein Notgroschen. Ein Ziel ist etwas, das Du Dir leisten willst. Du sparst mit fester Monatsrate oder zahlst ein, wann es passt.</p>':''}
<section class="sv-group sv-reserves"><header class="group-head"><h2>Rücklagen</h2></header>${r.html}${nowNote}${addLine('pot-new','Neue Rücklage')}${hint}</section>
${goalsHTML}
${depotHTML}
<p class="sv-foot">${inGoals?`In Zielen ${esc(whenLabel())}: ${euro(inGoals)} · `:''}${t.saving?`${euro(t.saving)} Sparraten im ${esc(monthOnly(m))}-Budget · `:''}${euro(free)} im ${esc(monthOnly(m))} frei</p>
${done.length?`<details class="journal"><summary>Erreichte Ziele <span>${done.length}</span></summary><ul class="rows">${done.map(g=>`<li class="row is-plain"><button class="row-main" data-action="goal-edit" data-id="${g.id}"><span class="row-title">${esc(g.title)}</span><span class="row-sub">${euro(g.price)}</span></button><button class="textbtn" data-action="goal-reopen" data-id="${g.id}">Wieder öffnen</button></li>`).join('')}</ul></details>`:''}`;
  }

  // ---- Blätter ----
  function history(id){
    const m=M(),p=reserveSummary(S(),m).pots.find(x=>x.id===id),raw=S().pots.find(x=>x.id===id);
    if(!p||!raw)return '';
    const future=S().items.filter(i=>i.potId===id&&i.start>m).sort((a,b)=>a.start.localeCompare(b.start));
    const mv=i=>i.type==='saving'?'Einzahlung':'Entnahme';
    return `<details class="sheet-more"><summary>Verlauf und Bestände</summary><div class="figures four"><div><span>Anfang</span><b>${euro(p.opening)}</b></div><div><span>Ein</span><b>${p.deposits?'+':''}${euro(p.deposits)}</b></div><div><span>Aus</span><b>${p.withdrawals?'−':''}${euro(p.withdrawals)}</b></div>${p.interest?`<div><span>Zinsen</span><b>+${euro(p.interest)}</b></div>`:''}<div><span>Ende</span><b class="${p.balance<0?'is-negative':''}">${euro(p.balance)}</b></div></div><h3 class="sheet-h">Im ${esc(monthName(m))}</h3>${p.interest?`<ul class="rows compact"><li class="row is-plain"><span class="row-main"><span class="row-title">Zinsen</span><span class="row-sub">gutgeschrieben</span></span><span class="row-amount">+${euro(p.interest)}</span></li></ul>`:''}${p.movements.length?`<ul class="rows compact">${p.movements.map(i=>`<li class="row is-plain"><button class="row-main" data-action="edit-item" data-id="${i.id}"><span class="row-title">${esc(i.title)}</span><span class="row-sub">${mv(i)}</span></button><span class="row-amount">${i.type==='saving'?'+':'−'}${euro(i.monthlyAmount)}</span></li>`).join('')}</ul>`:p.interest?'':'<p class="helper">Keine Bewegung in diesem Monat.</p>'}${future.length?`<h3 class="sheet-h">Später</h3><ul class="rows compact">${future.map(i=>`<li class="row is-plain"><button class="row-main" data-action="edit-item" data-id="${i.id}"><span class="row-title">${esc(i.title)}</span><span class="row-sub">${mv(i)} ab ${esc(short(i.start))}</span></button><span class="row-amount">${i.type==='saving'?'+':'−'}${euro(i.amount)}</span></li>`).join('')}</ul>`:''}<h3 class="sheet-h">Eingetragene Bestände</h3><ul class="rows compact">${[...raw.checkpoints].sort((a,b)=>b.month.localeCompare(a.month)).map(c=>`<li class="row is-plain"><span class="row-main"><span class="row-title">Anfang ${esc(monthName(c.month))}</span></span><span class="row-amount">${euro(c.balance)}</span>${raw.checkpoints.length>1?`<button class="iconbtn" data-action="pot-remove-checkpoint" data-id="${id}" data-month="${c.month}" aria-label="Bestand Anfang ${esc(monthName(c.month))} entfernen">${icon('trash')}</button>`:''}</li>`).join('')}</ul></details>`;
  }
  const rateLine=r=>r?`Feste Rate: <b>${whole(r.amount)}</b> im Monat${r.running?'':' ab '+esc(short(r.start))}${r.end?' bis '+esc(short(r.end)):''}.${r.skipped?` Ende ${esc(monthOnly(M()))} ausgesetzt.`:''}`:'';

  function goalSheet(id){
    const g=getGoal(id),i=goalInfo(g),m=M(),free=freeIn(S(),m),lines=[];
    if(i.kind==='done')lines.push('Das Geld für dieses Ziel ist da.');
    else{
      if(i.rate)lines.push(rateLine(i.rate));
      if(i.kind==='warn'&&!i.gp.overdue)lines.push(`Bis ${esc(short(g.deadline))} fehlen damit <b>${whole(euroUp(i.gp.extra))}</b> im Monat.`);
      if(i.gp.overdue)lines.push(`Der Termin ${esc(short(g.deadline))} ist vorbei. Setze einen neuen oder zahle den Rest ein.`);
      if(!i.rate&&i.until&&i.need)lines.push(`Du zahlst ein, wann es passt. Bis ${esc(short(g.deadline))} wären es <b>${whole(i.need)}</b> im Monat.`);
      if(!i.rate&&!i.until&&!i.gp.overdue)lines.push('Du zahlst ein, wann es passt. Mit einer festen Rate siehst Du, wann es geschafft ist.');
      lines.push(`Im ${esc(monthOnly(m))} sind noch <b class="${free<0?'is-negative':''}">${euro(free)}</b> frei${i.rate?.running?', die Rate ist schon abgezogen':''}.`);
    }
    const actionsHTML=i.kind==='done'?`<div class="sheet-actions"><button class="btn btn-primary" data-action="goal-done" data-id="${g.id}">${icon('check')}Ziel abschließen</button></div>`:`<div class="sheet-actions"><button class="btn btn-primary" data-action="sv-deposit" data-goal="${g.id}">${icon('plus')}Einzahlen</button><button class="btn btn-outline" data-action="sv-rate" data-goal="${g.id}">${icon('repeat')}${i.rate?'Rate ändern':'Feste Rate'}</button></div>`;
    ctx.openDialog(esc(g.title),`<div class="sheet-body"><div class="sv-top">${ring(i.pct,84,i.kind==='done')}<div><p class="sv-big">${euro(i.balance)}</p><p class="sv-of">${esc(whenLabel())} · von ${euro(g.price)}${g.deadline?' · bis '+esc(short(g.deadline)):''}</p><p class="sv-of">Ende ${esc(monthOnly(m))}: ${euro(i.end)}</p>${g.price-i.balance>0?`<p class="sv-missing">Es fehlen ${euro(g.price-i.balance)}</p>`:''}</div></div><div class="sv-text">${lines.map(l=>`<p>${l}</p>`).join('')}</div>${actionsHTML}<div class="sheet-links">${i.rate&&g.potId?`<button class="textbtn" data-action="sv-skip" data-pot="${g.potId}">Einen Monat aussetzen</button>`:''}<button class="textbtn" data-action="sv-correct" data-goal="${g.id}">Bestand anpassen</button><button class="textbtn" data-action="goal-edit" data-id="${g.id}">Bearbeiten</button>${i.kind!=='done'?`<button class="textbtn" data-action="goal-done" data-id="${g.id}">Ziel abschließen</button>`:''}</div>${g.potId?history(g.potId):''}</div>`);
  }
  function potSheet(id){
    if(isDepot(S().pots.find(x=>x.id===id)))return depotSheet(id);
    const g=goalOfPot(id);
    if(g)return goalSheet(g.id);
    const m=M(),p=atNow(reserveSummary(S(),m).pots.find(x=>x.id===id));
    if(!p)throw Error('Dieser Topf ist nicht mehr vorhanden.');
    const i=potInfo(p),lines=[];
    if(i.sink){
      lines.push(`Für <b>${esc(i.sink.title)}</b>: ${euro(i.sink.amount)} im ${esc(monthName(i.sink.month))}. Bis dahin sind ${euro(i.sink.before)} drin.`);
      lines.push(i.sink.short?`<span class="is-negative">Das reicht nicht, es fehlen ${euro(i.sink.short)}.</span> Zahle einmal etwas ein oder erhöhe die Rate.`:'Die Zahlung kommt aus diesem Topf und belastet den Monat nicht.');
    }
    if(i.rate)lines.push(rateLine(i.rate));
    else if(!i.sink)lines.push(p.checkpoint?'Keine feste Rate. Zahle ein, wann es passt.':`Startet im ${esc(monthName(p.checkpoints[0].month))}.`);
    const zins=interestLine(id);
    if(zins)lines.push(zins);
    ctx.openDialog(esc(p.name),`<div class="sheet-body"><div class="sv-top">${i.target?ring(i.pct,84):badge(i.sink?'calendar':'jar',84)}<div><p class="sv-big ${p.balance<0?'is-negative':''}">${euro(p.balance)}</p><p class="sv-of">${esc(whenLabel())}</p><p class="sv-of">Ende ${esc(monthOnly(m))}: ${euro(p.end)}</p></div></div><div class="sv-text">${lines.map(l=>`<p>${l}</p>`).join('')}</div><div class="sheet-actions"><button class="btn btn-primary" data-action="sv-deposit" data-pot="${id}">${icon('plus')}Einzahlen</button><button class="btn btn-outline" data-action="sv-rate" data-pot="${id}">${icon('repeat')}${i.rate?'Rate ändern':'Feste Rate'}</button></div><div class="sheet-links">${i.rate?`<button class="textbtn" data-action="sv-skip" data-pot="${id}">Einen Monat aussetzen</button>`:''}<button class="textbtn" data-action="pot-interest" data-id="${id}">${interestInfo(S(),id,M())?.rate?'Zinssatz ändern':'Zinsen einrichten'}</button><button class="textbtn" data-action="pot-correct" data-id="${id}">Bestand anpassen</button><button class="textbtn" data-action="pot-withdraw" data-id="${id}">Entnahme einplanen</button><button class="textbtn" data-action="pot-edit" data-id="${id}">Bearbeiten</button>${i.sink?'':`<button class="textbtn" data-action="goal-new" data-pot="${id}">Ziel setzen</button>`}</div>${history(id)}</div>`);
  }

  // ---- Dialoge: Einzahlen, Rate, neues Ziel ----
  // Nutzersicht: Man wählt den Monat, dessen Budget die Rate zum ersten Mal belastet. Gespeichert wird der Vormonat,
  // weil die Rate Ende des Vormonats vom Gehalt dieses Budgets abgeht (Wert der Auswahl = Postenmonat).
  const monthOptions=name=>{const a=firstMonth();return `<select name="${name}">${Array.from({length:12},(_,k)=>shiftMonth(a,k)).map((x,k)=>`<option value="${x}" ${k?'':'selected'}>${esc(monthName(shiftMonth(x,1)))}</option>`).join('')}</select>`};
  const footer=label=>`<div class="form-footer"><button type="button" class="btn btn-outline" data-action="close">Abbrechen</button><button type="submit" class="btn btn-primary">${label}</button></div>`;

  function deposit(el){
    const goalId=el.dataset.goal||'',g=goalId?getGoal(goalId):null,potId=g?g.potId:el.dataset.pot,title=g?g.title:getPot(potId).name,revision=S().revision;
    live={kind:'deposit',goalId,potId:potId||''};
    ctx.openDialog('Einzahlen',`<form id="sv-deposit-form" data-live data-goal="${goalId}" data-pot="${potId||''}"><p class="bodycopy">${esc(title)}</p><div class="form-grid spaced"><label><span>Betrag (€)</span><input name="amount" inputmode="decimal" placeholder="0,00" required autocomplete="off"></label><label><span>Monat</span><input name="month" type="month" value="${firstMonth()}" min="2000-01" max="2100-12" required></label></div><p class="sv-preview" id="sv-preview" aria-live="polite"></p><p class="helper">Wird als einmalige Einzahlung im gewählten Monat eingeplant und senkt dort, was frei ist.</p>${footer('Einzahlen')}</form>`,form=>{
      if(S().revision!==revision)throw Error('Der Stand hat sich geändert. Bitte erneut öffnen.');
      const amount=readMoney(field(form,'amount'),false),month=field(form,'month');
      if(!(amount>0))throw Error('Bitte einen Betrag größer als 0 eingeben.');
      if(!validMonth(month))throw Error('Bitte einen gültigen Monat wählen.');
      let n=S(),pid=potId;
      if(g&&!pid)({state:n,potId:pid}=ensureGoalPot(n,goalId,month));
      n=addDeposit(n,{potId:pid,title,amount,month});
      if(ctx.commitUndo(n,`${euro(amount)} für ${title} eingeplant`))close();
    });
    preview(document.querySelector('#dialog form'));
  }

  function rateDialog(el){
    const goalId=el.dataset.goal||'',g=goalId?getGoal(goalId):null,potId=(g?g.potId:el.dataset.pot)||'',title=g?g.title:getPot(potId).name;
    const current=potId?potRate(S(),potId,M()):null,revision=S().revision,f=firstMonth();
    live={kind:'rate',goalId,potId};
    const mode=g&&!current&&g.deadline&&g.deadline>=f?'date':'rate';
    const deadline=g?.deadline&&g.deadline>=f?g.deadline:shiftMonth(f,11);
    const seg=g?`<div class="seg" role="radiogroup" aria-label="Was gibst Du vor?"><label><input type="radio" name="mode" value="date" ${mode==='date'?'checked':''}><span>Termin</span></label><label><input type="radio" name="mode" value="rate" ${mode==='rate'?'checked':''}><span>Rate</span></label><label><input type="radio" name="mode" value="none"><span>Keine</span></label></div>`:`<div class="seg" role="radiogroup" aria-label="Feste Rate"><label><input type="radio" name="mode" value="rate" checked><span>Feste Rate</span></label><label><input type="radio" name="mode" value="none"><span>Keine</span></label></div>`;
    ctx.openDialog(current?'Rate ändern':'Feste Rate',`<form id="sv-rate-form" class="sv-form" data-live data-goal="${goalId}" data-pot="${potId}"><p class="bodycopy">${esc(title)}</p>${seg}<div class="form-grid spaced">${g?`<label class="only-date"><span>Fertig bis</span><input name="deadline" type="month" value="${deadline}" min="2000-01" max="2100-12"></label>`:''}<label class="only-rate"><span>Rate pro Monat (€)</span><input name="rate" inputmode="decimal" placeholder="0,00" value="${current?fieldMoney(current.amount):''}" autocomplete="off"></label><label><span>Belastet das Budget ab</span>${monthOptions('start')}</label></div><p class="sv-preview" id="sv-preview" aria-live="polite"></p>${footer('Übernehmen')}</form>`,form=>{
      if(S().revision!==revision)throw Error('Der Stand hat sich geändert. Bitte erneut öffnen.');
      const c=computeRate(form);
      if(c.error)throw Error(c.error);
      let n=S(),pid=potId;
      if(c.mode==='none'||c.plan.done){
        if(pid)n=applyRate(n,{potId:pid,title,rate:0,start:c.start});
        if(g&&c.mode==='date')n=saveGoal(n,{...n.goals.find(x=>x.id===goalId),deadline:c.deadline},goalId);
        if(n===S()||ctx.commitUndo(n,c.mode==='none'?'Feste Rate beendet':'Schon gedeckt, keine Rate nötig'))close();
        return;
      }
      if(g&&!pid)({state:n,potId:pid}=ensureGoalPot(n,goalId,c.start));
      n=applyRate(n,{potId:pid,title,rate:c.rate,start:c.start,end:g?c.plan.end:''});
      if(g){
        const cur=n.goals.find(x=>x.id===goalId);
        if(c.mode==='date'||!cur.deadline)n=saveGoal(n,{...cur,deadline:c.plan.end},goalId);
      }
      if(ctx.commitUndo(n,`Feste Rate: ${whole(c.rate)} im Monat`))close();
    });
    preview(document.querySelector('#dialog form'));
  }
  // Liest Rate-Dialog und „Neues Ziel“ und rechnet Termin ↔ Rate.
  function computeRate(form){
    const mode=field(form,'mode')||'rate',start=field(form,'start')||firstMonth();
    if(mode==='none'||mode==='flex')return {mode,start};
    const {goalId,potId:livePot,kind}=live,g=goalId?S().goals.find(x=>x.id===goalId):null,potId=g?g.potId||'':livePot;
    if(kind==='rate'&&!g){
      const rate=readMoney(field(form,'rate'),false);
      return rate>0?{mode,start,rate,plan:{rate,end:'',months:0}}:{mode,start,error:'Bitte eine Monatsrate größer als 0 eingeben.'};
    }
    const price=g?g.price:readMoney(field(form,'price'),false),saved=g?0:readMoney(field(form,'saved'));
    if(!(price>0))return {mode,start,error:'Bitte einen Zielbetrag größer als 0 eingeben.'};
    if(Number.isNaN(saved))return {mode,start,error:'Bitte beim angesparten Betrag eine Zahl eingeben.'};
    try{
      if(mode==='date'){
        const deadline=field(form,'deadline');
        if(!validMonth(deadline))return {mode,start,error:'Bitte einen Monat wählen, bis wann es fertig sein soll.'};
        const plan=planRate(S(),{potId,price,start,deadline,saved});
        return plan.tooLong?{mode,start,error:'Das sind mehr als zehn Jahre. Bitte einen früheren Termin wählen.'}:{mode,start,deadline,rate:plan.rate,plan};
      }
      const rate=readMoney(field(form,'rate'),false);
      if(!(rate>0))return {mode,start,error:'Bitte eine Monatsrate größer als 0 eingeben.'};
      const plan=planRate(S(),{potId,price,start,rate,saved});
      return plan.tooLong?{mode,start,error:'Mit dieser Rate dauert es länger als zehn Jahre.'}:{mode,start,rate,plan};
    }catch(e){return {mode,start,error:e.message}}
  }
  // Was die Rate kostet: frei im Startmonat danach und der knappste Monat (höchstens zwei Jahre geprüft).
  // Eine feste Rate im Monat X geht Ende X ab und belastet das Budget von X+1 (ab 3.5.5).
  function costText(potId,start,rate,end){
    const base=potId?withoutRates(S(),potId,start):S(),firstBudget=shiftMonth(start,1),last=shiftMonth(end||shiftMonth(start,11),1);
    let first=null,worst=null;
    for(let m=firstBudget,k=0;m<=last&&k<24;m=shiftMonth(m,1),k++){
      const left=freeIn(base,m)-rate;
      if(first===null)first=left;
      if(!worst||left<worst.left)worst={m,left};
    }
    let out=`Im ${esc(monthName(firstBudget))} bleiben damit <b class="${first<0?'is-negative':''}">${euro(first)}</b> frei.`;
    if(worst&&worst.left<0)out+=` <span class="is-negative">Im ${esc(monthName(worst.m))} fehlen dann ${euro(-worst.left)}.</span>`;
    else if(worst&&worst.m!==firstBudget&&worst.left<first-100)out+=` Knappster Monat: ${esc(monthName(worst.m))} mit ${euro(worst.left)}.`;
    return out;
  }
  function preview(form){
    const out=document.querySelector('#sv-preview');
    if(!form||!out)return;
    if(live.kind==='skip'){skipPreview(form);return}
    if(live.kind==='interest'){
      let rate;
      try{
        rate=parseRate(field(form,'rate'));
      }catch(e){
        out.innerHTML=field(form,'rate')?`<span class="is-negative">${esc(e.message)}</span>`:'';
        return;
      }
      const p=reserveSummary(S(),M()).pots.find(x=>x.id===live.potId),basis=p?Math.max(0,during(p)):0,month=monthlyInterest(basis,rate);
      out.innerHTML=basis?`Auf ${euro(basis)} sind das etwa <b>${euro(month)}</b> im Monat, rund ${euro(Math.round(basis*rate/10000))} im Jahr.`:'Sobald Geld in der Rücklage ist, kommen die Zinsen zum Monatsende dazu.';
      return;
    }
    if(live.kind==='deposit'){
      const amount=readMoney(field(form,'amount')),month=field(form,'month');
      if(!validMonth(month)||Number.isNaN(amount)){out.innerHTML='';return}
      const left=freeIn(S(),month)-amount;
      out.innerHTML=`Im ${esc(monthName(month))} bleiben danach <b class="${left<0?'is-negative':''}">${euro(left)}</b> frei.`;
      return;
    }
    const c=computeRate(form);
    if(c.mode==='none'){out.innerHTML=live.potId?`Die feste Rate belastet das Budget ab ${esc(monthName(shiftMonth(c.start,1)))} nicht mehr. Bereits Eingezahltes bleibt im Topf.`:'Keine feste Rate.';return}
    if(c.mode==='flex'){out.innerHTML='Du zahlst ein, wann es passt. Am Ziel siehst Du, was bis zum Termin im Monat nötig wäre.';return}
    if(c.error){out.innerHTML=field(form,'rate')||field(form,'price')?`<span class="is-negative">${esc(c.error)}</span>`:'';return}
    if(c.plan.done){out.innerHTML='Schon gedeckt, keine Rate nötig.';return}
    const span=!c.plan.end?`erste Überweisung Ende ${esc(monthName(c.start))}`:c.plan.months>1?`Überweisungen Ende ${esc(short(c.start))} bis Ende ${esc(short(c.plan.end))}, ${c.plan.months} Raten`:`einmal, Ende ${esc(monthName(c.start))}`;
    out.innerHTML=`<b>${whole(c.rate)}</b> im Monat · ${span}.<br>${costText(live.goalId?(S().goals.find(x=>x.id===live.goalId)?.potId||''):live.potId,c.start,c.rate,c.plan.end)}`;
  }

  function goalNew(el){
    const pot=el?.dataset?.pot||'';
    if(pot)return goalOnPot(pot);
    const revision=S().revision,preset=el?.dataset?.title||'';
    live={kind:'goal',goalId:'',potId:''};
    ctx.openDialog('Neues Ziel',`<form id="sv-goal-form" class="sv-form" data-live><label><span>Was möchtest Du Dir leisten?</span><input name="title" maxlength="100" placeholder="z. B. Rundreise" value="${esc(preset)}" required autocomplete="off"></label><div class="form-grid spaced"><label><span>Kostet (€)</span><input name="price" inputmode="decimal" placeholder="0,00" required autocomplete="off"></label><label><span>Schon angespart (€)</span><input name="saved" inputmode="decimal" placeholder="0,00" autocomplete="off"></label></div><p class="field-label spaced">Wie willst Du sparen?</p><div class="seg" role="radiogroup" aria-label="Wie willst Du sparen?"><label><input type="radio" name="mode" value="flex" checked><span>Flexibel</span></label><label><input type="radio" name="mode" value="date"><span>Bis Termin</span></label><label><input type="radio" name="mode" value="rate"><span>Feste Rate</span></label></div><div class="form-grid spaced"><label class="only-date only-flex"><span class="only-flex">Wunschtermin (optional)</span><span class="only-date">Fertig bis</span><input name="deadline" type="month" min="2000-01" max="2100-12"></label><label class="only-rate"><span>Rate pro Monat (€)</span><input name="rate" inputmode="decimal" placeholder="0,00" autocomplete="off"></label><label class="only-date only-rate"><span>Belastet das Budget ab</span>${monthOptions('start')}</label></div><p class="sv-preview" id="sv-preview" aria-live="polite"></p><label class="spaced"><span>Notiz (optional)</span><textarea name="note" maxlength="1000" rows="2"></textarea></label>${footer('Ziel anlegen')}</form>`,form=>{
      if(S().revision!==revision)throw Error('Der Stand hat sich geändert. Bitte erneut öffnen.');
      const title=field(form,'title').trim(),price=readMoney(field(form,'price'),false),saved=readMoney(field(form,'saved')),deadline=field(form,'deadline');
      if(!title)throw Error('Bitte einen Namen eingeben.');
      if(!(price>0))throw Error('Bitte einen Zielbetrag größer als 0 eingeben.');
      if(Number.isNaN(saved))throw Error('Bitte beim angesparten Betrag eine Zahl wie 250,00 eingeben.');
      const c=computeRate(form);
      if(c.error)throw Error(c.error);
      if(c.mode==='flex'&&deadline&&!validMonth(deadline))throw Error('Bitte einen gültigen Wunschtermin wählen.');
      const rate=c.mode==='flex'||c.plan.done?null:{rate:c.rate,start:c.start,end:c.plan.end};
      const n=createGoal(S(),{title,price,saved,month:firstMonth(),deadline:c.mode==='flex'?deadline:c.plan.end,note:field(form,'note').trim(),rate});
      if(ctx.commitUndo(n,'Ziel angelegt'))close();
    });
    preview(document.querySelector('#dialog form'));
  }
  // Ziel auf eine vorhandene Rücklage setzen: der Topf bleibt, das Ziel zeigt den Fortschritt.
  function goalOnPot(potId){
    const p=getPot(potId),revision=S().revision;
    ctx.openDialog('Ziel setzen',`<form id="sv-goalpot-form"><p class="bodycopy">Für die Rücklage „${esc(p.name)}“</p><label class="spaced"><span>Wofür?</span><input name="title" maxlength="100" value="${esc(p.name)}" required></label><div class="form-grid spaced"><label><span>Zielbetrag (€)</span><input name="price" inputmode="decimal" placeholder="0,00" required></label><label><span>Wunschtermin (optional)</span><input name="deadline" type="month" min="2000-01" max="2100-12"></label></div>${footer('Ziel setzen')}</form>`,form=>{
      if(S().revision!==revision)throw Error('Der Stand hat sich geändert. Bitte erneut öffnen.');
      const title=field(form,'title').trim(),price=readMoney(field(form,'price'),false),deadline=field(form,'deadline');
      if(!title||!(price>0))throw Error('Bitte einen Namen und einen Zielbetrag größer als 0 eingeben.');
      if(deadline&&!validMonth(deadline))throw Error('Bitte einen gültigen Monat wählen.');
      const n=saveGoal(S(),{title,price,deadline,potId,note:'',status:'active'});
      if(ctx.commitUndo(n,'Ziel gesetzt'))close();
    });
  }
  // Bestand anpassen geht auch bei einem Ziel, das noch keinen Topf hat.
  function correct(el){
    const g=getGoal(el.dataset.goal);
    if(g.potId)return ctx.correctPot(g.potId);
    const revision=S().revision;
    ctx.openDialog('Bestand anpassen',`<form id="sv-correct-form"><p class="bodycopy">${esc(g.title)}</p><div class="form-grid spaced"><label><span>Schon angespart (€)</span><input name="balance" inputmode="decimal" value="0,00" required></label><label><span>Zu Beginn von</span><input name="month" type="month" value="${firstMonth()}" min="2000-01" max="2100-12" required></label></div><p class="helper">Das ändert nur den Bestand, nicht Deinen Monatsplan.</p>${footer('Speichern')}</form>`,form=>{
      if(S().revision!==revision)throw Error('Der Stand hat sich geändert. Bitte erneut öffnen.');
      const balance=readMoney(field(form,'balance'),false),month=field(form,'month');
      if(!(balance>=0))throw Error('Bitte einen Betrag wie 250,00 eingeben.');
      if(!validMonth(month))throw Error('Bitte einen gültigen Monat wählen.');
      if(ctx.commitUndo(ensureGoalPot(S(),g.id,month,balance).state,'Bestand gespeichert'))close();
    });
  }

  // ---- Jahreskosten ----
  function sinkingList(){
    // Jahreskosten gelten immer ab heute, unabhängig vom gerade angezeigten Monat.
    const cands=sinkingCandidates(S(),currentMonth());
    if(!cands.length)return close();
    ctx.openDialog('Jahreskosten glätten',`<div class="sheet-body"><p class="bodycopy">Diese Zahlungen kommen nicht jeden Monat und reißen dann ein Loch. Mit einer Rücklage legst Du jeden Monat einen Teil zurück; im Zahlungsmonat kommt das Geld aus dem Topf.</p><ul class="rows compact spaced">${cands.map(c=>`<li class="row is-plain"><span class="row-main"><span class="row-title">${esc(c.item.title)}</span><span class="row-sub">${euro(c.amount)} ${c.interval===3?'alle 3 Monate':'im Jahr'}, nächste im ${esc(monthName(c.next))}</span></span><button class="btn btn-outline small" data-action="sinking-start" data-key="${c.key}">${whole(c.monthly)} / Monat</button></li>`).join('')}</ul><details class="sheet-more"><summary>Vorschläge ausblenden</summary><div class="sheet-links">${cands.map(c=>`<button class="textbtn" data-action="sinking-dismiss" data-key="${c.key}">${esc(c.item.title)} nicht mehr vorschlagen</button>`).join('')}</div></details></div>`);
  }
  // Ab 3.7: Feste Rate einen Monat aussetzen. Gewählt wird der Budget-Monat; gespeichert der Postenmonat (Vormonat), wie bei „Belastet das Budget ab“.
  function skipDialog(el){
    const potId=el.dataset.pot,pot=getPot(potId),g=goalOfPot(potId),list=rateMonths(S(),potId,firstMonth(),12),revision=S().revision;
    if(!list.length)throw Error('Für diesen Topf läuft keine feste Rate.');
    const open=list.filter(x=>!x.skipped),paused=list.filter(x=>x.skipped);
    const opt=x=>`<option value="${x.month}">${esc(short(shiftMonth(x.month,1)))} · ${whole(x.amount)}</option>`;
    const pausedHTML=paused.length?`<h3 class="sheet-h">Ausgesetzt</h3><ul class="rows compact">${paused.map(x=>`<li class="row is-plain"><span class="row-main"><span class="row-title">${esc(monthName(shiftMonth(x.month,1)))}</span><span class="row-sub">keine Überweisung Ende ${esc(monthOnly(x.month))}</span></span><button type="button" class="textbtn" data-action="sv-resume" data-pot="${potId}" data-month="${x.month}">Wieder aufnehmen</button></li>`).join('')}</ul>`:'';
    live={kind:'skip',goalId:g?.id||'',potId};
    ctx.openDialog('Rate aussetzen',`<form id="sv-skip-form" data-live data-pot="${potId}"><p class="bodycopy">${esc(g?g.title:pot.name)}</p>${open.length?`<label class="spaced"><span>Dieses Budget nicht belasten</span><select name="month">${open.map(opt).join('')}</select></label><p class="sv-preview" id="sv-preview" aria-live="polite"></p><p class="helper">Die Rate läuft danach normal weiter. Änderst Du die Rate später ab einem früheren Monat, ist das Aussetzen aufgehoben.</p>`:'<p class="helper">Alle Monate der nächsten zwölf sind schon ausgesetzt.</p>'}${pausedHTML}${open.length?footer('Aussetzen'):''}</form>`,form=>{
      if(S().revision!==revision)throw Error('Der Stand hat sich geändert. Bitte erneut öffnen.');
      const m=field(form,'month');
      if(!validMonth(m))throw Error('Bitte einen Monat wählen.');
      if(ctx.commitUndo(skipRate(S(),potId,m),`Rate für ${monthName(shiftMonth(m,1))} ausgesetzt`))close();
    });
    preview(document.querySelector('#dialog form'));
  }
  function skipPreview(form){
    const out=document.querySelector('#sv-preview'),m=field(form,'month');
    if(!out||!validMonth(m))return;
    const n=skipRate(S(),live.potId,m),b=shiftMonth(m,1),g=live.goalId?S().goals.find(x=>x.id===live.goalId):null;
    let text=`Die Überweisung Ende ${esc(monthOnly(m))} entfällt. Im ${esc(monthName(b))} sind dann <b>${euro(freeIn(n,b))}</b> frei statt ${euro(freeIn(S(),b))}.`;
    if(g?.deadline&&g.potId){
      const at=reserveSummary(n,g.deadline).pots.find(p=>p.id===g.potId)?.balance||0;
      if(at<g.price)text+=` <span class="is-negative">Bis ${esc(short(g.deadline))} fehlen dann ${euro(g.price-at)}.</span> Du kannst später einmal mehr einzahlen oder die Rate anpassen.`;
    }
    out.innerHTML=text;
  }
  function sinkingStart(el){
    const now=currentMonth(),c=sinkingCandidates(S(),now).find(x=>x.key===el.dataset.key);
    if(!c)throw Error('Für diese Zahlung gibt es schon eine Rücklage.');
    const m=now,o=sinkingOptions(c,m),revision=S().revision;
    const choice=o.onlyLater?`<p class="bodycopy spaced">Die Zahlung im ${esc(monthName(c.next))} geht noch wie bisher vom Monat ab. Ab ${esc(monthName(o.laterStart))} legst Du ${whole(o.regular)} im Monat zurück, ab ${esc(monthName(o.firstLater))} kommt sie aus dem Topf.</p><input type="hidden" name="mode" value="later">`:o.catchUp?`<div class="opt-list spaced"><label><input type="radio" name="mode" value="now" checked><span><b>Schon die nächste Zahlung abdecken</b><small>${whole(o.catchUp)} im Monat bis ${esc(monthName(shiftMonth(c.next,-1)))}, danach ${whole(o.regular)}.</small></span></label><label><input type="radio" name="mode" value="later"><span><b>${whole(o.regular)} im Monat ab ${esc(monthName(o.laterStart))}</b><small>Die Zahlung im ${esc(monthName(c.next))} geht noch wie bisher vom Monat ab. Ab ${esc(monthName(o.firstLater))} kommt sie aus dem Topf.</small></span></label></div>`:`<p class="bodycopy spaced">${whole(o.regular)} im Monat ab ${esc(monthName(m))}. Bis ${esc(monthName(c.next))} ist das Geld für die nächste Zahlung zusammen.</p>`;
    ctx.openDialog(esc(c.item.title),`<form id="sv-sinking-form"><p class="bodycopy">${euro(c.amount)} ${c.interval===3?'alle 3 Monate':'einmal im Jahr'}, nächste im ${esc(monthName(c.next))}.</p>${choice}<p class="helper spaced">Angelegt werden ein Topf „${esc(c.item.title)}“, die Monatsrate und im Zahlungsmonat eine Entnahme in Höhe der Zahlung. Mit „Rückgängig“ ist alles wieder weg.</p>${footer('Rücklage anlegen')}</form>`,form=>{
      if(S().revision!==revision)throw Error('Der Stand hat sich geändert. Bitte erneut öffnen.');
      const n=applySinking(S(),c,m,{mode:field(form,'mode')||'now'});
      if(ctx.commitUndo(n,`Rücklage für ${c.item.title} angelegt`))close();
    });
  }
  function sinkingDismiss(el){
    const n=structuredClone(S());
    n.settings.sinkingDismissed=[...new Set([...(n.settings.sinkingDismissed||[]),el.dataset.key])];
    if(ctx.commitUndo(n,'Wird nicht mehr vorgeschlagen')){
      if(sinkingCandidates(n,currentMonth()).length)sinkingList();
      else close();
    }
  }

  const actions={
    'savings-pot':el=>potSheet(el.dataset.id),
    'goal-open':el=>goalSheet(el.dataset.id),
    'goal-new':el=>goalNew(el),
    'goal-preset':el=>goalNew(el),
    'goal-plan':el=>rateDialog({dataset:{goal:el.dataset.id}}),
    'sv-deposit':deposit,
    'sv-rate':rateDialog,
    'sv-correct':correct,
    'sinking-open':sinkingList,
    'sinking-start':sinkingStart,
    'sv-skip':skipDialog,
    'pot-interest':el=>interestDialog(el.dataset.id),
    'int-preset':el=>{
      const input=document.querySelector('#sv-interest-form [name="rate"]');
      if(input)input.value=el.dataset.rate;
      preview(document.querySelector('#dialog form'));
    },
    'int-off':el=>{
      const from=document.querySelector('#sv-interest-form [name="from"]')?.value||firstMonth();
      if(ctx.commitUndo(setPotRate(S(),el.dataset.pot,{rate:0,from}),'Keine Zinsen ab '+monthName(from)))close();
    },
    'depot-new':()=>depotEditor(null),
    'depot-edit':el=>depotEditor(el.dataset.id),
    'depot-value':el=>depotValueDialog(el.dataset.id),
    'sv-resume':el=>{const {pot,month}=el.dataset;if(ctx.commitUndo(resumeRate(S(),pot,month),`Rate für ${monthName(shiftMonth(month,1))} läuft wieder`))close()},
    'sinking-dismiss':sinkingDismiss
  };
  return {render,actions,preview};
}

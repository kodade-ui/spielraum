import assert from 'node:assert/strict';
import {KEY,currentMonth,totals,monthName,shiftMonth} from '../dist/planner.js';
const listeners={},windowListeners={},elements=new Map(),storage=new Map();let activeForm={data:{}};
const decode=s=>s.replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
function fake(id=''){return {id,open:false,_html:'',textContent:'',classList:{add(){},remove(){},toggle(){}},set innerHTML(value){this._html=value;if(id==='#dialog'){activeForm={data:{},closest:q=>q==='#dialog'?elements.get('#dialog'):null};for(const tag of value.matchAll(/<input\b[^>]*>/g)){const name=tag[0].match(/name="([^"]+)"/)?.[1];if(name)activeForm.data[name]=decode(tag[0].match(/value="([^"]*)"/)?.[1]||'');}for(const block of value.matchAll(/<select\b[^>]*name="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g)){const options=[...block[2].matchAll(/<option\b([^>]*)>([\s\S]*?)<\/option>/g)],option=options.find(o=>/\bselected\b/.test(o[1]))||options[0];activeForm.data[block[1]]=option?.[1].match(/value="([^"]*)"/)?.[1]||'';}for(const block of value.matchAll(/<textarea\b[^>]*name="([^"]+)"[^>]*>([\s\S]*?)<\/textarea>/g))activeForm.data[block[1]]=decode(block[2]);}},get innerHTML(){return this._html;},addEventListener(n,f){this[n]=f;},showModal(){this.open=true;},close(){this.open=false;},append(){},setAttribute(){},remove(){},focus(){},click(){}};}
function get(q){if(q==='#editor-category')return {get value(){return activeForm.data.category;},set value(v){activeForm.data.category=v;}};if(q==='#item-form'||q==='#dialog form')return activeForm;if(!elements.has(q))elements.set(q,fake(q));return elements.get(q);}
globalThis.document={querySelector:get,querySelectorAll:()=>[],addEventListener:(n,f)=>listeners[n]=f,createElement:()=>fake(),body:fake()};globalThis.window={addEventListener:(n,f)=>windowListeners[n]=f,scrollTo(){}};globalThis.localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};globalThis.FormData=class{constructor(form){this.data=form.data;}get(k){return this.data[k]??null;}getAll(k){return Array.isArray(this.data[k])?this.data[k]:this.data[k]?[this.data[k]]:[];}};
const toolRegistry=[];document.modelContext={registerTool:t=>toolRegistry.push(t)};
function click(dataset){const el={dataset,closest:selector=>selector==='button'?el:selector==='[data-slice]'&&dataset.slice?el:null};return listeners.click({target:el});}
function submit(data={}){Object.assign(activeForm.data,data);listeners.submit({preventDefault(){},target:activeForm});}
function input(data){Object.assign(activeForm.data,data);listeners.input({target:{closest:q=>q==='#item-form'?activeForm:null}});}
const state=()=>JSON.parse(storage.get(KEY));const potRateOf=id=>state().items.filter(i=>i.potId===id&&i.type==='saving'&&i.frequency==='month'&&!i.end).reduce((n,i)=>n+i.amount,0);const page=()=>get('#app').innerHTML;
await import('../dist/planner-ui.js?test');
// Springt mit Zurück/Weiter zum laufenden Monat (der Jahr-Bereich, der das früher erledigte, ist seit 3.8 weg).
async function goCurrent(){const shown=page().match(/aktuell ([^"]+)"/)?.[1];for(let k=-36;k<=36;k++)if(monthName(shiftMonth(currentMonth(),k))===shown){for(let j=0;j<Math.abs(k);j++)await click({action:k<0?'next':'prev'});return}throw Error('Monat nicht gefunden: '+shown)}
// 3.0: Bereich Monat mit unterer Navigation und Plus-Taste für die Schnellerfassung.
assert.match(page(),/class="tabbar"/);assert.match(page(),/data-action="quick-add"/);for(const v of ['plan','savings'])assert.match(page(),new RegExp('data-view="'+v+'"'));assert.doesNotMatch(page(),/data-view="year"/);assert.doesNotMatch(page(),/class="fab"/);assert.doesNotMatch(page(),/data-view="actuals"/);


await click({action:'new-income'});input({title:'Gehalt',amount:'3.000,00'});assert.match(get('#live-projection').innerHTML,/3.000,00/);submit();assert.equal(totals(state(),currentMonth()).income,300000);
await click({action:'new-expense'});input({title:'Miete',amount:'900,00'});assert.match(get('#live-projection').innerHTML,/2.100,00/);submit();assert.equal(totals(state(),currentMonth()).remaining,210000);assert.match(page(),/hero-value/);assert.match(page(),/900,00/);assert.match(page(),/2\.100,<small>00/);
const rent=state().items.find(i=>i.title==='Miete');await click({action:'edit-item',id:rent.id});input({amount:'950.50'});assert.match(get('#live-projection').innerHTML,/2.049,50/);submit();assert.equal(totals(state(),currentMonth()).remaining,204950);
await click({action:'delete-item',id:rent.id});assert.equal(totals(state(),currentMonth()).remaining,300000);assert.match(get('#toast').innerHTML,/Rückgängig/);await click({action:'undo'});assert.equal(totals(state(),currentMonth()).remaining,204950);
await click({action:'new-expense'});await click({frequency:'year'});input({title:'Versicherung',amount:'120'});assert.match(get('#live-projection').innerHTML,/1.929,50/);submit();assert.equal(totals(state(),currentMonth()).expense,107050);
assert.match(page(),/Miete/);assert.match(page(),/group-head/);
await click({view:'savings'});assert.match(page(),/Neues Ziel/);assert.match(page(),/Neue Rücklage/);assert.ok(!page().includes('data-view="analysis"'));assert.ok(!page().includes('NaN'));
const before=storage.get(KEY);await click({action:'demo'});assert.match(page(),/Beispielplan/);await click({action:'new-expense'});submit({title:'Nur Demo',amount:'99'});assert.equal(storage.get(KEY),before);await click({action:'demo'});assert.equal(storage.get(KEY),before);
await click({action:'new-expense'});submit({title:'<script>alert(1)</script>',amount:'3,33'});assert.match(page(),/&lt;script&gt;/);assert.ok(!page().includes('<script>alert'));
const restore=storage.get(KEY);await get('#import-file').change({target:{files:[{size:2,text:async()=>'{}'}]}});assert.equal(storage.get(KEY),restore);
await get('#import-file').change({target:{files:[{size:before.length,text:async()=>before}]}});submit();assert.equal(state().items.length,JSON.parse(before).items.length);
const previous=storage.get(KEY),save=localStorage.setItem;localStorage.setItem=()=>{throw Error('QuotaExceededError')};await click({action:'new-expense'});submit({title:'Unstored',amount:'100'});assert.equal(storage.get(KEY),previous);assert.equal(get('#dialog').open,true);localStorage.setItem=save;
assert.equal(toolRegistry.length,0);
console.log('PASS: direct add/edit/delete/undo; live form projection; annual payment in full; month overview rendering; demo isolation; escaping; restore validation; storage failure preservation; no outdated chart tool registered.');
const {blank:legacyBlank}=await import('../dist/legacy.js');
const old=legacyBlank();old.settings.defaultBudget=250000;old.transactions.push({id:'legacyfuture',title:'Future dated',amount:12000,type:'expense',category:'c0',note:'retained',date:currentMonth()+'-28'});const oldRaw=JSON.stringify(old);storage.clear();storage.set('spielraum.v1',oldRaw);
await import('../dist/planner-ui.js?migration-test');
assert.equal(storage.get('spielraum.v1'),oldRaw);assert.equal(state().version,2);assert.equal(totals(state(),currentMonth()).expense,12000);assert.equal(totals(state(),currentMonth()).income,250000);assert.match(page(),/bisherigen Posten sind übernommen/);
console.log('PASS: automatic browser-state migration keeps the original V1 value and immediately includes a future-dated expense.');
const {blank}=await import('../dist/planner.js');
const {UPDATE_BACKUP_KEY}=await import('../dist/intelligence.js');
const previousPlan=blank();previousPlan.items=[{id:'prior',title:'ETF Sparplan',amount:15000,type:'saving',category:'c7',frequency:'month',start:currentMonth(),end:'',note:'must survive'}];
const priorRaw=JSON.stringify(previousPlan);storage.clear();storage.set(KEY,priorRaw);
await import('../dist/planner-ui.js?category-migration');
assert.equal(storage.get(UPDATE_BACKUP_KEY),priorRaw);assert.deepEqual(state().items,previousPlan.items);assert.equal(state().categories.length,23);
await click({action:'new-expense'});input({title:'Klavierunterricht',amount:'80'});await click({action:'inline-category'});assert.equal(get('#inline-category-fields').hidden,false);assert.equal(activeForm.data.title,'Klavierunterricht');assert.equal(activeForm.data.amount,'80');submit({'new-category-name':'Musikunterricht','new-category-keywords':'Klavier'});const music=state().categories.find(c=>c.name==='Musikunterricht');assert.ok(music);assert.equal(state().items.find(i=>i.title==='Klavierunterricht').category,music.id);
await click({action:'new-expense'});input({title:'ETF',amount:'100'});await click({itemType:'saving'});assert.equal(activeForm.data.amount,'100');submit();assert.equal(state().items.find(i=>i.title==='ETF').type,'saving');assert.equal(state().items.find(i=>i.title==='ETF').category,'c_retirement');
await click({action:'review-categories'});submit({pick:['prior']});assert.equal(state().items.find(i=>i.id==='prior').category,'c_retirement');assert.equal(state().items.find(i=>i.id==='prior').amount,15000);
await click({view:'plan'});assert.ok(!page().includes('Analyse & Tagesvergleich'));
assert.match(page(),/<h2>Sparen<\/h2>/);assert.match(page(),/ETF Sparplan/);
const safe=storage.get(KEY);storage.clear();storage.set(KEY,priorRaw);const writer=localStorage.setItem;localStorage.setItem=()=>{throw Error('QuotaExceededError')};await import('../dist/planner-ui.js?blocked-upgrade');assert.equal(storage.get(KEY),priorRaw);assert.match(page(),/nicht sicher geladen/);localStorage.setItem=writer;
console.log('PASS: update backup is byte-identical; original items retained; inline category preserves draft; type switch preserves amount; reviewed assignments; removed analysis navigation; upgrade failure preserves stored original.');
storage.clear();const reserveOld=blank();reserveOld.settings.categoryEdition=1;reserveOld.items=[{id:'income',title:'Gehalt',amount:300000,type:'income',category:'c7',frequency:'month',start:currentMonth(),end:'',note:''}];const reserveRaw=JSON.stringify(reserveOld);storage.set(KEY,reserveRaw);await import('../dist/planner-ui.js?reserves');
const {RESERVE_BACKUP_KEY,reserveSummary}=await import('../dist/reserves.js');assert.equal(storage.get(RESERVE_BACKUP_KEY),reserveRaw);assert.deepEqual(state().items,reserveOld.items);
await click({view:'savings'});assert.match(page(),/Neue Rücklage/);assert.match(page(),/Notgroschen/);await click({action:'pot-preset',name:'Urlaubstopf'});assert.ok(!('goal' in activeForm.data));submit({balance:'1.000',month:currentMonth()});assert.equal(state().pots[0].goal,0);assert.equal(state().pots.length,1);const potId=state().pots[0].id;assert.equal(reserveSummary(state(),currentMonth()).balance,100000);assert.equal(totals(state(),currentMonth()).income,300000);
await click({action:'pot-deposit',id:potId});assert.equal(activeForm.data.potId,potId);input({amount:'300'});await click({frequency:'month'});assert.match(get('#live-projection').innerHTML,/1.300,00/);submit();assert.equal(reserveSummary(state(),currentMonth()).balance,130000);assert.equal(totals(state(),currentMonth()).remaining,300000);assert.equal(totals(state(),shiftMonth(currentMonth(),1)).remaining,270000);
await click({action:'pot-withdraw',id:potId});submit({amount:'100'});assert.equal(reserveSummary(state(),currentMonth()).balance,120000);assert.equal(totals(state(),currentMonth()).remaining,310000);
await click({action:'pot-correct',id:potId});submit({balance:'1500',month:currentMonth()});assert.equal(reserveSummary(state(),currentMonth()).balance,170000);await click({action:'undo'});assert.equal(reserveSummary(state(),currentMonth()).balance,120000);
await click({action:'pot-detail',id:potId});assert.match(get('#dialog').innerHTML,/Einzahlung Urlaubstopf/);const withdrawal=state().items.find(i=>i.type==='income'&&i.potId);await click({action:'delete-item',id:withdrawal.id});assert.equal(reserveSummary(state(),currentMonth()).balance,130000);await click({action:'undo'});assert.equal(reserveSummary(state(),currentMonth()).balance,120000);
await click({action:'pot-edit',id:potId});submit({name:'Reisekasse'});assert.equal(state().pots[0].name,'Reisekasse');await click({action:'pot-delete',id:potId});assert.match(get('#form-error').textContent,/verknüpfte Posten/);assert.equal(state().pots.length,1);
const restorePots=storage.get(KEY);await get('#import-file').change({target:{files:[{size:restorePots.length,text:async()=>restorePots}]}});submit();assert.equal(state().pots[0].name,'Reisekasse');assert.equal(reserveSummary(state(),currentMonth()).balance,120000);
console.log('PASS: reserves update keeps original data and backup; pot creation, deposit, withdrawal, correction and undo reconcile; linked-pot deletion blocked; restore retains balances.');
// Cashflow edition: the actual UI event path, persistence, and separation from planning.
await click({view:'plan'});await click({action:'new-expense'});input({title:'Zukunftsreise',amount:'300',potId:'__new','new-pot-name':'Fernreise',paymentDay:'31'});assert.match(get('#live-projection').innerHTML,/Rücklage für Fernreise/);assert.match(get('#live-projection').innerHTML,/300,00/);submit();const newPot=state().pots.find(p=>p.name==='Fernreise'),contribution=state().items.find(i=>i.title==='Zukunftsreise');assert.ok(newPot);assert.equal(contribution.type,'saving');assert.equal(contribution.potId,newPot.id);assert.equal(contribution.paymentDay,31);
await click({view:'savings'});assert.match(page(),/Anfang /);assert.match(page(),/Fernreise/);assert.match(page(),/\+300\s€ im Monat/);assert.doesNotMatch(page(),/Abbuchungen & Entnahmen/);assert.ok(!page().includes('reserve-donut'));
const planBefore=totals(state(),currentMonth()),reserveBefore=reserveSummary(state(),currentMonth());await click({view:'plan'});assert.match(page(),/Noch frei im/);await click({action:'actual-new'});submit({title:'Supermarkt',amount:'45,67',date:currentMonth()+'-12',category:'c1'});assert.equal(state().actualExpenses.length,1);assert.equal(state().actualExpenses[0].amount,4567);assert.match(page(),/45,67/);assert.match(page(),/Lebensmittel/);assert.deepEqual(totals(state(),currentMonth()),planBefore);assert.deepEqual(reserveSummary(state(),currentMonth()),reserveBefore);
const purchase=state().actualExpenses[0];await click({action:'actual-edit',id:purchase.id});submit({amount:'50'});assert.equal(state().actualExpenses[0].amount,5000);assert.match(page(),/50,00/);assert.match(page(),/Ohne Budget/);await click({action:'actual-delete',id:purchase.id});assert.equal(state().actualExpenses.length,0);await click({action:'undo'});assert.equal(state().actualExpenses.length,1);
await click({action:'actual-new'});submit({title:'Blumen',amount:'12',date:currentMonth()+'-14',category:'__new',newCategory:'Mein Garten'});assert.ok(state().categories.find(c=>c.name==='Mein Garten'));assert.equal(state().actualExpenses.length,2);await click({action:'delete-category',id:state().categories.find(c=>c.name==='Mein Garten').id});assert.match(get('#form-error').textContent,/noch von Posten verwendet/);
const safeActual=storage.get(KEY);localStorage.setItem=()=>{throw Error('QuotaExceededError')};await click({action:'actual-new'});submit({title:'Nicht gespeichert',amount:'12',date:currentMonth()+'-14'});assert.equal(storage.get(KEY),safeActual);assert.equal(get('#dialog').open,true);localStorage.setItem=save;
console.log('PASS: inline pot from expense; immediate linked projection; actual expense add/edit/delete/undo; separate budget and pot totals; custom categories; category deletion protection; save failure retains data.');


await click({action:'close'});await click({view:'savings'});assert.ok(!page().includes('data-view="analysis"'));assert.match(page(),/data-view="savings" class="active"/);const beforeGoals=totals(state(),currentMonth()),beforeGoalPots=state().pots.length;
await click({action:'goal-new'});submit({title:'Espressomaschine',price:'1200',saved:'',mode:'flex',deadline:shiftMonth(currentMonth(),2),note:'<b>Wunsch</b>'});assert.equal(state().goals.length,1);const goal=state().goals[0];assert.equal(goal.price,120000);assert.equal(state().pots.length,beforeGoalPots+1);assert.ok(goal.potId);assert.deepEqual(totals(state(),currentMonth()),beforeGoals);assert.match(page(),/400\s€ im Monat nötig/);await click({action:'goal-edit',id:goal.id});assert.match(get('#dialog').innerHTML,/&lt;b&gt;Wunsch&lt;\/b&gt;/);await click({action:'close'});
const beforeNext=totals(state(),shiftMonth(currentMonth(),1));await click({action:'goal-plan',id:goal.id});assert.equal(activeForm.data.deadline,shiftMonth(currentMonth(),2));submit({mode:'date',start:currentMonth()});assert.equal(totals(state(),currentMonth()).saving,beforeGoals.saving);assert.equal(totals(state(),shiftMonth(currentMonth(),1)).saving,beforeNext.saving+40000);assert.doesNotMatch(page(),/im Monat fehlen/);assert.match(page(),/400\s€ im Monat/);assert.equal(state().items.filter(i=>i.potId===goal.potId).length,1);
await click({action:'goal-new',pot:goal.potId});submit({title:'Doppelt belegt',price:'500'});assert.equal(state().goals.length,1);assert.match(get('#form-error').textContent,/nur einem offenen Ziel/);await click({action:'close'});
await click({action:'goal-edit',id:goal.id});submit({price:'1500'});assert.equal(state().goals[0].price,150000);assert.match(page(),/100\s€ im Monat fehlen/);const planWithGoal=totals(state(),currentMonth());await click({action:'goal-done',id:goal.id});submit();assert.equal(state().goals[0].status,'done');assert.deepEqual(totals(state(),currentMonth()),planWithGoal);await click({action:'undo'});assert.equal(state().goals[0].status,'active');await click({action:'goal-delete',id:goal.id});submit();assert.equal(state().goals.length,0);assert.ok(state().pots.some(p=>p.id===goal.potId));assert.deepEqual(totals(state(),currentMonth()),planWithGoal);await click({action:'undo'});assert.equal(state().goals.length,1);
await click({action:'pot-delete',id:goal.potId});assert.match(get('#form-error').textContent,/mit einem Ziel verknüpft/);
const allGoalData=storage.get(KEY);await get('#import-file').change({target:{files:[{size:allGoalData.length,text:async()=>allGoalData}]}});submit();assert.equal(state().goals[0].title,'Espressomaschine');assert.equal(state().goals[0].potId,goal.potId);
console.log('PASS: goals CRUD and undo, optional pot creation, unique funding, deadline rate added only on save, recurring end date, deletion retains pot and payments, backup restores goals.');

// 3.0: Kauf prüfen, Szenarien, Zeitplan, CSV-Import und Monatsabschluss sind aus der Oberfläche entfernt; gespeicherte Daten bleiben unberührt.
await click({view:'savings'});assert.doesNotMatch(page(),/data-action="purchase-start"/);assert.doesNotMatch(page(),/goal-mode-/);const keepDecisions=structuredClone(state().decisions);await click({action:'goal-mode-decisions'});await click({action:'scenario-new'});await click({action:'csv-start'});assert.deepEqual(state().decisions,keepDecisions);
await click({view:'plan'});assert.doesNotMatch(page(),/csv-picker|month-close|Import &amp; Monatsabschluss/);
console.log('PASS: removed decision, timeline, CSV and month-closure entry points without touching stored data.');

const {enhanceState:enhanceCheckoff}=await import('../dist/intelligence.js');
const checkoffState=enhanceCheckoff(blank());checkoffState.items=[{id:'food_check',title:'Lebensmittel',amount:40000,type:'expense',category:'c1',frequency:'month',start:currentMonth(),end:'',note:''},{id:'salary_check',title:'Gehalt',amount:250000,type:'income',category:'c7',frequency:'month',start:currentMonth(),end:'',note:''}];storage.clear();storage.set(KEY,JSON.stringify(checkoffState));await import('../dist/planner-ui.js?checkoff');assert.match(page(),/<h2>Budgets<\/h2>/);assert.match(page(),/400,00/);
const stablePlan=totals(state(),currentMonth());await click({action:'plan-pay-part',id:'food_check'});activeForm.data.amount='100';listeners.input({target:{closest:q=>q==='#plan-payment-form'?activeForm:null}});assert.match(get('#payment-preview').innerHTML,/300,00/);submit();assert.equal(state().actualExpenses.length,1);assert.equal(state().actualExpenses[0].planItemId,'food_check');assert.deepEqual(totals(state(),currentMonth()),stablePlan);assert.match(page(),/300,00/);
await click({action:'plan-pay-full',id:'food_check'});assert.deepEqual(state().actualExpenses.map(x=>x.amount),[10000,30000]);assert.match(page(),/class="tick on" data-action="month-item" data-id="food_check"/);await click({action:'plan-pay-full',id:'food_check'});assert.equal(state().actualExpenses.length,2);await click({action:'close'});await click({action:'undo'});assert.equal(state().actualExpenses.length,1);
await click({action:'actual-new'});submit({title:'Supermarkt vorhanden',amount:'50',category:'c1',date:currentMonth()+'-02'});const unlinkedPurchase=state().actualExpenses.find(x=>x.title==='Supermarkt vorhanden');await click({action:'plan-pay-full',id:'food_check'});assert.match(get('#dialog').innerHTML,/bereits vorhanden/);assert.equal(state().actualExpenses.length,2);await click({action:'plan-payment-link',id:unlinkedPurchase.id,plan:'food_check',month:currentMonth()});assert.equal(state().actualExpenses.length,2);assert.equal(state().actualExpenses.find(x=>x.id===unlinkedPurchase.id).planItemId,'food_check');assert.match(page(),/250,00/);
const partialPayment=state().actualExpenses.find(x=>x.title==='Lebensmittel');await click({action:'plan-payment-delete',id:partialPayment.id,plan:'food_check',month:currentMonth()});assert.equal(state().actualExpenses.length,1);assert.match(page(),/350,00/);await click({action:'close'});await click({action:'undo'});assert.equal(state().actualExpenses.length,2);
const checkoffRaw=storage.get(KEY),saveCheckoff=localStorage.setItem;localStorage.setItem=()=>{throw Error('QuotaExceededError')};await click({action:'plan-pay-full',id:'food_check'});assert.equal(storage.get(KEY),checkoffRaw);localStorage.setItem=saveCheckoff;await click({action:'next'});assert.match(page(),/400,00\s€<small>von 400,00\s€/);
console.log('PASS: partial payment live preview, remaining-only checkoff, repeat protection, actual-ledger linkage, existing-payment assignment without duplication, deletion and undo, storage failure preservation and independent months.');
// 3.0: Schnellerfassung, Zuordnung, Detailblatt.
await click({action:'prev'});const qBefore=state().actualExpenses.length,planStable=totals(state(),currentMonth());
await click({action:'quick-add'});assert.match(get('#dialog').innerHTML,/Wofür\?/);assert.match(get('#dialog').innerHTML,/value="food_check" checked/);
submit({amount:'0'});assert.match(get('#form-error').textContent,/größer als 0/);assert.equal(state().actualExpenses.length,qBefore);
submit({amount:'12,34',target:'food_check',date:currentMonth()+'-03'});assert.equal(state().actualExpenses.length,qBefore+1);const quickEntry=state().actualExpenses.at(-1);assert.equal(quickEntry.planItemId,'food_check');assert.equal(quickEntry.planGroupId,'food_check');assert.equal(quickEntry.amount,1234);assert.deepEqual(totals(state(),currentMonth()),planStable);assert.equal(get('#dialog').open,false);
await click({action:'quick-add'});assert.match(get('#dialog').innerHTML,/Bezeichnung \(optional\)/);assert.doesNotMatch(get('#dialog').innerHTML,/<summary>Bezeichnung/);submit({amount:'4,50',target:'food_check',title:'Bäcker',date:currentMonth()+'-03'});assert.equal(state().actualExpenses.at(-1).title,'Bäcker');assert.equal(state().actualExpenses.at(-1).planItemId,'food_check');await click({action:'month-item',id:'food_check'});assert.match(get('#dialog').innerHTML,/Bäcker/);await click({action:'close'});
await click({action:'quick-add'});submit({amount:'7',target:'none',category:'c1',title:'Kiosk',date:currentMonth()+'-04'});const kiosk=state().actualExpenses.at(-1);assert.equal(kiosk.planItemId||'','');assert.equal(kiosk.title,'Kiosk');assert.match(page(),/<h2>Ohne Budget<\/h2>/);assert.match(page(),new RegExp('data-action="month-link" data-id="'+kiosk.id+'" data-plan="food_check"'));
await click({action:'month-link',id:kiosk.id,plan:'food_check'});assert.equal(state().actualExpenses.find(x=>x.id===kiosk.id).planItemId,'food_check');await click({action:'undo'});assert.equal(state().actualExpenses.find(x=>x.id===kiosk.id).planItemId||'','');
await click({action:'month-link-all'});assert.equal(state().actualExpenses.find(x=>x.id===kiosk.id).planItemId,'food_check');
await click({action:'quick-add'});const countDate=state().actualExpenses.length;submit({amount:'5',target:'food_check',date:shiftMonth(currentMonth(),1)+'-01'});assert.match(get('#form-error').textContent,/Datum im/);assert.equal(state().actualExpenses.length,countDate);await click({action:'close'});
await click({action:'month-item',id:'food_check'});assert.match(get('#dialog').innerHTML,/Zahlungen im/);const sheetPay=state().actualExpenses.find(x=>x.planItemId==='food_check');await click({action:'month-pay-delete',id:sheetPay.id,plan:'food_check'});assert.ok(!state().actualExpenses.some(x=>x.id===sheetPay.id));await click({action:'undo'});assert.ok(state().actualExpenses.some(x=>x.id===sheetPay.id));await click({action:'close'});
console.log('PASS: quick entry with budget linkage and validation, unbudgeted purchase with one-tap and bulk assignment plus undo, item sheet payment removal and undo.');

const quarterState=enhanceCheckoff(blank());storage.clear();storage.set(KEY,JSON.stringify(quarterState));await import('../dist/planner-ui.js?quarterly');
await click({action:'new-income'});submit({title:'Gehalt',amount:'3000'});
await click({action:'new-expense'});await click({frequency:'quarter'});input({title:'GEZ',amount:'60'});assert.match(get('#live-projection').innerHTML,/2.940,00/);submit();
const quarterItem=state().items.find(x=>x.title==='GEZ');assert.equal(quarterItem.frequency,'quarter');assert.equal(quarterItem.cycleStart,currentMonth());
const quarterPage=page();assert.ok(quarterPage.indexOf('hero-value')<quarterPage.indexOf('<h2>Rechnungen</h2>'));assert.ok(quarterPage.indexOf('flow-legend')<quarterPage.indexOf('<h2>Rechnungen</h2>'));assert.match(quarterPage,/von 3\.000,00\s€ Einnahmen/);assert.match(quarterPage,/alle 3 Monate/);
await click({action:'plan-pay-full',id:quarterItem.id});assert.match(page(),/2.940,00/);assert.equal(state().actualExpenses[0].amount,6000);
await click({action:'next'});assert.equal(totals(state(),shiftMonth(currentMonth(),1)).expense,0);assert.ok(!page().includes(`data-id="${quarterItem.id}"`));
await click({action:'next'});await click({action:'next'});assert.match(page(),/alle 3 Monate/);assert.ok(page().includes(`data-action="plan-pay-full" data-id="${quarterItem.id}"`));
console.log('PASS: quarterly editor, immediate projection, income/checklist/balance layout order, full payment and three-month recurrence.');

const graphicState=enhanceCheckoff(blank());graphicState.pots=[{id:'graphics_pot',name:'Puffer',color:'#71668b',goal:0,note:'',checkpoints:[{month:currentMonth(),balance:50000}]}];graphicState.items=[{id:'graphics_salary',title:'Gehalt',amount:292500,type:'income',category:'c1',frequency:'month',start:currentMonth(),end:'',note:''},{id:'graphics_withdraw',title:'Entnahme',amount:2000,type:'income',category:'c1',frequency:'month',start:currentMonth(),end:'',note:'',potId:'graphics_pot'},{id:'graphics_food',title:'Lebensmittel',amount:40000,type:'expense',category:'c1',frequency:'month',start:currentMonth(),end:'',note:''}];
storage.clear();storage.set(KEY,JSON.stringify(graphicState));await import('../dist/planner-ui.js?graphics');
assert.match(page(),/class="flow"/);assert.match(page(),/von 2\.945,00\s€ Einnahmen, davon 20,00\s€ aus Töpfen/);assert.match(page(),/Frei<\/span><b>2\.545,00/);
await click({action:'plan-pay-part',id:'graphics_food'});assert.match(get('#dialog').innerHTML,/Bezeichnung \(optional\)/);submit({amount:'100',title:'Großeinkauf'});assert.equal(state().actualExpenses.at(-1).title,'Großeinkauf');assert.match(page(),/Ausgegeben<\/span><b>100,00/);assert.match(page(),/Budget übrig<\/span><b>300,00/);assert.match(page(),/Frei<\/span><b>2\.545,00/);
await click({action:'undo'});assert.match(page(),/Ausgegeben<\/span><b>0,00/);assert.match(page(),/Budget übrig<\/span><b>400,00/);assert.equal(state().actualExpenses.length,0);assert.deepEqual(state().items,graphicState.items);assert.deepEqual(state().pots,graphicState.pots);
console.log('PASS: split salary and reserve income, the flow bar updates on partial payment and undo without mutating the plan or pots.');

const reliableState=enhanceCheckoff(blank());reliableState.items=[{id:'reliable_food',title:'Lebensmittel',amount:40000,type:'expense',category:'c1',frequency:'month',start:shiftMonth(currentMonth(),-1),end:'',note:''},{id:'reliable_year',title:'Jahresvertrag',amount:12000,type:'expense',category:'c6',frequency:'year',start:shiftMonth(currentMonth(),-1),end:'',note:''}];storage.clear();storage.set(KEY,JSON.stringify(reliableState));await import('../dist/planner-ui.js?reliable');
assert.match(page(),/Zahlungsmonat für 1 Jahresposten prüfen/);assert.match(page(),/<h2>Rechnungen<\/h2>/);assert.match(page(),/<h2>Budgets<\/h2>/);await click({action:'plan-pay-part',id:'reliable_food'});submit({amount:'100'});const stableActual=structuredClone(state().actualExpenses);
await click({view:'plan'});await click({action:'edit-item',id:'reliable_food'});submit({amount:'450',title:'Wocheneinkauf',category:'c4'});const revisedFood=state().items.find(i=>i.title==='Wocheneinkauf');assert.notEqual(revisedFood.id,'reliable_food');assert.match(page(),/Budget übrig<\/span><b>350,00/);assert.deepEqual(state().actualExpenses,stableActual);assert.doesNotMatch(page(),/Vorläufig: Es gibt/);
await click({action:'plan-payment-kind',id:revisedFood.id});submit({pace:'fixed'});assert.match(page(),/Rechnungen<\/span><b>360,00/);assert.match(page(),/Budget übrig<\/span><b>0,00/);assert.deepEqual(state().actualExpenses,stableActual);
await click({action:'plan-payments',id:revisedFood.id});await click({action:'reconcile-edit',id:stableActual[0].id});assert.equal(activeForm.data.planItemId,revisedFood.id);await click({action:'close'});
await click({action:'plan-payments',id:revisedFood.id});await click({action:'plan-payment-delete',id:stableActual[0].id,plan:revisedFood.id,month:currentMonth()});assert.equal(state().actualExpenses.length,0);await click({action:'close'});await click({action:'undo'});assert.equal(state().actualExpenses.length,1);
await click({action:'plan-pay-full',id:'reliable_year'});assert.equal(state().actualExpenses.find(i=>i.planItemId==='reliable_year').amount,1000);await click({action:'review-annual'});await click({action:'annual-review-item',id:'reliable_year'});const beforeReview=storage.get(KEY);submit();assert.equal(storage.get(KEY),beforeReview);submit({annualMonth:currentMonth()});assert.equal(state().items.find(i=>i.groupId==='reliable_year'&&i.start===currentMonth()).annualPayment,true);assert.doesNotMatch(page(),/Zahlungsmonat für 1 Jahresposten prüfen/);assert.match(page(),/Rechnungen<\/span><b>460,00/);assert.equal(totals(state(),shiftMonth(currentMonth(),-1)).expense,41000);assert.equal(totals(state(),shiftMonth(currentMonth(),1)).expense,45000);assert.equal(totals(state(),shiftMonth(currentMonth(),12)).expense,57000);
console.log('PASS: fixed/variable groups and changes, old payment preservation after plan revision, resolved edit/delete/undo, required annual payment-month review, prior-month preservation and annual recurrence.');

// Ein Monatsbereich: zusätzliche Käufe bleiben über Planrevisionen verknüpft; Ziele ohne Kaufprüfung.
assert.match(page(),/hero-value/);const unifiedBefore=state().actualExpenses.length;
await click({action:'actual-new'});submit({title:'Zusätzlicher Einkauf',amount:'25',category:'c1',date:currentMonth()+'-09',planItemId:revisedFood.id});assert.equal(state().actualExpenses.length,unifiedBefore+1);assert.equal(state().actualExpenses.at(-1).planGroupId,'reliable_food');assert.equal(state().actualExpenses.at(-1).category,'c4');assert.match(page(),/Zusätzlicher Einkauf/);
await click({action:'new-income'});submit({title:'Gehalt für Ziele',amount:'3000',category:'c7'});await click({view:'savings'});assert.doesNotMatch(page(),/>Entscheidungen<\/button>/);await click({action:'goal-new'});submit({title:'Kaffeemühle',price:'260',saved:'',mode:'flex',deadline:currentMonth(),note:''});assert.equal(state().goals.at(-1).title,'Kaffeemühle');assert.match(page(),/Kaffeemühle/);assert.doesNotMatch(page(),/Kauf prüfen/);
console.log('PASS: one month area, direct new-purchase linkage across revisions, goals without purchase review.');

// 3.3: Sparen – Ziele flexibel oder mit fester Rate, Einzahlen, Rate ändern, Jahreskosten glätten; Jahr – zwölf Monate, Verträge, Rückblick.
{
const {shiftMonth:shift}=await import('../dist/planner.js');const {reserveSummary:rs}=await import('../dist/reserves.js');const {sinkingCandidates:sc}=await import('../dist/sinking.js');
await click({view:'savings'});assert.doesNotMatch(page(),/data-wishplan-range|Fahrplan/);
const mill=state().goals.find(g=>g.title==='Kaffeemühle');assert.ok(mill.potId);await click({action:'goal-open',id:mill.id});assert.match(get('#dialog').innerHTML,/Einzahlen/);assert.match(get('#dialog').innerHTML,/Feste Rate/);
const freeBefore=totals(state(),currentMonth()).remaining;await click({action:'sv-deposit',goal:mill.id});submit({amount:'100',month:currentMonth()});assert.equal(rs(state(),currentMonth()).pots.find(p=>p.id===mill.potId).balance,10000);assert.equal(totals(state(),currentMonth()).remaining,freeBefore-10000);assert.match(get('#toast').innerHTML,/Rückgängig/);
await click({action:'sv-deposit',goal:mill.id});submit({amount:'50',month:shift(currentMonth(),1)});assert.equal(rs(state(),shift(currentMonth(),1)).pots.find(p=>p.id===mill.potId).balance,15000);await click({action:'undo'});assert.equal(rs(state(),shift(currentMonth(),1)).pots.find(p=>p.id===mill.potId).balance,10000);
await click({action:'goal-new'});submit({title:'Rundreise',price:'2500',saved:'1000',mode:'rate',rate:'150',start:currentMonth(),note:''});const trip=state().goals.find(g=>g.title==='Rundreise');assert.equal(rs(state(),currentMonth()).pots.find(p=>p.id===trip.potId).balance,115000);assert.equal(trip.deadline,shift(currentMonth(),9));assert.equal(rs(state(),trip.deadline).pots.find(p=>p.id===trip.potId).balance,250000);assert.match(page(),/Rundreise/);
await click({action:'sv-rate',goal:trip.id});assert.equal(activeForm.data.rate,'150,00');assert.match(get('#dialog').innerHTML,/Belastet das Budget ab/);assert.equal((get('#dialog').innerHTML.match(/<option /g)||[]).length,12,'zwölf Budget-Monate zur Auswahl');submit({mode:'rate',rate:'250',start:shift(currentMonth(),1)});const tripRates=state().items.filter(i=>i.potId===trip.potId&&i.frequency==='month');assert.equal(totals(state(),currentMonth()).items.find(i=>i.potId===trip.potId).monthlyAmount,15000);assert.equal(totals(state(),shift(currentMonth(),1)).items.find(i=>i.potId===trip.potId).monthlyAmount,25000);assert.ok(tripRates.length>=2);
await click({action:'sv-rate',goal:trip.id});submit({mode:'none',start:shift(currentMonth(),1)});assert.ok(!totals(state(),shift(currentMonth(),1)).items.some(i=>i.potId===trip.potId));assert.ok(totals(state(),currentMonth()).items.some(i=>i.potId===trip.potId));await click({action:'undo'});
await click({action:'new-expense'});await click({frequency:'year'});submit({title:'Kfz-Versicherung',amount:'600',annualMonth:shift(currentMonth(),5)});await click({view:'savings'});assert.match(page(),/Jahreskosten glätten/);
await click({action:'sinking-open'});assert.match(get('#dialog').innerHTML,/Kfz-Versicherung/);const ins=state().items.find(i=>i.title==='Kfz-Versicherung');const dueBefore=totals(state(),shift(currentMonth(),5)).remaining;
await click({action:'sinking-start',key:ins.id});submit({mode:'now'});const sink=state().pots.find(p=>p.name==='Kfz-Versicherung');assert.ok(sink);assert.ok(state().items.some(i=>i.covers===ins.id&&i.type==='income'));assert.equal(rs(state(),shift(currentMonth(),4)).pots.find(p=>p.id===sink.id).balance,60000,"fünf Überweisungen bis vor der Zahlung");assert.equal(totals(state(),shift(currentMonth(),5)).remaining,dueBefore+60000-12000,"Zahlungsmonat: Entnahme gleicht aus, belastet nur die letzte Rate");assert.ok(!sc(state(),currentMonth()).some(c=>c.key===ins.id));
await click({action:'savings-pot',id:sink.id});assert.match(get('#dialog').innerHTML,/belastet den Monat nicht/);await click({action:'undo'});assert.ok(!state().pots.some(p=>p.name==='Kfz-Versicherung'));
await click({action:'sinking-dismiss',key:ins.id});assert.deepEqual(state().settings.sinkingDismissed,[ins.id]);assert.ok(!sc(state(),currentMonth()).some(c=>c.key===ins.id));
await click({action:'pot-new'});submit({name:'Notgroschen',balance:'500',month:currentMonth()});const freePot=state().pots.find(p=>p.name==='Notgroschen');assert.ok(page().indexOf('sv-reserves')<page().indexOf('sv-goals'));assert.match(page(),/rcard-total/);assert.doesNotMatch(page(),/class="rbar"/);await click({action:'pot-new'});submit({name:'Urlaub',balance:'300',month:currentMonth()});assert.match(page(),/class="rbar"/);assert.match(page(),/--pot-2/);assert.match(page(),/63 %/);assert.ok(page().includes('data-action="savings-pot" data-id="'+freePot.id+'"'));await click({action:'savings-pot',id:freePot.id});assert.match(get('#dialog').innerHTML,/Verlauf und Bestände/);assert.match(get('#dialog').innerHTML,/Ziel setzen/);
await click({action:'sv-rate',pot:freePot.id});submit({mode:'rate',rate:'50',start:currentMonth()});assert.equal(potRateOf(freePot.id),5000);await click({action:'goal-new',pot:freePot.id});submit({title:'Puffer',price:'3000',deadline:''});assert.equal(state().goals.find(g=>g.title==='Puffer').potId,freePot.id);
await click({action:'settings'});assert.match(get('#dialog').innerHTML,/data-action="theme" data-theme="auto" aria-pressed="true"/);await click({action:'theme',theme:'dark'});assert.equal(storage.get('spielraum.theme'),'dark');assert.match(get('#dialog').innerHTML,/data-theme="dark" aria-pressed="true"/);await click({action:'close'});
await click({view:'savings'});assert.match(page(),/view-savings/);await click({view:'plan'});await goCurrent();assert.match(page(),/Noch frei im/);assert.doesNotMatch(page(),/data-action="year-/);
}
console.log('PASS: goals flexible and fixed (date and rate), deposits with undo, rate change and stop from a month, sinking fund for annual cost with undo and dismissal, reserve rate and goal on pot, theme switch; no year area, plus button in the month overview.');
// 3.2.1: Einnahmen und Rücklagen lassen sich im Editor löschen (mit Rückgängig); Topfblatt bietet Bestand anpassen und Einzahlen.
{
await click({view:'plan'});await goCurrent();
const inc=state().items.find(i=>i.title==='Gehalt für Ziele');
await click({action:'edit-item',id:inc.id});assert.match(get('#dialog').innerHTML,/data-action="delete-item"/);assert.match(get('#dialog').innerHTML,/entfernen/);
await click({action:'delete-item',id:inc.id});assert.ok(!totals(state(),currentMonth()).items.some(i=>i.id===inc.id));assert.match(get('#toast').innerHTML,/Rückgängig/);
await click({action:'undo'});assert.ok(totals(state(),currentMonth()).items.some(i=>i.id===inc.id));
await click({view:'savings'});const pot=state().pots.find(p=>p.name==='Notgroschen');await click({action:'savings-pot',id:pot.id});
const sheet=get('#dialog').innerHTML;assert.match(sheet,/data-action="(pot-correct|sv-correct)"/);assert.match(sheet,/data-action="sv-deposit"/);await click({action:'close'});
}
console.log('PASS: delete button in the item editor with undo; pot sheet offers adjusting the balance and deposits.');
// 3.5: geschätzter Kontostand im laufenden Monat; Sparen zeigt im laufenden Monat den Stand von heute (Monatsbeginn).
{
const {reconcileMonth}=await import('../dist/reconciliation.js');const {reserveSummary:rs}=await import('../dist/reserves.js');
await click({view:'plan'});await goCurrent();assert.match(page(),/Auf dem Konto, geschätzt/);
const r=reconcileMonth(state(),currentMonth()),cash=r.availableIncome-r.plannedSaving-r.actualTotal;
assert.ok(r.plannedSaving>0,'Testmonat hat Sparraten');assert.equal(cash-r.fixedOpen-r.variableOpen,r.afterOpen,'Rechenweg geht auf');
await click({action:'month-cash'});const sheet=get('#dialog').innerHTML;assert.match(sheet,/Schon bezahlt und ausgegeben/);assert.match(sheet,/Sparen/);assert.doesNotMatch(sheet,/Sparen am Monatsende/);assert.ok(sheet.includes(new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'}).format(cash/100)));await click({action:'close'});
await click({action:'next'});assert.doesNotMatch(page(),/Auf dem Konto, geschätzt/);await click({action:'prev'});
await click({view:'savings'});const pot=state().pots.find(p=>p.name==='Urlaub');const sumOf=()=>rs(state(),currentMonth()).pots.find(p=>p.id===pot.id);
assert.match(page(),/Anfang /);assert.match(page(),/rcard-end/);assert.match(page(),/sv-info/);
const startIn=sumOf().opening;await click({action:'sv-deposit',pot:pot.id});submit({amount:'50',month:currentMonth()});
await click({action:'sv-rate',pot:pot.id});submit({mode:'rate',rate:'20',start:currentMonth()});
const p1=sumOf();assert.equal(p1.balance,startIn+5000+2000,'Monatsende enthält Einzahlung und Rate');
const fmt=v=>new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'}).format(v/100);
assert.ok(page().includes(fmt(startIn+5000)),'Anfang: Einzahlung zählt sofort, die Rate des Monats geht erst Ende des Monats ein');
assert.ok(page().includes('Ende '+fmt(startIn+5000+2000)),'Ende: dazu die Rate dieses Monats');
assert.ok(totals(state(),shiftMonth(currentMonth(),1)).saving>=2000,'feste Rate belastet das Budget des Folgemonats');
await click({action:'savings-pot',id:pot.id});assert.match(get('#dialog').innerHTML,/Ende /);assert.match(get('#dialog').innerHTML,/Anfang /);await click({action:'close'});
await click({action:'next'});assert.match(page(),/Anfang /);assert.match(page(),/rcard-end/);await click({action:'prev'});
await click({view:'plan'});assert.match(page(),/Ende [A-Za-zä]+ gehen noch [^<]+ in Rücklagen\. Das zählt für [A-Za-zä]+/);await click({action:'next'});assert.match(page(),/Überweisung Ende [A-Za-zä]+/);await click({action:'prev'});await click({view:'savings'});
}
console.log('PASS: estimated account balance with breakdown (current month only); savings: Anfang = start plus one-off deposits, Ende = plus the month\'s fixed rates; fixed rates burden the following month\'s budget.');
// 3.7: Backup über Teilen, Namensvorschläge, Budget nach Bezeichnung, Kontostand-Abgleich, Rate aussetzen, fällige Rechnungen.
{
const {reconcileMonth}=await import('../dist/reconciliation.js');const {currentMonth:cm,shiftMonth:sm}=await import('../dist/planner.js');
await click({view:'plan'});
// Backup: Teilen-Menü, wenn der Browser Dateien teilen kann; sonst Download wie bisher.
const realNav=Object.getOwnPropertyDescriptor(globalThis,'navigator');let shared=null;
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{canShare:({files})=>files[0].name.endsWith('.txt'),share:async d=>{shared=d}}});
const beforeBackup=state().settings.lastBackup;await click({action:'backup'});await new Promise(r=>setTimeout(r,0));
assert.ok(shared&&shared.files[0].name.endsWith('.txt'),'JSON nicht teilbar: als .txt geteilt');assert.notEqual(state().settings.lastBackup,beforeBackup);
JSON.parse(await shared.files[0].text());
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{canShare:()=>true,share:async()=>{throw Object.assign(Error('x'),{name:'AbortError'})}}});
const stamp=state().settings.lastBackup;await click({action:'backup'});await new Promise(r=>setTimeout(r,0));assert.equal(state().settings.lastBackup,stamp,'Abbruch speichert nichts');
if(realNav)Object.defineProperty(globalThis,'navigator',realNav);
// Namensvorschläge und Auswertung je Budget.
await click({action:'new-expense'});submit({title:'Testbudget',amount:'300',pace:'spread',paymentDay:''});const budget=reconcileMonth(state(),cm()).links.find(i=>i.title==='Testbudget');assert.equal(budget.budgetKind,'variable');
await click({action:'quick-add'});submit({amount:'3',target:budget.id,title:'Eisdiele',date:cm()+'-02'});
await click({action:'quick-add'});submit({amount:'4',target:budget.id,title:'Eisdiele',date:cm()+'-02'});
await click({action:'quick-add'});assert.match(get('#dialog').innerHTML,/<datalist id="known-names">[^]*value="Eisdiele"/);await click({action:'close'});
await click({action:'plan-pay-part',id:budget.id});assert.match(get('#dialog').innerHTML,/list="known-names"/);await click({action:'close'});
await click({action:'month-item',id:budget.id});assert.match(get('#dialog').innerHTML,/Wofür im/);assert.match(get('#dialog').innerHTML,/Eisdiele<\/span><span class="row-sub">2×/);await click({action:'close'});
// Kontostand-Abgleich: Differenz, Rest vor dem Gehalt wird gemerkt, Lücke als Ausgabe erfassen.
await click({action:'month-cash'});assert.match(get('#dialog').innerHTML,/Mit dem echten Konto vergleichen/);
const r0=reconcileMonth(state(),cm()),est=r0.availableIncome-r0.plannedSaving-r0.actualTotal;
const {createMonthUI}=await import('../dist/month-ui.js');
activeForm.data.real=((est+20000-5000)/100).toFixed(2).replace('.',',');activeForm.data.base='200,00';listeners.input({target:{closest:q=>q==='#cash-check-form'?activeForm:null,name:'real'}});
assert.match(get('#cash-check').innerHTML,/50,00\s€ weniger/);assert.match(get('#cash-check').innerHTML,/data-action="cash-gap" data-amount="5000"/);
await listeners.change({target:{closest:q=>q==='#cash-check-form'?activeForm:null,name:'base'}});assert.equal(state().settings.accountBase,20000);
activeForm.data.real=((est+20000)/100).toFixed(2).replace('.',',');listeners.input({target:{closest:q=>q==='#cash-check-form'?activeForm:null,name:'real'}});assert.match(get('#cash-check').innerHTML,/Passt/);
await click({action:'cash-gap',amount:'5000'});assert.equal(activeForm.data.amount,'50,00');assert.match(activeForm.data.title,/Kontoabgleich/);await click({action:'close'});
// Fällige Rechnung: Hinweis, ein Tipp hakt ab (mit Rückgängig), Datum = Zahlungstag.
await click({action:'new-expense'});submit({title:'Testmiete',amount:'700',pace:'fixed',paymentDay:'1'});
assert.match(page(),/Fällig[^<]*Testmiete/);const before=state().actualExpenses.length;
await click({action:'month-due-all'});const paid=state().actualExpenses.slice(before).find(x=>x.title==='Testmiete');assert.ok(paid);assert.equal(paid.date,cm()+'-01');assert.doesNotMatch(page(),/Fällig[^<]*Testmiete/);
await click({action:'undo'});assert.match(page(),/Fällig[^<]*Testmiete/);
// Rate aussetzen: Budget des Folgemonats frei, Wieder aufnehmen.
await click({view:'savings'});const pot=state().pots.find(p=>state().items.some(i=>i.potId===p.id&&i.type==='saving'&&i.frequency==='month'&&!i.end));
await click({action:'savings-pot',id:pot.id});assert.match(get('#dialog').innerHTML,/data-action="sv-skip"/);
await click({action:'sv-skip',pot:pot.id});const skipMonth=activeForm.data.month;assert.ok(skipMonth);assert.match(get('#sv-preview').innerHTML,/frei statt/);
const savedBefore=totals(state(),sm(skipMonth,1)).saving;submit();assert.ok(totals(state(),sm(skipMonth,1)).saving<savedBefore,'Budget im Folgemonat entlastet');
await click({action:'sv-skip',pot:pot.id});assert.match(get('#dialog').innerHTML,/Wieder aufnehmen/);await click({action:'sv-resume',pot:pot.id,month:skipMonth});assert.equal(totals(state(),sm(skipMonth,1)).saving,savedBefore);
}
console.log('PASS: backup via share sheet (.txt fallback, abort saves nothing); name suggestions and per-name budget summary; balance check with remembered base and gap capture; due bills one-tap checkoff with undo; skip and resume one fixed rate.');
// 3.8: Rechnung in Einzelposten gliedern; Zinsen auf gewählte Rücklagen mit Gutschrift per Tipp; Jahr-Bereich weg.
{
const {shiftMonth:sm}=await import('../dist/planner.js');
await click({view:'plan'});await goCurrent();
const before=state().items.length;
await click({action:'new-expense'});assert.match(get('#dialog').innerHTML,/Einzelposten hinzufügen/);assert.match(get('#dialog').innerHTML,/data-action="part-add"/);
submit({title:'Nur ein Teil',partTitle:['Allein'],partAmount:['10']});assert.equal(state().items.length,before);assert.match(get('#form-error').textContent,/mindestens zwei Einzelposten/);
submit({title:'Ohne Name',partTitle:['Grundpreis',''],partAmount:['10','20']});assert.equal(state().items.length,before);assert.match(get('#form-error').textContent,/benennen/);
submit({title:'Wasser und Strom',partTitle:['Grundpreis','Verbrauch'],partAmount:['10','25,50'],amount:'1,00',pace:'fixed'});
const bill=state().items.find(i=>i.title==='Wasser und Strom');assert.equal(bill.amount,3550,'Betrag ist die Summe der Teile, nicht das Feld');assert.deepEqual(bill.parts.map(({title,amount})=>({title,amount})),[{title:'Grundpreis',amount:1000},{title:'Verbrauch',amount:2550}]);assert.ok(bill.parts.every(p=>typeof p.id==='string'&&p.id),'Teile haben eine feste ID');
assert.match(page(),/data-action="month-part-pay"/,'Teile stehen abhakbar unter der Rechnung');
const exBefore=state().actualExpenses.length;
await click({action:'month-part-pay',id:bill.id,key:bill.parts[1].id});
const partPay=state().actualExpenses.at(-1);assert.equal(state().actualExpenses.length,exBefore+1);assert.equal(partPay.amount,2550);assert.equal(partPay.partKey,bill.parts[1].id);assert.match(page(),/25,50\s€ von 35,50\s€ bezahlt/);
await click({action:'month-part-unpay',id:bill.id,key:bill.parts[1].id});assert.equal(state().actualExpenses.length,exBefore,'Teil wieder offen');
await click({action:'month-part-pay',id:bill.id,key:bill.parts[0].id});await click({action:'plan-pay-full',id:bill.id});
assert.equal(state().actualExpenses.length,exBefore+2,'Ganze Rechnung hakt den offenen Teil einzeln ab');assert.deepEqual(state().actualExpenses.slice(-2).map(x=>[x.partKey,x.amount]),[[bill.parts[0].id,1000],[bill.parts[1].id,2550]]);
await click({action:'month-part-unpay',id:bill.id,key:bill.parts[0].id});assert.equal(state().actualExpenses.length,exBefore+1);
await click({action:'undo'});assert.equal(state().actualExpenses.length,exBefore+2,'Rücknahme lässt sich rückgängig machen');
await click({action:'month-item',id:bill.id});assert.match(get('#dialog').innerHTML,/Einzelposten/);assert.match(get('#dialog').innerHTML,/Verbrauch/);await click({action:'close'});
await click({action:'edit-item',id:bill.id});assert.match(get('#dialog').innerHTML,/value="Grundpreis"/);submit({partTitle:['',''],partAmount:['',''],amount:'40'});
assert.equal(state().items.find(i=>i.id===bill.id).parts,undefined,'Gliederung geleert');assert.equal(state().items.find(i=>i.id===bill.id).amount,4000);
await click({view:'savings'});
await click({action:'pot-new'});submit({name:'Zinstopf',balance:'1000',month:sm(currentMonth(),-2)});const zp=state().pots.find(p=>p.name==='Zinstopf');
assert.doesNotMatch(page(),/data-action="int-book"/);
await click({action:'savings-pot',id:zp.id});assert.match(get('#dialog').innerHTML,/Zinsen einrichten/);
await click({action:'pot-interest',id:zp.id});assert.match(get('#dialog').innerHTML,/Zinssatz pro Jahr/);assert.match(get('#dialog').innerHTML,/data-action="int-preset"/);
submit({rate:'abc',from:sm(currentMonth(),-2)});assert.equal(state().pots.find(p=>p.id===zp.id).rates,undefined);assert.match(get('#form-error').textContent,/Zinssatz/);
const cashBefore=totals(state(),currentMonth()).remaining;
submit({rate:'2,5',from:sm(currentMonth(),-2)});assert.deepEqual(state().pots.find(p=>p.id===zp.id).rates,[{from:sm(currentMonth(),-2),rate:250}]);
assert.equal(totals(state(),currentMonth()).remaining,cashBefore,'Monatsbudget unverändert');assert.match(page(),/2,5\s%\sZinsen/);
const zs=reserveSummary(state(),currentMonth()).pots.find(p=>p.id===zp.id);assert.ok(zs.interest>0&&zs.opening>100000,'Zinsen sind von selbst dazugekommen');
await click({action:'savings-pot',id:zp.id});assert.match(get('#dialog').innerHTML,/ganz von selbst/);assert.match(get('#dialog').innerHTML,/Zinssatz ändern/);
await click({action:'pot-interest',id:zp.id});await click({action:'int-off',pot:zp.id});assert.equal(state().pots.find(p=>p.id===zp.id).rates.at(-1).rate,0);
await click({action:'undo'});assert.equal(state().pots.find(p=>p.id===zp.id).rates.length,1);
await click({action:'depot-new'});assert.match(get('#dialog').innerHTML,/Bisher eingezahlt/);
submit({name:'Welt-ETF',isin:'ie00b4l5y983',paid:'1000',value:'1100',month:currentMonth()});const dp=state().pots.find(p=>p.kind==='depot');
assert.equal(dp.isin,'IE00B4L5Y983');assert.match(page(),/Depotwert/);assert.match(page(),/\+100,00\s€/);assert.doesNotMatch(page().split('Depotwert')[0],/Welt-ETF/,'Depot steht nicht bei den Rücklagen');
await click({action:'savings-pot',id:dp.id});assert.match(get('#dialog').innerHTML,/Wert eintragen/);assert.match(get('#dialog').innerHTML,/ruft die App bewusst nicht ab/);
await click({action:'depot-value',id:dp.id});submit({value:'1250',month:currentMonth()});assert.deepEqual(state().pots.find(p=>p.id===dp.id).values,[{month:currentMonth(),value:125000}]);assert.match(page(),/\+250,00\s€/);
assert.doesNotMatch(page(),/data-view="year"/);
}
console.log('PASS: bill split into parts (sum is the amount, clear restores plain amount); parts checked off one by one; interest per reserve grows by itself, budget untouched; depot with own value and gain.');
process.exit(0);

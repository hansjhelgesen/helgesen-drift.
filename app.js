'use strict';
const DB_NAME='helgesen-drift-web', STORE='state'; let db;let state={version:1,clients:[],entries:[],trips:[],projects:[],products:[],snowGroups:[],active:null};
const $=s=>document.querySelector(s),fmt=n=>Number(n).toLocaleString('nb-NO',{maximumFractionDigits:2}),today=()=>new Date().toLocaleDateString('sv-SE');
const uid=()=>crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random();
const escapeHtml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function openDB(){return new Promise((res,rej)=>{const r=indexedDB.open(DB_NAME,1);r.onupgradeneeded=()=>r.result.createObjectStore(STORE);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
function read(){return new Promise((res,rej)=>{const r=db.transaction(STORE).objectStore(STORE).get('main');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
function save(){return new Promise((res,rej)=>{const r=db.transaction(STORE,'readwrite').objectStore(STORE).put(state,'main');r.onsuccess=()=>res();r.onerror=()=>rej(r.error)})}
function download(name,content,type){const a=document.createElement('a'),url=URL.createObjectURL(new Blob([content],{type}));a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
const materialTotal=e=>(e.materials||[]).reduce((s,m)=>s+Number(m.quantity)*Number(m.price),0);
const laborTotal=e=>Number(e.hours||0)*(Number(state.products.find(p=>p.name===e.product)?.price)||0);
const entryTotal=e=>laborTotal(e)+materialTotal(e);
const money=n=>Number(n).toLocaleString('nb-NO',{style:'currency',currency:'NOK',minimumFractionDigits:0,maximumFractionDigits:0});
const units=['time','stk.','kg','liter','meter','fastpris'];
function materialText(e){return (e.materials||[]).map(m=>'<small>'+escapeHtml(m.name)+' · '+fmt(m.quantity)+' '+escapeHtml(m.unit)+' × '+money(m.price)+' = '+money(m.quantity*m.price)+'</small>').join('')}
const isQuickUnit=e=>e.quickUnitProduct===true;
const entryLabel=e=>isQuickUnit(e)?(e.materials||[]).map(m=>fmt(m.quantity)+' '+m.unit+' '+m.name).join(' · ')||'Produktregistrering':fmt(e.hours)+' t';
function csvEntryRows(e){const p=state.products.find(p=>p.name===e.product),c=state.clients.find(c=>c.name===e.client);const common=[e.date,e.client,e.place,e.project];const b=billingEnd(e);const tail=[e.note,e.startTime||'',b.time,b.date,e.pauseMinutes??'',c?.number||'',e.id];const dec=n=>String(n).replace('.',',');return [...(isQuickUnit(e)?[]:[[...common,e.product||'',dec(e.hours),...tail,dec(laborTotal(e).toFixed(2)),p?.number||'','time',dec(e.hours),dec(p?.price??0),p?.vat??'','Arbeid']]),...(e.materials||[]).map(m=>[...common,m.name,'',...tail,dec((m.quantity*m.price).toFixed(2)),m.number||'',m.unit,dec(m.quantity),dec(m.price),m.vat??'','Vare'])]}
function mergeKey(e){return JSON.stringify([e.client||'',e.date,e.project||'',e.product||'',e.place||''])}
function mergeGroups(a){const groups=new Map();for(const e of a){const k=e.mergeId&&!isQuickUnit(e)?e.mergeId+'|'+mergeKey(e)+'|'+Boolean(e.exportedAt):'single|'+e.id;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(e)}return [...groups.values()]}
function mergedCsvRows(a){return mergeGroups(a).flatMap(g=>{if(g.length===1)return csvEntryRows(g[0]);const first=g[0],hours=g.reduce((n,e)=>n+Number(e.hours),0),notes=g.map(e=>e.note).filter(Boolean);const combined={...first,hours,startTime:'',endTime:'',endDate:'',pauseMinutes:'',roundedClock:false,note:g.length+' arbeidsøkter'+(notes.length?' | '+notes.join(' | '):''),materials:[]};return [csvEntryRows(combined)[0],...g.flatMap(e=>csvEntryRows(e).slice(1))]})}
function mergeSelection(changed,checks,entries,index){const e=entries[index(changed)];if(e?.mergeId)for(const x of checks){const other=entries[index(x)];if(other?.mergeId===e.mergeId&&mergeKey(other)===mergeKey(e)&&Boolean(other.exportedAt)===Boolean(e.exportedAt))x.checked=changed.checked}}
function drawMergedEntries(){const list=document.getElementById('entryList');const nodes=new Map([...list.querySelectorAll('[data-delete="entries"]')].map(b=>[b.dataset.id,b.closest('.entryCard')]));for(const g of mergeGroups(state.entries)){if(g.length<2)continue;const first=nodes.get(g[0].id);if(!first)continue;const fold=document.createElement('details');fold.style.cssText='border:1px solid #f79428;border-radius:12px;padding:12px;margin:8px 0';const h=document.createElement('summary');h.style.cursor='pointer';h.textContent=(g[0].client||'Uten kunde')+' · '+g[0].date+' · '+g.length+' økter · '+fmt(g.reduce((n,e)=>n+Number(e.hours),0))+' t · '+money(g.reduce((n,e)=>n+entryTotal(e),0));first.before(fold);fold.append(h);for(const e of g){const row=nodes.get(e.id);if(row)fold.append(row)}if(!g[0].exportedAt){const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent='Opphev sammenslåing';b.onclick=async()=>{for(const e of state.entries)if(e.mergeId===g[0].mergeId&&!e.exportedAt)delete e.mergeId;await save();render()};fold.append(b)}}}
function openMergeEntries(){const d=document.createElement('dialog');d.innerHTML='<h2>Slå sammen timer</h2><p>Velg arbeidsøkter med samme kunde, dato, prosjekt, produkt og arbeidssted.</p><div></div><button type="button" class="secondary">Lukk</button>';const list=d.querySelector('div'),groups=new Map();for(const e of state.entries.filter(e=>!e.exportedAt&&!e.mergeId&&!isQuickUnit(e))){const k=mergeKey(e);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(e)}for(const g of groups.values()){if(g.length<2)continue;const box=document.createElement('div');box.className='card';const h=document.createElement('strong');h.textContent=(g[0].client||'Uten kunde')+' · '+g[0].date+' · '+(g[0].product||'Uten produkt');box.append(h);const checks=[];for(const e of g){const label=document.createElement('label'),c=document.createElement('input');c.type='checkbox';c.checked=true;c.style.width='auto';label.append(c,document.createTextNode(' '+(e.startTime||'')+'–'+(e.endTime||'')+' · '+fmt(e.hours)+' t'));box.append(label);checks.push(c)}const b=document.createElement('button');b.type='button';b.className='primary';b.textContent='Slå sammen valgte';b.onclick=async()=>{const selected=g.filter((e,i)=>checks[i].checked).map(e=>state.entries.find(x=>x.id===e.id));if(selected.length<2||selected.some(e=>!e||e.exportedAt||e.mergeId||mergeKey(e)!==mergeKey(g[0])))return alert('Velg minst to gyldige økter.');const id=uid();for(const e of selected)e.mergeId=id;await save();render();d.close()};box.append(b);list.append(box)}if(!list.children.length)list.textContent='Ingen usammenslåtte økter som kan slås sammen.';d.querySelector('button.secondary').onclick=()=>d.close();d.onclose=()=>d.remove();document.body.append(d);d.showModal()}
function render(){const options='<option value="">Velg kunde</option>'+state.clients.map(c=>`<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`).join('');for(const id of ['clockClient','manualClient']){const e=$('#'+id),v=e.value;e.innerHTML=options;e.value=v}const pending=state.entries.filter(e=>!e.exportedAt);$('#totalEntries').textContent=pending.length;$('#totalHours').textContent=fmt(pending.reduce((n,e)=>n+Number(e.hours),0));if(!$('#totalAmount')){const card=document.createElement('div');card.className='card';card.style.gridColumn='1 / -1';card.innerHTML='<small>Totalbeløp eks. mva.</small><h2 id="totalAmount"></h2><p class="note" id="amountNote"></p>';$('#totalHours').closest('.grid').append(card)}const missing=pending.filter(e=>!isQuickUnit(e)&&(!e.product||!(state.products||[]).some(p=>p.name===e.product)));$('#totalAmount').textContent=pending.reduce((n,e)=>n+entryTotal(e),0).toLocaleString('nb-NO',{style:'currency',currency:'NOK',minimumFractionDigits:0,maximumFractionDigits:0});$('#amountNote').textContent=missing.length?missing.length+' registreringer uten gyldig produktpris.':'Ikke eksporterte timer';$('#entryList').innerHTML=state.entries.length? [...state.entries].sort((a,b)=>b.date.localeCompare(a.date)).map(e=>`<div class="item entryCard"><div><strong>${escapeHtml(e.client||'Uten kunde')} · ${escapeHtml(entryLabel(e))}</strong><small>${escapeHtml(e.date)} · ${escapeHtml(e.place||'')} ${escapeHtml(e.project||'')} ${e.product?' · '+escapeHtml(e.product):''}</small>${e.startTime&&e.endTime?`<small>Kl. ${escapeHtml(e.startTime)}–${escapeHtml(e.endTime)}${e.endDate&&e.endDate!==e.date?' ('+escapeHtml(e.endDate)+')':''} · Pause: ${fmt(e.pauseMinutes||0)} min</small>`:''}<small>${escapeHtml(e.note||'')}</small>${materialText(e)}${e.exportedAt?'<small>Eksportert</small>':''}</div><button class="delete" data-delete="entries" data-id="${e.id}">Slett</button></div>`).join(''):'<p>Ingen timer registrert.</p>';drawMergedEntries();$('#clientList').innerHTML='<h2>Kunderegister</h2>'+(state.clients.length?state.clients.map(c=>`<div class="item"><strong>${escapeHtml(c.name)}</strong><button class="delete" data-delete="clients" data-id="${c.id}">Slett</button></div>`).join(''):'<p>Ingen kunder ennå.</p>');$('#tripList').innerHTML=state.trips.length?[...state.trips].sort((a,b)=>b.date.localeCompare(a.date)).map(t=>`<div class="item"><div><strong>${escapeHtml(t.from)} → ${escapeHtml(t.to)}</strong><small>${escapeHtml(t.date)} · ${fmt(t.km)} km · ${escapeHtml(t.purpose)}</small>${t.exportedAt?'<small>Eksportert</small>':''}</div><button class="delete" data-delete="trips" data-id="${t.id}">Slett</button></div>`).join(''):'<p>Ingen turer registrert.</p>';tick()}
function billingEnd(e){if(!e.roundedClock||!e.startTime||!e.date||!e.endTime)return {time:e.endTime||'',date:e.endDate||''};const start=new Date(e.date+'T'+e.startTime),end=new Date(start.getTime()+Math.round((Number(e.hours)*3600+Number(e.pauseMinutes||0)*60))*1000);if(!Number.isFinite(end.getTime()))return {time:e.endTime,date:e.endDate};return {time:end.toLocaleTimeString('nb-NO',{hour:'2-digit',minute:'2-digit',second:'2-digit'}),date:end.toLocaleDateString('sv-SE')}}
function entryTimes(a,end,ms){const clock=t=>new Date(Math.round(t/1000)*1000).toLocaleTimeString('nb-NO',{hour:'2-digit',minute:'2-digit',second:'2-digit'});return {photoSession:a.photoSession||'',roundedClock:true,startTime:clock(a.started),endTime:clock(end),endDate:new Date(end).toLocaleDateString('sv-SE'),roundingMode:roundingMode(),pauseMinutes:Math.max(0,Math.round(end/1000)-Math.round(a.started/1000)-Math.round(ms/1000))/60}}
const ROUNDING_MODES=['exact','5','15','up15','min15','min15up5'];
function migrateTimeRounding(){try{if(localStorage.getItem('helgesenRoundingV73')!=='1'){if(!localStorage.getItem('helgesenTimeRoundingV2')||localStorage.getItem('helgesenTimeRoundingV2')==='min15')localStorage.setItem('helgesenTimeRoundingV2','min15up5');localStorage.setItem('helgesenRoundingV73','1')}}catch{}}
function roundingMode(){const m=localStorage.getItem('helgesenTimeRoundingV2');return ROUNDING_MODES.includes(m)?m:'min15up5'}
function roundWorkHours(h,m=roundingMode()){if(!Number.isFinite(h)||h<=0)return h;const sec=Math.max(1,Math.round(h*3600));return (m==='min15up5'?Math.max(900,Math.ceil(sec/300)*300):m==='min15'?Math.max(900,sec):m==='exact'?sec:m==='up15'?Math.ceil(sec/900)*900:Math.round(sec/(Number(m)*60))*Number(m)*60)/3600}
function snowGroupAllocation(ms,count,mode=roundingMode()){
 if(!Number.isFinite(ms)||ms<=0||!Number.isInteger(count)||count<1)throw Error('Ingen gyldig brøytetid eller kunder.');
 const sharedSeconds=Math.round(roundWorkHours(ms/3600000,mode)*3600);
 return (900+Math.max(0,sharedSeconds-900)/count)/3600;
}
// One billing calculation for every live clock display; uses the same rounding as saving.
function liveClockBilling(a,now=Date.now()){
 const group=a.snowGroup,count=group?.memberIds?.length||1;
 const ms=Math.max(0,(a.elapsedMs||0)+(a.paused?0:now-(a.segmentStart||a.started)));
 const perHours=group?snowGroupAllocation(Math.max(1,ms),count,group.mode||roundingMode()):roundWorkHours(Math.max(1,ms)/3600000);
 const rounded=n=>Number(Number(n).toFixed(2));
 const materials=(a.materials||[]).reduce((n,m)=>n+rounded(Number(m.quantity)*Number(m.price)),0);
 const p=group?state.products.find(p=>p.id===group.productId):state.products.find(p=>p.name===a.product);
 const valid=!!p&&p.price!=null&&String(p.price).trim()!==''&&Number.isFinite(Number(p.price))&&Number(p.price)>=0;
 const draft=a.snowGroupStopDraft;
 if(draft?.length){const hours=draft.reduce((n,e)=>n+Number(e.hours),0),labor=draft.reduce((n,e)=>n+rounded(laborTotal(e)),0);return {count:draft.length,hours,labor,materials:0,total:labor,valid}}
 const hours=perHours*count,labor=valid?rounded(perHours*Number(p.price))*count:0;
 return {count,hours,labor,materials,total:rounded(labor+materials),valid};
}
function drawLiveClockBilling(a){
 const home=$('#homeLiveBilling'),show=!!a;if(home){home.hidden=!show;home.style.display=show?'block':'none'}if(!a)return;
 const v=liveClockBilling(a),kr=n=>Number(n).toLocaleString('nb-NO',{style:'currency',currency:'NOK',minimumFractionDigits:2,maximumFractionDigits:2});
 const value=v.valid?kr(v.total):'—';
 const details=v.valid?(a.snowGroup?v.count+' kunder · '+fmt(v.hours)+' fakturerbare t':'Fakturerbar tid: '+fmt(v.hours)+' t'+(v.materials?' · Produkter '+kr(v.materials):''))+' · Eks. mva.':'Velg produkt med timepris';
 for(const [id,text] of [['menuLiveAmount',value],['homeLiveAmount',value],['menuLiveNote',details],['homeLiveNote',details]]){const el=$('#'+id);if(el&&el.textContent!==text)el.textContent=text}
}
function snowGroupProduct(id){
 const matches=state.products.filter(p=>String(p.name||'').trim().toLocaleLowerCase('nb-NO')==='snøbrøyting med traktor'&&(!p.unit||p.unit==='time'));
 const p=id?state.products.find(x=>x.id===id&&(!x.unit||x.unit==='time')):matches.length===1?matches[0]:null;
 if(!p||p.price==null||String(p.price).trim()===''||!Number.isFinite(Number(p.price))||Number(p.price)<0)throw Error('Kontroller timeproduktet Snøbrøyting med traktor og prisen i produktregisteret.');
 return p;
}
function snowGroupMembers(ids){
 if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length)throw Error('Velg minst én kunde i gruppen.');
 return ids.map(id=>{const c=state.clients.find(c=>c.id===id);if(!c)throw Error('En kunde i gruppen finnes ikke lenger. Rediger gruppen før start.');return c});
}
function groupTimeText(ms){const s=Math.max(0,Math.round(ms/1000));return Math.floor(s/3600)+' t '+Math.floor(s%3600/60)+' min '+s%60+' sek'}
function makeSnowGroupEntries(a,end,ms){
 const g=a.snowGroup,cs=snowGroupMembers(g.memberIds),p=snowGroupProduct(g.productId),mode=g.mode||roundingMode(),hours=snowGroupAllocation(ms,cs.length,mode);
 const note='Brøytegruppe: '+g.name+' · '+cs.length+' kunder · Felles faktisk brøytetid: '+groupTimeText(ms)+' · Første 15 min per kunde, resten fordelt likt.'+(a.note?'\n'+a.note:'');
 return cs.map((c,i)=>({id:g.runId+'-'+i,date:new Date(a.started).toLocaleDateString('sv-SE'),client:c.name,place:'',project:'',product:p.name,note,hours,roundingMode:mode,roundedClock:false,materials:[],snowGroupRun:g.runId,snowGroupName:g.name,snowGroupSize:cs.length,snowGroupActualMs:ms,snowGroupStarted:a.started,snowGroupEnded:end,photoSession:a.photoSession||''}));
}
let groupStopBusy=false;
async function stopSnowGroup(a){
 if(groupStopBusy)return;
 const end=Date.now(),ms=(a.elapsedMs||0)+(a.paused?0:end-(a.segmentStart||a.started));
 let entries;
 try{entries=a.snowGroupStopDraft||makeSnowGroupEntries(a,end,ms)}catch(e){alert(e.message);return}
 a.snowGroupStopDraft=entries;groupStopBusy=true;
 try{
  for(const e of entries)if(!state.entries.some(x=>x.id===e.id))state.entries.push(e);
  state.active=null;
  await save();
 }catch(e){state.active=a;alert('Lagringen kunne ikke bekreftes. Trykk Stopp og lagre igjen for å fullføre samme registrering.');groupStopBusy=false;return}
 groupStopBusy=false;render();
 const status=$('#snowGroupSaved');status.textContent='✓ Brøytegruppe lagret: '+entries.length+' kunder · '+fmt(entries.reduce((n,e)=>n+e.hours,0))+' fakturerbare timer.';status.hidden=false;setTimeout(()=>{status.hidden=true;status.textContent=''},5000);
}
// Shared time-form controller. Changing only the calendar date never recalculates a saved duration.
function hdDecimal(value){const s=String(value??'').trim();return /^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(s)?Number(s.replace(',','.')):NaN}
function hdDateDay(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return NaN;const t=Date.parse(value+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===value?t/86400000:NaN}
function hdShiftDate(date,delta){const day=hdDateDay(date);if(!Number.isFinite(day)||!Number.isFinite(delta))return date;const t=new Date((day+delta)*86400000);return Number.isFinite(t.getTime())?t.toISOString().slice(0,10):date}
function hdLocalDate(t){return [t.getFullYear(),String(t.getMonth()+1).padStart(2,'0'),String(t.getDate()).padStart(2,'0')].join('-')}
function hdLocalTime(t){return [t.getHours(),t.getMinutes(),t.getSeconds()].map(n=>String(n).padStart(2,'0')).join(':')}
function hdClockInstant(date,time){if(!Number.isFinite(hdDateDay(date))||!/^\d{2}:\d{2}(?::\d{2})?$/.test(time||''))return NaN;const t=new Date(date+'T'+time),full=time.length===5?time+':00':time;return Number.isFinite(t.getTime())&&hdLocalDate(t)===date&&hdLocalTime(t)===full?t.getTime():NaN}
function hdPauseMinutes(value){return String(value??'').trim()===''?0:hdDecimal(value)}
function calculateEntryHours(d){
 if(!d.startTime&&!d.endTime)return roundWorkHours(hdDecimal(d.hours));
 if(!d.startTime||!d.endTime)return NaN;
 const start=hdClockInstant(d.date,d.startTime),end=hdClockInstant(d.endDate||d.date,d.endTime),pause=hdPauseMinutes(d.pauseMinutes);
 if(!Number.isFinite(start)||!Number.isFinite(end)||!Number.isFinite(pause)||pause<0)return NaN;
 return roundWorkHours((end-start)/3600000-pause/60)
}
function hdResolveEntryTimes(d,mode,original){
 const fail=message=>{throw Error(message)};
 if(!Number.isFinite(hdDateDay(d.date)))fail('Velg en gyldig dato.');
 const pause=hdPauseMinutes(d.pauseMinutes);
 if(!Number.isFinite(pause)||pause<0)fail('Pause må være et gyldig antall minutter, 0 eller mer.');
 const hasStart=!!d.startTime,hasEnd=!!d.endTime;
 const validHours=h=>Number.isFinite(h)&&h>0&&h<=24;
 let hours,roundedClock,chosenMode,endTime=d.endTime||'',endDate=d.endDate||'';
 if(mode==='preserve'&&original){
  hours=Number(original.hours);roundedClock=original.roundedClock;chosenMode=original.roundingMode;
  if(hasStart!==hasEnd)fail('Oppgi begge klokkeslett, eller fjern begge og bruk timer.');
  if(endDate&&hdDateDay(endDate)<hdDateDay(d.date))fail('Sluttdato kan ikke være før startdato. Rett datoen eller skriv inn timer.');
  if(!validHours(hours))fail('Skriv inn timer mellom 0 og 24.');
  return {hours,roundedClock,roundingMode:chosenMode,endTime,endDate,pauseMinutes:original.pauseMinutes??''};
 }
 if(mode==='clock'&&(hasStart||hasEnd)){
  if(!hasStart||!hasEnd)fail('Oppgi begge klokkeslett, eller skriv inn timer med fra-klokkeslett.');
  hours=calculateEntryHours(d);
  if(!validHours(hours))fail('Kontroller klokkeslett, sluttdato og pause. Du kan også skrive inn timer direkte.');
  roundedClock=true;
 }else{
  hours=roundWorkHours(hdDecimal(d.hours));
  if(!validHours(hours))fail('Oppgi timer større enn 0 og maksimalt 24.');
  if(hasEnd&&!hasStart)fail('Oppgi fra-klokkeslett eller fjern til-klokkeslett.');
  roundedClock=hasStart;
  if(hasStart){
   const start=hdClockInstant(d.date,d.startTime);
   if(!Number.isFinite(start))fail('Velg gyldig dato og fra-klokkeslett.');
   const end=new Date(start+Math.round((hours*3600+pause*60))*1000);
   if(!Number.isFinite(end.getTime()))fail('Kontroller timer og pause.');
   const date=hdLocalDate(end);endTime=hdLocalTime(end);endDate=(d.endDate||date!==d.date)?date:'';
  }else{
   endTime='';endDate='';
  }
 }
 return {hours,roundedClock,roundingMode:roundingMode(),endTime,endDate,pauseMinutes:String(d.pauseMinutes??'').trim()===''?'':pause}
}
function wireEntryTimes(form,original=null){
 const e=form.elements;
 for(const key of ['hours','pauseMinutes']){
  const field=e[key];field.type='text';field.inputMode='decimal';field.autocomplete='off';field.removeAttribute('min');field.removeAttribute('max');field.removeAttribute('step');
 }
 e.hours.readOnly=false;e.hours.required=true;e.date.required=true;
 const note=document.createElement('p');note.className='note hd-entry-time-note';note.setAttribute('role','status');e.hours.closest('label').after(note);
 let mode=original?'preserve':'manual',lastDate=e.date.value;
 const data=()=>Object.fromEntries(new FormData(form));
 function moveDate(){
  const next=e.date.value,delta=hdDateDay(next)-hdDateDay(lastDate);
  if(!Number.isFinite(delta)){if(Number.isFinite(hdDateDay(next)))lastDate=next;return}if(!delta)return;
  if(e.endDate.value)e.endDate.value=hdShiftDate(e.endDate.value,delta);
  lastDate=next;
 }
 function refresh(){
  try{
   const result=hdResolveEntryTimes(data(),mode,original);
   if(mode==='clock')e.hours.value=String(result.hours);
   if(mode==='manual'&&e.startTime.value){e.endTime.value=result.endTime;e.endDate.value=result.endDate;}
   note.textContent=mode==='preserve'?'Registrerte timer beholdes ved datoendring.':mode==='clock'?'Timer beregnes fra klokkeslett og pause. Du kan endre timer direkte.':Math.abs(result.hours-hdDecimal(e.hours.value))>1e-10?'Med valgt tidsavrunding lagres '+String(result.hours).replace('.',',')+' timer.':'Timer kan endres direkte. Med fra-klokkeslett justeres sluttiden.';
   note.dataset.invalid='false';
  }catch(err){
   // Keep the last duration visible while the user is correcting date/time fields.
   note.textContent=!original&&!e.hours.value&&!e.startTime.value&&!e.endTime.value?'Oppgi timer eller fra- og til-klokkeslett.':err.message;
   note.dataset.invalid=!!(original||e.hours.value||e.startTime.value||e.endTime.value)?'true':'false';
  }
 }
 function onDate(){moveDate();refresh()}
 function onClock(key){const keepManual=key==='startTime'&&mode==='manual'&&!e.endTime.value&&hdDecimal(e.hours.value)>0;mode=keepManual?'manual':e.startTime.value||e.endTime.value?'clock':'manual';refresh()}
 function onHours(){mode='manual';refresh()}
 for(const evt of ['input','change']){
  e.date.addEventListener(evt,onDate);for(const k of ['startTime','endTime','endDate','pauseMinutes'])e[k].addEventListener(evt,()=>onClock(k));e.hours.addEventListener(evt,onHours);
 }
 const controller={
  resolve(){moveDate();return hdResolveEntryTimes(data(),mode,original)},
  reset(){lastDate=e.date.value;mode=original?'preserve':'manual';refresh()}
 };
 form._hdEntryTimes=controller;refresh();return controller;
}
function tick(){const a=state.active;$('#clockStatus').textContent=a?(a.paused?'Arbeidsøkt på pause · ':'Arbeidsøkt pågår · ')+(a.snowGroup?a.snowGroup.name+' ('+a.snowGroup.memberIds.length+' kunder)':a.client||'Uten kunde'):'Ingen aktiv arbeidsøkt';const toggle=$('#clockToggle');toggle.textContent=a?'Stopp og lagre arbeidsøkt':'Start arbeidsdag';toggle.classList.toggle('hd-start-button',!a);toggle.classList.toggle('hd-stop-button',!!a);const secs=a?Math.max(0,Math.floor(((a.elapsedMs||0)+(a.paused?0:Date.now()-(a.segmentStart||a.started)))/1000)):0;$('#clock').style.color=a?(a.paused?'#984500':'#166534'):'';$('#clock').textContent=[Math.floor(secs/3600),Math.floor(secs/60)%60].map(n=>String(n).padStart(2,'0')).join(':');drawLiveClockBilling(a)}
async function main(){try{db=await openDB();state=await read()||state;state.snowGroups ||= [];migrateTimeRounding();render();window.__helgesenDataReady=true}catch(e){alert('Kan ikke åpne lokal datalagring: '+e.message);return}document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{document.querySelectorAll('nav button,.tab').forEach(x=>x.classList.remove('active'));b.classList.add('active');$('#'+b.dataset.tab).classList.add('active')});document.querySelectorAll('input[type=date]:not([name=endDate])').forEach(i=>i.value=today());$('#clientForm').onsubmit=async e=>{e.preventDefault();const name=e.target.elements.name.value.trim();if(!name)return;if(state.clients.some(c=>c.name.toLowerCase()===name.toLowerCase()))return alert('Kunden finnes allerede.');state.clients.push({id:uid(),name,number:e.target.elements.number.value.trim()});await save();e.target.reset();render()};if($('#entryForm').elements.startTime)wireEntryTimes($('#entryForm'));$('#entryForm').onsubmit=async e=>{e.preventDefault();const f=e.target,d=Object.fromEntries(new FormData(f));let resolved;try{resolved=f._hdEntryTimes.resolve()}catch(err){return alert(err.message)}Object.assign(d,resolved);if(f.dataset.saving)return;f.dataset.saving='true';const b=f.querySelector('button[type=submit],button:not([type])');if(b)b.disabled=true;const draftId=f._hdPendingEntry||uid();f._hdPendingEntry=draftId;let entry=state.entries.find(x=>x.id===draftId);if(entry)Object.assign(entry,d);else state.entries.push({id:draftId,...d});try{await save();delete f._hdPendingEntry;f.reset();f.elements.date.value=today();f._hdEntryTimes.reset();render()}catch(err){alert('Lagringen kunne ikke bekreftes. Trykk Lagre timer igjen før du lukker siden.')}finally{delete f.dataset.saving;if(b)b.disabled=false}};$('#clockToggle').onclick=async()=>{if(groupStopBusy)return;if(state.active?.snowGroup)return stopSnowGroup(state.active);const starting=!state.active;if(starting){state.active={started:Date.now(),client:$('#clockClient').value,place:$('#clockPlace').value,project:$('#clockProject').value,note:'',product:$('#clockProduct').value}}else{const a=state.active,end=Date.now();const ms=(a.elapsedMs||0)+(a.paused?0:end-(a.segmentStart||a.started));const hours=ms/3600000;if(hours<=0)return alert('Ingen tid å lagre ennå.');state.entries.push({id:uid(),date:new Date(a.started).toLocaleDateString('sv-SE'),client:a.client,place:a.place,project:a.project,product:a.product||'',note:a.note,materials:a.materials||[],...entryTimes(a,end,ms),hours:roundWorkHours(hours)});state.active=null}await save();render();if(starting&&state.active){document.querySelector('nav button[data-tab="menu"]').click();window.scrollTo(0,0)}};$('#tripForm').onsubmit=async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target));state.trips.push({id:uid(),...d,km:Number(d.km)});await save();e.target.reset();e.target.elements.date.value=today();render()};document.body.addEventListener('click',async e=>{const b=e.target.closest('[data-delete]');if(!b)return;if(!confirm('Slette denne registreringen?'))return;state[b.dataset.delete]=state[b.dataset.delete].filter(x=>x.id!==b.dataset.id);await save();render()});$('#gpsButton').onclick=()=>{if(!navigator.geolocation)return alert('GPS støttes ikke.');$('#gpsResult').textContent='Henter posisjon…';navigator.geolocation.getCurrentPosition(p=>$('#gpsResult').textContent=`Posisjon: ${p.coords.latitude.toFixed(5)}, ${p.coords.longitude.toFixed(5)} (nøyaktighet ca. ${Math.round(p.coords.accuracy)} m)`,e=>$('#gpsResult').textContent='GPS-feil: '+e.message,{enableHighAccuracy:true,timeout:15000})};$('#exportJson').textContent='Send sikkerhetskopi';$('#exportJson').onclick=()=>{if(!window.__helgesenDataReady)return alert('Vent til data er lastet.');window.openDriftBackup()};$('#exportCsv').onclick=()=>{const pending=state.entries.filter(e=>!e.exportedAt).sort((a,b)=>b.date.localeCompare(a.date));if(!pending.length)return alert('Ingen nye timer å eksportere.');const amount=entryTotal;const d=document.createElement('dialog');d.innerHTML='<h2>Eksporter registrerte timer</h2><p>Til: hansjhelgesen@icloud.com</p><label><input type="checkbox" id="exportAll" checked style="display:inline;width:auto"> Velg alle</label><div id="exportChoices"></div><p id="exportTotal"></p><button class="primary" type="button" id="prepareMail">Klargjør e-post</button><button class="secondary" type="button" id="confirmExport" hidden>Bekreft at valgte timer er sendt</button><button class="secondary" type="button" id="closeExport">Lukk</button>';document.body.append(d);const q=s=>d.querySelector(s);q('#exportChoices').innerHTML=pending.map((e,i)=>'<label class="item"><span><strong>'+escapeHtml(e.client||'Uten kunde')+'</strong><small>'+escapeHtml(e.date)+' · ' +escapeHtml(entryLabel(e))+(isQuickUnit(e)?'':' · '+escapeHtml(e.product||'Uten produkt'))+' · '+fmt(amount(e))+' kr</small></span><input type="checkbox" data-index="'+i+'" checked style="width:auto"></label>').join('');const checks=[...d.querySelectorAll('[data-index]')];const chosen=()=>checks.filter(x=>x.checked).map(x=>pending[Number(x.dataset.index)]);function totals(){const a=chosen();q('#exportAll').checked=a.length===pending.length;q('#exportAll').indeterminate=a.length>0&&a.length<pending.length;q('#exportTotal').textContent=a.length+' registreringer · '+fmt(a.reduce((n,e)=>n+Number(e.hours),0))+' t · '+fmt(a.reduce((n,e)=>n+amount(e),0))+' kr eks. mva.';q('#prepareMail').disabled=!a.length}q('#exportAll').onchange=e=>{checks.forEach(x=>x.checked=e.target.checked);totals()};checks.forEach(x=>x.onchange=()=>{mergeSelection(x,checks,pending,c=>Number(c.dataset.index));totals()});let prepared=[];q('#prepareMail').onclick=async()=>{const a=chosen();if(!a.length)return;const rows=[['Dato','Kunde','Arbeidssted','Prosjekt','Produkt','Timer','Beskrivelse','Fra kl.','Til kl.','Sluttdato','Pause (min)','Kundenummer','Økt-ID','Beløp eks. mva.','Varenummer','Enhet','Antall','Enhetspris eks. mva.','MVA (%)','Type'],...mergedCsvRows(a)];const csv='\ufeff'+rows.map(r=>r.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(';')).join('\r\n');const name='helgesen-timer-'+today()+'.csv';const file=new File([csv],name,{type:'text/csv'});try{if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:'Timeregistreringer',text:'Mottaker: hansjhelgesen@icloud.com'});}else{download(name,csv,'text/csv;charset=utf-8');location.href='mailto:hansjhelgesen@icloud.com?subject='+encodeURIComponent('Timeregistreringer '+today())+'&body='+encodeURIComponent('Vedlagt timeregistreringer. Legg til den nedlastede CSV-filen før sending.');}}catch(err){if(err.name!=='AbortError')alert('Kunne ikke åpne deling: '+err.message);return}prepared=a.map(e=>e.id);checks.forEach(x=>x.disabled=true);q('#exportAll').disabled=true;q('#prepareMail').disabled=true;q('#confirmExport').hidden=false;q('#exportTotal').textContent+=' · Bekreft først etter sending.'};q('#confirmExport').onclick=async()=>{if(!confirm('Er e-posten sendt med CSV-filen?'))return;const ids=new Set(prepared);for(const e of state.entries)if(ids.has(e.id))e.exportedAt=new Date().toISOString();await save();render();d.close()};q('#closeExport').onclick=()=>d.close();d.addEventListener('close',()=>d.remove());totals();d.showModal()};$('#importJson').onchange=async e=>{const file=e.target.files[0];if(!file)return;if(window.__helgesenSyncLoggedIn?.()||state.syncAccount){alert('Denne enheten er eller har vært koblet til synkronisering. For å unngå tap av data kan du ikke gjenopprette direkte her. Behold sikkerhetskopien og kontakt oss før import.');e.target.value='';return}try{const d=JSON.parse(await file.text());if(!Array.isArray(d.clients)||!Array.isArray(d.entries)||!Array.isArray(d.trips)||d.version!==1)throw Error('Ugyldig sikkerhetskopi');if(!confirm('Erstatte ALLE nåværende webapp-data med sikkerhetskopien?'))return;state={version:1,clients:d.clients,entries:d.entries,trips:d.trips,projects:d.projects||[],products:d.products||[],snowGroups:Array.isArray(d.snowGroups)?d.snowGroups:[],active:d.active||null};await save();render();alert('Sikkerhetskopien er gjenopprettet.')}catch(err){alert('Import mislyktes: '+err.message)}e.target.value=''};setInterval(tick,1000);if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').catch(()=>{})}
main();

// Brøytegrupper: medlems-ID-er lagres separat fra vanlige kunde- og produktregistre.
(function(){
 const button=$('#snowGroupsOpen');
 let editing=false,starting=false;
 const btn=(label,fn,cls='secondary')=>{const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=label;b.onclick=fn;return b};
 const makeDialog=title=>{const d=document.createElement('dialog'),h=document.createElement('h2');h.textContent=title;d.append(h);d.onclose=()=>d.remove();document.body.append(d);return d};
 const normalized=s=>String(s||'').trim().toLocaleLowerCase('nb-NO');
 function openList(){
  if(!window.__helgesenDataReady)return alert('Vent til data er lastet.');
  if(state.active)return alert('Stopp og lagre den aktive arbeidsøkten først.');
  const d=makeDialog('Brøytegrupper'),list=document.createElement('div');d.append(list);
  function draw(){list.replaceChildren();const groups=[...(state.snowGroups||[])].sort((a,b)=>a.name.localeCompare(b.name,'nb'));
   if(!groups.length){const p=document.createElement('p');p.textContent='Ingen brøytegrupper ennå.';list.append(p)}
   for(const g of groups){
    const card=document.createElement('div');card.className='card';const title=document.createElement('strong');title.textContent=g.name;
    const members=document.createElement('p');members.className='note';members.textContent=g.memberIds.length+' kunder · '+g.memberIds.map(id=>state.clients.find(c=>c.id===id)?.name||'Kunde fjernet').join(', ');
    card.append(title,members,btn('Start brøyting',()=>start(g.id,d),'primary hd-start-button'),btn('Rediger',()=>{d.close();edit(g.id)}),btn('Slett gruppe',async()=>{if(editing||!confirm('Slette gruppen? Tidligere registrert arbeid beholdes.'))return;editing=true;state.snowGroups=state.snowGroups.filter(x=>x.id!==g.id);try{await save();draw()}catch(e){alert('Lagringen kunne ikke bekreftes. Kontroller gruppelisten.')}finally{editing=false}},'delete'));list.append(card);
   }
  }
  d.append(btn('Ny brøytegruppe',()=>{d.close();edit(null)},'primary'),btn('Tilbake',()=>d.close()));draw();d.showModal();
 }
 function edit(id){
  const existing=state.snowGroups.find(g=>g.id===id),d=makeDialog(id?'Rediger brøytegruppe':'Ny brøytegruppe');
  const name=document.createElement('input');name.type='text';name.placeholder='Gruppenavn';name.value=existing?.name||'';name.setAttribute('aria-label','Gruppenavn');
  const label=document.createElement('label');label.textContent='Gruppenavn';label.append(name);d.append(label);
  const p=document.createElement('p');p.textContent='Velg kundene i gruppen';d.append(p);
  const search=document.createElement('input');search.type='search';search.placeholder='Søk etter kunde';search.setAttribute('aria-label','Søk etter kunde');d.append(search);
  const list=document.createElement('div');list.style.cssText='max-height:42vh;overflow:auto';d.append(list);
  const selected=new Set(existing?.memberIds||[]),count=document.createElement('p');d.append(count);
  const counter=()=>count.textContent=selected.size+' kunder valgt';
  function draw(){list.replaceChildren();for(const c of [...state.clients].sort((a,b)=>a.name.localeCompare(b.name,'nb'))){
   if(!normalized(c.name).includes(normalized(search.value)))continue;
   const r=document.createElement('label');r.style.cssText='display:flex;align-items:center;gap:10px;padding:10px 4px;border-bottom:1px solid #8885';
   const ch=document.createElement('input');ch.type='checkbox';ch.style.cssText='width:24px;height:24px;flex:none';ch.checked=selected.has(c.id);ch.onchange=()=>{if(ch.checked)selected.add(c.id);else selected.delete(c.id);counter()};
   const span=document.createElement('span');span.textContent=c.name;r.append(ch,span);list.append(r);
  }counter()}
  search.oninput=draw;const draftId=id||uid();
  d.append(btn('Lagre gruppe',async()=>{
   if(editing)return;const title=name.value.trim(),memberIds=[...selected].filter(x=>state.clients.some(c=>c.id===x));
   if(!title||!memberIds.length)return alert('Skriv gruppenavn og velg minst én kunde.');
   if(state.snowGroups.some(g=>g.id!==draftId&&normalized(g.name)===normalized(title)))return alert('Gruppenavnet finnes allerede.');
   editing=true;const record={id:draftId,name:title,memberIds};const index=state.snowGroups.findIndex(g=>g.id===draftId);if(index<0)state.snowGroups.push(record);else state.snowGroups[index]=record;
   try{await save();d.close();openList()}catch(e){alert('Lagringen kunne ikke bekreftes. Prøv Lagre gruppe igjen.')}finally{editing=false}
  },'primary'),btn('Avbryt',()=>{if(!editing){d.close();openList()}}));
  d.addEventListener('cancel',e=>{if(editing)e.preventDefault()});draw();d.showModal();
 }
 async function start(id,d){
  if(starting||state.active||groupStopBusy)return;const g=state.snowGroups.find(x=>x.id===id);if(!g)return alert('Gruppen finnes ikke lenger.');
  let members,p;try{members=snowGroupMembers(g.memberIds);p=snowGroupProduct()}catch(e){return alert(e.message)}
  starting=true;const now=Date.now(),a={started:now,segmentStart:now,elapsedMs:0,paused:false,client:'',place:'',project:'',product:p.name,note:'',materials:[],snowGroup:{id:g.id,name:g.name,memberIds:members.map(c=>c.id),productId:p.id,mode:roundingMode(),runId:uid()}};
  state.active=a;try{await save()}catch(e){if(state.active===a)state.active=null;starting=false;return alert('Kunne ikke starte gruppa. Prøv igjen.')}
  starting=false;d.close();render();document.querySelector('nav button[data-tab="menu"]').click();window.scrollTo(0,0);
 }
 button.addEventListener('click',openList);
 // A group is one shared clock. Do not allow ordinary customer switching or different products during it.
 for(const id of ['switchClient','menuSwitch','snowClockProduct','resetClock'])$('#'+id)?.addEventListener('click',e=>{
  if(state.active?.snowGroup&&(id!=='resetClock'||state.active.snowGroupStopDraft)){e.stopImmediatePropagation();e.preventDefault();alert(state.active.snowGroupStopDraft?'Fullfør lagringen av gruppen først.':'Stopp brøytegruppen før du endrer kunde eller produkt.')}
 },true);
 function update(){
  const a=state.active,group=!!a?.snowGroup;button.disabled=!!a;
  if(group){$('#clockProduct').disabled=true;$('#clockClient').disabled=true;const picker=$('#clockPickButton');if(picker){picker.textContent=a.snowGroup.name;picker.disabled=true}$('#switchClient').disabled=true;}
 }
 new MutationObserver(update).observe($('#clockStatus'),{childList:true,subtree:true,characterData:true});update();
})();

// 1 stk. brøyting, uavhengig av arbeidsklokka. Bruk eksisterende varepris og synkronisering.
function makeDrivewayEntry(customer, date, products, id){
 const normalize=s=>String(s??'').trim().replace(/\s+/g,' ').toLocaleLowerCase('nb-NO');
 const matches=products.filter(p=>normalize(p.name)==='brøyting innkjøring');
 if(matches.length!==1)throw Error('Kontroller at ett produkt heter Brøyting innkjøring i produktregisteret.');
 const p=matches[0],price=Number(p.price),vat=Number(p.vat??25);
 if(!/^stk\.?$/i.test(String(p.unit??'').trim()))throw Error('Brøyting innkjøring må ha enhet stk. i produktregisteret.');
 if(p.price==null||String(p.price).trim()===''||!Number.isFinite(price)||price<0||![0,12,15,25].includes(vat))throw Error('Kontroller pris og MVA på Brøyting innkjøring i produktregisteret.');
 return {id,date,client:customer,place:'',project:'',product:'',note:'',hours:0,quickUnitProduct:true,materials:[{name:p.name,number:p.number||'',unit:'stk.',quantity:1,price,vat}]};
}
(function(){
 const b=$('#drivewayQuickSave'),status=$('#drivewayQuickStatus');let busy=false,pending=null,lastSavedId=null,statusTimer=null;
 const clearStatus=()=>{clearTimeout(statusTimer);statusTimer=null;lastSavedId=null;status.hidden=true;status.textContent=''};
 const show=(message,ok=false,savedId=null)=>{clearStatus();status.textContent=message;status.hidden=false;status.style.color=ok?'#176638':'#8a3100';if(ok){lastSavedId=savedId;statusTimer=setTimeout(clearStatus,3000)}};
 new MutationObserver(()=>{if(lastSavedId&&!state.entries.some(e=>e.id===lastSavedId))clearStatus()}).observe($('#entryList'),{childList:true,subtree:true});
 $('#clockClient').addEventListener('change',()=>{if(lastSavedId)clearStatus()});
 $('#resetClock').addEventListener('click',()=>{if(lastSavedId)clearStatus()});
 b.addEventListener('click',async()=>{
  if(busy)return;
  if(!window.__helgesenDataReady)return show('Vent til registreringene er lastet.');
  if(state.active)return show('Stopp og lagre den aktive arbeidsøkten først.');
  const customer=$('#clockClient').value;
  if(!customer||!state.clients.some(c=>c.name===customer))return show('Velg kunde først.');
  if(pending&&pending.client!==customer)return show('Velg '+pending.client+' igjen for å fullføre forrige lagring.');
  try{if(!pending)pending=makeDrivewayEntry(customer,today(),state.products,uid())}catch(err){return show(err.message)}
  busy=true;b.disabled=true;show('Lagrer …');
  const entry=pending;
  try{
   if(!state.entries.some(e=>e.id===entry.id))state.entries.push(entry);
   await save();pending=null;
  }catch(err){show('Lagringen er ikke bekreftet. Trykk på knappen igjen for å prøve på nytt.');busy=false;b.disabled=false;return}
  try{render();if($('#clockClient').value===customer){$('#clockClient').value='';$('#clockClient').dispatchEvent(new Event('change'));const picker=$('#clockPickButton');if(picker)picker.textContent='Velg kunde'}}catch(err){console.error('Visning etter lagring:',err)}
  show('✓ Lagret: '+customer+' · 1 stk. · '+money(entryTotal(entry)),true,entry.id);
  setTimeout(()=>{busy=false;b.disabled=false},750);
 });
})();

async function shareBackupFile(name,data){const file=new File([JSON.stringify(data,null,2)],name+'-'+new Date().toISOString().slice(0,10)+'.json',{type:'application/json'});try{if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:'Sikkerhetskopi – '+name});return}const u=URL.createObjectURL(file),a=document.createElement('a');a.href=u;a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);alert('Filen er lastet ned. Send den til hansjhelgesen@icloud.com.')}catch(e){if(e.name!=='AbortError')alert('Kunne ikke dele filen. Prøv igjen.')}}
// Helgesen Drift 0.4 - lokale forbedringer. Firebase-synkronisering håndteres separat.
(function(){
const q=id=>document.getElementById(id),safe=escapeHtml;
function select(el,items,placeholder,value=''){el.innerHTML='<option value="">'+safe(placeholder)+'</option>'+items.map(x=>'<option value="'+safe(x.name)+'">'+safe(x.name)+'</option>').join('');el.value=value;}
function refreshProjects(el,client,value=''){select(el,state.projects.filter(p=>!p.client||p.client===client),'Ingen prosjekt',value)}
const defs={entries:[['date','Dato','date'],['client','Kunde','client'],['place','Arbeidssted','text'],['project','Prosjekt','text'],['product','Produkt','product'],['startTime','Fra kl.','time'],['endTime','Til kl.','time'],['endDate','Sluttdato (valgfritt ved samme dag)','date'],['pauseMinutes','Pause (minutter)','number'],['hours','Timer','number'],['note','Beskrivelse','textarea']],clients:[['name','Kundenavn','text'],['number','Kundenummer','text']],projects:[['name','Prosjektnavn','text'],['client','Kunde (valgfritt)','client'],['description','Beskrivelse','textarea']],products:[['name','Produktnavn','text'],['number','Varenummer','text'],['price','Pris eks. mva.','number'],['unit','Enhet','unit'],['vat','MVA (%)','vat']],trips:[['date','Dato','date'],['from','Fra','text'],['to','Til','text'],['km','Kilometer','number'],['purpose','Formål','text']]};
let editType=null,editId=null,editOriginal=null,editSaving=false;
const entryFingerprint=x=>JSON.stringify([...defs.entries.map(([key])=>x[key]??''),x.roundedClock??null,x.roundingMode??null,x.quickUnitProduct??null]);
function openEditor(type,id){
 const x=state[type].find(a=>a.id===id);if(!x||editSaving)return;
 editType=type;editId=id;editOriginal=type==='entries'?{...x}:null;
 q('editTitle').textContent='Rediger '+({entries:'timer',clients:'kunde',projects:'prosjekt',products:'produkt',trips:'kjøretur'}[type]);q('editFields').replaceChildren();
 for(const [key,label,kind] of defs[type]){
  if(type==='entries'&&isQuickUnit(x)&&!['date','client','project','note'].includes(key))continue;
  const wrap=document.createElement('label');wrap.textContent=label;let el;
  if(kind==='textarea')el=document.createElement('textarea');
  else if(['client','product','vat','unit'].includes(kind)){
   el=document.createElement('select');
   if(kind==='unit')el.innerHTML=units.map(u=>'<option>'+u+'</option>').join('');
   else if(kind==='vat')el.innerHTML=[25,15,12,0].map(n=>'<option>'+n+'</option>').join('');
   else select(el,kind==='client'?state.clients:state.products,'Ingen / ikke valgt');
   const saved=String(x[key]??(key==='unit'?'time':''));
   if(saved&&!Array.from(el.options).some(o=>o.value===saved)){
    const option=document.createElement('option');option.value=saved;option.textContent=saved;el.append(option);
   }
  }else{
   el=document.createElement('input');el.type=kind;if(kind==='time')el.step='1';
   if(kind==='number'){el.step='any';el.min='0';}
  }
  el.name=key;el.value=x[key]??(key==='unit'?'time':'');wrap.append(el);q('editFields').append(wrap);
 }
 if(type==='entries'&&!isQuickUnit(x))wireEntryTimes(q('editDialogForm'),editOriginal);
 q('editDialog').showModal();
}
function addEditButtons(){for(const [type,container] of [['entries','entryList'],['clients','clientList'],['projects','projectList'],['products','productList'],['trips','tripList']]){const root=q(container);const rows=[...root.querySelectorAll('.item')];rows.forEach((row,i)=>{if(row.querySelector('[data-edit-item]'))return;const del=row.querySelector('[data-delete],[data-extra-delete]');const id=del?.dataset.id;if(!id)return;const btn=document.createElement('button');btn.type='button';btn.className='edit';btn.textContent='Rediger';btn.dataset.editItem=type;btn.dataset.id=id;row.insertBefore(btn,del||null);const old=row.querySelector('[data-edit-project]');if(old)old.remove()})}}
function decorate(){addEditButtons();const pc=q('projectClient');if(pc){const v=pc.value;select(pc,state.clients,'Ingen kunde (kan velges senere)',v)}const client=state.active?.client||q('clockClient').value;refreshProjects(q('clockProject'),client,q('clockProject').value);refreshProjects(q('manualProject'),q('manualClient').value,q('manualProject').value);if(state.active){q('clockProject').disabled=!!state.active.snowGroup;q('clockProduct').disabled=!!state.active.snowGroup;q('clockHint').textContent='Bytt kunde lagrer tiden på forrige kunde. Velg prosjekt og produkt for ny kunde i byttevinduet.'}}
function customerPicker(items,selected,onPick){
 if(!items.length)return alert('Legg først til en kunde under Kunder.');
 const d=document.createElement('dialog');d.innerHTML='<h2>Velg kunde</h2><div style="max-height:55vh;overflow:auto"></div><button type="button" class="secondary">Avbryt</button>';
 const list=d.querySelector('div');for(const customer of [...items].sort((a,b)=>a.name.localeCompare(b.name,'nb'))){const label=document.createElement('label');label.style.cssText='display:flex;align-items:center;gap:12px;padding:12px 4px;border-bottom:1px solid #8885';const radio=document.createElement('input');radio.type='radio';radio.name='customerChoice';radio.style.cssText='width:22px;height:22px;flex:none';radio.checked=customer.name===selected;const span=document.createElement('span');span.textContent=customer.name;label.append(radio,span);list.append(label);label.onclick=e=>{e.preventDefault();d.close();onPick(customer.name)}}
 d.querySelector('button').onclick=()=>d.close();d.onclose=()=>d.remove();document.body.append(d);d.showModal();
}
function chooseClock(name){if(state.active?.snowGroup)return alert('Stopp brøytegruppen før du bytter kunde.');if(state.active){q('switchClient').click();if(q('switchDialog').open){q('switchSelect').value=name;q('switchSelect').dispatchEvent(new Event('change'));q('switchPickButton').textContent=name}return}q('clockClient').value=name;q('clockClient').dispatchEvent(new Event('change'));q('clockPickButton').textContent=name;document.querySelector('nav button[data-tab="home"]').click()}
function decorateCustomers(){
 const clock=q('clockPickButton');clock.textContent=state.active?.snowGroup?.name||q('clockClient').value||'Velg kunde';clock.disabled=!!state.active;
 for(const container of ['clientList','productList','entryList'])for(const row of q(container).querySelectorAll('.item')){if(row.querySelector('.customerActions'))continue;const del=row.querySelector('[data-delete],[data-extra-delete]'),edit=row.querySelector('[data-edit-item]');if(!del||!edit)continue;const id=del.dataset.id;const group=document.createElement('div');group.className='customerActions';group.style.cssText='display:grid;grid-template-columns:repeat('+ (container==='clientList'?3:2) +',minmax(0,1fr));gap:6px;width:100%';row.style.cssText='display:grid;grid-template-columns:minmax(0,1fr);gap:8px';const pick=document.createElement('button');pick.type='button';pick.className='secondary';pick.textContent='Velg';pick.onclick=()=>{const customer=state.clients.find(x=>x.id===id);if(customer&&customer.name!==state.active?.client)chooseClock(customer.name);else if(customer)document.querySelector('nav button[data-tab="home"]').click()};if(container==='clientList')group.append(pick);group.append(edit,del);for(const b of group.children)b.style.cssText='width:100%;min-width:0;margin:0;padding:10px 4px';row.append(group)}
}
const start=()=>{if(!window.__helgesenDataReady){setTimeout(start,150);return}for(const [id,buttonId] of [['clockClient','clockPickButton'],['switchSelect','switchPickButton']]){const s=q(id),b=document.createElement('button');b.id=buttonId;b.type='button';b.className='secondary';b.textContent='Velg kunde';s.hidden=true;s.style.display='none';s.after(b)}
q('clockPickButton').onclick=()=>customerPicker(state.clients,q('clockClient').value,chooseClock);
q('switchPickButton').onclick=()=>customerPicker(state.clients.filter(c=>c.name!==state.active?.client),q('switchSelect').value,name=>{q('switchSelect').value=name;q('switchSelect').dispatchEvent(new Event('change'));q('switchPickButton').textContent=name});
const previous=render;render=function(){previous();decorate();decorateCustomers()};decorate();decorateCustomers();
q('editCancel').onclick=()=>{if(!editSaving)q('editDialog').close()};
q('editDialog').addEventListener('cancel',e=>{if(editSaving)e.preventDefault()});
q('editDialogForm').onsubmit=async e=>{
 e.preventDefault();if(editSaving)return;
 const x=state[editType].find(a=>a.id===editId);if(!x)return alert('Registreringen finnes ikke lenger.');
 const form=e.currentTarget,data=Object.fromEntries(new FormData(form));if(!String(data.name??'x').trim())return alert('Navn kan ikke være tomt.');
 if(editType==='entries'){
  if(!editOriginal||entryFingerprint(x)!==entryFingerprint(editOriginal))return alert('Timene er endret på en annen enhet. Lukk redigeringen og åpne registreringen på nytt.');
  let times;try{times=isQuickUnit(x)?{hours:0,endTime:'',endDate:'',pauseMinutes:''}:form._hdEntryTimes.resolve();if(isQuickUnit(x)&&(!data.date||!state.clients.some(c=>c.name===data.client)))throw Error('Velg dato og kunde.')}catch(err){return alert(err.message)}
  const next={...x};for(const [k,v] of Object.entries(data))if(!['hours','endTime','endDate','pauseMinutes'].includes(k))next[k]=String(v).trim();
  next.hours=times.hours;next.endTime=times.endTime;next.endDate=times.endDate;next.pauseMinutes=times.pauseMinutes;
  if(times.roundedClock!==undefined)next.roundedClock=times.roundedClock;if(times.roundingMode!==undefined)next.roundingMode=times.roundingMode;
  // Mutate only after validation. Keep attachments, export status, and record ID.
  editSaving=true;const buttons=[...form.querySelectorAll('button')];for(const b of buttons)b.disabled=true;
  Object.assign(x,next);
  try{await save();q('editDialog').close();render()}
  catch(err){editOriginal={...x};alert('Lagringen kunne ikke bekreftes. Prøv Lagre endringer igjen før du lukker redigeringen.')}
  finally{editSaving=false;for(const b of buttons)b.disabled=false}
  return;
 }
 if(editType==='trips'&&(!Number.isFinite(Number(data.km))||Number(data.km)<0))return alert('Kilometer kan ikke være negativt.');if(editType==='products'&&(!Number.isFinite(Number(data.price))||Number(data.price)<0))return alert('Prisen må være 0 eller høyere.');const oldName=x.name, oldClient=x.client;
if(editType==='products'&&state.products.some(p=>p.id!==x.id&&p.name.toLowerCase()===data.name.trim().toLowerCase()))return alert('Produktnavnet finnes allerede.');
if(editType==='clients'){
 const newName=data.name.trim();
 if(state.clients.some(c=>c.id!==x.id&&c.name.toLowerCase()===newName.toLowerCase()))return alert('Kundenavnet finnes allerede.');
 // Referanser i eldre versjoner lagres som navn, ikke kunde-ID.
 if(newName!==oldName){
  for(const entry of state.entries)if(entry.client===oldName)entry.client=newName;
  for(const project of state.projects)if(project.client===oldName)project.client=newName;
  if(state.active?.client===oldName)state.active.client=newName;
 }
}
if(editType==='products'&&data.name.trim()!==oldName){
 for(const entry of state.entries)if(entry.product===oldName)entry.product=data.name.trim();
 if(state.active?.product===oldName)state.active.product=data.name.trim();
}
if(editType==='projects'){
 const newName=data.name.trim();
 if(state.projects.some(p=>p.id!==x.id&&p.name.toLowerCase()===newName.toLowerCase()&&p.client===data.client))return alert('Prosjektet finnes allerede for denne kunden.');
 if(newName!==oldName||data.client!==oldClient){
  for(const entry of state.entries)if(entry.project===oldName&&(!oldClient||entry.client===oldClient)){if(newName!==oldName)entry.project=newName;} // Never rewrite historical customer ownership when linking a project later.
  if(state.active?.project===oldName&&(!oldClient||state.active.client===oldClient)){state.active.project=newName;if(data.client)state.active.client=data.client;}
 }
}
for(const [k,v] of Object.entries(data))x[k]=['hours','km','price','vat'].includes(k)?Number(v):k==='pauseMinutes'?(data.startTime&&data.endTime?Number(v||0):''):v.trim();await save();q('editDialog').close();render()};
// Redigering i modal; stopp gammel prosjektprompt før den kjører.
document.addEventListener('click',e=>{const b=e.target.closest('[data-edit-item]');if(!b||b.dataset.editItem==='clients')return;e.stopImmediatePropagation();openEditor(b.dataset.editItem,b.dataset.id)},true);
q('manualClient').addEventListener('change',()=>refreshProjects(q('manualProject'),q('manualClient').value));
q('projectForm').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,client=q('projectClient').value,name=f.elements.name.value.trim(),description=f.elements.description.value.trim();if(!name)return;if(state.projects.some(p=>p.client===client&&p.name.toLowerCase()===name.toLowerCase()))return alert('Prosjektet finnes allerede for denne kunden.');state.projects.push({id:uid(),client,name,description});await save();f.reset();render()};
// Synkroniser prosjekt- og produktvalg med aktiv arbeidsøkt, så valg ved bytte beholdes.
for(const [id,key] of [['clockProject','project'],['clockProduct','product']])q(id).addEventListener('change',async()=>{if(state.active&&!state.active.snowGroup){state.active[key]=q(id).value;await save()}});
q('switchClient').onclick=()=>{if(!state.active)return;const list=state.clients.filter(c=>c.name!==state.active.client);if(!list.length)return alert('Legg først til en annen kunde under Kunder.');select(q('switchSelect'),list,'Velg ny kunde');select(q('switchProduct'),state.products.filter(p=>!p.unit||p.unit==='time'),'Ingen produkt');refreshProjects(q('switchProject'),'');q('switchPickButton').textContent='Velg ny kunde';q('switchDialog').showModal()};
q('switchSelect').onchange=()=>refreshProjects(q('switchProject'),q('switchSelect').value);
q('switchCancel').onclick=()=>q('switchDialog').close();
let switching=false;
async function finishSwitch(){const a=state.active,client=q('switchSelect').value;if(switching||!a||a.snowGroup||!client||client===a.client)return;switching=true;const now=Date.now(),elapsed=(a.elapsedMs||0)+(a.paused?0:now-(a.segmentStart||a.started));const entry={id:uid(),date:new Date(a.started).toLocaleDateString('sv-SE'),client:a.client,place:a.place,project:a.project,product:a.product||'',note:a.note||'',materials:a.materials||[],...entryTimes(a,now,elapsed),hours:roundWorkHours(Math.max(0,elapsed)/3600000)};const keep=elapsed>0||entry.materials.length||entry.note||entry.photoSession;if(keep)state.entries.push(entry);state.active=null;try{await save();q('switchDialog').close();render();q('clockClient').value=client;q('clockClient').dispatchEvent(new Event('change'));q('clockProject').value='';q('clockProduct').value=a.product||'';q('clockProduct').dispatchEvent(new Event('change'));q('clockPickButton').textContent=client;document.querySelector('nav button[data-tab="home"]').click()}catch(e){alert('Kunne ikke fullføre kundebyttet. Kontroller registrerte timer før du prøver igjen.')}finally{switching=false}}
q('switchConfirm').onclick=finishSwitch;
q('switchSelect').addEventListener('change',()=>{if(q('switchDialog').open&&q('switchSelect').value)finishSwitch()});

};window.addEventListener('load',()=>setTimeout(start,120));
})();

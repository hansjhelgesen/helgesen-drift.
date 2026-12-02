// Helgesen Drift 0.4 - lokale forbedringer. Firebase-synkronisering håndteres separat.
(function(){
const q=id=>document.getElementById(id),safe=escapeHtml;
function select(el,items,placeholder,value=''){el.innerHTML='<option value="">'+safe(placeholder)+'</option>'+items.map(x=>'<option value="'+safe(x.name)+'">'+safe(x.name)+'</option>').join('');el.value=value;}
function refreshProjects(el,client,value=''){select(el,state.projects.filter(p=>!p.client||p.client===client),'Ingen prosjekt',value)}
const defs={entries:[['date','Dato','date'],['client','Kunde','client'],['place','Arbeidssted','text'],['project','Prosjekt','text'],['product','Produkt','product'],['hours','Timer','number'],['note','Beskrivelse','textarea']],clients:[['name','Kundenavn','text'],['number','Kundenummer','text']],projects:[['name','Prosjektnavn','text'],['client','Kunde (valgfritt)','client'],['description','Beskrivelse','textarea']],products:[['name','Produktnavn','text'],['number','Varenummer','text'],['price','Pris eks. mva.','number'],['vat','MVA (%)','vat']],trips:[['date','Dato','date'],['from','Fra','text'],['to','Til','text'],['km','Kilometer','number'],['purpose','Formål','text']]};
let editType=null,editId=null;
function openEditor(type,id){const x=state[type].find(a=>a.id===id);if(!x)return;editType=type;editId=id;q('editTitle').textContent='Rediger '+({entries:'timer',clients:'kunde',projects:'prosjekt',products:'produkt',trips:'kjøretur'}[type]);q('editFields').replaceChildren();for(const [key,label,kind] of defs[type]){const wrap=document.createElement('label');wrap.textContent=label;let el;if(kind==='textarea')el=document.createElement('textarea');else if(['client','product','vat'].includes(kind)){el=document.createElement('select');if(kind==='vat')el.innerHTML=[25,15,12,0].map(n=>'<option>'+n+'</option>').join('');else select(el,kind==='client'?state.clients:state.products,'Ingen / ikke valgt');}else{el=document.createElement('input');el.type=kind; if(kind==='number'){el.step='any';el.min='0';}}el.name=key;el.value=x[key]??'';wrap.append(el);q('editFields').append(wrap)}q('editDialog').showModal()}
function addEditButtons(){for(const [type,container] of [['entries','entryList'],['clients','clientList'],['projects','projectList'],['products','productList'],['trips','tripList']]){const root=q(container);const rows=[...root.querySelectorAll('.item')];rows.forEach((row,i)=>{if(row.querySelector('[data-edit-item]'))return;const del=row.querySelector('[data-delete],[data-extra-delete]');const id=del?.dataset.id;if(!id)return;const btn=document.createElement('button');btn.type='button';btn.className='edit';btn.textContent='Rediger';btn.dataset.editItem=type;btn.dataset.id=id;row.insertBefore(btn,del||null);const old=row.querySelector('[data-edit-project]');if(old)old.remove()})}}
function decorate(){addEditButtons();const pc=q('projectClient');if(pc){const v=pc.value;select(pc,state.clients,'Ingen kunde (kan velges senere)',v)}const client=state.active?.client||q('clockClient').value;refreshProjects(q('clockProject'),client,q('clockProject').value);refreshProjects(q('manualProject'),q('manualClient').value,q('manualProject').value);if(state.active){q('clockProject').disabled=false;q('clockProduct').disabled=false;q('clockHint').textContent='Bytt kunde lagrer tiden på forrige kunde. Velg prosjekt og produkt for ny kunde i byttevinduet.'}}
const start=()=>{const previous=render;render=function(){previous();decorate()};decorate();
q('editCancel').onclick=()=>q('editDialog').close();
q('editDialogForm').onsubmit=async e=>{e.preventDefault();const x=state[editType].find(a=>a.id===editId);if(!x)return;const form=new FormData(e.currentTarget);const data=Object.fromEntries(form);if(!String(data.name??'x').trim())return alert('Navn kan ikke være tomt.');if(editType==='entries'&&!(Number(data.hours)>0&&Number(data.hours)<=24))return alert('Timer må være større enn 0.');if(editType==='trips'&&(!Number.isFinite(Number(data.km))||Number(data.km)<0))return alert('Kilometer kan ikke være negativt.');if(editType==='products'&&(!Number.isFinite(Number(data.price))||Number(data.price)<0))return alert('Prisen må være 0 eller høyere.');const oldName=x.name, oldClient=x.client;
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
for(const [k,v] of Object.entries(data))x[k]=['hours','km','price','vat'].includes(k)?Number(v):v.trim();await save();q('editDialog').close();render()};
// Redigering i modal; stopp gammel prosjektprompt før den kjører.
document.addEventListener('click',e=>{const b=e.target.closest('[data-edit-item]');if(!b)return;e.stopImmediatePropagation();openEditor(b.dataset.editItem,b.dataset.id)},true);
q('manualClient').addEventListener('change',()=>refreshProjects(q('manualProject'),q('manualClient').value));
q('projectForm').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,client=q('projectClient').value,name=f.elements.name.value.trim(),description=f.elements.description.value.trim();if(!name)return;if(state.projects.some(p=>p.client===client&&p.name.toLowerCase()===name.toLowerCase()))return alert('Prosjektet finnes allerede for denne kunden.');state.projects.push({id:uid(),client,name,description});await save();f.reset();render()};
// Synkroniser prosjekt- og produktvalg med aktiv arbeidsøkt, så valg ved bytte beholdes.
for(const [id,key] of [['clockProject','project'],['clockProduct','product']])q(id).addEventListener('change',async()=>{if(state.active){state.active[key]=q(id).value;await save()}});
q('switchClient').onclick=()=>{if(!state.active)return;const list=state.clients.filter(c=>c.name!==state.active.client);if(!list.length)return alert('Legg først til en annen kunde under Kunder.');select(q('switchSelect'),list,'Velg ny kunde');select(q('switchProduct'),state.products,'Ingen produkt');refreshProjects(q('switchProject'),'');q('switchDialog').showModal()};
q('switchSelect').onchange=()=>refreshProjects(q('switchProject'),q('switchSelect').value);
q('switchCancel').onclick=()=>q('switchDialog').close();
q('switchConfirm').onclick=async()=>{const a=state.active,client=q('switchSelect').value;if(!a||!client)return alert('Velg kunde.');const now=Date.now(),elapsed=(a.elapsedMs||0)+(a.paused?0:now-(a.segmentStart||a.started)),hours=elapsed/3600000;if(!confirm('Lagre tiden på '+(a.client||'forrige kunde')+' og bytte til '+client+'?'))return;if(elapsed>0)state.entries.push({id:uid(),date:new Date(a.started).toLocaleDateString('sv-SE'),client:a.client,place:a.place,project:a.project,product:a.product||'',note:a.note||'',hours:Math.round(hours*10000)/10000});state.active={started:now,segmentStart:now,elapsedMs:0,paused:!!a.paused,client,place:a.place,project:q('switchProject').value,product:q('switchProduct').value,note:''};await save();q('switchDialog').close();render()};
};window.addEventListener('load',()=>setTimeout(start,120));
})();

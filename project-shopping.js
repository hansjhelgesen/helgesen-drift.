/* Handleliste per prosjekt. Lagres sammen med prosjektet i eksisterende IndexedDB/Firebase-synk. */
(function(){
'use strict';
const root=document.getElementById('projectList');
if(!root)return;
const mail='hansjhelgesen@icloud.com';
const items=p=>Array.isArray(p?.shoppingList)?p.shoppingList.filter(x=>x&&typeof x.id==='string'&&typeof x.name==='string'):[];
const ordered=list=>[...list].sort((a,b)=>Number(!!a.done)-Number(!!b.done));
const remaining=p=>items(p).filter(x=>!x.done).length;
function shareText(p,includeDone){
 const list=ordered(items(p)).filter(x=>includeDone||!x.done);
 if(!list.length)return '';
 return ['Handleliste – '+p.name,...(p.client?['Kunde: '+p.client]:[]),'',...list.map(x=>(includeDone?(x.done?'✓ ':'☐ '):'• ')+x.name+(x.quantity?' – '+x.quantity:''))].join('\n');
}
function make(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e}
function button(text,fn,cls='secondary'){const e=make('button',text,cls);e.type='button';e.onclick=fn;return e}
function input(label,placeholder,max,required=false){const wrap=make('label',label),e=make('input');e.type='text';e.maxLength=max;e.placeholder=placeholder;e.required=required;wrap.append(e);return [wrap,e]}
const d=make('dialog',undefined,'hd-project-shop');d.setAttribute('aria-labelledby','hdShopTitle');
const head=make('div'),title=make('h2','Handleliste');title.id='hdShopTitle';title.tabIndex=-1;title.setAttribute('autofocus','');const projectName=make('p',undefined,'hd-shop-project');head.append(title,projectName);
const form=make('form',undefined,'hd-shop-form');
const fields=make('div',undefined,'hd-shop-fields');
const [nameLabel,name]=input('Vare','F.eks. terrassebord',140,true);
const [qtyLabel,qty]=input('Mengde / enhet','F.eks. 12 m',50);
fields.append(nameLabel,qtyLabel);
const formButtons=make('div',undefined,'hd-shop-form-buttons');
const submit=make('button','＋ Legg til vare','primary');submit.type='submit';
const cancel=button('Avbryt',()=>resetForm());const remove=button('Slett vare',()=>deleteItem(),'delete');cancel.hidden=true;remove.hidden=true;
formButtons.append(submit,cancel,remove);form.append(fields,formButtons);
const status=make('p',undefined,'hd-shop-status');status.setAttribute('role','status');
const list=make('div',undefined,'hd-shop-list');list.setAttribute('aria-label','Varer i handlelisten');list.tabIndex=0;
const footer=make('div',undefined,'hd-shop-footer');const include=make('input');include.type='checkbox';const includeLabel=make('label',undefined,'hd-shop-include');includeLabel.append(include,make('span','Ta med kjøpte varer ved deling'));
const shareButtons=make('div',undefined,'hd-shop-share');
const email=button('E-post',()=>shareEmail(),'primary'),sms=button('SMS',()=>shareSMS(),'primary'),copy=button('Kopier',()=>copyList());
shareButtons.append(email,sms,copy);
const back=button('← Tilbake',()=>requestClose());footer.append(includeLabel,shareButtons,back);d.append(head,form,status,list,footer);document.body.append(d);
let projectId=null,editing=null,editSnapshot=null,busy=false,lastSignature='';
const project=()=>window.__helgesenDataReady?state.projects?.find(p=>p.id===projectId):null;
function resetForm(){editing=null;editSnapshot=null;name.value='';qty.value='';submit.textContent='＋ Legg til vare';cancel.hidden=true;remove.hidden=true;updateControls()}
function dirty(){return editing?name.value!==editSnapshot?.name||qty.value!==(editSnapshot?.quantity||''):!!(name.value.trim()||qty.value.trim())}
function requestClose(){if(busy)return;if(dirty()&&!confirm('Forkaste endringer som ikke er lagret?'))return;d.close()}
d.addEventListener('cancel',e=>{e.preventDefault();requestClose()});
d.addEventListener('close',()=>{projectId=null;lastSignature='';resetForm()});
function updateControls(){
 const has=!!shareText(project(),include.checked);
 for(const e of [name,qty,submit,cancel,remove,back,include])e.disabled=busy;
 email.disabled=sms.disabled=copy.disabled=busy||!has;
}
function updateList(force=false){
 if(!d.open)return;
 const p=project();if(!p){d.close();alert('Prosjektet finnes ikke lenger.');return}
 const data=items(p),sig=JSON.stringify([p.name,p.client,data]);
 if(sig===lastSignature&&!force){updateControls();return}
 lastSignature=sig;
 projectName.textContent=p.name+(p.client?' · '+p.client:'');
 status.textContent=remaining(p)+' av '+data.length+' varer gjenstår';
 list.replaceChildren();
 if(!data.length)list.append(make('p','Handlelisten er tom. Legg til varer ovenfor.','hd-shop-empty'));
 for(const x of ordered(data)){
  const row=make('div',undefined,'hd-shop-row'+(x.done?' is-done':''));
  const label=make('label',undefined,'hd-shop-check');const check=make('input');check.type='checkbox';check.checked=!!x.done;check.disabled=busy;check.setAttribute('aria-label',(x.done?'Marker som ikke kjøpt: ':'Marker som kjøpt: ')+x.name);
  const body=make('span',undefined,'hd-shop-item-text');body.append(make('strong',x.name));if(x.quantity)body.append(make('small',x.quantity));
  label.append(check,body);check.onchange=async()=>{const checked=check.checked;check.disabled=true;if(!await commit(a=>a.map(y=>y.id===x.id?{...y,done:checked}:y)))check.checked=!!x.done;check.disabled=false};
  const edit=button('Rediger',()=>startEdit(x.id),'edit');edit.disabled=busy;edit.setAttribute('aria-label','Rediger '+x.name);
  row.append(label,edit);list.append(row);
 }
 updateControls();
}
function startEdit(id){
 if(busy)return;const x=items(project()).find(y=>y.id===id);if(!x)return;
 if(dirty()&&!confirm('Forkaste endringer som ikke er lagret?'))return;
 editing=id;editSnapshot={...x};name.value=x.name;qty.value=x.quantity||'';submit.textContent='Lagre endring';cancel.hidden=false;remove.hidden=false;name.focus();
}
async function commit(change){
 if(busy)return false;const p=project();if(!p){alert('Prosjektet finnes ikke lenger.');return false}
 const old=p.shoppingList;let next;
 try{next=change(items(p));if(!Array.isArray(next))return false}catch(e){alert(e.message);return false}
 const key='projects_'+p.id,pending=state.syncOutbox?.[key];
 busy=true;updateControls();p.shoppingList=next;
 try{await save()}
 catch(e){
  // Roll back only this mutation; do not replace the rest of the state.
  if(p.shoppingList===next){if(old===undefined)delete p.shoppingList;else p.shoppingList=old}
  const queued=state.syncOutbox?.[key];
  if(queued&&!queued.deleted&&JSON.stringify(queued.value?.shoppingList)===JSON.stringify(next)){
   if(pending===undefined)delete state.syncOutbox[key];else state.syncOutbox[key]=pending;
  }
  alert('Kunne ikke lagre handlelisten. Prøv igjen.');return false;
 }finally{busy=false;updateList(true)}
 try{render()}catch(e){console.error('Handlelisten er lagret, men prosjektoversikten kunne ikke oppdateres.',e)}
 decorate();return true;
}
form.onsubmit=async e=>{
 e.preventDefault();if(busy)return;const n=name.value.trim(),q=qty.value.trim();if(!n){name.focus();return}
 const id=editing,snapshot=editSnapshot;
 if(await commit(a=>{
  if(id){const current=a.find(x=>x.id===id);if(!current)throw Error('Varen finnes ikke lenger.');if(current.name!==snapshot.name||(current.quantity||'')!==(snapshot.quantity||''))throw Error('Varen er endret på en annen enhet. Avbryt og åpne varen på nytt.');return a.map(x=>x.id===id?{...x,name:n,quantity:q}:x)}
  if(a.length>=500)throw Error('Handlelisten har 500 varer. Slett varer som ikke trengs.');
  return [...a,{id:uid(),name:n,quantity:q,done:false}];
 })){resetForm();name.focus()}
};
async function deleteItem(){
 if(!editing||busy)return;const id=editing;const current=items(project()).find(x=>x.id===id);if(!current){resetForm();return}
 if(!confirm('Slette '+current.name+' fra handlelisten?'))return;
 if(await commit(a=>a.filter(x=>x.id!==id)))resetForm()
}
include.onchange=updateControls;
function sharePayload(){const p=project(),text=shareText(p,include.checked);return text?{title:'Handleliste – '+p.name,text}:null}
function enc(s){return encodeURIComponent(s)}
function shareEmail(){const payload=sharePayload();if(!payload)return;location.href='mailto:'+mail+'?subject='+enc(payload.title)+'&body='+enc(payload.text)}
async function shareSMS(){
 const payload=sharePayload();if(!payload)return;
 if(typeof navigator.share==='function'){
  try{await navigator.share({text:payload.text});return}catch(e){if(e.name==='AbortError')return}
 }
 const apple=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 location.href='sms:'+(apple?'&':'?')+'body='+enc(payload.text);
}
async function copyList(){
 const payload=sharePayload();if(!payload)return;
 try{await navigator.clipboard.writeText(payload.text);alert('Handlelisten er kopiert.');return}catch(e){}
 const box=make('textarea');box.value=payload.text;box.readOnly=true;box.style.cssText='width:100%;min-height:160px';const panel=make('dialog',undefined,'hd-shop-copy-dialog');panel.append(make('h2','Kopier handleliste'),box,button('Lukk',()=>panel.close()));panel.onclose=()=>panel.remove();document.body.append(panel);panel.showModal();box.focus();box.select()
}
function open(id){
 if(busy||!window.__helgesenDataReady)return;
 if(!state.projects?.some(p=>p.id===id))return alert('Prosjektet finnes ikke lenger.');
 projectId=id;include.checked=false;lastSignature='';resetForm();d.showModal();updateList(true);title.focus({preventScroll:true})
}
function decorate(){
 if(!window.__helgesenDataReady)return;
 for(const fold of root.querySelectorAll('.register-fold')){
  const id=fold.querySelector('[data-extra-delete="projects"]')?.dataset.id;
  const p=state.projects?.find(x=>x.id===id);if(!p)continue;
  let b=fold.querySelector('.hd-shop-open');
  if(!b){b=button('',()=>open(id),'primary hd-shop-open');fold.append(b)}
  const label='Handleliste'+(items(p).length?' ('+remaining(p)+' gjenstår)':'');
  if(b.textContent!==label)b.textContent=label;
 }
 if(d.open)updateList()
}
new MutationObserver(decorate).observe(root,{childList:true,subtree:true});
window.addEventListener('load',decorate);decorate();
})();

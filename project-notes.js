/* Prosjektnotater: samme prosjektoppføring, lagring og synkronisering som handlelisten. */
(function(){
'use strict';
const root=document.getElementById('projectList');
if(!root)return;
const notes=p=>Array.isArray(p?.projectNotes)?p.projectNotes.filter(n=>n&&typeof n.id==='string'&&typeof n.body==='string'):[];
const sorted=p=>[...notes(p)].sort((a,b)=>String(b.updatedAt||b.createdAt||'').localeCompare(String(a.updatedAt||a.createdAt||'')));
const make=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el};
function button(text,fn,cls='secondary'){const b=make('button',text,cls);b.type='button';b.onclick=fn;return b}
function dateText(n){const date=new Date(n.updatedAt||n.createdAt||'');return Number.isFinite(date.getTime())?(n.updatedAt&&n.updatedAt!==n.createdAt?'Endret ':'Opprettet ')+date.toLocaleDateString('nb-NO')+' kl. '+date.toLocaleTimeString('nb-NO',{hour:'2-digit',minute:'2-digit'}):''}
const d=make('dialog',undefined,'hd-project-notes');d.setAttribute('aria-labelledby','hdNotesTitle');
const head=make('div'),title=make('h2','Notater');title.id='hdNotesTitle';title.tabIndex=-1;title.setAttribute('autofocus','');const subtitle=make('p',undefined,'hd-notes-project');head.append(title,subtitle);
const listView=make('div',undefined,'hd-notes-list-view');
const add=button('＋ Nytt notat',()=>startEditor(),'primary');
const list=make('div',undefined,'hd-notes-list');list.setAttribute('aria-label','Prosjektnotater');list.tabIndex=0;
const back=button('← Tilbake',()=>requestClose());listView.append(add,list,back);
const editor=make('form',undefined,'hd-notes-editor');editor.hidden=true;
const titleLabel=make('label','Overskrift (valgfritt)');const noteTitle=make('input');noteTitle.type='text';noteTitle.maxLength=140;noteTitle.placeholder='F.eks. Mål på dører';titleLabel.append(noteTitle);
const bodyLabel=make('label','Notat','hd-notes-body-label');const body=make('textarea');body.required=true;body.maxLength=10000;body.placeholder='Skriv inn mål, avtaler og ting du må huske…';bodyLabel.append(body);
const actions=make('div',undefined,'hd-notes-actions');
const submit=make('button','Lagre notat','primary');submit.type='submit';
const remove=button('Slett notat',()=>deleteNote(),'delete');remove.hidden=true;
const cancel=button('Avbryt',()=>cancelEditor());actions.append(submit,remove,cancel);editor.append(titleLabel,bodyLabel,actions);
d.append(head,listView,editor);document.body.append(d);
let projectId=null,editId=null,original=null,busy=false,signature='';
const project=()=>window.__helgesenDataReady?state.projects?.find(p=>p.id===projectId):null;
const isEditing=()=>!editor.hidden;
d.hdCanCloseOnHome=()=>!busy&&!dirty();
function dirty(){return isEditing()&&(noteTitle.value!==(original?.title||'')||body.value!==(original?.body||''))}
function resetFields(){editId=null;original=null;noteTitle.value='';body.value='';remove.hidden=true}
function controls(){for(const b of [add,back,noteTitle,body,submit,remove,cancel])b.disabled=busy}
function showList(){resetFields();editor.hidden=true;listView.hidden=false;title.textContent='Notater';refresh(true);title.focus({preventScroll:true})}
function requestClose(){if(busy)return;if(dirty()&&!confirm('Forkaste notatet som ikke er lagret?'))return;d.close()}
function cancelEditor(){if(busy)return;if(dirty()&&!confirm('Forkaste endringer som ikke er lagret?'))return;showList()}
d.addEventListener('cancel',e=>{e.preventDefault();if(isEditing())cancelEditor();else requestClose()});
d.addEventListener('close',()=>{projectId=null;signature='';resetFields();editor.hidden=true;listView.hidden=false});
function refresh(force=false){
 if(!d.open)return;
 const p=project();if(!p){d.close();alert('Prosjektet finnes ikke lenger.');return}
 subtitle.textContent=p.name+(p.client?' · '+p.client:'');
 const data=sorted(p),sig=JSON.stringify(data);
 if(sig===signature&&!force)return;signature=sig;
 list.replaceChildren();
 if(!data.length){list.append(make('p','Ingen notater ennå. Trykk på Nytt notat.','hd-notes-empty'));return}
 for(const n of data){
  const card=make('article',undefined,'hd-notes-card');
  const header=make('div',undefined,'hd-notes-card-head'),info=make('div',undefined,'hd-notes-card-info');
  info.append(make('strong',n.title||'Notat'));const date=dateText(n);if(date)info.append(make('small',date));
  const edit=button('Rediger',()=>startEditor(n.id),'edit');edit.setAttribute('aria-label','Rediger '+(n.title||'notat'));
  header.append(info,edit);card.append(header,make('p',n.body,'hd-notes-text'));list.append(card);
 }
}
function startEditor(id=null){
 if(busy)return;const p=project();if(!p)return;
 const n=id?notes(p).find(x=>x.id===id):null;
 if(id&&!n){alert('Notatet finnes ikke lenger.');refresh(true);return}
 editId=id;original=n?{...n}:null;noteTitle.value=n?.title||'';body.value=n?.body||'';remove.hidden=!n;
 title.textContent=n?'Rediger notat':'Nytt notat';listView.hidden=true;editor.hidden=false;controls();title.focus({preventScroll:true});
}
async function commit(change){
 if(busy)return false;const p=project();if(!p){alert('Prosjektet finnes ikke lenger.');return false}
 const old=p.projectNotes;let next;
 try{next=change(notes(p));if(!Array.isArray(next))return false;if(new TextEncoder().encode(JSON.stringify({...p,projectNotes:next})).length>700000)throw Error('Prosjektet har nådd lagringsgrensen. Fjern unødvendige notater eller varer.')}
 catch(e){alert(e.message);return false}
 const key='projects_'+p.id,pending=state.syncOutbox?.[key];busy=true;controls();p.projectNotes=next;
 try{await save()}
 catch(e){
  if(p.projectNotes===next){if(old===undefined)delete p.projectNotes;else p.projectNotes=old}
  const queued=state.syncOutbox?.[key];
  if(queued&&!queued.deleted&&JSON.stringify(queued.value?.projectNotes)===JSON.stringify(next)){if(pending===undefined)delete state.syncOutbox[key];else state.syncOutbox[key]=pending}
  alert('Kunne ikke lagre notatet. Prøv igjen.');return false;
 }finally{busy=false;controls()}
 try{render()}catch(e){console.error('Notatet er lagret, men prosjektoversikten kunne ikke oppdateres.',e)}
 decorate();return true;
}
function unchanged(current,snapshot){return current&&snapshot&&(current.title||'')===(snapshot.title||'')&&current.body===snapshot.body&&String(current.updatedAt||'')===String(snapshot.updatedAt||'')}
editor.onsubmit=async e=>{
 e.preventDefault();if(busy)return;
 const t=noteTitle.value.trim(),b=body.value.trim(),id=editId,snapshot=original,now=new Date().toISOString();
 if(!b){alert('Skriv et notat før du lagrer.');body.focus();return}
 if(await commit(a=>{
  if(id){const current=a.find(n=>n.id===id);if(!current)throw Error('Notatet finnes ikke lenger.');if(!unchanged(current,snapshot))throw Error('Notatet er endret på en annen enhet. Kopier teksten din før du åpner notatet på nytt.');return a.map(n=>n.id===id?{...n,title:t,body:b,updatedAt:now}:n)}
  return [...a,{id:uid(),title:t,body:b,createdAt:now,updatedAt:now}];
 }))showList()
};
async function deleteNote(){
 if(busy||!editId)return;const id=editId,snapshot=original;
 if(!confirm('Slette dette notatet?'))return;
 if(await commit(a=>{const n=a.find(x=>x.id===id);if(!unchanged(n,snapshot))throw Error('Notatet er endret eller slettet på en annen enhet. Åpne det på nytt.');return a.filter(x=>x.id!==id)}))showList()
}
function open(id){
 if(busy||!window.__helgesenDataReady)return;
 if(!state.projects?.some(p=>p.id===id))return alert('Prosjektet finnes ikke lenger.');
 projectId=id;signature='';d.showModal();showList()
}
function decorate(){
 if(!window.__helgesenDataReady)return;
 for(const fold of root.querySelectorAll('.register-fold')){
  const id=fold.querySelector('[data-extra-delete="projects"]')?.dataset.id;
  const p=state.projects?.find(x=>x.id===id);if(!p)continue;
  let b=fold.querySelector('.hd-notes-open');
  if(!b){b=button('',()=>open(id),'primary hd-notes-open');fold.append(b)}
  const amount=notes(p).length,label='Notater'+(amount?' ('+amount+')':'');if(b.textContent!==label)b.textContent=label
 }
 if(d.open)refresh()
}
new MutationObserver(decorate).observe(root,{childList:true,subtree:true});
window.addEventListener('load',decorate);decorate();
})();

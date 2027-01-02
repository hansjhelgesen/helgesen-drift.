/* Helgesen Drift adapter for the shared backup interface. */
(()=>{
'use strict';
const kinds=['clients','entries','trips','projects','products','snowGroups','calendar','delivery_customer','delivery'];
const names={clients:'Kunder',entries:'Timer',trips:'Kjørebok',projects:'Prosjekter',products:'Produkter',snowGroups:'Brøytegrupper',calendar:'Kalender',delivery_customer:'Leveringskunder',delivery:'Vareleveringer'};
const app=()=>window.firebase?.apps?.find(a=>a.name==='helgesen-drift-v04');
const account=()=>app()?.auth().currentUser?.uid||'';
const col=uid=>app().firestore().collection('users').doc(uid).collection('records');
const B=()=>window.HelgesenBackup;
function rec(kind,id,v){return B().record(names[kind],kind+'_'+id,{kind,id,value:v},[v.name||v.client||v.title||v.product||v.from||id,v.date].filter(Boolean).join(' · '))}
function cloudValue(s){if(!s.exists||s.data()?.deleted)return undefined;const d=s.data();if(!d||!kinds.includes(d.kind)||d.id!==d.value?.id||s.id!==d.kind+'_'+d.id)throw Error('Ukjent registrering i skyen.');return {kind:d.kind,id:d.id,value:d.value}}
function workDb(){return new Promise((res,rej)=>{const r=indexedDB.open('helgesen-local-photos',1);r.onupgradeneeded=()=>{const s=r.result.createObjectStore('photos',{keyPath:'id'});s.createIndex('session','session')};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
async function workOp(mode,fn){const db=await workDb();try{return await new Promise((res,rej)=>{const t=db.transaction('photos',mode),r=fn(t.objectStore('photos'));t.oncomplete=()=>res(r.result);t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error||Error('Lagring avbrutt'))})}finally{db.close()}}
async function encode(blob){if(!(blob instanceof Blob))throw Error('Ukjent bildeformat.');const bytes=new Uint8Array(await blob.arrayBuffer());let s='';for(let n=0;n<bytes.length;n+=16384)s+=String.fromCharCode(...bytes.subarray(n,n+16384));return {type:blob.type||'image/jpeg',base64:btoa(s)}}
function validBlob(x){return !!x&&typeof x.type==='string'&&/^image\/[a-z0-9.+-]+$/i.test(x.type)&&typeof x.base64==='string'&&x.base64.length<=100*1024*1024&&x.base64.length%4===0&&/^[A-Za-z0-9+/]*={0,2}$/.test(x.base64)}
function decode(v){if(!validBlob(v))throw Error('Ugyldig bilde.');const str=atob(v.base64),bytes=new Uint8Array(str.length);for(let n=0;n<str.length;n++)bytes[n]=str.charCodeAt(n);return new Blob([bytes],{type:v.type})}
async function workData(x){return {id:x.id,session:x.session,phase:x.phase||'',at:x.at||0,name:x.name||'',blob:await encode(x.blob)}}
const photoData=async photos=>({photos:await Promise.all((photos||[]).map(encode))});
const groupWork='Arbeidsbilder',groupDelivery='Leveringsbilder',groupLocal='Lokale innstillinger';
const valid=r=>{const v=r.data;if(r.group===groupWork)return r.id===v.id&&B().safeId(v.session)&&validBlob(v.blob)&&typeof v.phase==='string'&&Number.isFinite(v.at);if(r.group===groupDelivery)return Array.isArray(v.photos)&&v.photos.length>0&&v.photos.every(validBlob);if(r.group===groupLocal)return r.id==='timeRounding'&&['exact','5','15','up15','min15','min15up5'].includes(v.mode);return kinds.includes(v.kind)&&names[v.kind]===r.group&&r.id===v.kind+'_'+v.id&&B().safeId(v.id)&&v.value?.id===v.id};
function guardReady(uid){if(!window.__helgesenDataReady||state.syncAccount!==uid||Object.keys(state.syncOutbox||{}).length)throw Error('Vent til synkronisering under Data er ferdig.');if(!window.__hdBackupDelivery)throw Error('Varelevering er ikke klar. Åpne appen på nytt.')}
async function read(uid){
 guardReady(uid);const snap=await col(uid).get({source:'server'});if(account()!==uid)throw Error('Kontoen er endret.');const records=[];
 for(const s of snap.docs){const x=cloudValue(s);if(x)records.push(rec(x.kind,x.id,x.value))}
 // Refuse a potentially incomplete backup when a newer local change is not in Firebase.
 const cloud=new Map(records.map(r=>[r.id,r.data.value]));
 for(const kind of kinds.slice(0,6))for(const x of state[kind]||[])if(!B().same(x,cloud.get(kind+'_'+x.id)))throw Error('Lokale registreringer venter på synkronisering. Trykk Synkroniser nå under Data.');
 const deliveries=await window.__hdBackupDelivery.read(uid);for(const x of deliveries){if(x.template?x._customerSync!=='clean'||x._customerDeleted:x._deliverySync!=='clean'||x._deliveryDeleted)throw Error('Åpne Varelevering og vent til Leveranser synkronisert.')}
 for(const x of deliveries)if(!x.template&&x.photos?.length&&cloud.has('delivery_'+x.id))records.push(B().record(groupDelivery,x.id,await photoData(x.photos),x.name));
 const sessions=new Set(records.filter(r=>r.data.kind==='entries').map(r=>r.data.value.photoSession).filter(Boolean));
 const photos=await workOp('readonly',s=>s.getAll());for(const x of photos)if(sessions.has(x.session))records.push(B().record(groupWork,x.id,await workData(x),x.name||'Arbeidsbilde'));
 const mode=localStorage.getItem('helgesenTimeRoundingV2');if(['exact','5','15','up15','min15','min15up5'].includes(mode))records.push(B().record(groupLocal,'timeRounding',{mode},'Tidsavrunding'));
 guardReady(uid);return records;
}
async function restore(uid,selected,latest,guard){
 guardReady(uid);let completed=0;const cloud=selected.filter(r=>kinds.includes(r.data.kind)&&r.group===names[r.data.kind]);const local=selected.filter(r=>!cloud.includes(r));
 // Verify image parents and decode before any cloud writes.
 const planned=new Map(latest);for(const r of selected)planned.set(B().key(r),r);
 const sessions=new Set([...planned.values()].filter(r=>r.data.kind==='entries').map(r=>r.data.value.photoSession).filter(Boolean));
 const images=new Map();for(const r of local){if(r.group===groupWork){if(!sessions.has(r.data.session))throw Error('Velg også arbeidsøkten bildet tilhører.');images.set(r.id,decode(r.data.blob))}if(r.group===groupDelivery){const rr=planned.get(B().key({group:names.delivery,id:'delivery_'+r.id}));if(!rr)throw Error('Velg også leveransen som bildene tilhører.');images.set(r.id,r.data.photos.map(decode))}}
 try{
 const db=app().firestore();completed=await B().transactionRestore(cloud,latest,guard,fn=>db.runTransaction(fn),r=>col(uid).doc(r.id),s=>cloudValue(s),r=>({kind:r.data.kind,id:r.data.id,value:r.data.value,deleted:false,updatedAt:firebase.firestore.FieldValue.serverTimestamp()}));
 for(const r of local){guard();const expected=latest.get(B().key(r))?.data;if(r.group===groupWork){const old=await workOp('readonly',s=>s.get(r.id));const oldData=old?await workData(old):undefined;if(!B().same(oldData,expected)&&!B().same(oldData,r.data))throw Error('Arbeidsbildet er endret siden forhåndsvisningen.');const {blob,...fields}=r.data;await workOp('readwrite',s=>s.put({...fields,blob:images.get(r.id)}))}
 else if(r.group===groupDelivery){const p=await col(uid).doc('delivery_'+r.id).get({source:'server'});const x=cloudValue(p);if(!x)throw Error('Leveringen mangler.');await window.__hdBackupDelivery.restorePhotos(uid,r.id,x.value,images.get(r.id),expected?.photos||[],async(a,b)=>B().same((await photoData(a)).photos,b))}
 else if(r.group===groupLocal){const current=localStorage.getItem('helgesenTimeRoundingV2')||undefined;if(!B().same(current,expected?.mode))throw Error('Tidsavrundingen er endret.');localStorage.setItem('helgesenTimeRoundingV2',r.data.mode);const input=document.getElementById('timeRounding');if(input)input.value=r.data.mode}
 completed++}return completed
 }catch(e){throw Error((completed?completed+' registreringer ble gjenopprettet før feilen. ':'')+(e.message||'Kunne ikke lagre'))}
}
window.openDriftBackup=()=>{const uid=account();B().open({app:'Helgesen-Drift',name:'Helgesen Drift',account,valid,read:()=>read(uid),restore:(r,m,g)=>restore(uid,r,m,g),
 legacy:v=>{if(v?.version!==1||!Array.isArray(v.clients)||!Array.isArray(v.entries)||!Array.isArray(v.trips))throw Error('Ugyldig Drift-kopi.');return kinds.slice(0,5).flatMap(k=>(v[k]||[]).map(x=>rec(k,x.id,x)))},
 note:'Kopien omfatter synkroniserte registreringer og bilder som finnes på denne enheten. Ta derfor også kopi på enheter med lokale bilder. Aktiv klokke, push-abonnement og eksterne kalenderkoblinger gjenopprettes ikke automatisk.'
})};
})();
(()=>{
'use strict';
const q=id=>document.getElementById(id), el=(tag,t)=>{const e=document.createElement(tag);if(tag==='dialog')e.classList.add('hd-delivery-dialog');if(t!==undefined)e.textContent=t;return e};
const day=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
let db, rows=[], selected=day(), owner='', edit=null;
const dailyDrafts=new Map();let dailySaving=null;
const routeNumber=x=>{const n=Number(x.sequence);return Number.isSafeInteger(n)&&n>=1?n:null};
function deliverySort(a,b){const an=routeNumber(a),bn=routeNumber(b);if(an!==bn){if(an===null)return 1;if(bn===null)return -1;return an-bn}return (a.time||'99:99').localeCompare(b.time||'99:99')||String(a.name||'').localeCompare(String(b.name||''),'nb')}
function sequenceText(raw){const v=String(raw).trim();if(!v)return '';const n=Number(v);if(!/^\d+$/.test(v)||!Number.isSafeInteger(n)||n<1)throw Error('Leveringsrekkefølge må være et helt tall fra 1.');return String(n)}
const sequenceValue=input=>{if(input.validity.badInput)throw Error('Leveringsrekkefølge må være et helt tall fra 1.');return sequenceText(input.value)};
function timeText(raw){const v=String(raw).trim();if(!v)return '';let h,m;const colon=v.match(/^(\d{1,2})[:.](\d{2})$/),digits=v.match(/^(\d{1,2})(\d{2})$/);if(colon||digits){[,h,m]=colon||digits}else if(/^\d{1,2}$/.test(v)){h=v;m='00'}else throw Error('Skriv et gyldig klokkeslett, f.eks. 0900 eller 09:00.');if(Number(h)>23||Number(m)>59)throw Error('Skriv et gyldig klokkeslett, f.eks. 0900 eller 09:00.');return h.padStart(2,'0')+':'+m;}
function sequenceInput(input){input.type='number';input.min='1';input.step='1';input.inputMode='numeric';input.placeholder='F.eks. 1';}
function actualTime(x,withDate=false){if(x.status!=='done'||!x.completed)return null;const t=new Date(x.completed);if(!Number.isFinite(t.getTime()))return null;const clock=t.toLocaleTimeString('nb-NO',{hour:'2-digit',minute:'2-digit'});const date=[t.getFullYear(),String(t.getMonth()+1).padStart(2,'0'),String(t.getDate()).padStart(2,'0')].join('-');return (withDate||date!==x.date)?t.toLocaleDateString('nb-NO')+' kl. '+clock:clock}
const account=()=>window.firebase?.apps?.find(a=>a.name==='helgesen-drift-v04')?.auth().currentUser?.uid||'';
const openDB=()=>new Promise((resolve,reject)=>{const r=indexedDB.open('helgesen-delivery-test',1);r.onupgradeneeded=()=>r.result.createObjectStore('deliveries',{keyPath:'key'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
const req=(mode,fn)=>new Promise((resolve,reject)=>{const t=db.transaction('deliveries',mode),r=fn(t.objectStore('deliveries'));t.oncomplete=()=>resolve(r.result);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error)});

// Customers and deliveries use separate Firestore record types. Photo blobs remain in IndexedDB.
// Existing customer rows are migrated only after a server snapshot. Local edits/deletes are
// durably queued in the same row, and remote deletions are retained as cloud tombstones.
const CUSTOMER_KIND='delivery_customer';
let customerSession=null,customerLocalQueue=Promise.resolve(),customerSyncLabel='',customerViewRefresh=null,customerStatusRefresh=null;
const customerLocal=fn=>{const task=customerLocalQueue.catch(()=>{}).then(fn);customerLocalQueue=task.catch(()=>{});return task};
const customerCurrent=s=>!!s&&customerSession===s&&owner===s.uid&&account()===s.uid;
const customerDocId=id=>CUSTOMER_KIND+'_'+id;
function customerData(x){return {id:String(x.id),name:String(x.name??''),address:String(x.address??''),phone:String(x.phone??''),goods:String(x.goods??''),favorite:x.favorite!==false,template:true}}
function cloudCustomer(doc){const x=doc.data();if(!x||x.kind!==CUSTOMER_KIND||typeof x.id!=='string'||!x.id||x.id.includes('/')||doc.id!==customerDocId(x.id))return null;if(x.deleted===true)return {id:x.id,deleted:true};if(x.deleted!==false||!x.value||x.value.id!==x.id||x.value.template!==true||typeof x.value.name!=='string'||typeof x.value.address!=='string')return null;return {id:x.id,deleted:false,value:customerData(x.value)}}
function customerFromCloud(s,c){return {...c.value,key:s.uid+':'+c.id,owner:s.uid,status:'pending',photos:[],_customerSync:'clean'}}
function customerSyncStatus(s,message){if(!customerCurrent(s))return;customerSyncLabel=message;customerStatusRefresh?.()}
function stopCustomerSync(){const s=customerSession;customerSession=null;customerSyncLabel='';if(s){s.unsubscribe?.();clearTimeout(s.retry)}}
async function load(){const uid=owner;if(!uid||account()!==uid)throw Error('Logg inn på nytt.');const all=await req('readonly',s=>s.getAll());if(account()!==uid||owner!==uid)throw Error('Logg inn på nytt.');rows=all.filter(x=>x.owner===uid&&!x._customerDeleted&&!x._deliveryDeleted);draw()}
async function refreshCustomerRows(s){if(!customerCurrent(s))return;await load();if(customerCurrent(s))customerViewRefresh?.()}
function localCustomerRows(uid){return req('readonly',store=>store.getAll()).then(all=>all.filter(x=>x.owner===uid&&x.template))}
async function reconcileCustomers(s,records,full=false){
 return customerLocal(async()=>{
  if(!customerCurrent(s))return;
  const local=await localCustomerRows(s.uid);if(!customerCurrent(s))return;
  const localById=new Map(local.map(x=>[x.id,x])),ops=[];
  for(const remote of records.values()){
   const old=localById.get(remote.id);
   if(old?._customerSync==='dirty')continue; // A local edit or deletion is not overwritten by an older snapshot.
   if(remote.deleted){if(old)ops.push({key:old.key,remove:true});continue}
   if(old&&!old._customerSync&&JSON.stringify(customerData(old))!==JSON.stringify(remote.value)){
    // A first-device ID collision must preserve both versions, never silently replace unsynced data.
    const id=crypto.randomUUID();ops.push({row:{...old,id,key:s.uid+':'+id,_customerSync:'dirty',_customerRevision:crypto.randomUUID()}});
   }
   if(!old||old._customerSync!=='clean'||JSON.stringify(customerData(old))!==JSON.stringify(remote.value))ops.push({row:customerFromCloud(s,remote)});
  }
  if(full)for(const old of local)if(old._customerSync==='clean'&&!records.has(old.id)){
    // Only an explicit tombstone is allowed to remove a local customer.
    ops.push({row:{...old,_customerSync:'dirty',_customerRevision:crypto.randomUUID()}});
  }
  if(ops.length&&customerCurrent(s)){await req('readwrite',store=>{let last;for(const op of ops)last=op.remove?store.delete(op.key):store.put(op.row);return last});await refreshCustomerRows(s)}
 });
}
function customerPayload(x){const deleted=!!x._customerDeleted,data={kind:CUSTOMER_KIND,id:x.id,deleted,updatedAt:firebase.firestore.FieldValue.serverTimestamp()};if(!deleted)data.value=customerData(x);return data}
function customerStillSame(a,b){return !!a&&a._customerSync===b._customerSync&&a._customerRevision===b._customerRevision&&!!a._customerDeleted===!!b._customerDeleted&&JSON.stringify(customerData(a))===JSON.stringify(customerData(b))}
async function ackCustomer(s,sent){
 return customerLocal(async()=>{
  if(!customerCurrent(s))return;
  const now=await req('readonly',store=>store.get(sent.key));if(!customerCurrent(s)||!customerStillSame(now,sent))return;
  if(sent._customerDeleted)await req('readwrite',store=>store.delete(sent.key));
  else {const clean={...now,_customerSync:'clean'};delete clean._customerRevision;await req('readwrite',store=>store.put(clean))}
  await refreshCustomerRows(s);
 });
}
function scheduleCustomerSync(s){if(!customerCurrent(s)||s.retry)return;s.retry=setTimeout(()=>{s.retry=null;if(customerCurrent(s)&&!document.hidden)void flushCustomers(s)},15000)}
async function flushCustomers(s){
 if(!customerCurrent(s)||!s.ready||s.flushing)return;s.flushing=true;
 try{
  while(customerCurrent(s)&&s.ready){
   const pending=(await localCustomerRows(s.uid)).filter(x=>x._customerSync!=='clean');
   if(!customerCurrent(s))return;
   if(!pending.length){customerSyncStatus(s,'Kunderegister synkronisert');break}
   customerSyncStatus(s,'Synkroniserer kunderegister …');
   for(const x of pending){
    if(!customerCurrent(s)||!s.ready)return;
    const ref=s.ref.doc(customerDocId(x.id));
    if(x._customerSync==='dirty')await ref.set(customerPayload(x));
    else {
     // Legacy rows are uploaded only if there is no cloud record (including a deletion).
     const existing=await s.firestore.runTransaction(async tx=>{if(!customerCurrent(s))throw Error('Kontoen er endret.');const doc=await tx.get(ref);if(doc.exists){const c=cloudCustomer(doc);if(!c)throw Error('Ukjent kundeformat i skyen.');return c}tx.set(ref,customerPayload(x));return null});
     if(existing){await reconcileCustomers(s,new Map([[existing.id,existing]]));continue}
    }
    await ackCustomer(s,x);
   }
  }
 }catch(e){customerSyncStatus(s,'Kunder lagret lokalt – synkronisering venter'+(e.code==='permission-denied'?' (mangler tilgang)':'')+'.');scheduleCustomerSync(s)}
 finally{s.flushing=false}
}
function startCustomerSync(){
 if(!owner||account()!==owner||!db)return;
 if(customerCurrent(customerSession)&&!customerSession.failed){void flushCustomers(customerSession);return}
 stopCustomerSync();
 const app=window.firebase?.apps?.find(a=>a.name==='helgesen-drift-v04');
 if(!app||app.auth().currentUser?.uid!==owner)return;
 const firestore=app.firestore(),s={uid:owner,firestore,ref:firestore.collection('users').doc(owner).collection('records'),ready:false,flushing:false,failed:false,retry:null};
 customerSession=s;customerSyncStatus(s,'Synkroniserer kunderegister …');
 s.unsubscribe=s.ref.where('kind','==',CUSTOMER_KIND).onSnapshot({includeMetadataChanges:true},async snap=>{
  if(!customerCurrent(s))return;
  if(snap.metadata?.fromCache){s.ready=false;customerSyncStatus(s,'Kunder lagret lokalt – venter på nett.');return}
  if(snap.metadata?.hasPendingWrites)return;
  try{
   const data=new Map();for(const doc of snap.docs){const c=cloudCustomer(doc);if(!c)throw Error('Ukjent kundeformat i skyen.');data.set(c.id,c)}
   await reconcileCustomers(s,data,true);if(!customerCurrent(s))return;s.ready=true;void flushCustomers(s);
  }catch(e){s.ready=false;customerSyncStatus(s,'Kundesynkronisering ikke klar. Lokale kunder beholdes.')}
 },e=>{s.failed=true;s.ready=false;customerSyncStatus(s,'Kundesynkronisering ikke klar – '+(e.code==='permission-denied'?'mangler tilgang.':'kontroller internett.'))});
}
async function saveCustomer(x,deleted=false){
 const uid=owner;if(!uid||account()!==uid||x.owner!==uid)throw Error('Logg inn på nytt.');
 await customerLocal(async()=>{if(owner!==uid||account()!==uid)throw Error('Logg inn på nytt.');await req('readwrite',store=>store.put({...x,_customerSync:'dirty',_customerDeleted:deleted,_customerRevision:crypto.randomUUID()}));await load();customerViewRefresh?.()});
 startCustomerSync();
 if(customerCurrent(customerSession)){customerSyncStatus(customerSession,'Kunde lagret – synkroniserer …');void flushCustomers(customerSession)}
}
const DELIVERY_KIND='delivery';
let deliverySession=null,deliveryLocalQueue=Promise.resolve(),deliverySyncLabel='',deliveryReportRefresh=null;
const deliveryLocal=fn=>{const task=deliveryLocalQueue.catch(()=>{}).then(fn);deliveryLocalQueue=task.catch(()=>{});return task};
const deliveryCurrent=s=>!!s&&deliverySession===s&&owner===s.uid&&account()===s.uid;
const deliveryDocId=id=>DELIVERY_KIND+'_'+id;
function deliveryData(x){return {id:String(x.id),name:String(x.name??''),address:String(x.address??''),phone:String(x.phone??''),goods:String(x.goods??''),order:String(x.order??''),date:String(x.date??''),time:String(x.time??''),sequence:String(x.sequence??''),note:String(x.note??''),status:['pending','done','failed'].includes(x.status)?x.status:'pending',completed:Number.isFinite(x.completed)?x.completed:null,template:false}}
function cloudDelivery(doc){const x=doc.data();if(!x||x.kind!==DELIVERY_KIND||typeof x.id!=='string'||!x.id||x.id.includes('/')||doc.id!==deliveryDocId(x.id))return null;if(x.deleted===true)return {id:x.id,deleted:true};if(x.deleted!==false||!x.value||x.value.id!==x.id||x.value.template!==false||typeof x.value.name!=='string'||typeof x.value.address!=='string'||typeof x.value.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x.value.date)||!['pending','done','failed'].includes(x.value.status))return null;return {id:x.id,deleted:false,value:deliveryData(x.value)}}
function deliveryFromCloud(s,c,old){return {...c.value,key:s.uid+':'+c.id,owner:s.uid,photos:old?.photos||[],_deliverySync:'clean'}}
function deliverySyncStatus(s,message){if(!deliveryCurrent(s))return;deliverySyncLabel=message;renderDeliverySyncStatus()}
function stopDeliverySync(){const s=deliverySession;deliverySession=null;deliverySyncLabel='';if(s){s.unsubscribe?.();clearTimeout(s.retry)}}
async function refreshDeliveryRows(s){if(!deliveryCurrent(s))return;await load();if(deliveryCurrent(s))deliveryReportRefresh?.()}
function localDeliveryRows(uid){return req('readonly',store=>store.getAll()).then(all=>all.filter(x=>x.owner===uid&&!x.template))}
async function reconcileDeliveries(s,records,full=false){
 return deliveryLocal(async()=>{
  if(!deliveryCurrent(s))return;
  const local=await localDeliveryRows(s.uid);if(!deliveryCurrent(s))return;
  const localById=new Map(local.map(x=>[x.id,x])),ops=[];
  for(const remote of records.values()){
   const old=localById.get(remote.id);
   if(old?._deliverySync==='dirty')continue; // A local edit or deletion is not overwritten by an older snapshot.
   if(remote.deleted){if(old)ops.push({key:old.key,remove:true});continue}
   if(old&&!old._deliverySync&&JSON.stringify(deliveryData(old))!==JSON.stringify(remote.value)){
    // A first-device ID collision must preserve both versions, never silently replace unsynced data.
    const id=crypto.randomUUID();ops.push({row:{...old,id,key:s.uid+':'+id,_deliverySync:'dirty',_deliveryRevision:crypto.randomUUID()}});
   }
   if(!old||old._deliverySync!=='clean'||JSON.stringify(deliveryData(old))!==JSON.stringify(remote.value))ops.push({row:deliveryFromCloud(s,remote,old&&!old._deliverySync&&JSON.stringify(deliveryData(old))!==JSON.stringify(remote.value)?null:old)});
  }
  if(ops.length&&deliveryCurrent(s)){await req('readwrite',store=>{let last;for(const op of ops)last=op.remove?store.delete(op.key):store.put(op.row);return last});await refreshDeliveryRows(s)}
 });
}
function deliveryPayload(x){const deleted=!!x._deliveryDeleted,data={kind:DELIVERY_KIND,id:x.id,deleted,updatedAt:firebase.firestore.FieldValue.serverTimestamp()};if(!deleted)data.value=deliveryData(x);return data}
function deliveryStillSame(a,b){return !!a&&a._deliverySync===b._deliverySync&&a._deliveryRevision===b._deliveryRevision&&!!a._deliveryDeleted===!!b._deliveryDeleted&&JSON.stringify(deliveryData(a))===JSON.stringify(deliveryData(b))}
async function ackDelivery(s,sent){
 return deliveryLocal(async()=>{
  if(!deliveryCurrent(s))return;
  const now=await req('readonly',store=>store.get(sent.key));if(!deliveryCurrent(s)||!deliveryStillSame(now,sent))return;
  if(sent._deliveryDeleted)await req('readwrite',store=>store.delete(sent.key));
  else {const clean={...now,_deliverySync:'clean'};delete clean._deliveryRevision;await req('readwrite',store=>store.put(clean))}
  await refreshDeliveryRows(s);
 });
}
function scheduleDeliverySync(s){if(!deliveryCurrent(s)||s.retry)return;s.retry=setTimeout(()=>{s.retry=null;if(deliveryCurrent(s)&&!document.hidden)void flushDeliveries(s)},15000)}
async function flushDeliveries(s){
 if(!deliveryCurrent(s)||!s.ready||s.flushing)return;s.flushing=true;
 try{
  while(deliveryCurrent(s)&&s.ready){
   const pending=(await localDeliveryRows(s.uid)).filter(x=>x._deliverySync!=='clean');
   if(!deliveryCurrent(s))return;
   if(!pending.length){deliverySyncStatus(s,'Leveranser synkronisert');break}
   deliverySyncStatus(s,'Synkroniserer leveranser …');
   for(const x of pending){
    if(!deliveryCurrent(s)||!s.ready)return;
    const ref=s.ref.doc(deliveryDocId(x.id));
    if(x._deliverySync==='dirty')await ref.set(deliveryPayload(x));
    else {
     // Legacy rows are uploaded only if there is no cloud record (including a deletion).
     const existing=await s.firestore.runTransaction(async tx=>{if(!deliveryCurrent(s))throw Error('Kontoen er endret.');const doc=await tx.get(ref);if(doc.exists){const c=cloudDelivery(doc);if(!c)throw Error('Ukjent leveringsformat i skyen.');return c}tx.set(ref,deliveryPayload(x));return null});
     if(existing){await reconcileDeliveries(s,new Map([[existing.id,existing]]));continue}
    }
    await ackDelivery(s,x);
   }
  }
 }catch(e){deliverySyncStatus(s,'Leveranser lagret lokalt – synkronisering venter'+(e.code==='permission-denied'?' (mangler tilgang)':'')+'.');scheduleDeliverySync(s)}
 finally{s.flushing=false}
}
function startDeliverySync(){
 if(!owner||account()!==owner||!db)return;
 if(deliveryCurrent(deliverySession)&&!deliverySession.failed){void flushDeliveries(deliverySession);return}
 stopDeliverySync();
 const app=window.firebase?.apps?.find(a=>a.name==='helgesen-drift-v04');
 if(!app||app.auth().currentUser?.uid!==owner)return;
 const firestore=app.firestore(),s={uid:owner,firestore,ref:firestore.collection('users').doc(owner).collection('records'),ready:false,flushing:false,failed:false,retry:null};
 deliverySession=s;deliverySyncStatus(s,'Synkroniserer leveranser …');
 s.unsubscribe=s.ref.where('kind','==',DELIVERY_KIND).onSnapshot({includeMetadataChanges:true},async snap=>{
  if(!deliveryCurrent(s))return;
  if(snap.metadata?.fromCache){s.ready=false;deliverySyncStatus(s,'Leveranser lagret lokalt – venter på nett.');return}
  if(snap.metadata?.hasPendingWrites)return;
  try{
   const data=new Map();for(const doc of snap.docs){const c=cloudDelivery(doc);if(!c)throw Error('Ukjent leveringsformat i skyen.');data.set(c.id,c)}
   await reconcileDeliveries(s,data,true);if(!deliveryCurrent(s))return;s.ready=true;void flushDeliveries(s);
  }catch(e){s.ready=false;deliverySyncStatus(s,'Leveringssynkronisering ikke klar. Lokale leveranser beholdes.')}
 },e=>{s.failed=true;s.ready=false;deliverySyncStatus(s,'Leveringssynkronisering ikke klar – '+(e.code==='permission-denied'?'mangler tilgang.':'kontroller internett.'))});
}
function dirtyDelivery(x,deleted=false){return {...x,_deliverySync:'dirty',_deliveryDeleted:deleted,_deliveryRevision:crypto.randomUUID()}}
async function saveDelivery(x,deleted=false){
 const uid=owner;if(!uid||account()!==uid||x.owner!==uid)throw Error('Logg inn på nytt.');
 await deliveryLocal(async()=>{if(owner!==uid||account()!==uid)throw Error('Logg inn på nytt.');await req('readwrite',store=>store.put(dirtyDelivery(x,deleted)));await load();deliveryReportRefresh?.()});
 startDeliverySync();
 if(deliveryCurrent(deliverySession)){deliverySyncStatus(deliverySession,'Levering lagret – synkroniserer …');void flushDeliveries(deliverySession)}
}

function renderDeliverySyncStatus(){for(const node of document.querySelectorAll('.hd-delivery-sync-status'))node.textContent=deliverySyncLabel||'Leveranser: venter på synkronisering.'}
function deliveryStatusLine(){const node=el('small',deliverySyncLabel||'Leveranser: venter på synkronisering.');node.className='hd-delivery-sync-status';node.setAttribute('role','status');node.style.cssText='display:block;color:#ccc;margin:6px 0;line-height:1.4';return node}
async function put(x){if(!owner||account()!==owner||x.owner!==owner)throw Error('Logg inn på nytt.');if(x.template){await saveCustomer(x);return}await saveDelivery(x)}
window.addEventListener('online',()=>{if(account()===owner&&owner){startCustomerSync();startDeliverySync()}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&owner){if(account()!==owner){stopCustomerSync();stopDeliverySync()}else{startCustomerSync();startDeliverySync()}}});

const button=(t,fn,cls='secondary')=>{const b=el('button',t);b.type='button';b.className=cls;b.onclick=async()=>{try{await fn()}catch(e){alert('Kunne ikke fullføre: '+e.message)}};return b};

const routeStyles=el('style');
routeStyles.textContent=`
.hd-route-screen .hd-route-heading{color:#ffad50!important;font-size:21px;line-height:1.2;font-weight:750;margin:0 0 7px}
.hd-route-screen .hd-route-date{font-size:14px;color:#fff;margin:0 0 7px}
.hd-route-screen .hd-route-hint{display:block;font-size:12px;line-height:1.4;color:#c9c9ca;margin:0 0 7px}
.hd-route-screen .hd-route-toolbar{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:5px}
.hd-route-screen .hd-route-toolbar label{display:flex;align-items:center;min-height:44px;gap:8px;color:#fff;margin:0;font-size:14px}
.hd-route-screen .hd-route-count{color:#ffad50;font-size:14px;font-weight:650;white-space:nowrap}
.hd-route-screen .hd-route-head,.hd-route-screen .hd-route-row{display:grid;grid-template-columns:minmax(0,1fr) 84px 44px;column-gap:7px;align-items:center;min-width:0}
.hd-route-screen .hd-route-head{font-size:11px;font-weight:600;color:#ccced0;text-align:center;padding:6px 0;border-top:1px solid #595b5f;border-bottom:1px solid #595b5f}
.hd-route-screen .hd-route-head span:first-child{text-align:left}
.hd-route-screen .hd-route-row{min-height:74px;padding:10px 0;border-bottom:1px solid #595b5f;box-sizing:border-box}
.hd-route-screen .hd-route-customer{display:flex;align-items:center;gap:7px;min-width:0;min-height:44px;margin:0!important;color:#fff}
.hd-route-screen .hd-route-customer>span{min-width:0;flex:1}
.hd-route-screen button.hd-route-customer{width:100%;box-sizing:border-box;padding:0!important;background:transparent!important;border:0!important;border-radius:0;box-shadow:none!important;text-align:left;font-weight:400}
.hd-route-screen input.hd-route-check{flex:none;width:23px!important;height:23px!important;min-height:0!important;min-width:23px!important;margin:0!important;padding:0!important;accent-color:#ff9824;appearance:auto!important;-webkit-appearance:checkbox!important}
.hd-route-screen .hd-route-name{display:block;font-size:12px;line-height:1.3;font-weight:720;overflow-wrap:anywhere}
.hd-route-screen .hd-route-address{display:block;color:#c6c6c8;font-size:11px;line-height:1.3;margin-top:3px;overflow-wrap:anywhere}
.hd-route-screen .hd-route-warning{display:block;color:#ffbd73;font-size:11px;margin-top:4px;overflow-wrap:anywhere}
.hd-route-screen .hd-route-row input.hd-route-input{display:block;box-sizing:border-box;width:100%!important;min-width:0!important;max-width:100%!important;height:44px;min-height:44px;appearance:none;border:1px solid #808185;background:#34363a;color:white;border-radius:8px;text-align:center;font:inherit;font-size:16px!important;padding:5px 3px!important;margin:0!important;font-variant-numeric:tabular-nums;color-scheme:dark}
.hd-route-screen .hd-route-time-wrap{position:relative;min-width:0;width:100%;height:44px}
.hd-route-screen .hd-route-row input.hd-route-time{appearance:auto;-webkit-appearance:auto;min-inline-size:0!important;font-size:16px!important;padding:5px 2px!important;color-scheme:dark}
.hd-route-screen .hd-route-time::-webkit-date-and-time-value{text-align:center;margin:0;min-width:0}
.hd-route-screen .hd-route-time::-webkit-datetime-edit{padding:0}
.hd-route-screen .hd-route-time::-webkit-datetime-edit-fields-wrapper{padding:0}
.hd-route-screen .hd-route-time::-webkit-calendar-picker-indicator{margin:0;padding:0;width:12px;height:15px}
.hd-route-screen .hd-route-empty-time{display:none;position:absolute;inset:0;align-items:center;justify-content:center;background:#34363a;color:#bbb;border:1px solid #808185;border-radius:8px;box-sizing:border-box;font-size:16px;pointer-events:none}
.hd-route-screen .hd-route-time-wrap.is-empty:not(:focus-within) .hd-route-time{opacity:0}
.hd-route-screen .hd-route-time-wrap.is-empty:not(:focus-within) .hd-route-empty-time{display:flex}
.hd-route-screen .hd-route-time-wrap:has(.hd-route-time:disabled) .hd-route-empty-time{opacity:.55}
.hd-route-screen .hd-route-row input.hd-route-input[type=number]{appearance:textfield;-moz-appearance:textfield}
.hd-route-screen .hd-route-row input.hd-route-input[type=number]::-webkit-inner-spin-button,.hd-route-screen .hd-route-row input.hd-route-input[type=number]::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}
.hd-route-screen .hd-route-input:focus-visible{outline:2px solid #ff9824;outline-offset:1px}
.hd-route-screen .hd-route-input:disabled{opacity:.55}
.hd-route-screen [hidden]{display:none!important}
.hd-route-screen .hd-delivery-scroll{overflow-x:hidden}
.hd-route-screen .hd-route-footer>button{min-height:44px}
@media(max-width:345px){.hd-route-screen .hd-route-head,.hd-route-screen .hd-route-row{column-gap:5px;grid-template-columns:minmax(0,1fr) 76px 44px}.hd-route-screen .hd-route-heading{font-size:19px}.hd-route-screen .hd-route-customer{gap:5px}}
`;
document.head.append(routeStyles);
function routeHeader(){const h=el('div');h.className='hd-route-head';h.append(el('span','Kunde'),el('span','Ønsket kl.'),el('span','Nr.'));return h}
function routeCustomer(x,warning){const body=el('span'),name=el('span',x.name),address=el('span',x.address);name.className='hd-route-name';address.className='hd-route-address';body.append(name,address);if(warning){const w=el('small',warning);w.className='hd-route-warning';body.append(w)}return body}
function routeInputs(x,values={}){const time=el('input'),sequence=el('input');
 time.type='time';time.step='60';time.lang='nb-NO';time.className='hd-route-input hd-route-time';time.setAttribute('aria-label','Ønsket leveringstid for '+x.name);time.title='Velg klokkeslett';time.value=values.time||'';
 const timeControl=el('div');timeControl.className='hd-route-time-wrap';
 const emptyTime=el('span','–:–');emptyTime.className='hd-route-empty-time';emptyTime.setAttribute('aria-hidden','true');
 const refreshTime=()=>{timeControl.classList.toggle('is-empty',!time.value)};
 timeControl.append(time,emptyTime);refreshTime();
 time.addEventListener('input',refreshTime);time.addEventListener('change',refreshTime);
 // Real native time field: Safari opens its own time selector on tap.
 // Use the native picker explicitly where showPicker is supported.
 time.addEventListener('click',()=>{if(!time.disabled&&typeof time.showPicker==='function'){try{time.showPicker()}catch{}}});
 sequenceInput(sequence);sequence.className='hd-route-input';sequence.placeholder='–';sequence.setAttribute('aria-label','Leveringsrekkefølge for '+x.name);sequence.value=values.sequence||'';
 for(const input of [time,sequence])input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();input.blur()}});
 return {time,timeControl,sequence};
}
function updateDailySave(){dailySave.hidden=!dailyDrafts.size;dailySave.disabled=!!dailySaving;dailySave.textContent=dailySaving?'Lagrer …':'Lagre endringer'}
function saveDailyEdits(){
 if(dailySaving)return dailySaving;
 if(!dailyDrafts.size)return Promise.resolve();
 const uid=owner;
 const task=async()=>{
  if(!uid||account()!==uid||owner!==uid)throw Error('Logg inn på nytt.');
  const patches=[...dailyDrafts].map(([key,p])=>[key,{time:timeText(p.time),sequence:sequenceText(p.sequence)}]);let failure;
  try{await deliveryLocal(()=>req('readwrite',store=>{let last;for(const [key,patch] of patches){const read=store.get(key);last=read;read.onsuccess=()=>{const current=read.result;if(!current||current.owner!==uid||current.template||current._deliveryDeleted||current.status==='done'||owner!==uid||account()!==uid){failure=Error('Leveransen er endret eller finnes ikke lenger.');store.transaction.abort();return}store.put(dirtyDelivery({...current,...patch}))}}return last}))}catch(e){throw failure||e||Error('Endringene kunne ikke lagres.')}
  dailyDrafts.clear();await load();startDeliverySync();
 };
 dailySaving=Promise.resolve().then(task).finally(()=>{dailySaving=null;for(const input of list.querySelectorAll('.hd-route-input'))input.disabled=false;updateDailySave()});
 for(const input of list.querySelectorAll('.hd-route-input'))input.disabled=true;updateDailySave();return dailySaving;
}
function editableDeliveryRow(x){
 const row=el('div');row.className='hd-route-row';
 const customer=button('',async()=>{await saveDailyEdits();deliveryDetail(x.key)});customer.className='hd-route-customer';customer.append(routeCustomer(x,x.status==='failed'?'Ikke levert':''));
 const original={time:x.time||'',sequence:routeNumber(x)===null?'':String(routeNumber(x))};
 const {time,timeControl,sequence}=routeInputs(x,dailyDrafts.get(x.key)||original);
 const changed=()=>{const next={time:time.value,sequence:sequence.validity.badInput?'!':sequence.value};if(next.time===original.time&&next.sequence===original.sequence)dailyDrafts.delete(x.key);else dailyDrafts.set(x.key,next);updateDailySave()};
 time.addEventListener('input',changed);time.addEventListener('change',changed);sequence.addEventListener('input',changed);
 if(dailySaving){time.disabled=true;sequence.disabled=true}
 row.append(customer,timeControl,sequence);return row;
}

const d=el('dialog');d.classList.add('hd-delivery-screen','hd-delivery-layout','hd-route-screen');d.id='hdDelivery';d.hdCanCloseOnHome=()=>!dailyDrafts.size&&!dailySaving;d.style.cssText='width:min(94vw,580px);max-height:90dvh;overflow:auto;background:#252628;color:white;border:1px solid #666;border-radius:16px;padding:16px';document.body.append(d);
const heading=el('h2','Dagens leveranseliste');heading.className='hd-route-heading';heading.tabIndex=-1;heading.setAttribute('autofocus','');const dailyHead=el('div');dailyHead.className='hd-delivery-head';dailyHead.append(heading);const date=el('input');date.style.cssText='display:block;width:100%;max-width:100%;min-width:0;box-sizing:border-box;background:#34363a;color:#fff;color-scheme:dark;min-height:44px';date.type='date';date.style.setProperty('width','100%','important');date.style.setProperty('min-width','0','important');date.style.setProperty('max-width','100%','important');date.style.setProperty('margin','0','important');date.value=selected;date.onchange=async()=>{const next=date.value||day();try{await saveDailyEdits();selected=next;date.value=selected;heading.textContent=selected===day()?'Dagens leveranseliste':'Leveranseliste';draw();list.scrollTop=0}catch(e){date.value=selected;alert('Kunne ikke fullføre: '+e.message)}};dailyHead.append(date);
const stats=el('div'), list=el('div');list.className='hd-delivery-scroll';stats.style.cssText='display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:12px 0';d.style.boxSizing='border-box';date.style.setProperty('box-sizing','border-box','important');dailyHead.append(stats,deliveryStatusLine());const dailyHint=el('small','Endre tid og nr. direkte. Nummererte leveranser kommer først.');dailyHint.className='hd-route-hint';dailyHead.append(dailyHint);const dailyFooter=el('div');dailyFooter.className='hd-delivery-footer hd-route-footer';const dailySave=button('Lagre endringer',()=>saveDailyEdits(),'primary');dailySave.hidden=true;dailyFooter.append(dailySave,button('＋ Legg til levering',async()=>{await saveDailyEdits();const v=el('dialog');v.style.cssText=d.style.cssText;v.append(button('Velg fra kunder',()=>{v.close();bulk()},'primary'),button('Ny levering manuelt',()=>{v.close();form(null)}),button('Avbryt',()=>v.close()));v.onclose=()=>v.remove();document.body.append(v);v.showModal()}),button('Tilbake',async()=>{await saveDailyEdits();d.close();showDeliveryMenu()}));d.append(dailyHead,list,dailyFooter);d.oncancel=e=>{e.preventDefault();saveDailyEdits().then(()=>{d.close();showDeliveryMenu()}).catch(e=>alert('Kunne ikke fullføre: '+e.message))};
const f=el('dialog');f.classList.add('hd-delivery-screen');f.style.cssText=d.style.cssText;document.body.append(f);
function form(x,template=null,favoriteOnly=false,customerContext={view:'fav',query:''}){edit=x;f.oncancel=favoriteOnly?e=>{e.preventDefault();f.close();favorites(customerContext)}:null;const formTitle=el('h2',favoriteOnly?(x?'Rediger kunde':'Ny kunde'):x?'Rediger levering':'Ny levering');formTitle.tabIndex=-1;formTitle.setAttribute('autofocus','');f.replaceChildren(formTitle);const fm=el('form'), fields={};for(const [k,label,type] of [['name','Mottaker','text'],['address','Adresse inkl. poststed','text'],['phone','Telefon','tel'],['order','Ordrenummer','text'],['goods','Varer / leveringsinstruks','text'],['date','Leveringsdato','date'],['time','Ønsket leveringstid','time'],['sequence','Leveringsrekkefølge (valgfritt)','number']]){if(favoriteOnly&&['order','date','time','sequence'].includes(k))continue;const l=el('label'),i=el('input'),caption=el('span',label);l.style.cssText='display:block;color:#fff;margin:10px 0 6px;font-size:14px;font-weight:600';caption.style.cssText='display:block;color:#fff;margin-bottom:5px';l.append(caption);i.style.cssText='display:block;width:100%;box-sizing:border-box;background:#34363a;color:#fff;border:1px solid #777;border-radius:8px;padding:10px;min-height:44px;font-size:16px;color-scheme:dark';i.placeholder=({name:'Navn på mottaker',address:'Søk etter gateadresse',phone:'Telefonnummer',order:'Ordrenummer',goods:'Varer eller leveringsinstruksjoner'})[k]||'';i.setAttribute('aria-label',label);i.type=type;if(k==='sequence')sequenceInput(i);i.value=x?.[k]??(k==='date'?selected:template?.[k]??'');i.required=['name','address','date'].includes(k);l.append(i);fm.append(l);fields[k]=i;if(k==='address')addressSearch(i,l)}recipientSearch(fields);const save=el('button','Lagre');save.className='primary';save.type='submit';fm.append(save);if(favoriteOnly&&x?.template){const remove=button('Slett kunde',async()=>{if(!confirm('Slette '+x.name+' fra kunderegisteret og favorittene? Tidligere og planlagte leveranser beholdes.'))return;if(!owner||account()!==owner||x.owner!==owner)throw Error('Logg inn på nytt.');remove.disabled=true;save.disabled=true;try{await saveCustomer(x,true);f.close();favorites(customerContext)}finally{remove.disabled=false;save.disabled=false}});remove.style.background='#873b35';remove.style.color='#fff';fm.append(remove)}fm.append(button('Avbryt',()=>{f.close();if(favoriteOnly)favorites(customerContext)}));fm.onsubmit=async e=>{e.preventDefault();save.disabled=true;try{const id=x?.id||crypto.randomUUID();const v={...x,id,key:owner+':'+id,owner,status:x?.status||'pending',photos:x?.photos||[]};for(const k in fields)v[k]=k==='sequence'?sequenceValue(fields[k]):fields[k].value.trim();if(favoriteOnly){if(rows.some(y=>y.template&&y.id!==v.id&&customerKey(y)===customerKey(v)))throw Error('Kunden finnes allerede.');v.template=true;v.favorite=x?isFav(x):false;await put(v);f.close();favorites(x?customerContext:{view:'all',query:''});return}await put(v);selected=v.date;date.value=selected;draw();f.close()}catch(e){alert(e.message)}finally{save.disabled=false}};f.append(fm);f.scrollTop=0;f.showModal();formTitle.focus({preventScroll:true})}
function draw(){if(d.open&&list.contains(document.activeElement)&&document.activeElement.classList.contains('hd-route-input'))return;list.replaceChildren();const a=rows.filter(x=>!x.template&&x.date===selected).sort(deliverySort),done=a.filter(x=>x.status==='done').length;stats.replaceChildren();for(const [n,t,c] of [[a.length,'Leveranser','#fff'],[done,'Levert','#8ee3a8'],[a.length-done,'Gjenstår','#ffad50']]){const tile=el('div');tile.style.cssText='background:#34363a;border-radius:10px;padding:10px 2px;text-align:center';const num=el('div',n);num.style.cssText='font-size:26px;font-weight:700;color:'+c;const label=el('div',t);label.style.cssText='font-size:12px;color:#bbb';tile.append(num,label);stats.append(tile)}if(a.length===done){const empty=el('p',done?'Alle dagens leveranser er utført.':'Ingen leveringer denne dagen.');empty.style.color='#fff';list.append(empty)}if(a.length!==done)list.append(routeHeader());for(const x of a.filter(x=>x.status!=='done'))list.append(editableDeliveryRow(x));updateDailySave();if(history.open)drawHistory()}

function deliveryCard(x){const card=button('',()=>deliveryDetail(x.key));card.style.cssText='display:flex;align-items:center;gap:12px;width:100%;box-sizing:border-box;background:#303236;border:0;border-radius:12px;padding:14px 10px;margin:8px 0;text-align:left;color:white';const time=el('span');time.style.cssText='color:#ffad50;min-width:58px;max-width:105px;overflow-wrap:anywhere;text-align:center;flex-shrink:0';const n=routeNumber(x);const actual=actualTime(x);if(n!==null&&x.status!=='done'){const nr=el('strong','Nr. '+n);nr.style.cssText='display:block;font-size:18px';time.append(nr)}const clock=el('span',x.status==='done'?(actual||'—'):(x.time||'—'));clock.style.cssText='display:block;font-size:'+(n!==null&&x.status!=='done'?'13px':'15px')+';max-width:100px;white-space:normal';time.append(clock);if(x.status==='done'){const label=el('small','Levert');label.style.cssText='display:block;color:#8ee3a8;font-size:12px';time.prepend(label)}const body=el('span');body.style.cssText='flex:1;min-width:0;overflow-wrap:anywhere';const name=el('strong',(x.status==='done'?'✓ ':x.status==='failed'?'! ':'')+x.name);name.style.cssText='display:block;color:'+(x.status==='done'?'#8ee3a8':'#fff');const place=el('span',String(x.address||'').match(/\b\d{4}\s+(.+)$/)?.[1]||x.address);place.style.cssText='display:block;color:#bbb;font-size:13px;margin-top:4px';body.append(name,place);card.append(time,body,el('span','›'));return card}
function deliveryDetail(key){const v=el('dialog');v.classList.add('hd-delivery-screen','hd-delivery-layout','hd-delivery-detail');const fromList=d.open;v.style.cssText=d.style.cssText;v.style.boxSizing='border-box';document.body.append(v);v.onclose=()=>{window.__hdDeliveryWake=false;document.dispatchEvent(new Event('hdWakeChange'));v.remove()};const latest=()=>{if(account()!==owner)throw Error('Logg inn på nytt.');const x=rows.find(y=>y.key===key);if(!x)throw Error('Leveransen finnes ikke lenger');return x};function render(){const x=latest();v.replaceChildren();const content=el('div');content.className='hd-delivery-scroll hd-delivery-detail-content';const footer=el('div');footer.className='hd-delivery-footer';v.append(content,footer);const label=el('small','Leveringsdetaljer');label.style.color='#bbb';const h=el('h2',x.name);h.style.color='#ffad50';h.tabIndex=-1;h.setAttribute('autofocus','');const address=el('p',x.address);address.style.color='#fff';const time=el('p','◷ Ønsket levering '+(x.time||'ikke angitt'));time.style.color='#fff';content.append(label,h,address,time);if(routeNumber(x)!==null)content.append(el('p','Leveringsrekkefølge: '+routeNumber(x)));if(x.status==='done'){const actual=actualTime(x,true);const delivered=el('p',actual?'✓ Levert '+actual:'✓ Levert – klokkeslett ikke registrert');delivered.style.cssText='color:#8ee3a8;font-weight:700';content.append(delivered)}const map=el('div');map.style.cssText='background:#303236;border-radius:12px;padding:14px;text-align:center;color:#fff';const mapLabel=el('strong','Kart over leveringssted');map.append(mapLabel);const frame=el('iframe');frame.title='Kart over leveringssted';frame.style.cssText='width:100%;height:180px;border:0;border-radius:8px;margin-top:8px;display:none';const msg=el('p','Henter kart …');msg.style.color='#bbb';map.append(frame,msg);content.append(map);fetch('https://ws.geonorge.no/adresser/v1/sok?sok='+encodeURIComponent(x.address)+'&treffPerSide=1').then(r=>{if(!r.ok)throw Error();return r.json()}).then(data=>{if(!v.isConnected||!frame.isConnected)return;const p=data.adresser?.[0]?.representasjonspunkt;if(!p||!Number.isFinite(p.lat)||!Number.isFinite(p.lon))throw Error();const lat=p.lat,lon=p.lon;frame.src='https://www.openstreetmap.org/export/embed.html?bbox='+encodeURIComponent([lon-.008,lat-.004,lon+.008,lat+.004].join(','))+'&layer=mapnik&marker='+encodeURIComponent(lat+','+lon);frame.style.display='block';msg.remove()}).catch(()=>{msg.textContent='Kart ikke tilgjengelig. Bruk navigasjon.'});const nav=button('➤ Start navigasjon – Google Maps',()=>window.open('https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(x.address)+'&travelmode=driving&dir_action=navigate','_blank','noopener'),'primary');content.append(nav);const phone=button('Ring mottaker',()=>{location.href='tel:'+x.phone.replace(/[^\d+]/g,'')});phone.disabled=!x.phone;content.append(phone);const input=el('input');input.type='file';input.accept='image/*';input.setAttribute('capture','environment');input.style.setProperty('display','none','important');input.onchange=async()=>{try{const file=input.files[0];if(!file)return;const img=await createImageBitmap(file),c=el('canvas'),scale=Math.min(1,1600/Math.max(img.width,img.height));c.width=Math.round(img.width*scale);c.height=Math.round(img.height*scale);c.getContext('2d').drawImage(img,0,0,c.width,c.height);img.close();const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.8));if(!blob)throw Error('Bildet kunne ikke lagres');const y=latest();await put({...y,photos:[...(y.photos||[]),blob]});render();const notice=el('p','✓ Bilde lagret');notice.style.color='#8ee3a8';content.prepend(notice);content.scrollTop=0;confirmBtn?.focus({preventScroll:true})}catch(e){alert(e.message)}};content.append(input,button('Ta bilde av leveransen',()=>input.click()));content.append(button('Vis lagrede bilder ('+(x.photos||[]).length+')',()=>{const g=el('dialog');g.style.cssText=d.style.cssText;for(const p of latest().photos||[]){const im=el('img');im.src=URL.createObjectURL(p);im.style.width='100%';g.append(im)}g.append(button('Lukk',()=>g.close()));g.onclose=()=>{for(const im of g.querySelectorAll('img'))URL.revokeObjectURL(im.src);g.remove()};document.body.append(g);g.showModal()}));const note=[x.order,x.goods,x.note,x.completed&&x.status==='failed'?'Avvik registrert '+new Date(x.completed).toLocaleString('nb-NO'):''].filter(Boolean).join(' · ');if(note){const p=el('p',note);p.style.color='#fff';content.append(p)}const actions=el('div');actions.style.cssText='display:grid;grid-template-columns:1fr 1fr;gap:8px';const remove=button('Slett',async()=>{if(confirm('Slette denne leveringen og bildene?')){const y=latest();await saveDelivery(y,true);v.close()}});remove.style.background='#873b35';actions.append(button('Rediger',()=>{v.close();form(latest())}),remove);content.append(actions);const confirmBtn=button(x.status==='done'?'Åpne levering igjen':'✓ Bekreft levert',async()=>{const y=latest();confirmBtn.disabled=true;try{await put({...y,status:y.status==='done'?'pending':'done',completed:y.status==='done'?null:Date.now()});v.close();if(fromList){draw();if(!d.open)d.showModal();heading.focus({preventScroll:true})}}finally{confirmBtn.disabled=false}},'primary');confirmBtn.style.cssText='background:#287b43;color:white;border:0;padding:15px';footer.append(confirmBtn);if(x.status!=='done')footer.append(button('Kunne ikke levere',async()=>{const y=latest(),note=prompt('Årsak / merknad',y.note||'');if(note!==null){await put({...y,status:'failed',note,completed:Date.now()});v.close()}}));footer.append(button('Tilbake til leveranselisten',()=>v.close()))}render();v.showModal();v.querySelector('h2')?.focus({preventScroll:true});if(fromList){window.__hdDeliveryWake=true;document.dispatchEvent(new Event('hdWakeChange'))}}
const customerKey=x=>JSON.stringify([String(x.name||'').trim().toLowerCase(),String(x.address||'').trim().toLowerCase()]);const isFav=x=>x.favorite!==false;
const customerCollator=new Intl.Collator('nb-NO',{sensitivity:'base',numeric:true});
const customerSort=(a,b)=>customerCollator.compare(String(a.name||'').trim(),String(b.name||'').trim())||customerCollator.compare(String(a.address||''),String(b.address||''));
const matchCustomer=(x,query)=>{const normalize=v=>String(v||'').normalize('NFC').toLocaleLowerCase('nb-NO').trim();const haystack=normalize(x.name+' '+x.address);return normalize(query).split(/\s+/).filter(Boolean).every(term=>haystack.includes(term))};
function bulk(initial=false){
 const v=el('dialog');v.classList.add('hd-delivery-screen','hd-delivery-layout','hd-route-screen','hd-route-bulk');v.style.cssText=f.style.cssText;
 const head=el('div');head.className='hd-delivery-head';
 const body=el('div');body.className='hd-delivery-scroll';
 const footer=el('div');footer.className='hd-delivery-footer hd-route-footer';v.append(head,body,footer);
 const target=selected;
 const dateLabel=el('p',new Date(target+'T12:00:00').toLocaleDateString('nb-NO',{weekday:'long',day:'numeric',month:'long',year:'numeric'}));dateLabel.className='hd-route-date';
 const bulkTitle=el('h2',initial?'Velg dagens leveringssteder':'Legg til leveringssteder');bulkTitle.className='hd-route-heading';bulkTitle.tabIndex=-1;bulkTitle.setAttribute('autofocus','');head.append(bulkTitle,dateLabel);
 const hint=el('small','Nummer først, deretter ønsket tid. Begge er valgfrie.');hint.className='hd-route-hint';head.append(hint);
 const picks=[],seen=new Set();const all=el('input');all.type='checkbox';all.className='hd-route-check';
 const filterLabel=el('label');filterLabel.append(all,document.createTextNode(' Vis alle kunder'));
 const count=el('span','0 valgt');count.className='hd-route-count';count.setAttribute('aria-live','polite');
 const toolbar=el('div');toolbar.className='hd-route-toolbar';toolbar.append(filterLabel,count);head.append(toolbar,routeHeader());
 const a=rows.filter(x=>x.template).sort(customerSort);
 const update=()=>{count.textContent=picks.filter(p=>p.check.checked).length+' valgt'};
 const filter=()=>{for(const p of picks)p.row.hidden=!all.checked&&!isFav(p.x)&&!p.check.checked};
 for(const x of a){
  const key=JSON.stringify([x.name.trim().toLowerCase(),x.address.trim().toLowerCase()]);if(seen.has(key))continue;seen.add(key);
  const exists=rows.some(y=>!y.template&&y.date===target&&y.name.trim().toLowerCase()===x.name.trim().toLowerCase()&&y.address.trim().toLowerCase()===x.address.trim().toLowerCase());
  const row=el('div');row.className='hd-route-row';const label=el('label');label.className='hd-route-customer';
  const check=el('input');check.type='checkbox';check.className='hd-route-check';
  label.append(check,routeCustomer(x,exists?'Har allerede levering i dag':''));
  const {time,timeControl,sequence}=routeInputs(x);time.disabled=true;sequence.disabled=true;
  check.onchange=()=>{time.disabled=sequence.disabled=!check.checked;update();filter()};
  row.append(label,timeControl,sequence);body.append(row);picks.push({x,check,time,sequence,exists,row});
 }
 all.onchange=filter;filter();
 if(!picks.length)body.append(el('p','Ingen kunder ennå. Opprett kunder i kunderegisteret.'));
 const save=button(initial?'Lag dagens leveranseliste':'Legg til valgte leveranser',async()=>{
  const uid=owner;if(!uid||account()!==uid)throw Error('Logg inn på nytt.');
  const chosen=picks.filter(p=>p.check.checked);if(!chosen.length){alert('Velg minst én mottaker.');return}
  const numbered=chosen.map(p=>({...p,desired:timeText(p.time.value),number:sequenceValue(p.sequence)}));
  if(chosen.some(p=>p.exists)&&!confirm('Noen mottakere har allerede levering denne dagen. Vil du legge til en ny levering til disse også?'))return;
  save.disabled=true;try{await deliveryLocal(()=>req('readwrite',store=>{let last;for(const {x,desired,number} of numbered){const id=crypto.randomUUID();if(owner!==uid||account()!==uid)throw Error('Logg inn på nytt.');last=store.put(dirtyDelivery({id,key:uid+':'+id,owner:uid,name:x.name,address:x.address,phone:x.phone||'',goods:x.goods||'',order:'',date:target,time:desired,sequence:number,status:'pending',photos:[]}))}return last}));await load();startDeliverySync();v.close()}finally{save.disabled=false}
 },'primary');
 footer.append(save,button('Tilbake',()=>v.close()));v.onclose=()=>v.remove();document.body.append(v);v.showModal();bulkTitle.focus({preventScroll:true})
}

function favorites(context={view:'fav',query:''}){
 const v=el('dialog');v.hdCanCloseOnHome=()=>true;v.classList.add('hd-delivery-customers');v.setAttribute('aria-label','Kunder');
 const h=el('h2','Kunder');h.style.color='#ffad50';h.tabIndex=-1;h.setAttribute('autofocus','');
 const search=el('input');search.type='search';search.autocomplete='off';search.placeholder='Søk etter kunde eller poststed';search.setAttribute('aria-label','Søk etter kunde eller poststed');search.value=context.query||'';search.style.cssText='width:100%;min-width:0;box-sizing:border-box;background:#252628;color:white;border:1px solid #666;border-radius:12px;padding:12px;font-size:16px';
 const stats=el('div');stats.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;min-width:0';
 let only=context.view!=='all';
 const current=()=>({view:only?'fav':'all',query:search.value});
 const tabs=el('div');tabs.style.cssText='display:flex;gap:6px;padding:4px;border-radius:12px;background:#252628';
 const favBtn=button('★ Mine favoritter',()=>{only=true;render();list.scrollTop=0}),allBtn=button('Alle kunder',()=>{only=false;render();list.scrollTop=0});tabs.append(favBtn,allBtn);
 const list=el('div');list.className='hd-customer-list';list.tabIndex=0;
 list.setAttribute('aria-label','Kundeliste');
 const status=el('small');status.setAttribute('role','status');status.style.cssText='display:block;color:#bbb;font-size:12px;margin:0';
 function render(){
  list.replaceChildren();stats.replaceChildren();
  const a=rows.filter(x=>x.template).sort(customerSort);
  const favoritesCount=a.filter(isFav).length;
  for(const [n,t,c] of [[a.length,'Alle kunder','#fff'],[favoritesCount,'Mine favoritter','#f79428']]){
   const tile=el('div');tile.style.cssText='background:#34363a;border-radius:12px;text-align:center;padding:12px 5px;min-width:0';
   const num=el('div',n);num.style.cssText='font-size:27px;font-weight:700;color:'+c;
   const label=el('div',t);label.style.cssText='color:#bbb;font-size:12px;margin-top:5px';tile.append(num,label);stats.append(tile);
  }
  for(const [btn,active] of [[favBtn,only],[allBtn,!only]]){
   btn.style.cssText='flex:1;min-width:0;width:auto;min-height:44px;padding:8px 4px;margin:0;border:0;border-radius:9px;font-size:14px;background:'+(active?'#4a4c50':'transparent')+';color:'+(active?'#fff':'#bbb');
   btn.setAttribute('aria-pressed',String(active));
  }
  const matches=a.filter(x=>(!only||isFav(x))&&matchCustomer(x,search.value));
  status.textContent=matches.length+(matches.length===1?' kunde':' kunder')+(customerSyncLabel?' · '+customerSyncLabel:'');
  if(!matches.length){
   const empty=el('p',search.value.trim()?'Ingen kunder funnet.':!a.length?'Ingen kunder registrert. Trykk på Ny kunde.':'Ingen favoritter ennå. Velg Alle kunder og trykk på stjernen.');
   empty.style.cssText='color:#bbb;text-align:center;font-size:14px;padding:12px 7px;margin:0';list.append(empty);
  }
  for(const x of matches){
   const row=el('div');row.style.cssText='display:flex;align-items:center;gap:8px;padding:8px;background:#303236;border-radius:12px;margin:0 0 8px;min-width:0';
   const star=button(isFav(x)?'★':'☆',async()=>{star.disabled=true;try{const latest=rows.find(y=>y.key===x.key&&y.template);if(!latest)throw Error('Kunden finnes ikke lenger.');await put({...latest,favorite:!isFav(latest)});render()}finally{star.disabled=false}});
   star.style.cssText='width:44px;min-width:44px;min-height:44px;flex:0 0 44px;margin:0;padding:0;background:transparent;border:0;color:'+(isFav(x)?'#f79428':'#aaa')+';font-size:30px';
   star.setAttribute('aria-label',(isFav(x)?'Fjern favoritt: ':'Legg til favoritt: ')+x.name);star.setAttribute('aria-pressed',String(isFav(x)));
   const name=button('',()=>{const ctx=current();v.close();form(x,null,true,ctx)});
   name.style.cssText='display:flex;align-items:center;gap:8px;flex:1;min-width:0;min-height:44px;margin:0;text-align:left;white-space:normal;background:transparent;border:0;padding:4px;color:#fff';
   const body=el('span');body.style.cssText='flex:1;min-width:0;overflow-wrap:anywhere';
   const title=el('strong',x.name);title.style.cssText='display:block;font-size:16px;color:#fff';
   const address=String(x.address||'');const place=address.match(/\b\d{4}\s+(.+)$/)?.[1]||address.split(',').pop().trim();
   const sub=el('span',place);sub.style.cssText='display:block;color:#bbb;font-size:13px;margin-top:4px';
   body.append(title,sub);name.append(body,el('span','›'));row.append(star,name);list.append(row);
  }
 }
 search.oninput=()=>{render();list.scrollTop=0};
 const actions=el('div');actions.className='hd-customer-actions';actions.append(button('＋ Ny kunde',()=>{const ctx=current();v.close();form(null,null,true,ctx)},'primary'),button('Tilbake',()=>v.close()));
 v.append(h,stats,tabs,search,status,list,actions);
 const viewRefresh=()=>{if(v.open){const top=list.scrollTop;render();list.scrollTop=top}};
 const statusRefresh=()=>{if(v.open){const count=rows.filter(x=>x.template&&(!only||isFav(x))&&matchCustomer(x,search.value)).length;status.textContent=count+(count===1?' kunde':' kunder')+(customerSyncLabel?' · '+customerSyncLabel:'')}};
 customerViewRefresh=viewRefresh;customerStatusRefresh=statusRefresh;
 v.onclose=()=>{if(customerViewRefresh===viewRefresh){customerViewRefresh=null;customerStatusRefresh=null}v.remove()};document.body.append(v);render();v.showModal();h.focus({preventScroll:true});
}
function recipientSearch(fields){const i=fields.name,out=el('div');out.style.cssText='display:grid;gap:5px;margin:5px 0';i.closest('label').after(out);let timer,seq=0,controller;i.autocomplete='off';i.addEventListener('input',()=>{clearTimeout(timer);controller?.abort();const n=++seq,q=i.value.trim();out.replaceChildren();if(q.length<3)return;const add=(name,address,phone,tag)=>{out.append(button(name+(address?' – '+address:'')+' ('+tag+')',()=>{i.value=name;if(address)fields.address.value=address;if(phone)fields.phone.value=phone;seq++;controller?.abort();out.replaceChildren()}))};const seen=new Set();for(const x of rows.filter(x=>x.name?.toLocaleLowerCase('nb-NO').includes(q.toLocaleLowerCase('nb-NO')))){const key=x.name+'|'+x.address;if(seen.has(key))continue;seen.add(key);add(x.name,x.address,x.phone,x.template?(isFav(x)?'Favoritt':'Kunde'):'Tidligere levering');if(seen.size>=5)break}timer=setTimeout(async()=>{controller=new AbortController();try{const url='https://data.brreg.no/enhetsregisteret/api/underenheter?navn='+encodeURIComponent(q)+'&size=8';const res=await fetch(url,{signal:controller.signal});if(!res.ok)throw Error('Søk utilgjengelig');const data=await res.json();if(n!==seq||!f.open)return;for(const a of data._embedded?.underenheter||[]){const p=a.beliggenhetsadresse;if(!p?.adresse?.length)continue;const address=[p.adresse.join(' '),[p.postnummer,p.poststed].filter(Boolean).join(' ')].filter(Boolean).join(', ');const key=a.navn+'|'+address;if(seen.has(key))continue;seen.add(key);add(a.navn,address,a.telefon||a.mobil||'','Brønnøysund')}if(!out.children.length)out.append(el('small','Ingen treff. Skriv mottaker og adresse manuelt.'))}catch(e){if(n===seq&&e.name!=='AbortError')out.append(el('small','Bedriftssøk utilgjengelig. Du kan registrere manuelt.'))}},450)})}

function addressSearch(i,l){const out=el('div');out.style.cssText='display:grid;gap:5px;margin:5px 0';l.after(out);let timer,seq=0,controller;i.autocomplete='off';i.addEventListener('input',()=>{clearTimeout(timer);controller?.abort();const n=++seq,q=i.value.trim();out.replaceChildren();if(q.length<3)return;timer=setTimeout(async()=>{controller=new AbortController();try{const res=await fetch('https://ws.geonorge.no/adresser/v1/sok?sok='+encodeURIComponent(q)+'&treffPerSide=6',{signal:controller.signal});if(!res.ok)throw Error('Søk utilgjengelig');const data=await res.json();if(n!==seq||!f.open)return;out.replaceChildren();for(const a of data.adresser||[]){const address=[a.adressetekst,[a.postnummer,a.poststed].filter(Boolean).join(' ')].filter(Boolean).join(', ');out.append(button(address,()=>{i.value=address;seq++;out.replaceChildren()}))}if(!out.children.length)out.append(el('small','Ingen treff. Du kan skrive adressen manuelt.'))}catch(e){if(n===seq&&e.name!=='AbortError')out.replaceChildren(el('small','Adressesøk utilgjengelig. Skriv adressen manuelt.'))}},400)})}


function deliveryPdf(items,month){
 const objects=['',''],add=x=>(objects.push(x),objects.length),font=add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'),bold=add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'),pages=[];
 let stream='',y=0,last='';
 const clean=x=>String(x??'').replace(/[–—]/g,'-').replace(/[’‘]/g,"'").replace(/[“”]/g,'"');
 const hex=x=>Array.from(clean(x),c=>(c.charCodeAt(0)<=255?c.charCodeAt(0):63).toString(16).padStart(2,'0')).join('');
 function text(x,at,yy,size=9.5,b=false){stream+='0.12 0.13 0.14 rg BT /'+(b?'F2':'F1')+' '+size+' Tf 1 0 0 1 '+at+' '+yy+' Tm <'+hex(x)+'> Tj ET\n'}
 function rule(yy){stream+='0.83 0.85 0.87 RG 0.4 w 34 '+yy+' m 561 '+yy+' l S\n'}
 // Conservative Helvetica widths keep even long customer names within their column.
 function width(x,size,b=false){let w=0;for(const c of clean(x)){w+=/[ilI1.,:;!|']/u.test(c)?.37:/[MW@%ÆŒ]/u.test(c)?1:/[mwQOG&Ø]/u.test(c)?.86:/[A-Z]/u.test(c)?.77:/[a-z0-9æøåäöüéè]/u.test(c)?.65:c===' '?.32:1}return w*size*(b?1.06:1)}
 function wrap(x,max,size=9.5,b=false){const out=[];for(const raw of clean(x).split(/\r?\n/)){let rest=raw.trim();while(rest){let n=0;while(n<rest.length&&width(rest.slice(0,n+1),size,b)<=max)n++;if(n===rest.length){out.push(rest);break}const space=rest.lastIndexOf(' ',n);if(space>0)n=space;n=Math.max(1,n);out.push(rest.slice(0,n));rest=rest.slice(n).trimStart()}}return out}
 function finish(){if(!stream)return;rule(34);text('Fakturavedlegg - ikke en faktura',34,21,8);text('Side '+(pages.length+1),510,21,8);const st=add('<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream');pages.push(add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 '+font+' 0 R /F2 '+bold+' 0 R >> >> /Contents '+st+' 0 R >>'));stream=''}
 function page(){finish();text('Helgesen Drift',34,808,17,true);text('Leveringsrapport - '+month,34,788,13,true);text('Leveranser: '+items.length+'  |  Levert: '+items.filter(x=>x.status==='done').length,34,770,10);rule(762);text('Nr. / ønsket tid',34,748,9,true);text('Mottaker / adresse / leveringsinfo',118,748,9,true);text('Faktisk levert / status',442,748,9,true);rule(741);y=727;last=''}
 function group(date){text(date?date.split('-').reverse().join('.'):'Uten dato',34,y,10,true);y-=15;last=date}
 page();
 for(const x of items){
  const n=routeNumber(x),actual=actualTime(x);
  const planned=[...(n!==null?wrap('Nr. '+n,78,9.5,true).map(t=>({t,b:true})):[]),{t:x.time||'-'}];
  const detail=[...wrap(x.name||'Ukjent mottaker',315,9.5,true).map(t=>({t,b:true})),...wrap(x.address,315).map(t=>({t})),...wrap([x.order&&'Ordre: '+x.order,x.goods&&'Varer: '+x.goods,x.note&&'Merknad: '+x.note].filter(Boolean).join('  |  '),315).map(t=>({t}))];
  const status=x.status==='done'?(actual?['Levert',actual.includes('kl.')?actual:'kl. '+actual]:['Levert','Tid ikke registrert']):x.status==='failed'?['Ikke levert',...(x.completed&&Number.isFinite(new Date(x.completed).getTime())?[new Date(x.completed).toLocaleDateString('nb-NO')+' '+new Date(x.completed).toLocaleTimeString('nb-NO',{hour:'2-digit',minute:'2-digit'})]:[])]:['Gjenstår'];
  const result=status.flatMap((t,i)=>wrap(t,116,9.5,i===0).map(t=>({t,b:i===0})));
  const total=Math.max(1,planned.length,detail.length,result.length);
  let offset=0;
  while(offset<total){
   const needsGroup=last!==x.date;
   const available=Math.floor((y-(needsGroup?15:0)-52)/12)+1;
   const remaining=total-offset;
   // Keep ordinary rows together and start new dates with their first delivery.
   if(available<Math.min(remaining,3)||(remaining>available&&remaining<=54)){page();continue}
   if(needsGroup)group(x.date);
   const count=Math.min(remaining,Math.floor((y-52)/12)+1);
   for(let i=0;i<count;i++){
    const j=offset+i;for(const [lines,at] of [[planned,34],[detail,118],[result,442]]){const item=lines[j];if(item)text(item.t,at,y-i*12,9.5,!!item.b)}
   }
   y-=count*12;rule(y+4);y-=5;offset+=count;
   if(offset<total)page();
  }
 }
 finish();objects[0]='<< /Type /Catalog /Pages 2 0 R >>';objects[1]='<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map(n=>n+' 0 R').join(' ')+'] >>';
 let pdf='%PDF-1.4\n',offsets=[0];for(let i=0;i<objects.length;i++){offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n'}const start=pdf.length;pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF';return new File([pdf],'Helgesen-Drift-leveranser-'+month+'.pdf',{type:'application/pdf'})
}
function reportItems(month){return rows.filter(x=>!x.template&&x.date?.startsWith(month+'-')).sort((a,b)=>a.date.localeCompare(b.date)||deliverySort(a,b))}
function downloadDeliveryReport(file){
 const url=URL.createObjectURL(file),a=el('a');
 a.href=url;a.download=file.name;a.style.display='none';document.body.append(a);
 try{a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),120000)}
}
function monthly(){
 const v=el('dialog');v.hdCanCloseOnHome=()=>true;v.classList.add('hd-delivery-screen','hd-delivery-layout','hd-delivery-report');v.style.cssText=d.style.cssText;
 const head=el('div');head.className='hd-delivery-head';
 const h=el('h2','Månedsrapport – varelevering');h.style.cssText='color:#ffad50;margin:0 0 10px';h.tabIndex=-1;h.setAttribute('autofocus','');
 head.append(h,deliveryStatusLine());
 const body=el('div');body.className='hd-delivery-scroll';body.style.cssText='display:flex;flex-direction:column;gap:12px;min-width:0';
 const monthLabel=el('label','Velg måned');monthLabel.style.cssText='display:block;color:#fff;font-size:14px;font-weight:600';
 const m=el('input');m.type='month';m.value=day().slice(0,7);m.placeholder='ÅÅÅÅ-MM';m.setAttribute('aria-label','Velg måned for leveringsrapport');m.style.cssText='display:block;width:100%;box-sizing:border-box;background:#34363a;color:#fff;color-scheme:dark;min-height:44px;font-size:16px;margin-top:6px';
 monthLabel.append(m);
 const summary=el('p');summary.style.cssText='color:#fff;background:#34363a;border-radius:10px;padding:12px;margin:0;font-size:15px;font-weight:600';summary.setAttribute('role','status');
 const info=el('p','Last ned PDF-filen og legg den ved EHF-fakturaen i Tripletex.');info.style.cssText='margin:0;color:#d5d5d5;font-size:14px;line-height:1.45';
 const get=()=>{if(!owner||account()!==owner)throw Error('Logg inn på nytt.');if(!/^\d{4}-\d{2}$/.test(m.value))throw Error('Velg en måned.');const a=reportItems(m.value);if(!a.length)throw Error('Ingen leveranser i valgt måned på denne enheten.');return deliveryPdf(a,m.value)};
 const status=el('p');status.setAttribute('role','status');status.style.cssText='margin:0;color:#bce6c6;font-size:13px;line-height:1.45;overflow-wrap:anywhere';
 const mailLink=el('a','Åpne iCloud Mail');mailLink.href='https://www.icloud.com/mail/';mailLink.target='_blank';mailLink.rel='noopener noreferrer';mailLink.style.cssText='color:#ffad50;font-size:14px;display:block;text-decoration:underline';mailLink.hidden=true;mailLink.style.display='none';
 const mobileApple=/iPhone|iPad|iPod/i.test(navigator.userAgent||'')||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const notice=file=>{status.textContent='PDF-fil: '+file.name+'. Finn den i nedlastinger, eller velg hvor den skal lagres hvis enheten spør.'};
 const save=button('Last ned fakturavedlegg (PDF)',()=>{const file=get();downloadDeliveryReport(file);notice(file);mailLink.hidden=true;mailLink.style.display='none'},'primary');
 const email=button(mobileApple?'Del PDF til Mail / Filer':'Last ned og åpne iCloud Mail',async()=>{
  const file=get();
  // On iPhone/iPad the system share sheet can hand the actual PDF to Apple Mail or Files.
  // On a computer, skip the system sharing menu and download the attachment directly.
  if(mobileApple&&typeof navigator.share==='function'&&navigator.canShare?.({files:[file]})){
   try{await navigator.share({files:[file],title:'Leveringsrapport '+m.value});return}catch(e){if(e.name==='AbortError')return}
  }
  downloadDeliveryReport(file);
  status.textContent='PDF-fil: '+file.name+'. Legg den ved meldingen i iCloud Mail.';
  mailLink.hidden=false;mailLink.style.display='block';
  try{window.open(mailLink.href,'_blank','noopener,noreferrer')}catch{}
 });
 for(const b of [save,email]){b.style.cssText='width:100%;min-height:44px;margin:0;white-space:normal;overflow-wrap:anywhere'}
 function refresh(reset=true){const a=reportItems(m.value);const completed=a.filter(x=>x.status==='done').length;
  summary.textContent=a.length?a.length+' leveranser · '+completed+' levert':'Ingen leveranser i valgt måned på denne enheten.';
  const available=!!owner&&account()===owner&&/^\d{4}-\d{2}$/.test(m.value)&&a.length>0;
  save.disabled=email.disabled=!available;if(reset){status.textContent='';mailLink.hidden=true;mailLink.style.display='none';}
 }
 m.addEventListener('change',refresh);m.addEventListener('input',refresh);
 body.append(monthLabel,summary,save,info,email,status,mailLink);
 const footer=el('div');footer.className='hd-delivery-footer';footer.append(button('Tilbake',()=>v.close()));
 v.append(head,body,footer);refresh();const syncRefresh=()=>{if(v.open)refresh(false)};deliveryReportRefresh=syncRefresh;v.onclose=()=>{if(deliveryReportRefresh===syncRefresh)deliveryReportRefresh=null;v.remove()};document.body.append(v);v.showModal();h.focus({preventScroll:true})
}

const history=el('dialog');history.hdCanCloseOnHome=()=>true;history.classList.add('hd-delivery-screen','hd-delivery-layout');history.style.cssText=d.style.cssText;const historyTitle=el('h2','Leveringshistorikk');historyTitle.style.color='#ffad50';historyTitle.tabIndex=-1;historyTitle.setAttribute('autofocus','');const historyHead=el('div');historyHead.className='hd-delivery-head';historyHead.append(historyTitle,deliveryStatusLine(),button('Månedsrapport (PDF)',()=>monthly(),'primary'));const historyList=el('div');historyList.className='hd-delivery-scroll';const historyFooter=el('div');historyFooter.className='hd-delivery-footer';historyFooter.append(button('Tilbake',()=>history.close()));history.append(historyHead,historyList,historyFooter);document.body.append(history);
function drawHistory(){const open=new Set([...historyList.querySelectorAll('details[data-date][open]')].map(e=>e.dataset.date));historyList.replaceChildren();const groups=new Map();for(const x of rows.filter(x=>!x.template&&x.status==='done').sort((a,b)=>b.date.localeCompare(a.date)||deliverySort(a,b))){if(!groups.has(x.date))groups.set(x.date,[]);groups.get(x.date).push(x)}if(!groups.size){const p=el('p','Ingen utførte leveranser ennå.');p.style.color='#fff';historyList.append(p)}for(const [date,items] of groups){const group=el('details');group.dataset.date=date;group.open=open.has(date);group.style.cssText='border:1px solid #508361;border-radius:12px;padding:10px;margin:12px 0;color:#8ee3a8';group.append(el('summary',date.split('-').reverse().join('.')+' · '+items.length+' utført'));for(const x of items)group.append(deliveryCard(x));historyList.append(group)}}
const menu=el('dialog');menu.hdCanCloseOnHome=()=>true;
menu.classList.add('hd-delivery-screen','hd-delivery-layout','hd-delivery-menu');
menu.style.cssText=d.style.cssText;menu.setAttribute('aria-labelledby','hdDeliveryMenuTitle');
const menuTitle=el('h2','Varelevering');menuTitle.id='hdDeliveryMenuTitle';menuTitle.style.color='#ffad50';menuTitle.tabIndex=-1;menuTitle.setAttribute('autofocus','');
const menuHead=el('div');menuHead.className='hd-delivery-head';menuHead.append(menuTitle,deliveryStatusLine());
const menuOptions=el('div');menuOptions.className='hd-delivery-scroll hd-delivery-menu-options';
menuOptions.append(button('Planlegg leveranser',()=>{menu.close();d.showModal();bulk(true)},'primary'),button('Dagens leveranseliste',()=>{selected=day();date.value=selected;heading.textContent='Dagens leveranseliste';draw();list.scrollTop=0;menu.close();d.showModal();heading.focus({preventScroll:true})},'primary'),button('Kunder',()=>favorites()),button('Leveringshistorikk',()=>{drawHistory();historyList.scrollTop=0;history.showModal();historyTitle.focus({preventScroll:true})}),button('Månedsrapport (PDF)',()=>monthly()));
const menuFooter=el('div');menuFooter.className='hd-delivery-footer';menuFooter.append(button('Tilbake',()=>menu.close()));
menu.append(menuHead,menuOptions,menuFooter);document.body.append(menu);
function showDeliveryMenu(){if(!menu.open)menu.showModal();menuOptions.scrollTop=0;menuTitle.focus({preventScroll:true})}
const b=q('hdDeliveryOpen');b.onclick=async()=>{try{const nextOwner=account();if(nextOwner!==owner){stopCustomerSync();stopDeliverySync();dailyDrafts.clear();rows=[];}owner=nextOwner;if(!owner){alert('Logg inn under Data før du bruker varelevering.');return}db ||= await openDB();selected=day();date.value=selected;await load();startCustomerSync();startDeliverySync();heading.textContent='Dagens leveranseliste';showDeliveryMenu()}catch(e){alert(e.message)}};
// Felles sikkerhetskopi: bildebevis lagres lokalt, separat fra Firebase-postene.
window.__hdBackupDelivery={
 read:async uid=>deliveryLocal(async()=>{if(account()!==uid)throw Error('Logg inn på nytt.');db ||= await openDB();return req('readonly',s=>s.getAll()).then(all=>all.filter(x=>x.owner===uid))}),
 restorePhotos:async(uid,id,cloudData,photos,expected,compare)=>deliveryLocal(async()=>{if(account()!==uid)throw Error('Logg inn på nytt.');db ||= await openDB();const key=uid+':'+id,current=await req('readonly',s=>s.get(key));if(current?._deliverySync==='dirty'||current?._deliveryDeleted)throw Error('Leveringen har ulagrede synkroniseringsendringer.');if(!await compare(current?.photos||[],expected))throw Error('Bildene er endret siden sikkerhetskopien ble forhåndsvist.');if(account()!==uid)throw Error('Logg inn på nytt.');await req('readwrite',s=>s.put({...cloudData,id,key,owner:uid,photos,_deliverySync:'clean'}));if(owner===uid)await load()})
};
// Retry while visible after temporary listener errors.
setInterval(()=>{if(owner&&account()===owner&&!document.hidden)startDeliverySync()},30000);
})();
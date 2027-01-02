/* Helgesen Drift 0.4 – opt-in Firestore sync. Local IndexedDB remains the source when offline.
   Firestore path: users/{auth.uid}/records/{kind}_{id}; tombstones preserve deletions.
   A separate active clock is intentionally local to each device. */
(function(){
'use strict';
const TYPES=['clients','entries','trips','projects','products','snowGroups'];
const q=id=>document.getElementById(id);
const clone=x=>JSON.parse(JSON.stringify(x));
let auth=null, store=null, unsubscribe=null, running=false, baseline={}, initialized=false, syncBusy=false, connectBusy=false, generation=0;
let remoteQueue=Promise.resolve();
let pendingReconnect=false;
const configKey='helgesen-firebase-config-v04';
const defaultConfig={"apiKey":"AIzaSyDHlGdCrTCEYZKg9Q9lh43lhRaORlHCktA","authDomain":"helgesen-drift.firebaseapp.com","projectId":"helgesen-drift","storageBucket":"helgesen-drift.firebasestorage.app","messagingSenderId":"899809400428","appId":"1:899809400428:web:89c91255e773348bf56a49"};
function status(message){const el=q('syncStatus');if(el)el.textContent=message;}
function snapshot(){const obj={};for(const kind of TYPES){obj[kind]={};for(const item of state[kind]||[])obj[kind][item.id]=JSON.stringify(item)}return obj;}
function ensure(){state.syncOutbox ||= {};}
function recordKey(kind,id){return kind+'_'+id;}
function same(a,b){return JSON.stringify(a)===JSON.stringify(b);}
function validCloudRecord(doc){const item=doc.data();return item&&TYPES.includes(item.kind)&&typeof item.id==='string'&&item.id.length>0&&doc.id===recordKey(item.kind,item.id)&&(item.deleted===true||(item.value&&typeof item.value==='object'&&!Array.isArray(item.value)&&item.value.id===item.id));}
function localStamp(){return new Date().toISOString().replace(/[:.]/g,'-');}
function updateOutbox(before,after){ensure();for(const kind of TYPES){const old=before[kind]||{},now=after[kind]||{};for(const id of new Set([...Object.keys(old),...Object.keys(now)])){
  if(old[id]===now[id])continue;
  const key=recordKey(kind,id);
  state.syncOutbox[key]={kind,id,deleted:!(id in now),value:id in now?JSON.parse(now[id]):null,updatedAt:Date.now()};
}}}
function wrapSave(){if(initialized)return;const original=save;window.__helgesenSaveRaw=original;save=async function(){const after=snapshot();updateOutbox(baseline,after);await original();baseline=after;if(running)void flush()};baseline=snapshot();initialized=true;}
async function persistRemote(){await window.__helgesenSaveRaw();baseline=snapshot();render();}
function showAccount(){q('syncLogin').hidden=!!auth?.currentUser;q('syncLoggedIn').hidden=!auth?.currentUser;q('syncEmailDisplay').textContent=auth?.currentUser?.email||'';const importer=q('importJson');if(importer){importer.disabled=!!auth?.currentUser;importer.title=auth?.currentUser?'Logg ut før gjenoppretting. Ta ny sikkerhetskopi først.':'';}}
function cleanConfig(input){let config;try{config=JSON.parse(input)}catch{throw Error('Konfigurasjonen må være gyldig JSON.')}for(const key of ['apiKey','authDomain','projectId','appId'])if(typeof config[key]!=='string'||!config[key])throw Error('Mangler '+key+' i Firebase-oppsettet.');if(config.projectId!=='helgesen-drift')throw Error('Feil Firebase-prosjekt. Forventet helgesen-drift.');return config;}
function initializeFirebase(config){if(!window.firebase?.apps)throw Error('Firebase-biblioteket kunne ikke lastes. Kontroller internett.');const existing=firebase.apps.find(a=>a.name==='helgesen-drift-v04');if(existing){if(existing.options.projectId!==config.projectId||existing.options.appId!==config.appId)throw Error('Firebase-oppsettet er endret. Last inn appen på nytt.');return;}const app=firebase.initializeApp(config,'helgesen-drift-v04');auth=app.auth();store=app.firestore();auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(()=>{});auth.onAuthStateChanged(async user=>{showAccount();if(unsubscribe){unsubscribe();unsubscribe=null}generation++;running=false;if(connectBusy)pendingReconnect=true;if(user){status('Kobler til og sammenligner registreringer…');try{await connect()}catch(e){status('Synkronisering ikke klar: '+e.message)}}else status('Ikke innlogget. Registreringer lagres bare på denne enheten.')});}
async function applyRemote(docs,token){ensure();let changed=false;for(const doc of docs){if(token!==generation)return;if(!validCloudRecord(doc))continue;const item=doc.data(),kind=item.kind,id=item.id;const key=recordKey(kind,id);if(state.syncOutbox[key])continue;const list=state[kind],index=list.findIndex(x=>x.id===id);if(item.deleted){if(index!==-1){list.splice(index,1);changed=true}}else if(item.value&&typeof item.value==='object'&&item.value.id===id){if(index===-1){list.push(clone(item.value));changed=true}else if(JSON.stringify(list[index])!==JSON.stringify(item.value)){list[index]=clone(item.value);changed=true}}}if(changed&&token===generation)await persistRemote();}
function queueRemote(docs, token){remoteQueue=remoteQueue.catch(()=>{}).then(async()=>{if(token!==generation)return;await applyRemote(docs,token)});return remoteQueue;}
async function connect(){
 if(connectBusy||!auth?.currentUser)return;
 connectBusy=true;const token=generation, uid=auth.currentUser.uid;
 try{
 const collection=store.collection('users').doc(uid).collection('records');
 // No local entry may be discarded merely because another device has uploaded it.
 // Unsynced changes already in the outbox always win. For a first-time connection,
 // same-ID conflicting records are preserved as separate local copies for review.
 ensure();if(state.syncAccount&&state.syncAccount!==uid)throw Error('Denne enheten er allerede knyttet til en annen konto. Logg inn med samme konto på begge enheter.');
 const firstTime=state.syncAccount!==uid;
 const initial=await collection.get({source:'server'});
 if(token!==generation||auth.currentUser?.uid!==uid)return;
 const validRemote=initial.docs.filter(validCloudRecord);
 const remoteKeys=new Set(validRemote.map(d=>d.id));
 if(firstTime){
   // Tombstones created before this device ever joined the account must not
   // delete unrelated records already present in the cloud.
   for(const [key,pending] of Object.entries(state.syncOutbox)){
     if(pending.deleted && remoteKeys.has(key))delete state.syncOutbox[key];
   }

   for(const doc of validRemote){const item=doc.data();
     const local=(state[item.kind]||[]).find(x=>x.id===item.id);
     const oldKey=recordKey(item.kind,item.id);
     // If the same record already exists in the cloud, a stale first-device
     // outbox entry must not replace the server version with older data.
     if(local&&!item.deleted&&same(local,item.value)){
       delete state.syncOutbox[oldKey];
       continue;
     }
     // A collision must never upload over the server copy on the first connection.
     // Move the local version to a fresh ID, including when it is already in the outbox.
     if(local&&(item.deleted||!same(local,item.value))){
       const oldKey=recordKey(item.kind,item.id);
       const copy=clone(local);copy.id=uidFn();
       while(state[item.kind].some(x=>x.id===copy.id)||remoteKeys.has(recordKey(item.kind,copy.id)))copy.id=uidFn();
       const index=state[item.kind].findIndex(x=>x.id===item.id);
       state[item.kind].splice(index,1,copy);
       delete state.syncOutbox[oldKey];
       state.syncOutbox[recordKey(item.kind,copy.id)]={kind:item.kind,id:copy.id,deleted:false,value:clone(copy),updatedAt:Date.now()};
     }
   }
   state.syncAccount=uid;
   await window.__helgesenSaveRaw();baseline=snapshot();
 }
 await queueRemote(validRemote,token);
 if(token!==generation)return;
 let needsSave=false;
 for(const kind of TYPES)for(const item of state[kind]||[]){const key=recordKey(kind,item.id);
   if(!remoteKeys.has(key)&&!state.syncOutbox[key]){
     state.syncOutbox[key]={kind,id:item.id,deleted:false,value:clone(item),updatedAt:Date.now()};needsSave=true;
   }
 }
 if(needsSave)await window.__helgesenSaveRaw();
 if(token!==generation)return;
 running=true;
 unsubscribe=collection.onSnapshot({includeMetadataChanges:true},async snap=>{
   if(token!==generation)return;
   try{if(snap.metadata?.fromCache){status('Frakoblet. Venter på serverbekreftelse før skydata brukes.');return;}await queueRemote(snap.docs,token);if(!syncBusy)status(Object.keys(state.syncOutbox||{}).length?'Tilkoblet. Noen endringer venter på overføring.':'Tilkoblet Firebase. Endringer synkroniseres automatisk.')}
   catch(e){status('Synkroniseringsfeil: '+e.message)}
 },e=>{running=false;if(unsubscribe){unsubscribe();unsubscribe=null;}status('Tilkoblingen ble avbrutt. Prøver automatisk igjen: '+e.message)});
 status('Tilkoblet. Overfører eventuelle lokale registreringer…');await flush();
 }finally{connectBusy=false;if(pendingReconnect){pendingReconnect=false;if(auth?.currentUser)void connect()}}
}
function uidFn(){return typeof uid==='function'?uid():String(Date.now())+'-'+Math.random()}
async function flush(){if(syncBusy||!running||!auth?.currentUser)return;syncBusy=true;try{const sessionUid=auth.currentUser.uid;const collection=store.collection('users').doc(sessionUid).collection('records');while(running&&auth?.currentUser?.uid===sessionUid){ensure();const items=Object.entries(state.syncOutbox).slice(0,100);if(!items.length)break;for(const [key,pending] of items){if(!running||auth?.currentUser?.uid!==sessionUid)break;const payload={kind:pending.kind,id:pending.id,deleted:pending.deleted,updatedAt:firebase.firestore.FieldValue.serverTimestamp()};if(!pending.deleted)payload.value=pending.value;await collection.doc(key).set(payload);if(state.syncOutbox[key]===pending){delete state.syncOutbox[key];await window.__helgesenSaveRaw()}}}if(auth?.currentUser?.uid===sessionUid&&running)status(Object.keys(state.syncOutbox||{}).length?'Tilkoblet. Endringer venter på overføring.':'Tilkoblet Firebase. Endringer synkroniseres automatisk.')}catch(e){status('Kun lagret lokalt. Synkronisering feilet: '+e.message)}finally{syncBusy=false;if(running&&Object.keys(state.syncOutbox||{}).length){setTimeout(()=>{if(running)void flush()},3000)}}}
async function setup(){window.__helgesenSyncLoggedIn=()=>!!auth?.currentUser;wrapSave();ensure();q('syncConfig').value=JSON.stringify(defaultConfig);q('syncSaveConfig').onclick=()=>{try{const config=cleanConfig(q('syncConfig').value.trim());localStorage.setItem(configKey,JSON.stringify(config));initializeFirebase(config);status('Firebase-oppsettet er lagret. Logg inn nedenfor.')}catch(e){status(e.message)}};
 q('syncLoginForm').onsubmit=async e=>{e.preventDefault();if(!auth)return status('Lagre Firebase-oppsettet først.');const email=q('syncEmail').value.trim(),password=q('syncPassword').value;try{await auth.signInWithEmailAndPassword(email,password);q('syncPassword').value=''}catch(e){status('Innlogging feilet: '+e.message)}};
 q('syncLogout').onclick=async()=>{if(auth)await auth.signOut()};q('syncNow').onclick=async()=>{if(!auth?.currentUser)return status('Logg inn først.');try{if(!running)await connect();else await flush()}catch(e){status('Synkronisering feilet: '+e.message)}};
 try{initializeFirebase(defaultConfig)}catch(e){status(e.message)}
 window.addEventListener('online',()=>{if(running)void flush();else if(auth?.currentUser)void connect()});document.addEventListener('visibilitychange',()=>{if(document.hidden)return;if(running)void flush();else if(auth?.currentUser)void connect()});setInterval(()=>{if(running)void flush();else if(auth?.currentUser&&!connectBusy)void connect()},30000);
}
window.addEventListener('load',()=>{const wait=async()=>{for(let i=0;i<100;i++){if(window.__helgesenDataReady===true&&typeof db!=='undefined'&&db){setup();return;}await new Promise(r=>setTimeout(r,100));}status('Lokal lagring kunne ikke åpnes.');};void wait();});
})();

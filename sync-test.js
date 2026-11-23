// Node-based offline smoke tests for the v0.4 sync engine (no live Firebase writes).
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const code=fs.readFileSync(__dirname+'/sync.js','utf8');
const TYPES=['clients','entries','trips','projects','products'];
const pause=()=>new Promise(r=>setTimeout(r,35));
async function scenario(label,local,cloud,expected,options={}){
 const ui=new Map();for(const id of ['syncStatus','syncLogin','syncLoggedIn','syncEmailDisplay','importJson','syncConfig','syncSaveConfig','syncLoginForm','syncEmail','syncPassword','syncLogout','syncNow'])ui.set(id,{hidden:false,disabled:false,value:'',textContent:'',title:'',onclick:null,onsubmit:null});
 const state={version:1,active:null,syncOutbox:structuredClone(options.outbox||{}),...Object.fromEntries(TYPES.map(k=>[k,local[k]||[]]))};
 const saved={};const storage={getItem:k=>saved[k]||null,setItem:(k,v)=>saved[k]=v};
 const db=new Map(Object.entries(cloud));const watchers=[];
 const docSnap=()=>[...db.entries()].map(([id,value])=>({id,data:()=>structuredClone(value)}));
 const notify=()=>{for(const cb of watchers)cb({docs:docSnap(),metadata:{fromCache:false}})};
 const collection={get:async()=>{if(options.offline)throw Error('Network unavailable');return {docs:docSnap()}},onSnapshot:cb=>{watchers.push(cb);queueMicrotask(notify);return()=>{const i=watchers.indexOf(cb);if(i>=0)watchers.splice(i,1)}},doc:key=>({set:async data=>{db.set(key,structuredClone({...data,updatedAt:0}));notify()}})};
 const auth={currentUser:null,setPersistence:async()=>{},onAuthStateChanged(cb){this.callback=cb},signInWithEmailAndPassword:async()=>{auth.currentUser={uid:'user1',email:'test@example.org'};await auth.callback(auth.currentUser)},signOut:async()=>{auth.currentUser=null;await auth.callback(null)}};
 const app={name:'helgesen-drift-v04',options:{projectId:'helgesen-drift',appId:'web'}};
 const firebase={apps:[],initializeApp:(config,name)=>{app.name=name;app.options=config;firebase.apps.push(app);return app},auth:{Auth:{Persistence:{LOCAL:'local'}}},firestore:{FieldValue:{serverTimestamp:()=>0}}};app.auth=()=>auth;app.firestore=()=>({collection:()=>({doc:()=>({collection:()=>collection})})});
 const listeners={};const ctx={state,db:true,save:async()=>{},render:()=>{},uid:()=>`new-${Math.random()}`,document:{getElementById:id=>ui.get(id),addEventListener:(name,cb)=>listeners[name]=cb,hidden:false},window:{addEventListener:(name,cb)=>listeners[name]=cb,firebase},localStorage:storage,firebase,console,Date,JSON,Math,Promise,setTimeout,clearTimeout,setInterval:()=>{},structuredClone};ctx.window.window=ctx.window;ctx.window.__helgesenDataReady=true;
 vm.createContext(ctx);vm.runInContext(code,ctx);
 listeners.load();await pause();
 ui.get('syncConfig').value=JSON.stringify({apiKey:'test',authDomain:'helgesen-drift.firebaseapp.com',projectId:'helgesen-drift',appId:'web'});
 ui.get('syncSaveConfig').onclick();await auth.signInWithEmailAndPassword();await pause();await pause();
 await expected({state,db,ui,auth,ctx,notify});console.log('PASS:',label);
}
(async()=>{
 await scenario('clean start with no records does not invent or delete data',{}, {},({state,db})=>{for(const kind of TYPES)assert.equal(state[kind].length,0);assert.equal(db.size,0);});
 await scenario('all five record types upload from a clean device',{clients:[{id:'c1',name:'Testkunde'}],entries:[{id:'e1',client:'Testkunde',hours:1,date:'2026-11-23'}],trips:[{id:'t1',from:'A',to:'B',km:10}],projects:[{id:'p1',name:'Testprosjekt'}],products:[{id:'r1',name:'Testprodukt'}]}, {},({state,db})=>{assert.equal(db.size,5);for(const kind of TYPES)assert(db.has(kind+'_'+state[kind][0].id));});
 await scenario('first sync merges unique Mac and iPhone records',{clients:[{id:'mac',name:'Mac'}]},{clients_phone:{kind:'clients',id:'phone',deleted:false,value:{id:'phone',name:'iPhone'}}},({state,db})=>{assert.equal(state.clients.length,2);assert(db.has('clients_mac'));});
 await scenario('same-ID collision preserves both versions',{clients:[{id:'same',name:'Mac'}]},{clients_same:{kind:'clients',id:'same',deleted:false,value:{id:'same',name:'iPhone'}}},({state,db})=>{assert.equal(state.clients.length,2);assert.equal(new Set(state.clients.map(x=>x.name)).size,2);assert.equal(db.size,2);});
 await scenario('remote edits arrive on device',{clients:[]},{},async({state,db,notify})=>{db.set('clients_other',{kind:'clients',id:'other',deleted:false,value:{id:'other',name:'Remote'}});notify();await pause();assert.equal(state.clients.find(x=>x.id==='other').name,'Remote');});
 await scenario('local edits upload after initial sync',{clients:[{id:'mac',name:'Mac'}]},{},async({state,db,ctx})=>{state.clients[0].name='Updated';await ctx.save();await pause();assert.equal(db.get('clients_mac').value.name,'Updated');});
 await scenario('local deletion uploads a tombstone',{clients:[{id:'mac',name:'Mac'}]},{},async({state,db,ctx})=>{state.clients.splice(0,1);await ctx.save();await pause();assert.equal(db.get('clients_mac').deleted,true);});
 await scenario('first login drops stale outbox for identical cloud record',{clients:[{id:'same',name:'Correct'}]},{clients_same:{kind:'clients',id:'same',deleted:false,value:{id:'same',name:'Correct'}}},({state,db})=>{assert.equal(state.clients.length,1);assert.equal(db.get('clients_same').value.name,'Correct');assert.equal(Object.keys(state.syncOutbox).length,0)}, {outbox:{clients_same:{kind:'clients',id:'same',deleted:false,value:{id:'same',name:'Old'},updatedAt:1}}});
 await scenario('offline first login leaves local records untouched',{clients:[{id:'offline',name:'Offline kunde'}]},{},({state,db,ui})=>{assert.equal(state.clients.length,1);assert.equal(state.clients[0].name,'Offline kunde');assert.equal(db.size,0);assert.match(ui.get('syncStatus').textContent,/ikke klar/i)}, {offline:true});
 await scenario('existing cloud record is not removed by empty new device',{clients:[]},{clients_cloud:{kind:'clients',id:'cloud',deleted:false,value:{id:'cloud',name:'Skykunde'}}},({state,db})=>{assert.equal(state.clients.length,1);assert.equal(state.clients[0].name,'Skykunde');assert.equal(db.size,1)});
 await scenario('invalid cloud document cannot hide local record',{clients:[{id:'mac',name:'Mac'}]},{clients_mac:{kind:'clients',id:'mac',deleted:false,value:[]}},({state,db})=>{assert.equal(state.clients.length,1);assert.equal(state.clients[0].name,'Mac');assert.equal(db.get('clients_mac').value.name,'Mac')});
 await scenario('cloud tombstone does not discard pre-existing local record',{clients:[{id:'same',name:'Mac'}]},{clients_same:{kind:'clients',id:'same',deleted:true}},({state,db})=>{assert.equal(state.clients.length,1);assert.notEqual(state.clients[0].id,'same');assert.equal(db.size,2);});
})().catch(e=>{console.error(e);process.exitCode=1});

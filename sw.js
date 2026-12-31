const CACHE='helgesen-drift-production-v04-release8';
const REMINDER_CACHE='helgesen-drift-calendar-reminders-v1';
const ASSETS=['./','./index.html','./style.css','./app.js','./extra.js','./improvements.js','./sync.js','./manifest.webmanifest','./icon.svg'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS.map(url=>new Request(url,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
 if(!e.request.url.startsWith(self.registration.scope))return;
 e.respondWith(fetch(e.request,{cache:'reload'}).then(async r=>{if(r.ok){const c=await caches.open(CACHE);await c.put(e.request,r.clone());}return r;}).catch(async()=>{const c=await caches.open(CACHE);return (await c.match(e.request))||(e.request.mode==='navigate'?await c.match('./index.html'):undefined)||Response.error();}));
});

// Save a small local handoff so iOS can recover the reminder after resuming the app.
function calendarId(data,tag){
  const id=typeof data?.calendarId==='string'&&data.calendarId?data.calendarId:
    typeof tag==='string'&&tag.startsWith('calendar-')?tag.slice(9):null;
  return id&&id.length<=180?id:null;
}
function reminderKey(id){return new URL('__hd_calendar_reminder__/'+encodeURIComponent(id),self.registration.scope).href}
async function rememberCalendar(record){
  try{const cache=await caches.open(REMINDER_CACHE),key=reminderKey(record.id),old=await cache.match(key);
    let previous=null;try{previous=old&&await old.json()}catch{}
    if(previous&&previous.stamp>record.stamp)return;
    const next={...record,clickedAt:record.clickedAt||((previous?.stamp===record.stamp)?previous.clickedAt:0)||0};
    await cache.put(key,new Response(JSON.stringify(next),{headers:{'Content-Type':'application/json','Cache-Control':'no-store'}}));
  }catch{} // Notifications must still work if local storage is unavailable.
}
self.addEventListener('push',e=>{
  let m={};try{m=e.data?.json()||{}}catch{}
  const tag=String(m.tag||'snow-alert'),id=calendarId(m,tag),stamp=Date.now();
  const record=id?{id,stamp,clickedAt:0}:null;
  const title=String(m.title||'Helgesen Drift');
  const options={body:id?'Trykk på varselet for å slumre eller avslutte.':String(m.body||'Nytt snøvarsel'),tag,icon:'./icon.svg',data:{url:self.registration.scope,calendarId:id,calendarStamp:stamp}};
  // Safari 18.5+ can open a notification's same-origin URL directly, without
  // relying on the notificationclick event (which can fail on iOS).
  // Other browsers ignore this optional property and use the existing handler.
  if(record){const target=new URL(self.registration.scope);target.searchParams.set('calendarAlert',id);target.searchParams.set('calendarAlertAt',String(stamp));options.navigate=target.href;options.data.url=target.href}
  const display=self.registration.showNotification(title,options).catch(err=>{
    if(!record)throw err;
    const fallback={...options};delete fallback.navigate;
    return self.registration.showNotification(title,fallback);
  });
  e.waitUntil(Promise.all([record?rememberCalendar(record):Promise.resolve(),display]));
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  e.waitUntil((async()=>{
    const id=calendarId(e.notification.data,e.notification.tag);
    if(id){
      const raw=Number(e.notification.data?.calendarStamp);
      const stamp=Number.isFinite(raw)&&raw>0?raw:Date.now();
      const record={id,stamp,clickedAt:Date.now()};
      const saved=rememberCalendar(record);
      const url=new URL(self.registration.scope);
      url.searchParams.set('calendarAlert',id);
      url.searchParams.set('calendarAlertAt',String(stamp));
      const message={type:'calendar-reminder',...record};
      try{
        let windows=[];try{windows=await self.clients.matchAll({type:'window',includeUncontrolled:true})}catch{}
        const own=windows.filter(w=>w.url.startsWith(self.registration.scope));
        const w=own.find(w=>w.focused)||own[0];
        if(w){
          // Do not navigate the existing window: iOS may ignore navigate(), and a
          // reload can discard draft fields. Deliver the message and focus it.
          try{w.postMessage(message)}catch{}
          try{
            const focused=await w.focus();
            try{(focused||w).postMessage(message)}catch{}
            return;
          }catch{}
        }
        try{const opened=await self.clients.openWindow(url.href);try{opened?.postMessage(message)}catch{}}catch{}
      }finally{await saved}
      return;
    }
    // Existing snow and ordinary notifications keep their original behavior.
    const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const w=windows.find(x=>x.url.startsWith(self.registration.scope));
    if(w)return w.focus();
    return self.clients.openWindow(self.registration.scope);
  })());
});

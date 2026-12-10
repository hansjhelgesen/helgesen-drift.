const CACHE='helgesen-drift-production-v04-release5';
const ASSETS=['./','./index.html','./style.css','./app.js','./extra.js','./improvements.js','./sync.js','./manifest.webmanifest','./icon.svg'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS.map(url=>new Request(url,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
 if(!e.request.url.startsWith(self.registration.scope))return;
 e.respondWith(fetch(e.request,{cache:'reload'}).then(async r=>{if(r.ok){const c=await caches.open(CACHE);await c.put(e.request,r.clone());}return r;}).catch(async()=>{const c=await caches.open(CACHE);return (await c.match(e.request))||(e.request.mode==='navigate'?await c.match('./index.html'):undefined)||Response.error();}));
});

self.addEventListener('push',e=>{
  let m={};try{m=e.data?.json()||{}}catch{}
  e.waitUntil(self.registration.showNotification(String(m.title||'Helgesen Drift'),{body:String(m.body||'Nytt snøvarsel'),tag:String(m.tag||'snow-alert'),icon:'./icon.svg',data:{url:self.registration.scope,calendarId:typeof m.calendarId==='string'?m.calendarId:null}}));
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  e.waitUntil((async()=>{const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});const w=windows.find(x=>x.url.startsWith(self.registration.scope));const id=e.notification.data?.calendarId||(e.notification.tag.startsWith('calendar-')?e.notification.tag.slice(9):null);if(id){const url=new URL(self.registration.scope);url.searchParams.set('calendarAlert',id);if(w){const next=await w.navigate(url.href);if(next)return next.focus();return self.clients.openWindow(url.href);}return self.clients.openWindow(url.href)}if(w)return w.focus();return self.clients.openWindow(self.registration.scope)})());
});

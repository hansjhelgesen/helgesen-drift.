// Helgesen Drift – private iCalendar subscription. Deploy as a separate Worker.
// Required KV binding: CALENDAR_STORE; required variable: OWNER_UID (Firebase user UID).
const ORIGIN='https://hansjhelgesen.github.io';
const PROJECT='helgesen-drift';
const API_KEY='AIzaSyDHlGdCrTCEYZKg9Q9lh43lhRaORlHCktA'; // Firebase web API key (not a secret)
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
const cors={'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin'};
function json(body,status=200){return new Response(JSON.stringify(body),{status,headers:{...headers,...cors,'Content-Type':'application/json; charset=utf-8'}})}
function plain(body,status){return new Response(body,{status,headers:{...headers,'Content-Type':'text/plain; charset=utf-8'}})}
function fail(status){throw Object.assign(new Error('Request failed'),{status})}
async function auth(request,env){
  if(!env.OWNER_UID||!env.CALENDAR_STORE)fail(503);
  const token=request.headers.get('Authorization')?.match(/^Bearer ([^\s]+)$/)?.[1];
  if(!token||token.length>6000)fail(401);
  const r=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='+API_KEY,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:token})});
  if(!r.ok)fail(401);
  const user=(await r.json()).users?.[0];
  if(!user||user.localId!==env.OWNER_UID||user.disabled)fail(403);
  return token;
}
function secret(){return Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('')}
function text(s){return String(s??'').replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,')}
function fold(line){
  const enc=new TextEncoder();let result='',part='',size=0;
  for(const c of line){const n=enc.encode(c).length;if(size+n>75){result+=part+'\r\n';part=' ';size=1}part+=c;size+=n}
  return result+part;
}
function utc(d){return new Date(d).toISOString().replace(/[-:]|\.\d{3}/g,'')}
const oslo=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Oslo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
function osloTime(date,time){
  const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(date), tm=/^(\d{2}):(\d{2})$/.exec(time);
  if(!match||!tm)return null;
  const [y,m,d]=match.slice(1).map(Number),[h,min]=tm.slice(1).map(Number);
  if(y<1900||y>2200||m<1||m>12||d<1||d>31||h>23||min>59)return null;
  const desired=Date.UTC(y,m-1,d,h,min), check=new Date(desired);
  if(check.getUTCMonth()!==m-1||check.getUTCDate()!==d)return null;
  const p=t=>Object.fromEntries(oslo.formatToParts(new Date(t)).map(x=>[x.type,x.value]));
  // Search valid offsets; on an ambiguous autumn hour use the first occurrence.
  for(const offset of [120,60]){const t=desired-offset*60000,a=p(t);if(+a.year===y&&+a.month===m&&+a.day===d&&+a.hour===h&&+a.minute===min)return t}
  return null; // nonexistent spring-forward time
}
function calendar(records){
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Helgesen Drift//Arbeidskalender//NO','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:Helgesen Drift'];
  for(const e of records){
    const start=osloTime(e.date,e.start),end=e.end?osloTime(e.date,e.end):start===null?null:start+3600000;
    if(start===null||end===null||end<=start)continue;
    lines.push('BEGIN:VEVENT','UID:'+text(e.id)+'@helgesen-drift','DTSTAMP:'+utc(e.updatedAt),'DTSTART:'+utc(start),'DTEND:'+utc(end),'SUMMARY:'+text(e.title),'STATUS:CONFIRMED','TRANSP:OPAQUE','END:VEVENT')
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n')+'\r\n';
}
async function records(token,env){
  const r=await fetch('https://firestore.googleapis.com/v1/projects/'+PROJECT+'/databases/(default)/documents/users/'+encodeURIComponent(env.OWNER_UID)+':runQuery',{
    method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({structuredQuery:{from:[{collectionId:'records'}],where:{fieldFilter:{field:{fieldPath:'kind'},op:'EQUAL',value:{stringValue:'calendar'}}}}})
  });
  if(!r.ok)fail(502);
  const rows=await r.json();if(!Array.isArray(rows))fail(502);
  const events=[];
  for(const row of rows){const doc=row.document,f=doc?.fields,v=f?.value?.mapValue?.fields;
    if(!doc||f?.deleted?.booleanValue||!v)continue;
    const str=k=>v[k]?.stringValue||'';
    const id=str('id'),title=str('title'),date=str('date'),start=str('start'),end=str('end');
    if(!id||!title||!date||!start)continue;
    events.push({id,title:title.slice(0,150),date,start,end,updatedAt:doc.updateTime||row.readTime||'2000-01-01T00:00:00Z'});
  }
  return events.sort((a,b)=>(a.date+a.start+a.id).localeCompare(b.date+b.start+b.id))
}
async function sync(request,env,token){
  const events=await records(token,env),ics=calendar(events);
  const old=await env.CALENDAR_STORE.get('snapshot','json');
  if(old?.ics!==ics){await env.CALENDAR_STORE.put('snapshot',JSON.stringify({ics,updatedAt:new Date().toISOString()}));return {updatedAt:new Date().toISOString()}}
  return {updatedAt:old?.updatedAt||null}
}
export default {async fetch(request,env){
  const url=new URL(request.url),path=url.pathname;
  if(request.method==='OPTIONS')return request.headers.get('Origin')===ORIGIN?new Response(null,{status:204,headers:cors}):plain('Forbidden',403);
  if(request.method==='GET'&&/^\/feed\/[a-f0-9]{64}\.ics$/.test(path)){
    try{if(!env.CALENDAR_STORE||!env.OWNER_UID)return plain('Not configured',503)
      const cfg=await env.CALENDAR_STORE.get('settings','json');
      if(!cfg?.token||path!=='/feed/'+cfg.token+'.ics')return plain('Not found',404);
      const data=await env.CALENDAR_STORE.get('snapshot','json');
      if(!data?.ics)return plain('Not ready',503);
      return new Response(data.ics,{headers:{...headers,'Content-Type':'text/calendar; charset=utf-8','Content-Disposition':'inline; filename="helgesen-drift.ics"'}})
    }catch{return plain('Unavailable',503)}
  }
  if(request.method!=='POST'||request.headers.get('Origin')!==ORIGIN)return plain('Not found',404);
  try{
    const token=await auth(request,env);
    let cfg=await env.CALENDAR_STORE.get('settings','json');
    const link=()=>cfg?.token?url.origin+'/feed/'+cfg.token+'.ics':null;
    if(path==='/status'){const data=cfg?.token?await env.CALENDAR_STORE.get('snapshot','json'):null;return json({enabled:!!cfg?.token,link:link(),updatedAt:data?.updatedAt||null})}
    if(path==='/enable'){
      const result=await sync(request,env,token);
      if(!cfg?.token){cfg={token:secret()};await env.CALENDAR_STORE.put('settings',JSON.stringify(cfg))}
      return json({enabled:true,link:link(),...result})
    }
    if(path==='/sync'){if(!cfg?.token)return json({enabled:false});return json({enabled:true,...await sync(request,env,token)})}
    if(path==='/disable'){await env.CALENDAR_STORE.delete('settings');await env.CALENDAR_STORE.delete('snapshot');return json({enabled:false})}
    return json({error:'Not found'},404);
  }catch(e){return json({error:e.status===401||e.status===403?'Ingen tilgang.':e.status===503?'Kalendertjenesten må konfigureres.':'Kalendertjenesten kunne ikke fullføre.'},e.status||503)}
}};

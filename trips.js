(function(){
'use strict';
const q=id=>document.getElementById(id);
const phone=/iPhone|iPod/.test(navigator.userAgent);
const key='helgesen-active-trip-v1';
let active=null,busy=false,stopped=false;
try{active=JSON.parse(localStorage.getItem(key)||'null')}catch{}
function show(){q('tripToggle').textContent=active?'Stopp tur':'Start tur';q('tripToggle').disabled=busy;q('tripStatus').textContent=active?'Tur pågår fra '+active.from:'Ingen aktiv tur.'}
async function address(){
 const p=await new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:true,timeout:15000,maximumAge:0}));
 const {latitude:lat,longitude:lon}=p.coords;
 const fallback=lat.toFixed(5)+', '+lon.toFixed(5);
 try{const r=await fetch('https://ws.geonorge.no/adresser/v1/punktsok?lat='+lat+'&lon='+lon+'&radius=100&treffPerSide=1',{signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('Adresseoppslag');const a=(await r.json()).adresser?.[0];return {lat,lon,from:a?[a.adressetekst,a.postnummer,a.poststed].filter(Boolean).join(', '):fallback}}catch{return {lat,lon,from:fallback}}
}
async function routeKm(a,b){
 if(!Number.isFinite(a.lat)||!Number.isFinite(a.lon))throw Error('Startposisjon mangler');
 const url='https://routing.openstreetmap.de/routed-car/route/v1/driving/'+a.lon+','+a.lat+';'+b.lon+','+b.lat+'?overview=false&steps=false';
 const r=await fetch(url,{signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('Ruteoppslag feilet');
 const data=await r.json(),m=data.routes?.[0]?.distance;if(data.code!=='Ok'||!Number.isFinite(m))throw Error('Ingen kjørerute funnet');return (m/1000).toFixed(1);
}
function pdf(rows){
 const objects=['',''];const add=s=>{objects.push(s);return objects.length};const font=add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
 const hex=s=>Array.from(String(s??''),c=>{const n=c.charCodeAt(0);return (n<=255?n:63).toString(16).padStart(2,'0')}).join('');
 const pages=[];let stream='',y=0;
 function line(s,size=11){if(y<55)page();stream+='BT /F1 '+size+' Tf 1 0 0 1 42 '+y+' Tm <'+hex(s)+'> Tj ET\n';y-=size+7}
 function finish(){if(!stream)return;const st=add('<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream');pages.push(add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 '+font+' 0 R >> >> /Contents '+st+' 0 R >>'));stream=''}
 function page(){finish();y=790;line('Helgesen Drift - Kjørebok',19);line('Eksportert '+today()+' | Side '+(pages.length+1));y-=12}
 function wrap(s){const a=String(s??'').replace(/\s+/g,' ').match(/.{1,72}(?:\s|$)|.{1,72}/g)||[''];a.forEach(x=>line(x.trim()))}
 page();line(rows.length+' turer | Totalt '+fmt(rows.reduce((n,t)=>n+Number(t.km),0))+' km',13);y-=12;
 for(const t of rows){if(y<150)page();line(t.date+' | '+fmt(t.km)+' km',13);wrap('Fra: '+t.from);wrap('Til: '+t.to);wrap('Formål: '+(t.purpose||'Ikke oppgitt'));y-=14}
 finish();objects[0]='<< /Type /Catalog /Pages 2 0 R >>';objects[1]='<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map(n=>n+' 0 R').join(' ')+'] >>';
 let out='%PDF-1.4\n',offsets=[0];objects.forEach((s,i)=>{offsets.push(out.length);out+=(i+1)+' 0 obj\n'+s+'\nendobj\n'});const x=out.length;out+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+x+'\n%%EOF\n';return out;
}
function exportTrips(){
 const pending=state.trips.filter(t=>!t.exportedAt).sort((a,b)=>a.date.localeCompare(b.date));if(!pending.length)return alert('Ingen nye turer å eksportere.');
 const d=document.createElement('dialog');d.innerHTML='<h2>Eksporter kjørebok</h2><p>Til: hansjhelgesen@icloud.com</p><label><input type="checkbox" checked id="tripAll" style="display:inline;width:auto"> Velg alle</label><div id="tripChoices"></div><p id="tripTotal"></p><button class="primary" id="tripMail">Klargjør e-post med PDF</button><button class="secondary" id="tripConfirm" hidden>Bekreft eksporterte turer</button><button class="secondary" id="tripClose">Lukk</button>';document.body.append(d);
 const el=id=>d.querySelector('#'+id);el('tripChoices').innerHTML=pending.map((t,i)=>'<label class="item"><span><strong>'+escapeHtml(t.from)+' - '+escapeHtml(t.to)+'</strong><small>'+escapeHtml(t.date)+' · '+fmt(t.km)+' km · '+escapeHtml(t.purpose)+'</small></span><input type="checkbox" data-i="'+i+'" checked style="width:auto"></label>').join('');
 const checks=[...d.querySelectorAll('[data-i]')],chosen=()=>checks.filter(c=>c.checked).map(c=>pending[Number(c.dataset.i)]);
 function totals(){const a=chosen();el('tripAll').checked=a.length===pending.length;el('tripAll').indeterminate=a.length>0&&a.length<pending.length;el('tripTotal').textContent=a.length+' turer · '+fmt(a.reduce((n,t)=>n+Number(t.km),0))+' km';el('tripMail').disabled=!a.length}
 checks.forEach(c=>c.onchange=totals);el('tripAll').onchange=e=>{checks.forEach(c=>c.checked=e.target.checked);totals()};let ids=[];
 el('tripMail').onclick=async()=>{const a=chosen();if(!a.length)return;const data=pdf(a),name='helgesen-kjorebok-'+today()+'.pdf',file=new File([data],name,{type:'application/pdf'});el('tripMail').disabled=true;try{if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:'Kjørebok',text:'Mottaker: hansjhelgesen@icloud.com'});else{download(name,data,'application/pdf');location.href='mailto:hansjhelgesen@icloud.com?subject='+encodeURIComponent('Kjørebok '+today())+'&body='+encodeURIComponent('Legg ved den nedlastede PDF-filen før sending.')}}catch(e){el('tripMail').disabled=false;if(e.name!=='AbortError')alert(e.message);return}ids=a.map(t=>t.id);checks.forEach(c=>c.disabled=true);el('tripAll').disabled=true;el('tripConfirm').hidden=false};
 el('tripConfirm').onclick=async()=>{if(!confirm('Er PDF-filen sendt?'))return;for(const t of state.trips)if(ids.includes(t.id))t.exportedAt=new Date().toISOString();await save();render();d.close()};el('tripClose').onclick=()=>d.close();d.onclose=()=>d.remove();totals();d.showModal();
}
window.addEventListener('load',()=>{
 q('exportTrips').onclick=exportTrips;
 if(!phone)return;
 q('mobileTrip').hidden=false;show();if(active)if(q('tripEntryPanel'))q('tripEntryPanel').open=true;
 const reminder=document.createElement('div');reminder.setAttribute('role','alert');reminder.hidden=true;reminder.style.cssText='position:fixed;top:env(safe-area-inset-top,0px);left:8px;right:8px;z-index:9999;background:#fff3cd;color:#302400;border:2px solid #b68a20;border-radius:12px;padding:14px;box-shadow:0 4px 15px #0005';
 reminder.innerHTML='<strong>Du har en aktiv kjøretur</strong><p>Husk å stoppe turen når du er fremme.</p><button type="button" class="primary">Åpne kjørebok</button><button type="button" class="secondary">Lukk varsel</button>';document.body.append(reminder);
 const buttons=reminder.querySelectorAll('button');buttons[0].onclick=()=>{if(q('tripEntryPanel'))q('tripEntryPanel').open=true;document.querySelector('nav button[data-tab="trips"]').click();reminder.hidden=true};buttons[1].onclick=()=>{reminder.hidden=true};
 function checkReminder(){if(!active||stopped){reminder.hidden=true;return}if(busy||document.visibilityState!=='visible')return;const now=Date.now();if(now-active.started<30*60000||now-(active.lastReminder||0)<15*60000)return;active.lastReminder=now;localStorage.setItem(key,JSON.stringify(active));reminder.hidden=false}
 setInterval(checkReminder,15000);document.addEventListener('visibilitychange',checkReminder);window.addEventListener('pageshow',checkReminder);checkReminder();
 const f=q('tripForm');
 q('tripToggle').onclick=async()=>{if(busy)return;busy=true;show();q('tripStatus').textContent='Henter GPS og adresse…';try{
 if(!active){stopped=false;const started=Date.now(),point=await address();active={started,...point};localStorage.setItem(key,JSON.stringify(active));f.elements.from.value=active.from;f.elements.date.value=new Date(started).toLocaleDateString('sv-SE')}
 else{const end=await address();stopped=true;reminder.hidden=true;f.elements.date.value=new Date(active.started).toLocaleDateString('sv-SE');f.elements.from.value=active.from;f.elements.to.value=end.from;f.elements.km.value='';q('tripStatus').textContent='Beregner kjørelengde…';try{f.elements.km.value=await routeKm(active,end)}catch(e){alert('Kunne ikke beregne kjørelengde. Oppgi kilometer manuelt.')}f.elements.purpose.focus();q('tripStatus').textContent='Oppgi kilometer og formål, og lagre turen.'}
 }catch(e){alert('Kunne ikke hente GPS. Kontroller posisjonstillatelse, eller registrer turen manuelt.')}finally{busy=false;show();if(active&&f.elements.to.value)q('tripStatus').textContent='Kontroller beregnet kjørelengde, fyll inn formål og lagre turen.'}};
 f.addEventListener('submit',()=>{if(active){active=null;stopped=false;reminder.hidden=true;localStorage.removeItem(key);show()}});
});
})();
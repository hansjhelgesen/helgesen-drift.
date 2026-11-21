// Tillegg til v0.2. Alle data lagres lokalt på enheten.
(function(){
 const init=()=>{
  state.projects ||= []; state.products ||= [];
  const q=id=>document.getElementById(id);
  const safe=escapeHtml;
  const oldRender=render;
  render=function(){oldRender();drawExtra()};
  function drawExtra(){
   const sel=q('projectClient'),previous=sel.value;
   sel.innerHTML='<option value="">Velg kunde</option>'+state.clients.map(c=>`<option value="${safe(c.name)}">${safe(c.name)}</option>`).join('');sel.value=previous;
   q('projectList').innerHTML=state.projects.length?state.projects.map(x=>`<div class="item"><div><strong>${safe(x.name)}</strong><small>${safe(x.client)}</small></div><button class="delete" data-extra-delete="projects" data-id="${x.id}">Slett</button></div>`).join(''):'<p>Ingen prosjekter registrert.</p>';
   q('productList').innerHTML=state.products.length?state.products.map(x=>`<div class="item"><div><strong>${safe(x.name)}</strong><small>${fmt(x.price)} kr eks. mva. · ${x.vat}% mva.</small></div><button class="delete" data-extra-delete="products" data-id="${x.id}">Slett</button></div>`).join(''):'<p>Ingen produkter registrert.</p>';
   q('pauseClock').disabled=!state.active;
   q('pauseClock').textContent=state.active?.paused?'Fortsett':'Pause';
   q('switchClient').disabled=!state.active;
   q('clockHint').textContent=state.active?'Bytt kunde lagrer tiden på den gamle kunden og starter en ny økt på valgt kunde.':'Start klokken for å bruke Pause og Bytt kunde.';
   if(state.active){q('clockClient').value=state.active.client||'';q('clockPlace').value=state.active.place||'';q('clockProject').value=state.active.project||'';q('clockNote').value=state.active.note||'';}
  }
  q('projectForm').onsubmit=async e=>{e.preventDefault();const client=q('projectClient').value,name=e.target.elements.name.value.trim();if(!client||!name)return alert('Velg kunde og prosjektnavn.');if(state.projects.some(p=>p.client===client&&p.name.toLowerCase()===name.toLowerCase()))return alert('Prosjektet finnes allerede.');state.projects.push({id:uid(),client,name});await save();e.target.reset();render()};
  q('productForm').onsubmit=async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target));if(!d.name.trim())return;state.products.push({id:uid(),name:d.name.trim(),price:Number(d.price),vat:Number(d.vat)});await save();e.target.reset();render()};
  document.addEventListener('click',async e=>{const b=e.target.closest('[data-extra-delete]');if(!b)return;if(!confirm('Vil du slette denne?'))return;state[b.dataset.extraDelete]=state[b.dataset.extraDelete].filter(x=>x.id!==b.dataset.id);await save();render()});
  const duration=a=>(a.elapsedMs||0)+(a.paused?0:Date.now()-(a.segmentStart||a.started));
  q('pauseClock').onclick=async()=>{const a=state.active;if(!a)return;if(a.paused){a.paused=false;a.segmentStart=Date.now()}else{a.elapsedMs=duration(a);a.paused=true}await save();render()};
  q('switchClient').onclick=async()=>{const a=state.active;if(!a)return;const next=prompt('Skriv nøyaktig navn på ny kunde:\n'+state.clients.map(c=>c.name).join('\n'));if(next===null)return;const client=state.clients.find(c=>c.name.toLowerCase()===next.trim().toLowerCase());if(!client)return alert('Kunden finnes ikke. Legg den først til under Kunder.');if(client.name===a.client)return alert('Dette er allerede valgt kunde.');if(!confirm(`Lagre tiden på ${a.client||'uten kunde'} og fortsette på ${client.name}?`))return;const now=Date.now(),hours=duration(a)/3600000;if(hours>0)state.entries.push({id:uid(),date:new Date(a.started).toLocaleDateString('sv-SE'),client:a.client,place:a.place,project:a.project,note:a.note,hours:Math.round(hours*10000)/10000});state.active={started:now,segmentStart:now,elapsedMs:0,paused:a.paused,client:client.name,place:a.place,project:a.project,note:a.note};await save();render();alert('Kunde byttet. Tid på forrige kunde er lagret.')};
  // Normalize legacy active session so pause and resume work across page reloads.
  if(state.active&&!state.active.segmentStart)state.active.segmentStart=state.active.started;
  drawExtra();
 };
 window.addEventListener('load',()=>setTimeout(init,50));
})();

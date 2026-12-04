// Helgesen Drift 0.3 – prosjektbeskrivelse og produktvalg.
(function(){
 const init=()=>{
  state.projects ||= [];state.products ||= [];
  const q=id=>document.getElementById(id),safe=escapeHtml;
  const oldRender=render;
  render=function(){oldRender();drawExtra()};
  function fill(sel,items,placeholder){const prev=sel.value;sel.innerHTML='<option value="">'+placeholder+'</option>'+items.map(x=>`<option value="${safe(x.name)}">${safe(x.name)}</option>`).join('');sel.value=prev;}
  function projectOptions(){const client=state.active?.client||q('clockClient').value;fill(q('clockProject'),state.projects.filter(p=>p.client===client),'Ingen prosjekt');}
  function drawExtra(){
   fill(q('projectClient'),state.clients,'Velg kunde');
   fill(q('manualProduct'),state.products.filter(p=>!p.unit||p.unit==='time'),'Ingen produkt');
   fill(q('clockProduct'),state.products.filter(p=>!p.unit||p.unit==='time'),'Ingen produkt');
   projectOptions();
   q('projectList').innerHTML=state.projects.length?state.projects.map(x=>`<div class="item"><div><strong>${safe(x.name)}</strong><small>${safe(x.client)}</small><small>${safe(x.description||'Ingen beskrivelse')}</small></div><button class="secondary" style="width:auto" data-edit-project="${x.id}">Rediger</button><button class="delete" data-extra-delete="projects" data-id="${x.id}">Slett</button></div>`).join(''):'<p>Ingen prosjekter registrert.</p>';
   q('productList').innerHTML=state.products.length?state.products.map(x=>`<div class="item"><div><strong>${safe(x.name)}</strong>${x.number?`<small>Varenummer: ${safe(x.number)}</small>`:''}<small>${fmt(x.price)} kr / ${safe(x.unit||'time')} eks. mva. · ${x.vat}% mva.</small></div><button class="delete" data-extra-delete="products" data-id="${x.id}">Slett</button></div>`).join(''):'<p>Ingen produkter registrert.</p>';
   q('pauseClock').disabled=!state.active;q('pauseClock').textContent=state.active?.paused?'Fortsett':'Pause';
   q('switchClient').disabled=!state.active;
   q('clockHint').textContent=state.active?'Bytt kunde lagrer tiden på forrige kunde. Nytt prosjekt og produkt kan velges etter byttet.':'Velg kunde, prosjekt og produkt før du starter.';
   if(state.active){q('clockClient').value=state.active.client||'';projectOptions();q('clockProject').value=state.active.project||'';q('clockProduct').value=state.active.product||'';q('clockPlace').value=state.active.place||'';}
   for(const id of ['clockClient','clockProject','clockProduct','clockPlace'])q(id).disabled=!!state.active;
  }
  q('clockClient').addEventListener('change',projectOptions);
  q('projectForm').onsubmit=async e=>{e.preventDefault();const client=q('projectClient').value,name=e.target.elements.name.value.trim(),description=e.target.elements.description.value.trim();if(!client||!name)return alert('Velg kunde og prosjektnavn.');if(state.projects.some(p=>p.client===client&&p.name.toLowerCase()===name.toLowerCase()))return alert('Prosjektet finnes allerede.');state.projects.push({id:uid(),client,name,description});await save();e.target.reset();render()};
  q('productForm').onsubmit=async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target));if(!d.name.trim())return;state.products.push({id:uid(),name:d.name.trim(),number:(d.number||'').trim(),price:Number(d.price),vat:Number(d.vat),unit:d.unit||'time'});await save();e.target.reset();render()};
  document.addEventListener('click',async e=>{
   const edit=e.target.closest('[data-edit-project]');if(edit){const x=state.projects.find(p=>p.id===edit.dataset.editProject);if(!x)return;const description=prompt('Prosjektbeskrivelse for '+x.name+':',x.description||'');if(description===null)return;x.description=description.trim();await save();render();return}
   const b=e.target.closest('[data-extra-delete]');if(!b)return;if(!confirm('Vil du slette denne?'))return;state[b.dataset.extraDelete]=state[b.dataset.extraDelete].filter(x=>x.id!==b.dataset.id);await save();render()
  });
  const duration=a=>(a.elapsedMs||0)+(a.paused?0:Date.now()-(a.segmentStart||a.started));
  q('pauseClock').onclick=async()=>{const a=state.active;if(!a)return;if(a.paused){a.paused=false;a.segmentStart=Date.now()}else{a.elapsedMs=duration(a);a.paused=true}await save();render()};
  q('switchClient').onclick=async()=>{
   const a=state.active;if(!a)return;
   const next=prompt('Skriv navnet på ny kunde:\n'+state.clients.map(c=>c.name).join('\n'));if(next===null)return;
   const client=state.clients.find(c=>c.name.toLowerCase()===next.trim().toLowerCase());if(!client)return alert('Kunden finnes ikke. Legg den først til under Kunder.');
   if(client.name===a.client)return alert('Dette er allerede valgt kunde.');
   if(!confirm(`Lagre tiden på ${a.client||'uten kunde'} og fortsette på ${client.name}?`))return;
   const now=Date.now(),hours=duration(a)/3600000;
   if(hours>0)state.entries.push({id:uid(),date:new Date(a.started).toLocaleDateString('sv-SE'),client:a.client,place:a.place,project:a.project,product:a.product||'',note:a.note||'',materials:a.materials||[],...entryTimes(a,now,hours*3600000),hours:Math.round(hours*10000)/10000});
   state.active={started:now,segmentStart:now,elapsedMs:0,paused:a.paused,client:client.name,place:a.place,project:'',product:'',note:''};
   await save();render();alert('Kunde byttet. Tiden på forrige kunde er lagret. Velg prosjekt og produkt for den nye kunden når økten er stoppet.');
  };
  if(state.active&&!state.active.segmentStart)state.active.segmentStart=state.active.started;
  drawExtra();
 };
 window.addEventListener('load',()=>setTimeout(init,50));
})();

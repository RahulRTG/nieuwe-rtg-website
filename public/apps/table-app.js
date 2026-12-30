const $=s=>document.querySelector(s);
const esc=t=>String(t==null?'':t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let TOKEN=null; try{ TOKEN=localStorage.getItem('rtg_member_token'); }catch(e){}
function meld(t){ const m=$('#melding'); m.textContent=t; m.style.opacity='1'; clearTimeout(m._t); m._t=setTimeout(()=>m.style.opacity='0',2600); }
const raw=(pad,body)=>fetch('/api/member/rechterhand/'+pad,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+TOKEN},body:JSON.stringify(body||{})}).then(async r=>{const d=await r.json().catch(()=>({}));if(!r.ok){const e=new Error(d.error||'Er ging iets mis.');e.status=r.status;throw e;}return d;});
const W=RTGTableWerkstuk(raw), api=W.api;
const MND=['','jan','feb','mrt','apr','mei','jun','jul','aug','sep','okt','nov','dec'];
const dt=d=>{ if(!d)return ''; const[y,m,dd]=d.split('-'); return Number(dd)+' '+MND[Number(m)]+' '+y; };
const AIBOX=()=>$('#tableAi').innerHTML;
function bindAi(app){ const k=$('#aiK'), input=$('#aiV'), answer=$('#aiA'); if(!k)return; k.onclick=async()=>{ const v=input.value.trim(), sent=input.value; if(!v)return; answer.textContent='Een ogenblik…'; k.disabled=true; try{ const r=await api('ai',{app,vraag:v}); if(!W.current()||!input.isConnected)return; answer.textContent=r.antwoord||'Geen antwoord ontvangen.'; if(input.value===sent)input.value=''; }catch(e){if(W.current()&&answer.isConnected)answer.textContent=e.message;}finally{k.disabled=false;} }; input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!k.disabled)k.click();}); }
let open=new URL(location.href).searchParams.get('gelegenheid'), DATA=null, version=0, painted;
if(open!==null) document.querySelector('.rtg-deep-nav')?.remove();
function kies(id){ open=id; const url=new URL(location.href); if(id===null) url.searchParams.delete('gelegenheid'); else url.searchParams.set('gelegenheid',id); history.replaceState(null,'',url); laad(); }
async function schrijf(pad,body,ids,weg){
  const ticket=version, submitted=W.capture(ids||[]);
  try { await api(pad,body); if(ticket!==version||!W.current())return; if(weg){ open=null; const u=new URL(location.href); u.searchParams.delete('gelegenheid'); history.replaceState(null,'',u); } const read=await laad(submitted); if(read&&W.current()&&ticket+1===version)meld('Bewaard.'); }
  catch(e){ if(ticket===version&&W.current()){ meld(e.message); herstel(e.message); } }
}
function herstel(message){
  if($('#bronHerstel'))return; const p=document.createElement('p'), b=document.createElement('button'); p.id='bronHerstel'; if(message){ const text=document.createElement('span'); text.textContent=message+' '; text.setAttribute('role','status'); p.appendChild(text); } b.className='knop'; b.textContent='Opnieuw lezen'; b.onclick=()=>laad(); p.appendChild(b); $('#main').prepend(p);
}
window.addEventListener('storage',()=>{ if(!W.current()){ version++;DATA=null;W.publish(null);$('#main').textContent='Uw sessie is veranderd. Open Table opnieuw.'; } });
/* Meenemen (shared/uitvoer.js): uit het eigen model, veld voor veld. Staat er
   een gelegenheid open, dan neemt u die gastenlijst mee -- anders het
   overzicht van de gelegenheden. Wat u ziet is wat u meeneemt. */
if(window.RTGUitvoer) RTGUitvoer.bron(()=>{
  if(!W.current()||!DATA||!DATA.events) return null;
  const e=open?DATA.events.find(x=>x.id===open):null;
  if(open!==null&&!e)return null;
  if(e) return { naam:'gasten',
    kolommen:['gelegenheid','datum','gast','tafel','dieet','notitie'],
    rijen:(e.gasten||[]).map(g=>[e.naam||'', e.datum||'', g.naam||'', g.tafel||'', g.dieet||'', g.notitie||'']) };
  return { naam:'gelegenheden',
    kolommen:['naam','datum','tijd','locatie','gasten','gangen','notitie'],
    rijen:DATA.events.map(x=>[x.naam||'', x.datum||'', x.tijd||'', x.locatie||'',
      x.gastenAantal||0, (x.menu||[]).length, x.notitie||'']) };
});
async function laad(submitted){
  const ticket=++version; W.unavailable();
  if(!TOKEN||!W.current()){ DATA=null; $('#main').textContent='Log opnieuw in om uw dossier te openen.'; return; }
  let d; try{ d=await api('table'); }
  catch(e){
    if(ticket!==version||!W.current())return; DATA=null;
    if(e.status===403){ RTGDeur.toon($('#main'), { soort:'pas', pas:'Lifestyle' }); return; }
    meld(e.message); herstel(e.message); return;
  }
  if(ticket!==version||!W.current())return;
  const kept=painted===open?W.dirty(submitted):{}; DATA=d;
  if(open!==null){
    const e=/^[a-f0-9]{8}$/.test(open)&&d.events.find(x=>x&&x.id===open);
    if(e){ detail(e); W.publish(e.id); W.restore(kept); painted=open; return true; }
    DATA=null; $('#main').innerHTML='<p>Deze gelegenheid is niet beschikbaar in uw eigen dossier.</p><button class="knop" id="terug">Alle gelegenheden</button>'; $('#terug').onclick=()=>kies(null); herstel(); return;
  }
  let h=$('#tableNieuwe').innerHTML;
  h+='<div class="deel">Gelegenheden</div>';
  h+= d.events.length ? d.events.map(e=>'<button type="button" class="kaart ev" data-id="'+e.id+'"><span class="nm">'+esc(e.naam)+'</span><span class="meta">'+[e.datum?dt(e.datum):'',esc(e.tijd),esc(e.locatie),e.gastenAantal+' gasten'].filter(Boolean).join(' · ')+'</span></button>').join('') : '<div class="kaart"><div class="leeg">Nog geen gelegenheden.</div></div>';
  h+='<div class="deel">De maître</div>'+AIBOX();
  $('#main').innerHTML=h;
  $('#nDoe').onclick=async()=>{ const naam=$('#nN').value.trim(); if(!naam) return meld('Geef de gelegenheid een naam.'); await schrijf('table/zet',{naam,datum:$('#nD').value,tijd:$('#nT').value,locatie:$('#nL').value},['nN','nD','nT','nL']); };
  document.querySelectorAll('.ev').forEach(c=> c.onclick=()=>{ kies(c.dataset.id); });
  bindAi('table'); W.restore(kept); painted=open; return true;
}
function detail(e){
  let h='<div class="kaart"><div class="nm tafel-naam">'+esc(e.naam)+'</div><div class="meta">'+[e.datum?dt(e.datum):'',esc(e.tijd),esc(e.locatie)].filter(Boolean).join(' · ')+'</div>'+$('#tableNavigatie').innerHTML+'</div>';
  h+='<div class="kaart"><h2>Gasten</h2>'+((e.gasten||[]).length?e.gasten.map(g=>'<div class="item"><div class="b"><b>'+esc(g.naam)+'</b> <small>'+[g.tafel?'tafel '+esc(g.tafel):'',esc(g.dieet),esc(g.notitie)].filter(Boolean).join(' · ')+'</small></div><button class="weg" aria-label="Gast verwijderen" data-gast="'+g.id+'">×</button></div>').join(''):'<div class="leeg">Nog geen gasten.</div>')
    +'<div class="rij tafel-acties"><input class="veld" id="gN" aria-label="Naam gast" placeholder="naam"><input class="veld" id="gT" aria-label="Tafel" placeholder="tafel"><input class="veld" id="gDi" aria-label="Dieet" placeholder="dieet"></div><div class="tafel-acties"><button class="knop stil" id="gAdd" data-ds-actie="Gast toevoegen">Gast toevoegen</button></div></div>';
  h+='<div class="kaart"><h2>Menu</h2>'+((e.menu||[]).length?e.menu.map(m=>'<div class="item"><div class="b"><small>'+esc(m.gang)+'</small> <b>'+esc(m.gerecht)+'</b>'+(m.wijn?' <small>· '+esc(m.wijn)+'</small>':'')+'</div><button class="weg" aria-label="Gerecht verwijderen" data-menu="'+m.id+'">×</button></div>').join(''):'<div class="leeg">Nog geen menu.</div>')
    +'<div class="rij tafel-acties"><input class="veld" id="mG" aria-label="Gang" placeholder="gang"><input class="veld" id="mGe" aria-label="Gerecht" placeholder="gerecht"><input class="veld" id="mW" aria-label="Wijn" placeholder="wijn"></div><div class="tafel-acties"><button class="knop stil" id="mAdd" data-ds-actie="Gerecht noteren">Gerecht noteren</button></div></div>';
  $('#main').innerHTML=h;
  $('#terug').onclick=()=>{ kies(null); };
  $('#evWeg').onclick=async()=>{ if(!confirm('Deze gelegenheid verwijderen?'))return; await schrijf('table/weg',{id:e.id},[],true); };
  $('#gAdd').onclick=async()=>{ const naam=$('#gN').value.trim(); if(!naam) return meld('Naam van de gast?'); await schrijf('table/gast',{eventId:e.id,naam,tafel:$('#gT').value,dieet:$('#gDi').value},['gN','gT','gDi']); };
  $('#mAdd').onclick=async()=>{ const g=$('#mGe').value.trim(); if(!g) return meld('Welk gerecht?'); await schrijf('table/menu',{eventId:e.id,gang:$('#mG').value,gerecht:g,wijn:$('#mW').value},['mG','mGe','mW']); };
  document.querySelectorAll('[data-gast]').forEach(b=> b.onclick=async()=>{ await schrijf('table/gast/weg',{eventId:e.id,gastId:b.dataset.gast}); });
  document.querySelectorAll('[data-menu]').forEach(b=> b.onclick=async()=>{ await schrijf('table/menu/weg',{eventId:e.id,itemId:b.dataset.menu}); });
}
laad();

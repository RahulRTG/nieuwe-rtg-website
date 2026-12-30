const $=s=>document.querySelector(s);
const esc=t=>String(t==null?'':t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let TOKEN=null; try{ TOKEN=localStorage.getItem('rtg_member_token'); }catch(e){}
function meld(t){ const m=$('#melding'); m.textContent=t; m.style.opacity='1'; clearTimeout(m._t); m._t=setTimeout(()=>m.style.opacity='0',2600); }
const raw=(pad,body)=>fetch('/api/member/rechterhand/'+pad,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+TOKEN},body:JSON.stringify(body||{})}).then(async r=>{const d=await r.json().catch(()=>({}));if(!r.ok){const e=new Error(d.error||'Er ging iets mis.');e.status=r.status;throw e;}return d;});
const W=RTGAttentieWerkstuk(raw), api=W.api;
const euro=c=>'€ '+Number(c||0).toLocaleString(document.documentElement.lang||undefined);
const MND=['','januari','februari','maart','april','mei','juni','juli','augustus','september','oktober','november','december'];
const md=s=>{ if(!s)return ''; const[m,dd]=s.split('-'); return Number(dd)+' '+MND[Number(m)]; };
const tel=n=>n==null?'':n===0?'vandaag':n===1?'morgen':'over '+n+' dagen';
const AIBOX=app=>'<div class="kaart"><h2>Vraag de relatiesecretaris</h2><div class="rij"><input class="veld aandacht-vraag" id="aiV" aria-label="Vraag aan de relatiesecretaris" placeholder="'+app+'"><button class="knop" id="aiK">Vraag</button></div><div id="aiA" class="aandacht-antwoord"></div></div>';
function bindAi(app){ const k=$('#aiK'), input=$('#aiV'), answer=$('#aiA'); if(!k)return; k.onclick=async()=>{ const v=input.value.trim(), sent=input.value; if(!v)return; answer.textContent='Een ogenblik…'; k.disabled=true; try{ const r=await api('ai',{app,vraag:v}); if(!W.current()||!input.isConnected)return; answer.textContent=r.antwoord||'Geen antwoord ontvangen.'; if(input.value===sent)input.value=''; }catch(e){if(W.current()&&answer.isConnected)answer.textContent=e.message;}finally{k.disabled=false;} }; input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!k.disabled)k.click();}); }
let open=new URL(location.href).searchParams.get('relatie'), DATA=null, version=0, painted;
function kies(id){ open=id; const url=new URL(location.href); if(id===null) url.searchParams.delete('relatie'); else url.searchParams.set('relatie',id); history.replaceState(null,'',url); laad(); }
async function schrijf(pad,body,ids,weg){
  const ticket=version, submitted=W.capture(ids||[]);
  try { await api(pad,body); if(ticket!==version||!W.current())return; if(weg){ open=null; const u=new URL(location.href); u.searchParams.delete('relatie'); history.replaceState(null,'',u); } const read=await laad(submitted); if(read&&W.current()&&ticket+1===version)meld('Bewaard.'); }
  catch(e){ if(ticket===version&&W.current()){ meld(e.message); herstel(); } }
}
function herstel(){
  if($('#bronHerstel'))return; const p=document.createElement('p'), b=document.createElement('button'); p.id='bronHerstel'; b.className='knop'; b.textContent='Opnieuw lezen'; b.onclick=()=>laad(); p.appendChild(b); $('#main').prepend(p);
}
window.addEventListener('storage',()=>{ if(!W.current()){ version++;DATA=null;W.publish(null);$('#main').textContent='Uw sessie is veranderd. Open Aandacht opnieuw.'; } });
/* Meenemen: het relatieregister kent zijn eigen velden, dus geeft de app die
   door in plaats van de gedeelde laag de kaarten van het scherm te laten
   plukken. Verjaardag en jubileum staan hier als MM-DD, want zo bewaart dit
   register ze (een verjaardag zonder jaartal); alleen de gift heeft een echte
   datum, en die staat er dan ook als YYYY-MM-DD in. */
if (window.RTGUitvoer) RTGUitvoer.bron(function(){
  if(!W.current()||!DATA||!DATA.relaties) return null;
  return {
    naam:'relaties',
    kolommen:['naam','band','verjaardag','jubileum','voorkeuren','volgende','dagen tot','giften','laatste gift','laatste giftdatum'],
    rijen:DATA.relaties.filter(r=>open===null||r.id===open).map(function(r){
      const g=(r.giften||[])[0]||{};
      return [r.naam||'', r.band||'', r.verjaardag||'', r.jubileum||'', r.voorkeuren||'',
        r.volgendeSoort||'', r.dagenTot==null?'':r.dagenTot, (r.giften||[]).length,
        g.wat||'', g.datum||''];
    })
  };
});
async function laad(submitted){
  const ticket=++version; W.unavailable();
  if(!TOKEN||!W.current()){ DATA=null; $('#main').textContent='Log opnieuw in om uw dossier te openen.'; return; }
  let d; try{ d=await api('attenties'); }
  catch(e){
    if(ticket!==version||!W.current())return; DATA=null;
    if(e.status===403){ RTGDeur.toon($('#main'), { soort:'pas', pas:'Lifestyle' }); return; }
    meld(e.message); herstel(); return;
  }
  if(ticket!==version||!W.current())return;
  const kept=painted===open?W.dirty(submitted):{}; DATA=d;
  if(open!==null){
    const r=/^[a-f0-9]{8}$/.test(open)&&d.relaties.find(x=>x&&x.id===open);
    if(r){ detail(d,r); W.publish(r.id); W.restore(kept); painted=open; return true; }
    DATA=null; $('#main').innerHTML='<p>Deze relatie is niet beschikbaar in uw eigen dossier.</p><button class="knop" id="terug">Alle relaties</button>'; $('#terug').onclick=()=>kies(null); herstel(); return;
  }
  let h='';
  if(d.aankomend.length){ h+='<div class="attn"><h2>Binnenkort</h2>'+d.aankomend.map(a=>'<div class="r"><b>'+esc(a.naam)+'</b> · '+esc(a.soort)+' '+tel(a.dagenTot)+'</div>').join('')+'</div>'; }
  h+='<div class="deel">Relatie toevoegen</div><div class="kaart"><h2>Relatie toevoegen</h2><div class="rij"><input class="veld" id="rN" aria-label="Naam" placeholder="naam"><select class="veld" id="rB" aria-label="Band">'+d.banden.map(b=>'<option>'+b+'</option>').join('')+'</select></div><div class="rij"><input class="veld" id="rV" aria-label="Verjaardag" type="date" title="verjaardag"><input class="veld" id="rJ" aria-label="Jubileum" type="date" title="jubileum"></div><div class="rij"><input class="veld" id="rVo" aria-label="Voorkeuren" placeholder="voorkeuren (bijv. houdt van boeken)"><input class="veld" id="rNo" aria-label="Persoonlijke notitie" placeholder="persoonlijke notitie"></div><div class="aandacht-acties"><button class="knop" id="rAdd" data-ds-actie="Relatie bewaren">Relatie bewaren</button></div></div>';
  h+='<div class="deel">Uw relaties</div>';
  h+= d.relaties.length ? d.relaties.map(r=>'<button type="button" class="kaart rel" data-id="'+r.id+'"><span class="b"><span class="nm">'+esc(r.naam)+'</span><span class="meta">'+[r.band,r.verjaardag?'jarig '+md(r.verjaardag):''].filter(Boolean).join(' · ')+'</span></span>'+(r.dagenTot!=null?'<span class="tel'+(r.dagenTot<=30?' snel':'')+'">'+r.volgendeSoort+' '+tel(r.dagenTot)+'</span>':'')+'</button>').join('') : '<div class="kaart"><div class="leeg">Nog geen relaties.</div></div>';
  h+='<div class="deel">Relatiesecretaris</div>'+AIBOX('Bijv. wat geef ik mijn mentor voor zijn jubileum?');
  $('#main').innerHTML=h;
  bindAi('attenties');
  $('#rAdd').onclick=()=>{ const naam=$('#rN').value.trim(); if(!naam)return meld('Naam?'); schrijf('attenties/relatie',{naam,band:$('#rB').value,verjaardag:$('#rV').value,jubileum:$('#rJ').value,voorkeuren:$('#rVo').value,notitie:$('#rNo').value},['rN','rB','rV','rJ','rVo','rNo']); };
  document.querySelectorAll('.rel').forEach(c=>c.onclick=()=>kies(c.dataset.id));
  W.restore(kept); painted=open; return true;
}
function detail(d,r){
  let h='<div class="kaart"><div class="nm aandacht-naam">'+esc(r.naam)+'</div><div class="meta aandacht-meta">'+[r.band,r.verjaardag?'jarig '+md(r.verjaardag):'',r.jubileum?'jubileum '+md(r.jubileum):'',esc(r.voorkeuren),esc(r.notitie)].filter(Boolean).join(' · ')+'</div><div class="rij"><button class="knop stil" id="terug" data-ds-actie="Alle relaties bekijken">← alle relaties</button><button class="knop stil aandacht-verwijder" id="rWeg">Verwijderen</button></div></div>';
  h+='<div class="kaart"><h2>Relatie wijzigen</h2><div class="rij"><input class="veld" id="erN" aria-label="Naam" value="'+esc(r.naam)+'"><select class="veld" id="erB" aria-label="Band">'+d.banden.map(b=>'<option'+(b===r.band?' selected':'')+'>'+b+'</option>').join('')+'</select></div><div class="rij"><input class="veld" id="erV" aria-label="Verjaardag MM-DD" value="'+esc(r.verjaardag)+'" placeholder="verjaardag MM-DD"><input class="veld" id="erJ" aria-label="Jubileum MM-DD" value="'+esc(r.jubileum)+'" placeholder="jubileum MM-DD"></div><div class="rij"><input class="veld" id="erVo" aria-label="Voorkeuren" value="'+esc(r.voorkeuren)+'" placeholder="voorkeuren"><input class="veld" id="erNo" aria-label="Persoonlijke notitie" value="'+esc(r.notitie)+'" placeholder="notitie"></div><div class="aandacht-acties"><button class="knop" id="rBewaar" data-ds-actie="Wijzigingen bewaren">Wijzigingen bewaren</button></div></div>';
  h+=$('#aandachtGift').innerHTML;
  h+='<div class="kaart"><h2>Giftgeschiedenis</h2>'+(r.giften.length?r.giften.map(g=>'<div class="item"><div class="b"><b>'+esc(g.wat)+'</b> <small>'+[esc(g.gelegenheid),g.datum,g.bedrag?euro(g.bedrag):''].filter(Boolean).join(' · ')+'</small></div><button class="weg" aria-label="Gift verwijderen" data-g="'+g.id+'">×</button></div>').join(''):'<div class="leeg">Nog geen giften genoteerd.</div>')+'</div>';
  $('#main').innerHTML=h;
  $('#terug').onclick=()=>kies(null);
  $('#rBewaar').onclick=()=>schrijf('attenties/relatie',{id:r.id,naam:$('#erN').value,band:$('#erB').value,verjaardag:$('#erV').value,jubileum:$('#erJ').value,voorkeuren:$('#erVo').value,notitie:$('#erNo').value},['erN','erB','erV','erJ','erVo','erNo']);
  $('#rWeg').onclick=()=>{ if(confirm('Deze relatie en de giftgeschiedenis verwijderen?'))schrijf('attenties/relatie/weg',{id:r.id},[],true); };
  $('#gAdd').onclick=()=>{ const wat=$('#gW').value.trim(); if(!wat)return meld('Wat gaf u?'); schrijf('attenties/gift',{relatieId:r.id,wat,gelegenheid:$('#gG').value,datum:$('#gD').value,bedrag:$('#gB').value},['gW','gG','gD','gB']); };
  document.querySelectorAll('[data-g]').forEach(b=>b.onclick=()=>schrijf('attenties/gift/weg',{id:b.dataset.g}));
}
laad();

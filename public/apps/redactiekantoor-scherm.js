/* Bestaande redactiecontroller; presentatie via het centrale Design System. */
const $=s=>document.querySelector(s);
const esc=t=>String(t==null?'':t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let TOKEN=null; try{ TOKEN=localStorage.getItem('rtg_office_token'); }catch(e){}
function meld(t){ $('#melding').textContent=t; }
const api=(pad,body)=>fetch('/api/office/'+pad,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+TOKEN},body:JSON.stringify(body||{})}).catch(()=>{throw new Error('Geen verbinding. De uitkomst is niet bevestigd. Controleer het overzicht voordat u opnieuw uitvoert.');}).then(async r=>{const d=await r.json().catch(()=>({}));if(!r.ok){const e=new Error(d.error||'Er ging iets mis.');e.status=r.status;throw e;}return d;});
function inlog(){
  // de inlog is een gesprek met Rahul (shared/kantoorgesprek.js), geen codeveld
  $('#main').innerHTML='<div id="lGesprek"></div>';
  RTGKantoorGesprek.toon($('#lGesprek'), token => {
    TOKEN=token; try{ localStorage.setItem('rtg_office_token',TOKEN);}catch(e){} laad();
  });
}
let TAB='schrijf', D=null;
/* Uitvoer volgt het geopende register; externe nieuwstips zijn geen eigen register. */
if(window.RTGUitvoer) RTGUitvoer.bron(function(){
  if(!D) return null;
  if(TAB==='schrijf') return { naam:'artikelen', kolommen:['kop','rubriek','auteur','status','aangemaakt'],
    rijen:(D.artikelen||[]).map(function(a){
      return [a.kop||'', a.rubriek||'', a.auteur||'', a.status||'', String(a.at||'').slice(0,10)]; }) };
  if(TAB==='druk') return { naam:'edities', kolommen:['titel','soort','datum','stukken','oplage','status'],
    rijen:(D.edities||[]).map(function(e){
      return [e.titel||'', e.soort||'', e.datum||'', (e.artikelIds||[]).length, e.oplage||0, e.status||'']; }) };
  return null;
});
async function laad(){
  try{ D=await api('redactie'); }catch(e){ if(e.status===401){ TOKEN=null; return inlog(); } $('#main').innerHTML='<div class="leeg">Kon de redactie niet laden.</div>'; return; }
  const ps=D.perStatus||{};
  let h='<div class="kpis">'
    +'<div class="kpi"><b>'+(ps.concept||0)+'</b><span>Concepten</span></div>'
    +'<div class="kpi"><b>'+(ps.eindredactie||0)+'</b><span>Eindredactie</span></div>'
    +'<div class="kpi"><b>'+(ps.gepubliceerd||0)+'</b><span>Gepubliceerd</span></div>'
    +'<div class="kpi"><b>'+D.edities.length+'</b><span>Edities</span></div>'
    +'<div class="kpi"><b>'+D.edities.filter(e=>e.status==='gedrukt').length+'</b><span>Gedrukt</span></div></div>';
  h+='<div class="tabs">'+[['schrijf','Schrijftafel'],['druk','Drukkerij'],['tips','Nieuwstips']].map(([t,n])=>'<button class="tab'+(TAB===t?' aan':'')+'" data-ds-actie="'+n+' bekijken" aria-pressed="'+(TAB===t)+'" data-t="'+t+'">'+n+'</button>').join('')+'</div>';
  h+='<section class="paneel'+(TAB==='schrijf'?' aan':'')+'" id="p-schrijf" tabindex="-1"></section><section class="paneel'+(TAB==='druk'?' aan':'')+'" id="p-druk" tabindex="-1"></section><section class="paneel'+(TAB==='tips'?' aan':'')+'" id="p-tips" tabindex="-1"></section>';
  $('#main').innerHTML=h;
  document.querySelectorAll('.tab').forEach(b=> b.onclick=()=>{ TAB=b.dataset.t; laad().then(()=>{const doel=$('#p-'+TAB);if(doel){doel.focus();doel.scrollIntoView({block:'start'});}}); });
  if(TAB==='schrijf') schrijftafel();
  if(TAB==='druk') drukkerij();
  if(TAB==='tips') tips();
}
function schrijftafel(){
  const rub=D.rubrieken.map(r=>'<option>'+r+'</option>').join('');
  let h='<div class="item"><h3>Nieuw stuk</h3><div class="rij"><input class="veld " id="nOnd" aria-label="Onderwerp of kop" placeholder="Onderwerp of kop"><select class="veld" id="nRub" aria-label="Rubriek">'+rub+'</select></div>'
    +'<div class="rij"><button class="knop" id="nAi">Maak een conceptkaart</button><button class="knop stil" id="nLeeg">Leeg stuk</button></div><div class="uit" id="nUit" hidden></div></div>';
  h+= D.artikelen.length ? D.artikelen.map(a=>{
    const acties='<div class="rij">'
      +(a.status==='concept'?'<button class="knop stil" data-st="eindredactie" data-id="'+a.id+'">→ eindredactie</button>':'')
      +(a.status==='eindredactie'?'<button class="knop" data-st="gepubliceerd" data-id="'+a.id+'">Publiceren (uw besluit)</button><button class="knop stil" data-st="concept" data-id="'+a.id+'">← terug</button>':'')
      +(a.status!=='gepubliceerd'?'<button class="knop stil" data-red="'+a.id+'">controlelijst eindredactie</button><button class="knop rood" aria-label="Verwijder concept" data-weg="'+a.id+'">×</button>':'')
      +'</div>';
    return '<div class="item"><h4>'+esc(a.kop)+' <span class="status '+esc(a.status)+'">'+esc(a.status)+'</span></h4><div class="meta">['+esc(a.rubriek)+'] door '+esc(a.auteur)+(a.intro?' · '+esc(a.intro):'')+'</div>'+acties+'<div class="uit" id="red-'+a.id+'" hidden></div></div>';
  }).join('') : '<div class="leeg">Nog geen artikelen.</div>';
  $('#p-schrijf').innerHTML=h;
  $('#nAi').onclick=async()=>{ const o=$('#nOnd').value.trim(); if(!o) return meld('Waarover?');
    $('#nUit').hidden=false; $('#nUit').textContent='Conceptkaart wordt voorbereid…';
    try{ const r=await api('redactie/ai/schrijf',{onderwerp:o,rubriek:$('#nRub').value});
      await api('redactie/artikel/maak',{kop:r.kop,intro:r.intro,tekst:r.tekst,rubriek:$('#nRub').value,auteur:r.handmatig?'Handmatige conceptkaart':'AI-concept'});
      meld(r.handmatig?'Handmatige conceptkaart op de schrijftafel gezet; vul de velden en bronnen aan.':'Modelconcept op de schrijftafel gezet; controleer de feiten.'); laad();
    }catch(e){ $('#nUit').textContent=e.message; } };
  $('#nLeeg').onclick=async()=>{ const o=$('#nOnd').value.trim(); if(!o) return meld('Geef het stuk een kop.');
    try{ await api('redactie/artikel/maak',{kop:o,rubriek:$('#nRub').value}); laad(); }catch(e){ meld(e.message); } };
  document.querySelectorAll('[data-st]').forEach(b=> b.onclick=async()=>{ try{ await api('redactie/artikel/status',{id:b.dataset.id,status:b.dataset.st}); meld(b.dataset.st==='gepubliceerd'?'Gepubliceerd; het staat nu in de Nieuws-app.':'Status bijgewerkt.'); laad(); }catch(e){ meld(e.message); } });
  document.querySelectorAll('[data-red]').forEach(b=> b.onclick=async()=>{ const box=$('#red-'+b.dataset.red); box.hidden=false; box.textContent='Controlelijst wordt samengesteld…';
    try{ const r=await api('redactie/ai/redactie',{id:b.dataset.red}); box.textContent=(r.handmatig?'Handmatige regelcontrole; geen model gebruikt.\n\n':'')+r.redactie; }catch(e){ box.textContent=e.message; } });
  document.querySelectorAll('[data-weg]').forEach(b=> b.onclick=async()=>{ if(!confirm('Dit stuk verwijderen?'))return; try{ await api('redactie/artikel/verwijder',{id:b.dataset.weg}); laad(); }catch(e){ meld(e.message); } });
}
function drukkerij(){
  const gepub=D.artikelen.filter(a=>a.status==='gepubliceerd');
  let h='<div class="item"><h3>Nieuwe editie</h3><div class="rij"><input class="veld " id="eT" aria-label="Titel van de editie" placeholder="Titel van de editie"><select class="veld" id="eS" aria-label="Soort editie"><option value="krant">krant</option><option value="magazine">magazine</option></select><input class="veld " id="eO" aria-label="Oplage" type="number" placeholder="oplage" value="1000"></div>'
    +'<div class="meta ds-redactieruimte">Kies de gepubliceerde stukken:</div><div class="rij">'+(gepub.length?gepub.map(a=>'<label class="ds-redactiekeuze"><input type="checkbox" class="kies" value="'+a.id+'"> '+esc(a.kop)+'</label>').join(''):'<span class="leeg">Publiceer eerst een stuk op de schrijftafel.</span>')+'</div>'
    +'<div class="rij"><button class="knop" id="eMaak">Editie samenstellen</button></div></div>';
  h+= D.edities.length ? D.edities.map(e=>{
    const acties='<div class="rij">'
      +(e.status==='samenstellen'?'<button class="knop stil" data-est="ter-perse" data-id="'+e.id+'">→ ter perse</button>':'')
      +(e.status==='ter-perse'?'<button class="knop" data-est="gedrukt" data-id="'+e.id+'">Gedrukt ✓</button>':'')
      +'<button class="knop stil" data-proef="'+e.id+'">drukproef</button></div>';
    return '<div class="item"><h4>'+(e.soort==='magazine'?'':'')+' '+esc(e.titel)+' <span class="status '+esc(e.status)+'">'+esc(e.status)+'</span></h4><div class="meta">'+esc(e.soort)+' · '+e.datum+' · '+e.artikelIds.length+' stukken · oplage '+e.oplage+'</div>'+acties+'<div class="uit" id="proef-'+e.id+'" hidden></div></div>';
  }).join('') : '<div class="leeg">Nog geen edities.</div>';
  $('#p-druk').innerHTML=h;
  $('#eMaak').onclick=async()=>{ const titel=$('#eT').value.trim(); if(!titel) return meld('Titel?');
    const ids=[...document.querySelectorAll('.kies:checked')].map(x=>x.value);
    try{ await api('redactie/editie/maak',{titel,soort:$('#eS').value,oplage:$('#eO').value,artikelIds:ids}); laad(); }catch(e){ meld(e.message); } };
  document.querySelectorAll('[data-est]').forEach(b=> b.onclick=async()=>{ try{ await api('redactie/editie/status',{id:b.dataset.id,status:b.dataset.est}); laad(); }catch(e){ meld(e.message); } });
  document.querySelectorAll('[data-proef]').forEach(b=> b.onclick=async()=>{ const box=$('#proef-'+b.dataset.proef); box.hidden=!box.hidden; if(!box.hidden&&!box.textContent){ try{ const r=await api('redactie/drukproef',{id:b.dataset.proef}); box.textContent=r.blad; }catch(e){ box.textContent=e.message; } } });
}
async function tips(){
  $('#p-tips').innerHTML='<div class="leeg">De nieuwstips-wand laadt…</div>';
  try{ const r=await api('redactie/nieuwstips');
    $('#p-tips').innerHTML='<div class="meta ds-redactieruimte">Verhaal-ideeen uit het hele platform: wat leeft er bij de leden (Pulse), wat kondigt het Rijk aan, en wat hebben de ontwerpbureaus uitgewerkt (de Ideeenkamer).</div>'
      +(r.tips.length?r.tips.map(t=>'<div class="item tip"><h4>'+esc(t.icoon)+' '+esc(t.bron)+'</h4><div class="meta">'+esc(t.tip)+'</div></div>').join(''):'<div class="leeg">Nog geen tips; het platform is stil.</div>');
  }catch(e){ $('#p-tips').innerHTML='<div class="leeg">'+esc(e.message)+'</div>'; }
}
TOKEN?laad():inlog();

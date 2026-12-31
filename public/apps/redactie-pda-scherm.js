/* Bestaande redactiecontroller; presentatie via het centrale Design System. */
const $=s=>document.querySelector(s);
const esc=t=>String(t==null?'':t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let TOKEN=null; try{ TOKEN=localStorage.getItem('rtg_sup_token'); }catch(e){}
const api=(pad,body)=>fetch('/api/supplier/redactie/'+pad,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+TOKEN},body:JSON.stringify(body||{})}).catch(()=>{throw new Error('Geen verbinding. De uitkomst is niet bevestigd. Controleer het overzicht voordat u opnieuw uitvoert.');}).then(async r=>{const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Er ging iets mis.');return d;});
function meld(t){ $('#melding').textContent=t; }
let RUBRIEKEN=[], STAND=null;
async function laad(){ try{ const s=await api('staat'); STAND=s; RUBRIEKEN=s.rubrieken||[]; render(s); }catch(e){ meld(e.message); } }
/* Meenemen (shared/uitvoer.js): de verslaggever neemt zijn recente stukken mee
   met de velden los -- kop, rubriek, status, gelezen, datum -- en niet de regel
   "Rubriek · 12 gelezen" die op het scherm staat. Precies de tien die de PDA
   toont, want wat u ziet is wat u meeneemt. */
if(window.RTGUitvoer) RTGUitvoer.bron(function(){
  if(!STAND) return null;
  return { naam:'artikelen', kolommen:['kop','rubriek','status','gelezen','bijgewerkt'],
    rijen:(STAND.recent||[]).slice(0,10).map(function(a){
      return [a.titel||'', a.rubriek||'', a.status||'', a.gelezen||0, String(a.bij||'').slice(0,10)]; }) };
});
function render(s){
  const opts=RUBRIEKEN.map(r=>'<option>'+esc(r)+'</option>').join('');
  $('#hoofd').innerHTML='<nav class="ds-redactieacties" aria-label="In uw verslag"><button type="button" data-ds-actie="Verslag voorbereiden" data-redactiedoel="titel">Verslag voorbereiden</button><button type="button" data-ds-actie="Recente stukken bekijken" data-redactiedoel="recent">Recente stukken bekijken</button></nav><div class="kaart ds-focusvlak"><h2 class="">Snel vanaf locatie</h2><p class="hint">Leg uw verslag vast. Bewaar een concept en controleer de feiten voordat u publiceert.</p>'+
    '<label class="lab" for="titel">Kop</label><input id="titel" maxlength="160" placeholder="Wat gebeurt er?">'+
    '<label class="lab" for="rubriek">Rubriek</label><select id="rubriek">'+opts+'</select>'+
    '<label class="lab" for="tekst">Tekst</label><textarea id="tekst" rows="6" maxlength="20000" placeholder="Korte verslaggeving…"></textarea>'+
    '<button class="knop prim" id="pub">Publiceer nu</button>'+
    '<button class="knop stil" id="concept">Bewaar als concept</button></div>'+
    '<div class="kaart"><h2 class="">Recent</h2><div class="ds-redactieruimte" id="recent" tabindex="-1"></div></div>';
  $('#pub').addEventListener('click',()=>verstuur(true));
  $('#concept').addEventListener('click',()=>verstuur(false));
  const r=$('#recent'); const lijst=(s.recent||[]).slice(0,10);
  if(!lijst.length){ r.innerHTML='<div class="hint">Nog niets geplaatst.</div>'; return; }
  r.innerHTML=''; lijst.forEach(a=>{
    const el=document.createElement('div'); el.className='art';
    el.innerHTML='<div class="t"><b>'+esc(a.titel)+'</b><small>'+esc(a.rubriek)+' · '+(a.gelezen||0)+' gelezen</small></div><span class="badge '+(a.status==='live'?'live">Live':'concept">Concept')+'</span>';
    const b=document.createElement('button'); b.className='mini'; b.textContent=a.status==='live'?'Concept':'Publiceer';
    b.addEventListener('click',async()=>{ try{ await api(a.status==='live'?'artikel/concept':'artikel/publiceer',{id:a.id}); laad(); }catch(e){meld(e.message);} });
    el.appendChild(b); r.appendChild(el);
  });
}
async function verstuur(publiceren){
  const titel=$('#titel').value.trim(); if(!titel){ meld('Geef een kop.'); return; }
  const body={titel,rubriek:$('#rubriek').value,inhoud:$('#tekst').value};
  try{ if(publiceren) await api('snel',body); else await api('artikel/bewaar',body); meld(publiceren?'Gepubliceerd.':'Concept bewaard.'); laad(); }
  catch(e){ meld(e.message); }
}
if(!TOKEN){ $('#hoofd').innerHTML='<div class="inlog"><h2 class="">Log in op de zaak-app</h2><p class="hint ds-redactieruimte">De verslaggevers-PDA hoort bij je nieuwsbedrijf.</p><p class="ds-redactieruimte"><a href="/apps/leverancier.html">Naar de zaak-app →</a></p></div>'; }
else laad();

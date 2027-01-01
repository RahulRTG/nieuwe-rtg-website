/* RTG AI-kantoor: bestaande controller, gescheiden van de presentatie. */
const $ = s => document.querySelector(s);
const meld = t => { $('#kantoorMelding').textContent = t; };
const esc = t => String(t==null?'':t).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let TOKEN = null; try { TOKEN = localStorage.getItem('rtg_office_token'); } catch(e){}
const api = (pad, body) => fetch('/api/office/' + pad, { method:'POST', headers:{'Content-Type':'application/json', Authorization:'Bearer '+TOKEN}, body: JSON.stringify(body||{}) })
  .catch(() => { throw new Error('Geen verbinding. De actuele uitkomst is niet bevestigd. Controleer het journaal voordat u opnieuw uitvoert.'); })
  .then(async r => { const d = await r.json().catch(()=>({})); if(!r.ok){ if(r.status===401){ TOKEN=null; start(); } throw new Error(d.error||'Er ging iets mis.'); } return d; });

function start(){
  $('#vLogin').hidden = !!TOKEN;
  $('#vAi').hidden = !TOKEN;
  if (TOKEN) { ververs(); verversO(); }
}
// de inlog is een gesprek met Rahul (shared/kantoorgesprek.js), geen codeveld
RTGKantoorGesprek.toon($('#lGesprek'), (token) => {
  TOKEN = token; try { localStorage.setItem('rtg_office_token', TOKEN); } catch(e){}
  start();
});

let S = null;
/* Meenemen: het journaal van de AI is het register van dit scherm -- wat hij
   deed, wanneer, en van welke soort. De app kent dat model zelf, dus geeft hij
   het door in plaats van de gedeelde laag het scherm te laten raden. */
if (window.RTGUitvoer) RTGUitvoer.bron(() => {
  if (!S || !S.journaal || !S.journaal.length) return null;
  return { naam: 'rtgai-journaal',
    kolommen: ['datum', 'tijd', 'soort', 'gebeurtenis'],
    rijen: S.journaal.map(j => {
      const t = new Date(j.at).toISOString();
      return [t.slice(0, 10), t.slice(11, 16), j.soort, j.tekst];
    }) };
});
async function ververs(){
  try { S = await api('rtgai'); } catch(e){ meld(e.message); return; }
  const f = $('#fase');
  f.className = 'fase ' + (S.fase === 'aan-het-roer' ? 'roer' : S.fase === 'klaar-voor-roer' ? 'klaar' : 'meelezen');
  f.textContent = S.fase === 'aan-het-roer' ? 'Aan het roer' : S.fase === 'klaar-voor-roer' ? 'Klaar voor het roer' : 'Leest mee';
  $('#sinds').textContent = S.roerSinds ? 'aan het roer sinds ' + new Date(S.roerSinds).toLocaleTimeString(document.documentElement.lang || navigator.language) : 'traint sinds ' + new Date(S.gestart).toLocaleDateString(document.documentElement.lang || navigator.language);
  $('#pct').textContent = S.gereedheid.procent + '%';
  $('#meter').style.width = S.gereedheid.procent + '%';
  $('#meterUit').textContent = 'dekking ' + Math.round(S.gereedheid.dekking*100) + '% (' + S.domeinen + ' van ' + S.drempels.domeinen + ' domeinen) · ervaring ' + Math.round(S.gereedheid.ervaring*100) + '% (' + S.waarnemingen + ' van ' + S.drempels.waarnemingen + ')';
  $('#tWaar').textContent = S.waarnemingen.toLocaleString(document.documentElement.lang || navigator.language);
  $('#tDom').textContent = S.domeinen;
  $('#tRondes').textContent = S.rondes;
  $('#tRoer').textContent = S.roerRondes;
  $('#kRoer').disabled = S.fase !== 'klaar-voor-roer';
  $('#kRoer').hidden = S.fase === 'aan-het-roer';
  $('#kTerug').hidden = S.fase !== 'aan-het-roer';
  $('#journaal').innerHTML = (S.journaal || []).map(j =>
    '<div class="'+esc(j.soort)+'"><span class="s-1pv2lmv">'+new Date(j.at).toLocaleTimeString(document.documentElement.lang || navigator.language)+'</span> · '+esc(j.tekst)+'</div>').join('') || '<div>De AI leest rustig mee; het journaal vult zich vanzelf.</div>';
}
/* ---- de Onderzoeker: de tweede AI, gebouwd door de eerste ---- */
let O = null;
async function verversO(){
  try { O = await api('onderzoeker'); } catch(e){ meld(e.message); return; }
  const klaar = O.fase === 'onderzoeksklaar';
  const f = $('#oFase');
  f.className = 'fase ' + (klaar ? 'klaar' : 'meelezen');
  f.textContent = klaar ? 'Onderzoeksklaar' : 'In ontwikkeling';
  $('#oBouw').disabled = klaar;
  $('#oBouwUit').textContent = klaar ? 'af: alle ' + O.bouwplan + ' bouwstappen gedaan' : 'bouwstap ' + O.bouwstappen + ' van ' + O.bouwplan;
  $('#oGo').disabled = !klaar;
  $('#oLog').innerHTML = (O.rapporten || []).map(r =>
    '<div><button class="oOpen s-1xjix7q" data-id="'+esc(r.id)+'">'+new Date(r.gestart).toLocaleTimeString(document.documentElement.lang || navigator.language)+' · '+esc(r.vraag)+'</button> <span class="s-1pv2lmv">('+r.stappen+' stappen)</span></div>').join('') +
    (O.logboek || []).map(j => '<div class="'+esc(j.soort)+'"><span class="s-1pv2lmv">'+new Date(j.at).toLocaleTimeString(document.documentElement.lang || navigator.language)+'</span> · '+esc(j.tekst)+'</div>').join('') || '<div>De Onderzoeker wacht op zijn eerste bouwstap.</div>';
  document.querySelectorAll('.oOpen').forEach(b => b.addEventListener('click', async () => {
    try { const r = await api('onderzoeker/rapport', { id: b.dataset.id }); toonRapport(r.rapport); } catch(e){ meld(e.message); }
  }));
}
function werkkaartOnderzoek(k){
  if(!k) return '';
  const velden=(k.velden||[]).map(v=>'<li><b>'+esc(v.label)+'</b>'+ (v.verplicht?' · verplicht':'') +'<br><span class="s-1pv2lmv">'+esc(v.uitleg)+'</span></li>').join('');
  const volgende=(k.volgende||[]).map(v=>esc(v.label)).join(' · ');
  return '<div class="regel"><b>AI-vrije werkmodus · '+esc(k.titel||'Handmatig verder')+'</b><br>'+esc(k.beperking||'')+
    (velden?'<ul>'+velden+'</ul>':'')+(volgende?'<span class="s-1pv2lmv">'+volgende+'</span>':'')+'</div>';
}
function toonRapport(r){
  $('#oRapport').innerHTML = '<div class="klaar s-1sfr7pa">Rapport · '+esc(r.vraag)+'</div>' +
    r.stappen.filter(st => st.soort !== 'analyse').map(st => '<div><b class="s-1pv2lmv">stap '+st.nr+' · '+esc(st.soort)+'</b> · '+esc(st.tekst)+'</div>').join('') +
    '<div><b class="s-1pv2lmv">de analyse'+(r.modus==='handmatig'?' · handmatig':'')+'</b> · '+esc(r.analyse)+'</div>' +
    werkkaartOnderzoek(r.werkkaart) +
    '<div class="roer">'+esc(r.advies)+'</div>';
}
$('#oBouw').addEventListener('click', async () => { try { await api('onderzoeker/ontwikkel'); verversO(); ververs(); } catch(e){ meld(e.message); } });
$('#oGo').addEventListener('click', async () => {
  const vraag = $('#oVraag').value.trim(); if (!vraag) return;
  $('#oGo').disabled = true;
  $('#oRapport').innerHTML = '<div>De Onderzoeker werkt zijn stappen af…</div>';
  try { const r = await api('onderzoeker/onderzoek', { vraag }); toonRapport(r.rapport); $('#oVraag').value = ''; }
  catch(e){ $('#oRapport').innerHTML = '<div>'+esc(e.message)+'</div>'; }
  verversO();
});

$('#kRoer').addEventListener('click', async () => { try { await api('rtgai/roer/geef'); ververs(); } catch(e){ meld(e.message); } });
$('#kTerug').addEventListener('click', async () => { try { await api('rtgai/roer/terug'); ververs(); } catch(e){ meld(e.message); } });
$('#kTrain').addEventListener('click', async () => { try { await api('rtgai/train'); ververs(); } catch(e){ meld(e.message); } });
setInterval(() => { if (TOKEN) ververs(); }, 3000);
setInterval(() => { if (TOKEN) verversO(); }, 6000);
start();

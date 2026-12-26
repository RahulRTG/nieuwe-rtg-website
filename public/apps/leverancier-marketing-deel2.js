/* Het marketingscherm, deel twee: DE OCHTEND, DE DRAAIBOEKEN, DE REPURPOSER en
   DE VINDBAARHEID IN DE RTG-BROWSER (server/kern/marketing/vindbaar.js) en
   WAT HET OPLEVERDE (de Post Analyst, server/kern/marketing/analyse.js) en
   FINANCE (server/kern/marketing/finance.js) en SUPPORT (./support.js).

   De ochtend (server/kern/marketing/ochtend.js) is een lezing: hij toont wat
   de balie meestuurt en schrijft niets.

   De draaiboeken voor nurture en win-back (server/kern/marketing/draaiboeken.js,
   MARKETING.md par. 3.2).

   Een draaiboek is een regel en geen lijst: de zaak ziet hier hoeveel
   aangemelde klanten er nu in vallen, nooit wie. Starten legt een voorstel op
   de balie; pas goedkeuren daar verstuurt, aan wie er DAN in valt.

   De Repurposer (server/kern/marketing/hergebruik.js) maakt van een
   goedgekeurd stuk voorstellen voor de andere uitgangen; hij verstuurt niets.

   Deelt $, api, meld en laadBalie met leverancier-marketing.js; dat bestand
   roept toonOchtend en laadDraaiboeken aan. */

/* De uitgangskeuze wordt gedeeld door merkdossier en agentformulier. */
function vulAgentUitgangen() {
  const mogelijk = AGENT_UITGANGEN[$('#agentId').value] || [];
  const kan = mogelijk.filter((u) => dossierUitgangen.includes(u));
  $('#agentUitgang').innerHTML = kan.length
    ? kan.map((u) => '<option value="' + esc(u) + '">' + esc(UITGANG[u]) + '</option>').join('')
    : '<option value="">Zet eerst een passende uitgang aan in het merkdossier</option>';
  $('#agentSchrijf').disabled = !kan.length;
}


function toonOchtend(o) {
  if (!o) { $('#ochtendTitel').textContent = 'De ochtend is niet te lezen.'; $('#ochtend').innerHTML = ''; return; }
  $('#ochtendTitel').textContent = o.kop;
  $('#ochtend').innerHTML = o.regels.map((r) =>
    '<p class="ds-meta" data-regel="' + esc(r.id) + '">' +
      (r.aandacht ? 'Aandacht: ' : r.graad !== 'gemeten' ? 'Niet na te kijken: ' : '') + esc(r.tekst) +
      (r.items || []).filter((i) => i.reden).map((i) => ' (' + esc(UITGANG[i.uitgang] || i.uitgang) + ': ' + esc(i.reden) + ')').join('') +
    '</p>').join('');
}

function dbKeuze() {
  const b = { draaiboek: $('#dbId').value };
  if (b.draaiboek === 'winback') b.dagen = Number($('#dbDagen').value);
  return b;
}
async function telDraaiboek() {
  $('#dbDagenVeld').hidden = $('#dbId').value !== 'winback';
  try {
    const t = await api('/api/supplier/marketing/draaiboek', dbKeuze());
    $('#dbTelling').textContent = t.aantal + ' van de ' + t.aangemeld + (t.aangemeld === 1 ? ' aangemelde klant valt' : ' aangemelde klanten vallen') + ' nu in deze regel.';
  } catch (e) { $('#dbTelling').textContent = e.message; }
}
async function laadDraaiboeken() {
  const d = await api('/api/supplier/marketing/draaiboek', {});
  $('#dbDagen').innerHTML = d.dagen.map((n) => '<option value="' + n + '"' + (n === 90 ? ' selected' : '') + '>' + n + ' dagen</option>').join('');
  await telDraaiboek();
}
async function startDraaiboek() {
  const b = $('#dbStart'); b.disabled = true;
  try {
    const r = await api('/api/supplier/marketing/draaiboek/start', { ...dbKeuze(), onderwerp: $('#dbOnderwerp').value.trim(), kern: $('#dbKern').value.trim() });
    meld('Het draaiboek ligt op de balie; er is nog niets verstuurd. Nu ' + r.aantal + (r.aantal === 1 ? ' ontvanger.' : ' ontvangers.'));
    $('#dbOnderwerp').value = ''; $('#dbKern').value = '';
    await laadBalie();
  } catch (e) { meld(e.message); } finally { b.disabled = false; }
}


function hergebruikKnop(v) {
  if (v.status !== 'goedgekeurd' || v.afgeleidVan || v.factuur || v.gastlijn || v.offerte || v.klus || v.aanvraag || v.kans || v.project || v.reactie || ['gastchat', 'postvak', 'tickets', 'teampost'].includes(v.uitgang)) return '';
  return '<div class="ds-handelingen"><button class="ds-knop ds-knop--stil" type="button" data-hergebruik="1" data-ds-actie="Hergebruiken">Hergebruik voor andere uitgangen</button></div>';
}
async function hergebruik(knop) {
  knop.disabled = true;
  try {
    const r = await api('/api/supplier/marketing/hergebruik', { id: knop.closest('[data-voorstel]').dataset.voorstel });
    const n = r.voorstellen.length;
    meld(n + (n === 1 ? ' nieuw voorstel ligt' : ' nieuwe voorstellen liggen') + ' op de balie; er is nog niets verstuurd.' +
      (r.overgeslagen.length ? ' Overgeslagen: ' + r.overgeslagen.map((o) => UITGANG[o.uitgang] || o.uitgang).join(', ') + ' (ligt er al).' : ''));
  } catch (e) { meld(e.message); }
  await laadBalie();
}

/* ---- vindbaarheid: lezen wat er staat en geteld is; de SEO Writer legt alleen een voorstel op de balie ---- */
async function laadVindbaar() {
  const v = await api('/api/supplier/marketing/vindbaarheid', {});
  $('#vbVoorstel').disabled = !v.site;
  if (!v.site) { $('#vbStand').textContent = v.uitleg; $('#vbHuidig').innerHTML = ''; $('#vbSuggesties').innerHTML = ''; return; }
  $('#vbStand').textContent = v.site.adres + '.rtg' + (v.site.online ? '' : ' (nog niet online)') + ': de laatste 30 dagen ' +
    v.rank.verschenen + ' keer in de zoekresultaten en ' + v.rank.geopend + ' keer geopend, langs welke weg dan ook. Niet gemeten: ' + v.nietGemeten.join(', ') + '.';
  $('#vbHuidig').innerHTML = v.vindbaar
    ? '<p class="ds-meta">Beschrijving: ' + esc(v.vindbaar.beschrijving) + '</p><p class="ds-meta">Trefwoorden: ' + esc(v.vindbaar.trefwoorden.join(', ') || 'geen') + '</p>'
    : '<p class="ds-meta">Er staat nog geen beschrijving en geen trefwoord op uw site.</p>';
  $('#vbSuggesties').innerHTML = v.suggesties.length
    ? '<p class="ds-meta">Suggesties uit uw eigen inhoud: ' + v.suggesties.map((g) => esc(g.term) + ' (' + g.bronnen.map(esc).join(', ') + ')').join(', ') + '. Zoekvraag is niet gemeten.</p>' : '';
}
async function vindbaarVoorstel() {
  const k = $('#vbVoorstel'); k.disabled = true;
  try {
    await api('/api/supplier/marketing/vindbaarheid/voorstel', {});
    meld('De SEO Writer legde een voorstel op de balie; er staat nog niets op uw site.');
    await laadBalie();
  } catch (e) { meld(e.message); } finally { k.disabled = false; }
}

/* ---- wat het opleverde: aantallen per goedgekeurd stuk; wat niet te volgen is, zegt dat met woorden ---- */
async function laadAnalyse() {
  const a = await api('/api/supplier/marketing/analyse', {});
  $('#analyse').innerHTML = (a.resultaten.length
    ? a.resultaten.map((r) => '<p class="ds-meta" data-resultaat="' + esc(r.id) + '">' + esc(UITGANG[r.uitgang] || r.uitgang) +
        (r.agent ? ' &middot; ' + esc(r.agent) : '') + ': ' + (r.graad === 'gemeten' ? '' : 'Niet te volgen: ') + esc(r.tekst) + '</p>').join('')
    : '<p class="ds-meta">Er is nog niets via de balie naar buiten gegaan.</p>') +
    '<p class="ds-meta">Niet gemeten: ' + a.nietGemeten.map(esc).join('; ') + '.</p>';
}

/* De Finance-afdeling (server/kern/marketing/finance.js, MARKETING.md par. 6.5).
   Een knop laat een agent voorstellen op de balie leggen; uitvoeren gebeurt pas
   bij goedkeuren daar. */
/* Support: de vraag van de gast en de spoedvlag bij het antwoordconcept. */
function gastVraag(v) {
  if (v.geblokkeerd) return '<p>' + esc(v.uitgangReden || 'Dit gesprek is niet meer beschikbaar.') + '</p>' +
    (v.status === 'wacht' ? '<button class="ds-knop ds-knop--stil" type="button" data-actie="afwijzen" data-ds-actie="Afwijzen">Afwijzen</button>' : '');
  const g = v.gastlijn;
  if (!g) return '';
  return (g.spoed && g.spoed.length ? '<p class="ds-meta">Spoed: ' + g.spoed.map(esc).join(', ') + '</p>' : '') +
    '<p class="ds-meta">' + esc(g.gast || 'Gast') + ' &middot; ' + esc(g.afdeling || '') + ' schreef:</p>' +
    '<p class="lees">' + esc(g.vraag || '').replace(/\n/g, '<br>') + '</p>';
}
/* Pipeline en Delivery: over welke offerte of klus, en aan welke klant. */
const offerteRegel = (v) => { const o = v.offerte || v.klus || v.aanvraag || v.kans || v.project || v.reactie;
  return o ? '<p class="ds-meta">' + (v.klus ? 'Klus' : v.aanvraag ? 'Mall-vraag' : v.kans ? 'Werk OS-kans' : v.project ? 'Werk OS-project' : v.reactie ? 'Salon-reactie' : 'Offerte') + ' van ' + esc(o.klant || '') + (o.omschrijving ? ': ' + esc(o.omschrijving) : '') + '</p>' : ''; };
async function finance(knop, pad, zin, stand = '#finStand') {
  knop.disabled = true;
  try {
    const r = await api(pad, {});
    $(stand).textContent = zin(r) + modelZin(r.model);
    await laadBalie();
  } catch (e) { $(stand).textContent = e.message; } finally { knop.disabled = false; }
}
const voorstellen = (n) => n + (n === 1 ? ' voorstel' : ' voorstellen');
/* Dit deel laadt vóór het hoofdscript; $ en api bestaan pas na DOMContentLoaded. */
document.addEventListener('DOMContentLoaded', () => {
if (!$('#finHerinner')) return;
$('#supAntwoord').addEventListener('click', (ev) => finance(ev.currentTarget, '/api/supplier/marketing/support/antwoorden',
  (r) => (r.gemaakt ? voorstellen(r.gemaakt) + ' op de balie' + (r.spoed ? ', waarvan ' + r.spoed + ' met spoed.' : '.') : 'Geen nieuwe antwoordconcepten.') +
    (r.overgeslagen ? ' ' + r.overgeslagen + ' gesprekken overgeslagen; bekijk de bestaande voorstellen en de chat.' : '') + (r.bronReden ? ' ' + r.bronReden : ''), '#supStand'));
$('#pipOpvolg').addEventListener('click', (ev) => finance(ev.currentTarget, '/api/supplier/marketing/pipeline/opvolgen',
  (r) => (r.gemaakt ? voorstellen(r.gemaakt) + ' op de balie.' : 'Geen offerte ligt ' + r.drempelDagen + ' dagen of langer zonder opvolging bij een klant.') +
    (r.overgeslagen ? ' ' + r.overgeslagen + ' overgeslagen omdat er al een opvolging wacht of net is goedgekeurd.' : ''), '#pipStand'));
$('#pipVoorbereid').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const uit = $('#pipVoorbereiding');
  try {
    const r = await api('/api/supplier/marketing/pipeline/voorbereiding', { klant: $('#pipKlant').value });
    uit.innerHTML = '<p class="ds-meta">' + esc(r.klant) + '</p>' + (r.punten.length ? r.punten : ['Nog niets dat u moet weten.']).map((p) => '<p class="lees">' + esc(p) + '</p>').join('') +
      '<p class="ds-meta">' + esc(r.nietGemeten) + '</p>';
  } catch (e) { uit.textContent = e.message; }
});
$('#finHerinner').addEventListener('click', (ev) => finance(ev.currentTarget, '/api/supplier/marketing/finance/herinneringen',
  (r) => (r.gemaakt ? voorstellen(r.gemaakt) + ' op de balie.' : 'Geen nieuwe herinneringen: er is geen vervallen factuur zonder recente herinnering.') +
    (r.overgeslagen ? ' ' + r.overgeslagen + ' overgeslagen omdat er al een herinnering wacht of net is goedgekeurd.' : '')));
$('#finKoppel').addEventListener('click', (ev) => finance(ev.currentTarget, '/api/supplier/marketing/finance/koppelen',
  (r) => (r.gemaakt ? voorstellen(r.gemaakt) + ' op de balie.' : 'Geen nieuwe koppelingen.') +
    (r.nietEenduidig ? ' ' + r.nietEenduidig + ' betaling' + (r.nietEenduidig === 1 ? ' past' : 'en passen') + ' bij meer dan een factuur; die koppelt u zelf bij Facturen.' : '')));
});

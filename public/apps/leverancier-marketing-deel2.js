/* Het marketingscherm, deel twee: DE OCHTEND, DE DRAAIBOEKEN, DE VINDBAARHEID IN DE
   RTG-BROWSER (server/kern/marketing/vindbaar.js), WAT HET OPLEVERDE (de Post Analyst,
   ./analyse.js) en DE KNOPPEN VAN DE AFDELINGEN (Finance, Support, Pipeline, Delivery,
   Outreach en de Comment & DM-agent).

   De ochtend (server/kern/marketing/ochtend.js) is een lezing: hij toont wat de balie
   meestuurt en schrijft niets.

   Een draaiboek (server/kern/marketing/draaiboeken.js, MARKETING.md par. 3.2) is een
   regel en geen lijst: de zaak ziet hier hoeveel aangemelde klanten er nu in vallen,
   nooit wie. Starten legt een voorstel op de balie; pas goedkeuren daar verstuurt, aan
   wie er DAN in valt.

   WAT ER OVERGESLAGEN WERD ZEGT DE SERVER (server/kern/marketing/telling.js). Het scherm
   bedacht die reden eerst zelf, en dan klopte hij niet altijd.

   Deelt $, esc, api, deel en UITGANG met leverancier-marketing.js, en verstuurd met
   leverancier-marketing-werk.js. */

function toonOchtend(o) {
  if (!o) { $('#ochtendTitel').textContent = 'De ochtend is niet te lezen.'; $('#ochtend').innerHTML = ''; return; }
  $('#ochtendTitel').textContent = o.kop;
  $('#ochtend').innerHTML = o.regels.map((r) =>
    '<p class="ds-meta" data-regel="' + esc(r.id) + '">' +
      (r.aandacht ? 'Aandacht: ' : r.graad !== 'gemeten' ? 'Niet na te kijken: ' : '') + esc(r.tekst) +
      (r.items || []).filter((i) => i.reden).map((i) => ' (' + esc(UITGANG[i.uitgang] || i.uitgang) + ': ' + esc(i.reden) + ')').join('') +
    '</p>').join('') + ((o.nietGeteld || []).length ? '<p class="ds-meta">Niet geteld: ' + o.nietGeteld.map(esc).join('; ') + '.</p>' : '');
}

/* ---- draaiboeken ---- */
function dbKeuze() {
  const b = { draaiboek: $('#dbId').value };
  if (b.draaiboek === 'winback') b.dagen = Number($('#dbDagen').value);
  return b;
}
async function telDraaiboek() {
  $('#dbDagenVeld').hidden = $('#dbId').value !== 'winback';
  try {
    const t = await api('/api/supplier/marketing/draaiboek', dbKeuze());
    $('#dbTelling').textContent = t.tekst; // onder de vijf staat er geen getal (server/kern/kleinaantal.js)
  } catch (e) { $('#dbTelling').textContent = zinVan(e.message); }
}
async function laadDraaiboeken() {
  const d = await api('/api/supplier/marketing/draaiboek', {});
  $('#dbDagen').innerHTML = d.dagen.map((n) => '<option value="' + n + '"' + (n === 90 ? ' selected' : '') + '>' + n + ' dagen</option>').join('');
  await telDraaiboek();
}
async function startDraaiboek() {
  const b = $('#dbStart'), leeg = verstuurd('#dbOnderwerp', '#dbKern'); b.disabled = true;
  try {
    const r = await api('/api/supplier/marketing/draaiboek/start', { ...dbKeuze(), onderwerp: $('#dbOnderwerp').value.trim(), kern: $('#dbKern').value.trim() });
    $('#dbStand').textContent = 'Het draaiboek ligt op de balie; er is nog niets verstuurd. ' + r.tekst;
    leeg();
    await laadBalie();
  } catch (e) { $('#dbStand').textContent = zinVan(e.message); } finally { b.disabled = false; }
}

/* ---- vindbaarheid: lezen wat er staat en geteld is; de SEO Writer legt alleen een voorstel op de balie ---- */
async function laadVindbaar() {
  const v = await api('/api/supplier/marketing/vindbaarheid', {});
  $('#vbVoorstel').disabled = !v.site;
  if (!v.site) { $('#vbStand').textContent = v.uitleg; $('#vbHuidig').innerHTML = ''; $('#vbGezocht').innerHTML = ''; return; }
  $('#vbStand').textContent = v.site.adres + '.rtg' + (v.site.online ? '' : ' (nog niet online)') + ': de laatste 30 dagen ' +
    v.rank.verschenen + ' keer in de zoekresultaten en ' + v.rank.geopend + ' keer geopend, langs welke weg dan ook. Niet gemeten: ' + v.nietGemeten.join(', ') + '.';
  $('#vbHuidig').innerHTML = v.vindbaar
    ? '<p class="ds-meta">Beschrijving: ' + esc(v.vindbaar.beschrijving) + '</p><p class="ds-meta">Trefwoorden: ' + esc(v.vindbaar.trefwoorden.join(', ') || 'geen') + '</p>'
    : '<p class="ds-meta">Er staat nog geen beschrijving en geen trefwoord op uw site.</p>';
  $('#vbGezocht').innerHTML = v.suggesties.length
    ? '<p class="ds-meta">Suggesties uit uw eigen inhoud: ' + v.suggesties.map((g) => esc(g.term) + ' (' + g.bronnen.map(esc).join(', ') + ')').join(', ') + '. Zoekvraag is niet gemeten.</p>' : '';
}
async function vindbaarVoorstel() {
  const k = $('#vbVoorstel'); k.disabled = true;
  try {
    await api('/api/supplier/marketing/vindbaarheid/voorstel', {});
    $('#vbUit').textContent = 'De SEO Writer legde een voorstel op de balie; er staat nog niets op uw site.';
    await laadBalie();
  } catch (e) { $('#vbUit').textContent = zinVan(e.message); } finally { k.disabled = false; }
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

/* ---- de afdelingen: een knop laat een agent voorstellen op de balie leggen; uitvoeren gebeurt pas bij goedkeuren daar ---- */
async function laat(knop, pad, stand, zin) {
  knop.disabled = true;
  /* Een eigen model denkt seconden na over elke tekst (server/kern/marketing/proza.js). De
     voorstellen staan dan al vast: u ziet ze meteen, en ook als het antwoord uitblijft. */
  let tekst = '';
  const klok = setTimeout(() => {
    $(stand).textContent = 'Nog bezig. Wat er al ligt staat op de balie, en u kunt daar gewoon verder.';
    laadBalie();
  }, 1500);
  try {
    const r = await api('/api/supplier/marketing/' + pad, {});
    tekst = zin(r) + (r.waarom ? ' ' + r.waarom : '') + modelZin(r.model);
  } catch (e) { tekst = zinVan(e.message); }
  clearTimeout(klok);
  $(stand).textContent = tekst;
  await laadBalie();
  knop.disabled = false;
}
/* Knop, deur, waar de uitkomst komt te staan, en wat er staat als er niets te doen was. */
const AFDELING = [
  ['#finHerinner', 'finance/herinneringen', '#finStand', 'Er is geen vervallen factuur die nu een herinnering nodig heeft.'],
  ['#finKoppel', 'finance/koppelen', '#finStand', 'Er is geen betaling die nu eenduidig bij een open factuur past.'],
  ['#supAntwoord', 'support/antwoorden', '#supStand', 'Er wacht niemand op een antwoord dat nog niet op de balie ligt.'],
  ['#pipOpvolg', 'pipeline/opvolgen', '#pipStand', (r) => 'Er ligt geen offerte ' + r.drempelDagen + ' dagen of langer bij een klant die nu een opvolging nodig heeft.'],
  ['#delKickoff', 'delivery/kickoff', '#delStand', 'Er is geen lopende klus die nu een kickoff nodig heeft.'],
  ['#delUpdate', 'delivery/updates', '#delStand', 'Er is geen klus aan een update toe.'],
  ['#outOpener', 'outreach/openers', '#outStand', 'Er is geen open vraag in de Mall die nu een reactie nodig heeft.'],
  ['#stReacties', 'salon/reacties', '#stStand', 'Er is geen reactie die nu een antwoord nodig heeft.']
];
const oogst = (leeg) => (r) => (!r.gemaakt ? (typeof leeg === 'function' ? leeg(r) : leeg)
  : r.gemaakt + (r.gemaakt === 1 ? ' voorstel' : ' voorstellen') + ' op de balie' + (r.spoed ? ', waarvan ' + r.spoed + ' met spoed' : '') + '.');

/* De scripts laden voor DOMContentLoaded; $ en api bestaan pas als ook het hoofdscript er is. */
document.addEventListener('DOMContentLoaded', () => {
  if (!$('#finHerinner')) return;
  for (const [knop, pad, stand, leeg] of AFDELING) $(knop).addEventListener('click', (ev) => laat(ev.currentTarget, pad, stand, oogst(leeg)));
  $('#dbId').addEventListener('change', telDraaiboek);
  $('#dbDagen').addEventListener('change', telDraaiboek);
  $('#dbStart').addEventListener('click', startDraaiboek);
  $('#vbVoorstel').addEventListener('click', vindbaarVoorstel);
  $('#pipVoorbereid').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const uit = $('#pipVoorbereiding');
    try {
      const r = await api('/api/supplier/marketing/pipeline/voorbereiding', { klant: $('#pipKlant').value });
      uit.innerHTML = '<p class="ds-meta">' + esc(r.klant) + '</p>' + (r.punten.length ? r.punten : ['Nog niets dat u moet weten.']).map((p) => '<p class="lees">' + esc(p) + '</p>').join('') +
        '<p class="ds-meta">' + esc(r.nietGemeten) + '</p>';
    } catch (e) { uit.textContent = zinVan(e.message); }
  });
});

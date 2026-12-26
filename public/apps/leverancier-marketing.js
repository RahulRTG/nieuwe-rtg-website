/* Marketingbalie, agents en merkdossier voor de zaakmanager (MARKETING.md par. 4).
   De server bewaakt toegang, huisregels en uitgangen. Dit scherm
   toont die uitkomsten en bindt elk besluit aan de gelezen concepttekst. */

const $ = (s) => document.querySelector(s);
const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let TOKEN = null; try { TOKEN = localStorage.getItem('rtg_sup_token'); } catch (e) {}

const UITGANG = { salon: 'De Salon', website: 'Website', rtmail: 'RTMAIL', extern: 'Extern (zelf plaatsen)', facturen: 'Finance', gastchat: 'Support', postvak: 'Support', tickets: 'Support', teampost: 'Support', offertes: 'Pipeline', kansen: 'Pipeline (zelf versturen)', klussen: 'Delivery', projecten: 'Delivery (zelf versturen)', aanvragen: 'Outreach', salonreacties: 'Salon-reactie' };
const STATUS = { wacht: 'Wacht op u', goedgekeurd: 'Goedgekeurd', afgewezen: 'Afgewezen' };
const AGENT_UITGANGEN = { post: ['salon', 'extern'], mail: ['rtmail'], pagina: ['website'] };
let dossierVersie = 0;
let dossierUitgangen = [];
let gezieneConcepten = new Map();

function meld(t) {
  const m = $('#melding'); m.textContent = t; m.classList.add('toon');
  clearTimeout(m._t); m._t = setTimeout(() => { m.classList.remove('toon'); }, 3200);
}
const api = (pad, body) => fetch(pad, {
  method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + TOKEN },
  body: JSON.stringify(body || {})
}).then(async (r) => {
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const f = new Error(d.error || 'Er ging iets mis.'); f.treffers = d.treffers; throw f; }
  return d;
});
const regels = (id) => $(id).value.split('\n').map((s) => s.trim()).filter(Boolean);

/* ---- merkdossier ---- */
async function laadDossier() {
  const d = await api('/api/supplier/marketing/dossier', {});
  dossierVersie = d.versie;
  const h = d.dossier;
  dossierUitgangen = h ? h.uitgangen : [];
  $('#dossierStand').textContent = h
    ? 'Versie ' + h.versie + ', vastgelegd door ' + h.door + ' op ' + new Date(h.op).toLocaleDateString(document.documentElement.lang || undefined) + '.'
    : 'Nog geen merkdossier. Leg het eerst vast: elke opzet wordt erop gebouwd.';
  $('#dosVorm').value = (h && h.voice.aanspreekvorm) || 'u';
  $('#dosWel').value = h ? h.voice.welWoorden.join('\n') : '';
  $('#dosNiet').value = h ? h.voice.nietWoorden.join('\n') : '';
  $('#dosRegels').value = h ? h.regels.join('\n') : '';
  $('#dosPubliek').value = h ? h.publiek : '';
  $('#dosUitgangen').innerHTML = d.keuzes.uitgangen.map((u) =>
    '<button class="ds-keuze" type="button" data-uitgang="' + esc(u) + '" aria-pressed="' + (dossierUitgangen.includes(u) ? 'true' : 'false') + '">' +
    esc(UITGANG[u] || u) + '</button>').join('');
  $('#huisregels').innerHTML = '<p>Huisregels van RTG, die u niet kunt uitzetten:</p>' +
    d.huisregels.map((r) => '<p>&middot; ' + esc(r.regel) + '</p>').join('');
  vulAgentUitgangen();
}

async function bewaarDossier() {
  const b = $('#dosBewaar'); b.disabled = true;
  try {
    await api('/api/supplier/marketing/dossier/zet', {
      versie: dossierVersie,
      voice: { aanspreekvorm: $('#dosVorm').value, welWoorden: regels('#dosWel'), nietWoorden: regels('#dosNiet') },
      regels: regels('#dosRegels'),
      publiek: $('#dosPubliek').value.trim(),
      uitgangen: [...document.querySelectorAll('#dosUitgangen [aria-pressed="true"]')].map((k) => k.dataset.uitgang)
    });
    meld('Het merkdossier is bewaard.');
    await laadDossier();
  } catch (e) { meld(e.message); } finally { b.disabled = false; }
}

/* ---- agent ---- */

async function laatSchrijven() {
  const b = $('#agentSchrijf'); b.disabled = true;
  try {
    const r = await api('/api/supplier/marketing/agent', {
      agent: $('#agentId').value, uitgang: $('#agentUitgang').value,
      onderwerp: $('#agentOnderwerp').value.trim(), kern: $('#agentKern').value.trim(), oproep: $('#agentOproep').value.trim()
    });
    meld((r.werkwijze === 'lokaal model' ? 'Het voorstel ligt op de balie. ' : 'De opzet ligt op de balie. ') + (r.uitleg || ''));
    $('#agentOnderwerp').value = ''; $('#agentKern').value = ''; $('#agentOproep').value = '';
    await laadBalie();
  } catch (e) { meld(e.message); } finally { vulAgentUitgangen(); }
}

/* ---- balie ---- */
function kaart(v) {
  const wacht = v.status === 'wacht' && !v.geblokkeerd;
  const treffers = (v.treffers || []).map((t) => '<p class="ds-meta">Raakt een regel: ' + esc(t.regel || t.id || '') +
    (t.gevonden ? ' (&ldquo;' + [].concat(t.gevonden).map(esc).join('&rdquo;, &ldquo;') + '&rdquo;)' : '') + '</p>').join('');
  const na = v.status === 'goedgekeurd'
    ? '<p class="ds-meta">' + esc(v.uitgevoerd ? (v.uitkomst || 'uitgevoerd') : ('Niet uitgevoerd: ' + (v.uitgangReden || ''))) + '</p>' : '';
  return '<div class="ds-sectie ds-sectie--open" data-voorstel="' + esc(v.id) + '">' +
    '<p class="ds-meta">' + esc(STATUS[v.status] || v.status) + ' &middot; ' + esc(UITGANG[v.uitgang] || v.uitgang) +
      (v.bron && v.bron.agent ? ' &middot; ' + esc(v.bron.agent) : '') + '</p>' +
    (wacht
      ? '<label class="ds-veldlabel">Concept<textarea class="ds-invoer ds-invoer--tekst concept" rows="6" maxlength="' + (v.uitgang === 'gastchat' ? 500 : 4000) + '">' + esc(v.concept) + '</textarea></label>'
      : '<p class="lees">' + esc(v.concept).replace(/\n/g, '<br>') + '</p>') +
    (v.regel && wacht ? '<p class="ds-meta">Draaiboek: goedkeuren verstuurt via RTMAIL aan de aangemelde klanten die op dat moment in de regel vallen.</p>' : '') +
    gastVraag(v) + offerteRegel(v) + doorModel(v) + plannen(v) + treffers + na + hergebruikKnop(v) +
    (wacht ? '<div class="ds-handelingen">' +
      '<button class="ds-knop ds-knop--primair" type="button" data-actie="goedkeuren" data-ds-actie="Goedkeuren">Goedkeuren</button>' +
      '<button class="ds-knop ds-knop--stil" type="button" data-actie="aanpassen" data-ds-actie="Aanpassing bewaren">Aanpassing bewaren</button>' +
      '<button class="ds-knop ds-knop--stil" type="button" data-actie="afwijzen" data-ds-actie="Afwijzen">Afwijzen</button></div>' : '') +
  '</div>';
}

/* De marketingochtend (server/kern/marketing/ochtend.js): een lezing, hier alleen getoond.
   Een regel die niet gemeten is, zegt dat met woorden; status hangt nooit aan kleur alleen. */
async function laadBalie() {
  const d = await api('/api/supplier/marketing/balie', {});
  gezieneConcepten = new Map(d.voorstellen.map(v => [v.id, v.concept]));
  toonOchtend(d.ochtend);
  toonStart(d.start);
  const j = d.journaal;
  $('#balieStand').textContent = d.open + (d.open === 1 ? ' voorstel wacht' : ' voorstellen wachten') + ' op uw besluit.' +
    (j ? ' Journaal: ' + j.regels + (j.regels === 1 ? ' stap' : ' stappen') + (j.klopt ? ', keten klopt.' : ', KETEN KLOPT NIET.') : '');
  $('#balie').innerHTML = d.voorstellen.length ? d.voorstellen.map(kaart).join('')
    : '<div class="ds-status leeg">Er ligt nog niets op de balie. Laat hieronder een agent schrijven.</div>';
  await laadAnalyse();
}

async function beslis(knop) {
  const blok = knop.closest('[data-voorstel]');
  const actie = knop.dataset.actie;
  const body = { id: blok.dataset.voorstel, actie };
  if (actie === 'aanpassen' || actie === 'goedkeuren') body.gezienConcept = gezieneConcepten.get(body.id);
  if (actie === 'aanpassen') body.concept = blok.querySelector('.concept').value;
  planVan(blok, body);
  blok.querySelectorAll('button[data-actie]').forEach(k => { k.disabled = true; });
  try {
    if (actie === 'goedkeuren') {
      const veld = blok.querySelector('.concept');
      const nu = veld.value;
      /* Bewaren bindt aan de eigen lezing. Het antwoord is de tekst waarop
         dit akkoord rust; een latere wijziging door een ander geeft 409. */
      if (nu !== veld.defaultValue) {
        const bewaard = await api('/api/supplier/marketing/balie/beslis',
          { id: body.id, actie: 'aanpassen', gezienConcept: body.gezienConcept, concept: nu });
        body.gezienConcept = bewaard.voorstel.concept;
        gezieneConcepten.set(body.id, body.gezienConcept);
        veld.value = veld.defaultValue = body.gezienConcept;
        if (body.gezienConcept !== nu) {
          meld('De bewaarde tekst is aangepast. Lees hem opnieuw voordat u goedkeurt.');
          await laadBalie();
          return;
        }
      }
    }
    const r = await api('/api/supplier/marketing/balie/beslis', body);
    const v = r.voorstel;
    meld(actie === 'goedkeuren' ? (v.uitgevoerd ? 'Goedgekeurd: ' + v.uitkomst + '.' : 'Goedgekeurd. ' + (v.uitgangReden || ''))
      : actie === 'afwijzen' ? 'Afgewezen.' : 'Aanpassing bewaard.');
  } catch (e) {
    meld(e.treffers && e.treffers.length ? e.message + ' ' + e.treffers.map((t) => t.regel || t.id).join(' ') : e.message);
  }
  await laadBalie();
}

async function start() {
  try { await laadDossier(); await laadBalie(); await laadDraaiboeken(); await laadVindbaar(); }
  catch (e) { $('#main').innerHTML = '<div class="ds-status leeg">' + esc(e.message) + '</div>'; return; }
  $('#dosBewaar').addEventListener('click', bewaarDossier);
  $('#dosUitgangen').addEventListener('click', (ev) => {
    const k = ev.target.closest('[data-uitgang]');
    if (k) k.setAttribute('aria-pressed', k.getAttribute('aria-pressed') === 'true' ? 'false' : 'true');
  });
  $('#agentId').addEventListener('change', vulAgentUitgangen);
  $('#agentSchrijf').addEventListener('click', laatSchrijven);
  $('#dbId').addEventListener('change', telDraaiboek);
  $('#dbDagen').addEventListener('change', telDraaiboek);
  $('#dbStart').addEventListener('click', startDraaiboek);
  $('#vbVoorstel').addEventListener('click', vindbaarVoorstel);
  $('#balie').addEventListener('click', (ev) => {
    const k = ev.target.closest('button[data-actie]'); if (k) beslis(k);
    const h = ev.target.closest('button[data-hergebruik]'); if (h) hergebruik(h);
  });
}

if (!TOKEN) {
  $('#main').innerHTML = '<div class="ds-status inlog"><p class="ds-label">Marketing</p><h2>Log eerst in</h2>' +
    '<p class="ds-meta oms ruimer">Dit scherm is voor de manager van een aangesloten zaak. Log in op het leveranciersportaal.</p>' +
    '<p class="ruimst"><a class="ds-knop ds-knop--stil poortlink" href="/apps/leverancier.html">Naar het portaal &rarr;</a></p></div>';
} else {
  start();
}

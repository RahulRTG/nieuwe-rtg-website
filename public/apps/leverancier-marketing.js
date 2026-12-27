/* Het marketingteam van een zaak, voor de manager (MARKETING.md par. 4).

   De balie, een agent laten schrijven en het merkdossier, in die volgorde. Het scherm beslist niets zelf:
   de huisregels, de uitgangen en wat er na goedkeuren gebeurt komen allemaal
   van de server (server/kern/marketing/). Alleen de manager komt hier binnen;
   een medewerker krijgt de 403 van de server als uitleg te zien.

   ELK DEEL LAADT LOS. Een deel dat niet laadt zegt dat op zijn eigen plek, en de rest
   werkt door. Alleen zonder managersessie gaat het hele scherm dicht. */

const $ = (s) => document.querySelector(s);
const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let TOKEN = null; try { TOKEN = localStorage.getItem('rtg_sup_token'); } catch (e) {}

const UITGANG = { salon: 'De Salon', website: 'Website', rtmail: 'RTMAIL', extern: 'Extern (zelf plaatsen)', facturen: 'Finance', gastchat: 'Support', postvak: 'Support', tickets: 'Support', teampost: 'Support', offertes: 'Pipeline', kansen: 'Pipeline (zelf versturen)', klussen: 'Delivery', projecten: 'Delivery (zelf versturen)', aanvragen: 'Outreach', salonreacties: 'Salon-reactie' };
/* Welke uitgang bij welke agent hoort. `zelf` is uw eigen tekst: geen agent, wel de balie. */
const AGENT_UITGANGEN = { post: ['salon', 'extern'], mail: ['rtmail'], pagina: ['website'], zelf: ['salon', 'extern', 'rtmail', 'website'] };
const SOORT = { salon: 'post', extern: 'post', rtmail: 'mail', website: 'pagina' };
let dossierVersie = 0;
let dossierUitgangen = [];

/* Kort en vluchtig, dus alleen voor iets kleins; een uitkomst staat op zijn eigen plek. */
function meld(t) {
  const m = $('#melding'); m.textContent = t; m.classList.add('toon');
  clearTimeout(m._t); m._t = setTimeout(() => { m.classList.remove('toon'); }, 6000);
}
async function api(pad, body) {
  let r;
  try {
    r = await fetch(pad, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + TOKEN },
      body: JSON.stringify(body || {})
    });
  } catch (e) { throw new Error('Er kwam geen antwoord van RTG. Controleer uw verbinding en kijk of het toch gelukt is voordat u het opnieuw doet.'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const f = new Error(d.error || 'Er ging iets mis.'); f.status = r.status; throw f; }
  return d;
}
async function deel(stand, naam, doe) {
  try { await doe(); return true; }
  catch (e) {
    const plek = $(stand);
    if (plek) plek.textContent = naam + ' is nu niet te laden. ' + zinVan(e.message) + ' Wat hier verder staat, kan verouderd zijn.';
    return false;
  }
}
const regels = (id) => $(id).value.split('\n').map((s) => s.trim()).filter(Boolean);

/* ---- merkdossier ---- */
/* Wat er nu ingevuld en aangezet staat; `vul` komt uit ./leverancier-marketing-werk.js. */
const dosNu = () => ({ vul: verstuurd('#dosVorm', '#dosWel', '#dosVoorbeeld', '#dosNiet', '#dosRegels', '#dosPubliek'),
  uitgangen: [...document.querySelectorAll('#dosUitgangen [aria-pressed="true"]')].map((k) => k.dataset.uitgang) });
/* Na het bewaren is `toen` wat er verstuurd werd: wat u daarna nog wijzigde, blijft staan.
   `true`: alles staat er zoals het bewaard is. */
async function laadDossier(toen) {
  const d = await api('/api/supplier/marketing/dossier', {});
  dossierVersie = d.versie;
  const h = d.dossier, nu = dosNu(), van = toen || nu, koos = String(nu.uitgangen) !== String(van.uitgangen);
  dossierUitgangen = h ? h.uitgangen : [];
  const aan = koos ? nu.uitgangen : dossierUitgangen;
  $('#dossierStand').textContent = h
    ? 'Versie ' + h.versie + ', vastgelegd door ' + h.door + ' op ' + new Date(h.op).toLocaleDateString(document.documentElement.lang || undefined) + '.'
    : 'Nog geen merkdossier. Leg het eerst vast: elke opzet wordt erop gebouwd.';
  const bij = van.vul(!h ? { '#dosVorm': 'u' } : { '#dosVorm': h.voice.aanspreekvorm || 'u', '#dosWel': h.voice.welWoorden.join('\n'),
    '#dosVoorbeeld': (h.voice.voorbeelden || []).join('\n'), '#dosNiet': h.voice.nietWoorden.join('\n'), '#dosRegels': h.regels.join('\n'), '#dosPubliek': h.publiek });
  $('#dosUitgangen').innerHTML = d.keuzes.uitgangen.map((u) =>
    '<button class="ds-keuze" type="button" data-uitgang="' + esc(u) + '" aria-pressed="' + (aan.includes(u) ? 'true' : 'false') + '">' +
    esc(UITGANG[u] || u) + '</button>').join('');
  $('#huisregels').innerHTML = '<p>Huisregels van RTG, die u niet kunt uitzetten:</p>' +
    d.huisregels.map((r) => '<p>&middot; ' + esc(r.regel) + '</p>').join('');
  $('#dosBewaar').disabled = false;
  vulAgentUitgangen();
  return bij && !koos;
}

async function bewaarDossier() {
  const b = $('#dosBewaar'), toen = dosNu(); b.disabled = true;
  let alles = true;
  try {
    await api('/api/supplier/marketing/dossier/zet', {
      versie: dossierVersie,
      voice: { aanspreekvorm: $('#dosVorm').value, welWoorden: regels('#dosWel'), nietWoorden: regels('#dosNiet'), voorbeelden: regels('#dosVoorbeeld') },
      regels: regels('#dosRegels'),
      publiek: $('#dosPubliek').value.trim(),
      uitgangen: toen.uitgangen
    });
    $('#dosStand').textContent = 'Het merkdossier is bewaard. Nieuwe voorstellen worden erop gebouwd.';
    await deel('#dossierStand', 'Het merkdossier', async () => { alles = await laadDossier(toen); });
    if (!alles) $('#dosStand').textContent += ' Wat u daarna nog wijzigde is nog niet bewaard.';
    await laadBalie(); // een nieuw woord dat u nooit gebruikt, kan een voorstel raken dat al wacht
  } catch (e) { $('#dosStand').textContent = zinVan(e.message); } finally { b.disabled = false; }
}

/* ---- een agent laten schrijven, of uw eigen tekst op de balie leggen ---- */
/* De uitgang die u koos blijft gekozen zolang hij nog kan. Na een fout staat uw tekst er ook nog,
   en die hoort niet ineens op een andere plek op de balie te komen. */
function vulAgentUitgangen() {
  const veld = $('#agentUitgang'), koos = veld.value, wie = $('#agentId').value;
  const kan = (AGENT_UITGANGEN[wie] || []).filter((u) => dossierUitgangen.includes(u));
  veld.innerHTML = kan.length
    ? kan.map((u) => '<option value="' + esc(u) + '">' + esc(UITGANG[u]) + '</option>').join('')
    : '<option value="">Zet eerst een passende uitgang aan in het merkdossier</option>';
  if (kan.includes(koos)) veld.value = koos;
  $('#agentSchrijf').disabled = !kan.length;
}
/* Uw eigen tekst krijgt dezelfde vorm als die van een agent, zodat de uitgang hem kan lezen. */
function eigenTekst(uitgang, onderwerp, tekst, oproep) {
  if (!tekst) throw new Error('Schrijf eerst uw tekst.');
  if (uitgang === 'rtmail' && !onderwerp) throw new Error('Geef uw mail een onderwerp.');
  const kop = !onderwerp ? '' : uitgang === 'rtmail' ? 'Onderwerp: ' + onderwerp : uitgang === 'website' ? '# ' + onderwerp : onderwerp;
  return { soort: SOORT[uitgang], uitgang, concept: [kop, tekst, oproep].filter(Boolean).join('\n\n') };
}
async function laatSchrijven() {
  const b = $('#agentSchrijf'), wie = $('#agentId').value, uitgang = $('#agentUitgang').value;
  const onderwerp = $('#agentOnderwerp').value.trim(), kern = $('#agentKern').value.trim(), oproep = $('#agentOproep').value.trim();
  const leeg = verstuurd('#agentOnderwerp', '#agentKern', '#agentOproep');
  b.disabled = true;
  try {
    const r = wie === 'zelf' ? await api('/api/supplier/marketing/balie/voorstel', eigenTekst(uitgang, onderwerp, kern, oproep))
      : await api('/api/supplier/marketing/agent', { agent: wie, uitgang, onderwerp, kern, oproep });
    $('#agentStand').textContent = wie === 'zelf' ? 'Uw tekst ligt op de balie. Er gaat niets naar buiten voordat u hem daar goedkeurt.'
      : (r.werkwijze === 'lokaal model' ? 'Het voorstel ligt op de balie. ' : 'De opzet ligt op de balie. ') + (r.uitleg || '');
    leeg();
    await laadBalie();
  } catch (e) { $('#agentStand').textContent = zinVan(e.message); } finally { vulAgentUitgangen(); }
}

/* ---- laden ---- */
async function start() {
  try { await laadDossier(); }
  catch (e) {
    if (e.status === 401 || e.status === 403) { $('#main').innerHTML = '<div class="ds-status leeg">' + esc(e.message) + '</div>'; return; }
    $('#dossierStand').textContent = 'Het merkdossier is nu niet te laden. ' + zinVan(e.message) + ' Laad de pagina opnieuw voordat u iets wijzigt.';
  }
  await Promise.all([
    laadBeelden().then(laadBalie),
    deel('#dbTelling', 'Dit draaiboek', laadDraaiboeken),
    deel('#vbStand', 'De vindbaarheid', laadVindbaar),
    deel('#supTeamStand', 'Het teampostvak', laadTeam)
  ]);
}

if (!TOKEN) {
  $('#main').innerHTML = '<div class="ds-status inlog"><p class="ds-label">Marketing</p><h2>Log eerst in</h2>' +
    '<p class="ds-meta oms ruimer">Dit scherm is voor de manager van een aangesloten zaak. Log in op het leveranciersportaal.</p>' +
    '<p class="ruimst"><a class="ds-knop ds-knop--stil poortlink" href="/apps/leverancier.html">Naar het portaal &rarr;</a></p></div>';
} else {
  $('#dosBewaar').addEventListener('click', bewaarDossier);
  $('#dosUitgangen').addEventListener('click', (ev) => {
    const k = ev.target.closest('[data-uitgang]');
    if (k) k.setAttribute('aria-pressed', k.getAttribute('aria-pressed') === 'true' ? 'false' : 'true');
  });
  $('#agentId').addEventListener('change', vulAgentUitgangen);
  $('#agentSchrijf').addEventListener('click', laatSchrijven);
  start();
}

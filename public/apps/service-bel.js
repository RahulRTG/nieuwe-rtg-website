/* ============================================================================
   BELLEN MET RTG -- de kant van het lid.

   EEN EIGEN SCHERM EN GEEN LAATJE, en dat is geen smaak: een gesprek moet een
   navigatie overleven. De hulp-la staat op elk scherm en verdwijnt zodra je
   ergens heen gaat; een gesprek dat daarmee wegvalt, is erger dan geen belknop.

   DE WEBRTC-DANS STAAT HIER NIET. Die staat in /shared/servicebel.js en wordt
   door het kantoor net zo gebruikt; twee kopieen van dezelfde onderhandeling
   lopen gegarandeerd uit elkaar. Dit bestand doet het transport (welke route
   stuurt een signaal), het luisteren (de SSE van het lid) en het scherm.

   ER WORDT NIETS BELOOFD WAT NIET GEMETEN IS. Geen wachttijd, geen "u bent
   nummer drie". Wat er staat is wat er GEBEURT: het rinkelt, er is opgenomen,
   of er is opgehangen. En neemt niemand op, dan zegt het scherm waar de melding
   blijft staan -- niemand belt voor niets. */

const $ = (s) => document.querySelector(s);
let TOKEN = null; try { TOKEN = localStorage.getItem('rtg_member_token'); } catch (e) {}

const api = (pad, body) => fetch('/api/service/' + pad, {
  method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + TOKEN },
  body: JSON.stringify(body || {})
}).then(async (r) => {
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(d.error || 'Er ging iets mis.'); e.status = r.status; e.wel = d.wel; throw e; }
  return d;
});

/* De zaak waarover gebeld wordt, als hij is meegegeven. Zonder zaak opent de
   server er een: een gesprek zonder zaak is een half uur werk waar niets van
   terugkomt. */
const ZAAK = new URLSearchParams(location.search).get('zaak') || '';
const ONDERSTEUNING = new URLSearchParams(location.search).get('ondersteuning') === '1';
let MOTOR = null, GESPREK = null, BRON = null, MEE = null;

function toon(html) { $('#main').innerHTML = html; }

/* Zo lang rinkelt een oproep (RINKEL_SECONDEN in kern/service/gesprek.js), met
   een paar tellen erbij: de server beslist, wij vragen het hem daarna. */
const RINKELT_MS = 123000;
let RINKELKLOK = null, BELT = false;

function tekenGesprek(stand) {
  toon(gesprekKaart(GESPREK, stand));
  $('#bStop').onclick = ophangen;
  if ($('#bDeel')) $('#bDeel').onclick = async function () {
    if (!MOTOR) return;
    this.disabled = true;
    if (this.dataset.deelt) await MOTOR.stopScherm(); else await MOTOR.deelScherm();
    this.disabled = false;
  };
  /* DE MEELEESBAAN: zonder weg naar tekst sluit een gesprek een dove deelnemer
     uit. Regels zijn getypt door een MENS of herkend door een LOKAAL model; de
     baan zegt erbij welke van de twee. */
  if (window.RTGMeelezen) {
    const stuurRegel = function (regel) {
      /* `let` zegt dat er nog niemand is: dan is de regel nergens aangekomen. */
      return api('bel/signaal', { gesprek: GESPREK.id, kind: 'tekst', payload: { r: regel } }).then((d) => !d.let);
    };
    /* `stroom` is alles wat de ondertiteling hier nodig heeft: de baan maakt de
       luisteraar en de knop zelf (shared/meelezen.js). Geen model, geen knop. */
    MEE = window.RTGMeelezen.maak({ ik: 'U', stuur: stuurRegel,
      stroom: function () { return MOTOR && MOTOR.stroom; } });
    $('#meelees').appendChild(MEE.el);
  }
}

function zetStand(stand) {
  if (NOOT[stand]) { const n = $('#noot'); if (n) n.textContent = NOOT[stand]; return; }
  if (stand !== 'rinkelt') clearTimeout(RINKELKLOK);
  const el = $('#stand');
  if (el) el.textContent = TEKST[stand] || stand;
  const v = $('#vExtern');
  if (v && stand === 'verbonden' && GESPREK && !GESPREK.video && !GESPREK.ondersteuning) v.hidden = true;
  const deel = $('#bDeel');
  if (deel && stand === 'verbonden') deel.disabled = false;
  if (deel && (stand === 'schermgedeeld' || stand === 'schermgestopt')) {
    deel.dataset.deelt = stand === 'schermgedeeld' ? '1' : '';
    deel.textContent = stand === 'schermgedeeld' ? 'Stop met delen' : 'Deel mijn scherm';
  }
}

/* De SSE van het lid. Alleen de gebeurtenissen van DIT gesprek; een signaal met
   een ander nummer hoort bij iemand anders en wordt genegeerd. */
function luister() {
  if (!window.EventSource || BRON) return Promise.resolve();
  BRON = RTGStroom.open('/api/stream', { token: TOKEN });
  BRON.addEventListener('servicebel', (ev) => {
    let d = null; try { d = JSON.parse(ev.data); } catch (e) { return; }
    if (!d || !GESPREK || d.gesprek !== GESPREK.id) return;
    if (MOTOR) MOTOR.ontvang(d.kind, d.payload);
  });
  /* EERST LUISTEREN, DAN LATEN RINKELEN: wie meteen opneemt, stuurt zijn `accept`
     anders naar een stroom die er nog niet is. Lukt de stroom niet, dan bellen we
     toch; een weigering of een trage lijn mag geen dode knop worden. */
  return new Promise((klaar) => {
    BRON.addEventListener('open', klaar); BRON.addEventListener('error', klaar);
    setTimeout(klaar, 5000);
  });
}

function stopLuisteren() { if (BRON) { BRON.close(); BRON = null; } }

/* Twee minuten voorbij: de SERVER zegt of er is opgenomen. Zo niet, dan sluit de
   oproep daar als gemist en gaat hier de microfoon uit. */
async function nietOpgenomen(id) {
  if (!GESPREK || GESPREK.id !== id) return;
  try {
    const g = ((await api('bel/mijn', { id: ZAAK })).gesprekken || []).find((x) => x.id === id);
    if (g && g.status === 'bezig') return;
    if (g && g.status === 'rinkelt') { RINKELKLOK = setTimeout(() => nietOpgenomen(id), 5000); return; }
  } catch (e) { RINKELKLOK = setTimeout(() => nietOpgenomen(id), 5000); return; }
  if (!GESPREK || GESPREK.id !== id) return;
  await sluitAf('Niet opgenomen', 'Er is niet opgenomen. Uw microfoon staat uit.', true);
}

function ophangen() { return sluitAf('Klaar', 'Het gesprek is beëindigd.', false); }

async function sluitAf(titel, tekst, opnieuw) {
  const g = GESPREK;
  clearTimeout(RINKELKLOK);
  if (MOTOR) MOTOR.stop();
  MOTOR = null; GESPREK = null; MEE = null;
  stopLuisteren();
  toon('<div class="kaart"><h2>' + titel + '</h2><p class="oms" role="status">' + tekst + ' '
    + 'Uw melding staat als zaak ' + esc(g ? g.zaak || '' : '') + ' genoteerd.</p>'
    + '<div class="rij">' + (opnieuw ? '<button class="knop doe" id="bWeer">Opnieuw bellen</button>' : '')
    + '<a class="terug" href="/apps/app.html">Terug naar de app</a></div></div>');
  if (opnieuw) $('#bWeer').onclick = () => bel(g.video, g.ondersteuning, g.zaak);
  if (g) { try { await api('bel/eind', { gesprek: g.id }); } catch (e) {} }
}

/* Een dubbelklik is een oproep en geen twee microfoons. */
async function bel(video, ondersteuning, zaak) {
  if (BELT || GESPREK) return;
  BELT = true;
  try { await belNu(video, ondersteuning, zaak || ZAAK); } finally { BELT = false; }
}

async function belNu(video, ondersteuning, zaak) {
  let r;
  await luister();
  try { r = await api('bel', { id: zaak, video: !!video, ondersteuning: !!ondersteuning }); }
  catch (e) {
    stopLuisteren();
    /* DE WEIGERING WIJST NAAR DE WEG DIE WEL OPENSTAAT. Zonder die tweede zin
       wordt "u mag niet bellen" gelezen als "u krijgt geen hulp", en dat is
       precies wat deze laag niet doet: een MENS is geen premium-dienst, alleen
       de stem is dat. */
    toon('<div class="kaart"><h2>Bellen</h2><p class="oms">' + esc(e.message) + '</p>'
      + (e.wel ? '<p class="oms">' + esc(e.wel) + '</p>' : '')
      + '<div class="rij"><a class="terug" href="/apps/app.html">Terug</a></div></div>');
    return;
  }
  GESPREK = Object.assign({}, r.gesprek, { zaak: r.zaak || r.gesprek.zaak,
    video: !!video, ondersteuning: !!ondersteuning });
  tekenGesprek('rinkelt');
  MOTOR = window.RTGServiceBel.maak({
    rol: 'beller', video: !!video, token: TOKEN,
    elLokaal: $('#vLokaal'), elExtern: $('#vExtern'),
    stuur: (kind, payload) => api('bel/signaal', { gesprek: r.gesprek.id, kind, payload }),
    opStand: (stand) => zetStand(stand),
    opTekst: (regel) => { if (MEE && regel) MEE.voed(regel, { wie: 'RTG', bron: 'mens' }); }
  });
  RINKELKLOK = setTimeout(() => nietOpgenomen(r.gesprek.id), RINKELT_MS);
  await MOTOR.start();
}

function kies() {
  if (ONDERSTEUNING) {
    toon('<div class="kaart"><h2>Veilige meekijksessie</h2>'
      + '<p class="oms">U houdt de regie. Eerst verbindt u met een medewerker; daarna kiest u zelf welk scherm u deelt.</p>'
      + '<p class="oms">De sessie hoort bij zaak ' + esc(ZAAK) + '. Beeld gaat rechtstreeks naar de medewerker en wordt niet opgenomen.</p>'
      + (KAN_SCHERM ? '' : '<p class="oms">' + GEEN_SCHERM + '</p>')
      + '<div class="rij"><button class="knop doe" id="bSupport">Start sessie</button>'
      + '<a class="terug" href="/apps/app.html">Terug</a></div></div>');
    $('#bSupport').onclick = () => bel(false, true);
    return;
  }
  toon('<div class="kaart"><h2>Bellen met RTG</h2>'
    + '<p class="oms">U belt binnen de app. Er is geen telefoonnummer nodig, en uw nummer blijft waar het hoort.</p>'
    + '<p class="oms">Wij openen een zaak voor dit gesprek, zodat alles wat u vertelt bewaard blijft -- ook als er niet wordt opgenomen.</p>'
    + '<div class="rij"><button class="knop doe" id="bAudio">Bellen</button>'
    + '<button class="knop" id="bVideo">Videobellen</button>'
    + '<a class="terug" href="/apps/app.html">Terug</a></div></div>');
  $('#bAudio').onclick = () => bel(false, false);
  $('#bVideo').onclick = () => bel(true, false);
}

async function start() {
  if (!TOKEN) { toon('<div class="kaart"><p class="oms">Meld u eerst aan in de app.</p></div>'); return; }
  try {
    const d = await api('bel/mijn', { id: ZAAK });
    if (d.mag && d.mag.mag === false) {
      toon('<div class="kaart"><h2>Bellen</h2><p class="oms">' + esc(d.mag.waarom) + '</p>'
        + (d.mag.wel ? '<p class="oms">' + esc(d.mag.wel) + '</p>' : '')
        + '<div class="rij"><a class="terug" href="/apps/app.html">Terug</a></div></div>');
      return;
    }
    kies();
  } catch (e) {
    toon('<div class="kaart"><p class="oms">' + esc(e.message) + '</p></div>');
  }
}
window.addEventListener('beforeunload', () => { if (MOTOR) MOTOR.stop(); });
start();

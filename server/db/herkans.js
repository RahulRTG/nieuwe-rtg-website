/* DE TWEEDE KANS (alleen op PostgreSQL).

   Twee leden bestellen op hetzelfde moment. De een staat vast, de ander botst: hij rekende met
   een stand die net veranderde, en de opslag weigert dat terecht. Die ander las tot 29 december
   2026 "deze gegevens zijn intussen gewijzigd; laad opnieuw en probeer nogmaals". Dat nogmaals
   proberen doet de server nu zelf: hetzelfde verzoek loopt nog een keer, van voren af aan en op
   de verse stand, alsof het een tel later was gekomen. Alles wordt dus opnieuw gekeurd. Is de
   laatste plek net weg, dan zegt de tweede ronde dat.

   WAT DE OPSLAG WEIGERT, VERANDERT NIET (../pg/verzoekmerge.js). Soepeler samenvoegen was de
   andere weg, maar "tel de plekken en zet er een bij" klopt alleen zolang de tweede botst
   (./hoogstens.js).

   WANNEER NIET. Een nieuwe ronde mag alleen als de vorige niets achterliet. Anders krijgt de
   klant het antwoord dat hij altijd al kreeg. Wat iets achterlaat (`ctx.achter`):
   - een stap die meteen vastlag: een boeking of claim in een eigen transactie (./postgres-poorten.js);
   - iets buiten de opslag: een bank, een modelserver, een mail, een ander programma (./buitenshuis.js);
   - een lokale accountrij, buiten productie (../accounts/duurzaamheid.js); in productie rolt die mee terug.
   Behalve als zo'n stap een sleutel heeft, zoals een betaling (./vroegestap.js). Dan mag het wel, en telt
   de nieuwe ronde alleen als zij slaagt.
   Een klant die weg is krijgt er ook geen, en na vijf seconden is het te laat: dan is een eerlijk
   "probeer opnieuw" beter dan wachten.

   EEN VOOR EEN. Nieuwe rondes lopen achter elkaar, en zolang er een loopt wachten de andere
   verzoeken van deze server heel even met vastleggen (`voorrang`). Anders botst hij gewoon weer. */
'use strict';

const context = require('./verzoekcontext');
const maakFoto = require('./verzoekfoto');
const { houBij, stil } = require('../lib/verzoekwerk');
const { nieuweRonde, vanafHier, volgtAl, kanTerug } = require('./terugdraaien');

const RONDE = Symbol.for('rtg.ronde');   // ../web/routing.js: een next() uit een verlaten ronde doet niets
const SCHRIJFT = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
/* Het beheer van de server zelf, en wat een ander huis aanlevert (inlog, accounts): die schrijven ook buiten de collecties. */
const ZONDER = /^\/api\/(?:techniek|cluster|sso|saml|scim)(?:\/|$)/;
/* Zegt een nieuwe ronde dit en de vorige niet, dan is er iets opgebruikt dat die nog had (een bewijs voor
   eenmalig gebruik). Dat is niet de schuld van de klant: hij krijgt het antwoord van de botsing. */
const OPGEBRUIKT = new Set([401, 403, 429]);
/* Een botsing in de opslag, of een accountwijziging van een ander die nog wordt bevestigd (daarvan loopt er een
   tegelijk, ../accounts/transactie.js). Allebei: er is niets vastgelegd, en even later kan het wel. */
const ACCOUNTS_BEZET = 'PG_ACCOUNTS_BEZET', BOTST = new Set(['PG_REQUEST_CONFLICT', ACCOUNTS_BEZET]);
const KANSEN = 5, RIJ_MAX = 200, TE_LAAT_MS = 5000, STIL_MS = 1500, HOUD_MS = 2000, VOORRANG_MS = 250;

let thuis = null;                          // { commits, gezond }, van ./postgres-verzoeken.js
let bezet = null, wachtend = 0;            // de ronde die nu voorrang heeft, en wie er op een beurt wacht
const punten = new WeakMap();              // req -> waar en hoe hij opnieuw kan beginnen
const baan = require('./opslag-slot')();
const teller = { gegeven: 0, gelukt: 0, gewacht: 0, niet: {} };
const nietGegeven = reden => { teller.niet[reden] = (teller.niet[reden] || 0) + 1; };

function koppel(k) { thuis = k; }

const begonnen = ctx => !!(ctx.opslaan || ctx.achter || ctx.stappen || ctx.stroom || context.heeftDeelnemers(ctx) ||
  context.onbevestigdeWijzigingen(ctx).length || volgtAl(ctx));

/* De laag waarachter een verzoek opnieuw begint (../opzet/poortwachters.js). Alles ervoor draait een
   keer: de rem, het lezen van de invoer, het wachten van een dubbeltik op de eerste. */
function terugpunt(req, res, next) {
  const ctx = context.huidige();
  if (thuis && ctx && ctx.open && ctx.req === req && typeof next.opnieuw === 'function' && SCHRIJFT.has(req.method) &&
      String(req.path).startsWith('/api/') && !ZONDER.test(req.path)) {
    if (begonnen(ctx)) nietGegeven('al-begonnen');
    else {
      houBij(req); vanafHier(ctx);
      punten.set(req, { opnieuw: next.opnieuw, foto: maakFoto(req, res), begin: performance.now(), keer: 0,
        voor: [...ctx.voorCommit], na: [...ctx.naCommit], blijft: ctx.blijft && [...ctx.blijft], eerste: null, los: null });
    }
  }
  next();
}
terugpunt.terugpunt = true;

const klantWeg = r => !!(r.res.destroyed || (r.req.socket && r.req.socket.destroyed));
const heeftLijf = req => Number(req.headers && req.headers['content-length']) > 0 || !!(req.headers && req.headers['transfer-encoding']);

function waaromNiet(r, p, e) {
  if (!p) return 'geen-punt';
  if (r.ctx.verzoekGecommit) return 'staat-al';
  if (p.op) return 'opgebruikt';
  if (e.antwoord) return 'eigen-nee';   // de route weigerde zelf, en leende deze fout om alles terug te draaien
  if (e.andereStap) return 'andere-stap';
  if (r.ctx.achter) return r.ctx.achter;
  if (!r.req._body && heeftLijf(r.req)) return 'zelf-gelezen';   // de route las de stroom, en die is op
  if (klantWeg(r)) return 'klant-weg';
  if (p.keer >= KANSEN) return 'kansen-op';
  if (performance.now() - p.begin > TE_LAAT_MS) return 'te-laat';
  return wachtend >= RIJ_MAX ? 'rij-vol' : null;
}

/* Een verzoek ging mis. `antwoord()` is het antwoord dat de klant krijgt als er geen nieuwe ronde komt. */
async function mislukt(r, e, antwoord) {
  const p = punten.get(r.req);
  if (p && p.los) p.los();
  if (!e || !BOTST.has(e.code)) return antwoord();
  let nee = waaromNiet(r, p, e);
  if (!nee && !await stil(r.req, STIL_MS)) nee = 'loopt-nog';
  if (nee) { nietGegeven(nee); return antwoord(); }
  p.eerste = p.eerste || e; p.zei = r.res.statusCode;
  if (r.ctx.stappen) p.stappen = new Set([...(p.stappen || []), ...r.ctx.stappen]);
  /* De vorige ronde eindigt hier, voor iedereen die op haar einde wachtte. Haar werkkopieen gaan weg
     voordat zij in de rij gaat staan: dat kunnen grote lijsten zijn. */
  const oud = r.ctx;
  context.sluit(oud); p.foto.rondAf();
  oud.vakken.clear(); oud.proxies.clear(); oud.handlers.clear(); oud.eerder = null;
  p.keer++; wachtend++;
  baan(() => ronde(r, p, e, antwoord));
  return undefined;
}

async function binnen(belofte, ms) {
  let klok;
  try { await Promise.race([belofte, new Promise(k => { klok = setTimeout(k, ms); })]); } finally { clearTimeout(klok); }
}

/* Een nieuwe ronde, in de baan. Zij houdt de baan vast tot haar antwoord er is, of tot het te lang duurt:
   dan loopt zij verder als elk ander verzoek. */
async function ronde(r, p, e, antwoord) {
  wachtend--;
  let begon = false;
  const beurt = {};
  beurt.klaar = new Promise(k => { p.los = k; });
  bezet = beurt;
  try {
    if (e.code === ACCOUNTS_BEZET) await binnen(require('../accounts/transactie').wachtVrij(), HOUD_MS);
    await thuis.commits.leesBij(e);
    const nee = klantWeg(r) ? 'klant-weg' : performance.now() - p.begin > TE_LAAT_MS ? 'te-laat' : !thuis.gezond() ? 'opslag-dicht' :
      kanTerug(r.ctx) ? null : 'geheugen';   // een ander kwam intussen aan dezelfde stap of code
    if (nee) { nietGegeven(nee); return void antwoord(); }
    nieuweRonde(r.ctx);   // wat zij uit het geheugen van de server opmaakte
    p.foto.zetTerug();
    const ctx = beurt.ctx = r.ctx = context.zonder(() => context.nieuw(r.req));
    ctx.voorCommit.push(...p.voor); ctx.naCommit.push(...p.na);
    if (p.blijft) ctx.blijft = [...p.blijft];
    ctx.eerdereStappen = p.stappen;
    r.buffer.wacht.length = 0; r.eindigt = false; r.req[RONDE] = ctx;
    teller.gegeven++; begon = true;
    p.foto.als(() => context.voer(ctx, p.opnieuw));
    await binnen(beurt.klaar, HOUD_MS);
  } catch (x) {
    console.error('[tweede kans] de nieuwe ronde kon niet beginnen:', (x && x.message) || x);
    if (!begon) antwoord();
  } finally { if (bezet === beurt) bezet = null; p.los(); }
}

function gelukt(r) {
  const p = punten.get(r.req);
  if (p && p.keer) teller.gelukt++;
  if (p && p.los) p.los();
  punten.delete(r.req);
}

/* Vlak voor het vastleggen, met de status die de route gaf. */
function keur(r, status) {
  const p = punten.get(r.req);
  if (!p || !p.keer) return;
  const slaagt = r.ctx.werkStaat || (status >= 200 && status < 400);
  if ((OPGEBRUIKT.has(status) && status !== p.zei) || (p.stappen && !slaagt)) { p.op = true; throw p.eerste; }
}

/* Een antwoord uit een ronde die al voorbij is hoort bij niemand meer. */
function vanEerder(r) {
  const nu = context.huidige();
  return !!nu && nu.req === r.req && nu !== r.ctx;
}

/* Een ander verzoek dat wil vastleggen terwijl er een nieuwe ronde loopt, wacht op haar. Kort en een
   keer. Wie een accounttransactie open heeft, wacht nooit: die ronde kan juist op hem staan te wachten. */
async function voorrang(ctx) {
  const beurt = bezet;
  if (!beurt || !ctx.req || ctx === beurt.ctx || context.deelnemersMetWerk(ctx).length) return;
  teller.gewacht++;
  await binnen(beurt.klaar, VOORRANG_MS);
}

const stand = () => ({ gegeven: teller.gegeven, gelukt: teller.gelukt, gewacht: teller.gewacht, niet: { ...teller.niet }, wachtend });

module.exports = { koppel, terugpunt, mislukt, gelukt, keur, vanEerder, voorrang, stand };

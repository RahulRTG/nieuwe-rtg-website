/* DE SESSIES DIE EEN BROWSERPROEF NODIG HEEFT, op een plek.

   Een lid, een zaak, het personeel op de PDA, het kantoor en een gezin -- elk langs de ECHTE route over
   de server, nooit een nagebouwd token. Dat laatste is de reden dat dit bestand
   bestaat en niet ergens inline staat: een nagebouwde sessie meet je eigen
   aanname en niet de deur.

   EERLIJK OVER WAT DIT (NOG) NIET IS. Acht scripts hebben vandaag hun eigen
   kopie van deze inlog: a11y, tikken, beproeving, zaakwig, ladder, auditproef,
   tot-crash en de vier proef-routes. Die zijn hier NIET naartoe gehaald -- dat
   is een aparte ingreep met een eigen risico, en een halve migratie is erger
   dan geen. Wat hier staat is het adres waar nieuwe proeven hun sessie horen te
   halen, zodat de negende kopie niet ontstaat. Wie de acht verhuist, haalt ze
   hier op en laat deze kop krimpen.

   OVERSLAAN IS NOOIT STIL. Lukt een inlog niet, dan komt die rol terug in
   `overgeslagen` met de reden erbij. Een proef die een kapotte inlog als "niets
   gevonden" telt, laat een stuk huis er gezond uitzien. */
'use strict';
const { zetSignatureKlaar } = require('./wereld-signature');
const proeflid = require('./proeflid')({ post, postAls });
const { rondLidAf } = proeflid;

/* De sleutel in localStorage per rol, plus hoe je aan zo'n sessie komt. De
   sleutelnaam hoort hierbij: wie een token haalt maar op de verkeerde sleutel
   zet, meet een uitgelogde browser. */
const ROLLEN = {
  lid: {
    sleutel: 'rtg_member_token',
    uitleg: 'een geregistreerd persoonlijk account; de actuele pas staat bij de sessie',
    start: '/apps/app.html',
    haal: proeflid.haal
  },
  zaak: {
    sleutel: 'rtg_sup_token',
    uitleg: 'de manager van een zaak in de leverancier-app',
    start: '/apps/leverancier.html',
    async haal(basis) {
      const rooster = await post(basis + '/api/supplier/roster', { code: 'KIKUNOI' });
      const man = (rooster && rooster.staff || []).find((x) => x.role === 'manager');
      if (!man) return null;
      const r = await post(basis + '/api/supplier/login', { code: 'KIKUNOI', staffId: man.id, pin: '1234' });
      return r && r.token ? r.token : null;
    }
  },
  /* Het personeel op de PDA (rtg_pda_token): de manager van de vervoerder
     TRANSIT, langs dezelfde rooster- en pin-inlog als `zaak`. OV-routes
     (/apps/ovroutes.html) draait op die sessie en op geen andere. De naam is
     die van de werkrol in de sleutelbos (/api/account/rollen), zodat een
     ingang met `werkrol: 'personeel'` deze persona krijgt (appwerkt.js). */
  personeel: {
    sleutel: 'rtg_pda_token',
    uitleg: 'de manager van een vervoerder op de personeels-PDA',
    start: '/apps/personeel.html',
    async haal(basis) {
      const rooster = await post(basis + '/api/supplier/roster', { code: 'TRANSIT' });
      const man = (rooster && rooster.staff || []).find((x) => x.role === 'manager');
      if (!man) return null;
      const r = await post(basis + '/api/supplier/login', { code: 'TRANSIT', staffId: man.id, pin: '1234' });
      return r && r.token ? r.token : null;
    }
  },
  kantoor: {
    sleutel: 'rtg_office_token',
    uitleg: 'een medewerker van RTG met een kantoortoken',
    start: '/apps/backoffice.html',
    async haal(basis) {
      const r = await post(basis + '/api/office/login', { code: 'RTG-OFFICE' });
      return r && r.token ? r.token : null;
    }
  },
  /* Het gezin is de vierde deur van dit huis en werd door browserproeven
     stelselmatig overgeslagen: 79 schermen onder apps/foundation/ gooiden
     "geen sessie" en dat zag eruit als 79 kapotte schermen. Het is een DEUR.
     De sessie is bovendien geen kale string maar een object -- vandaar `vorm`,
     zodat de aanroeper hem goed in localStorage zet. */
  gezin: {
    sleutel: 'rtf_sessie',
    vorm: 'object',
    uitleg: 'de beheerder van een gezin in de RTFoundation',
    start: '/apps/foundation/index.html',
    async haal(basis) {
      const g = await post(basis + '/api/foundation/gezin/maak', { gezinsnaam: 'Proefgezin',
        naam: 'Papa', pin: '1234', bevoegdGezin: true, privacyAkkoord: true });
      if (!g || !g.token) return null;
      return { code: g.code, token: g.token, profiel: { naam: 'Papa', beheerder: true } };
    }
  }
};

async function post(url, lijf) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(lijf) });
  return r.json().catch(() => null);
}

async function postAls(url, lijf, token) {
  const r = await fetch(url, { method: 'POST', headers: {
    'Content-Type': 'application/json', Authorization: 'Bearer ' + token
  }, body: JSON.stringify(lijf) });
  return { status: r.status, data: await r.json().catch(() => null) };
}

/* Een Lifestyle-lid ontstaat hier niet door een tier in een testsessie te
   stoppen. Dit hulpje loopt de bestaande menselijke productroute af: gratis
   account, aanvraag, besluit door een kantoormens op naam, opnieuw inloggen en
   identiteitscontrole. APPWERKT kan zo de premium-apps meten zonder de
   toegangspoort die het juist moet bewijzen te omzeilen. */
async function haalLifestyleLid(basis, kantoorToken) {
  if (!kantoorToken) return { ok: false,
    reden: 'geen kantoorsessie op naam; Lifestyle mag niet via de gedeelde kantoorcode worden toegekend' };
  let uit;
  try {
    uit = await zetSignatureKlaar({
      post: (pad, lijf, token) => postAls(basis + pad, lijf, token),
      tokens: { 'kantoor-op-naam': kantoorToken }
    });
  } catch (e) {
    return { ok: false, reden: String(e && e.message || e), stappen: [] };
  }
  if (!uit || !uit.klaar || !uit.token) return { ok: false,
    reden: uit && uit.reden || 'de menselijke Lifestyle-goedkeuring leverde geen sessie op',
    stappen: uit && uit.stappen || [] };
  return { ok: true, token: uit.token, userId: uit.userId, tier: uit.tier, stappen: uit.stappen || [] };
}

/* Alleen een afzonderlijk lid in de expliciete eigen testdatabase. De
   gewone browserpersona blijft pending; deze synthetische keuring is geen
   verificatie van een werkelijke persoon en kent geen productiebevoegdheid toe. */
async function haalGekeurdProeflid(basis, opties = {}) {
  if (!opties.betaaldeTestDatamap) return { ok: false, reden: 'geen expliciete eigen testdatabase voor het gekeurde proeflid' };
  try {
    const { sessies, overgeslagen } = await haalSessies(basis, ['lid'], opties);
    if (!sessies.lid) return { ok: false, reden: overgeslagen.map(r => r.reden).join('; ') };
    const sessie = sessies.lid;
    const me = await postAls(basis + '/api/auth/me', {}, sessie.waarde);
    const codenaam = me.data && me.data.user && me.data.user.codename;
    if (me.status !== 200 || !codenaam) throw new Error('het proeflid heeft geen eigen codenaam');
    await require('../../test/helper').keurLidGoed(basis, sessie.waarde, codenaam, '1985-05-05');
    const status = await postAls(basis + '/api/verify/status', {}, sessie.waarde);
    if (status.status !== 200 || status.data.status !== 'verified')
      throw new Error('de server bevestigt de proefkeuring niet');
    return { ok: true, sessie };
  } catch (e) { return { ok: false, reden: String(e && e.message || e) }; }
}

/* Expliciete wegwerpwereld voor de bediening achter beschikbaarheidspoorten.
   De bestaande voltooiproef bezit de stads- en vierogenprojectopzet. */
async function haalFoundationProefwereld(basis, opties = {}) {
  if (!opties.betaaldeTestDatamap) return { ok: false, reden: 'geen expliciete eigen testdatabase voor de Foundation-proefwereld' };
  try {
    const w = { datamap: opties.betaaldeTestDatamap, post: (pad, lijf, token) => postAls(basis + pad, lijf, token) };
    const { openStad, actiefProject } = require('./voltooigezin');
    const stad = await openStad(w, 'APPWERKT proefstad');
    let project = null;
    if (opties.gift) {
      project = await actiefProject(w, stad, 'APPWERKT proefproject', 'taal');
      const stand = await w.post('/api/rtfos/gift/stand/zet', {
        ontvanger: { soort: 'wallet', code: 'RTFOUNDATION' },
        vormen: ['eenmalig', 'geoormerkt', 'periodiek'], stand: 'open'
      }, stad.kantoor);
      if (stand.status !== 200 || stand.data.error) throw new Error('de synthetische giftstand werd geweigerd (' + stand.status + ')');
    }
    return { ok: true, synthetisch: true, stadId: stad.id, projectId: project && project.id,
      gift: !!opties.gift, grens: 'Uitsluitend de eigen tijdelijke testdatabase; geen productieaanbod, giftbesluit of werkelijke betaling bewezen.' };
  } catch (e) { return { ok: false, reden: String(e && e.message || e) }; }
}

/* Een gedeeld spelscherm draagt uitsluitend zijn eigen echte schermsessie.
   De twee spelers en hun toestemming ontstaan via de bestaande proefwereld. */
async function haalSpelschermSessie(basis, opties = {}) {
  if (!opties.betaaldeTestDatamap) return { ok: false, reden: 'geen expliciete eigen testdatabase voor het spelscherm' };
  try {
    const w = { datamap: opties.betaaldeTestDatamap, post: (pad, lijf, token) => postAls(basis + pad, lijf, token) };
    const { nieuwLid, verbind } = require('./voltooiwereld');
    const a = await nieuwLid(w, 'scherm-a'), b = await nieuwLid(w, 'scherm-b');
    const kring = await verbind(w, a, b);
    const nieuw = await w.post('/api/member/spel/nieuw', { soort: 'schaak', vrienden: [kring.b.key], wereld: 'rtg' }, a.token);
    const id = nieuw.data && nieuw.data.id;
    if (nieuw.status !== 200 || !id) throw new Error('het proefpotje kon niet worden gemaakt');
    const ja = await w.post('/api/member/spel/antwoord', { id, akkoord: true }, b.token);
    if (ja.status !== 200 || !ja.data.gestart) throw new Error('de tweede proefspeler heeft niet ingestemd');
    const open = await w.post('/api/member/spel/projectie-open', { id, idem: 'schermproef-' + require('node:crypto').randomUUID() }, a.token);
    if (open.status !== 200 || !open.data.code) throw new Error('geen eenmalige proefschermcode');
    const koppel = await w.post('/api/projectie/koppel', { code: open.data.code });
    if (koppel.status !== 200 || !koppel.data.token) throw new Error('de proefschermcode is niet ingewisseld');
    const kijk = await w.post('/api/projectie/kijk', { token: koppel.data.token });
    if (kijk.status !== 200 || kijk.data.spel !== 'schaak' || kijk.data.spelers.length !== 2)
      throw new Error('het echte proefscherm toont het potje niet');
    return { ok: true, token: koppel.data.token };
  } catch (e) { return { ok: false, reden: String(e && e.message || e) }; }
}

const { verbindProeflid, verbindGezinProeflid } = require('./proefverbinding')({ ROLLEN, post, postAls });

/* Haalt de gevraagde rollen op (standaard allemaal) tegen een draaiende
   server. Geeft { sessies, overgeslagen }: sessies is wat er in localStorage
   moet, overgeslagen zegt per mislukte rol waarom. */
async function haalSessies(basis, welke, opties = {}) {
  const namen = welke && welke.length ? welke : Object.keys(ROLLEN);
  const sessies = {}, overgeslagen = [];
  for (const naam of namen) {
    const rol = ROLLEN[naam];
    if (!rol) { overgeslagen.push({ rol: naam, reden: 'onbekende rol' }); continue; }
    let waarde = null, fout = null;
    try { waarde = await rol.haal(basis, opties); } catch (e) { fout = String(e && e.message || e); }
    if (!waarde) { overgeslagen.push({ rol: naam, reden: fout || ('inloggen als ' + naam + ' leverde geen sessie op') }); continue; }
    sessies[naam] = { sleutel: rol.sleutel, waarde, start: rol.start, uitleg: rol.uitleg };
    if (naam === 'lid') {
      const me = await postAls(basis + '/api/auth/me', {}, waarde);
      if (me.status !== 200 || !me.data?.user?.tier) {
        delete sessies[naam]; overgeslagen.push({ rol: naam, reden: 'actuele persoonlijke pas niet bevestigd' });
        continue;
      }
      sessies[naam].tier = me.data.user.tier;
      sessies[naam].betaaldeTestfixture = !!opties.betaaldeTestDatamap;
    }
  }
  return { sessies, overgeslagen };
}

/* Wat een browsercontext in localStorage moet zetten VOORDAT de pagina laadt --
   sessie.js van de RTFoundation beslist al bij het inlezen over zijn deur, dus
   achteraf zetten is te laat. */
function opslagVoor(sessies) {
  const uit = { rtg_cookieinfo_v1: '1' };
  for (const s of Object.values(sessies)) {
    uit[s.sleutel] = typeof s.waarde === 'string' ? s.waarde : JSON.stringify(s.waarde);
  }
  return uit;
}

module.exports = { ROLLEN, haalSessies, haalLifestyleLid, haalGekeurdProeflid, haalFoundationProefwereld, haalSpelschermSessie, opslagVoor,
  verbindProeflid, verbindGezinProeflid, rondLidAf };

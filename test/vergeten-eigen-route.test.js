/* WAT EEN ANDER LID EN EEN ZAAK NOG ZIEN ALS IEMAND ZIJN GEGEVENS LIET VERWIJDEREN (AVG
   art. 17; server/kern/vergeten/eigenladen.js), door de echte routes.

   De bezem van test/vergeten.test.js leest de opslag. Deze toets vraagt de schermen: daar
   stond na het verwijderen nog zijn beoordeling van een vakantiehuis, zijn uitnodiging met
   ziekenhuis en notitie, en "user-37: ja" onder een verjaardag.

   Twee leden lopen dezelfde weg (test/lib/eigensporen.js), elk met de ander als wederpartij.
   Wilma verwijdert haar gegevens; van Bram moet daarna alles er nog staan. De server start
   daarna opnieuw op dezelfde opslag: wat weg is, blijft weg.

   De opslag kiest de omgeving, dus deze toets draait ook op PostgreSQL. Daar is een geslaagd
   antwoord met een niet-opgeslagen wijziging een 500.

   Draai: node --test test/vergeten-eigen-route.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, stopNet, maakBetaaldRtgTestaccount } = require('./helper');
const { openZaken } = require('./lib/zaaksporen');
const { laatEigenSporen, dag } = require('./lib/eigensporen');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-vergeten-eigen-'));
const WACHTWOORD = 'geheim12345';
const ENV = { NODE_ENV: 'test', RTG_DEMO: '1', RTG_DATA_DIR: TMP, RTG_AI_UIT: '1', SMTP_URL: '' };
let BASE, child, zaak, wilma, bram, voor, na;

async function api(pad, body, token, koppen) {
  const headers = { 'Content-Type': 'application/json', ...koppen };
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(BASE + pad, { method: 'POST', headers, body: JSON.stringify(body || {}) });
  const tekst = await r.text();
  let uit; try { uit = JSON.parse(tekst); } catch (e) { uit = { rauw: tekst }; }
  return { status: r.status, body: uit };
}
async function lukt(pad, body, token) {
  const r = await api(pad, body, token);
  assert.equal(r.status, 200, pad + ' landt: ' + JSON.stringify(r.body).slice(0, 240));
  return r.body;
}
async function nieuwLid(naam) {
  const email = naam + '@example.test';
  const r = await lukt('/api/auth/register', { name: naam + ' Proef', email, phone: '0612' + String(Date.now()).slice(-6),
    password: WACHTWOORD, geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
  maakBetaaldRtgTestaccount(TMP, email);
  const staat = await lukt('/api/state', {}, r.token);
  return { email, token: r.token, codenaam: (staat.state || staat).user.codename, sleutel: (await lukt('/api/member/connections', {}, r.token)).me };
}

/* Wat de beheerder van een werkruimte in Werk OS ziet: wie er werken en het project dat dit lid opzette. */
const werkruimteVan = async ({ sporen: { werk } }) => ({ leden: (await lukt('/api/bedrijf/leden', werk.beheer)).leden,
  project: (await lukt('/api/bedrijf/project', { ...werk.beheer, projectId: werk.projectId })).project });
/* Alles wat deze toets van Bram en van de zaak leest, in een keer: voor en na de wissing
   dezelfde vragen, zodat het verschil van de wissing komt. */
async function kijk() {
  const t = bram.token, huis = wilma.sporen.thuis, zijnHuis = bram.sporen.thuis;
  return {
    beoordelingen: await lukt('/api/thuis/reviews', { id: huis.vanAnder }, t),
    beoordelingenBram: await lukt('/api/thuis/reviews', { id: zijnHuis.vanAnder }, t),
    vrij: (await lukt('/api/thuis/detail', { id: huis.vanAnder, van: dag(10), tot: dag(12) }, t)).huis.beschikbaar,
    bord: await lukt('/api/thuis/bord', {}, t),
    reizen: (await lukt('/api/thuis/mijn', {}, t)).reizen,
    wens: (await lukt('/api/thuis/wenslijst', {}, t)).huizen,
    zoek: (await lukt('/api/thuis/zoek', { plaats: 'Ibiza' }, t)).huizen,
    gesprek: { voorbij: await lukt('/api/thuis/berichten', { ref: huis.voorbij }, t), toegezegd: await lukt('/api/thuis/berichten', { ref: huis.toegezegd }, t) },
    agenda: (await lukt('/api/agenda/bereik', { van: dag(1), tot: dag(60) }, t)).items,
    notities: await lukt('/api/notities/mijn', {}, t),
    vrienden: (await lukt('/api/member/connections', {}, t)).connections,
    laden: (await lukt('/api/privacy/export', {}, t)).eigenAantekeningen,
    stats: await lukt('/api/supplier/salon/stats', {}, zaak),
    pr: await lukt('/api/supplier/pr/overzicht', {}, zaak),
    bel: (await lukt('/api/supplier/notifications', {}, zaak)).notifications,
    werkruimte: await werkruimteVan(wilma), werkruimteBram: await werkruimteVan(bram)
  };
}
/* Wat er van dit lid in `wat` te lezen is: zijn codenaam, zijn sleutel en zijn eigen woorden. */
const teLezen = (lid, wat) => {
  const t = JSON.stringify(wat);
  return [lid.codenaam, ...lid.sporen.woorden].filter((w) => t.includes(w)).concat(new RegExp(lid.sleutel + '(?!\\d)').test(t) ? [lid.sleutel] : []);
};

test.before(async () => {
  ({ child, base: BASE } = await startServer({ env: ENV }));
  zaak = (await openZaken(lukt)).zaak;
  wilma = await nieuwLid('wilma'); bram = await nieuwLid('bram');
  wilma.sporen = await laatEigenSporen({ lukt, lid: wilma, ander: bram, zaak, staart: 'PROEF' });
  bram.sporen = await laatEigenSporen({ lukt, lid: bram, ander: wilma, zaak, staart: 'BUUR' });
  voor = await kijk();
});
test.after(async () => { if (child) await stop(child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('0. voor het verwijderen lezen Bram en de zaak overal wat Wilma schreef', async () => {
  for (const deel of ['beoordelingen', 'bord', 'reizen', 'wens', 'zoek', 'gesprek', 'agenda', 'notities', 'vrienden', 'pr'])
    assert.ok(teLezen(wilma, voor[deel]).includes(wilma.codenaam), deel + ' noemt ' + wilma.codenaam);
  for (const woord of ['ZOLDERTRAPPROEF', 'BEDHEKPROEF', 'DREMPELPROEF', 'KIPPENPROEF', 'BLOEMPOTPROEF', 'CHEMOPROEF', 'ZAALVIERPROEF', 'MEENEEMPROEF', 'BOODSCHAPPROEF'])
    assert.ok(teLezen(wilma, voor).includes(woord), 'Bram leest ' + woord);
  assert.equal(voor.zoek.length, 2, 'en hij kan haar huizen boeken');
  assert.deepEqual(voor.vrienden.map((v) => v.codename), [wilma.codenaam]);
});

/* Wat zij zelf intypte en niet in haar uitvoer staat, hoort de uitvoer te noemen. */
const NIET_IN_UITVOER = { FILMAVOND: /apparaten thuis/, DOVENTOLK: /Uw voorkeuren/, AFSPEELLIJST: /afspeellijsten/, FOTOALBUM: /fotoalbums/,
  HORLOGE: /gekoppelde horloges/, TELEFOON: /telefoons en meettoestellen/, BESTEMMING: /tickets/, STRAATNAAM: /Uw adres/, NXPASPOORT: /identiteitsbewijs/, TEKENAAR: /handtekening/, VLINDERS: /profiel/,
  ROLLATOR: /reserveringen en boekingen/, BEDHEK: /reserveringen en boekingen/, DREMPEL: /reserveringen en boekingen/, KIPPEN: /reserveringen en boekingen/,
  ZOLDERTRAP: /uw beoordelingen/, BLOEMPOT: /een huis dat u verhuurt/, WERKNAAM: /Werk OS/,
  EERSTEVERSIE: /eigen website/, TWEEDEVERSIE: /eigen website/ };

test('1. "al mijn gegevens": haar gezondheid en haar eigen aantekeningen zitten erin, en niets van een ander', async () => {
  const uit = await lukt('/api/privacy/export', {}, wilma.token);
  assert.deepEqual(uit.identiteit.ontbrekendeBronnen, [], 'alle zeven identiteitsprojecties zijn operationeel aangesloten');
  assert.equal(Object.keys(uit.identiteit.bronnen).length, 7);
  const { note, nietInDezeUitvoer, ...inhoud } = uit, tekst = JSON.stringify(inhoud);
  const erin = wilma.sporen.woorden.filter((w) => tekst.includes(w));
  assert.deepEqual(erin.map((w) => w.replace('PROEF', '')).sort(), ['BIJNAAM', 'BOODSCHAP', 'BROODBAKKEN', 'CARDIOLOOG', 'CHEMO', 'CONTACT', 'EPILEPSIE', 'INSULINE', 'KLUISCODE', 'KNIEOEFENING', 'KWAAL',
    'LEKKAGE', 'MEDICIJN', 'MEENEEM', 'PREI', 'ROKEN', 'STERRENKUNDE', 'TANTE', 'VERLIES', 'WANDELEN', 'ZAALVIER', 'ZORGEN']);
  for (const w of wilma.sporen.woorden.filter((x) => !erin.includes(x))) {
    const soort = NIET_IN_UITVOER[w.replace('PROEF', '')];
    assert.ok(soort && nietInDezeUitvoer.some((r) => soort.test(r)), w + ' zit niet in de uitvoer, en die zegt dat ook niet');
  }
  const eigen = JSON.stringify(uit.eigenAantekeningen);
  assert.equal(/user-\d+/.test(eigen) || eigen.includes(bram.codenaam), false, 'met wie zij iets deelde staat er niet bij');
});

test('2. Wilma laat haar gegevens verwijderen; daarna start de server opnieuw', async () => {
  const meet = (lid) => api('/api/toestel/meting', { onderwerp: 'slaap', waarde: 7 }, null, { 'x-rtg-toestel': lid.sporen.laden.toestel });
  assert.equal((await meet(wilma)).status, 200, 'haar horloge schrijft tot dan toe zelf');
  await lukt('/api/privacy/delete', { geldGezien: true }, wilma.token); // zij las eerst wat er van haar verblijven vaststaat
  assert.ok([401, 403].includes((await api('/api/state', {}, wilma.token)).status), 'haar sessie is voorbij');
  await stopNet(child);
  ({ child, base: BASE } = await startServer({ env: ENV }));
  bram.token = (await lukt('/api/auth/login', { login: bram.email, password: WACHTWOORD, pasApp: 'rtg' })).token;
  const rooster = await lukt('/api/supplier/roster', { code: 'KIKUNOI' });
  zaak = (await lukt('/api/supplier/login', { code: 'KIKUNOI', staffId: rooster.staff.find((x) => x.role === 'manager').id, pin: '1234' })).token;
  na = await kijk();
  assert.equal((await meet(wilma)).status, 401, 'haar horloge schrijft niet meer door');
  assert.equal((await meet(bram)).status, 200);
});

test('3. op geen enkel scherm staat nog iets van haar; wat Bram zelf intypte staat er nog', async () => {
  const { werkruimte, ...schermen } = na;   // het dossier van een organisatie: toets 11
  assert.deepEqual(teLezen(wilma, schermen), []);
  for (const deel of ['beoordelingenBram', 'reizen', 'agenda', 'notities', 'laden', 'pr'])
    assert.deepEqual(teLezen(bram, na[deel]), teLezen(bram, voor[deel]), deel);
});

test('4. RTG Thuis: haar beoordeling staat nergens meer, en haar cijfer telt nog mee', async () => {
  assert.equal(voor.beoordelingen.reviews.length, 1);
  assert.deepEqual(na.beoordelingen, { ok: true, rating: { sterren: 2, aantal: 1 }, reviews: [] });
  assert.deepEqual(na.beoordelingenBram, voor.beoordelingenBram, 'die van Bram staat er zoals hij was');
});

test('5. zij als gast bij Bram: wat nog moest beginnen vervalt, en wat voorbij is telt in zijn boeken', async () => {
  assert.deepEqual([voor.vrij, na.vrij], [false, true], 'de periode is weer vrij');
  assert.deepEqual([voor.bord.aanvragen.length, voor.bord.komend.length], [1, 2]);
  assert.deepEqual([na.bord.aanvragen, na.bord.komend], [[], []], 'er wacht niemand meer op een antwoord of een sleutel');
  assert.equal(na.bord.inkomstenTotaal, voor.bord.inkomstenTotaal, 'zijn inkomsten kloppen nog');
  assert.deepEqual(na.gesprek.voorbij.berichten.map((b) => [b.van, b.tekst]),
    [[bram.codenaam, 'Nee hoor, (verwijderd), alles is gelijkvloers.']], 'zijn eigen antwoord blijft, zonder haar naam');
});

test('6. zij als verhuurder: haar huis is weg, en Bram ziet bij zijn reizen wat er met zijn verblijf gebeurde', async () => {
  assert.deepEqual([na.zoek, na.wens], [[], []], 'het is niet meer te vinden en niet meer te bewaren');
  const huis = wilma.sporen.thuis.vanLid, later = { van: dag(50), tot: dag(52) };
  assert.equal((await api('/api/thuis/detail', { id: huis }, bram.token)).status, 404);
  assert.equal((await api('/api/thuis/boek', { id: huis, ...later, gasten: 2 }, bram.token)).status, 404);
  const reis = (lijst, ref) => lijst.find((r) => r.ref === ref), zijn = bram.sporen.thuis, haar = wilma.sporen.thuis;
  const stand = (ref) => [reis(voor.reizen, ref).status, reis(na.reizen, ref).status];
  assert.deepEqual(stand(haar.wacht), ['aangevraagd', 'afgewezen']);
  for (const ref of [haar.toegezegd, zijn.open]) {
    assert.deepEqual(stand(ref), ['bevestigd', 'geannuleerd']);
    assert.equal(reis(na.reizen, ref).terugPct, 100, 'hij annuleerde niet zelf: alles gaat terug');
  }
  const was = reis(voor.reizen, zijn.voorbij), is = reis(na.reizen, zijn.voorbij);
  assert.deepEqual(is, { ...was, host: '(verwijderd)' }, 'waar hij al is geweest blijft bij zijn reizen staan');
  assert.deepEqual(na.gesprek.toegezegd.berichten, []);
});

test('7. de agenda van Bram: haar uitnodigingen zijn vervallen, en onder zijn afspraken staat geen deelnemer zonder naam', async () => {
  const titels = (lijst) => lijst.map((i) => i.titel).sort();
  assert.deepEqual(titels(voor.agenda), ['CHEMOBUUR', 'CHEMOPROEF', 'Controle bij CARDIOLOOGBUUR', 'Verjaardag BUUR', 'Verjaardag PROEF']);
  assert.deepEqual(na.agenda, voor.agenda.filter((i) => !i.van).map((i) => ({ ...i, deelnemers: [] })), 'zijn eigen afspraken, verder onveranderd');
  assert.deepEqual(voor.agenda.find((i) => i.id === wilma.sporen.agenda.feest).deelnemers, [{ codenaam: wilma.codenaam, status: 'ja' }]);
});

test('8. zijn notities en zijn vrienden: haar lijstjes zijn weg, de zijne houdt hij', async () => {
  assert.equal(voor.notities.gedeeld.length, 2);
  assert.deepEqual(na.notities.gedeeld, []);
  assert.deepEqual(na.notities.eigen, voor.notities.eigen.map((n) => ({ ...n, gedeeldMet: [] })));
  assert.deepEqual(na.vrienden, [], 'geen vriend zonder naam');
});

test('9. De Salon: de uitslag en de aantallen blijven, en haar aanbieding is niet meer in te wisselen', async () => {
  assert.deepEqual(na.stats, voor.stats);
  const wissel = (lid) => api('/api/supplier/salon/deal/redeem', { code: lid.sporen.salon.claim, idem: 'route-kassa-' + lid.codenaam }, zaak);
  const van = await wissel(wilma);
  assert.equal(van.status, 404, JSON.stringify(van.body));
  assert.equal((await wissel(bram)).status, 200, 'die van Bram werkt gewoon');
});

test('10. wat de zaak over haar schreef: geplaatst zonder haar naam, en wat gepland stond wacht op de manager', async () => {
  const post = (lijst, id) => lijst.bereik.find((p) => p.id === id);
  assert.equal(post(na.pr, wilma.sporen.salon.post).tekst, 'Dank aan (verwijderd) voor de mooie avond');
  assert.deepEqual(post(na.pr, bram.sporen.salon.post), post(voor.pr, bram.sporen.salon.post));
  const plan = (lijst, id) => lijst.campagnes.find((c) => c.id === id);
  const { gepland, geplandeDeal } = wilma.sporen.salon, reden = 'er stond een naam in die er niet meer is; plan een nieuwe zonder die naam';
  assert.deepEqual(plan(na.pr, gepland), { ...plan(voor.pr, gepland), tekst: 'Zaterdag kookt (verwijderd) bij ons mee', status: 'tegengehouden', reden });
  assert.deepEqual(plan(na.pr, geplandeDeal), { ...plan(voor.pr, geplandeDeal), titel: 'Menu (verwijderd)', status: 'tegengehouden', reden });
  for (const id of [bram.sporen.salon.gepland, bram.sporen.salon.geplandeDeal]) assert.deepEqual(plan(na.pr, id), plan(voor.pr, id));
  const nieuw = na.bel.filter((n) => !voor.bel.some((v) => v.id === n.id)).map((n) => n.body).sort();
  assert.deepEqual(nieuw, ['"Menu (verwijderd)": ' + reden + '.', '"Zaterdag kookt (verwijderd) bij ons mee": ' + reden + '.'], 'de manager hoort het meteen in de bel');

  // de manager haalt hem weg, met de knop die er al was
  await lukt('/api/supplier/pr/plan/weg', { id: gepland }, zaak);
  const over = await lukt('/api/supplier/pr/overzicht', {}, zaak);
  assert.equal(plan(over, gepland), undefined);
  assert.ok(plan(over, geplandeDeal), 'alleen die ene');
});

test('11. Werk OS: haar account en haar toegang zijn weg; haar werk en de naam waaronder zij werkte zijn van de organisatie', async () => {
  const eigen = (kijkt, lid) => kijkt.leden.find((l) => l.id === lid.sporen.werk.lidId);
  assert.equal(eigen(voor.werkruimte, wilma).status, 'actief');
  assert.deepEqual(eigen(na.werkruimte, wilma), { ...eigen(voor.werkruimte, wilma), status: 'uit dienst' });
  assert.deepEqual(na.werkruimte.project, voor.werkruimte.project, 'het project dat zij opzette staat er nog');
  assert.deepEqual(na.werkruimteBram, voor.werkruimteBram);
  const open = (lid) => api('/api/bedrijf/mijn-rechten', lid.sporen.werk.zelf);
  assert.notEqual((await open(wilma)).status, 200, 'haar sleutel opent de werkruimte niet meer');
  assert.equal((await open(bram)).status, 200, 'die van Bram wel');
});

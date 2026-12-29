/* WAT EEN ZAAK ZELF OVER EEN LID BIJHIELD, NA 'VERWIJDER MIJN GEGEVENS' (AVG art. 17),
   door de echte routes en op de schermen van de zaak: een vaste afspraak, een wachtlijst, het
   dossier van een modezaak, een gastprofiel, een bezorgadres, een gastenlijst, een hulpvraag
   en een bericht via haar eigen site.

   Twee leden lopen dezelfde weg (test/lib/zaakdossiers.js). Wilma verwijdert haar gegevens;
   van Bram moet daarna alles er nog staan. De server start daarna opnieuw op dezelfde opslag.
   Wat er bij test/vergeten-zaken-route.test.js staat (Mall, offertes, beoordelingen, bel) komt
   hier niet terug.

   De opslag kiest de omgeving, dus deze toets draait ook op PostgreSQL. Daar is een
   geslaagd antwoord met een niet-opgeslagen wijziging een 500.

   Draai: node --test test/vergeten-zaakdossiers-route.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, stopNet, maakBetaaldRtgTestaccount } = require('./helper');
const { openZaken } = require('./lib/zaaksporen');
const { openDossiers, laatDossiers, leefDoorDossiers } = require('./lib/zaakdossiers');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-vergeten-dossiers-'));
const WACHTWOORD = 'geheim12345';
const ENV = { NODE_ENV: 'test', RTG_DEMO: '1', RTG_DATA_DIR: TMP, RTG_AI_UIT: '1', SMTP_URL: '' };
let BASE, child, zaken, wilma, bram, voor, na;

async function api(pad, body, token) {
  const headers = { 'Content-Type': 'application/json' };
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
  const staat = await lukt('/api/state', {}, r.token), user = (staat.state || staat).user;
  return { email, token: r.token, codenaam: user.codename, key: 'user-' + user.id };
}
const meldingen = async (lid) => (await lukt('/api/privacy/export', {}, lid.token)).notifications;

/* Wat de zaken op hun schermen lezen. Het vakbord staat er met opzet niet bij: dat openen
   plant de volgende vaste afspraak in, en juist dat moet na de wissing gebeuren. */
async function kijk() {
  const staat = (await lukt('/api/supplier/state', {}, zaken.zaak)).state;
  const rekening = async (id) => (await lukt('/api/supplier/horeca/rekening', { rekeningId: id }, zaken.zaak)).rekening;
  return {
    winkel: (await lukt('/api/supplier/retail', {}, zaken.winkel)).retail,
    gasten: (await lukt('/api/supplier/horeca/gasten', {}, zaken.zaak)).gasten,
    werkblad: await lukt('/api/supplier/eten/werkblad', { rol: 'management' }, zaken.zaak),
    rekeningen: Object.fromEntries(await Promise.all([wilma, bram].flatMap((lid) => ['bezorging', 'afhaal', 'tafel'].map(async (n) => [lid.sporen[n], await rekening(lid.sporen[n])])))),
    zaal: (await lukt('/api/supplier/horeca/verzoeken', {}, zaken.zaak)).verzoeken,
    aandacht: (await lukt('/api/supplier/aandacht', {}, zaken.zaak)).aandacht,
    klussen: staat.tickets, bel: staat.notifications, avonden: staat.events
  };
}
/* Wat er van dit lid in `wat` te lezen is: zijn sleutel, zijn codenaam (ook in kleine letters)
   en de woorden die over hem zijn ingetypt. */
function teLezen(lid, wat) {
  const t = JSON.stringify(wat);
  return [...(new RegExp(lid.key + '(?!\\d)').test(t) ? [lid.key] : []), ...(t.toLowerCase().includes(lid.codenaam.toLowerCase()) ? [lid.codenaam] : []),
    ...lid.sporen.woorden.filter((w) => t.includes(w))];
}
const woorden = (lid, ...stammen) => stammen.map((s) => s + lid.staart);

test.before(async () => {
  ({ child, base: BASE } = await startServer({ env: ENV }));
  zaken = await openDossiers(lukt, await openZaken(lukt));
  wilma = { ...(await nieuwLid('wilma')), staart: 'PROEF' }; bram = { ...(await nieuwLid('bram')), staart: 'BUUR' };
  wilma.sporen = await laatDossiers({ lukt, zaken, lid: wilma, buur: bram.token, staart: wilma.staart });
  bram.sporen = await laatDossiers({ lukt, zaken, lid: bram, buur: wilma.token, staart: bram.staart });
  // Bram wacht achter Wilma op een plek bij haar avond, en zij achter hem bij die van hem
  await lukt('/api/wachtlijst', { supplierCode: 'KIKUNOI', eventId: wilma.sporen.komend }, bram.token);
  await lukt('/api/wachtlijst', { supplierCode: 'KIKUNOI', eventId: bram.sporen.komend }, wilma.token);
  voor = await kijk();
});
test.after(async () => { if (child) await stop(child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('0. voor het verwijderen lezen de zaken alles van allebei', () => {
  for (const lid of [wilma, bram]) {
    const verwacht = { winkel: [lid.key, lid.codenaam, ...woorden(lid, 'MAAT', 'STOMA', 'UITVAART', 'ROUWBAND')], gasten: [lid.codenaam, ...woorden(lid, 'GLUTEN', 'HOEKTAFEL', 'VERPLEGER')],
      aandacht: [lid.codenaam, ...woorden(lid, 'AANVAL')], klussen: [lid.codenaam, ...woorden(lid, 'INFUUS')], avonden: [lid.key, lid.codenaam] };
    for (const [deel, w] of Object.entries(verwacht)) for (const x of w) assert.ok(teLezen(lid, voor[deel]).includes(x), deel + ' noemt ' + x + ': ' + teLezen(lid, voor[deel]));
    for (const w of woorden(lid, 'ACHTERHUIS', 'BUURVROUW', 'SCHELPDIER', 'KNOFLOOK', 'OPPAS', 'SELDERIJ', 'RIETJE', 'KUNSTGEBIT', 'LUPINE'))
      assert.ok(teLezen(lid, [voor.werkblad, voor.rekeningen]).includes(w), 'de rekeningen noemen ' + w);
    for (const w of woorden(lid, 'GEBARENTOLK', 'INFUUS', 'AANVAL')) assert.ok(teLezen(lid, voor.bel).includes(w), 'de bel noemt ' + w);
  }
});

test('1. Wilma laat haar gegevens verwijderen; daarna werken de zaken door, ook na een herstart', async () => {
  voor.meldingen = await meldingen(bram);
  await lukt('/api/privacy/delete', {}, wilma.token);
  await stopNet(child);
  ({ child, base: BASE } = await startServer({ env: ENV }));
  bram.token = (await lukt('/api/auth/login', { login: bram.email, password: WACHTWOORD, pasApp: 'rtg' })).token;
  const baas = async (code) => {
    const rooster = await lukt('/api/supplier/roster', { code });
    return (await lukt('/api/supplier/login', { code, staffId: rooster.staff.find((x) => x.role === 'manager').id, pin: '1234' })).token;
  };
  zaken = { zaak: await baas('KIKUNOI'), vak: await baas('AYAKA'), winkel: await baas('MAISON') };
  await leefDoorDossiers({ lukt, zaken });
  const vak = await lukt('/api/supplier/vak/pro', {}, zaken.vak); // dit plant de volgende vaste afspraken
  na = { ...(await kijk()), vak, meldingen: await meldingen(bram) };
});

test('2. de vakzaak: haar vaste afspraak en haar wachtlijst zijn weg, en er wordt niets meer voor haar gepland', async () => {
  assert.deepEqual(na.vak.ritmes.map((r) => r.id), [bram.sporen.ritme]);
  assert.deepEqual(na.vak.wachtlijst.map((w) => w.klant), [bram.codenaam]);
  const { teBevestigen } = await lukt('/api/supplier/vak/bord', {}, zaken.vak);
  assert.deepEqual(teBevestigen.filter((b) => /^Vaste afspraak /.test(b.note || '')).map((b) => b.klant), [bram.codenaam], 'alleen voor Bram staat de volgende afspraak klaar');
});

test('3. de modezaak: haar dossier is weg, wat apart lag is weer te koop en de paskamer wacht niet meer op haar', async () => {
  const { klanten, styling, apart, paskamer } = na.winkel;
  assert.deepEqual([klanten, styling, apart, paskamer].map((l) => l.map((x) => x.key)), [[bram.key], [bram.key], [bram.key], [bram.key]]);
  const dossier = (await lukt('/api/supplier/retail/klant', { key: wilma.key }, zaken.winkel)).klant;
  assert.deepEqual([dossier.codenaam, dossier.maten, dossier.voorkeuren, dossier.wishlist, dossier.notities, dossier.sinds], [null, {}, '', [], [], null]);
  const voorraad = (beeld) => beeld.winkel.artikelen.flatMap((a) => a.varianten).find((v) => v.vsku === wilma.sporen.vsku).voorraad;
  assert.equal(voorraad(na), voorraad(voor) + 1, 'een stuk terug: dat van haar; dat van Bram ligt nog apart');
  assert.deepEqual(na.winkel.klanten[0], voor.winkel.klanten.find((k) => k.key === bram.key), 'het dossier van Bram is onveranderd');
});

test('4. het restaurant: haar gastprofiel is weg, dat van Bram niet', () => {
  assert.deepEqual(na.gasten, voor.gasten.filter((g) => g.naam === bram.codenaam));
  assert.equal(na.gasten.length, 1);
});

test('5. RTG Eten: haar adres, haar allergie en alles wat zij schreef zijn van de rekening af; gerechten en bedragen blijven', () => {
  const rek = (beeld, lid, welke) => beeld.rekeningen[lid.sporen[welke]];
  const boeken = (r) => ({ totalen: r.totalen, openstaand: r.openstaand, status: r.status, regels: r.regels.map((g) => [g.id, g.naam, g.aantal, g.centen, g.stand]) });
  for (const welke of ['bezorging', 'afhaal', 'tafel']) assert.deepEqual(boeken(rek(na, wilma, welke)), boeken(rek(voor, wilma, welke)), welke + ': de administratie van de zaak is gelijk');

  const thuis = rek(na, wilma, 'bezorging');
  assert.deepEqual([thuis.bezorg.adres, thuis.bezorg.postcode, thuis.bezorg.opmerking, thuis.bezorg.stand], [null, null, null, 'geleverd']);
  assert.deepEqual(thuis.regels.map((g) => [g.allergie, g.notitie, g.door]), [[null, null, 'gast']]);

  // hier moet de keuken nog aan beginnen: een leeg veld zou zij lezen als "geen allergie"
  const ophalen = rek(na, wilma, 'afhaal');
  assert.equal(ophalen.afhaal.opmerking, null);
  assert.deepEqual(ophalen.regels.map((g) => [g.allergie, g.notitie, g.bevestiging]), [['(op verzoek verwijderd)', null, 'wacht']]);
  assert.match(ophalen.regels[0].bevestigingUitleg, /ook zijn allergie. Vraag het hem na, of wijs het gerecht af/);

  const tafel = rek(na, wilma, 'tafel'), eerst = rek(voor, wilma, 'tafel');
  assert.deepEqual(tafel.deelnemers.map((d) => [d.handle, d.account, 'hash' in d]), [[bram.codenaam, bram.codenaam, false], ['Gast 2', null, false]], 'de sleutel van een stoel toont het scherm van niemand');
  assert.deepEqual([tafel.deelnemers[0], tafel.regels[0]], [eerst.deelnemers[0], eerst.regels[0]], 'de stoel en het gerecht van Bram zijn onveranderd');
  assert.deepEqual([tafel.regels[1].door, tafel.regels[1].notitie, tafel.regels[1].allergie], ['gast', null, '(op verzoek verwijderd)']);

  // haar codenaam staat nog op een plek: `gastId`, waar een late betaling de rekening mee vindt
  for (const welke of ['bezorging', 'afhaal']) assert.equal(rek(na, wilma, welke).gastId, wilma.codenaam);
  const zonderGastId = Object.values(na.rekeningen).map((r) => ({ ...r, gastId: null }));
  assert.deepEqual(teLezen(wilma, [zonderGastId, na.werkblad]), []);
  assert.deepEqual(['bezorging', 'afhaal'].map((w) => rek(na, bram, w)), ['bezorging', 'afhaal'].map((w) => rek(voor, bram, w)), 'de rekeningen van Bram zijn onveranderd');
});

test('6. haar klacht staat nog op de rij van de zaak, zonder woorden en zonder naam', () => {
  const klacht = (beeld, lid) => beeld.zaal.find((v) => v.rekeningId === lid.sporen.bezorging);
  assert.ok(teLezen(wilma, klacht(voor, wilma)).includes('HAARSPELDPROEF'), 'voor het verwijderen stond haar klacht er');
  assert.deepEqual([klacht(na, wilma).tekst, klacht(na, wilma).door, klacht(na, wilma).stand], [null, 'Gast', klacht(voor, wilma).stand]);
  assert.equal(klacht(na, bram).tekst, klacht(voor, bram).tekst);
});

test('7. de bel en de werklijst: de regels blijven tellen, zonder een woord van haar', () => {
  const klus = (beeld, lid) => beeld.klussen.find((t) => voor.klussen.some((v) => v.id === t.id && v.text.includes('INFUUS' + lid.staart)));
  assert.deepEqual([klus(na, wilma).text, klus(na, wilma).by, klus(na, wilma).status], ['Vraag via de website: (op verzoek verwijderd)', 'RTG-web · (verwijderd)', 'open']);
  assert.deepEqual(klus(na, bram), klus(voor, bram));
  const regels = (beeld, woord) => beeld.bel.filter((n) => voor.bel.some((v) => v.id === n.id && JSON.stringify(v).includes(woord)));
  for (const woord of ['GEBARENTOLKPROEF', 'INFUUSPROEF', 'AANVALPROEF']) {
    assert.deepEqual(regels(na, woord).map((n) => [n.title, n.body]), [['Melding vervallen', 'De inhoud is niet meer beschikbaar.']], woord);
    assert.match(regels(na, woord)[0].at, /T00:00:00/, 'zonder het tijdstip waarop zij schreef');
  }
  for (const woord of ['GEBARENTOLKBUUR', 'INFUUSBUUR', 'AANVALBUUR']) assert.deepEqual(regels(na, woord), regels(voor, woord));
  // wat erbij kwam vraagt de zaak iets opnieuw te vragen, zonder te zeggen van wie of wat
  const nieuw = na.bel.filter((n) => !voor.bel.some((v) => v.id === n.id));
  assert.ok(nieuw.length && nieuw.every((n) => n.title === 'Vraag allergieën en wensen opnieuw'), JSON.stringify(nieuw.map((n) => n.title)));
  assert.deepEqual(teLezen(wilma, nieuw), []);
});

test('8. haar hulpvraag is weg, die van Bram niet', () => {
  assert.deepEqual(na.aandacht, voor.aandacht.filter((x) => x.key === bram.key));
  assert.equal(na.aandacht.length, 1);
});

test('9. de avonden: van de gastenlijst van een komende avond is zij af; bij een avond die geweest is blijft het aantal kloppen', async () => {
  const gasten = (beeld, id) => beeld.avonden.find((e) => e.id === id).guests.map((g) => [g.key, g.codename, g.qty]);
  assert.deepEqual(gasten(na, wilma.sporen.geweest), [[null, '(verwijderd)', 2]]);
  assert.deepEqual(gasten(na, wilma.sporen.komend), []);
  for (const e of ['geweest', 'komend']) assert.deepEqual(gasten(na, bram.sporen[e]), [[bram.key, bram.codenaam, 2]]);
  /* Bram stond als eerste te wachten. Hij krijgt wat hij bij een gewone afmelding ook krijgt:
     een bericht dat er plek is. Hij staat daarmee nog niet op de gastenlijst. */
  const vrij = (lijst) => lijst.filter((m) => m.title === 'Er is een plek vrij!').map((m) => m.body.split(' (')[0]);
  assert.deepEqual([vrij(voor.meldingen), vrij(na.meldingen)], [[], ['Er kwam een plek vrij voor Wijnavond PROEF bij Sal de Mar']]);
  const wacht = await lukt('/api/wachtlijst/mijn', {}, bram.token);
  assert.equal(wacht.wachtlijst.length, 1, 'zijn eigen plek op de wachtlijst voor zijn avond staat er nog');
});

test('10. op geen enkel scherm van deze zaken staat nog iets van haar', () => {
  const { rekeningen, vak, meldingen, ...rest } = na;
  for (const [deel, w] of Object.entries(rest)) assert.deepEqual(teLezen(wilma, w), [], deel);
  // in het klantenboek van de vakzaak staat zij nog met een boeking: die houdt haar klant (NOG_OPEN in test/vergeten.test.js)
  assert.deepEqual(teLezen(wilma, { ...vak, klanten: [] }), []);
  assert.deepEqual(teLezen(wilma, meldingen).filter((w) => w !== wilma.codenaam), []);
});

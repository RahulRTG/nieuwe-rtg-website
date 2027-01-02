/* WAT EEN ZAAK EN EEN ANDER LID NOG ZIEN ALS IEMAND ZIJN GEGEVENS LIET VERWIJDEREN
   (AVG art. 17; server/kern/vergeten/zaakboeken.js), door de echte routes.

   De bezem van test/vergeten.test.js leest de opslag. Deze toets vraagt de schermen, want
   daar las een zaak na het verwijderen nog de vraag van het lid in de Mall, en daar stond
   zijn beoordeling met codenaam op een openbare lijst.

   Twee leden lopen dezelfde weg langs de zaken (test/lib/zaaksporen.js). Wilma verwijdert
   haar gegevens; van Bram moet daarna alles er nog staan. De server start daarna opnieuw op
   dezelfde opslag: wat weg is, blijft weg.

   De opslag kiest de omgeving, dus deze toets draait ook op PostgreSQL. Daar is een
   geslaagd antwoord met een niet-opgeslagen wijziging een 500.

   Draai: node --test test/vergeten-zaken-route.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, stopNet, maakBetaaldRtgTestaccount } = require('./helper');
const { openZaken, laatSporen, leefDoor } = require('./lib/zaaksporen');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-vergeten-zaken-'));
const WACHTWOORD = 'geheim12345';
const ENV = { NODE_ENV: 'test', RTG_DEMO: '1', RTG_DATA_DIR: TMP, RTG_AI_UIT: '1', SMTP_URL: '', OFFICE_CODE: 'VERGETEN-KEURING-1' };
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
  const staat = await lukt('/api/state', {}, r.token);
  return { email, token: r.token, codenaam: (staat.state || staat).user.codename };
}

/* Alles wat deze toets van de zaken en van het andere lid leest, in een keer: voor en na de
   wissing dezelfde vragen, zodat het verschil van de wissing komt. */
async function kijk() {
  const zaakstaat = (await lukt('/api/supplier/state', {}, zaken.zaak)).state;
  const kantoor = (await lukt('/api/office/login', { code: ENV.OFFICE_CODE })).token;
  const reviewsOp = async (deur) => (await lukt(deur, { id: 'pr' }, kantoor)).lijsten[0].items;
  return {
    kantoren: { rtg: await reviewsOp('/api/office/kamer'), rtf: await reviewsOp('/api/rtfkantoor/kamer') },
    postvak: (await lukt('/api/supplier/comm/inbox', {}, zaken.zaak)).gesprekken,
    gezocht: (await lukt('/api/supplier/comm/zoek', { vraag: 'dat is geen probleem' }, zaken.zaak)).treffers,
    mall: (await lukt('/api/supplier/mall/aanvragen', {}, zaken.zaak)).aanvragen,
    mijnMall: (await lukt('/api/mall/aanvragen/mijn', {}, bram.token)).aanvragen,
    openbaar: await lukt('/api/reviews', { supplierCode: 'KIKUNOI' }, bram.token),
    bestellen: (await lukt('/api/gast/bezorg/kaart', { zaak: 'KIKUNOI' }, bram.token)).zaak,
    zaakreviews: zaakstaat.reviews, chats: zaakstaat.guestChats,
    bel: zaakstaat.notifications, vakbel: (await lukt('/api/supplier/state', {}, zaken.vak)).state.notifications,
    vak: await lukt('/api/supplier/vak/pro', {}, zaken.vak),
    lade: (await lukt('/api/supplier/rtmail/concepten', {}, zaken.vak)).concepten,
    volgers: (await lukt('/api/supplier/salon/stats', {}, zaken.zaak)).volgers,
    meldingen: (await lukt('/api/privacy/export', {}, bram.token)).notifications
  };
}
/* Wat er van dit lid in `wat` te lezen is: zijn codenaam en de woorden die hij zelf intypte. */
const teLezen = (lid, wat) => { const t = JSON.stringify(wat); return [lid.codenaam, ...lid.sporen.woorden].filter((w) => t.includes(w)); };
const van = (lid, lijst, id) => lijst.find((x) => x.id === lid.sporen.mall[id].id);

test.before(async () => {
  ({ child, base: BASE } = await startServer({ env: ENV }));
  zaken = await openZaken(lukt);
  /* De pagina van RTG Eten legt bij het lezen de horecadoos van een zaak aan, en geeft daarom op
     PostgreSQL een 500 zolang de zaak nooit iets instelde (kern/horeca.js, H). Dat staat los van
     deze toets; met een eigen bezorgzone leest de pagina gewoon. */
  await lukt('/api/supplier/horeca/bezorg/zone', { open: true, zones: [{ naam: 'Ibiza', postcodes: ['07800'], minuten: 30 }] }, zaken.zaak);
  /* Zo ook een kamer van het kantoor: die legt bij het openen haar takenlijst aan. Met een eerste
     taak bestaat zij al (kern/afdelingen/boardroom/index.js en kern/rtfkantoor.js, taken). */
  const kantoor = (await lukt('/api/office/login', { code: ENV.OFFICE_CODE })).token;
  for (const deur of ['/api/office/kamer/taak', '/api/rtfkantoor/kamer/taak']) await lukt(deur, { id: 'pr', tekst: 'De beoordelingen nalezen' }, kantoor);
  wilma = await nieuwLid('wilma'); bram = await nieuwLid('bram');
  wilma.sporen = await laatSporen({ lukt, zaken, lid: wilma, staart: 'PROEF' });
  bram.sporen = await laatSporen({ lukt, zaken, lid: bram, staart: 'BUUR' });
  voor = await kijk();
});
test.after(async () => { if (child) await stop(child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('0. voor het verwijderen lezen de zaken en het andere lid allebei de leden', async () => {
  for (const lid of [wilma, bram]) {
    for (const deel of ['mall', 'openbaar', 'bestellen', 'zaakreviews', 'bel', 'vakbel', 'vak', 'chats'])
      assert.ok(teLezen(lid, voor[deel]).includes(lid.codenaam), deel + ' noemt ' + lid.codenaam);
  }
  assert.deepEqual(voor.openbaar.rating, { score: 2, aantal: 2 });
  assert.deepEqual(voor.vak.beoordelingen.score, { score: 4, aantal: 2 });
  assert.equal(voor.lade.length, 2);
  assert.equal(voor.volgers, 2);
});

test('1. wat RTG over iemand bewaart, laat ook zien van welke zaken hij post wil en sinds wanneer', async () => {
  await lukt('/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan: true }, wilma.token);
  await lukt('/api/member/zaakpost/zet', { zaak: 'AYAKA', aan: true }, wilma.token);
  await lukt('/api/member/zaakpost/zet', { zaak: 'AYAKA', aan: false }, wilma.token);
  await lukt('/api/member/zaakpost/zet', { zaak: 'KIKUNOI', aan: true }, bram.token);
  const uit = await lukt('/api/privacy/export', {}, wilma.token);
  const post = uit.postVanZaken;
  assert.ok(post, 'de uitvoer noemt de aanmeldingen voor post van zaken');
  assert.deepEqual(post.aanmeldingen.map((a) => [a.zaak, a.aan]), [['AYAKA', false], ['KIKUNOI', true]]);
  for (const a of post.aanmeldingen) { assert.ok(a.naam, 'met de naam van de zaak'); assert.ok(Date.parse(a.op) > 0, 'met de datum van aanmelden'); }
  assert.ok(Date.parse(post.aanmeldingen[0].af) >= Date.parse(post.aanmeldingen[0].op), 'en die van afmelden');
  assert.deepEqual(post.journaal.map((r) => [r.zaak, r.aan]), [['AYAKA', false], ['AYAKA', true], ['KIKUNOI', true]], 'elke wijziging, de nieuwste boven, en alleen die van haar');
  const keten = require('../server/lib/keten');
  assert.ok(post.journaal.every((r) => keten.hashVan(r) === r.hash), 'zij kan elke regel zelf narekenen');
  assert.deepEqual([post.journaalKeten.ok, post.journaalKeten.geteld, post.journaalKeten.top], [true, 3, post.journaal[0].hash]);
});

/* Wat een lid zelf intypte en niet in zijn uitvoer terugziet, hoort de uitvoer te noemen. */
const NIET_IN_UITVOER = { SCHAALDIER: /in de Mall/, HULPHOND: /in de Mall/, BRUILOFT: /in de Mall/, GELEIDEHOND: /in de Mall/,
  NOTEN: /beoordelingen/, ZUURSTOF: /beoordelingen/, ROLSTOEL: /offertes/, HEUP: /offertes/, TRAPLIFT: /offertes/, RAAM: /reserveringen/,
  MSNOTITIE: /Notities die een zaak over u maakte/, WINTER: /reacties op De Salon/, POSTVAK: /RTMAIL-?.*berichten/, OPERATIE: /concepten/, KOOR: /instellingen/ };

/* Elke regel van de lijst met wat ontbreekt (ONTBREEKT in server/kern/identiteit/gegevensuitvoer.js),
   ook over wat deze wandeling niet aanraakt: een rit, een datingapp, een saldo. Valt er een
   regel weg terwijl die gegevens er nog steeds niet in zitten, dan lijkt het alsof RTG ze niet heeft. */
const ONTBREEKT_NOG = [/RTMAIL/, /Voorstellen die zaken/, /in de Mall/, /Notities die een zaak/, /De Salon/, /identiteitsbewijs/, /favoriete adressen/, /wallet/, /Pulse/, /RTDocs/,
  /Vonk en Rendez-vous/, /Leren/, /Mijn loopbaan/, /RTG iD/, /reisverzekering/, /ritten.*gezamenlijke reis/, /volledige toestelhistorie/,
  /Uw eigen website/, /werkruimtes van Werk OS/];

test('1b. de uitvoer belooft niet meer dan erin zit, en noemt elke soort die ontbreekt', async () => {
  const uit = await lukt('/api/privacy/export', {}, wilma.token);
  assert.equal(/alle gegevens|volledig/i.test(uit.note), false, uit.note);
  assert.equal(uit.identiteit.volledig, false);
  const toestellen = uit.identiteit.bronnen.toestellen;
  assert.equal(toestellen.beschikbaar, true);
  assert.ok(Array.isArray(toestellen.gegevens));
  assert.match(toestellen.bereik, /geen private sleutels of ingetrokken toestelhistorie/);
  assert.match(uit.note, /nietInDezeUitvoer/);
  for (const soort of ONTBREEKT_NOG) assert.ok(uit.nietInDezeUitvoer.some((r) => soort.test(r)), 'de uitvoer zegt niet meer dat dit ontbreekt: ' + soort);
  assert.deepEqual(uit.nietInDezeUitvoer.filter((r) => !ONTBREEKT_NOG.some((soort) => soort.test(r))), [], 'een nieuwe regel hoort ook hierboven te staan');
  // wat er wel in zit, hoort niet meer als ontbrekend te staan: haar notities en haar agenda (test/vergeten-eigen-route.test.js)
  assert.equal(uit.nietInDezeUitvoer.some((r) => /agenda|medicijn|uw notities/i.test(r)), false);
  const { note, nietInDezeUitvoer, ...inhoud } = uit, tekst = JSON.stringify(inhoud);
  const erin = wilma.sporen.woorden.filter((w) => tekst.includes(w));
  assert.deepEqual(erin.map((w) => w.replace('PROEF', '')).sort(), ['KINDERWAGEN', 'LATEX'], 'haar bestelling en haar gastlijn zitten erin');
  for (const w of wilma.sporen.woorden.filter((x) => !erin.includes(x))) {
    const soort = NIET_IN_UITVOER[w.replace('PROEF', '')];
    assert.ok(soort && nietInDezeUitvoer.some((r) => soort.test(r)), w + ' zit niet in de uitvoer, en die zegt dat ook niet');
  }
});

test('2. Wilma laat haar gegevens verwijderen; daarna gaat het bij de zaken gewoon door', async () => {
  // een vraag waar nog geen agent langs kwam: van de andere onthoudt de balie dat er al een voorstel was
  wilma.sporen.mall.laatste = (await lukt('/api/mall/aanvraag', { wat: 'Een tafel met plek voor mijn BLINDENSTOKPROEF', verdieping: 'eten', plek: 'Ibiza' }, wilma.token)).aanvraag;
  wilma.sporen.woorden.push('BLINDENSTOKPROEF');
  await lukt('/api/privacy/delete', { geldGezien: true }, wilma.token);
  assert.ok([401, 403].includes((await api('/api/state', {}, wilma.token)).status), 'haar sessie is voorbij');
  await stopNet(child);
  ({ child, base: BASE } = await startServer({ env: ENV }));
  bram.token = (await lukt('/api/auth/login', { login: bram.email, password: WACHTWOORD, pasApp: 'rtg' })).token;
  const baas = async (code) => {
    const rooster = await lukt('/api/supplier/roster', { code });
    return (await lukt('/api/supplier/login', { code, staffId: rooster.staff.find((x) => x.role === 'manager').id, pin: '1234' })).token;
  };
  zaken = { zaak: await baas('KIKUNOI'), vak: await baas('AYAKA') };
  await leefDoor({ lukt, zaken });
  na = await kijk();
});

test('3. de Mall: haar vraag is weg, en van de klus die een zaak afhandelde blijft alleen de klus', async () => {
  for (const id of ['open', 'gegund', 'vers', 'laatste']) assert.equal(van(wilma, na.mall, id), undefined, id + ' staat niet meer op de lijst van de zaak');
  const klus = van(wilma, na.mall, 'klus');
  assert.ok(klus, 'de klus staat in haar boeken');
  assert.deepEqual([klus.van, klus.wat, klus.status, klus.plek, klus.budget], ['(verwijderd)', '(op verzoek verwijderd)', 'gesloten', null, null]);
  assert.deepEqual(klus.reacties.map((r) => [r.code, r.prijs, r.gekozen, r.tekst]), [['KIKUNOI', 90, true, '(op verzoek verwijderd)']], 'haar bedrag blijft, haar antwoord herhaalde de vraag');
  assert.equal(klus.resultaat, null);
  assert.ok(klus.verloop.length >= 4 && klus.verloop.every((v) => !v.tekst), 'het verloop blijft, zonder woorden');
  assert.deepEqual(teLezen(wilma, na.mall), []);

  // en er kan niets meer mee
  assert.deepEqual(klus.acties, []);
  assert.equal((await api('/api/supplier/mall/aanvraag/reageer', { id: wilma.sporen.mall.vers.id, versie: 1, tekst: 'Dat kan bij ons.', prijs: 10 }, zaken.zaak)).status, 404);
  assert.equal((await api('/api/supplier/mall/aanvraag/reageer', { id: klus.id, versie: klus.versie, tekst: 'Dat kan bij ons.', prijs: 10 }, zaken.zaak)).status, 409);
  assert.equal((await api('/api/supplier/mall/aanvraag/behandel', { id: klus.id, versie: klus.versie, actie: 'teruggeven', tekst: 'Dan niet.' }, zaken.zaak)).status, 409);

  for (const id of ['open', 'gegund', 'vers', 'klus']) {
    const was = van(bram, voor.mall, id), is = van(bram, na.mall, id);
    assert.deepEqual([is.wat, is.van, is.status, is.reacties], [was.wat, was.van, was.status, was.reacties], 'de vraag van Bram (' + id + ') is niet geraakt');
  }
  assert.equal(na.mijnMall.length, voor.mijnMall.length);
});

test('4. de Opener Writer maakt van haar vraag geen voorstel meer, van die van Bram wel', async () => {
  const balie = (await lukt('/api/supplier/marketing/balie', {}, zaken.zaak)).voorstellen.filter((v) => v.soort === 'opener');
  const wacht = balie.filter((v) => v.status === 'wacht').map((v) => v.aanvraag && v.aanvraag.omschrijving);
  assert.ok(wacht.some((t) => t.includes('GELEIDEHONDBUUR')), 'de agent is wel langs geweest: ' + JSON.stringify(wacht));
  assert.deepEqual(teLezen(wilma, balie), []);
});

test('5. haar beoordeling staat op geen lijst meer, en haar cijfer telt nog mee', async () => {
  for (const [naam, lijst] of [['de openbare lijst', (x) => x.openbaar.reviews], ['de pagina van RTG Eten', (x) => x.bestellen.reviews], ['het scherm van de zaak', (x) => x.zaakreviews.recent]]) {
    assert.equal(lijst(voor).length, 2, naam);
    assert.deepEqual(lijst(na), lijst(voor).filter((r) => (r.codename || r.codenaam) === bram.codenaam), naam + ': alleen die van Bram');
  }
  for (const deel of ['openbaar', 'bestellen', 'zaakreviews']) assert.deepEqual(na[deel].rating, voor[deel].rating, deel + ': het gemiddelde en het aantal blijven');
  assert.equal((await api('/api/supplier/review/reageer', { id: wilma.sporen.beoordeling, tekst: 'Komt u nog eens langs?' }, zaken.zaak)).status, 404);
  assert.equal((await api('/api/supplier/review/concept', { id: wilma.sporen.beoordeling }, zaken.zaak)).status, 404);
  assert.equal((await api('/api/supplier/review/concept', { id: bram.sporen.beoordeling }, zaken.zaak)).status, 200);
  assert.deepEqual(na.vak.beoordelingen.score, voor.vak.beoordelingen.score, 'ook bij de vakzaak telt het cijfer mee');
  assert.deepEqual(na.vak.beoordelingen.recent.map((r) => r.klant), [bram.codenaam]);
});

test('6. de vakzaak: haar offertes zonder naam en woorden, geen notitie en geen mail meer die klaarligt', async () => {
  const was = voor.vak.offertes.find((o) => o.id === wilma.sporen.offerte), is = na.vak.offertes.find((o) => o.id === wilma.sporen.offerte);
  assert.deepEqual([is.klant, is.omschrijving, is.status, is.prijs], [null, '(op verzoek verwijderd)', 'akkoord', was.prijs], 'het bedrag en de stand blijven');
  assert.deepEqual(is.regels.map((r) => [r.omschrijving, r.aantal, r.stuk, r.incl]), was.regels.map((r) => ['(op verzoek verwijderd)', r.aantal, r.stuk, r.incl]));
  const open = na.vak.offertes.find((o) => o.id === wilma.sporen.offerteOpen);
  assert.equal(open.status, 'ingetrokken', 'een aanvraag zonder aanvrager wacht niet op een prijs');
  assert.equal((await api('/api/supplier/vak/offerte/antwoord', { id: open.id, prijs: 100 }, zaken.vak)).status, 409);
  assert.deepEqual(teLezen(wilma, na.vak.offertes), []);
  assert.equal(na.vak.klanten.find((k) => k.codenaam === wilma.codenaam).notitie, null, 'de boeking blijft in het klantenboek, de notitie niet');
  assert.deepEqual(teLezen(wilma, na.vak.werkbonOpen).filter((w) => w !== wilma.codenaam), [], 'de naam van de klus herhaalde haar woorden');
  assert.deepEqual(na.lade, voor.lade.filter((c) => c.tekst.includes('BUUR')), 'alleen de mail aan Bram ligt nog klaar');

  assert.deepEqual(na.vak.offertes.filter((o) => o.klant === bram.codenaam), voor.vak.offertes.filter((o) => o.klant === bram.codenaam));
  assert.equal(na.vak.klanten.find((k) => k.codenaam === bram.codenaam).notitie, 'Oma heeft MSNOTITIEBUUR');
});

test('7. de bel: elke melding over haar is een neutrale regel, zonder haar woorden en zonder dag en tijd', async () => {
  /* Meer dan vier: sinds 30 december 2026 hoort de zaak ook elke stap van een
     Mall-aanvraag (kern/mall/aanvraagseinen.js), op codenaam en zonder haar woorden. */
  for (const [bel, aantal] of [['bel', 10], ['vakbel', 4]]) {
    const vanHaar = voor[bel].filter((n) => JSON.stringify(n).includes(wilma.codenaam));
    assert.equal(vanHaar.length, aantal, bel + ': zoveel meldingen gingen over haar');
    for (const was of vanHaar) {
      const is = na[bel].find((n) => n.id === was.id);
      assert.ok(is, 'de regel blijft staan: ' + was.title);
      assert.deepEqual([is.icon, is.title, is.body], ['meldingen', 'Melding vervallen', 'De inhoud is niet meer beschikbaar.'], 'was: ' + was.title);
      assert.equal(is.read, was.read);
      assert.equal(is.at, was.at.slice(0, 10) + 'T00:00:00.000Z', 'het moment wees nog naar de reservering ernaast');
    }
    assert.deepEqual(teLezen(wilma, na[bel]), []);
    // de vraag om een allergie opnieuw na te gaan noemt de tafel wel: de zaak moet weten welke
    const gewoon = na[bel].filter((n) => n.title !== 'Vraag allergieën en wensen opnieuw');
    assert.equal(JSON.stringify(gewoon).split('19:15').length, bel === 'bel' ? 2 : 1, 'alleen de reservering van Bram noemt zijn tijd nog');
    const vanBram = (lijst) => lijst.filter((n) => JSON.stringify(n).includes(bram.codenaam));
    assert.deepEqual(vanBram(na[bel]).filter((n) => vanBram(voor[bel]).some((x) => x.id === n.id)), vanBram(voor[bel]), 'die van Bram blijven zoals ze waren');
  }
});

test('8. de gastlijn en de volgers: haar lijn is weg, en een nieuwe Salon-post telt en bereikt alleen Bram', async () => {
  assert.deepEqual(na.chats.map((c) => c.codename), [bram.codenaam]);
  assert.equal(na.volgers, 1);
  const nieuw = na.meldingen.filter((n) => n.body === 'Ook op maandag open');
  assert.equal(nieuw.length, 1, 'Bram kreeg de melding van de nieuwe post');
});

test('9. de twee kantoren lezen in hun lijst met beoordelingen die van haar niet meer, ook niet als lege regel', () => {
  for (const kantoor of ['rtg', 'rtf']) {
    assert.ok(voor.kantoren[kantoor].some((t) => t.includes('NOTENPROEF')), kantoor + ' las haar beoordeling');
    assert.deepEqual(na.kantoren[kantoor], voor.kantoren[kantoor].filter((t) => !t.includes('PROEF')), kantoor);
    assert.ok(na.kantoren[kantoor].some((t) => t.includes('NOTENBUUR')), 'die van Bram staat er nog');
  }
});

test('10. het postvak van de zaak: haar gesprek staat er niet meer, ook niet als regel zonder naam', () => {
  const namen = (beeld) => beeld.postvak.map((g) => g.titel).sort();
  assert.deepEqual(namen(voor), [wilma.codenaam, bram.codenaam].sort());
  assert.deepEqual(namen(na), [bram.codenaam], 'er staat geen regel "Gesprek" waar niemand meer achter zit');
  assert.deepEqual([voor.gezocht.length, na.gezocht.length], [2, 1], 'en wie zoekt vindt haar gesprek ook niet meer');
  assert.deepEqual(na.gezocht.map((t) => t.gesprekId), voor.gezocht.map((t) => t.gesprekId).filter((id) => na.postvak.some((g) => g.id === id)));
});

/* Negen routes die hun toetsen tot nu toe alleen op een nagebouwde app hadden:
   het grootboekbeeld van WerkOS, de diensttarieven van de boardroom en de zes
   Steun-routes van een gezin. Hier gaan ze over een echte server, met de echte
   poorten ervoor: wie erbij hoort komt binnen, wie er niet bij hoort krijgt geen
   gegevens te zien. De inhoudelijke gevallen staan in de eigen toetsen
   (ondernemen-grootboek-lezen, dienst-tarieven en welzijn-steun).
   Draai los: node --test test/routes-over-http.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const fixture = require('./lib/ondernemen'), verkoper = require('./lib/ondernemen-verkoper');

let f;
const post = (pad, body, token) => f.api(pad, body, token);
const ruw = (pad, body) => fetch(f.base + pad, { method: 'POST',
  headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });

test.before(async () => {
  f = await fixture({ DEMO_SUPPLIER: 'KIKUNOI', OFFICE_CODE: 'RTG-OFFICE',
    RTG_ENC_KEY: crypto.randomBytes(32).toString('hex') });
});
test.after(async () => { if (f) await f.sluit(); });

test('het grootboekbeeld opent voor de gekoppelde ondernemer en voor niemand anders', async () => {
  const PAD = '/api/bedrijf/ondernemen/grootboek/beeld', periode = new Date().toISOString().slice(0, 7);
  assert.equal((await post(PAD, { ...f.eigenaar.context, periode })).status, 409, 'zonder gekoppelde zaak is er geen grootboek');
  await verkoper(f);
  const projectId = await f.maakWerk();
  const factuur = (stap, b) => post('/api/bedrijf/ondernemen/factuur/' + stap, { ...f.eigenaar.context, projectId, betaaltermijn: 14,
    regels: [{ omschrijving: 'Workshop', aantal: 1, stukMinor: 12000, btw: 21 }], ...b });
  const voorstel = await factuur('voorbeeld');
  assert.equal(voorstel.status, 200, JSON.stringify(voorstel.body));
  assert.equal((await factuur('boek', { akkoord: true, bronVersie: voorstel.body.bronVersie, idem: crypto.randomUUID() })).status, 200);
  const goed = await post(PAD, { ...f.eigenaar.context, periode });
  assert.equal(goed.status, 200, JSON.stringify(goed.body));
  assert.equal(goed.body.magSchrijven, false, 'dit is een leesbeeld');
  assert.equal(goed.body.bronAantal, 1, 'de factuur van deze maand staat als bron in het beeld');
  assert.equal((await post(PAD, { ...f.beheer, periode })).status, 403, 'de beheersleutel is geen persoonlijk lidmaatschap');
  const collega = await f.lid('Collega zonder geldrol', ['verkoop']);
  for (const [wie, context] of [['een collega zonder geldrol', collega.context],
    ['een verzonnen lidsleutel', { ...f.eigenaar.context, lidToken: 'bestaat-niet' }]]) {
    const r = await post(PAD, { ...context, periode });
    assert.ok([401, 403].includes(r.status), wie + ' komt niet binnen: ' + r.status);
    assert.ok(r.body.error, wie + ' krijgt een reden');
    for (const veld of ['journaal', 'bronnen', 'rekeningen', 'controle', 'entiteitId'])
      assert.equal(Object.hasOwn(r.body, veld), false, wie + ' krijgt geen ' + veld + ': ' + JSON.stringify(r.body));
  }
});

test('diensttarieven: alleen de boardroom leest en wijzigt, met een reden, en de wijziging blijft staan', async () => {
  const LEES = '/api/office/tarieven', ZET = '/api/office/tarieven/zet';
  const kantoor = (await post('/api/office/login', { code: 'RTG-OFFICE' })).body.token;
  const eigenaar = async () => (await post('/api/auth/login', { login: 'Rahul', password: 'Imran', pasApp: 'business' })).body.token;
  let baas = await eigenaar();
  assert.ok(kantoor && baas, 'kantoor en eigenaar zijn ingelogd');
  const wens = { sleutel: 'ticketing_service.vast_centen', waarde: 50, reden: 'Toets over de echte server' };
  assert.equal((await post(LEES, {})).status, 401);
  assert.equal((await post(LEES, {}, kantoor)).status, 403, 'de gewone kantoorcode is geen boardroom');
  assert.equal((await post(ZET, wens, kantoor)).status, 403);
  const stand = async () => {
    const r = await post(LEES, {}, baas);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    return { log: r.body.log.length, rij: r.body.tarieven.find(t => t.sleutel === wens.sleutel), pct: r.body.partnerCommissiePct };
  };
  const voor = await stand();
  assert.equal(voor.pct, 0, 'over de omzet van een partner rekent RTG niets');
  assert.equal((await post(ZET, { ...wens, reden: '' }, baas)).status, 400, 'zonder reden geen wijziging');
  assert.equal((await stand()).log, voor.log, 'een geweigerde wijziging laat niets achter');
  const zet = await post(ZET, wens, baas);
  assert.equal(zet.status, 200, JSON.stringify(zet.body));
  assert.equal(zet.body.entry.nieuwe, 50);
  await f.herstart();
  baas = await eigenaar();
  const na = await stand();
  assert.equal(na.log, voor.log + 1);
  assert.notDeepEqual(na.rij, voor.rij);
});

test('Steun: een gezinssleutel alleen opent niets privés; een ouder beheert de toestemming zonder de inhoud te zien', async () => {
  const S = '/api/rtf/welzijn/steun/', jaar = new Date().getUTCFullYear();
  const gezin = (await post('/api/foundation/gezin/maak', { gezinsnaam: 'Fam Steun', naam: 'Ouder', pin: '1234' })).body;
  const beheer = { code: gezin.code, token: gezin.token };
  const profiel = async b => {
    const p = await post('/api/foundation/gezin/profiel/maak', { ...beheer, ...b });
    assert.equal(p.status, 200, JSON.stringify(p.body));
    const k = await post('/api/foundation/gezin/profiel/kies', { gezinscode: gezin.gezinscode, profielId: p.body.profiel.id });
    return { id: p.body.profiel.id, deur: { code: gezin.code, token: k.body.token } };
  };
  const kind = await profiel({ naam: 'Juno', rol: 'kind', geboortedatum: (jaar - 11) + '-01-01' });
  const ouder = await profiel({ naam: 'Papa', rol: 'ouder', geboortedatum: (jaar - 40) + '-01-01' });
  const gast = await profiel({ naam: 'Oppas', rol: 'gast' });
  const doel = 'steun-historie-v1', nieuw = () => crypto.randomUUID();
  const PRIVE = {
    [S + 'historie']: {},
    [S + 'toestemming']: { doel, consentRevisie: 'leeg', verzoekId: nieuw(), aan: true, bevestig: 'TOESTEMMING' },
    [S + 'bewaar']: { doel, revisie: 'leeg', verzoekId: nieuw(), bevestig: 'BEWAAR', woord: 'zwaar' },
    [S + 'import']: { doel, revisie: 'leeg', verzoekId: nieuw(), bevestig: 'IMPORT', eigendom: 'van-mij', regels: [{ d: jaar - 1 + '-06-01', m: 1 }] }
  };
  for (const [pad, body] of Object.entries(PRIVE)) for (const wie of [kind, ouder, gast]) {
    const r = await ruw(pad, { ...wie.deur, ...body }), uit = await r.json();
    assert.equal(r.status, 403, pad + ' blijft dicht: ' + JSON.stringify(uit));
    assert.ok(r.headers.get('cache-control').split(/\s*,\s*/).includes('no-store'), pad);
    assert.deepEqual(Object.keys(uit), ['error'], pad + ' zegt niets over de inhoud');
  }
  const status = wie => post(S + 'ouderstatus', { ...wie.deur, profielId: kind.id });
  const geef = (wie, extra) => post(S + 'oudertoestemming', { ...wie.deur, profielId: kind.id, doel, aan: true,
    bevestig: 'TOESTEMMING', consentRevisie: 'leeg', verzoekId: nieuw(), ...extra });
  for (const wie of [kind, gast]) {
    assert.equal((await status(wie)).status, 403);
    assert.equal((await geef(wie)).status, 403);
  }
  const voor = await status(ouder);
  assert.equal(voor.status, 200, JSON.stringify(voor.body));
  assert.equal(voor.body.toestemming, false);
  const ja = await geef(ouder);
  assert.equal(ja.status, 200, JSON.stringify(ja.body));
  const na = await status(ouder);
  assert.equal(na.body.toestemming, true);
  assert.deepEqual(Object.keys(na.body).sort(), ['beschikbaar', 'consentRevisie', 'doel', 'ok', 'profielId', 'toestemming'],
    'de ouder ziet de toestemming en nooit wat het kind schreef');
});

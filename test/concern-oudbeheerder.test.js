/* EEN OUD-BEHEERDER HOUDT DE ZAAK OOK NIET VIA EEN VESTIGING IN RTG CONCERN.

   Een beheerder mag de zaak waar hij werkt aan een vestiging van zijn eigen bedrijf
   hangen. Tot 22 december 2026 bleef dat gelden nadat hij was weggehaald: hij zag via
   de inhaalslag nog de namen van het team, kon die mensen bij zijn eigen BV in dienst
   verklaren, kreeg iedereen die daarna werd aangenomen er vanzelf bij, en de beheerder
   die er wel was kon de zaak aan geen eigen vestiging hangen.

   Deze toets loopt dat verloop na op een draaiende server, langs de gewone routes. De
   kern, laag voor laag, staat in concern-vestigingzaak.test.js.

   Draai los: node --test test/concern-oudbeheerder.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fixture = require('./lib/ondernemen'), verkoper = require('./lib/ondernemen-verkoper');
const { account, wordBeheerder, haalWeg } = require('./lib/beheerders');

/* Op PostgreSQL delen de toetsen van een bestand een database: elk een eigen zaak. */
const ZAAK = 'KIKUNOI', ZAAK_TERUG = 'MAISON';
const kort = (r) => r.status + ' ' + JSON.stringify(r.body).slice(0, 400);

async function vestiging(f, token, entiteit, naam) {
  const r = await f.api('/api/concern/vestiging/nieuw', { entiteit, naam, plaats: 'Kyoto' }, token);
  assert.equal(r.status, 200, kort(r)); return r.body.vestiging.id;
}
async function eigenBedrijf(f, a, naam) {
  const r = await f.api('/api/concern/entiteit/nieuw', { naam, land: 'NL', rechtsvorm: 'bv' }, a.token);
  assert.equal(r.status, 200, kort(r));
  return { entiteit: r.body.entiteit.id, vestiging: await vestiging(f, a.token, r.body.entiteit.id, naam + ' plek') };
}
const beeld = async (f, token, entiteit) => (await f.api('/api/concern/vestigingen', { entiteit }, token)).body;
const werkgevers = async (f, a) => (await f.api('/api/concern/mijnwerk', {}, a.token)).body.werkplekken.map(x => x.bedrijf);

test('weggehaald: geen namen, geen dienstverbanden en geen plek bezet; de beheerder van nu hangt de zaak aan zijn eigen vestiging', { timeout: 240000 }, async () => {
  const f = await fixture({ DEMO_SUPPLIER: ZAAK });
  try {
    const v = await verkoper(f), oud = { token: v.token, vestiging: await vestiging(f, v.token, v.entiteit, 'Hoofdvestiging') };
    const koppel = (wie, ves) => f.api('/api/concern/vestiging/zaak', { vestiging: ves, code: ZAAK }, wie.token);
    const inhaal = (keuze) => f.api('/api/concern/vestiging/inhaal' + (keuze ? '/bevestig' : ''), { vestiging: oud.vestiging, code: ZAAK, ...(keuze ? { keuze } : {}) }, v.token);

    /* ---- als beheerder: alles werkt ---- */
    const stelt = (await f.api('/api/concern/discovery', { onderneming: v.onderneming }, v.token)).body.voorstel;
    assert.deepEqual(stelt.vestigingen.map(x => x.unit), [ZAAK], 'het concern stelt zijn eigen zaak voor');
    assert.equal((await koppel(v, oud.vestiging)).status, 200);
    const collega = await account(f, 'Nora Prins');
    await wordBeheerder(f, v.supplier, collega, 'staff');
    assert.deepEqual(await werkgevers(f, collega), ['Testbedrijf BV'], 'wie de zaak nu aanneemt, komt bij zijn bedrijf in dienst');
    const team = await inhaal();
    assert.equal(team.status, 200, kort(team));
    const voor = await beeld(f, v.token, v.entiteit), plekVoor = voor.vestigingen.find(x => x.id === oud.vestiging);
    assert.equal(plekVoor.aantalUnits, 1); assert.ok(plekVoor.bedrijfsprofiel.activiteiten.length);

    const nieuw = await account(f, 'Nieuwe directeur'), buiten = await account(f, 'Buitenstaander');
    const opvolger = await eigenBedrijf(f, nieuw, 'Opvolger'), vreemd = await eigenBedrijf(f, buiten, 'Vreemd');
    await wordBeheerder(f, v.supplier, nieuw);
    const bezet = await koppel(nieuw, opvolger.vestiging);
    assert.equal(bezet.status, 409, kort(bezet)); assert.match(bezet.body.uitleg, /Een andere beheerder/);
    const buitenBezet = await koppel(buiten, vreemd.vestiging);
    /* Wie er gewoon werkt, krijgt de zaak niet aangeboden: koppelen wordt hem toch geweigerd. */
    const vanNora = await eigenBedrijf(f, collega, 'Van Nora');
    assert.deepEqual((await beeld(f, collega.token, vanNora.entiteit)).koppelbareZaken, []);
    assert.equal((await koppel(collega, vanNora.vestiging)).status, 403);

    const inDienst = async () => (await f.api('/api/concern/mensen', { entiteit: v.entiteit }, v.token)).body.mensen;
    const dienstVoor = await inDienst();
    assert.equal(dienstVoor.length, 2, 'de collega en de tweede beheerder: aangenomen toen hij er nog over ging');

    /* ---- weggehaald ---- */
    await haalWeg(f, ZAAK, v.supplier, 'Test ondernemer');
    const later = await account(f, 'Later Aangenomen');
    await wordBeheerder(f, v.supplier, later, 'staff');
    assert.deepEqual(await werkgevers(f, later), [], 'wie de zaak daarna aanneemt, komt niet bij hem in dienst');
    for (const r of [await inhaal(), await inhaal([1, 2, 3, 4, 5])]) {
      assert.equal(r.status, 403, kort(r)); assert.match(r.body.error, /niet \(meer\) als beheerder/); assert.ok(r.body.uitleg);
      assert.doesNotMatch(JSON.stringify(r.body), /Nora|Later|voorstel/);
    }
    const na = await beeld(f, v.token, v.entiteit), plek = na.vestigingen.find(x => x.id === oud.vestiging);
    assert.deepEqual([plek.aantalUnits, plek.bedrijfsprofiel.activiteiten], [0, []]);
    assert.match(plek.units[0].vervallen.uitleg, /niet \(meer\) als beheerder/, 'hij leest wel waarom');
    assert.deepEqual(na.koppelbareZaken, []);
    assert.deepEqual(await inDienst(), dienstVoor, 'wat er al stond blijft staan, en er kwam niemand bij');
    for (const pad of ['launch', 'readiness', 'overzicht']) {
      const r = await f.api('/api/concern/' + pad, { entiteit: v.entiteit }, v.token);
      assert.equal(r.status, 200, pad); assert.ok(!JSON.stringify(r.body).includes(ZAAK), pad + ' leest de zaak niet meer');
    }

    /* ---- de plek is vrij voor wie er nu wel over gaat ---- */
    const buitenVrij = await koppel(buiten, vreemd.vestiging);
    assert.equal(buitenVrij.status, 403);
    assert.deepEqual([buitenBezet.status, buitenBezet.body], [buitenVrij.status, buitenVrij.body], 'een buitenstaander hoort altijd hetzelfde');
    assert.deepEqual((await beeld(f, nieuw.token, opvolger.entiteit)).koppelbareZaken.map(z => z.code), [ZAAK]);
    const raak = await koppel(nieuw, opvolger.vestiging);
    assert.equal(raak.status, 200, kort(raak));
    const laatste = await account(f, 'Laatste Aanwinst');
    await wordBeheerder(f, v.supplier, laatste, 'staff');
    assert.deepEqual(await werkgevers(f, laatste), ['Opvolger']);

    /* ---- komt hij terug, dan hangt de zaak nog steeds op een plek ---- */
    await wordBeheerder(f, v.supplier, { naam: 'Test ondernemer', login: v.login });
    assert.deepEqual((await beeld(f, v.token, v.entiteit)).vestigingen.find(x => x.id === oud.vestiging).units, []);
    assert.equal((await koppel(v, oud.vestiging)).status, 409);
  } finally { await f.sluit(); }
});

test('weer beheerder, en niemand nam de plek over: de zaak hangt er weer zonder opnieuw te koppelen', { timeout: 240000 }, async () => {
  const f = await fixture({ DEMO_SUPPLIER: ZAAK_TERUG });
  try {
    const v = await verkoper(f), ves = await vestiging(f, v.token, v.entiteit, 'Hoofdvestiging');
    assert.equal((await f.api('/api/concern/vestiging/zaak', { vestiging: ves, code: ZAAK_TERUG }, v.token)).status, 200);
    const plek = async () => (await beeld(f, v.token, v.entiteit)).vestigingen.find(x => x.id === ves);
    const eerst = await plek();
    await haalWeg(f, ZAAK_TERUG, v.supplier, 'Test ondernemer');
    assert.equal((await plek()).aantalUnits, 0);
    await wordBeheerder(f, v.supplier, { naam: 'Test ondernemer', login: v.login });
    assert.deepEqual(await plek(), eerst);
    assert.equal((await f.api('/api/concern/vestiging/inhaal', { vestiging: ves, code: ZAAK_TERUG }, v.token)).status, 200);

    /* Losmaken lukt ook als hij er al weg is: het is zijn eigen aantekening. */
    await haalWeg(f, ZAAK_TERUG, v.supplier, 'Test ondernemer');
    assert.equal((await f.api('/api/concern/vestiging/zaaklos', { vestiging: ves, code: ZAAK_TERUG }, v.token)).status, 200);
    assert.deepEqual((await plek()).units, []);
  } finally { await f.sluit(); }
});

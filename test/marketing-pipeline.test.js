/* De Pipeline-afdeling van een zaak (server/kern/marketing/pipeline.js,
   MARKETING.md par. 6.2) en haar stuk van de smalle ingang
   (server/opzet/kanalentoegang-afdelingen.js `offertes`): de Follow-up Writer
   legt per offerte die te lang bij de klant ligt een opvolgconcept op de balie,
   zonder druk en zonder dubbel; de Call Prep leest wat de zaak zelf van een
   klant heeft en bewaart niets.
   Draai: node --test test/marketing-pipeline.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/marketing');
const pipeline = require('../server/kern/marketing/pipeline')({ dossier: {}, balie: {} });
const ingang = require('../server/opzet/kanalentoegang-afdelingen');
const V = require('../server/kern/marketing/vorm');

const NU = Date.parse('2026-12-20T10:00:00Z');
const O = (id, dagen, status = 'aangeboden', klant = 'Stille Reiger') =>
  ({ id, klant, omschrijving: 'Badkamer ' + id, status, bedrag: 1200, dagen });

function wereld({ offertes = [], klanten = [], facturen = [], vorm = 'u' } = {}) {
  const db = { data: { suppliers: [{ code: 'ZAAK' }] } };
  const uitgevoerd = [];
  const uitgangen = { offertes: (code, v) => { uitgevoerd.push([code, v.offerte.id, v.concept]); return { ok: true, uitkomst: 'klaargezet' }; } };
  const van = (rij) => (code) => (code === 'ZAAK' ? rij : []);
  const m = maak({ db, save: () => {}, uitgangen,
    pipeline: { offertes: van(offertes), klanten: van(klanten), facturen: van(facturen) } });
  m.dossier.zet('ZAAK', { versie: 0, voice: { aanspreekvorm: vorm }, publiek: 'Klanten.', uitgangen: ['website'] }, 'mgr');
  return { m, db, uitgevoerd, balie: () => m.balie.lijst('ZAAK').voorstellen };
}

test('1. alleen offertes die tien dagen of langer bij de klant liggen; niets uitgevoerd; geen dubbel', () => {
  const w = wereld({ offertes: [O('a', 12), O('b', 9), O('c', 30, 'aangevraagd'), O('d', 40, 'akkoord')] });
  const r = w.m.pipeline.opvolgen('ZAAK', NU);
  assert.deepEqual(r, { ok: true, gemaakt: 1, overgeslagen: 0, drempelDagen: 10 });
  const v = w.balie()[0];
  assert.equal(v.soort, 'opvolging');
  assert.equal(v.uitgang, 'offertes');
  assert.equal(v.bron.agent, 'follow-up-writer');
  assert.deepEqual(v.offerte, { id: 'a', klant: 'Stille Reiger', omschrijving: 'Badkamer a' });
  assert.deepEqual(w.uitgevoerd, []);
  assert.deepEqual(w.m.pipeline.opvolgen('ZAAK', NU), { ...r, gemaakt: 0, overgeslagen: 1, waarom: '1 overgeslagen omdat er al een opvolging wacht of net is goedgekeurd.' }, 'niet twee keer voor dezelfde offerte');
});

test('2. goedkeuren voert uit; daarna pas na veertien dagen weer een voorstel; afgewezen telt niet', () => {
  const w = wereld({ offertes: [O('a', 12), O('b', 15)] });
  w.m.pipeline.opvolgen('ZAAK', NU);
  const [vb, va] = w.balie();
  assert.equal(w.m.balie.beslis('ZAAK', { id: va.id, actie: 'goedkeuren', gezienConcept: va.concept }, 'mgr').voorstel.uitgevoerd, true);
  assert.deepEqual(w.uitgevoerd.map((x) => x[1]), ['a']);
  w.m.balie.beslis('ZAAK', { id: vb.id, actie: 'afwijzen' }, 'mgr');
  assert.deepEqual(w.m.pipeline.opvolgen('ZAAK', Date.now() + 13 * 86400000), { ok: true, gemaakt: 1, overgeslagen: 1, waarom: '1 overgeslagen omdat er al een opvolging wacht of net is goedgekeurd.', drempelDagen: 10 },
    'a is net opgevolgd, b werd afgewezen en mag weer');
  assert.equal(w.m.pipeline.opvolgen('ZAAK', Date.now() + 15 * 86400000).overgeslagen, 1, 'b wacht nu op de balie');
});

test('2b. liet de klant zijn gegevens wissen, dan komt zijn offerte of kans niet terug op de balie', () => {
  /* De offerte zelf kan er dan nog liggen: die is van een ander domein. */
  const db = { data: {} };
  const kansen = [{ id: 'W1:k1', werkruimte: 'W1', klant: 'Stille Reiger', titel: 'Kassa', dagen: 20 }];
  const m = maak({ db, save: () => {}, meelezers: () => ['W1'], pipeline: { offertes: () => [O('a', 12), O('b', 12, 'aangeboden', 'Rode Vos')], kansen: () => kansen } });
  m.dossier.zet('ZAAK', { versie: 0, voice: { aanspreekvorm: 'u' }, uitgangen: ['website'] }, 'mgr');
  assert.equal(m.pipeline.opvolgen('ZAAK', NU).gemaakt, 3);
  assert.equal(m.balie.vergeet({ codenaam: 'Stille Reiger', key: 'user-1', isVan: (wie) => wie === 'Stille Reiger' }), 2);
  assert.deepEqual(m.pipeline.opvolgen('ZAAK', NU), { ok: true, gemaakt: 0, overgeslagen: 3, drempelDagen: 10,
    waarom: '3 overgeslagen: 2 omdat het al eerder is afgehandeld; 1 omdat er al een opvolging wacht of net is goedgekeurd.' }, 'de zaak leest niet dat er iemand wegging');
  assert.equal(JSON.stringify(m.balie.lijst('ZAAK')).includes('Stille Reiger'), false);
});

test('3. het concept is zonder druk, in de aanspreekvorm van de zaak, en haalt de huisregels', () => {
  const u = pipeline.opvolgTekst({ omschrijving: 'een nieuwe keuken' }, 'u');
  const je = pipeline.opvolgTekst({ omschrijving: '' }, 'je');
  assert.match(u, /^Goedendag,/);
  assert.match(u, /U heeft van ons een offerte gekregen voor een nieuwe keuken\./);
  assert.match(je, /^Hoi,\n\nJe hebt van ons een offerte gekregen\./);
  for (const t of [u, je]) {
    assert.match(t, /horen we dat ook graag/);
    assert.doesNotMatch(t, /korting|laatste kans|nog maar|vandaag nog|snel|geldig tot/i);
    assert.deepEqual(V.toets(t, null, 'opvolging'), []);
  }
});

test('4. Call Prep leest op codenaam, bewaart niets en zegt wat hij niet meet', () => {
  const w = wereld({
    offertes: [O('a', 12), O('x', 30, 'aangeboden', 'Andere Klant')],
    klanten: [{ codenaam: 'Stille Reiger', aantal: 3, laatste: '2026-12-02T09:00:00Z' }],
    facturen: [{ nummer: 'F-1', klant: 'Stille Reiger', totaal: 80, vervaldatum: '2026-12-01' }, { nummer: 'F-2', klant: 'Andere Klant', totaal: 5 }]
  });
  const voor = JSON.stringify(w.db);
  const r = w.m.pipeline.belvoorbereiding('ZAAK', ' stille reiger ');
  assert.equal(JSON.stringify(w.db), voor, 'een lezing schrijft niets');
  assert.deepEqual(r.punten, ['3 keer bij u geweest, het laatst op 2026-12-02.', '1 offerte ligt bij de klant, de oudste 12 dagen.', '1 factuur staat nog open.']);
  assert.deepEqual(r.offertes.map((o) => o.omschrijving), ['Badkamer a']);
  assert.deepEqual(r.facturen, [{ nummer: 'F-1', totaal: 80, vervaldatum: '2026-12-01' }]);
  assert.match(r.nietGemeten, /geen profiel/);
  assert.equal(w.m.pipeline.belvoorbereiding('ZAAK', '').status, 400);
  assert.equal(w.m.pipeline.belvoorbereiding('ZAAK', 'Onbekend').status, 404);
  assert.equal(w.m.pipeline.belvoorbereiding('ANDER', 'Stille Reiger').status, 404, 'een andere zaak ziet niets');
});

test('5. alleen de Pipeline-afdeling maakt een opvolging, en die wordt niet hergebruikt', () => {
  const w = wereld({ offertes: [O('a', 12)] });
  assert.equal(w.m.balie.voorstel('ZAAK', { soort: 'opvolging', uitgang: 'offertes', concept: 'Hallo' }, 'mgr').status, 400);
  assert.equal(w.m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'offertes', concept: 'Hallo' }, 'mgr').status, 400);
  w.m.pipeline.opvolgen('ZAAK', NU);
  const v = w.balie()[0];
  w.m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }, 'mgr');
  assert.equal(w.m.repurposer.hergebruik('ZAAK', { id: v.id, uitgangen: ['salon'] }, 'mgr').status, 409);
});

test('6. de ingang leest alleen offertes van deze zaak met een klant, en rekent de dagen vanaf de prijs', () => {
  const rij = [
    { id: 'a', supplierCode: 'ZAAK', customerCodename: 'Stille Reiger', omschrijving: 'x'.repeat(120), status: 'aangeboden', prijs: '950', at: '2026-11-01T00:00:00Z', antwoordAt: '2026-12-08T10:00:00Z' },
    { id: 'b', supplierCode: 'ZAAK', customerCodename: 'Stille Reiger', status: 'aangevraagd', at: '2026-12-15T10:00:00Z' },
    { id: 'c', supplierCode: 'ANDER', customerCodename: 'Stille Reiger', status: 'aangeboden', at: '2026-11-01T00:00:00Z' },
    { id: 'd', supplierCode: 'ZAAK', status: 'aangeboden', at: '2026-11-01T00:00:00Z' }
  ];
  const k = ingang({ db: () => ({ data: { vakOffertes: rij } }) });
  const uit = k.offertes('ZAAK', NU);
  assert.deepEqual(uit.map((o) => [o.id, o.dagen, o.bedrag]), [['a', 12, 950], ['b', 5, null]]);
  assert.equal(uit[0].omschrijving.length, 80);
  assert.deepEqual(ingang({ db: () => null }).offertes('ZAAK', NU), []);
});

test('7. wie alles afwijst en nog eens klikt, krijgt eerst wat nog niet aan de beurt was: offertes en Werk OS-kansen samen', () => {
  const offertes = Array.from({ length: 15 }, (_, i) => O('o' + i, 12)), kansen = Array.from({ length: 9 }, (_, i) => ({ id: 'W1:k' + i, werkruimte: 'W1', klant: 'Rode Vos', titel: 'Kassa ' + i, dagen: 20 }));
  const m = maak({ db: { data: {} }, save: () => {}, meelezers: () => ['W1'], pipeline: { offertes: () => offertes, kansen: () => kansen } });
  m.dossier.zet('ZAAK', { versie: 0, voice: { aanspreekvorm: 'u' }, uitgangen: ['website'] }, 'mgr');
  const wacht = () => m.balie.lijst('ZAAK').voorstellen.filter((v) => v.status === 'wacht');
  const druk = () => {
    const r = m.pipeline.opvolgen('ZAAK', NU), ids = wacht().map((v) => (v.offerte || v.kans).id).reverse();
    for (const v of wacht()) m.balie.beslis('ZAAK', { id: v.id, actie: 'afwijzen' }, 'mgr');
    return { r, ids };
  };
  const een = druk(), twee = druk();
  assert.deepEqual([een.r.gemaakt, een.r.overgeslagen, twee.r.gemaakt], [20, 4, 20]);
  assert.deepEqual(twee.ids.slice(0, 5), ['W1:k5', 'W1:k6', 'W1:k7', 'W1:k8', 'o0'], 'de kansen die bleven liggen gaan voor op de offertes die al zijn afgewezen');
});

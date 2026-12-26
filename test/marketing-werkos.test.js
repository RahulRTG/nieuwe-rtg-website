/* Pipeline en Delivery voor een zaak zonder vakgenre: Werk OS-kansen en
   -projecten (server/bedrijf/zaakwerk.js, MARKETING.md par. 6.2 en 6.6).
   - zaakwerk leest alleen: kansen in de fase offerte met hun stille dagen, en
     lopende projecten met de stand uit taken die af zijn;
   - de Follow-up Writer en de Update Writer leggen er een concept voor op de
     balie; na goedkeuren staat het klaar om zelf te versturen, want Werk OS
     heeft geen kanaal naar die klant.
   Draai: node --test test/marketing-werkos.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/marketing');

const DAG = 86400000;
const NU = Date.parse('2026-12-20T10:00:00Z');

function werkruimte() {
  const w = {
    kansen: {
      k1: { id: 'k1', klant: 'Atelier Noord', titel: 'Nieuwe kassa', fase: 'offerte', bedragCenten: 120000, at: '2026-11-01T10:00:00Z',
        historie: [{ van: 'demo', naar: 'offerte', at: '2026-12-01T10:00:00Z' }] },
      k2: { id: 'k2', klant: 'Bakkerij Oost', titel: 'Website', fase: 'offerte', at: '2026-12-15T10:00:00Z', historie: [] },
      k3: { id: 'k3', klant: 'Garage West', titel: 'Onderhoud', fase: 'gesprek', at: '2026-10-01T10:00:00Z', historie: [] },
      k4: { id: 'k4', klant: 'Studio Zuid', titel: 'Kassa', fase: 'gewonnen', at: '2026-10-01T10:00:00Z', historie: [], praktijk: true }
    },
    projecten: {
      p1: { id: 'p1', naam: 'Kassa-uitrol', status: 'loopt', praktijkRef: 'k4', eind: '2027-02-01',
        mijlpalen: [{ naam: 'Livegang', datum: '2027-01-15', gehaald: false }, { naam: 'Kick', datum: '2026-12-01', gehaald: true }] },
      p2: { id: 'p2', naam: 'Intern', status: 'loopt', mijlpalen: [] },
      p3: { id: 'p3', naam: 'Klaar', status: 'afgerond', praktijkRef: 'k4', mijlpalen: [] }
    },
    taken: { t1: { project: 'p1', kolom: 'klaar' }, t2: { project: 'p1', kolom: 'bezig' } }
  };
  const ruimtes = { ZAAK: w };
  const sctx = { W: () => ruimtes, nu: () => new Date(NU).toISOString(),
    eigenVeld: (o, k) => (o && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined),
    voortgang: (ww, p) => { const t = Object.values(ww.taken).filter((x) => x.project === p.id);
      return { taken: t.length, klaar: t.filter((x) => x.kolom === 'klaar').length, teLaat: 0 }; } };
  return { w, zw: require('../server/bedrijf/zaakwerk')(sctx) };
}

test('1. zaakwerk leest kansen in de fase offerte met hun stille dagen, en lopende projecten', () => {
  const { zw } = werkruimte();
  assert.deepEqual(zw.zaakKansen('ZAAK', NU).map((k) => [k.id, k.klant, k.dagen]), [['k1', 'Atelier Noord', 19], ['k2', 'Bakkerij Oost', 5]]);
  assert.deepEqual(zw.zaakKansen('ANDERS', NU), []);
  const p = zw.zaakProjecten('ZAAK');
  assert.deepEqual(p.map((x) => [x.id, x.klant]), [['p1', 'Studio Zuid'], ['p2', null]]);
  assert.deepEqual(p[0].mijlpaal, { naam: 'Livegang', datum: '2027-01-15' });
  assert.equal(p[0].taken, 2);
  assert.equal(p[0].klaar, 1);
  assert.deepEqual(zw.zaakProjecten('ANDERS'), []);
});

function wereld() {
  const { zw } = werkruimte();
  const db = { data: { suppliers: [{ code: 'ZAAK' }] } };
  const m = maak({ db, save: () => {}, uitgangen: {},
    pipeline: { offertes: () => [], kansen: (c, nu) => zw.zaakKansen(c, nu) },
    delivery: { klussen: () => [], projecten: (c) => zw.zaakProjecten(c) } });
  m.dossier.zet('ZAAK', { versie: 0, voice: { aanspreekvorm: 'u' }, publiek: 'Bedrijven.', uitgangen: ['website'] }, 'mgr');
  return { m, balie: () => m.balie.lijst('ZAAK').voorstellen };
}

test('2. de Follow-up Writer volgt een stille Werk OS-kans op; na goedkeuren staat het klaar om zelf te versturen', () => {
  const w = wereld();
  assert.deepEqual(w.m.pipeline.opvolgen('ZAAK', NU), { ok: true, gemaakt: 1, overgeslagen: 0, drempelDagen: 10 });
  const [v] = w.balie();
  assert.equal(v.uitgang, 'kansen');
  assert.equal(v.soort, 'opvolging');
  assert.deepEqual(v.kans, { id: 'k1', klant: 'Atelier Noord', omschrijving: 'Nieuwe kassa' });
  assert.match(v.concept, /offerte gekregen voor Nieuwe kassa/);
  assert.equal(w.m.pipeline.opvolgen('ZAAK', NU).gemaakt, 0, 'niet twee keer voor dezelfde kans');
  const b = w.m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }, 'mgr');
  assert.equal(b.voorstel.uitgevoerd, false);
  assert.match(b.voorstel.uitgangReden, /zelf te versturen; Werk OS heeft geen kanaal/);
});

test('3. de Update Writer geeft een Werk OS-project met klant een stand uit de taken, hooguit eens per week', () => {
  const w = wereld();
  assert.deepEqual(w.m.delivery.updates('ZAAK', NU), { ok: true, gemaakt: 1, overgeslagen: 0 });
  const [v] = w.balie();
  assert.equal(v.uitgang, 'projecten');
  assert.deepEqual(v.project, { id: 'p1', klant: 'Studio Zuid', omschrijving: 'Kassa-uitrol' });
  assert.match(v.concept, /1 van de 2 taken is af\./);
  assert.match(v.concept, /De volgende mijlpaal is Livegang op 15-1-2027\./);
  assert.doesNotMatch(v.concept, /%/);
  assert.equal(w.m.delivery.updates('ZAAK', NU).overgeslagen, 1, 'er wacht er al een');
  w.m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }, 'mgr');
  assert.equal(w.m.delivery.updates('ZAAK', Date.now() + 3 * DAG).gemaakt, 0, 'binnen een week geen tweede');
  assert.equal(w.m.delivery.updates('ZAAK', Date.now() + 8 * DAG).gemaakt, 1, 'na een week wel');
});

test('4. een Werk OS-voorstel komt alleen uit de motor, en wordt niet hergebruikt als marketing', () => {
  const w = wereld();
  assert.equal(w.m.balie.voorstel('ZAAK', { soort: 'opvolging', uitgang: 'website', concept: 'x' }, 'mgr').status, 400);
  assert.equal(w.m.balie.voorstel('ZAAK', { soort: 'update', uitgang: 'projecten', concept: 'x' }, 'mgr').status, 400);
  assert.equal(w.m.balie.voorstel('ZAAK', { soort: 'opvolging', uitgang: 'offertes', concept: 'x' }, 'mgr', { kans: 'k1' }).status, 400);
  w.m.pipeline.opvolgen('ZAAK', NU);
  const [v] = w.balie();
  w.m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }, 'mgr');
  assert.equal(w.m.repurposer.hergebruik('ZAAK', { id: v.id, uitgangen: ['website'] }, 'mgr').status, 409);
});

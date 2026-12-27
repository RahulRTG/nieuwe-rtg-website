/* Pipeline en Delivery voor een zaak zonder vakgenre: Werk OS-kansen en
   -projecten (server/bedrijf/zaakwerk.js, MARKETING.md par. 6.2 en 6.6).
   - zaakwerk leest alleen: kansen in de fase offerte met hun stille dagen, en
     lopende projecten met de stand uit taken die af zijn;
   - de Follow-up Writer en de Update Writer leggen er een concept voor op de
     balie; na goedkeuren staat het klaar om zelf te versturen, want Werk OS
     heeft geen kanaal naar die klant;
   - leest de werkruimte niet meer mee, dan zwijgt ook wat er al op de balie lag
     (server/kern/marketing/balie-bron.js). Welke schakel er precies kan breken,
     staat in test/zaakketen.test.js.
   Draai: node --test test/marketing-werkos.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/marketing');
const K = require('./lib/werkruimteketen');

const DAG = 86400000;
const NU = Date.parse('2026-12-20T10:00:00Z');

function werkruimte(extra, keten) {
  const w = K.ruimte('W1A2B3', {
    kansen: {
      k1: { id: 'k1', klant: 'Atelier Noord', titel: 'Nieuwe kassa', fase: 'offerte', bedragCenten: 120000, at: '2026-11-01T10:00:00Z',
        historie: [{ van: 'demo', naar: 'offerte', at: '2026-12-01T10:00:00Z' }] },
      k2: { id: 'k2', klant: 'Bakkerij Oost', titel: 'Website', fase: 'offerte', at: '2026-12-15T10:00:00Z', historie: [] },
      k3: { id: 'k3', klant: 'Garage West', titel: 'Onderhoud', fase: 'gesprek', at: '2026-10-01T10:00:00Z', historie: [] },
      k4: { id: 'k4', klant: 'Studio Zuid', titel: 'Kassa', fase: 'gewonnen', at: '2026-10-01T10:00:00Z', historie: [], praktijk: { stand: 'ingepland' } },
      k5: { id: 'k5', klant: 'Hotel Midden', titel: 'Alleen een vraag', fase: 'lead', at: '2026-10-01T10:00:00Z', historie: [], praktijk: { stand: 'vraag' } }
    },
    projecten: {
      p1: { id: 'p1', naam: 'Kassa-uitrol', status: 'loopt', praktijkRef: 'k4', eind: '2027-02-01',
        mijlpalen: [{ naam: 'Livegang', datum: '2027-01-15', gehaald: false }, { naam: 'Kick', datum: '2026-12-01', gehaald: true }] },
      p2: { id: 'p2', naam: 'Intern', status: 'loopt', mijlpalen: [] },
      p3: { id: 'p3', naam: 'Klaar', status: 'afgerond', praktijkRef: 'k4', mijlpalen: [] },
      /* Een praktijkvraag krijgt meteen een lopend project. Deze klant zei nog geen ja. */
      p5: { id: 'p5', naam: 'Vraag van Midden', status: 'loopt', praktijkRef: 'k5', mijlpalen: [] }
    },
    taken: { t1: { project: 'p1', kolom: 'klaar' }, t2: { project: 'p1', kolom: 'bezig' } }
  });
  const ruimtes = Object.assign({ W1A2B3: w }, extra || {});
  const sctx = { kern: keten || K.kern(), db: { data: { tenants: {} } }, werkruimtesKijk: () => ruimtes, nu: () => new Date(NU).toISOString(),
    eigenVeld: (o, k) => (o && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined),
    voortgang: (ww, p) => { const t = Object.values(ww.taken).filter((x) => x.project === p.id);
      return { taken: t.length, klaar: t.filter((x) => x.kolom === 'klaar').length, teLaat: 0 }; } };
  return { w, zw: require('../server/bedrijf/zaakwerk')(sctx) };
}

test('1. zaakwerk leest kansen in de fase offerte met hun stille dagen, en lopende projecten', () => {
  const { zw } = werkruimte();
  assert.deepEqual(zw.zaakKansen('ZAAK', NU).map((k) => [k.id, k.klant, k.dagen]), [['W1A2B3:k1', 'Atelier Noord', 19], ['W1A2B3:k2', 'Bakkerij Oost', 5]]);
  assert.deepEqual(zw.zaakKansen('ANDERS', NU), []);
  const p = zw.zaakProjecten('ZAAK');
  assert.deepEqual(p.map((x) => [x.id, x.klant]), [['W1A2B3:p1', 'Studio Zuid'], ['W1A2B3:p2', null]]);
  assert.deepEqual(p[0].mijlpaal, { naam: 'Livegang', datum: '2027-01-15' });
  assert.equal(JSON.stringify(p).includes('Midden'), false, 'wie alleen iets vroeg, krijgt geen stand van zijn project');
  assert.equal(p[0].taken, 2);
  assert.equal(p[0].klaar, 1);
  assert.deepEqual(zw.zaakProjecten('ANDERS'), []);
});

function wereld() {
  const { w, zw } = werkruimte();
  const db = { data: { suppliers: [{ code: 'ZAAK' }] } };
  const m = maak({ db, save: () => {}, uitgangen: {},
    pipeline: { offertes: () => [], kansen: (c, nu) => zw.zaakKansen(c, nu) },
    delivery: { klussen: () => [], projecten: (c) => zw.zaakProjecten(c) },
    meelezers: (c) => zw.zaakRuimtecodes(c) });
  m.dossier.zet('ZAAK', { versie: 0, voice: { aanspreekvorm: 'u' }, publiek: 'Bedrijven.', uitgangen: ['website'] }, 'mgr');
  return { m, w, db, balie: () => m.balie.lijst('ZAAK').voorstellen };
}

test('2. de Follow-up Writer volgt een stille Werk OS-kans op; na goedkeuren staat het klaar om zelf te versturen', () => {
  const w = wereld();
  assert.deepEqual(w.m.pipeline.opvolgen('ZAAK', NU), { ok: true, gemaakt: 1, overgeslagen: 0, drempelDagen: 10 });
  const [v] = w.balie();
  assert.equal(v.uitgang, 'kansen');
  assert.equal(v.soort, 'opvolging');
  assert.deepEqual(v.kans, { id: 'W1A2B3:k1', klant: 'Atelier Noord', omschrijving: 'Nieuwe kassa' });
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
  assert.deepEqual(v.project, { id: 'W1A2B3:p1', klant: 'Studio Zuid', omschrijving: 'Kassa-uitrol' });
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

/* ---------------- welke werkruimte (server/bedrijf/zaakketen.js) ---------------- */

const KANS = (id, klant) => ({ id, klant, titel: 'Offerte ' + id, fase: 'offerte', at: '2026-12-01T10:00:00Z', historie: [] });
const PROJ = (id) => ({ id, naam: 'Project ' + id, status: 'loopt', mijlpalen: [] });

test('5. een werkruimte onder de zaakcode is NIET de werkruimte van de zaak', () => {
  // wat de code tot 22 december 2026 zocht: een werkruimte die toevallig (of met opzet) heet zoals de zaak
  const vreemd = { code: 'ZAAK', kansen: { g1: KANS('g1', 'GEHEIME KLANT') }, projecten: { g2: PROJ('g2') }, taken: {} };
  const { zw } = werkruimte({ ZAAK: vreemd }, K.kern({ entiteiten: {}, ondernemingen: {} }));
  assert.deepEqual(zw.zaakKansen('ZAAK', NU), [], 'geen keten, geen kansen -- ook niet die van de naamgenoot');
  assert.deepEqual(zw.zaakProjecten('ZAAK'), []);
  assert.deepEqual(zw.zaakRuimtecodes('ZAAK'), []);
});

test('6. twee werkruimtes van dezelfde zaak worden allebei gelezen; die van een andere zaak nooit', () => {
  const tweede = K.ruimte('W9F9F9', { kansen: { k1: KANS('k1', 'Tweede Vestiging') }, projecten: { p9: PROJ('p9') }, taken: {} });
  const ander = K.ruimte('WBEEFD', { entiteitId: 'E2', leden: { L1: K.lid('L1', { rtgKey: 'user-8' }) }, zaakLeest: K.keuze({ zaak: 'ANDERS', entiteit: 'E2' }),
    kansen: { k1: KANS('k1', 'GEHEIME KLANT') }, projecten: { p1: PROJ('p1') }, taken: {} });
  const kern = K.kern({ entiteiten: { E1: K.entiteit('E1'), E2: K.entiteit('E2', { eigenaar: 'user-8', onderneming: 'O2' }) },
    ondernemingen: { O1: K.onderneming('O1'), O2: K.onderneming('O2', { eigenaar: 'user-8', supplierCode: 'ANDERS' }) },
    staf: { ZAAK: { 7: { role: 'manager' } }, ANDERS: { 8: { role: 'manager' } } } });
  const { zw } = werkruimte({ W9F9F9: tweede, WBEEFD: ander }, kern);
  const kansen = zw.zaakKansen('ZAAK', NU);
  assert.deepEqual(kansen.map((k) => k.id), ['W1A2B3:k1', 'W1A2B3:k2', 'W9F9F9:k1'],
    'hetzelfde nummer in twee werkruimtes blijft uit elkaar: het draagt zijn werkruimte mee');
  assert.equal(JSON.stringify(kansen).includes('GEHEIME KLANT'), false);
  assert.deepEqual(zw.zaakProjecten('ZAAK').map((x) => x.id), ['W1A2B3:p1', 'W1A2B3:p2', 'W9F9F9:p9']);
  assert.deepEqual(zw.zaakRuimtecodes('ZAAK'), ['W1A2B3', 'W9F9F9']);
  assert.deepEqual(zw.zaakKansen('ANDERS', NU).map((k) => [k.id, k.klant]), [['WBEEFD:k1', 'GEHEIME KLANT']], 'de andere zaak leest alleen de hare');
});

/* ---------------- de bron gaat dicht (server/kern/marketing/balie-bron.js) ---------------- */

test('7. leest de werkruimte niet meer mee, dan is de kopie op de balie verborgen en kan hij alleen nog worden afgewezen', () => {
  const w = wereld();
  w.m.pipeline.opvolgen('ZAAK', NU);
  w.m.delivery.updates('ZAAK', NU);
  const [upd, kans] = w.balie();
  assert.deepEqual([kans.uitgang, upd.uitgang], ['kansen', 'projecten']);
  assert.equal(kans.werkruimte, 'W1A2B3', 'het voorstel weet uit welke werkruimte het komt');
  assert.equal(kans.bronDicht, undefined);

  w.w.zaakLeest = undefined;   // de werkruimte zet het meelezen uit
  const dicht = w.balie();
  for (const v of dicht) {
    assert.equal(v.bronDicht, true, v.uitgang);
    assert.match(v.concept, /leest niet meer mee met uw zaak/);
  }
  const alles = JSON.stringify(dicht);
  for (const geheim of ['Atelier Noord', 'Nieuwe kassa', 'Studio Zuid', 'Kassa-uitrol', 'Livegang']) assert.equal(alles.includes(geheim), false, geheim);
  assert.equal(w.m.balie.lijst('ZAAK').open, 2, 'ze liggen er nog wel: de zaak ziet dat er iets op haar wacht');

  for (const actie of ['goedkeuren', 'aanpassen']) {
    const r = w.m.balie.beslis('ZAAK', { id: kans.id, actie, concept: 'Toch maar.' }, 'mgr');
    assert.equal(r.status, 409, actie);
    assert.match(r.error, /alleen afwijzen/);
  }
  const rij = w.db.data.marketingbalie.ZAAK;
  assert.equal(rij.find((v) => v.id === kans.id).concept.includes('Nieuwe kassa'), true, 'verborgen is niet gewist');

  w.w.zaakLeest = K.keuze();   // en weer aan: dan is het er weer
  assert.equal(w.balie().find((v) => v.id === kans.id).kans.klant, 'Atelier Noord');

  w.w.zaakLeest = undefined;
  const nee = w.m.balie.beslis('ZAAK', { id: kans.id, actie: 'afwijzen' }, 'mgr');
  assert.equal(nee.voorstel.status, 'afgewezen');
  assert.equal(JSON.stringify(nee).includes('Atelier Noord'), false, 'ook het antwoord op afwijzen noemt niemand');
});

test('8. een balie die niet kan vragen wie er meeleest, toont niets uit Werk OS; een gewoon voorstel raakt dit niet', () => {
  const w = wereld();
  w.m.pipeline.opvolgen('ZAAK', NU);
  w.m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'website', concept: 'Gewoon een stuk.' }, 'mgr');
  const zonder = maak({ db: w.db, save: () => {}, uitgangen: {} }).balie;
  const [gewoon, kans] = zonder.lijst('ZAAK').voorstellen;
  assert.equal(kans.bronDicht, true, 'geen ingang telt als nee');
  assert.equal(gewoon.bronDicht, undefined);
  assert.equal(gewoon.concept, 'Gewoon een stuk.');
  // en een voorstel van voor deze regel, zonder werkruimte erop, ook niet
  delete w.db.data.marketingbalie.ZAAK[0].werkruimte;
  assert.equal(w.balie()[1].bronDicht, true);
});

test('9. de vraag wie er meeleest wordt per lezing een keer gesteld, en niet als er niets uit Werk OS ligt', () => {
  const db = { data: { suppliers: [{ code: 'ZAAK' }] } };
  let gevraagd = 0;
  const m = maak({ db, save: () => {}, uitgangen: {}, pipeline: { offertes: () => [], kansen: () => ['a', 'b', 'c'].map((id) =>
    ({ id: 'W1A2B3:' + id, werkruimte: 'W1A2B3', klant: 'K' + id, titel: 'T' + id, dagen: 30 })) },
    meelezers: () => { gevraagd++; return ['W1A2B3']; } });
  m.dossier.zet('ZAAK', { versie: 0, voice: { aanspreekvorm: 'u' }, publiek: 'x', uitgangen: ['website'] }, 'mgr');
  m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'website', concept: 'Gewoon.' }, 'mgr');
  m.balie.lijst('ZAAK');
  assert.equal(gevraagd, 0, 'niets uit Werk OS, dus niets te vragen');
  m.pipeline.opvolgen('ZAAK', NU);
  gevraagd = 0;
  assert.equal(m.balie.lijst('ZAAK').voorstellen.filter((v) => v.kans && !v.bronDicht).length, 3);
  assert.equal(gevraagd, 1);
});

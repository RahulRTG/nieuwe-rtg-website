/* RTG School: het nakijkscherm voor vakspecialisten (SCHOOL.md par. 19).

   Drie dingen moeten kloppen: alleen een bevoegd mens oordeelt, het oordeel hoort
   bij de tekst die hij zag, en de school ziet het effect zonder zijn naam.
   Draai los: node --test test/leerstofnakijk.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { startServer, stop, stopHard, kantoorAlsPersoon, keurLidGoed } = require('./helper');
const maakNakijk = require('../server/kern/leerstof-nakijk');
const maakOpslag = require('../server/foundation/opslag');
const { UITGAVEN, KOPPELING, eisGrondslag } = require('../server/kern/leerstof-officieel');
const { officieel } = require('../server/kern/leerplan-officieel');
const { DOELEN } = require('../server/kern/leerstof');
const { SOORTEN } = require('../server/kern/persoonseis-lijst');

const U = UITGAVEN.find(u => u.id === 'nl-po-rekenen@slo-2026.7');
const EIS = U.eisen.find(e => e.code === 'PO Kerndoel 27'), DOEL = 'rekenen.g3.optellen-tot-20';
const OVEREIS = 'eis:' + EIS.id, OVERDOEL = 'doel:' + DOEL;
const JAAR = (KOPPELING.doelen[EIS.id]).filter(d => DOELEN[d].groep === 3);
const klas = () => ({ fase: 'po-g3', modules: [{ id: 'm', titel: 'Les', zichtbaar: true, stukken: JAAR.map(ref => ({ soort: 'doel', ref, titel: ref })) }],
  opdrachten: JAAR.map(doel => ({ id: 'o' + doel, titel: 'Werk', doel })), toetsen: [{ id: 't', naam: 'SO', doelen: JAAR.slice() }] });

/* Een kern met papieren die de toets zelf in de hand heeft. */
function wereld(papieren) {
  const db = { data: {} }, tel = { save: 0 };
  let tik = 0;
  const persoonseis = { SOORTEN, heeftStuk: (p, soort) => {
    if (soort === 'identiteit') return { ok: !(papieren[p.lid] || {}).geenIdentiteit };
    const st = (papieren[+p.sleutel.slice(4)] || {})[soort] || 'ontbreekt';
    return st.startsWith('user-') ? { ok: true, vakbewijs: { afgetekend: { door: st } } } : { ok: false, reden: st };
  } };
  const n = maakNakijk({ opslag: maakOpslag({ db }), save: () => tel.save++, schoon: (t, m) => String(t).slice(0, m), persoonseis,
    sleutelLid: (id) => 'lid:' + id, nu: () => new Date(Date.UTC(2026, 11, 28, 0, 0, ++tik)).toISOString() });
  const geef = (lid, over, oordeel, reden) => n.oordeel(lid, { over, oordeel, reden, vinger: n.stuk(lid, { over }).vinger });
  return { n, db, tel, geef, papieren };
}
const reken = (door = 'user-9') => ({ vakspecialistRekenen: door });

test('wie mag het: identiteit, eigen vak, gezien door een ander, en niet verlopen of ingetrokken', () => {
  const w = wereld({ 1: reken(), 2: Object.assign(reken(), { geenIdentiteit: true }), 3: reken('user-3'), 4: reken('niet-gezien'), 5: reken('verlopen'), 6: reken('ingetrokken'), 7: {}, 8: { vakspecialistTaal: 'user-9' } });
  assert.equal(w.geef(1, OVERDOEL, 'akkoord').ok, true);
  for (const [lid, patroon] of [[2, /identiteit/], [3, /eigen vakbewijs/], [4, /nog bekijken/], [5, /verlopen/], [6, /ingetrokken/], [7, /Dien eerst/], [8, /Dien eerst/]]) {
    for (const r of [w.n.stuk(lid, { over: OVERDOEL }), w.n.oordeel(lid, { over: OVERDOEL, oordeel: 'akkoord', vinger: 'x' })]) {
      assert.equal(r.status, 403, 'lid ' + lid); assert.match(r.error, patroon);
    }
  }
  assert.equal(w.n.overzicht(7, {}).lijst, null, 'zonder vakbewijs geen lijst, wel de uitleg hoe het moet');
  assert.equal(w.n.overzicht(7, {}).vakken.length, 2);
  assert.equal(w.n.overzicht(8, { vak: 'rekenen' }).lijst.vak, 'taal', 'een taalspecialist krijgt nooit de rekenlijst');
});

test('een oordeel vraagt een bestaand stuk, een geldige keuze en bij afkeuren een reden', () => {
  const w = wereld({ 1: reken() });
  for (const over of ['doel:bestaat.niet', 'eis:x', 'doel:constructor', '', 'les:' + DOEL]) assert.equal(w.n.stuk(1, { over }).status, 404, over);
  assert.equal(w.geef(1, OVERDOEL, 'misschien').status, 400);
  assert.equal(w.geef(1, OVERDOEL, 'afgekeurd', 'nee').status, 400);
  assert.equal(w.geef(1, OVERDOEL, 'ingetrokken').status, 409, 'er is nog niets om in te trekken');
  assert.equal(w.n.oordeel(1, { over: OVERDOEL, oordeel: 'akkoord', vinger: 'oud' }).status, 409, 'hij zag een andere tekst');
  assert.equal(w.tel.save, 0); assert.deepEqual(w.db.data, {});
});

test('lezen schrijft niets, en hetzelfde oordeel twee keer is een regel', () => {
  const w = wereld({ 1: reken() });
  assert.equal(w.geef(1, OVEREIS, 'afgekeurd', 'Hier hoort ook hoofdrekenen bij.').ongewijzigd, false);
  const voor = JSON.stringify(w.db.data), keer = w.tel.save;
  w.n.overzicht(1, {}); w.n.stuk(1, { over: OVEREIS }); w.n.afgekeurd(); w.n.stand(OVEREIS);
  assert.equal(w.geef(1, OVEREIS, 'afgekeurd', 'Hier hoort ook hoofdrekenen bij.').ongewijzigd, true);
  assert.equal(JSON.stringify(w.db.data), voor); assert.equal(w.tel.save, keer);
  assert.equal(w.geef(1, OVEREIS, 'akkoord').stand.stand, 'akkoord');
  assert.equal(w.db.data.foundation.leerstofoordelen[OVEREIS].length, 2, 'een nieuw oordeel komt erbij, het oude blijft leesbaar');
});

test('een afkeuring weegt het zwaarst en vervalt pas als de specialist hem intrekt', () => {
  const w = wereld({ 1: reken(), 2: reken() });
  w.geef(1, OVERDOEL, 'afgekeurd', 'Het voorbeeld klopt niet.');
  assert.deepEqual(w.geef(2, OVERDOEL, 'akkoord').stand, { stand: 'afgekeurd', op: '2026-12-28T00:00:01.000Z', redenen: ['Het voorbeeld klopt niet.'] });
  assert.deepEqual(w.n.afgekeurd().lijst.map(x => [x.over, x.redenen[0]]), [[OVERDOEL, 'Het voorbeeld klopt niet.']]);
  assert.ok(!/lid:/.test(JSON.stringify([w.n.afgekeurd(), w.n.stand(OVERDOEL)])), 'nergens staat wie het was');
  assert.equal(w.geef(1, OVERDOEL, 'ingetrokken').stand.stand, 'akkoord');
  assert.equal(w.n.stuk(1, { over: OVERDOEL }).mijn, null);
  assert.deepEqual(w.n.afgekeurd().lijst, []);
});

test('ingetrokken papieren nemen het oordeel mee, verlopen papieren niet', () => {
  const w = wereld({ 1: reken() });
  w.geef(1, OVERDOEL, 'akkoord');
  w.papieren[1] = reken('verlopen'); assert.equal(w.n.stand(OVERDOEL).stand, 'akkoord');
  w.papieren[1] = reken('ingetrokken'); assert.equal(w.n.stand(OVERDOEL).stand, 'open');
});

test('verandert de les, een opgave of de koppeling, dan moet er opnieuw gekeken worden', () => {
  const w = wereld({ 1: reken() }), d = DOELEN[DOEL];
  w.geef(1, OVERDOEL, 'akkoord'); w.geef(1, OVEREIS, 'akkoord');
  const les = d.les, gen = d.gen, lijst = KOPPELING.doelen[EIS.id];
  try {
    d.les = les + ' Nieuw.'; assert.equal(w.n.stand(OVERDOEL).stand, 'verouderd'); assert.equal(w.n.stuk(1, { over: OVERDOEL }).mijn.nogActueel, false); d.les = les;
    d.gen = Object.assign({}, gen, { extra: 1 }); assert.equal(w.n.stand(OVERDOEL).stand, 'verouderd'); d.gen = gen;
    assert.equal(w.n.stand(OVERDOEL).stand, 'akkoord');
    KOPPELING.doelen[EIS.id] = lijst.slice(1); assert.equal(w.n.stand(OVEREIS).stand, 'verouderd');
  } finally { d.les = les; d.gen = gen; KOPPELING.doelen[EIS.id] = lijst; }
});

test('de lijst dekt alles van het vak en het stuk toont wat een leerling krijgt', () => {
  const w = wereld({ 1: Object.assign(reken(), { vakspecialistTaal: 'user-9' }) });
  for (const [vak, uitgave] of UITGAVEN.map(u => [u.vak, u.id])) {
    const l = w.n.overzicht(1, { vak, uitgave }).lijst;
    assert.equal(l.uitgave, uitgave);
    const overs = new Set(l.eisen.flatMap(e => e.doelen).concat(l.los).map(x => x.over));
    assert.deepEqual([...overs].sort(), Object.keys(DOELEN).filter(id => DOELEN[id].groep && DOELEN[id].vak === vak).map(id => 'doel:' + id).sort(), uitgave);
    assert.equal(Object.values(l.telling).reduce((a, b) => a + b, 0), overs.size + l.eisen.length, 'een les die bij twee kerndoelen hoort telt een keer');
    assert.ok(!JSON.stringify(l).includes('%'));
    for (const over of overs) {
      const s = w.n.stuk(1, { over }).doel;
      assert.ok(s.les && (s.voorbeelden.length >= 4 || s.maken), over);
      assert.ok(s.voorbeelden.every(v => v.vraag && String(v.antwoord).length && (!v.opties || v.opties.includes(v.antwoord))), over);
    }
  }
});

test('het oordeel werkt door in het leerplan en in de grondslag van een cijfer', () => {
  const w = wereld({ 1: reken() }), kijk = () => officieel([klas()], '2026-12-28', U, null, w.n.stand);
  const eis = () => kijk().eisen.find(e => e.code === EIS.code), grond = () => eisGrondslag([DOEL], w.n.stand).koppeling;
  assert.equal(eis().stand, 'aangeboden'); assert.equal(kijk().koppeling.stand, 'voorstel'); assert.equal(grond(), 'voorstel');
  w.geef(1, OVERDOEL, 'afgekeurd', 'De uitleg slaat een stap over.');
  assert.equal(eis().stand, 'les-ontbreekt', 'een afgekeurde les van RTG telt niet als les');
  assert.deepEqual(eis().doelen.find(d => d.id === DOEL).nagekeken.redenen, ['De uitleg slaat een stap over.']);
  w.geef(1, OVERDOEL, 'akkoord');
  w.geef(1, OVEREIS, 'afgekeurd', 'Hier hoort ook hoofdrekenen bij.');
  assert.equal(eis().stand, 'koppeling-afgekeurd');
  w.geef(1, OVEREIS, 'akkoord');
  assert.equal(eis().stand, 'aangeboden'); assert.equal(kijk().koppeling.akkoord, 1);
  assert.equal(grond(), 'voorstel', 'het doel hoort ook bij een kerndoel van 2026, en dat is nog niet bekeken');
  for (const u of UITGAVEN) for (const e of u.eisen) if (u.vak === 'rekenen') w.geef(1, 'eis:' + e.id, 'akkoord');
  assert.equal(grond(), 'nagekeken'); assert.equal(eisGrondslag([DOEL]).koppeling, 'voorstel');
  const uit = kijk(); assert.equal(uit.koppeling.stand, 'nagekeken');
  assert.ok(!uit.nietVastgesteld.some(x => /koppeling/.test(x))); assert.ok(uit.nietVastgesteld.some(x => /wet/.test(x)));
});

/* ---------- de hele weg, via de echte routes ---------- */
test('van vakbewijs tot oordeel in het scherm van de leraar, ook na een herstart', async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-nakijk-')), env = { SMTP_URL: '', RTG_DATA_DIR: TMP };
  let srv = await startServer({ env });
  const post = (pad, body, tok) => fetch(srv.base + pad, { method: 'POST',
    headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body || {}) })
    .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
  const goed = async (pad, body, tok) => { const r = await post(pad, body, tok); assert.equal(r.status, 200, pad + ' ' + JSON.stringify(r.body)); return r.body; };
  try {
    const reg = await goed('/api/auth/register', { name: 'Noor Smit', email: 'noor@x.nl', phone: '0612345698', password: 'geheim123', geboortedatum: '1985-06-06', tier: 'rtg', pasApp: 'rtg' });
    const lid = reg.token, kantoor = await kantoorAlsPersoon(srv.base);
    assert.equal((await post('/api/leerstof/nakijken', {})).status, 401);
    assert.equal((await post('/api/office/leerstof/afgekeurd', {}, lid)).status, 401);
    assert.match((await goed('/api/leerstof/nakijken', {}, lid)).vakken[0].waarom, /identiteit/);
    await keurLidGoed(srv.base, lid, reg.state.user.codename, '1985-06-06');
    await goed('/api/vakbewijs/zet', { wat: 'vakspecialistRekenen', nummer: 'REK-2026-14' }, lid);
    assert.equal((await post('/api/leerstof/nakijken/stuk', { over: OVEREIS }, lid)).status, 403, 'ingediend is niet gezien');
    const rij = (await goed('/api/office/vakbewijzen', {}, kantoor)).open.find(v => v.wat === 'vakspecialistRekenen');
    await goed('/api/office/vakbewijs/teken', { sleutel: rij.sleutel, wat: rij.wat }, kantoor);

    const s = await goed('/api/leerstof/nakijken/stuk', { over: OVEREIS }, lid);
    const oordeel = { over: OVEREIS, vinger: s.vinger, oordeel: 'afgekeurd', reden: 'Hier hoort ook hoofdrekenen bij.' };
    await goed('/api/leerstof/nakijken/oordeel', oordeel, lid);
    assert.equal((await goed('/api/leerstof/nakijken/oordeel', oordeel, lid)).ongewijzigd, true);

    const sch = await goed('/api/foundation/school/school/maak', { naam: 'De Linde', plaats: 'Zwolle' });
    await goed('/api/office/school/decide', { code: sch.schoolCode, action: 'goedkeuren' }, kantoor);
    const p = await goed('/api/foundation/school/personeel/aanmeld', { schoolCode: sch.schoolCode, naam: 'Juf Lin', rol: 'leraar' });
    await goed('/api/foundation/school/personeel/besluit', { schoolCode: sch.schoolCode, beheerToken: sch.beheerToken, personeelId: p.personeelId, akkoord: true });
    const k = await goed('/api/foundation/school/leraar/klas/maak', { schoolCode: sch.schoolCode, personeelToken: p.personeelToken, naam: '3A', trap: 'po', fase: 'po-g3' });
    const leraar = async () => { const r = await goed('/api/foundation/school/leerplan/officieel', { klasCode: k.code, personeelToken: p.personeelToken, uitgave: U.id });
      assert.ok(!/Noor|REK-2026|lid:/.test(JSON.stringify(r)), 'de leraar ziet niet wie het was'); return r.eisen.find(e => e.code === EIS.code); };
    assert.equal((await leraar()).stand, 'koppeling-afgekeurd');
    assert.equal((await goed('/api/office/leerstof/afgekeurd', {}, kantoor)).lijst[0].redenen[0], oordeel.reden);

    await stopHard(srv.child); srv = await startServer({ env });
    assert.deepEqual((await leraar()).nagekeken.redenen, [oordeel.reden], 'na een stroomstoring staat het oordeel er nog');
  } finally { stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); }
});

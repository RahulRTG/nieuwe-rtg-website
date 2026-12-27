/* DE SCHOOLPEILING IS ANONIEM, OOK VOOR WIE DE OPSLAG LEEST (audit by-pattern-c4).

   De antwoorden en de merken van wie meedeed groeiden gelijk op: het derde merk
   hoorde bij het derde antwoord. En een merk was na te rekenen met het geheim van
   de school, dat er in dezelfde opslag naast staat. Hier antwoordt een heel team
   op een echte server; daarna gaat de server uit en probeert deze toets met alles
   wat er op schijf staat terug te vinden wie wat antwoordde.

   Daarna gaat de opslag terug naar de vorm van voor de reparatie en start de
   server opnieuw: een lopende peiling loopt door, en wie al antwoordde kan het
   nog steeds niet nog eens.

   Draai los: node --test test/schoolpeiling.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, stopNet, kantoorAlsPersoon } = require('./helper');
const { merk, merkMet } = require('./lib/merk-proef');
const T = require('../server/school/peiling-telling');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-peiling-'));
const BESTAND = path.join(TMP, 'db.json');
const ENV = { RTG_DATA_DIR: TMP, RTG_STORE: 'json', SMTP_URL: '' };
const F = '/api/foundation/school';
// zeven collega's, en elk antwoordt anders: zo is een antwoord een vingerafdruk
const SCORES = [[1, 1], [2, 5], [3, 4], [5, 2], [4, 4], [5, 5], [1, 3]];

let srv, sch, kantoor, id;
const team = [];
async function api(pad, lijf, token) {
  const r = await fetch(srv.base + pad, { method: 'POST', signal: AbortSignal.timeout(20000),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(lijf || {}) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
async function goed(pad, lijf, token) {
  const r = await api(pad, lijf, token);
  assert.equal(r.status, 200, pad + ': ' + JSON.stringify(r.body).slice(0, 300));
  return r.body;
}
const directie = (extra) => ({ schoolCode: sch.schoolCode, beheerToken: sch.beheerToken, ...extra });
const maak = async (titel) => (await goed(F + '/peiling/maak', directie({ titel, doelgroep: 'personeel',
  stellingen: ['Ik weet waar ik terechtkan', 'Er wordt geluisterd'] }))).peiling.id;
const antwoord = (p, peilingId, scores) => api(F + '/peiling/antwoord-personeel',
  { schoolCode: sch.schoolCode, personeelToken: p.personeelToken, peilingId, scores });
const mijn = async (p) => (await goed(F + '/peiling/mijn-personeel', { schoolCode: sch.schoolCode, personeelToken: p.personeelToken }));

/* Nooit twee servers op dezelfde map, ook niet als een toets halverwege zakte. */
async function uit() { if (srv) await stopNet(srv.child); srv = null; }
async function start() { await uit(); srv = await startServer({ env: ENV }); }
async function uitEnLees() {
  await uit();
  const data = JSON.parse(fs.readFileSync(BESTAND, 'utf8'));
  const school = data.foundation.scholen[sch.schoolCode];
  return { data, school, peiling: (pid) => school.peilingen.find(p => p.id === pid) };
}
/* Het merk zoals het was, uit niets dan de opslag. */
const oudMerk = (school, pid, p) => crypto.createHash('sha256')
  .update(school.token + ':' + pid + ':p:' + p.personeelId).digest('hex').slice(0, 24);

test.before(async () => {
  await start();
  sch = await goed(F + '/school/maak', { naam: 'De Stembus', plaats: 'Tilburg' });
  kantoor = await kantoorAlsPersoon(srv.base, 'RTG-OFFICE');
  await goed('/api/office/school/decide', { code: sch.schoolCode, action: 'goedkeuren' }, kantoor);
  for (const i of SCORES.keys()) {
    const p = await goed(F + '/personeel/aanmeld', { schoolCode: sch.schoolCode, naam: 'Collega ' + i, rol: 'leraar' });
    await goed(F + '/personeel/besluit', directie({ personeelId: p.personeelId, akkoord: true }));
    team.push(p);
  }
  id = await maak('Hoe gaat het in het team?');
});
test.after(() => {
  stop(srv && srv.child);
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});

test('een heel team antwoordt: de uitslag klopt, niemand telt dubbel en de tekst is waar', async () => {
  for (const [i, p] of team.entries()) {
    assert.equal((await mijn(p)).peilingen.find(x => x.id === id).alGeantwoord, false);
    const r = await antwoord(p, id, SCORES[i]);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.match(r.body.uitleg, /opgeteld en niet los bewaard/);
  }
  for (const p of team) assert.equal((await antwoord(p, id, [5, 5])).status, 409, 'twee keer antwoorden kan niet');
  const lijst = await mijn(team[0]);
  assert.equal(lijst.peilingen.find(x => x.id === id).alGeantwoord, true);
  // wat het personeel leest: opgeteld, niet los bewaard, en een merkteken tot het sluiten
  assert.match(lijst.uitleg, /opgeteld en niet los bewaard.*dat u meedeed.*tot de peiling sluit/);
  const u = (await goed(F + '/peiling/uitslag', directie({ peilingId: id }))).uitslag;
  assert.deepEqual([u.aantal, u.genoeg, u.stellingen.map(s => [s.aantal, s.gemiddelde])], [7, true, [[7, 3], [7, 3.4]]]);
});

test('een stelling met minder dan vijf antwoorden krijgt geen cijfer', async () => {
  const uit = async (pid) => (await goed(F + '/peiling/uitslag', directie({ peilingId: pid }))).uitslag;
  const pid = await maak('Een stelling mag je overslaan');
  // vijf antwoorden, maar de tweede stelling vulde er maar een in: dat gemiddelde is dan zijn antwoord
  for (const [i, p] of team.slice(0, 5).entries()) assert.equal((await antwoord(p, pid, [4, i ? null : 1])).status, 200);
  const u = await uit(pid);
  assert.deepEqual([u.aantal, u.genoeg, u.gemiddelde, u.stellingen.map(s => [s.aantal, s.gemiddelde])], [5, true, 4, [[5, 4], [1, null]]]);
  // en vijf antwoorden zijn geen uitslag als geen enkele stelling er vijf heeft
  const los = await maak('Iedereen slaat er een over');
  for (const [i, p] of team.slice(0, 5).entries()) await antwoord(p, los, i % 2 ? [2, null] : [null, 5]);
  const v = await uit(los);
  assert.deepEqual([v.aantal, v.genoeg, v.gemiddelde, v.stellingen], [5, false, null, undefined]);
  const lijst = (await goed(F + '/peiling/uitslag', directie())).peilingen;
  assert.deepEqual([pid, los].map(x => lijst.find(p => p.id === x).genoeg), [true, false]);
});

test('met alles wat er op schijf staat is geen antwoord bij een collega te leggen', async () => {
  const { school, peiling } = await uitEnLees();
  const p = peiling(id);
  assert.deepEqual(Object.keys(p).filter(k => Array.isArray(p[k])).sort(), ['antwoorden', 'merken', 'stellingen', 'telling']);
  assert.deepEqual(p.antwoorden, [], 'er is geen lijst die met de merken meeloopt');
  assert.deepEqual(p.telling, [[2, 1, 1, 1, 2], [1, 1, 1, 2, 2]], 'alleen hoe vaak elke score is gegeven');
  const plat = JSON.stringify(p);
  for (const [i, c] of team.entries()) {
    assert.ok(!plat.includes(JSON.stringify(SCORES[i])), 'het losse antwoord van collega ' + i + ' staat er nog');
    // het merk van vroeger, na te rekenen met het geheim van de school dat ernaast staat
    assert.ok(!p.merken.some(m => m.includes(oudMerk(school, id, c)) || oudMerk(school, id, c).startsWith(m)));
    assert.ok(!plat.includes(c.personeelId) && !plat.includes(c.personeelToken));
  }
  assert.equal(new Set(p.merken).size, 7, 'wel zeven merken: anders was twee keer antwoorden niet te weigeren');
});

test('een peiling van voor de reparatie loopt na de start door, en de koppeling is weg', async () => {
  const { nieuw } = T, data = JSON.parse(fs.readFileSync(BESTAND, 'utf8'));
  const school = data.foundation.scholen[sch.schoolCode], open = school.peilingen.find(p => p.id === id);
  /* De oude vorm: twee lijsten in dezelfde volgorde. De eerste zes antwoordden al. */
  const oudeVorm = (pid) => ({ merken: team.slice(0, 6).map(c => oudMerk(school, pid, c)),
    antwoorden: SCORES.slice(0, 6).map(scores => ({ scores, at: '2026-11-03' })) });
  for (const k of [...Object.keys(nieuw([])), 'sleutel']) delete open[k];
  Object.assign(open, oudeVorm(id));
  school.peilingen.push({ ...open, ...oudeVorm('dicht'), id: 'dicht', open: false, geslotenAt: '2026-11-05T10:00:00.000Z' });
  fs.writeFileSync(BESTAND, JSON.stringify(data));

  await start();
  for (const c of team.slice(0, 6)) assert.equal((await antwoord(c, id, [5, 5])).status, 409, 'wie al antwoordde, kan het niet nog eens');
  assert.equal((await antwoord(team[6], id, SCORES[6])).status, 200, 'wie nog niet antwoordde wel');
  const u = async (peilingId) => (await goed(F + '/peiling/uitslag', directie({ peilingId }))).uitslag;
  assert.deepEqual((await u(id)).stellingen.map(s => [s.aantal, s.gemiddelde]), [[7, 3], [7, 3.4]], 'dezelfde uitslag als zonder overgang');
  assert.equal((await u('dicht')).aantal, 6);

  const na = await uitEnLees();
  const plat = JSON.stringify(na.school.peilingen);
  assert.ok(na.school.peilingen.every(p => !p.antwoorden.length) && !plat.includes('2026-11-03'));
  for (const c of team) for (const pid of [id, 'dicht']) assert.ok(!plat.includes(oudMerk(school, pid, c)), 'een kaal merk staat er nog');
  assert.deepEqual(na.peiling('dicht').merken, [], 'een gesloten peiling heeft geen merken meer nodig');
});

test('bij het sluiten gaan de merken weg, en de uitslag blijft', async () => {
  await start();
  const dicht = await goed(F + '/peiling/sluit', directie({ peilingId: id }));
  assert.equal(dicht.uitslag.aantal, 7);
  assert.equal((await antwoord(team[0], id, [5, 5])).status, 409, 'gesloten is gesloten');
  const p = (await uitEnLees()).peiling(id);
  assert.deepEqual([p.merken, p.aantal, p.open], [[], 7, false]);
});

test('na een rollback: de antwoorden van de vorige versie tellen mee, en niemand telt dubbel', () => {
  const kaal = (wie) => crypto.createHash('sha256').update('t:x:' + wie).digest('hex').slice(0, 24);
  /* Wat de vorige versie doet (school/peiling-antwoord.js van voor 22 december 2026):
     eerst het merk, dan het antwoord. Ontbreekt die lijst, dan valt zij hier om. */
  const oudAntwoord = (p, wie, scores) => { p.merken.push(kaal(wie)); p.antwoorden.push({ scores, at: '2026-12-24' }); };
  const opzet = (open, m = merk) => {
    const p = { id: 'x', stellingen: ['a', 'b'], open: true, ...T.nieuw(['a', 'b']) };
    for (const [wie, s] of [['bea', [1, 1]], ['cor', [2, 2]]]) assert.ok(T.doeMee(p, m(T.DOEL, kaal(wie)), s, m).ok);
    oudAntwoord(p, 'dirk', [5, null]); oudAntwoord(p, 'bea', [4, 4]);
    p.open = open;
    return { p, stand: { scholen: { S1: { peilingen: [p] } } } };
  };
  for (const open of [true, false]) {
    const { p, stand } = opzet(open);
    assert.equal(T.nodig(stand), true);
    T.zetOm(stand, merk);
    assert.deepEqual([p.aantal, p.telling, p.antwoorden], [3, [[1, 1, 0, 0, 1], [1, 1, 0, 0, 0]], []]);
    assert.deepEqual(p.merken, open ? ['bea', 'cor', 'dirk'].map(w => merk(T.DOEL, kaal(w))) : []);
    assert.equal(T.nodig(stand), false, 'een tweede start vindt niets meer');
  }
  // de vorige versie sluit zonder de merken weg te doen
  const dicht = { id: 'y', stellingen: ['a'], open: true, ...T.nieuw(['a']) };
  T.doeMee(dicht, merk(T.DOEL, kaal('bea')), [3], merk);
  dicht.open = false;
  const stand = { scholen: { S1: { peilingen: [dicht] } } };
  T.zetOm(stand, merk);
  assert.deepEqual([dicht.merken, dicht.aantal, T.nodig(stand)], [[], 1, false]);
  // zonder sleutel verandert er niets, en met een andere sleutel gaat er geen mogelijk tweede antwoord in
  const { p, stand: s2 } = opzet(true), voor = JSON.stringify(p);
  assert.throws(() => T.zetOm(s2, () => null), /zonder sleutel/);
  assert.equal(JSON.stringify(p), voor);
  T.zetOm(s2, merkMet('de volgende sleutel'));
  assert.deepEqual([p.aantal, p.merken.length, p.antwoorden, T.nodig(s2)], [2, 2, [], false]);
});

test('zonder sleutel gaat er geen antwoord in, en na een sleutelwissel geen tweede', () => {
  const p = { id: 'x', stellingen: ['a'], open: true, ...T.nieuw(['a']) };
  const stempel = (m, wie) => m(T.DOEL, 'binnenste hash van ' + wie);
  assert.equal(T.doeMee(p, null, [3], () => null).status, 503);
  assert.deepEqual([p.aantal, p.merken], [0, []], 'geweigerd is ook niet half geteld');
  assert.equal(T.doeMee(p, stempel(merk, 'bea'), [3], merk).ok, true);
  const wissel = merkMet('de volgende sleutel');
  assert.equal(T.doeMee(p, stempel(wissel, 'bea'), [5], wissel).status, 409);
  assert.equal(p.aantal, 1);
  // en oude merken gaan zonder sleutel niet kaal door: de start faalt
  const oud = { scholen: { S1: { peilingen: [{ stellingen: ['a'], open: true, merken: ['m'], antwoorden: [{ scores: [3] }] }] } } };
  const voor = JSON.stringify(oud);
  assert.throws(() => T.zetOm(oud, () => null), /zonder sleutel/);
  assert.equal(JSON.stringify(oud), voor, 'en er is niets half omgezet');
});

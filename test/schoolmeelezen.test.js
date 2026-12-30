/* RTG School: een collega leest een lesmodule mee.

   - niemand keurt zijn eigen les goed, ook niet met een andere klas ernaast;
   - een oordeel hoort bij de tekst die gelezen is, en vervalt bij een wijziging;
   - verplicht de school het, dan komt er zonder akkoord niets bij de klas,
     en blijft wat al zichtbaar was gewoon staan;
   - een andere school en een niet goedgekeurde collega komen er niet bij;
   - dezelfde oproep twee keer verandert een keer iets.
   Draai los: node --test test/schoolmeelezen.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { startServer, stop } = require('./helper');

let srv, sch, vreemd, juf, meester, wachter, buiten, klas;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-meelezen-'));
const post = (pad, body, tok) => fetch(srv.base + pad, { method: 'POST',
  headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body || {}) })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const F = '/api/foundation/school/';
const VRAAG = '/api/foundation/school/module/meelees-vraag', LIJST = '/api/foundation/school/module/meelees-lijst', OORDEEL = '/api/foundation/school/module/meelees-oordeel', KEUZE = '/api/foundation/school/directie/meelezen';
const kl = (pad, body) => post(pad[0] === '/' ? pad : F + pad, Object.assign({ klasCode: klas.code, personeelToken: juf.personeelToken }, body));
const als = (wie, s, pad, body) => post(pad[0] === '/' ? pad : F + pad, Object.assign({ schoolCode: s.schoolCode, personeelToken: wie.personeelToken }, body));
const directie = (verplicht) => post(KEUZE, { schoolCode: sch.schoolCode, beheerToken: sch.beheerToken, verplicht });
const stukken = (tekst) => [{ soort: 'uitleg', titel: 'Lees dit', tekst }];

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  const kantoor = (await post('/api/office/login', { code: 'RTG-OFFICE' })).body.token;
  const school = async (naam) => {
    const s = (await post(F + 'school/maak', { naam, plaats: 'Zwolle' })).body;
    await post('/api/office/school/decide', { code: s.schoolCode, action: 'goedkeuren' }, kantoor);
    return s;
  };
  const mens = async (s, naam, akkoord = true) => {
    const p = (await post(F + 'personeel/aanmeld', { schoolCode: s.schoolCode, naam, rol: 'leraar' })).body;
    if (akkoord) await post(F + 'personeel/besluit', { schoolCode: s.schoolCode, beheerToken: s.beheerToken, personeelId: p.personeelId, akkoord: true });
    return p;
  };
  sch = await school('De Linde'); vreemd = await school('De Eik');
  juf = await mens(sch, 'Juf Noor'); meester = await mens(sch, 'Meester Sam'); wachter = await mens(sch, 'Nieuw', false);
  buiten = await mens(vreemd, 'Juf Ver');
  klas = (await post(F + 'leraar/klas/maak', { schoolCode: sch.schoolCode, personeelToken: juf.personeelToken, naam: '3A', trap: 'po', fase: 'po-g3' })).body;
  assert.ok(klas.code, JSON.stringify(klas));
});
test.after(() => { stop(srv && srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

const maak = async (titel, extra) => { const r = await kl('module/maak', Object.assign({ titel, stukken: stukken('Eerste tekst.') }, extra)); assert.equal(r.status, 200, r.body.error); return r.body.module; };
const stand = async (id) => (await kl('module/lijst')).body.modules.find(m => m.id === id).meelees;
const teLezen = async (id) => (await als(meester, sch, LIJST)).body.modules.find(m => m.moduleId === id);
const oordeel = (wie, s, m, extra) => als(wie, s, OORDEEL, Object.assign({ klasCode: klas.code, moduleId: m.moduleId || m.id, merk: m.merk, akkoord: true }, extra));

test('een collega leest mee, en het oordeel geldt voor de tekst die hij las', async () => {
  const m = await maak('Breuken');
  assert.equal(await stand(m.id), null);
  assert.equal(await teLezen(m.id), undefined, 'een concept waar niets om gevraagd is, blijft van de leraar');
  assert.equal((await kl(VRAAG, { moduleId: m.id })).body.meelees.stand, 'gevraagd');
  assert.equal((await kl(VRAAG, { moduleId: m.id })).body.ongewijzigd, true, 'twee keer vragen is een vraag');

  const l = await teLezen(m.id);
  assert.deepEqual([l.klas, l.gevraagdDoor, l.stukken[0].tekst], ['3A', 'Juf Noor', 'Eerste tekst.']);
  assert.match((await oordeel(meester, sch, l, { akkoord: false })).body.error, /beter kan/);
  assert.equal((await oordeel(meester, sch, l, { akkoord: 'ja' })).status, 400);
  assert.equal((await oordeel(meester, sch, l, { opmerking: 'Mooi.' })).status, 200);
  const eerste = await stand(m.id);
  assert.equal((await oordeel(meester, sch, l, { opmerking: 'Mooi.' })).status, 200);
  const s = await stand(m.id);
  assert.deepEqual(s, eerste, 'hetzelfde oordeel nog eens verandert niets, ook de tijd niet');
  assert.deepEqual([s.stand, s.naam, s.opmerking], ['akkoord', 'Meester Sam', 'Mooi.']);
  assert.equal(await teLezen(m.id), undefined);

  // heen naar een andere tekst en terug: hetzelfde oordeel is dan weer nieuw
  const zet = (tekst) => kl('module/zet', { moduleId: m.id, titel: 'Breuken', stukken: stukken(tekst) });
  await zet('Heen.'); await kl(VRAAG, { moduleId: m.id }); await zet('Eerste tekst.');
  assert.equal((await stand(m.id)).stand, 'gevraagd');
  await oordeel(meester, sch, await teLezen(m.id), { opmerking: 'Mooi.' });
  assert.equal((await stand(m.id)).stand, 'akkoord');

  // een dag vooruit zetten verandert de les niet, een andere tekst wel
  await kl('module/zet', { moduleId: m.id, titel: 'Breuken', vanaf: '2099-01-01', stukken: stukken('Eerste tekst.') });
  assert.equal((await stand(m.id)).stand, 'akkoord');
  await kl('module/zet', { moduleId: m.id, titel: 'Breuken', stukken: stukken('Andere tekst.') });
  assert.equal((await stand(m.id)).stand, 'verouderd');
  assert.equal((await kl(VRAAG, { moduleId: m.id })).body.meelees.stand, 'gevraagd', 'opnieuw vragen kan');
  assert.equal((await oordeel(meester, sch, l)).status, 409, 'het merk van de oude tekst telt niet meer');
});

test('eigen werk, een andere school en een niet goedgekeurde collega: nee', async () => {
  const m = await maak('Klokkijken');
  await kl(VRAAG, { moduleId: m.id });
  const l = await teLezen(m.id);
  assert.equal((await als(juf, sch, LIJST)).body.modules.length, 0, 'eigen lessen staan er niet tussen');
  assert.equal((await oordeel(juf, sch, l)).status, 403);
  assert.equal((await als(wachter, sch, LIJST)).status, 403);
  assert.equal((await oordeel(wachter, sch, l)).status, 403);
  assert.deepEqual((await als(buiten, vreemd, LIJST)).body.modules, []);
  assert.equal((await oordeel(buiten, vreemd, l)).status, 404);
  assert.equal((await als(buiten, sch, LIJST)).status, 403);
  assert.equal((await stand(m.id)).stand, 'gevraagd');
});

test('verplicht: zonder akkoord ziet de klas niets nieuws, en wat er stond blijft staan', async () => {
  const oud = await maak('Al open', { zichtbaar: true });
  assert.equal((await post(KEUZE, { schoolCode: sch.schoolCode, beheerToken: 'fout', verplicht: true })).status, 403);
  assert.equal((await directie('ja')).status, 400);
  assert.equal((await directie(true)).body.verplicht, true);
  assert.equal((await directie(true)).body.ongewijzigd, true);
  const zet = (m, tekst, zichtbaar = true) => kl('module/zet', { moduleId: m.id, titel: m.titel, zichtbaar, stukken: stukken(tekst) });
  assert.equal((await zet(oud, 'Eerste tekst.')).status, 200, 'ongewijzigd en al open mag blijven');
  assert.match((await zet(oud, 'Stiekem anders.')).body.error, /collega meelezen/);
  assert.equal((await kl('module/maak', { titel: 'Meteen open', zichtbaar: true, stukken: stukken('x') })).status, 400);

  const m = await maak('Nieuw');
  assert.equal((await zet(m, 'Eerste tekst.')).status, 400);
  await kl(VRAAG, { moduleId: m.id });
  await oordeel(meester, sch, await teLezen(m.id), { akkoord: false, opmerking: 'Een voorbeeld erbij.' });
  assert.equal((await stand(m.id)).stand, 'aanpassen');
  assert.equal((await zet(m, 'Eerste tekst.')).status, 400, 'een afkeuring opent niets');
  assert.equal((await zet(m, 'Met voorbeeld.', false)).status, 200);
  await kl(VRAAG, { moduleId: m.id });
  await oordeel(meester, sch, await teLezen(m.id));
  assert.equal((await zet(m, 'Toch iets anders.')).status, 400, 'akkoord op andere tekst is geen akkoord');
  const open = await zet(m, 'Met voorbeeld.');
  assert.equal(open.status, 200, open.body.error);
  assert.equal(open.body.module.meelees, undefined, 'het nummer van de collega gaat niet mee');
  assert.equal((await directie(false)).body.verplicht, false);
  assert.equal((await zet(oud, 'Nu mag het weer.')).status, 200);
});

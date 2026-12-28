/* RTG School: het leerplan nagekeken (kern/leerplan.js).

   De eis van de opdracht was: ontbrekende leerdoelen AANTOONBAAR herkennen, en
   een kenniswijziging herleiden naar elke geraakte activiteit. Daarom wordt hier
   telkens een doel weggehaald of verplaatst en moet precies dat doel opduiken.
   Draai los: node --test test/schoolleerplan.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { startServer, stop } = require('./helper');
const { keur, raakt, jaarlijst } = require('../server/kern/leerplan');
const { DOELEN } = require('../server/kern/leerstof');

const JAAR = jaarlijst('po-g3');
const les = (id, doelen, zichtbaar = true) => ({ id, titel: 'Les ' + id, zichtbaar, stukken: doelen.map(ref => ({ soort: 'doel', ref })) });
const ids = (rij) => rij.map(x => x.id).sort();
// een doel uit dit jaar dat voorkennis uit hetzelfde jaar heeft
const LATER = JAAR.find(id => (DOELEN[id].vereist || []).some(v => JAAR.includes(v)));
const EERDER = DOELEN[LATER].vereist.find(v => JAAR.includes(v));

test('haal een willekeurig doel weg en precies dat doel ontbreekt', () => {
  for (const weg of JAAR) {
    const uit = keur({ fase: 'po-g3', modules: [les('a', JAAR.filter(x => x !== weg))] });
    assert.deepEqual(ids(uit.ontbreekt), [weg]);
  }
  assert.deepEqual(keur({ fase: 'po-g3', modules: [les('a', JAAR)] }).ontbreekt, []);
  assert.equal(keur({ fase: 'po-g3' }).ontbreekt.length, JAAR.length, 'een lege klas dekt niets');
});

test('een concept telt niet mee, en een les is nog geen toets', () => {
  assert.ok(ids(keur({ fase: 'po-g3', modules: [les('a', [LATER], false)] }).ontbreekt).includes(LATER));
  const k = { fase: 'po-g3', modules: [les('a', [LATER, EERDER])], toetsen: [{ id: 't', naam: 'SO', doelen: [LATER] }] };
  assert.deepEqual(ids(keur(k).nietGetoetst), [EERDER]);
});

test('een einddoel vraagt zijn hele voorkennis; een eerder jaar is verondersteld en niet vergeten', () => {
  const uit = keur({ fase: 'po-g3' }, [LATER]);
  assert.ok(ids(uit.ontbreekt).includes(EERDER));
  assert.deepEqual(uit.ontbreekt.find(x => x.id === EERDER).nodigVoor, [DOELEN[LATER].naam]);
  assert.ok(uit.voorkennis.every(x => !JAAR.includes(x.id)));
  assert.ok(uit.voorkennis.length > 0);
});

test('een les voor zijn voorkennis valt op, in de goede volgorde niet', () => {
  const fout = keur({ fase: 'po-g3', modules: [les('a', [LATER]), les('b', [EERDER])] }).volgorde;
  assert.deepEqual(fout.map(f => [f.doel.id, f.voorkennis.id]), [[LATER, EERDER]]);
  assert.deepEqual(keur({ fase: 'po-g3', modules: [les('a', [EERDER]), les('b', [LATER])] }).volgorde, []);
});

test('een wijziging raakt wat erover gaat en wat erop voortbouwt, en niets anders', () => {
  const los = JAAR.find(id => id !== EERDER && !raakt({}, EERDER).bouwtVoort.some(x => x.id === id));
  const k = { modules: [les('direct', [EERDER], false), les('los', [los])], opdrachten: [{ id: 'o', titel: 'Werk', doel: LATER }],
    toetsen: [{ id: 't', naam: 'SO', doelen: [los] }] };
  const uit = raakt(k, EERDER);
  assert.deepEqual(uit.stukken.map(s => [s.id, s.concept]), [['direct', true], ['o', false]]);
  assert.match(uit.stukken[1].waarom, /bouwt erop voort/);
});

test('zonder leerlijn of met een onbekend doel komt er een weigering en geen leeg "alles goed"', () => {
  assert.ok(keur({ fase: 'leven' }).error); assert.ok(keur({}).error); assert.ok(keur({ fase: '__proto__' }).error);
  assert.ok(keur({ fase: 'po-g3' }, ['bestaat.niet']).error); assert.ok(raakt({}, 'constructor').error);
});

test('via de echte routes: alleen de leraar, geen leerling in het antwoord, en lezen wijzigt niets', async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-leerplan-'));
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  try {
    const post = (pad, body, tok) => fetch(srv.base + pad, { method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body) })
      .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
    const f = (pad, body) => post(pad, body);
    const sch = (await f('/api/foundation/school/school/maak', { naam: 'De Linde', plaats: 'Zwolle' })).body;
    const kantoor = (await post('/api/office/login', { code: 'RTG-OFFICE' })).body.token;
    await post('/api/office/school/decide', { code: sch.schoolCode, action: 'goedkeuren' }, kantoor);
    const juf = (await f('/api/foundation/school/personeel/aanmeld', { schoolCode: sch.schoolCode, naam: 'Juf Noor', rol: 'leraar' })).body;
    await f('/api/foundation/school/personeel/besluit', { schoolCode: sch.schoolCode, beheerToken: sch.beheerToken, personeelId: juf.personeelId, akkoord: true });
    const klas = (await f('/api/foundation/school/leraar/klas/maak', { schoolCode: sch.schoolCode, personeelToken: juf.personeelToken, naam: '3A', trap: 'po', fase: 'po-g3' })).body;
    const wie = { klasCode: klas.code, personeelToken: juf.personeelToken };
    await f('/api/foundation/school/module/maak', Object.assign({ titel: 'Les 1', zichtbaar: true, stukken: [{ soort: 'doel', ref: EERDER }] }, wie));

    const een = await f('/api/foundation/school/leerplan/keur', wie), twee = await f('/api/foundation/school/leerplan/keur', wie);
    assert.equal(een.status, 200); assert.deepEqual(een.body, twee.body);
    assert.deepEqual(ids(een.body.ontbreekt), JAAR.filter(x => x !== EERDER).sort());
    assert.match(een.body.uitleg, /niet tegen de wettelijke kerndoelen/);
    assert.equal((await f('/api/foundation/school/leerplan/raakt', Object.assign({ doel: EERDER }, wie))).body.stukken.length, 1);
    assert.equal((await f('/api/foundation/school/leerplan/raakt', Object.assign({ doel: 'x' }, wie))).status, 404);
    for (const pad of ['/api/foundation/school/leerplan/keur', '/api/foundation/school/leerplan/raakt'])
      assert.equal((await f(pad, { klasCode: klas.code, personeelToken: 'fout', doel: EERDER })).status, 403);
  } finally { stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); }
});

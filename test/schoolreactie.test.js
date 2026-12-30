/* RTG School: reageren bij een opdracht.
   Wat hier hard wordt gemaakt:
   - uit is de beginstand, en bij anoniem beoordelen kan het niet aan;
   - niemand in de klas ziet een reactie voordat de leraar hem doorlaat;
   - tegengehouden blijft voor de leraar staan, ook als het kind hem weg wil;
   - een ouder ziet alleen de reacties van het eigen kind;
   - een ander gezin, een andere leerling en een fout token komen er niet bij.
   Draai los: node --test test/schoolreactie.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { startServer, stop } = require('./helper');
let srv, juf, mila, daan, ouder, opdrachtId;
const PAD = { lijst: '/api/foundation/school/opdracht/reacties', zet: '/api/foundation/school/opdracht/reacties-zet',
  besluit: '/api/foundation/school/opdracht/reactie-besluit', stuur: '/api/foundation/school/opdracht/reactie', terug: '/api/foundation/school/opdracht/reactie-terug' };
const post = (pad, body, tok) => fetch(srv.base + pad, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body || {}) })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const G = (pad, wie, body) => post('/api/foundation/' + pad, Object.assign({}, wie, body));
const R = (naam, wie, body) => post(PAD[naam], Object.assign({ opdrachtId }, wie, body));
const ziet = async (wie, extra) => (await G('school/opdracht/mijn', wie, extra)).body.opdrachten.find(o => o.id === opdrachtId).reacties;
const teller = async () => (await R('lijst', juf)).body.opdrachten.find(o => o.id === opdrachtId).reacties;

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1' } });
  const sch = (await G('school/school/maak', {}, { naam: 'De Linde', plaats: 'Zwolle' })).body;
  const kantoor = (await post('/api/office/login', { code: 'RTG-OFFICE' })).body.token;
  await post('/api/office/school/decide', { code: sch.schoolCode, action: 'goedkeuren' }, kantoor);
  const p = (await G('school/personeel/aanmeld', {}, { schoolCode: sch.schoolCode, naam: 'Juf Noor', rol: 'leraar' })).body;
  await G('school/personeel/besluit', {}, { schoolCode: sch.schoolCode, beheerToken: sch.beheerToken, personeelId: p.personeelId, akkoord: true });
  const klas = (await G('school/leraar/klas/maak', {}, { schoolCode: sch.schoolCode, personeelToken: p.personeelToken, naam: '3A' })).body;
  juf = { klasCode: klas.code, personeelToken: p.personeelToken };
  const kind = async (naam) => {
    const g = (await G('gezin/maak', {}, { gezinsnaam: 'Fam ' + naam, naam: 'Ouder', pin: '1234' })).body;
    const k = (await G('gezin/profiel/maak', {}, { code: g.code, token: g.token, naam, rol: 'kind', groep: 'kind' })).body.profiel;
    const token = (await G('gezin/profiel/kies', {}, { gezinscode: g.gezinscode, profielId: k.id })).body.token;
    const als = { code: g.code, token, klasCode: klas.code };
    await G('school/koppel', als);
    return { als, ouder: { code: g.code, token: g.token, klasCode: klas.code, profielId: k.id } };
  };
  const a = await kind('Mila'), b = await kind('Daan');
  mila = a.als; ouder = a.ouder; daan = b.als;
  opdrachtId = (await G('school/opdracht/maak', juf, { titel: 'De haven', uitleg: 'Schrijf.' })).body.opdracht.id;
});
test.after(() => { if (srv) return stop(srv.child); });

test('uit is de beginstand; bij anoniem beoordelen kan het niet aan', async () => {
  assert.equal(await ziet(mila), null);
  assert.equal((await R('stuur', mila, { tekst: 'Hoi' })).status, 409);
  const anoniem = (await G('school/opdracht/maak', juf, { titel: 'Anoniem', anoniem: true })).body.opdracht.id;
  const nee = await R('zet', juf, { opdrachtId: anoniem, aan: true });
  assert.equal(nee.status, 400); assert.match(nee.body.error, /anoniem/);
  assert.equal((await R('zet', { klasCode: juf.klasCode, personeelToken: 'fout' }, { aan: true })).status, 403);
  for (let i = 0; i < 2; i++) assert.equal((await R('zet', juf, { aan: true })).body.aan, true);
  assert.deepEqual(await ziet(mila), { open: true, mijn: [], klas: [] });
});

test('de klas ziet een reactie pas als de leraar hem doorlaat', async () => {
  assert.equal((await R('stuur', mila, { tekst: '  ' })).status, 400);
  assert.equal((await R('stuur', mila, { tekst: 'x'.repeat(501) })).status, 400);
  assert.match((await R('stuur', mila, { tekst: 'Ik woon bij de haven.' })).body.uitleg, /leraar leest het eerst/);
  assert.equal((await R('stuur', mila, { tekst: 'Ik woon bij de haven.' })).body.ongewijzigd, true);
  assert.equal((await teller()).length, 1);
  assert.deepEqual((await ziet(daan)).klas, []);
  const r = (await teller())[0];
  assert.deepEqual([r.van, r.stand], ['Mila', 'wacht']);
  assert.equal((await R('besluit', juf, { reactieId: r.id, besluit: 'misschien' })).status, 400);
  assert.equal((await R('besluit', { klasCode: juf.klasCode, personeelToken: 'fout' }, { reactieId: r.id, besluit: 'door' })).status, 403);
  for (let i = 0; i < 2; i++) assert.equal((await R('besluit', juf, { reactieId: r.id, besluit: 'door' })).body.stand, 'door');
  assert.deepEqual((await ziet(daan)).klas, [{ van: 'Mila', tekst: 'Ik woon bij de haven.' }]);
  // een ander kind haalt hem niet weg
  await R('terug', daan, { reactieId: r.id });
  assert.equal((await teller()).length, 1);
  // de leraar kan er later op terugkomen
  await R('besluit', juf, { reactieId: r.id, besluit: 'weg', uitleg: 'Noem geen adres.' });
  assert.deepEqual((await ziet(daan)).klas, []);
  assert.deepEqual((await ziet(mila)).mijn.map(x => [x.stand, x.uitleg]), [['weg', 'Noem geen adres.']]);
  assert.equal((await R('terug', mila, { reactieId: r.id })).status, 409, 'tegengehouden blijft voor de leraar staan');
  assert.equal((await teller()).length, 1);
});

test('een ouder ziet het eigen kind en geen ander, en schrijft zelf niet', async () => {
  await R('stuur', daan, { tekst: 'Mijn opa was visser.' });
  const r = (await teller()).find(x => x.van === 'Daan');
  await R('besluit', juf, { reactieId: r.id, besluit: 'door' });
  assert.equal((await ziet(mila)).klas.length, 1);
  const o = await ziet(ouder);
  assert.deepEqual(o.klas, []); assert.equal(o.mijn.length, 1);
  assert.equal((await R('stuur', ouder, { tekst: 'Namens Mila' })).status, 403);
  // terugnemen haalt hem echt weg, en een tweede keer verandert niets
  assert.equal((await R('terug', daan, { reactieId: r.id })).status, 200);
  assert.equal((await R('terug', daan, { reactieId: r.id })).body.ongewijzigd, true);
  assert.deepEqual((await ziet(mila)).klas, []);
  assert.ok(!(await teller()).some(x => x.id === r.id));
});

test('grenzen: hooguit tien per kind, gesloten is dicht, en uit is weg voor de klas', async () => {
  for (let i = 0; i < 10; i++) assert.equal((await R('stuur', daan, { tekst: 'Reactie ' + i })).status, 200);
  assert.equal((await R('stuur', daan, { tekst: 'Reactie 11' })).status, 409);
  assert.equal((await ziet(daan)).open, false);
  await R('zet', juf, { aan: false });
  assert.equal(await ziet(daan), null);
  assert.equal((await teller()).length, 11, 'de leraar houdt ze');
  await R('zet', juf, { aan: true });
  await G('school/opdracht/sluit', juf, { opdrachtId });
  assert.equal((await R('stuur', mila, { tekst: 'Nog iets' })).status, 409);
});

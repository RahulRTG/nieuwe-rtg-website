/* EEN REGEL IN HET HANDELINGSSPOOR KOST GEEN KOPIE VAN HET HELE SPOOR MEER (server/db/aanhang.js, server/pg/spoorstand.js).

   Wat er staat moet hetzelfde blijven als voorheen: elke geslaagde handeling precies een regel, een hele keten, niets bij
   een weigering, en een vroege vastlegging met haar eigen regel erbij. Echte HTTP-server en echte opslaglaag; alleen de
   databaseverbinding is nagespeeld (./lib/verzoekdeur.js). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const keten = require('../server/lib/keten');
const { opzet, save, state, context } = require('./lib/verzoekdeur');
const maakSpoor = require('../server/lib/handelingsspoor');
const verzoekspoor = require('../server/db/verzoekspoor');

const eerste = () => { const l = []; for (let i = 0; i < 3; i++) keten.noteerIn(l, { at: 'toen', wie: 'user-0', pad: '/oud', status: 200, nummer: i }, 50000); return l; };

async function wereld(t, handler, basis = {}) {
  const gezien = { vakken: [] };
  const w = await opzet(t, { handelingLog: eerste(), dingen: { a: 1 }, ...basis }, (app, stap, o) => {
    gezien.ander = o.ander;
    const spoor = maakSpoor({ db: state.db, save, sleutel: null });
    verzoekspoor.haakRegel(spoor.regelVoorVroegeCommit);
    app.use((req, res, door) => { req.id = 'v-' + (req.body.nr || 0); door(); });
    app.use(spoor.middleware);
    app.use((req, res, door) => { const ctx = context.huidige(); context.haakNaCommit(() => gezien.vakken.push(ctx.vakken.has('handelingLog'))); if (!req.body.kaal) state.db.data.dingen; door(); });
    app.post('/api/doe', (req, res) => handler(req, res, { spoor, stap }));
  });
  t.after(() => verzoekspoor.haakRegel(null));
  return Object.assign(w, { gezien, log: () => w.bewaard('handelingLog') });
}
const heel = (l) => { const o = keten.verifieer(l); assert.equal(o.ok, true, JSON.stringify(o)); assert.equal(o.zonderKeten, 0); };

test('twaalf handelingen tegelijk: elk een regel, een hele keten, en geen enkel verzoek kopieerde het spoor', async (t) => {
  const w = await wereld(t, (req, res) => { state.db.data.dingen['k' + req.body.nr] = 1; save(); res.json({ ok: true }); });
  w.motor.traag = 5;
  const uit = await Promise.all(Array.from({ length: 12 }, (_, i) => w.post('/api/doe', { nr: i + 1 })));
  assert.deepEqual(uit.map((r) => r.status), Array(12).fill(200));
  const l = w.log(); heel(l);
  assert.equal(l.length, 15);
  assert.deepEqual(l.slice(0, 12).map((r) => r.verzoek).sort(), Array.from({ length: 12 }, (_, i) => 'v-' + (i + 1)).sort());
  assert.deepEqual(l.map((r) => r.nr), Array.from({ length: 15 }, (_, i) => 15 - i));
  assert.deepEqual(w.gezien.vakken, Array(12).fill(false), 'geen kopie van het spoor in het verzoek');
  assert.equal(JSON.stringify(w.data().handelingLog), JSON.stringify(l), 'het geheugen van de server is wat er vastligt');
});

test('een weigering laat niets na, en een handeling zonder andere wijziging wel haar regel', async (t) => {
  const w = await wereld(t, (req, res) => (req.body.nr === 1 ? res.status(409).json({ error: 'nee' }) : res.json({ ok: true })));
  assert.equal((await w.post('/api/doe', { nr: 1 })).status, 409);
  assert.equal(w.log().length, 3);
  assert.equal((await w.post('/api/doe', { nr: 2 })).status, 200);
  assert.deepEqual(w.log().map((r) => r.verzoek), ['v-2', undefined, undefined, undefined]); heel(w.log());
});

test('wie het spoor in hetzelfde verzoek leest of zelf beschrijft, ziet zijn eigen regel, in volgorde', async (t) => {
  let gelezen;
  const w = await wereld(t, (req, res, { spoor }) => {
    const regel = (wat) => ({ wie: 'user-9', methode: 'POST', pad: '/x', status: 0, stand: wat, verzoek: req.id });
    spoor.noteer(regel('een')); spoor.noteer(regel('twee')); save();
    gelezen = spoor.lijst({ max: 3 });
    if (req.body.nr === 2) keten.noteerIn(state.db.data.handelingLog, { at: 'nu', wie: 'zelf' }, 50000);
    spoor.noteer(regel('drie'));
    assert.equal(spoor.lijst({ max: 1 }).regels[0].stand, 'drie', 'ook na het lezen ziet het verzoek zijn volgende regel');
    res.json({ ok: true });
  });
  assert.equal((await w.post('/api/doe', { nr: 1 })).status, 200);
  assert.deepEqual(gelezen.regels.slice(0, 2).map((r) => r.stand), ['twee', 'een']);
  assert.equal(gelezen.keten.ok, true);
  assert.deepEqual(w.log().slice(0, 4).map((r) => r.stand), [undefined, 'drie', 'twee', 'een']); heel(w.log());
  assert.equal((await w.post('/api/doe', { nr: 2 })).status, 200);
  assert.deepEqual(w.log().slice(0, 5).map((r) => r.stand || r.wie), ['anoniem', 'drie', 'zelf', 'twee', 'een']); heel(w.log());
});

test('een vroege vastlegging neemt de wachtende regels en haar eigen regel mee, ook als het verzoek daarna weigert', async (t) => {
  const w = await wereld(t, async (req, res, { spoor, stap }) => {
    spoor.noteer({ wie: 'user-9', methode: 'POST', pad: '/x', status: 0, stand: 'toegestaan', verzoek: req.id }); save();
    await stap('dingen', (d) => { d['v' + req.body.nr] = 1; });
    if (req.body.nr === 1) return res.status(409).json({ error: 'nee' });
    return res.json({ ok: true });
  });
  assert.equal((await w.post('/api/doe', { nr: 1 })).status, 409);
  assert.equal(w.bewaard('dingen').v1, 1);
  assert.deepEqual(w.log().map((r) => r.stand), ['vastgelegd', 'toegestaan', undefined, undefined, undefined]); heel(w.log());
  assert.equal((await w.post('/api/doe', { nr: 2 })).status, 200);
  assert.deepEqual(w.log().slice(0, 3).map((r) => r.stand), [undefined, 'vastgelegd', 'toegestaan'], 'niets dubbel'); heel(w.log());
  assert.deepEqual(w.gezien.vakken, [false], 'ook hier geen kopie van het spoor');
});

test('faalt de vroege vastlegging, dan staat er niets en blijft de wachtende regel van het verzoek', async (t) => {
  const w = await wereld(t, async (req, res, { spoor, stap }) => {
    spoor.noteer({ wie: 'user-9', methode: 'POST', pad: '/x', status: 0, stand: 'toegestaan', verzoek: req.id }); save();
    await stap('dingen', () => { throw new Error('nee'); }).catch(() => {});
    res.json({ ok: true });
  });
  assert.equal((await w.post('/api/doe', { nr: 1 })).status, 200);
  assert.deepEqual(w.log().map((r) => r.stand), [undefined, 'toegestaan', undefined, undefined, undefined]); heel(w.log());
});

test('botst een verzoek en loopt het nog een keer, dan staat er een regel', async (t) => {
  const w = await wereld(t, async (req, res) => {
    const was = state.db.data.dingen.a; await new Promise((r) => setImmediate(r));
    state.db.data.dingen.a = was + 1; state.db.data.dingen['door' + req.body.nr] = was; save(); res.json({ ok: true });
  });
  w.motor.traag = 5;
  const uit = await Promise.all([1, 2, 3].map((nr) => w.post('/api/doe', { nr })));
  const goed = uit.map((r, i) => (r.status === 200 ? 'v-' + (i + 1) : null)).filter(Boolean).sort();
  assert.ok(goed.length >= 1);
  assert.deepEqual(w.log().slice(0, -3).map((r) => r.verzoek).sort(), goed, 'precies een regel per geslaagde handeling'); heel(w.log());
});

test('een spoor dat in de database is vervalst: de handeling gaat niet door en er komt niets bij', async (t) => {
  const kapot = eerste(); kapot[1].wie = 'iemand anders';
  const w = await wereld(t, (req, res) => { state.db.data.dingen.b = 2; save(); res.json({ ok: true }); }, { handelingLog: kapot });
  assert.notEqual((await w.post('/api/doe', { nr: 1 })).status, 200);
  assert.equal(w.log().length, 3); assert.equal(w.bewaard('dingen').b, undefined);
});

test('raakte het verzoek de gegevens nog niet aan voor zijn eerste regel, dan kost die ook geen kopie', async (t) => {
  const w = await wereld(t, (req, res) => res.json({ ok: true }));
  assert.equal((await w.post('/api/doe', { nr: 1, kaal: true })).status, 200);
  assert.deepEqual(w.gezien.vakken, [false]); assert.equal(w.log().length, 4); heel(w.log());
});

test('wat een andere server erbij schreef wordt ingelezen zonder de bekende regels opnieuw te maken', async (t) => {
  const w = await wereld(t, (req, res) => res.json({ ok: true }));
  assert.equal((await w.post('/api/doe', { nr: 1 })).status, 200);
  const voor = w.data().handelingLog.slice();
  w.gezien.ander('handelingLog', (l) => keten.noteerIn(l, { at: 'nu', wie: 'andere server' }, 50000));
  await w.motor.haalNieuwer(w.data());
  const na = w.data().handelingLog;
  assert.equal(na[0].wie, 'andere server'); assert.equal(JSON.stringify(na), JSON.stringify(w.log()));
  assert.equal(voor.length, 4);
  voor.forEach((rij, i) => assert.equal(na[i + 1] === rij, true, 'regel ' + i + ' is hetzelfde object gebleven'));
  assert.equal((await w.post('/api/doe', { nr: 2 })).status, 200);
  assert.deepEqual(w.log().slice(0, 3).map((r) => r.verzoek || r.wie), ['v-2', 'andere server', 'v-1']); heel(w.log());
});

/* --- het API-spoor (opzet/auditspoor.js) gaat dezelfde weg --- */
const { maakAuditspoor } = require('../server/opzet/auditspoor');
const { commandHeel } = require('../server/lib/zegelketen');

async function apiWereld(t, handler) {
  const gezien = { vakken: [] };
  const w = await opzet(t, { handelingLog: eerste(), dingen: { a: 1 }, apiSpoor: { commandJournaal: [], commandJournaalTotaal: 0 } }, (app, stap, o) => {
    const spoor = maakAuditspoor({ db: state.db, save, sessionFor: () => null });
    app.use((req, res, door) => { req.id = 'v-' + req.body.nr; req.session = { key: req.body.wie || 'user-1' }; door(); });
    app.use((req, res, door) => { const ctx = context.huidige(); context.haakNaCommit(() => gezien.vakken.push(ctx.vakken.has('apiSpoor'))); door(); });
    app.use(spoor.middleware());
    app.post('/api/doe', (req, res) => handler(req, res, { spoor, stap, o }));
  });
  return Object.assign(w, { gezien, log: () => w.bewaard('apiSpoor') });
}

test('API-spoor: tien handelingen tegelijk geven elk een regel, een hele keten en een teller die klopt, zonder kopie', async (t) => {
  const w = await apiWereld(t, (req, res) => { state.db.data.dingen['k' + req.body.nr] = 1; save(); res.json({ ok: true }); });
  w.motor.traag = 5;
  const uit = await Promise.all(Array.from({ length: 10 }, (_, i) => w.post('/api/doe', { nr: i + 1 })));
  assert.deepEqual(uit.map((r) => r.status), Array(10).fill(200));
  const l = w.log();
  assert.equal(l.commandJournaalTotaal, 10); assert.equal(commandHeel(l.commandJournaal), true);
  assert.deepEqual(l.commandJournaal.map((r) => r.verzoek).sort(), Array.from({ length: 10 }, (_, i) => 'v-' + (i + 1)).sort());
  assert.deepEqual(w.gezien.vakken, Array(10).fill(false));
  assert.equal(JSON.stringify(w.data().apiSpoor), JSON.stringify(l));
});

test('API-spoor: een wissing in het verzoek zelf gaat de gewone weg: de naam verdwijnt en de keten blijft heel', async (t) => {
  const w = await apiWereld(t, (req, res, { spoor }) => {
    if (!req.body.wis) spoor.journaal.noteer({ actor: 'user-weg', actie: 'vooraf', verzoek: req.id });
    else { spoor.journaal.wisActor('user-weg', 'proef'); assert.equal(spoor.journaal.controleer().heel, true); }
    res.json({ ok: true });
  });
  assert.equal((await w.post('/api/doe', { nr: 1 })).status, 200);
  assert.equal(JSON.stringify(w.log()).includes('user-weg'), true);
  assert.equal((await w.post('/api/doe', { nr: 2, wis: true })).status, 200);
  const l = w.log();
  assert.equal(JSON.stringify(l).includes('user-weg'), false); assert.equal(commandHeel(l.commandJournaal), true);
  assert.equal(l.commandJournaalTotaal, l.commandJournaal.length);
});

test('twee vroege vastleggingen tegelijk in een verzoek nemen dezelfde wachtende regel maar een keer mee', async (t) => {
  const w = await apiWereld(t, async (req, res, { spoor, stap }) => {
    spoor.journaal.noteer({ actor: 'user-1', actie: 'vooraf', verzoek: req.id });
    await Promise.all([1, 2, 3].map((n) => stap('dingen', (d) => { d['s' + n] = 1; })));
    res.json({ ok: true });
  });
  assert.equal((await w.post('/api/doe', { nr: 1 })).status, 200);
  assert.deepEqual(w.log().commandJournaal.map((r) => r.actie), ['vooraf', 'POST /api/doe']);
  assert.deepEqual([1, 2, 3].map((n) => w.bewaard('dingen')['s' + n]), [1, 1, 1]);
  assert.deepEqual(w.gezien.vakken, [false], 'en ook dan geen kopie van het logboek');
});

'use strict';
/* De echte PostgreSQL-verzoekcommit rond de bestaande bijlesmotor. De actor
   is hier een fixture; HTTP-gezinsbevoegdheid wordt afzonderlijk getoetst. */
if (process.env.RTG_BIJLES_PG_WORKER === '1') {
  const pg = require('../server/pg').maakPg({ url: process.env.DATABASE_URL,
    merge3: require('../server/db/merge').merge3, kluis: require('../server/kluis'), log: { warn() {} } });
  process.on('message', async op => {
    try {
      if (op === 'sluit') {
        await pg.sluit(); process.send({ ok: true }, () => process.disconnect()); return;
      }
      await pg.bewerkCollectie({ bijles: 'kaart' }, {}, s => {
        const motor = require('../server/kern/bijles').maakBijles({ winkel: () => s.bijles, save() {} });
        motor.wisGesprek('leerling');
      });
      process.send({ ok: true });
    } catch (e) { process.send({ fout: e.message }); }
  });
  return;
}
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const url = process.env.DATABASE_URL || process.env.PG_URL;
require('./infra').verplicht('pg', !!url, 'Bijles-samenloop vereist PostgreSQL');
test('PostgreSQL laat een wachtend bijlesantwoord geen gewist gesprek herstellen', { timeout: 60000 }, async t => {
  const iso = await require('./lib/living-world-pg-database')(url);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-bijles-pg-'));
  Object.assign(process.env, { DATABASE_URL: iso.url, PG_URL: '', RTG_DATA_DIR: dir,
    NODE_ENV: 'test', RTG_MAGNAAT_TEST: '1', RTG_AI_UIT: '0' });
  const pg = require('../server/pg').maakPg({ url: iso.url, merge3: require('../server/db/merge').merge3,
    kluis: require('../server/kluis'), log: { warn() {} } });
  await pg.schema();
  const context = require('../server/db/verzoekcontext');
  let raw = {}, chain = Promise.resolve(), pauze;
  const db = { writable: true };
  Object.defineProperty(db, 'data', { get: () => context.dataVoor(raw), set: v => { if (!context.zetWortel(v)) raw = v; } });
  const state = { db, getExternCb: () => null, getRuweData: () => raw, setRuweData: v => { raw = v; } };
  const slot = fn => { const r = chain.then(fn, fn); chain = r.catch(() => {}); return r; };
  const grens = require('../server/db/postgres-verzoeken')({ store: 'postgres', db, state, motor: () => pg, slot, basisKlaar: () => true });
  grens.gestart();
  const motor = require('../server/kern/bijles').maakBijles({
    winkel: () => (db.data.bijles ||= {}), save: () => context.noteerSave(), schoon: v => String(v || ''),
    anthropic: { messages: { async create() {
      if (pauze) { const p = pauze; p.binnen.resolve(); await p.vrij.promise; }
      return { content: [{ text: 'SYNTHETISCH-ANTWOORD' }] };
    } } }
  });
  const web = require('../server/web'), app = web();
  app.use(grens.middleware()); app.use(web.json());
  // Synthetische leerlingbron, zoals boven beschreven; geen vervanging van gezinsauth.
  app.use((req, _res, next) => { req.schoolAuthority = () => true; next(); });
  app.use(require('../server/ai-context').contextMiddleware());
  app.post('/vraag', async (req, res) => {
    try { res.json(await motor.vraag({ sleutel: 'leerling', ...req.body })); }
    catch (e) { res.status(e.status || 500).json({ code: e.code || 'bijles-fout' }); }
  });
  app.post('/wis', (_req, res) => { motor.wisGesprek('leerling'); res.json({ ok: true }); });
  app.post('/lees', (_req, res) => res.json(motor.gesprek('leerling')));
  const srv = await new Promise(r => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const post = async (pad, body = {}) => {
    const r = await fetch('http://127.0.0.1:' + srv.address().port + pad, { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };
  const child = require('node:child_process').fork(__filename, [], { env: {
    ...process.env, RTG_BIJLES_PG_WORKER: '1' }, stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
  function call(op) {
    return new Promise((resolve, reject) => {
      const uit = m => { child.off('exit', weg); m.fout ? reject(new Error(m.fout)) : resolve(m); };
      const weg = code => { child.off('message', uit); reject(new Error('Bijles-werkproces gesloten: ' + code)); };
      child.once('message', uit); child.once('exit', weg); child.send(op);
    });
  }
  try {
    for (const leeg of [false, true]) for (const anderProces of [false, true]) await t.test(
      (leeg ? 'lege bron: ' : 'bestaand gesprek: ') + (anderProces ? 'onafhankelijk Node-proces' : 'andere HTTP-aanvraag'), async () => {
      if (leeg) assert.equal((await post('/wis')).status, 200);
      else assert.equal((await post('/vraag', { tekst: 'Eerste vraag', herhaal: 'eerste-vraag' })).status, 200);
      assert.equal((await post('/lees')).body.beurten.length, leeg ? 0 : 2);
      pauze = { binnen: Promise.withResolvers(), vrij: Promise.withResolvers() };
      const oud = post('/vraag', { tekst: 'Vraag tijdens wissen', herhaal: 'late-vraag' });
      await pauze.binnen.promise;
      try {
        if (anderProces) assert.equal((await call('wis')).ok, true);
        else assert.equal((await post('/wis')).status, 200);
      } finally { pauze.vrij.resolve(); pauze = null; }
      const antwoord = await oud;
      assert.equal(antwoord.status, 409, 'oude aanvraag mag geen late uitleg uitleveren');
      assert.equal(antwoord.body.text, undefined);
      assert.deepEqual((await post('/lees')).body.beurten, []);
      const actuele = await pg.bewerkCollectie({ bijles: 'kaart' }, raw, s => s.bijles.leerling);
      assert.deepEqual(actuele.beurten, []);
      assert.equal(actuele.ontvangsten, undefined);
    });
  } finally {
    if (pauze) pauze.vrij.resolve();
    if (child.connected) await call('sluit');
    if (child.exitCode === null) await new Promise(r => child.once('exit', r));
    grens.stop(); await new Promise(r => { srv.close(r); srv.closeAllConnections(); });
    await pg.sluit(); await iso.close(); fs.rmSync(dir, { recursive: true, force: true });
  }
});

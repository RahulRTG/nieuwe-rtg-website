'use strict';
/* Twee afzonderlijke Node-processen met echte PostgreSQL-rijsloten. Dezelfde
   naamlaag als HTTP; geen bewijs voor alle andere platformeigenaren. */
if (process.env.RTG_NAAM_PG_WORKER === '1') {
  const { maakPg } = require('../server/pg');
  const pg = maakPg({ url: process.env.DATABASE_URL, merge3: require('../server/db/merge').merge3,
    kluis: require('../server/kluis'), log: { warn() {} } });
  const db = { data: {}, writable: true }, stap = (k, fn) => pg.bewerkCollectie(k, db.data, fn);
  const namen = require('../server/kern/naamdeling')({ db, bewerkCollectie: stap });
  const ja = { authority: () => true };
  process.on('message', async m => {
    try {
      let uit;
      if (m.op === 'schema') uit = await pg.schema();
      if (m.op === 'zaai') uit = await stap({ naamDelen: 'kaart', connections: 'lijst', blocks: 'lijst', connectionBlocks: 'kaart', toestelregister: 'kaart' }, s => Object.assign(s, m.data));
      if (m.op === 'bereid') uit = await namen.bereid('a', 'a1', 'b', ja);
      if (m.op === 'activeer') uit = await namen.activeer('a', 'a1', m.id, m.envelopes, ja);
      if (m.op === 'intrek') uit = await namen.trekIn('a', m.id, ja);
      if (m.op === 'lees') uit = await namen.lees('b', 'b1', ja);
      if (m.op === 'ruim') uit = await namen.ruimVerlopen();
      if (m.op === 'verloopVoorbereiding') uit = await stap('naamDelen', s => { s[m.id].voorTot = 0; });
      if (m.op === 'bestaat') uit = await stap('naamDelen', s => Object.hasOwn(s, m.id));
      if (m.op === 'toestelIntrek') uit = await stap('toestelregister', s => { s['b|b1'].ingetrokkenOp = 'nu'; });
      if (m.op === 'sluit') { await pg.sluit(); process.send({ nummer: m.nummer, uit: true }, () => process.disconnect()); return; }
      process.send({ nummer: m.nummer, uit });
    } catch (e) { process.send({ nummer: m.nummer, fout: e.message }); }
  });
} else {
  const test = require('node:test'), assert = require('node:assert/strict'), { fork } = require('node:child_process');
  const url = process.env.DATABASE_URL || process.env.PG_URL;
  require('./infra').verplicht('pg', !!url, 'naamdeling vereist PostgreSQL');
  test('naamdeling op twee processen: oude kopie, gelijktijdige intrekking en herhaling blijven gesloten', { timeout: 60000 }, async () => {
    const iso = await require('./lib/living-world-pg-database')(url), workers = [];
    function worker() {
      const p = fork(__filename, [], { env: { ...process.env, DATABASE_URL: iso.url, RTG_NAAM_PG_WORKER: '1' }, stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
      const pending = new Map(); let teller = 0;
      p.stderr.on('data', () => {});
      p.on('message', m => { const r = pending.get(m.nummer); if (!r) return; pending.delete(m.nummer); m.fout ? r.reject(new Error(m.fout)) : r.resolve(m.uit); });
      p.on('exit', code => { for (const r of pending.values()) r.reject(new Error('PG-werkproces gesloten: ' + code)); pending.clear(); });
      const call = (op, body = {}) => new Promise((resolve, reject) => {
        const nummer = ++teller; pending.set(nummer, { resolve, reject });
        p.send({ nummer, op, ...body }, e => { if (e) { pending.delete(nummer); reject(e); } });
      });
      workers.push({ p, call }); return call;
    }
    try {
      const a = worker(), b = worker();
      await a('schema');
      require('../public/shared/naamdeling'); const N = globalThis.RTGNaamdeling;
      const ka = await N.maak('a'), kb = await N.maak('b');
      const data = { naamDelen: {}, connections: [{ a: 'a', b: 'b', status: 'accepted', naamRelatieId: 'contact-1' }], blocks: [], connectionBlocks: {},
        toestelregister: { 'a|a1': { lidKey: 'a', toestelId: 'a1', naamJwk: ka.publieke }, 'b|b1': { lidKey: 'b', toestelId: 'b1', naamJwk: kb.publieke } } };
      await a('zaai', { data });
      async function voorbereiden() {
        const p = await b('bereid'); assert.equal(p.ok, true);
        const o = p.ontvangers[0], e = await N.versleutel(ka, o.sleutel, o.context, 'Naam');
        return { id: p.id, envelopes: { b1: e } };
      }
      const open = await voorbereiden();
      assert.equal((await a('activeer', open)).ok, true, 'geldige naamdeling wordt werkelijk geactiveerd');
      const gelezen = await b('lees');
      assert.equal(gelezen.namen.length, 1);
      const naam = gelezen.namen[0];
      assert.equal(await N.ontsleutel(kb, naam.afzenderSleutel, naam.context, naam.envelop), 'Naam');
      assert.equal((await a('intrek', open)).ok, true);
      assert.deepEqual((await b('lees')).namen, []);
      const oud = await voorbereiden();
      assert.equal((await a('intrek', oud)).ok, true);
      assert.equal((await b('activeer', oud)).status, 403, 'oude lokale kopie kan toestemming niet herstellen');
      const race = await voorbereiden();
      const resultaten = await Promise.all([a('activeer', race), b('intrek', race)]);
      assert.equal(resultaten[1].ok, true);
      assert.deepEqual((await a('lees')).namen, []);
      assert.equal((await b('activeer', race)).status, 403);
      const verlopen = await voorbereiden();
      await a('verloopVoorbereiding', verlopen);
      const opgeruimd = await Promise.all([a('ruim'), b('ruim')]);
      assert.equal(opgeruimd[0] + opgeruimd[1], 1, 'twee vegers verwijderen dezelfde vervallen voorbereiding eenmaal');
      assert.equal(await b('bestaat', verlopen), false, 'de verwijdering staat ook in het andere proces vast');
      assert.equal((await b('activeer', verlopen)).status, 403, 'een eerder klaargezette envelope kan de gewiste deling niet terugbrengen');
      const geldig = await voorbereiden();
      assert.equal((await a('activeer', geldig)).ok, true);
      assert.equal(await b('ruim'), 0);
      assert.equal((await a('lees')).namen.length, 1, 'onderhoud behoudt de geldige nieuwe deling');
      const toestel = await voorbereiden();
      await a('toestelIntrek');
      assert.equal((await b('activeer', toestel)).status, 403);
      assert.equal((await b('lees')).status, 403);
    } finally {
      await Promise.allSettled(workers.map(async w => {
        if (w.p.connected) await w.call('sluit');
        if (w.p.exitCode === null) await new Promise(resolve => w.p.once('exit', resolve));
      }));
      await iso.close();
    }
  });
}

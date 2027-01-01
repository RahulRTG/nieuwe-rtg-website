'use strict';
const crypto = require('node:crypto');

async function maak(url, crash, metOntvangst = false) {
  const pg = require('../../server/pg').maakPg({ url, merge3: require('../../server/db/merge').merge3,
    kluis: require('../../server/kluis'), log: { warn() {} } });
  try {
    await pg.schema();
    const data = (await pg.laadAlles()) || {};
    if (crash) {
      // Alleen deze testworker, op de echte SQL-grens, zonder nagebootste rollback.
      const verbind = pg.pool.connect.bind(pg.pool);
      pg.pool.connect = async () => {
        const client = await verbind(), query = client.query.bind(client);
        client.query = async (...args) => {
          if (args[0] === 'COMMIT' && crash.fase === 'voor-commit') process.kill(process.pid, 'SIGKILL');
          const uit = await query(...args);
          if (args[0] === 'COMMIT' && crash.fase === 'na-commit') process.kill(process.pid, 'SIGKILL');
          return uit;
        };
        return client;
      };
    }
    const bewerk = (vorm, fn, opties) => pg.bewerkCollectie(vorm, data, fn, null, opties);
    const niet = () => { throw Error('Geen cache of gewone save binnen zakelijke werkkopie'); };
    const kern = { accounts: { isActief: a => a.actief === 1 }, tenant: {
      register: { vanWerkruimte: niet },
      contract: require('../../server/kern/tenant/contract')({ db: { get data() { return niet(); } }, save: niet }) } };
    const oud = process.env.NODE_ENV; process.env.NODE_ENV = 'production';
    let rollen;
    try {
      const deuren = require('../../server/bedrijf/deuren')({ kern, W: niet });
      rollen = require('../../server/bedrijf/rollen')({ app: { post() {} }, ...deuren,
        dag: () => '2026-12-08', save: niet });
    } finally { if (oud === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = oud; }
    const identiteit = require('../../server/bedrijf/productie-identiteit')({ productie: true });
    const opslag = metOntvangst ? require('../../server/kern/experience/opslag')({ db: { data }, save: niet, crypto }) : null;
    const commit = require('../../server/bedrijf/experience-commit')({ kern, werkPoort: rollen.werkPoort }, identiteit, bewerk, opslag);
    const deps = { rid: n => crypto.randomBytes(n).toString('hex'), nu: () => new Date().toISOString(),
      zetWie(w, t, k, v) { t[k] = v; }, log(w) { (w.journaal ||= []).push({ wat: 'taak' }); } };
    const rond = require('../../server/bedrijf/handeling-afronding')({ ...deps,
      voerUit: require('../../server/bedrijf/handeling-uitvoering')(deps) });
    const opdracht = require('../../server/bedrijf/handeling-opdracht')({ rondAf: rond });
    const doe = bevestiging => commit({ body: { werkruimte: 'W' },
      documentAuthority: () => true, session: { key: 'user-42', account: { actief: 1 } } },
    g => {
      const uit = opdracht(g, { planId: 'P', bevestiging });
      if (opslag && uit.status === 200) {
        const ontvangst = opslag.actieAfronden('user-42', 'preview-P', 'idem-123456', 'fingerprint-P',
          { type: 'ExperienceActionExecuted', actiebonId: uit.body.actiebon.id }, uit.body);
        if (!ontvangst) throw Error('Geen gezamenlijke Experience-ontvangst');
        uit.body = ontvangst;
      }
      return uit;
    }).then(uit => uit.status === 200 ? uit.body : uit);
    return { pg, data, bewerk, doe, opslag, kern, rollen, identiteit, deps };
  } catch (e) { await pg.sluit(); throw e; }
}
module.exports = maak;
if (require.main === module) (async () => {
  const crash = {}, h = await maak(process.env.DATABASE_URL, crash, process.env.WERKCONTEXT_ONTVANGST === '1');
  process.send({ ready: true });
  process.once('message', async opdracht => {
    crash.fase = opdracht.crash;
    try { process.send({ result: await h.doe(opdracht.bevestiging) }); }
    catch (e) { process.send({ error: e.message }); process.exitCode = 1; }
    finally { await h.pg.sluit(); process.disconnect(); }
  });
})().catch(e => { console.error(e); process.exitCode = 1; if (process.connected) process.disconnect(); });

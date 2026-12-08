'use strict';
const crypto = require('node:crypto');

// Vaste domeinbron; echte Experience-broker en PostgreSQL-transactie. Geen HTTP-proef.
async function maak(url, crash) {
  const { merge3 } = require('../../server/db/merge');
  const pg = require('../../server/pg').maakPg({ url, merge3,
    kluis: require('../../server/kluis'), log: { warn() {} } });
  try {
  await pg.schema();
  const db = { data: (await pg.laadAlles()) || {}, writable: true };
  if (crash) {
    // Alleen deze testworker: beëindig het echte proces op de SQL-commitgrens,
    // niet na een nagebootste rollback of een teruggegeven fout.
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
  const kern = { kantoorwereld: { werkdag: () => ({ regels: [{ soort: 'taak',
    titel: 'PG brokerproef', sig: 'incident', kenmerk: 'pg-taak',
    app: 'Notities', link: '/apps/notities.html' }], bronnen: ['taken'], stil: [] }) } };
  const bewerkCollectie = (vorm, fn, opties) => pg.bewerkCollectie(vorm, db.data, fn, null, opties);
  const experience = require('../../server/kern/experience').maakExperience({ kern, db,
    crypto, save() {}, bewerkCollectie }).experience;
  return { pg, db, experience, bewerkCollectie };
  } catch (e) { await pg.sluit(); throw e; }
}
module.exports = maak;

if (require.main === module) {
  (async () => {
    const crash = {};
    const h = await maak(process.env.DATABASE_URL, crash);
    process.send({ ready: true });
    process.once('message', async opdracht => {
      crash.fase = opdracht.crash;
      try { process.send({ result: await h.experience.execute(opdracht.key, opdracht.body, () => null) }); }
      catch (e) { process.send({ error: e.message }); process.exitCode = 1; }
      finally { await h.pg.sluit(); process.disconnect(); }
    });
  })().catch(e => { console.error(e); process.exitCode = 1; if (process.connected) process.disconnect(); });
}

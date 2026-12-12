'use strict';

async function maak(url, crash) {
  const h = await require('./werkcontext-pg-worker')(url, crash);
  try { return require('./experience-workos-stand')(h); }
  catch (e) { await h.pg.sluit(); throw e; }
}
module.exports = maak;
if (require.main === module) (async () => {
  const crash = {}, h = await maak(process.env.DATABASE_URL, crash);
  process.send({ ready: true });
  process.once('message', async opdracht => {
    crash.fase = opdracht.crash;
    try { process.send({ result: await h.execute(opdracht.body) }); }
    catch (e) { process.send({ error: e.message }); process.exitCode = 1; }
    finally { await h.pg.sluit(); process.disconnect(); }
  });
})().catch(e => { console.error(e); process.exitCode = 1; if (process.connected) process.disconnect(); });

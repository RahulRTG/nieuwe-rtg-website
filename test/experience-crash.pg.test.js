'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { fork } = require('node:child_process'), path = require('node:path');
const url = process.env.DATABASE_URL || process.env.PG_URL;
const skip = require('./infra').vereist('pg', !!url, 'Experience-crashproef vereist PostgreSQL');
const maak = require('./lib/experience-pg-worker');

for (const fase of ['voor-commit', 'na-commit']) {
  test('echte brokercrash ' + fase + ': verse worker herstelt zonder dubbel effect',
  { skip, timeout: 30000 }, async t => {
    const iso = await require('./lib/living-world-pg-database')(url);
    const engines = []; let child;
    t.after(async () => {
      if (child && child.exitCode === null && child.signalCode === null)
        await new Promise(resolve => { child.once('exit', resolve); child.kill('SIGKILL'); });
      await Promise.allSettled(engines.map(h => h.pg.sluit()));
      await iso.close();
    });
    const h = await maak(iso.url); engines.push(h);
    const key = 'crash-actor', boot = h.experience.bootstrap({ key, world: 'work' });
    const preview = h.experience.preview(key, { intent: 'attention.acknowledge', version: 1,
      contextId: boot.currentContext.id,
      parameters: { world: 'work', attentionId: boot.projection.attention[0].id } }, null, () => null);
    assert.equal(preview.ok, true);
    // buiten een verzoek legt niemand de preview vast, en een stap die niets doet ook niet: hier uitdrukkelijk
    await h.bewerkCollectie({ experiencePlatform: 'kaart' }, () => null, { duurzaam: true, nuVast: true });
    const voor = JSON.parse(JSON.stringify(h.db.data.experiencePlatform));
    const body = { previewId: preview.preview.id, confirmed: true, idempotencyKey: 'crash-pg-001' };
    child = fork(path.join(__dirname, 'lib/experience-pg-worker.js'), [], {
      env: { ...process.env, DATABASE_URL: iso.url, RTG_ENC_KEY: '' }, silent: true });
    await new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('exit', code => reject(Error('worker vroeg gestopt: ' + code)));
      child.once('message', m => m.ready ? resolve() : reject(Error(JSON.stringify(m))));
    });
    const einde = new Promise(resolve => child.once('exit', (code, signal) => resolve({ code, signal })));
    let antwoord = false; child.on('message', () => { antwoord = true; });
    child.send({ key, body, crash: fase });
    assert.deepEqual(await einde, { code: null, signal: 'SIGKILL' });
    assert.equal(antwoord, false, 'de aanroeper heeft geen bevestiging ontvangen');
    const vers = await maak(iso.url); engines.push(vers);
    const bewijs = vers.experience.evidence(key);
    assert.equal(bewijs.evidence.length, fase === 'voor-commit' ? 0 : 1);
    if (fase === 'voor-commit') assert.deepEqual(vers.db.data.experiencePlatform, voor,
      'preview, status, bewijs en ontvangst zijn samen teruggerold');
    const herstel = await vers.experience.execute(key, body, () => null);
    assert.equal(herstel.ok, true);
    assert.equal(!!herstel.replay, fase === 'na-commit');
    if (fase === 'na-commit') assert.equal(herstel.evidence.id, bewijs.evidence[0].id);
    assert.equal(vers.experience.evidence(key).evidence.length, 1);
    assert.equal(vers.experience.evidence(key).integrity.valid, true);
    assert.equal(vers.experience.bootstrap({ key, world: 'work' }).projection.attention[0].lifecycle, 'ACKNOWLEDGED');
    const opnieuw = await vers.experience.execute(key, body, () => null);
    assert.equal(opnieuw.replay, true); assert.equal(opnieuw.evidence.id, herstel.evidence.id);
  });
}

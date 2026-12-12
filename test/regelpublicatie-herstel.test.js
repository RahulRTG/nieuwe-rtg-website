'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startServer, stopHard, verwachtServerfout } = require('./helper');
verwachtServerfout(/"fout":"\[duurzaam\] de commit is niet vastgelegd: de opslag bevestigde de schrijfactie niet".*"p":"\/api\/bedrijf\/handeling\/doe"/,
  'bewust verloren commit wordt door de bestaande foutdeur geweigerd');
verwachtServerfout(/"fout":"\[verraad\] de duurzame schrijfactie mislukte \(schrijf-faalt\)".*"p":"\/api\/bedrijf\/handeling\/doe"/,
  'bewust falende schijf wordt door de bestaande foutdeur geweigerd');

for (const store of ['json', 'sqlite']) test(store + ': bevestigd regelplan en actiebon overleven harde herstarts zonder dubbel effect', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-regel-herstel-'));
  const env = { RTG_DATA_DIR: tmp, RTG_STORE: store, RTG_SAVE_MS: '3600000', DATABASE_URL: '',
    PG_URL: '', REDIS_URL: '', SMTP_URL: '', RTG_AI_UIT: '1' };
  let srv;
  const start = async (verraad = '') => { srv = await startServer({ env: { ...env, RTG_VERRAAD: verraad } }); };
  const dood = async () => {
    await stopHard(srv.child);
    assert.equal(srv.child.signalCode, 'SIGKILL', 'werkelijk harde processtop, geen nette flush');
    srv = null;
  };
  const api = async (pad, body) => {
    const r = await fetch(srv.base + pad, { method: 'POST', signal: AbortSignal.timeout(15000),
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };
  try {
    await start();
    const w = await api('/api/bedrijf/werkruimte/maak', { naam: 'Herstelbedrijf', land: 'NL' });
    assert.equal(w.status, 200);
    const beheer = { werkruimte: w.body.werkruimte, beheerToken: w.body.beheerToken };
    const l = await api('/api/bedrijf/lid/aanmeld', { werkruimte: w.body.werkruimte, naam: 'Regelbeheerder' });
    assert.equal(l.status, 200);
    assert.equal((await api('/api/bedrijf/lid/besluit', { ...beheer, lidId: l.body.lidId, akkoord: true })).status, 200);
    assert.equal((await api('/api/bedrijf/lid/rollen', { ...beheer, lidId: l.body.lidId, rollen: ['directie'] })).status, 200);
    const persoon = { werkruimte: w.body.werkruimte, lidToken: l.body.lidToken };
    const voor = (await api('/api/bedrijf/regels', persoon)).body;
    const plan = await api('/api/bedrijf/handeling/plan', { ...persoon, regelsVersie: voor.regelsVersie,
      regelVoorstel: { soort: 'contract', boven: 500, eist: ['geld.goedkeuren'] } });
    assert.equal(plan.status, 200);
    const bevestiging = { ...persoon, planId: plan.body.plan.id, bevestiging: plan.body.plan.bevestiging };
    await dood();
    for (const verraad of ['schrijf-verloren', 'schrijf-faalt']) {
      await start(verraad);
      const mislukt = await api('/api/bedrijf/handeling/doe', bevestiging);
      assert.ok(mislukt.status >= 500, verraad + ' mag geen succes bevestigen');
      assert.notEqual(mislukt.body.ok, true);
      assert.deepEqual((await api('/api/bedrijf/regels', persoon)).body, voor,
        verraad + ': rollback laat ook in het actieve proces geen regel achter');
      await dood();
    }
    await start();
    assert.deepEqual((await api('/api/bedrijf/regels', persoon)).body, voor, 'voorbereiden activeert niets');
    const uit = await api('/api/bedrijf/handeling/doe', bevestiging);
    await dood();
    assert.equal(uit.status, 200, JSON.stringify(uit.body));
    await start();
    const regels = await api('/api/bedrijf/regels', persoon);
    assert.equal(regels.status, 200);
    assert.equal(regels.body.regels.length, 1);
    assert.equal(regels.body.regels[0].id, uit.body.resultaat.id);
    assert.equal(regels.body.regels[0].bovenCenten, 50000);
    assert.equal((await api('/api/bedrijf/handeling/doe', bevestiging)).status, 404, 'verbruikt plan blijft verbruikt');
    const bonnen = await api('/api/bedrijf/handeling/bonnen', persoon);
    const eigen = bonnen.body.bonnen.filter(b => b.handeling === 'regel.zet');
    assert.equal(eigen.length, 1);
    assert.equal(eigen[0].id, uit.body.actiebon.id);
    assert.equal(eigen[0].gelukt, true);
    assert.equal(eigen[0].resultaat.id, regels.body.regels[0].id);
    assert.deepEqual((await api('/api/bedrijf/regels', persoon)).body, regels.body);
  } finally {
    if (srv) await stopHard(srv.child);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

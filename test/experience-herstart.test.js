'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stopHard, maakBetaaldRtgTestaccount } = require('./helper');

for (const store of ['json', 'sqlite']) test(store + ': ontvangen Experience-voorstel en uitvoering overleven harde herstarts', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-experience-herstart-'));
  const env = { RTG_DATA_DIR: tmp, RTG_STORE: store, RTG_SAVE_MS: '3600000',
    DATABASE_URL: '', PG_URL: '', REDIS_URL: '', SMTP_URL: '', RTG_AI_UIT: '1' };
  let srv, token;
  const start = async () => { srv = await startServer({ env }); };
  const dood = async () => { await stopHard(srv.child); assert.equal(srv.child.signalCode, 'SIGKILL'); srv = null; };
  const api = async (pad, body) => {
    const r = await fetch(srv.base + pad, { method: 'POST', signal: AbortSignal.timeout(15000),
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify(body || {}) });
    return { status: r.status, body: await r.json() };
  };
  try {
    await start();
    const lid = await api('/api/auth/register', { name: 'Herstart Lid', email: 'herstart@rtg.test',
      phone: '0612345678', password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg' });
    token = lid.body.token; assert.ok(token);
    assert.equal((await api('/api/experience/intent/preview', { world: 'work', intent: 'schedule.item.create',
      parameters: { title: 'Gratis geeft geen betaald recht', date: '2026-12-10' } })).status, 403);
    maakBetaaldRtgTestaccount(tmp, 'herstart@rtg.test');
    const preview = await api('/api/experience/intent/preview', { world: 'work', intent: 'schedule.item.create',
      parameters: { title: 'Afspraak na herstart', date: '2026-12-10', time: '10:00' } });
    assert.equal(preview.status, 200, JSON.stringify(preview.body));
    const opdracht = { previewId: preview.body.preview.id, confirmed: true, idempotencyKey: 'restart-action-001' };
    await dood(); await start();
    const uit = await api('/api/experience/intent/execute', opdracht);
    assert.equal(uit.status, 200, JSON.stringify(uit.body));
    await dood(); await start();
    const replay = await api('/api/experience/intent/execute', opdracht);
    assert.equal(replay.status, 200, JSON.stringify(replay.body));
    assert.equal(replay.body.evidence.id, uit.body.evidence.id);
    const agenda = await api('/api/agenda/mijn-lijst');
    assert.equal(agenda.body.items.filter(x => x.titel === 'Afspraak na herstart').length, 1);
    const bewijs = await api('/api/experience/evidence');
    assert.equal(bewijs.body.evidence.filter(x => x.id === uit.body.evidence.id).length, 1);
    assert.equal(bewijs.body.integrity.valid, true);
    const vandaag = new Date().toISOString().slice(0, 10);
    assert.equal((await api('/api/agenda/toevoegen', {
      titel: 'Attention herstart', datum: vandaag, tijd: '23:45'
    })).status, 200);
    const boot = await api('/api/experience/bootstrap', { world: 'work' });
    const item = boot.body.projection.attention.find(a => a.title === 'Attention herstart');
    assert.ok(item);
    const voorstel = await api('/api/experience/intent/preview', { intent: 'attention.acknowledge', version: 1,
      contextId: boot.body.currentContext.id, parameters: { world: 'work', attentionId: item.id } });
    assert.equal(voorstel.status, 200);
    const actie = { previewId: voorstel.body.preview.id, confirmed: true, idempotencyKey: 'restart-attention-001' };
    const gezien = await api('/api/experience/intent/execute', actie);
    assert.equal(gezien.status, 200, JSON.stringify(gezien.body));
    await dood(); await start();
    const opnieuw = await api('/api/experience/intent/execute', actie);
    assert.equal(opnieuw.status, 200, JSON.stringify(opnieuw.body));
    assert.equal(opnieuw.body.evidence.id, gezien.body.evidence.id);
    const actueel = await api('/api/experience/bootstrap', { world: 'work' });
    assert.equal(actueel.body.projection.attention.find(a => a.id === item.id).lifecycle, 'ACKNOWLEDGED');
    const keten = await api('/api/experience/evidence');
    assert.equal(keten.body.evidence.filter(e => e.id === gezien.body.evidence.id).length, 1);
    assert.equal(keten.body.integrity.valid, true);
  } finally {
    if (srv) await stopHard(srv.child);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('een herhaling na een mislukte Experience-commit bevestigt geen onbevestigd RAM-resultaat', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-experience-fout-'));
  let srv, token;
  const start = async verraad => { srv = await startServer({ env: { RTG_DATA_DIR: tmp, RTG_STORE: 'json',
    RTG_SAVE_MS: '3600000', DATABASE_URL: '', PG_URL: '', REDIS_URL: '', SMTP_URL: '', RTG_AI_UIT: '1',
    RTG_VERRAAD: verraad || '' } }); };
  const dood = async () => { await stopHard(srv.child); srv = null; };
  const api = async (pad, body) => {
    const r = await fetch(srv.base + pad, { method: 'POST', signal: AbortSignal.timeout(15000),
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify(body || {}) });
    return { status: r.status, body: await r.json() };
  };
  try {
    await start();
    token = (await api('/api/auth/register', { name: 'Fout Lid', email: 'fout@rtg.test', phone: '0612345678',
      password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg' })).body.token;
    assert.ok(token);
    assert.equal((await api('/api/experience/intent/preview', { world: 'work', intent: 'schedule.item.create',
      parameters: { title: 'Gratis geeft geen betaald recht', date: '2026-12-10' } })).status, 403);
    maakBetaaldRtgTestaccount(tmp, 'fout@rtg.test');
    const plan = await api('/api/experience/intent/preview', { world: 'work', intent: 'schedule.item.create',
      parameters: { title: 'Geen valse bevestiging', date: '2026-12-10' } });
    assert.equal(plan.status, 200);
    const opdracht = { previewId: plan.body.preview.id, confirmed: true, idempotencyKey: 'failed-commit-001' };
    await dood(); await start('schrijf-verloren');
    for (let poging = 0; poging < 2; poging++) {
      const uit = await api('/api/experience/intent/execute', opdracht);
      assert.ok(uit.status >= 500, 'poging ' + poging + ': ' + JSON.stringify(uit));
      assert.notEqual(uit.body.ok, true);
    }
    await dood(); await start();
    const hersteld = await api('/api/experience/intent/execute', opdracht);
    assert.equal(hersteld.status, 200, JSON.stringify(hersteld.body));
    const agenda = await api('/api/agenda/mijn-lijst');
    assert.equal(agenda.body.items.filter(x => x.titel === 'Geen valse bevestiging').length, 1);
  } finally {
    if (srv) await stopHard(srv.child);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const url = process.env.DATABASE_URL || process.env.PG_URL;
const skip = require('./infra').vereist('pg', !!url, 'Zakelijke HTTP-brokerketen vereist PostgreSQL');

async function stand(t) {
  const iso = await require('./lib/living-world-pg-database')(url);
  let h, http;
  t.after(async () => { if (http) await http.close(); if (h) await h.pg.sluit(); await iso.close(); });
  h = await require('./lib/experience-workos-pg-worker')(iso.url);
  await h.bewerk({ tenants: 'kaart', werkruimtes: 'kaart' }, v => {
    v.tenants.T = { org: 'T', werkruimtes: ['W'], contract: { pakket: 'proef', apiPerUur: 100 } };
    v.werkruimtes.W = { code: 'W', leden: { L: { id: 'L', naam: 'Pia', rtgKey: 'user-42',
      status: 'actief', rollen: [{ id: 'projectleider' }] } } };
  }, { duurzaam: true });
  http = await require('./lib/experience-workos-http')(h);
  const voorstel = { werkruimte: 'W', intent: 'workos.command.execute', version: 1, world: 'work',
    parameters: { bedoeling: 'maak taak HTTP controle' } };
  return { h, http, voorstel };
}

for (const gratis of [false, true])
test((gratis ? 'Gratis medewerker: ' : 'Betaald lid: ') + 'bestaande HTTP-routes dragen zakelijke preview, uitvoering en actuele bewijsinzage', { skip, timeout: 30000 }, async t => {
  const { h, http, voorstel } = await stand(t);
  if (gratis) http.token = http.gratis;
  const post = (pad, body, bearer = http.token) => http.post(pad, body, bearer);
  for (const pad of ['/api/experience/intent/preview', '/api/experience/intent/execute', '/api/experience/evidence']) {
    assert.equal((await post(pad, voorstel, null)).status, 401);
    assert.equal((await post(pad, voorstel, http.gast)).status, 403);
  }
  http.opties.resolver = false;
  const nietActueel = await post('/api/experience/intent/preview', voorstel);
  assert.equal(nietActueel.status, 503); assert.equal(nietActueel.body.code, 'WORK_AUTHORITY_UNAVAILABLE');
  http.opties.resolver = true;
  assert.equal((await post('/api/experience/intent/preview', { ...voorstel, world: 'living' })).status, 400);
  assert.equal((await post('/api/experience/intent/preview', { ...voorstel, werkruimte: '' })).status, 400);
  assert.equal((await post('/api/experience/intent/preview', voorstel, http.ander)).status, 403);
  const prive = { ...voorstel }; delete prive.werkruimte;
  assert.equal((await post('/api/experience/intent/preview', prive)).status, gratis ? 403 : 400);
  const p = await post('/api/experience/intent/preview', voorstel);
  assert.equal(p.status, 200); assert.equal(p.cache, 'private, no-store');
  assert.equal(h.data.werkruimtes.W.taken, undefined);
  const b = { werkruimte: 'W', previewId: p.body.preview.id, idempotencyKey: 'http-workos-001' };
  assert.equal((await post('/api/experience/intent/execute', b)).body.code, 'CONFIRMATION_REQUIRED');
  b.confirmed = true;
  const uit = await post('/api/experience/intent/execute', b);
  assert.equal(uit.status, 200); assert.equal(uit.body.ok, true);
  const opnieuw = await post('/api/experience/intent/execute', b);
  assert.equal(opnieuw.body.replay, true); assert.equal(opnieuw.body.evidence.id, uit.body.evidence.id);
  const bewijs = await post('/api/experience/evidence', { werkruimte: 'W' });
  assert.equal(bewijs.status, 200); assert.equal(bewijs.body.evidence.length, 1);
  assert.equal(bewijs.body.integrity.independentlyVerifiable, false);
  const persoonlijk = await post('/api/experience/evidence', {});
  if (gratis) {
    assert.equal(persoonlijk.status, 403);
    for (const pad of ['bootstrap', 'network', 'resume', 'intent/preview', 'intent/execute', 'projection'])
      assert.equal((await post('/api/experience/' + pad, {})).status, 403, pad);
    for (const pad of ['bootstrap', 'network', 'resume'])
      assert.equal((await post('/api/experience/' + pad, { werkruimte: 'W' })).status, 403, pad);
  } else assert.equal(persoonlijk.body.evidence.length, 0);
  await h.bewerk('werkruimtes', ws => { ws.W.leden.L.rollen = []; }, { duurzaam: true });
  for (const pad of ['/api/experience/intent/execute', '/api/experience/evidence']) {
    const nee = await post(pad, b);
    assert.equal(nee.status, 403); assert.equal(nee.body.evidence, undefined);
    assert.equal(nee.cache, 'private, no-store');
  }
  assert.equal(h.data.werkruimtes.W.actiebonnen.length, 1);
});

test('HTTP-opslagfout valt niet terug en dezelfde sleutel kan daarna veilig worden herhaald', { skip, timeout: 30000 }, async t => {
  const { h, http, voorstel } = await stand(t);
  const p = await http.post('/api/experience/intent/preview', voorstel);
  const b = { werkruimte: 'W', previewId: p.body.preview.id, confirmed: true, idempotencyKey: 'http-workos-002' };
  h.fouten.naBroker = true;
  const fout = await http.post('/api/experience/intent/execute', b);
  assert.equal(fout.status, 503); assert.equal(fout.body.code, 'WORK_RESULT_UNCONFIRMED');
  assert.equal(JSON.stringify(fout.body).includes('Testfout'), false);
  assert.equal(h.data.werkruimtes.W.taken, undefined);
  h.fouten.naBroker = false;
  assert.equal((await http.post('/api/experience/intent/execute', b)).body.ok, true);
  assert.equal((await http.post('/api/experience/intent/execute', b)).body.replay, true);
  assert.equal(h.data.werkruimtes.W.actiebonnen.length, 1);
});

test('duurzaam previewverval blokkeert nieuwe uitvoering maar niet het ophalen van een bestaande ontvangst', { skip, timeout: 30000 }, async t => {
  const { h, http, voorstel } = await stand(t);
  const p = await http.post('/api/experience/intent/preview', voorstel);
  const b = { werkruimte: 'W', previewId: p.body.preview.id, confirmed: true, idempotencyKey: 'http-workos-termijn' };
  await h.bewerk('experiencePlatform', root => {
    root.previews[b.previewId].expiresAt = '2000-01-01T00:00:00.000Z';
  }, { duurzaam: true });
  const verlopen = await http.post('/api/experience/intent/execute', b);
  assert.equal(verlopen.status, 409); assert.equal(verlopen.body.code, 'PREVIEW_EXPIRED');
  assert.equal(h.data.werkruimtes.W.taken, undefined);
  assert.equal(h.leesRuwBewijs().evidence.length, 0);

  const nieuw = await http.post('/api/experience/intent/preview', voorstel);
  const bevestigd = { ...b, previewId: nieuw.body.preview.id, idempotencyKey: 'http-workos-ontvangst' };
  const uit = await http.post('/api/experience/intent/execute', bevestigd);
  assert.equal(uit.status, 200);
  await h.bewerk('experiencePlatform', root => { delete root.previews[bevestigd.previewId]; }, { duurzaam: true });
  const herstel = await http.post('/api/experience/intent/execute', bevestigd);
  assert.equal(herstel.status, 200); assert.equal(herstel.body.replay, true);
  assert.equal(herstel.body.evidence.id, uit.body.evidence.id);
  assert.equal(h.data.werkruimtes.W.actiebonnen.length, 1);
  assert.equal(h.leesRuwBewijs().evidence.length, 1);
});

test('sessie-intrekking tijdens wachten op PostgreSQL-grendel stopt de echte HTTP-uitvoering', { skip, timeout: 30000 }, async t => {
  const { h, http, voorstel } = await stand(t);
  const p = await http.post('/api/experience/intent/preview', voorstel);
  const slot = await h.pg.pool.connect(); let lopend;
  try {
    await slot.query('BEGIN');
    await slot.query('SELECT pg_advisory_xact_lock(hashtext($1)::bigint)', ['experiencePlatform']);
    lopend = http.post('/api/experience/intent/execute', { werkruimte: 'W', previewId: p.body.preview.id,
      confirmed: true, idempotencyKey: 'http-workos-003' });
    let n = 0; const einde = Date.now() + 5000;
    while (Date.now() < einde && !n) {
      n = (await h.pg.pool.query("SELECT count(*)::int AS n FROM pg_locks WHERE locktype='advisory' AND NOT granted AND database=(SELECT oid FROM pg_database WHERE datname=current_database())")).rows[0].n;
      if (!n) await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.equal(n, 1, 'de uitvoering wacht werkelijk na haar eerste sessiecontrole');
    http.sessies.delete(http.token);
  } finally { await slot.query('ROLLBACK'); slot.release(); }
  const uit = await lopend;
  assert.equal(uit.status, 401); assert.equal(uit.body.evidence, undefined);
  assert.equal(h.data.werkruimtes.W.taken, undefined);
  assert.equal(h.leesRuwBewijs().evidence.length, 0);
  assert.equal(h.data.tenants.T.contract.teller.n, 1);
});

'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const maak = require('../server/kern/experience/workos-runtime');

function stand({ fout = false, replay = false, kapot = false, weigering = false } = {}) {
  const gezien = [], gemeten = [];
  let vrij, gestart, binnen = false, klaar = false;
  const slot = new Promise(resolve => { vrij = resolve; });
  const bereikt = new Promise(resolve => { gestart = resolve; });
  const p = { id: 'preview-1', intent: 'workos.command.execute', version: 1, world: 'work',
    fingerprint: 'f'.repeat(64), parameters: { confirmationToken: 'GEHEIM', bedoeling: 'PRIVETEKST' },
    policyDecision: { policyId: 'policy:workos-command', policyVersion: 'v1', decision: 'ALLOW_WITH_CONFIRMATION' } };
  const objectRef = { domain: 'work', type: 'taak', id: 'taak-1' };
  const trustPlane = {
    timer() { return { finish(uit) {
      assert.equal(binnen, false); assert.equal(klaar, true, 'meting pas na buitencommit');
      if (kapot) throw Error('meter stuk'); gemeten.push(uit);
    } }; },
    observe(uit) {
      assert.equal(binnen, false); assert.equal(klaar, true, 'bewijs pas na buitencommit');
      if (kapot) throw Error('waarnemer stuk'); gezien.push(uit);
    }
  };
  const runtime = maak({ crypto, trustPlane,
    opslag: { actor: key => 'actor-' + key, previewLees() { assert.equal(binnen, true); return p; } },
    contexten: { metWerkruimte: (key, g, fn) => fn() }, bewerkCollectie() {},
    kern: { bedrijf: { maakExperienceCommit: () => async (req, fn) => {
      binnen = true;
      let uit;
      try { uit = weigering ? null : fn({}, req); } finally { binnen = false; }
      gestart(); await slot; klaar = true;
      if (fout) throw Error('commit niet gelukt');
      return weigering ? { status: 403, body: { error: 'Geen werkrecht' } } : { status: 200, body: uit };
    } } },
    broker: {
      previewBinnenWerkruimte: () => ({ ok: true, preview: p }),
      executeBinnenWerkruimte: () => ({ ok: true, replay, objectRef })
    } });
  const req = { session: { key: 'user-42' }, body: { previewId: p.id, idempotencyKey: 'sleutel-12345678' } };
  return { runtime, req, gezien, gemeten, bereikt, vrij };
}
// Een vroege return of fout moet de proef laten zakken. Alleen op de
// commitcallback wachten hing onbeperkt wanneer die callback juist ontbrak.
async function wachtOpCommit(s, lopend) {
  await Promise.race([s.bereikt, lopend.then(() => assert.fail('antwoord vóór de opslagcommit'))]);
}
for (const soort of ['preview', 'execute'])
test(soort + ': geen succesbewijs vóór de buitencommit, ook niet na de brokercallback', async () => {
  const s = stand(), lopend = s.runtime[soort](s.req);
  await wachtOpCommit(s, lopend);
  assert.deepEqual(s.gezien, []); assert.deepEqual(s.gemeten, []);
  s.vrij(); const uit = await lopend;
  assert.equal(uit.body.ok, true); assert.equal(s.gezien.length, 1); assert.equal(s.gemeten.length, 1);
  assert.equal(s.gemeten[0].outcome, 'SUCCEEDED');
  assert.equal(s.gezien[0].predicate, soort === 'preview' ? 'experience.preview.allowed' : 'experience.action.executed');
  const tekst = JSON.stringify(s.gezien);
  for (const geheim of ['GEHEIM', 'PRIVETEKST', 'sleutel-12345678']) assert.equal(tekst.includes(geheim), false);
});

test('commitfout na brokercallback produceert alleen een foutmeting, geen succesbewijs', async () => {
  const s = stand({ fout: true }), lopend = s.runtime.execute(s.req);
  await wachtOpCommit(s, lopend); s.vrij();
  await assert.rejects(lopend, /commit niet gelukt/);
  assert.deepEqual(s.gezien, []); assert.equal(s.gemeten.length, 1);
  assert.equal(s.gemeten[0].outcome, 'FAILED'); assert.equal(s.gemeten[0].errorClass, 'WORK_COMMIT_EXCEPTION');
});

test('replay telt als herhaling maar maakt geen tweede uitvoeringswaarneming', async () => {
  const s = stand({ replay: true }), lopend = s.runtime.execute(s.req);
  await wachtOpCommit(s, lopend); s.vrij(); assert.equal((await lopend).body.replay, true);
  assert.deepEqual(s.gezien, []); assert.equal(s.gemeten.length, 1); assert.equal(s.gemeten[0].replay, true);
});

test('een actuele poortweigering krijgt geen succesmeting of uitvoeringsbewijs', async () => {
  const s = stand({ weigering: true }), lopend = s.runtime.execute(s.req);
  await wachtOpCommit(s, lopend); s.vrij(); assert.equal((await lopend).status, 403);
  assert.deepEqual(s.gezien, []); assert.equal(s.gemeten[0].outcome, 'DENIED');
});

test('defecte schaduwtelemetrie verandert een geslaagde opslaguitkomst niet', async () => {
  const s = stand({ kapot: true }), lopend = s.runtime.execute(s.req);
  await wachtOpCommit(s, lopend); s.vrij(); assert.equal((await lopend).body.ok, true);
  assert.deepEqual(s.gezien, []); assert.deepEqual(s.gemeten, []);
});

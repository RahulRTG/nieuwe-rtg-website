'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const context = require('../server/db/verzoekcontext');
const lezingen = require('../server/db/verzoeklezingen');
const verzoekbron = require('../server/db/verzoekbron');

test('beslisbron blijft op haar gecontroleerde beeld bij een externe cachewijziging', () => {
  const raw = { concern: { employment: { tot: null } }, werkruimtes: {} };
  const ctx = context.nieuw();
  context.voer(ctx, () => {
    const data = context.dataVoor(raw);
    context.bewaarLezing('concern');
    raw.concern = { employment: { tot: '2026-12-10' } };
    assert.equal(data.concern.employment.tot, null, 'de route en haar commitbasis lezen hetzelfde beeld');
    context.bewaarLezing('concern');
    assert.deepEqual(lezingen.lijst(ctx), [{ sleutel: 'concern', basisBestaat: true,
      basisJson: '{"employment":{"tot":null}}' }]);
    assert.deepEqual(context.onbevestigdeWijzigingen(ctx), [], 'een lezing is geen schrijfactie');
    context.sluit(ctx);
    assert.throws(() => context.bewaarLezing('concern'), /Geen open verzoekbasis/);
  });
});

test('verversing pinnt de nieuwe bron uitsluitend voor een expliciet PostgreSQL-besluit', async () => {
  let raw = { concern: { n: 1 } }, calls = 0;
  const db = { get data() { return context.dataVoor(raw); } };
  const postgres = { async verversPostgres() { calls++; raw = { concern: { n: 2 } }; } };
  const ctx = context.nieuw();
  await context.voer(ctx, async () => {
    await verzoekbron({ store: 'sqlite', db, postgres, context })('concern', { bewaarLezing: true });
    assert.equal(calls, 0); assert.deepEqual(lezingen.lijst(ctx), []);
    const ververs = verzoekbron({ store: 'postgres', db, postgres, context });
    await ververs('concern');
    assert.equal(calls, 1); assert.deepEqual(lezingen.lijst(ctx), []);
    await ververs('concern', { bewaarLezing: true });
    assert.deepEqual(lezingen.lijst(ctx), [{ sleutel: 'concern', basisBestaat: true, basisJson: '{"n":2}' }]);
  });
});

test('een ontbrekende bron blijft expliciet afwezig en een leesfout wordt niet gepasseerd', async () => {
  const ctx = context.nieuw();
  await context.voer(ctx, async () => {
    context.dataVoor({}); context.bewaarLezing('concern');
    assert.deepEqual(lezingen.lijst(ctx), [{ sleutel: 'concern', basisBestaat: false, basisJson: null }]);
    const fout = new Error('opslag onbereikbaar');
    await assert.rejects(verzoekbron({ store: 'postgres', context, db: {}, postgres: {
      async verversPostgres() { throw fout; }
    } })('concern', { bewaarLezing: true }), fout);
  });
});

test('een gedeelde verversing bindt alle opgegeven collectiebronnen', async () => {
  const volgorde = [];
  const ververs = verzoekbron({ store: 'postgres', db: { get data() { volgorde.push('basis'); return {}; } },
    postgres: { async verversPostgres() { volgorde.push('ververs'); } },
    context: { bewaarLezing(k) { volgorde.push(k); } } });
  await ververs(['fluister', 'reserveringen', 'onboarding'], { bewaarLezing: true });
  assert.deepEqual(volgorde, ['ververs', 'basis', 'fluister', 'reserveringen', 'onboarding']);
});
test('enkele collectie behoudt het bestaande contract; mislukte verversing bindt niets', async () => {
  const gelezen = []; let storing = false;
  const ververs = verzoekbron({ store: 'postgres', db: { data: {} },
    postgres: { async verversPostgres() { if (storing) throw Error('offline'); } },
    context: { bewaarLezing(k) { gelezen.push(k); } } });
  await ververs('fluister', { bewaarLezing: true });
  storing = true;
  await assert.rejects(ververs(['reserveringen'], { bewaarLezing: true }), /offline/);
  assert.deepEqual(gelezen, ['fluister']);
});

for (const bron of ['reserveringen', 'onboarding']) test('wijziging na broncontrole verhindert afgeleid geheugen: ' + bron, async () => {
  // Echte verzoek-/commitlaag, met een nagespeelde databaseverbinding.
  const { opslag, db } = require('./lib/verzoekopslag');
  const o = opslag({ fluister: {}, reserveringen: { versie: 1 }, onboarding: { versie: 1 } });
  const ververs = verzoekbron({ store: 'postgres', db, context, postgres: { verversPostgres: o.ververs } });
  await assert.rejects(o.verzoek(async () => {
    await ververs(['reserveringen', 'onboarding'], { bewaarLezing: true });
    db.data.fluister.lid = { gesprek: ['PRIVE-ANTWOORD'] }; context.noteerSave();
    o.ander(bron, v => { v.versie++; });
  }), { code: 'PG_REQUEST_CONFLICT' });
  assert.deepEqual(o.bewaard('fluister'), {});
  assert.equal(o.bewaard(bron).versie, 2);
});

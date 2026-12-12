'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { maakExperience } = require('../server/kern/experience');
const maakBundel = require('../server/db/bijeen');

function omgeving(faalt = false) {
  let bundel, gewoon = 0, duurzaam = 0, domein = 0;
  const save = () => {
    const doos = bundel.bundelDoos();
    if (doos && doos.open) { doos.nodig = true; doos.volledig = true; }
    else ++gewoon;
  };
  bundel = maakBundel({ save, saveDuurzaam: () => {
    ++duurzaam;
    if (faalt) throw new Error('bevestiging ontbreekt');
    return { bevestigbaar: true, duurzaam: true };
  } });
  const kern = { agenda: { voegToe: async () => { ++domein; save(); return { item: { id: 'a1' } }; } } };
  const experience = maakExperience({ kern, db: { data: {} }, save, crypto, ...bundel }).experience;
  // Deze opslagfixture vervangt alleen HTTP-beleid door een expliciete vertrouwde poort.
  const routeBeleid = () => null;
  const preview = experience.preview('eigenaar', { world: 'work', intent: 'schedule.item.create',
    parameters: { title: 'Duurzame afspraak', date: '2026-12-09' } }, null, routeBeleid).preview;
  gewoon = 0;
  return { bundel, setFout: v => { faalt = v; }, domeinAanroepen: () => domein,
    bewijs: () => experience.evidence('eigenaar'),
    voorstel: () => experience.previewVastleggen('eigenaar', {
    world: 'work', intent: 'schedule.item.create', parameters: { title: 'Nieuw voorstel', date: '2026-12-09' } }, null, routeBeleid),
    execute: () => experience.execute('eigenaar', { previewId: preview.id,
    confirmed: true, idempotencyKey: 'durable-action-001' }, routeBeleid), tellers: () => ({ gewoon, duurzaam }) };
}
test('Experience laat een niet-duurzame buitenbundel zijn commit niet degraderen', async () => {
  const s = omgeving();
  const uit = await s.bundel.bijeen(s.execute);
  assert.equal(uit.ok, true);
  assert.deepEqual(s.tellers(), { gewoon: 0, duurzaam: 1 });
});
test('Experience deelt een bestaande duurzame bundel zonder tussentijdse commit', async () => {
  const s = omgeving();
  const uit = await s.bundel.bijeen(async () => {
    const r = await s.execute();
    assert.deepEqual(s.tellers(), { gewoon: 0, duurzaam: 0 });
    return r;
  }, { duurzaam: true });
  assert.equal(uit.ok, true);
  assert.deepEqual(s.tellers(), { gewoon: 0, duurzaam: 1 });
});
test('mislukte duurzame afronding blijft een fout binnen een gewone buitenbundel', async () => {
  const s = omgeving(true);
  await assert.rejects(() => s.bundel.bijeen(s.execute), /bevestiging ontbreekt/);
  assert.deepEqual(s.tellers(), { gewoon: 0, duurzaam: 1 });
});
test('een voorstel wordt pas teruggegeven na duurzame opslagbevestiging', async () => {
  const s = omgeving();
  const uit = await s.voorstel(); assert.equal(uit.ok, true);
  assert.deepEqual(s.tellers(), { gewoon: 0, duurzaam: 1 });
});
test('een voorstel krijgt geen succesantwoord als de opslag niet bevestigt', async () => {
  const s = omgeving(true);
  await assert.rejects(s.voorstel, /bevestiging ontbreekt/);
  assert.deepEqual(s.tellers(), { gewoon: 0, duurzaam: 1 });
});
test('herhalen na commitfout bevestigt opslag opnieuw, maar voert het domein niet opnieuw uit', async () => {
  const s = omgeving(true);
  await assert.rejects(s.execute, /bevestiging ontbreekt/);
  await assert.rejects(s.execute, /bevestiging ontbreekt/);
  assert.equal(s.domeinAanroepen(), 1);
  s.setFout(false);
  const uit = await s.execute();
  assert.equal(uit.ok, true); assert.equal(uit.replay, true);
  assert.equal(s.domeinAanroepen(), 1);
  assert.deepEqual(s.tellers(), { gewoon: 0, duurzaam: 3 });
  assert.equal(s.bewijs().evidence.length, 1);
});

'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { controleerCompositie, percentiel } = require('../scripts/lib/personalos-meetcontract');
const goed = () => ({ cache: 'private, no-store', json: { ok: true, composition: {
  schemaVersion: 1, subjectRef: 'member:proef', contextRef: 'private:proef', compositionVersion: 'c_proef',
  worlds: [{ id: 'travelos', capabilities: [{ id: 'reizen', name: 'Reizen', url: '/apps/reizen.html' }] }]
} } });
test('een snelle lege of publieke respons kan geen succesvolle benchmarkactie worden', () => {
  const x = goed(); assert.equal(controleerCompositie(x), x.json.composition);
  for (const verander of [a => { delete a.json.composition; }, a => { a.json.ok = false; },
    a => { a.json.preview = true; }, a => { a.json.composition.worlds = []; },
    a => { a.json.composition.worlds[0].capabilities = []; },
    a => { a.json.composition.worlds[0].capabilities = [{}]; }, a => { a.cache = 'public'; }]) {
    const fout = goed(); verander(fout);
    assert.throws(() => controleerCompositie(fout), /Geen bruikbare/);
  }
});
test('subject-, context- en versieverschuiving maken een meetreeks ongeldig', () => {
  const eerste = controleerCompositie(goed());
  for (const key of ['subjectRef', 'contextRef', 'compositionVersion']) {
    const x = goed(); x.json.composition[key] += '-ander';
    assert.throws(() => controleerCompositie(x, eerste), /veranderde/);
  }
});
test('percentielen gebruiken nearest rank, zonder invoer te wijzigen of ontbrekende data groen te maken', () => {
  const rij = Array.from({ length: 20 }, (_, i) => 20 - i);
  assert.equal(percentiel(rij, 95), 19);
  assert.equal(percentiel(rij, 100), 20);
  assert.equal(rij[0], 20);
  for (const fout of [[], [NaN], [-1], [Infinity], null]) assert.throws(() => percentiel(fout, 95));
});

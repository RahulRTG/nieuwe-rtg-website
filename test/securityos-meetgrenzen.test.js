'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { JAAR_MS, tijdgrens, beschikbaarheid, transacties } = require('../server/kern/securityos/meetgrenzen');
const jaar = () => ({ ingebruiknameMs:0, nuMs:JAAR_MS, beginMs:0, gemetenMs:JAAR_MS,
  uitvalMs:315360, onbekendMs:0, resolutieMs:1, goedgekeurdeResolutieMs:1, onafhankelijkeMeetketen:true });
test('T49 deel: detectie, inperking en herstel exact op en boven grens', () => {
  for (const grensMs of [30000, 60000, 900000]) {
    const m = { duurMs:grensMs, onzekerheidMs:0, bronAanwezig:true, effectGecontroleerd:true };
    assert.equal(tijdgrens(m, grensMs).status, 'bewezen');
    assert.equal(tijdgrens({ ...m, duurMs:grensMs + 1 }, grensMs).status, 'gefaald');
    assert.equal(tijdgrens({ ...m, onzekerheidMs:1 }, grensMs).status, 'gefaald');
    assert.equal(tijdgrens({ ...m, bronAanwezig:false }, grensMs).status, 'niet uitgevoerd');
    assert.equal(tijdgrens({ ...m, effectGecontroleerd:false }, grensMs).status, 'niet uitgevoerd');
  }
});
test('T49 deel: 15 minuten herstel maakt beschikbaarheid nooit groen', () => {
  assert.equal(beschikbaarheid(jaar()).status, 'bewezen');
  assert.equal(beschikbaarheid({ ...jaar(), uitvalMs:315361 }).status, 'gefaald');
  assert.equal(beschikbaarheid({ ...jaar(), uitvalMs:900000 }).status, 'gefaald');
});
test('T54 deel: eerste ingebruikname, onvolledig venster en ontbrekend klokbewijs zijn onbekend', () => {
  for (const wijziging of [{ nuMs:0 }, { onbekendMs:1 }, { beginMs:1 }, { gemetenMs:JAAR_MS - 1 },
    { resolutieMs:2 }, { onafhankelijkeMeetketen:false }, { uitvalMs:NaN }])
    assert.equal(beschikbaarheid({ ...jaar(), ...wijziging }).status, 'niet uitgevoerd');
  const half = beschikbaarheid({ ...jaar(), nuMs:JAAR_MS / 2, gemetenMs:JAAR_MS / 2, uitvalMs:157680 });
  assert.equal(half.status, 'bewezen');
  assert.equal(half.jaarprestatie, false);
  assert.equal(half.budgetMs, 157680);
});
test('T50 deel: zakelijke eindstand, ontbrekende en dubbele effecten onafhankelijk vergelijken', () => {
  const bevestigd = [{ id:'synthetisch-1', effectSha256:'a'.repeat(64) }];
  const m = { bevestigd, hersteld:structuredClone(bevestigd), onafhankelijkeReferentie:true };
  assert.equal(transacties(m).status, 'bewezen');
  assert.equal(transacties({ ...m, hersteld:[] }).status, 'gefaald');
  assert.equal(transacties({ ...m, hersteld:[...bevestigd, ...bevestigd] }).status, 'gefaald');
  assert.equal(transacties({ ...m, hersteld:[{ ...bevestigd[0], effectSha256:'b'.repeat(64) }] }).status, 'gefaald');
  assert.equal(transacties({ ...m, onafhankelijkeReferentie:false }).status, 'niet uitgevoerd');
});

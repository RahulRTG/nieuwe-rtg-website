/* Medische opslag accepteert alleen het bestaande versleutelde contract.
   Synthetische gegevens; deze proef wijzigt of migreert geen oude opslag. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/care/intakesleutel');

test('de centrale intakelezer geeft historische platte waarden nooit door', () => {
  let sleutelvragen = 0;
  const kluis = maak({ haalSleutel: () => { sleutelvragen++; return Buffer.alloc(32, 31); } });
  for (const waarde of ['SYNTHETISCH-LEGACY', '', 42, false, {}, [], null, undefined]) {
    assert.equal(kluis.open(waarde, 'intake|i|lid'), null);
  }
  assert.equal(sleutelvragen, 0, 'afwijzen vraagt geen toegang tot sleutelbeheer');
});

test('geldige bestaande intake blijft via een nieuwe lezer beschikbaar', () => {
  const opties = { haalSleutel: () => Buffer.alloc(32, 31) };
  const blob = maak(opties).sluit('SYNTHETISCH-GELDIG', 'intake|i|lid');
  assert.equal(maak(opties).open(blob, 'intake|i|lid'), 'SYNTHETISCH-GELDIG');
  assert.equal(maak(opties).open(blob, 'intake|i|ander'), null);
});

test('ontbrekende of niet-tekstuele rijcontext wordt bij schrijven geweigerd', () => {
  const kluis = maak({ haalSleutel: () => Buffer.alloc(32, 31) });
  for (const rij of [undefined, null, '', '  ', 1, {}, []]) {
    assert.throws(() => kluis.sluit('SYNTHETISCH', rij));
  }
});

test('een verkeerd type rijcontext kan een geldige intake niet lezen', () => {
  const kluis = maak({ haalSleutel: () => Buffer.alloc(32, 31) });
  const blob = kluis.sluit('SYNTHETISCH', '[object Object]');
  assert.equal(kluis.open(blob, {}), null);
  assert.equal(kluis.open(blob, '[object Object]'), 'SYNTHETISCH');
});

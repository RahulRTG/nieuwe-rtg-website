/* Intake heeft geen opslag of accountrechten nodig. Ze begrenst invoer,
   bewaart de bron en weigert een onbekende branche zonder bestaande data
   te vervangen. De volledige genrepoort wordt in genretoegang.test beproefd. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/aanmeldingen/bedrijf-intake');
const intake = () => maak({ kap: (v, n) => String(v ?? '').trim().slice(0, n) });

test('normalisatie begrenst alleen benoemde intakevelden zonder bronmutatie', () => {
  const data = { naam: 'N'.repeat(80), type: ' restaurant ', plaats: 'P'.repeat(80),
    behoeften: Array.from({ length: 10 }, () => 'B'.repeat(150)), accountId: 77, gezaakt: { code: 'VREEMD' } };
  const voor = JSON.stringify(data), n = intake().normaliseer(data);
  assert.deepEqual(Object.keys(n).sort(), ['behoeften', 'naam', 'plaats', 'type']);
  assert.equal(n.naam.length, 60); assert.equal(n.plaats.length, 60);
  assert.equal(n.type, 'restaurant'); assert.equal(n.behoeften.length, 8);
  assert.ok(n.behoeften.every(b => b.length === 120));
  n.behoeften[0] = 'anders';
  assert.equal(JSON.stringify(data), voor);
});

test('geweigerde intake laat bestaand bedrijf en gezag intact', () => {
  const i = intake();
  for (const data of [{ naam: 'Zaak', type: 'bestaat-niet' }, { naam: 'Zaak' }]) {
    const a = { accountId: 42, bedrijf: { naam: 'Bestaand', type: 'restaurant' } };
    const voor = JSON.stringify(a), r = i.zetBedrijf(a, data);
    assert.equal(r.status, 400); assert.ok(r.error);
    assert.equal(JSON.stringify(a), voor);
  }
  const a = { accountId: 42 };
  assert.equal(i.zetBedrijf(a, { naam: 'Zaak', type: 'restaurant', accountId: 77 }).ok, true);
  assert.equal(a.accountId, 42);
  assert.equal(a.gezaakt, undefined);
  assert.equal(a.bedrijf.type, 'restaurant');
  assert.equal(a.bedrijf.accountId, undefined);
});

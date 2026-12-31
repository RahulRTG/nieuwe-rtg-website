/* Privacycontracten blijven zichtbaar bij nieuwe capabilities, routegroei en
   ontbrekende velden. Veranderde of verdwenen testcode maakt de verklaring
   ongeldig. Een volledige verklaring is nooit productie- of uitvoeringsbewijs;
   expliciet niet leren blijft toegestaan. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { projecteer, velden } = require('../scripts/lib/securityos-privacycontracten');
const root = path.join(__dirname, '..');
function functie() {
  const pad = 'test/securityos-privacycontracten.test.js';
  return { id:'synthetisch', categorie:'proef', paden:['/api/proef'], privacyContract:{
    versie:1, paden:['/api/proef'], gegevenscategorieen:['etiket'], doelen:['contact tonen'],
    bevoegdheden:['eigenaar'], bewaartermijnen:[{ categorie:'etiket', seconden:60, grondslag:'proef' }],
    intrekking:{ grens:'voor uitlevering', wachtrijen:'opnieuw autoriseren', caches:'niet bewaren' },
    verwijdering:{ bron:'wissen', afleidingen:'wissen', backups:'wissen voor heropening' },
    aiGeheugen:{ leren:'verboden', context:'niet opnemen', geheugen:'niet opnemen' },
    testbewijs:[{ pad, sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(root, pad))).digest('hex') }],
    domeineigenaar:'synthetische eigenaar' } };
}
const meet = f => projecteer(root, [f])[0];
test('nieuwe capability krijgt zonder contract geen stilzwijgende dekking', () => {
  const f = functie(); delete f.privacyContract;
  const r = meet(f);
  assert.equal(r.contractVormGeldig, false);
  assert.equal(r.productievrijgave, false);
  for (const k of velden) { assert.equal(r.contract[k], null); assert.ok(r.fouten.includes(k)); }
});
test('volledig synthetisch contract verleent geen vrijgave of verplicht leren', () => {
  const r = meet(functie());
  assert.deepEqual(r.fouten, []);
  assert.equal(r.contractVormGeldig, true);
  assert.equal(r.productievrijgave, false);
  assert.equal(r.status, 'onafhankelijk bewijs vereist');
  assert.equal(r.contract.aiGeheugen.leren, 'verboden');
});
test('elk ontbrekend contractveld blokkeert afzonderlijk', () => {
  for (const k of velden) {
    const f = functie(); delete f.privacyContract[k];
    assert.ok(meet(f).fouten.includes(k), k);
  }
});
test('routegroei, onbekend leren en ontbrekende bewaartermijn blijven zichtbaar', () => {
  const f = functie(); f.paden.push('/api/nieuw');
  f.privacyContract.aiGeheugen.leren = 'automatisch';
  f.privacyContract.gegevenscategorieen.push('naam');
  assert.deepEqual(meet(f).fouten, ['paden', 'bewaartermijnen', 'aiGeheugen']);
});
test('verdwenen of veranderd testbestand en paden buiten testmap weigeren', () => {
  for (const wijzig of [b => { b.sha256 = '0'.repeat(64); },
    b => { b.pad = 'test/ontbrekende-privacyproef.test.js'; },
    b => { b.pad = '../test/securityos-privacycontracten.test.js'; }]) {
    const f = functie(); wijzig(f.privacyContract.testbewijs[0]);
    assert.ok(meet(f).fouten.includes('testbewijs'));
  }
});
test('lege gegevenscategorieen kunnen expliciet zijn zonder fictieve bewaartermijn', () => {
  const f = functie(); f.privacyContract.gegevenscategorieen = [];
  f.privacyContract.bewaartermijnen = [];
  assert.equal(meet(f).contractVormGeldig, true);
  assert.equal(meet(f).productievrijgave, false);
});

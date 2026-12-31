/* IJk de echte scenariostap: twee succesvolle antwoorden zijn geen twee
   betalingen. Een ontbrekende of dubbele grootboekregel moet wel rood zijn. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const bestand = path.resolve(__dirname, '../scripts/lib/voltooi/terplaatse.js');

async function herstel({ regels, status = [200, 200], paid = true, prijs = 75 }) {
  const module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(bestand, 'utf8'), { module, Date, require(id) {
    assert.equal(id, '../voltooiwereld');
    return { nieuwLid: async (_w, naam) => ({ token: naam }), inloggen: async () => 'lid', KANTOORWERELD: {} };
  } }, { filename: bestand });
  let idem, resultaat;
  const huur = { ref: 'HUUR-1', customerCodename: 'huurder', price: prijs, paid };
  const w = {
    async post(route, body) {
      if (route === '/api/supplier/roster') return { data: { staff: [{ role: 'manager', id: 'manager' }] } };
      if (route === '/api/supplier/login') return { data: { token: 'zaak' } };
      if (route === '/api/verhuur/aanbod') return { status: 200, data: { partners: [{ code: 'ISLAREN', autos: [1, 2, 3].map(id => ({ id, dagprijs: 75 })) }] } };
      if (route === '/api/huur/boek') { idem = body.idem; return { status: 200, data: { huur } }; }
      return { status: 200, data: {} };
    },
    async afgebroken() { return { afgebroken: true }; },
    async dubbel() { return status.map(s => ({ status: s, data: { ok: s === 200, boeking: huur } })); },
    async herstart() {},
    collectie(naam) {
      if (naam === 'boekingen') return [{ ...huur, idem }];
      if (naam === 'payBoekingen') return regels;
      throw new Error('onverwachte collectie ' + naam);
    }
  };
  const stop = new Error('stap gemeten');
  try {
    await module.exports.loop(w, async (_as, oms, doe) => {
      if (oms.startsWith('het verhuuraanbod')) await doe();
      if (!oms.startsWith('een afgebroken boeking')) return;
      resultaat = await doe();
      throw stop;
    });
  } catch (e) { if (e !== stop) throw e; }
  assert.ok(resultaat, 'de echte herstelstap is uitgevoerd');
  return resultaat;
}
const betaling = { ref: 'HUUR-1', soort: 'boeking', van: 'lid:huurder', naar: 'partner:ISLAREN', centen: 7500 };
const gevallen = [
  ['veilige herhaling met twee 200-antwoorden', {}, true],
  ['twee afschrijvingen ondanks twee 200-antwoorden', { regels: [betaling, betaling] }, false],
  ['geen geld geboekt', { regels: [] }, false],
  ['verkeerd bedrag', { regels: [{ ...betaling, centen: 7400 }] }, false],
  ['verkeerde huurder', { regels: [{ ...betaling, van: 'lid:ander' }] }, false],
  ['verkeerde ontvanger', { regels: [{ ...betaling, naar: 'partner:ANDER' }] }, false],
  ['andere boeking', { regels: [{ ...betaling, ref: 'HUUR-2' }] }, false],
  ['betaling teruggedraaid', { regels: [betaling, { ...betaling, soort: 'terug', van: betaling.naar, naar: betaling.van }] }, false],
  ['onbetaalde huur', { paid: false }, false],
  ['een betaalverzoek mislukt', { status: [200, 503] }, false],
  ['oud conflictantwoord maskeert ontbrekend geld', { status: [200, 409], regels: [] }, false]
];
for (const [naam, wijziging, verwacht] of gevallen) {
  test('Ter plaatse-fixture: ' + naam, async () => {
    const r = await herstel({ regels: [betaling], ...wijziging });
    assert.equal(r.klopt, verwacht, r.ziet);
  });
}

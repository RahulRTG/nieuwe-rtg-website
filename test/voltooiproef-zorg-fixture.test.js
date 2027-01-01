/* IJk de echte pakketstap met een kloppende som maar verkeerde ontvangers,
   ontbrekend geld of dubbele boekingen. Omschrijvingen zijn geen geldbewijs. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const bestand = path.resolve(__dirname, '../scripts/lib/voltooi/tabzorg.js');

async function meet(wijzig = () => {}) {
  const pb = { ref: 'PK-1', codenaam: 'ouder', paid: true,
    verdeling: { totaalCenten: 99500, zorgCenten: 18275, hotelCenten: 81225, zorgCode: 'ZORG', hotelCode: 'HOTEL' },
    betalingen: { zorg: { boeking: 'G-1', centen: 18275 }, hotel: { boeking: 'G-2', centen: 81225 } } };
  const regels = [
    { id: 'G-1', ref: pb.ref, soort: 'zorg', van: 'lid:ouder', naar: 'partner:ZORG', centen: 18275 },
    { id: 'G-2', ref: pb.ref, soort: 'zorg', van: 'lid:ouder', naar: 'partner:HOTEL', centen: 81225 }
  ];
  const zicht = regels.map(g => ({ id: g.id, soort: g.soort, oms: 'Pakket PK-1', centen: -g.centen, tegen: g.naar.replace('partner:', 'zaak ') }));
  const toestand = { pb, regels, zicht, status: 200, paid: true };
  wijzig(toestand);
  const module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(bestand, 'utf8'), { module, Date, require(id) {
    if (id === '../voltooiwereld') return { nieuwLid: async () => ({ token: 'ander' }), gebondenToestel: async () => ({}), inloggen: async () => 'ouder' };
    if (id === '../voltooigezin') return { GEZINSWERELD: {}, accountGezin: async () => ({ token: 'ouder' }) };
    if (id === '../voltooizorggeld') return { geldVan: () => ({ overzicht: async () => ({ codenaam: 'ouder' }), regels: async () => toestand.zicht }), vulWallet: async () => {}, pakketRegel: () => true };
    throw new Error('onverwachte import ' + id);
  } }, { filename: bestand });
  const w = {
    async post(route) {
      if (route === '/api/care/pakketten') return { status: 200, data: { pakketten: [{ id: 'herstel', tijden: ['10:00'] }] } };
      if (route === '/api/care/pakket/boek') return { status: 200, data: { pakket: { ref: 'PK-1' } } };
      if (route === '/api/care/pakket/betaal') return { status: toestand.status, data: {} };
      if (route === '/api/care/pakket/mijn') return { status: 200, data: { pakketten: [{ ref: 'PK-1', prijs: 995, paid: toestand.paid }] } };
      return { status: 200, data: {} };
    },
    collectie(naam) {
      if (naam === 'carePakketBoekingen') return [toestand.pb];
      if (naam === 'payBoekingen') return toestand.regels;
      throw new Error('onverwachte collectie ' + naam);
    }
  };
  let resultaat;
  const stop = new Error('stap gemeten');
  try {
    await module.exports.loop(w, async (_as, oms, doe) => {
      if (!oms.startsWith('het lid boekt een pakket')) return;
      resultaat = await doe();
      throw stop;
    });
  } catch (e) { if (e !== stop) throw e; }
  assert.ok(resultaat, 'de echte pakketstap is uitgevoerd');
  return resultaat;
}
const gevallen = [
  ['twee juiste betalingen zonder medische omschrijving', () => {}, true],
  ['zelfde som maar verkeerde ontvanger', w => { w.regels[1].naar = 'partner:ANDER'; }, false],
  ['verkeerde betaler', w => { w.regels[0].van = 'lid:ander'; }, false],
  ['bedragen verwisseld met dezelfde som', w => { [w.regels[0].centen, w.regels[1].centen] = [w.regels[1].centen, w.regels[0].centen]; }, false],
  ['ontbrekende betaling', w => { w.regels.pop(); }, false],
  ['dubbele betaling', w => { w.regels.push({ ...w.regels[0], id: 'G-3' }); }, false],
  ['andere pakketreferentie', w => { w.regels[0].ref = 'PK-2'; }, false],
  ['verkeerde betalingskoppeling', w => { w.pb.betalingen.hotel.boeking = 'G-1'; }, false],
  ['zichtbare ontvanger wijkt af', w => { w.zicht[0].tegen = 'zaak ANDER'; }, false],
  ['zichtbare som klopt maar verdeling wijkt af', w => { w.zicht[0].centen--; w.zicht[1].centen++; }, false],
  ['ontbrekende verdeling', w => { delete w.pb.verdeling; }, false],
  ['opslag niet betaald', w => { w.pb.paid = false; }, false],
  ['ledenbeeld niet betaald', w => { w.paid = false; }, false],
  ['betaling mislukt', w => { w.status = 503; }, false]
];
for (const [naam, wijzig, verwacht] of gevallen) {
  test('Zorgpakket-fixture: ' + naam, async () => {
    const r = await meet(wijzig);
    assert.equal(r.klopt, verwacht, r.ziet);
  });
}

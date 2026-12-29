/* Buiten Magnaat Test noemt RTG geen getal dat niemand heeft opgegeven: geen
   standaardpremie, geen aangenomen uurloon, geen betaalpas zonder uitgever.
   Het hele huis zonder voorbeelden staat in ./geen-demo.test.js.
   Draai los: node --test test/niets-bedacht.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');

const VLAGGEN = ['RTG_MAGNAAT_TEST', 'RTG_DEMO'];
const oud = Object.fromEntries(VLAGGEN.map(v => [v, process.env[v]]));
test.beforeEach(() => { for (const v of VLAGGEN) delete process.env[v]; });
test.after(() => { for (const v of VLAGGEN) if (oud[v] == null) delete process.env[v]; else process.env[v] = oud[v]; });
const schoon = (v, n) => String(v == null ? '' : v).trim().slice(0, n);

test('een verzekeraar verkoopt zijn eigen pakketten, tegen zijn eigen premie', async () => {
  const db = { data: { suppliers: [{ code: 'ECHT', name: 'Echte Polis' }] } }, kaartjes = [];
  const { polis } = require('../server/kern/planners')({ db, save() {}, crypto, schoon });
  const { zorgpolis } = require('../server/kern/zorgpolis').maakZorgpolis({ db, save() {}, crypto, schoon,
    keyVanCodenaam: () => ({ key: 'lid-1' }), walletVoeg: (k, w) => kaartjes.push(w), walletWegBron() {}, eigenPakketten: polis.zorgpakketten });
  const leeg = zorgpolis.overzicht('ECHT');
  assert.deepEqual(Object.keys(leeg.pakketten), [], 'niemand gaf een premie op, dus staat er geen');
  const nee = await zorgpolis.schrijfIn('ECHT', { codenaam: 'Testlid', pakket: 'basis' }, 'Ines');
  assert.equal(nee.status, 400); assert.match(nee.error, /Inrichting/);
  assert.equal(polis.inrichting.rijZet('ECHT', 'zorgpakketten', null, { naam: 'Zeker', premie: '141,50' }).ok, true);
  const ja = await zorgpolis.schrijfIn('ECHT', { codenaam: 'Testlid', pakket: 'Zeker' }, 'Ines');
  assert.deepEqual([ja.status, ja.maandpremie], [200, 141.5]);
  assert.equal(kaartjes[0].titel, 'Zorgpas (Zeker)', 'geen naam van een andere verzekeraar op de pas');
});

test('de boekhouder noemt zonder uurloon geen loonkosten', () => {
  const { cannedBoekhouder } = require('../server/kern/fiscaal/boekhouder')({ centen: x => x });
  const fin = { personeel: { uren: 12, uurloon: null, totaal: 0 } };
  const zonder = cannedBoekhouder('wat kost mijn personeel', fin, { naam: 'Nederland' });
  assert.match(zonder, /12 geklokte uren.*nog geen uurloon ingevuld/); assert.doesNotMatch(zonder, /€/);
});

test('Rahul zegt zonder model niets toe dat niemand uitvoert', () => {
  const { cannedAnswer } = require('../server/kern/ai/demoantwoorden');
  const reis = { dest: 'Lissabon', dates: '3 tot 8 mei', items: [] };
  for (const tier of ['rtg', 'lifestyle']) {
    assert.match(cannedAnswer('ja graag', tier, reis), /niets verstuurd en niets bevestigd/);
    for (const v of ['ja', 'hoe wordt het weer', 'heb ik een visum nodig', 'maak een dagplan', 'zoek een restaurant', 'maak een paklijst'])
      assert.doesNotMatch(cannedAnswer(v, tier, reis), /laat het (u|je) weten|ik stuur|zoek ik|houd ik|leg ik (u|je)|Zal ik/, v);
  }
});

test('de uitleg bij een app belooft geen dienst die de app niet heeft', () => {
  const { GIDS } = require('../server/kern/appgids');
  assert.doesNotMatch(JSON.stringify(GIDS), /twintigduizend|miljoen|in elke stad|Wij verzorgen inpakken|AI-scheidsrechter/);
});

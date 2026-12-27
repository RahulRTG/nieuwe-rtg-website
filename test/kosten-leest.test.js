/* DE KOSTENLAAG EN DE ECONOMIELAAG LEZEN ZONDER IETS AAN TE MAKEN (server/kern/eigenvak.js).

   De verbruiksgrens kijkt voor elke modelaanroep van het huis. Maakte dat kijken een leeg
   vak aan in db.data.kosten, dan was een lezing op PostgreSQL een schrijfactie die niemand
   had bevestigd, en eindigde het verzoek van een ander in een 500 (22 december 2026,
   test/marketing-model.pg.test.js). Hier staat het vast op de echte kostenlaag:
   - geen enkele lezer maakt iets aan, ook niet op een database zonder `kosten`;
   - elke schrijver bewaart wat hij zet, en een lezer ziet dat daarna;
   - een vak in de verkeerde vorm leest als leeg en wordt pas bij schrijven vervangen. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const haak = require('../server/kern/kosten/haak');

function laag(data = {}) {
  const db = { data }, bewaard = [];
  const save = () => bewaard.push(JSON.stringify(db.data.kosten));
  const klok = () => new Date('2026-12-22T10:00:00.000Z');
  const { economie } = require('../server/kern/economie')({ db, save, klok });
  const { kosten } = require('../server/kern/kosten')({ db, save, economie, klok, accounts: {}, keyVanCodenaam: () => null,
    bestandenOpslag: { bestandenOpslagPerLid: () => ({ 'lid:a': 4e9 }) }, geldPasprijzen: () => null, fonds: () => null });
  return { db, kosten, economie, bewaard };
}
const LEZERS = (k) => ({
  magUitgeven: () => haak.magUitgeven('lid:a'), grensVoor: () => k.grensVoor('lid:a'), grensStand: () => k.grensStand('lid:a'),
  tarieven: () => k.tarieven(), ontbrekendeTarieven: () => k.ontbrekendeTarieven(), posten: () => k.posten(), ontbrekendeNota: () => k.ontbrekendeNota(),
  periodeStand: () => k.periodeStand(), vooruitblik: () => k.vooruitblik(null, 'lid:a'), trefzekerheid: () => k.trefzekerheid(),
  leveranciersfacturen: () => k.leveranciersfacturen(), voorDrager: () => k.voorDrager(null, 'lid:a'), alleDragers: () => k.alleDragers(),
  afstemming: () => k.afstemming(), verdeling: () => k.verdeling(), dekkingHuis: () => k.dekkingHuis(), beleid: () => k.beleid(),
  voorstel: () => k.voorstel(), standVoor: () => k.standVoor(null, 'lid:a'), ronde: () => k.ronde('2026-11'), laatstePeiling: () => k.laatstePeiling(),
  herkomst: () => k.herkomst(null, 'lid:a')
});

test('1. geen enkele lezer maakt iets aan', () => {
  const { db, kosten, bewaard } = laag();
  const voor = JSON.stringify(db.data);
  for (const [naam, lees] of Object.entries(LEZERS(kosten))) { lees(); assert.equal(JSON.stringify(db.data), voor, naam + ' schreef terwijl hij las'); }
  assert.deepEqual(bewaard, []);
});

test('2. elke schrijver bewaart zijn vak, en de lezers zien het', () => {
  const { db, kosten, bewaard } = laag();
  const goed = (r) => { assert.equal(r.ok, true, JSON.stringify(r)); return r; };
  const lf = goed(kosten.leveranciersfactuurZet({ leverancier: 'Stroom BV', nummer: 'S-1', periode: '2026-11', centen: 5000, door: 'Kantoor' }));
  goed(kosten.tariefZet('verzoek', 100, 'Contract 2026', 'Kantoor'));
  goed(kosten.postZet('2026-11', 'stroom', 5000, '', 'Kantoor', lf.factuur.id));
  goed(kosten.grensZet('lid:a', { plafondCenten: 900 }, 'zelf', 'Lid'));
  goed(kosten.peilOpslag(true));
  goed(kosten.vooruitblikVastleggen());
  const pas = kosten.beleid().find((b) => !b.vast);
  goed(kosten.beleidZet(pas.pas, pas.stand === 'inbegrepen' ? 'doorbelasten' : 'inbegrepen', 'Een proef met deze pas.', 'Eigenaar'));
  goed(kosten.periodeVerklaar('2026-11', 'onverdeeld:stroom', 'Er was nog geen verbruik.', 'Kantoor'));
  goed(kosten.periodeSluit('2026-11', 'Kantoor'));
  assert.deepEqual(['leveranciersfacturen', 'tarieven', 'huisrekening', 'grenzen', 'peilingen', 'vooruitblik', 'beleid', 'perioden'].filter((v) => !db.data.kosten[v]), []);
  assert.equal(bewaard.at(-1), JSON.stringify(db.data.kosten), 'alles wat er staat is ook bewaard');
  assert.equal(kosten.leveranciersfacturen('2026-11').length, 1);
  assert.equal(kosten.tarieven().find((t) => t.soort === 'verzoek').perEenheid, 100);
  assert.equal(kosten.posten('2026-11')[0].centen, 5000);
  assert.equal(kosten.grensVoor('lid:a').plafond.centen, 900);
  assert.equal(kosten.laatstePeiling().dragers, 1);
  assert.ok(kosten.beleid().find((b) => b.pas === pas.pas).verzet);
  assert.equal(kosten.periodeStand('2026-11').stand, 'gesloten');
});

test('3. dezelfde afspraak in de economielaag eronder: relaties en identiteiten', () => {
  const { db, economie, bewaard } = laag();
  const lees = () => [economie.relaties(), economie.relatiejournaal(), economie.identiteiten(), economie.relatieVoor('rtg-intern', 'pro'), economie.wereldVanDrager('lid:a')];
  lees();
  assert.deepEqual(db.data, {});
  assert.equal(economie.relatieWeg({ van: 'rtg-intern', naar: 'pro', reden: 'Bestaat niet eens.' }).status, 404);
  assert.equal(economie.identiteitWeg({ drager: 'zaak:X' }).status, 404);
  assert.deepEqual(db.data, {}, 'een weigering maakt ook niets aan');
  const [a, b] = economie.werelden().map((w) => w.id);
  assert.equal(economie.relatieZet({ van: a, naar: b, grondslag: 'Overeenkomst 2026-1', plafondCenten: 1000, door: 'Bestuur' }).ok, true);
  assert.deepEqual([economie.relaties().length, economie.relatiejournaal().length, !!economie.relatieVoor(a, b), bewaard.length], [1, 1, true, 1]);
  assert.equal(economie.relatieWeg({ van: a, naar: b, reden: 'De overeenkomst is voorbij.' }).ok, true);
  assert.deepEqual([economie.relaties().length, economie.relatiejournaal().length], [0, 2]);
});

test('4. een vak in de verkeerde vorm leest als leeg, en pas de schrijver zet het recht', () => {
  const { db, kosten } = laag({ kosten: { grenzen: 'stuk', leveranciersfacturen: { niet: 'een lijst' } } });
  assert.equal(kosten.grensVoor('lid:a').plafond, null);
  assert.deepEqual(kosten.leveranciersfacturen(), []);
  assert.deepEqual(db.data.kosten, { grenzen: 'stuk', leveranciersfacturen: { niet: 'een lijst' } });
  kosten.grensZet('lid:a', { plafondCenten: 500 }, 'kantoor', 'Kantoor');
  assert.equal(db.data.kosten.grenzen['lid:a'].kantoor.plafondCenten, 500);
});

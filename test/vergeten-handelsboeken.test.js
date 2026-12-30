/* NA "VERWIJDER MIJN ACCOUNT" STAAT ZIJ OOK NIET MEER IN DE BOEKEN VAN DE HANDEL EN DE HULP
   (server/kern/vergeten/handelsboeken.js).

   Negen collecties die geen vergeetbestand noemde. De ergste: een bestelling van het eigen merk
   bewaart de ECHTE naam en het e-mailadres van het lid, buiten de kluis.

   De toets vult elke collectie met een rij van haar en een rij van een ander, wist haar, en
   veegt dan door de hele opslag: haar sleutel, codenaam, naam, e-mailadres en eigen woorden
   mogen nergens meer staan, en van de ander is niets veranderd.

   ZAKT OP: haal een regel uit REGELS in handelsboeken.js en de bezem vindt haar in die collectie;
   haal de aanroep uit server/kern/vergeten.js en de laatste toets zakt. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ZIJ = { key: 'user-41', codenaam: 'Stille Havik 47C9', email: 'wilma@voorbeeld.test', naam: 'Wilma de Zeiler', accountId: 41 };
const HIJ = { key: 'user-410', codenaam: 'Rustige Uil 11AB', email: 'bram@voorbeeld.test', naam: 'Bram Jansen', accountId: 410 };

function vul(w, merk) {
  return {
    winkelBestellingen: { id: 'w' + w.accountId, product: 'ring', productNaam: 'RTG Ring', aantal: 1, contactName: w.naam, email: w.email, note: merk + ' graag voor vrijdag', kanaal: 'lid', status: 'nieuw', leverancier: 'BOER', at: '2026-12-01T10:00:00.000Z' },
    groothandelOrders: { ref: 'GH' + w.accountId, groothandelCode: 'GROOT', klant: { soort: 'lid', id: w.key, naam: w.codenaam }, regels: [{ id: 'p1', aantal: 2 }], subtotaal: 24, status: 'aangevraagd' },
    verkoopDeals: { ref: 'KO' + w.accountId, soort: 'koop', supplierCode: 'AUTO', key: w.key, codenaam: w.codenaam, status: 'aangevraagd', bod: 18000, prijs: 18000,
      wens: merk + ' liefst zaterdag', adres: merk + 'straat 1', inruil: { merk: 'Volvo', model: 'V60', kenteken: merk, taxatie: 4000 },
      contract: { tekst: 'Koper ' + w.codenaam + ' koopt de auto.', getekend: { at: '2026-12-02T10:00:00.000Z', naam: w.naam } } },
    contracten: { ref: 'RTG-C-' + w.accountId, soort: 'verhuur', supplierCode: 'HUUR', titel: 'Huur boot', tekst: 'Huurder ' + w.codenaam + ' huurt de boot.', velden: [{ label: 'adres', waarde: merk }],
      partij: { kind: 'lid', key: w.key, codename: w.codenaam }, status: 'wacht', tekenZaak: null, tekenPartij: { naam: w.naam, at: '2026-12-02T10:00:00.000Z' }, gesloten: null },
    verzekerde: { id: 'v' + w.accountId, pas: 'SEG-' + w.accountId, codenaam: w.codenaam, memberKey: w.key, pakket: 'basis', sinds: '2026-01-01', status: 'actief' },
    declaratie: { id: 'd' + w.accountId, pas: 'SEG-' + w.accountId, codenaam: w.codenaam, omschrijving: merk + ' fysiotherapie', bedrag: 60, status: 'ingediend' },
    synergieKopen: { idem: 'k' + w.accountId, codenaam: w.codenaam, dealId: 'syn1', at: '2026-12-01T10:00:00.000Z' },
    codekoppeling: { soort: 'stichting', key: w.key, codenaam: w.codenaam, sinds: '2026-12-01', aantal: 1 },
    balieKlachten: { id: 'k' + w.accountId, lidId: w.accountId, codenaam: w.codenaam, soort: 'anders', tekst: merk + ' ik wacht al drie weken', status: 'open' },
    serviceZaken: { id: 'z' + w.accountId, melder: w.key, titel: merk + ' mijn bestelling kwam niet', stand: 'nieuw',
      tijdlijn: [{ wat: 'geopend', door: 'melder', tekst: merk + ' mijn bestelling kwam niet' }, { wat: 'bericht', van: 'melder', tekst: merk + ' ik woon op nummer 12' },
        { wat: 'bericht', van: 'medewerker', tekst: 'Dag ' + w.codenaam + ', wij zoeken het uit.' }] }
  };
}

function opzet() {
  const a = vul(ZIJ, 'WILMAPROEF'), b = vul(HIJ, 'BRAMPROEF');
  const db = { data: {
    winkelBestellingen: [a.winkelBestellingen, b.winkelBestellingen],
    groothandelOrders: [a.groothandelOrders, b.groothandelOrders],
    verkoopDeals: [a.verkoopDeals, b.verkoopDeals],
    contracten: [a.contracten, { ref: 'lidmaatschap', accountId: 99 }, b.contracten],
    zorgpolis: { SEGUR: { verzekerden: [a.verzekerde, b.verzekerde], declaraties: [a.declaratie, b.declaratie] } },
    synergieKopen: [a.synergieKopen, b.synergieKopen],
    codekoppelingen: { aaa: a.codekoppeling, bbb: b.codekoppeling },
    balieKlachten: [a.balieKlachten, b.balieKlachten],
    serviceZaken: [a.serviceZaken, b.serviceZaken]
  } };
  const bel = [];
  const boeken = require('../server/kern/vergeten/handelsboeken')({ db, accounts: { emailOf: acc => acc.email }, notifySupplier: (code, m) => bel.push({ code, ...m }) });
  return { db, bel, boeken };
}
const SESSIE = { key: ZIJ.key, codename: ZIJ.codenaam, account: { id: ZIJ.accountId, email: ZIJ.email } };
// user-41 mag niet matchen in user-410
const staatErIn = (tekst, w, merk) => [new RegExp(w.key + '(?![0-9])'), w.codenaam, w.email, w.naam, merk].filter(x => (x instanceof RegExp ? x.test(tekst) : tekst.includes(x))).map(String);

test('vooraf staat zij in alle negen de collecties (anders bewijst de bezem niets)', () => {
  const { db, boeken } = opzet();
  for (const tak of boeken.HANDELSBOEKEN) {
    assert.ok(Object.hasOwn(db.data, tak), tak + ' ontbreekt in de opzet');
    assert.ok(staatErIn(JSON.stringify(db.data[tak]), ZIJ, 'WILMAPROEF').length, 'zij staat niet in ' + tak);
  }
});

test('na het wissen staat zij nergens meer: geen sleutel, codenaam, naam, e-mailadres of eigen woorden', () => {
  const { db, boeken } = opzet();
  const uit = boeken.wisHandelsboeken(ZIJ.key, ZIJ.codenaam, SESSIE);
  for (const tak of boeken.HANDELSBOEKEN) {
    assert.ok(uit[tak] >= 1, tak + ' raakte geen rij');
    assert.deepEqual(staatErIn(JSON.stringify(db.data[tak]), ZIJ, 'WILMAPROEF'), [], 'zij staat nog in ' + tak);
  }
});

test('de administratie van de zaak blijft: wat er is verkocht, voor hoeveel, en wat er is besloten', () => {
  const { db, boeken } = opzet();
  boeken.wisHandelsboeken(ZIJ.key, ZIJ.codenaam, SESSIE);
  const d = db.data;
  assert.equal(d.winkelBestellingen.length, 2);
  assert.equal(d.winkelBestellingen[0].productNaam, 'RTG Ring');
  assert.equal(d.groothandelOrders[0].subtotaal, 24);
  assert.equal(d.verkoopDeals[0].prijs, 18000);
  assert.equal(d.verkoopDeals[0].inruil.taxatie, 4000, 'het bedrag van de taxatie is van de zaak');
  assert.equal(d.zorgpolis.SEGUR.verzekerden[0].status, 'beeindigd', 'een pas zonder mens is niet meer actief');
  assert.equal(d.zorgpolis.SEGUR.declaraties[0].bedrag, 60);
  assert.equal(d.balieKlachten[0].status, 'open');
  assert.equal(d.serviceZaken[0].tijdlijn[2].tekst, 'Dag (verwijderd), wij zoeken het uit.', 'het antwoord van de medewerker blijft, zonder haar naam');
  assert.equal(Object.keys(d.codekoppelingen).length, 1, 'een koppeling aan niemand bewijst niets en gaat weg');
});

test('van een ander verandert er niets, ook niet als zijn sleutel met de hare begint', () => {
  const { db, boeken } = opzet();
  const voor = JSON.stringify(vul(HIJ, 'BRAMPROEF'));
  boeken.wisHandelsboeken(ZIJ.key, ZIJ.codenaam, SESSIE);
  const d = db.data;
  const na = JSON.stringify({ winkelBestellingen: d.winkelBestellingen[1], groothandelOrders: d.groothandelOrders[1], verkoopDeals: d.verkoopDeals[1],
    contracten: d.contracten[2], verzekerde: d.zorgpolis.SEGUR.verzekerden[1], declaratie: d.zorgpolis.SEGUR.declaraties[1], synergieKopen: d.synergieKopen[1],
    codekoppeling: d.codekoppelingen.bbb, balieKlachten: d.balieKlachten[1], serviceZaken: d.serviceZaken[1] });
  assert.equal(na, voor);
});

test('wat nog loopt hoort de zaak, zonder te horen wie het was', () => {
  const { bel, boeken } = opzet();
  boeken.wisHandelsboeken(ZIJ.key, ZIJ.codenaam, SESSIE);
  assert.deepEqual(bel.map(b => b.code).sort(), ['AUTO', 'BOER', 'GROOT', 'HUUR']);
  assert.deepEqual(staatErIn(JSON.stringify(bel), ZIJ, 'WILMAPROEF'), []);
});

test('een tweede keer wissen is geen fout en raakt niets meer', () => {
  const { db, boeken } = opzet();
  boeken.wisHandelsboeken(ZIJ.key, ZIJ.codenaam, SESSIE);
  const na = JSON.stringify(db.data);
  const uit = boeken.wisHandelsboeken(ZIJ.key, ZIJ.codenaam, SESSIE);
  assert.equal(JSON.stringify(db.data), na);
  assert.equal(Object.values(uit).reduce((a, b) => a + b, 0), 0);
});

test('de wisroute roept dit ook echt aan', () => {
  const bron = fs.readFileSync(path.join(__dirname, '../server/kern/vergeten.js'), 'utf8');
  assert.match(bron, /wisHandelsboeken\(key, codenaam, sessie\)/);
});

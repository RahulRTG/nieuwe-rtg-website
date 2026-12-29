/* BankingOS leest het bestand van de bank zelf (server/kern/bankingos/bankbestand.js). */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const B = require('../server/kern/bankingos/bankbestand'), L = require('../server/kern/bankingos/lijstafstemming');
const { camt, mt, bestand } = require('./lib/bankbestanden');
const lees = (t, naam, set) => B.lees(bestand(t, naam, set), '2027-01');
const kort = r => { assert.equal(r.error, undefined); return r.rijen.map(x => [x.ref, x.centen]); };

test('camt.053 in de oude en de nieuwe versie geeft dezelfde regels', () => {
  const regels = [{ ref: 'A-1', c: -1250 }, { ref: 'B-2', c: 100001 }];
  for (const versie of ['02', '08', '13']) {
    const r = lees(camt({ versie, regels })); assert.deepEqual(kort(r), [['A-1', -1250], ['B-2', 100001]]);
    assert.equal(r.bestand.vorm, 'camt.053.001.' + versie); assert.equal(r.bestand.saldocontrole, true); assert.deepEqual(r.bestand.rekeningen, ['…1234']);
  }
});
test('de vingerafdruk is die van het bestand op schijf, en een tegenpartij reist niet mee', () => {
  const t = camt({ regels: [{ ref: 'A', c: 1 }] }), r = lees(t);
  assert.equal(r.bestand.sha256, crypto.createHash('sha256').update(t).digest('hex'));
  assert.doesNotMatch(JSON.stringify(r), /Tegenpartij|NL00SYNT/);
});
test('een verzamelboeking valt uiteen als de delen het geheel zijn, en anders niet', () => {
  const delen = [{ ref: 'X', c: 300 }, { ref: 'Y', c: 200 }];
  assert.deepEqual(kort(lees(camt({ regels: [{ c: -500, eigen: 'BATCH', delen }] }))), [['X', -300], ['Y', -200]]);
  assert.deepEqual(kort(lees(camt({ regels: [{ c: -501, eigen: 'BATCH', delen }] }))), [['BATCH', -501]]);
});
test('zonder echte referentie geldt die van de bank; een storno heet terugbetaling', () => {
  const r = lees(camt({ regels: [{ ref: 'NOTPROVIDED', bank: 'BNK9', c: 5 }, { ref: 'NOTPROVIDED', c: 6 }, { ref: 'C', c: -7, omgekeerd: true }] }));
  assert.deepEqual(kort(r), [['BNK9', 5], ['', 6], ['C', -7]]); assert.equal(r.rijen[2].soort, 'terugbetaling');
});
test('alleen geboekt, en alleen uit de gekozen maand; wat afvalt wordt geteld', () => {
  const r = lees(camt({ regels: [{ ref: 'A', c: 1 }, { ref: 'P', c: 2, sts: 'PDNG' }, { ref: 'F', c: 3, dag: '2027-02-01' }] }));
  assert.deepEqual(kort(r), [['A', 1]]); assert.equal(r.bestand.nietGeboekt, 1); assert.equal(r.bestand.buitenMaand, 1);
  assert.match(lees(camt({ regels: [{ ref: 'F', c: 3, dag: '2027-02-01' }] })).error, /geen geboekte regels uit 2027-01/);
});
test('een afschrift dat niet sluit, dubbel is of een gat heeft wordt geweigerd', () => {
  assert.match(lees(camt({ regels: [{ ref: 'A', c: 1 }], eind: 100002 })).error, /sluit niet/);
  const een = camt({ regels: [{ ref: 'A', c: 1 }] }), plak = twee => een.replace('</Stmt></BkTo', '</Stmt>' + /<Stmt>.*<\/Stmt>/.exec(twee)[0] + '</BkTo');
  assert.match(lees(plak(een)).error, /twee keer/);
  assert.match(lees(plak(camt({ id: 'S2', begin: 5, regels: [{ ref: 'B', c: 1 }] }))).error, /sluit niet aan/);
  assert.equal(kort(lees(plak(camt({ id: 'S2', begin: 100001, regels: [{ ref: 'B', c: 1 }] })))).length, 2);
});
test('een ander bericht, een DOCTYPE en een vreemde tekenset komen er niet in', () => {
  const t = camt({ regels: [{ ref: 'A', c: 1 }] });
  assert.match(lees(t.replace(/camt\.053/g, 'camt.052')).error, /geen camt\.053/);
  assert.match(lees(t.replace('<Document', '<!DOCTYPE x [<!ENTITY a "b">]><Document')).error, /DOCTYPE/);
  assert.match(lees(t.replace('UTF-8', 'UTF-16')).error, /tekenset/);
  assert.equal(lees(t.replace('UTF-8', 'ISO-8859-1').replace('>A<', '>Aé<'), 'x.xml', 'latin1').rijen[0].ref, 'Aé');
  for (const kapot of [null, {}, { data: '' }, { data: '###' }, { data: 'A'.repeat(8e6) }]) assert.equal(B.lees(kapot, '2027-01').status, 400);
});
test('MT940: tekens, storno, jaarwisseling en de referentie uit het vrije veld', () => {
  const r = lees(mt([':61:2701040104D12,50NTRFNONREF//BANK1', ':86:/TRTP/SEPA OVERBOEKING/EREF/INV/2027\r\n-1/REMI/huur',
    ':61:270105C10,00NTRFKLANT2//B2', ':86:EREF+DUITS7SVWZ+tekst', ':61:270106RC5,NTRFR3', ':61:270107RD7,5NTRFR4', ':61:2612311231C0,NTRFOUD'], 'C270131EUR1000,00'), 'p.sta');
  assert.deepEqual(kort(r), [['INV/2027-1', -1250], ['DUITS7', 1000], ['R3', -500], ['R4', 750]]);
  assert.equal(r.bestand.buitenMaand, 1); assert.equal(r.rijen[2].soort, 'terugbetaling'); assert.equal(r.bestand.vorm, 'MT940');
  assert.equal(lees(mt([':61:2701010102C0,NTRFA'], undefined, '{1:F01X}{2:I940Y}{4:\r\n')).rijen[0].datum, '2027-01-02');
  assert.match(lees(mt([':61:270104D12,50NTRFA'])).error, /sluit niet/);
  assert.match(lees(mt([':61:onzin'])).error, /niet leesbaar/);
});
test('CSV: duidelijke bedragen wel, dubbelzinnige niet', () => {
  const c = b => lees('referentie;bedrag;valuta;datum\nA;' + b + ';EUR;2027-01-02\n', 'p.csv');
  for (const [t, n] of [['1.234,56', 123456], ['1,234.56', 123456], ['-2,5', -250], ['3', 300], ['1.234.567', 123456700]]) assert.deepEqual(kort(c(t)), [['A', n]], t);
  assert.match(c('1.234').error, /twee dingen/); assert.match(c('1,234').error, /Regel 2/); assert.match(c('abc').error, /geen geldig bedrag/); assert.match(c('1,234,5').error, /geldig/);
  assert.equal(c('1').bestand.saldocontrole, false);
});
test('camt.053 en MT940 van dezelfde maand sluiten op elkaar', () => {
  const a = lees(camt({ regels: [{ ref: 'A', c: -1250, dag: '2027-01-04' }] })), b = lees(mt([':61:2701040104D12,50NTRFA'], 'C270131EUR987,50'));
  assert.equal(L.vergelijk(a.rijen, b.rijen).verschillen.length, 0);
});
test('negenduizend regels lezen blijft vlot', () => {
  const t = camt({ regels: Array.from({ length: 9000 }, (_, i) => ({ ref: 'R' + i, c: i + 1 })) }), nu = Date.now();
  assert.equal(kort(lees(t)).length, 9000); assert.ok(Date.now() - nu < 5000, (Date.now() - nu) + ' ms');
});

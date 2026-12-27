/* Vindbaarheid in de RTG-browser (server/kern/webmaker-blader.js en
   server/kern/webmaker-vindbaar.js, MARKETING.md par. 3.5). Deze toets houdt vast:
     - de volgorde hangt aan de TEKST: titel boven adres boven trefwoord boven
       beschrijving, en bezoekcijfers tellen niet mee;
     - elk woord moet raken, en `waarom` zegt waar;
     - zoeken telt alleen verschenen sites per dag; vrije zoektekst wordt
       ook na herhaling nooit bewaard of doorgegeven;
     - oude vrije termen worden niet gelezen en bij een bestaande mutatie gewist;
     - offline sites komen niet in de resultaten, en wissen laat niets achter.
   Draai: node --test test/webvindbaar.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('../server/kern/webmaker-vindbaar');

const slug = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function wereld() {
  const s = { lijst: [
    { id: 'a', titel: 'Wild en Wijn', adres: 'wild-en-wijn', online: true, bezoeken: 1 },
    { id: 'b', titel: 'Het Stille Huis', adres: 'stille-huis', online: true, bezoeken: 900 },
    { id: 'c', titel: 'Wijnbar Noord', adres: 'wijnbar-noord', online: true, bezoeken: 50 },
    { id: 'd', titel: 'Offline Wijn', adres: 'offline-wijn', online: false, bezoeken: 0 }
  ] };
  let saves = 0, bewaard = null;
  const vindbaar = V({ store: () => s, kijk: () => s });
  const blader = require('../server/kern/webmaker-blader')({ kijk: () => s, save: () => { saves++; bewaard = structuredClone(s); }, slug, publiek: (d) => d, vindbaar });
  return { s, vindbaar, blader, saves: () => saves, bewaard: () => bewaard };
}

test('1. titel boven trefwoord boven beschrijving, en bezoeken tellen niet', () => {
  const { vindbaar, blader } = wereld();
  vindbaar.zet('b', { beschrijving: 'Een stil restaurant met een eigen wijnkelder.', trefwoorden: ['wijn', 'kelder'] }, 'mgr');
  const r = blader.zoek('wijn');
  assert.deepEqual(r.map((x) => x.adres), ['wijnbar-noord', 'wild-en-wijn', 'stille-huis']);
  assert.deepEqual(r.find((x) => x.adres === 'stille-huis').waarom, ['trefwoord']);
  assert.ok(!r.some((x) => x.adres === 'offline-wijn'), 'offline blijft buiten de resultaten');
  assert.equal(r.find((x) => x.adres === 'stille-huis').beschrijving, 'Een stil restaurant met een eigen wijnkelder.');
});

test('2. elk woord moet raken; de beschrijving vindt wat de titel niet zegt', () => {
  const { vindbaar, blader } = wereld();
  vindbaar.zet('b', { beschrijving: 'Rustig dineren aan het water.', trefwoorden: [] }, 'mgr');
  assert.deepEqual(blader.zoek('dineren water').map((x) => x.adres), ['stille-huis']);
  assert.deepEqual(blader.zoek('dineren bergen'), []);
  assert.deepEqual(blader.zoek('dineren water')[0].waarom, ['beschrijving']);
});

test('3. de hele titel staat bovenaan', () => {
  const { blader } = wereld();
  assert.equal(blader.zoek('wijnbar noord')[0].adres, 'wijnbar-noord');
  assert.equal(blader.zoek('Wild en Wijn')[0].adres, 'wild-en-wijn');
});

test('4. zoeken telt verschenen sites per dag, zonder vrije zoektekst', () => {
  const { s, blader, vindbaar, saves } = wereld();
  blader.zoek('wijn');
  blader.zoek('wijn');
  const dag = require('../server/kern/tijdzone').datumIn(new Date());
  assert.deepEqual(vindbaar.verschenen('a'), [{ dag, aantal: 2 }]);
  assert.deepEqual(vindbaar.verschenen('b'), []);
  blader.zoek('oesterbar');
  blader.zoek('Oesterbar ');
  assert.equal('leeg' in s.vindbaar, false);
  assert.equal(JSON.stringify(s).includes('oesterbar'), false);
  assert.equal(saves(), 4);
  assert.equal(JSON.stringify(s.vindbaar).includes('zoeker'), false);
});

test('5. namen, medicatie, adressen en herhaling worden nooit als zoektekst bewaard', () => {
  const { s, blader, bewaard } = wereld();
  for (const q of ['jan de vries', 'sertraline', 'dorpsstraat 42', 'jan.de.vries@rtg', 'ik zoek een plek voor vanavond']) {
    for (let i = 0; i < 10; i++) assert.deepEqual(blader.zoek(q), []);
    assert.equal(JSON.stringify(s).includes(q), false, q);
    assert.equal(JSON.stringify(bewaard()).includes(q), false, 'ook de save krijgt geen vrije zoektekst');
  }
  assert.equal(s.vindbaar, undefined, 'lege zoekopdrachten leggen geen trefwoordenopslag aan');
});

test('6. oude vrije termen boven de eerdere drempel blijven onzichtbaar; zoeken ruimt ze gericht op', () => {
  const { s, blader, vindbaar, saves, bewaard } = wereld();
  s.vindbaar = { sites: { a: { beschrijving: 'Wild.', trefwoorden: ['wild'], verschenen: { '2026-12-19': 7 } } },
    leeg: { 'jan de vries': 99, sertraline: 20, 'dorpsstraat 42': 10 } };
  const voor = structuredClone(s), n = saves();
  assert.equal(vindbaar.leeg, undefined, 'er is geen ingang die vrije termen projecteert');
  assert.equal(vindbaar.van('a').beschrijving, 'Wild.');
  assert.deepEqual(vindbaar.verschenen('a'), [{ dag: '2026-12-19', aantal: 7 }]);
  assert.deepEqual(s, voor, 'lezen verricht geen migratie of andere mutatie');
  assert.equal(saves(), n);
  assert.deepEqual(blader.zoek('nog een naam'), []);
  assert.equal('leeg' in s.vindbaar, false);
  assert.equal('leeg' in bewaard().vindbaar, false, 'de bestaande zoekmutatie bewaart de gerichte opruiming');
  assert.deepEqual(s.vindbaar.sites, voor.vindbaar.sites, 'site-inhoud en echte tellingen blijven staan');
  assert.equal(saves(), n + 1);
});

test('7. trefwoorden worden geschoond en begrensd, en wissen laat niets achter', () => {
  const { s, vindbaar } = wereld();
  const r = vindbaar.zet('a', { beschrijving: '  Wild  uit de streek. ', trefwoorden: ['Wild', 'wild', 'x', 'a;b', 'een twee drie vier'] }, 'mgr');
  assert.deepEqual(r.trefwoorden, ['wild']);
  assert.equal(r.beschrijving, 'Wild uit de streek.');
  assert.equal(vindbaar.zet('a', {}, 'mgr').error.length > 0, true);
  vindbaar.wis('a');
  assert.equal(vindbaar.van('a'), null);
  assert.equal('a' in s.vindbaar.sites, false);
});

test('8. ook bestaande trefwoord- en wismutaties verwijderen alleen de oude vrije termen', () => {
  for (const mutatie of ['zet', 'wis']) {
    const { s, vindbaar } = wereld();
    s.vindbaar = { sites: { b: { beschrijving: 'Eigen inhoud.', trefwoorden: [], verschenen: { '2026-12-19': 4 } } }, leeg: { sertraline: 100 } };
    const ander = structuredClone(s.vindbaar.sites.b);
    if (mutatie === 'zet') vindbaar.zet('a', { beschrijving: 'Wild.' }, 'mgr');
    else vindbaar.wis('a');
    assert.equal('leeg' in s.vindbaar, false);
    assert.deepEqual(s.vindbaar.sites.b, ander);
  }
});

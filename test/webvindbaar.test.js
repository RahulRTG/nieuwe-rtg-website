/* Vindbaarheid in de RTG-browser (server/kern/webmaker-blader.js en
   server/kern/webmaker-vindbaar.js, MARKETING.md par. 3.5). Deze toets houdt vast:
     - de volgorde hangt aan de TEKST: titel boven adres boven trefwoord boven
       beschrijving, en bezoekcijfers tellen niet mee;
     - elk woord moet raken, en `waarom` zegt waar;
     - zoeken telt verschenen sites per dag en lege zoekwoorden huisbreed,
       zonder zoeker, en een lege zoekopdracht die op een naam of zin lijkt
       wordt niet bewaard;
     - een leeg zoekwoord verschijnt pas vanaf de drempel;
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
  let saves = 0;
  const vindbaar = V({ store: () => s, kijk: () => s });
  const blader = require('../server/kern/webmaker-blader')({ kijk: () => s, save: () => { saves++; }, slug, publiek: (d) => d, vindbaar });
  return { s, vindbaar, blader, saves: () => saves };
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

test('4. zoeken telt verschenen sites per dag, en een lege zoekopdracht huisbreed', () => {
  const { s, blader, vindbaar, saves } = wereld();
  blader.zoek('wijn');
  blader.zoek('wijn');
  const dag = require('../server/kern/tijdzone').datumIn(new Date());
  assert.deepEqual(vindbaar.verschenen('a'), [{ dag, aantal: 2 }]);
  assert.deepEqual(vindbaar.verschenen('b'), []);
  blader.zoek('oesterbar');
  blader.zoek('Oesterbar ');
  assert.equal(s.vindbaar.leeg.oesterbar, 2);
  for (let i = 0; i < 2; i++) blader.zoek('constructor');   // ook een woord dat elk object al kent is gewoon een woord
  assert.equal(Object.assign({}, s.vindbaar.leeg).constructor, 2);
  assert.equal(saves(), 6);
  assert.equal(JSON.stringify(s.vindbaar).includes('zoeker'), false);
});

test('5. een lege zoekopdracht die op een naam, zin of adres lijkt, wordt niet bewaard', () => {
  const { s, blader } = wereld();
  blader.zoek('jan.de.vries@rtg');
  blader.zoek('ik zoek een plek voor vanavond');
  assert.deepEqual(Object.keys((s.vindbaar || {}).leeg || {}), []);
  assert.equal(V.schoonTerm('Oesterbar  Zuid'), 'oesterbar zuid');
});

test('6. een leeg zoekwoord verschijnt pas vanaf de drempel', () => {
  const { blader, vindbaar } = wereld();
  for (let i = 1; i < vindbaar.DREMPEL; i++) blader.zoek('oesterbar');
  assert.deepEqual(vindbaar.leeg(), []);
  blader.zoek('oesterbar');
  assert.deepEqual(vindbaar.leeg(), [{ term: 'oesterbar', aantal: vindbaar.DREMPEL }]);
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

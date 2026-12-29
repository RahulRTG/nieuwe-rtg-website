'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const schoon = (s, n) => String(s || '').slice(0, n);

test('service-inzage schept geen zakenbak; werkelijk openen blijft bewaard', () => {
  const db = { data: {} }; let saves = 0;
  const z = require('../server/kern/service/zaak')({ db, save: () => ++saves, crypto: require('node:crypto') });
  assert.deepEqual(z.lijst({ melder: 'user-1' }), []);
  assert.equal(z.vind('onbekend'), null);
  assert.equal(z.dossier('onbekend').status, 404);
  assert.equal(z.tel().open, 0);
  assert.deepEqual(db.data, {}); assert.equal(saves, 0);
  const uit = z.open({ melder: 'user-1', titel: 'Hulp bij mijn reis' });
  assert.equal(uit.ok, true); assert.equal(saves, 1);
  assert.equal(z.lijst({ melder: 'user-1' }).length, 1);
  assert.equal(z.vind(uit.zaak.id).id, uit.zaak.id);
});

test('een leeg veiligheidsbeeld maakt geen dossier; rust instellen blijft een echte mutatie', () => {
  const db = { data: {} }; let saves = 0;
  const v = require('../server/kern/veiligheid')({ db, save: () => ++saves, schoon,
    crypto: require('node:crypto'), sociaal: { codenaamVan: h => h, zijnVrienden: () => false } });
  const b = v.veiligBeeld('user-1');
  assert.equal(b.codewoord.ingesteld, false); assert.equal(b.rust.aan, false);
  assert.deepEqual(b.wachten.lopend, []); assert.deepEqual(b.liveCircle.momenten, []);
  assert.deepEqual(db.data, {}); assert.equal(saves, 0);
  const stand = b.rust.standen[0].id;
  assert.equal(v.rustAan('user-1', { stand, minuten: 5 }).ok, true);
  assert.equal(saves, 1);
  const voor = structuredClone(db.data);
  assert.equal(v.veiligBeeld('user-1').rust.aan, true);
  assert.deepEqual(db.data, voor); assert.equal(saves, 1);
});

test('lege Rahul- en zorgprofielen lezen schept geen persoonlijke dossiers', () => {
  const db = { data: {} }, meldingen = [];
  const save = () => { throw Error('ongevraagde opslag'); };
  const zorg = require('../server/kern/gastzorg')({ db, save, schoon });
  const f = require('../server/kern/fluister')({ db, save, schoon, notify: (...a) => meldingen.push(a) });
  assert.equal(zorg.zorgVoor('user-1'), null);
  const { wisVersie, ...profiel } = f.fluisterProfiel('user-1');
  assert.match(wisVersie, /^[0-9a-f]{64}$/);
  assert.deepEqual(profiel, { ok: true, weetjes: [], top: [], seintjes: [], gesprek: 0 });
  assert.deepEqual(f.fluisterPush('user-1'), { ok: true, gepusht: 0 });
  assert.deepEqual(db.data, {}); assert.deepEqual(meldingen, []);
});

test('een echt nieuw seintje wordt eenmaal bewaard en gepusht; herlezen verandert niets', () => {
  const db = { data: { onboarding: { profielen: { 'user-1': { paspoort: { vervaldatum: '2020-01-01' } } } } } };
  let saves = 0; const meldingen = [];
  const f = require('../server/kern/fluister')({ db, save: () => ++saves, schoon, notify: (...a) => meldingen.push(a) });
  assert.equal(f.fluisterProfiel('user-1').seintjes.length, 1);
  assert.equal(db.data.fluister, undefined);
  assert.equal(f.fluisterPush('user-1').gepusht, 1); assert.equal(saves, 1); assert.equal(meldingen.length, 1);
  const voor = JSON.stringify(db.data);
  assert.equal(f.fluisterPush('user-1').gepusht, 0);
  assert.equal(f.fluisterProfiel('user-1').seintjes.length, 1);
  assert.equal(JSON.stringify(db.data), voor); assert.equal(saves, 1); assert.equal(meldingen.length, 1);
});

test('een oud Rahul-profiel zonder gesprekslijst wordt gelezen zonder reparatiemutatie', () => {
  const db = { data: { fluister: { 'user-1': { weetjes: [], focus: {}, gesprek: null } } } };
  const voor = JSON.stringify(db.data);
  const f = require('../server/kern/fluister')({ db, save: () => { throw Error('leesmutatie'); }, schoon });
  assert.equal(f.fluisterProfiel('user-1').gesprek, 0);
  assert.equal(JSON.stringify(db.data), voor);
});

test('lege vakbewijslezing schrijft niet; indienen en bestaande concernmigratie blijven bewaard', () => {
  const db = { data: {} }; let saves = 0;
  const v = require('../server/kern/vakbewijs')({ db, save: () => ++saves, schoon });
  assert.deepEqual(v.vakbewijzenVan('lid:1'), []);
  assert.equal(v.vakbewijsHeeft('lid:1', 'VOG').reden, 'ontbreekt');
  assert.deepEqual(v.vakbewijzenVerlopend(), []);
  assert.deepEqual(db.data, {}); assert.equal(saves, 0);
  assert.equal(v.vakbewijsZet('lid:1', { wat: 'VOG' }).ok, true);
  assert.equal(saves, 1); assert.equal(v.vakbewijsHeeft('lid:1', 'VOG').reden, 'niet-gezien');
  db.data.concern = { kwalificaties: [{ persoon: 'collega', wat: 'BHV' }] };
  assert.equal(v.vakbewijzenVan(v.sleutelConcern('collega')).length, 1);
  assert.deepEqual(db.data.concern.kwalificaties, []); assert.equal(saves, 2);
});

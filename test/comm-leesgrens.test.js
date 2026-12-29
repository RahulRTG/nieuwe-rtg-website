'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { maakComm } = require('../server/kern/comm');
const { maakLedenpoort } = require('../server/kern/comm/ledenpoort');

function opzet() {
  let blokkade = false;
  const seinen = [];
  const db = { data: {} };
  const poort = maakLedenpoort({ isGeblokkeerd: (a, b) => blokkade &&
    [a, b].sort().join('|') === 'b|c' });
  const comm = maakComm({ db, save() {}, crypto, codenaamVan: k => k,
    zichtVoor: poort.zicht, sein: (key, event, data) => seinen.push({ key, event, data }) });
  const g = comm.gesprekMaak({ soort: 'group', deelnemers: ['a', 'b', 'c'] });
  comm.bericht({ gesprekId: g.id, van: 'a', tekst: 'zichtbaar anker' });
  comm.bericht({ gesprekId: g.id, van: 'c', tekst: 'verborgen afspraak op 2030-01-02 om 14:00' });
  return { comm, g, db, seinen, blokkeer: () => { blokkade = true; } };
}

test('de kern begrenst inbox, direct lezen, zoeken en AI ook zonder routefilter', () => {
  const { comm, g, db, blokkeer } = opzet();
  db.data.commBerichten[g.id][0].at = '2026-01-01T10:00:00.000Z';
  db.data.commBerichten[g.id][1].at = g.laatst = '2026-01-02T10:00:00.000Z';
  assert.equal(comm.zoek('b', 'verborgen').totaal, 1);
  blokkeer();
  assert.deepEqual(comm.gesprek('b', g.id).berichten.map(m => m.tekst), ['zichtbaar anker']);
  assert.equal(comm.inbox('b').gesprekken[0].laatste, 'zichtbaar anker');
  assert.equal(comm.inbox('b').gesprekken[0].at, '2026-01-01T10:00:00.000Z',
    'een verborgen bericht bepaalt ook de zichtbare sorteertijd niet');
  assert.equal(comm.zoek('b', 'verborgen').totaal, 0);
  assert.equal(comm.zoek('a', 'verborgen').totaal, 1);
  assert.deepEqual(comm.draad('b', g.id).regels, ['a: zichtbaar anker']);
  assert.equal(comm.draad('a', g.id).regels.length, 2);
  assert.equal(comm.zoek('vreemde', 'verborgen').totaal, 0);
  assert.throws(() => comm.draad('vreemde', g.id), /niet van jou/);
  assert.equal(comm.gesprek('b', g.id, { zicht: () => true }).berichten.length, 1,
    'een extra filter kan de bronpoort niet verruimen');
});

test('blokkeren begrenst live berichten, typen en aanwezigheid wederzijds', () => {
  const { comm, g, seinen, blokkeer } = opzet();
  blokkeer(); seinen.length = 0;
  comm.bericht({ gesprekId: g.id, van: 'c', tekst: 'live geheim' });
  comm.typtNu('c', g.id);
  comm.levensteken('c');
  assert.ok(seinen.some(s => s.key === 'a' && s.data.soort === 'bericht'));
  assert.ok(!seinen.some(s => s.key === 'b'));
  assert.deepEqual(comm.gesprek('b', g.id).typt, []);
  assert.equal(comm.gesprek('b', g.id).online, false);
  assert.ok(comm.gesprek('a', g.id).typt.includes('c'));
  seinen.length = 0;
  comm.bericht({ gesprekId: g.id, van: 'b', tekst: 'omgekeerd geheim' });
  assert.ok(!seinen.some(s => s.key === 'c'));
  assert.ok(!comm.draad('c', g.id).regels.some(r => r.includes('omgekeerd')));
});

test('leesgrens bewaart opslag, persoonlijke historie en gescheiden bedrijfsactoren', () => {
  const { comm, g, db, blokkeer } = opzet();
  const prive = comm.tussen('b', 'c');
  comm.bericht({ gesprekId: prive.id, van: 'c', tekst: 'persoonlijke historie' });
  const werk = comm.tussen('mens:AB12:1', 'mens:AB12:2');
  comm.bericht({ gesprekId: werk.id, van: 'mens:AB12:1', tekst: 'werkgeheim' });
  const voor = JSON.stringify(db.data);
  blokkeer();
  assert.equal(comm.gesprek('b', prive.id).berichten.length, 1);
  assert.throws(() => comm.gesprek('mens:CD34:1', werk.id), /niet van jou/);
  comm.inbox('b'); comm.zoek('b', 'verborgen'); comm.draad('b', g.id);
  assert.equal(JSON.stringify(db.data), voor);
});

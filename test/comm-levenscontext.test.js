/* Levenscontext begrenst de bestaande Comm-bron zonder rechten te verlenen.
   Bewaakt historie, idempotentie, selectie en bedrijfsactoren. Afzonderlijke
   mutaties van de paarsleutel, selectie en werkpoort zijn gezien zakken;
   logs: .release/rtg-social/mutatie-context-{paar,selectie,werk}.log.
   De echte route- en browserketen staat in comm-groep-zicht en comm.e2e. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { maakComm } = require('../server/kern/comm');
const context = require('../server/kern/wereld/levenscontext');

function opzet(db = { data: {} }) {
  return { db, comm: maakComm({ db, save() {}, crypto, codenaamVan: k => k }) };
}

test('bestaande privé- en collegasleutels blijven gelijk, inclusief geschiedenis', () => {
  const { db, comm } = opzet();
  const oud = comm.tussen('a', 'b');
  comm.bericht({ gesprekId: oud.id, van: 'a', tekst: 'bestaande historie' });
  const opgeslagen = JSON.stringify(db.data);
  assert.equal(comm.tussen('b', 'a', { levenscontext: 'prive' }).id, oud.id);
  assert.equal(oud.meta.sleutel, 'paar:a|b');
  assert.equal(JSON.stringify(db.data), opgeslagen);
  const werk = comm.tussen('mens:AB12:1', 'mens:AB12:2');
  assert.equal(comm.tussen('mens:AB12:2', 'mens:AB12:1', { levenscontext: 'werk' }).id, werk.id);
  assert.deepEqual(comm.gesprek('mens:AB12:1', werk.id).levenscontext, { id: 'werk', organisatie: 'AB12' });
});

test('dezelfde mensen hebben afzonderlijke contextgesprekken, ook na herstart', () => {
  const { db, comm } = opzet();
  const ids = ['prive', 'familie', 'beste-vrienden'].map(levenscontext =>
    comm.tussen('a', 'b', { levenscontext }).id);
  assert.equal(new Set(ids).size, 3);
  const herstart = opzet(db).comm;
  ['prive', 'familie', 'beste-vrienden'].forEach((levenscontext, i) => {
    assert.equal(herstart.tussen('b', 'a', { levenscontext }).id, ids[i]);
  });
  assert.equal(db.data.commGesprekken.length, 3);
});

test('inbox, zoeken en AI volgen dezelfde selectie zonder de bronrechten te verruimen', () => {
  const { comm, db } = opzet();
  const prive = comm.tussen('a', 'b');
  const familie = comm.tussen('a', 'b', { levenscontext: 'familie' });
  for (const [g, tekst] of [[prive, 'herkenning privé'], [familie, 'herkenning familie']])
    comm.bericht({ gesprekId: g.id, van: 'b', tekst });
  const voor = JSON.stringify(db.data);
  const opties = { levenscontext: 'familie' };
  assert.deepEqual(comm.inbox('a', opties).gesprekken.map(g => g.id), [familie.id]);
  assert.deepEqual(comm.zoek('a', 'herkenning', opties).treffers.map(t => t.gesprekId), [familie.id]);
  assert.equal(comm.draad('a', familie.id, 60, opties).regels[0], 'b: herkenning familie');
  assert.throws(() => comm.draad('a', prive.id, 60, opties), /levenscontext/);
  assert.throws(() => comm.gesprek('a', prive.id, opties), /levenscontext/);
  assert.equal(comm.gesprek('a', prive.id).berichten.length, 1, 'oude deeplinks hebben geen lens nodig');
  assert.equal(comm.inbox('derde', opties).gesprekken.length, 0);
  assert.throws(() => comm.gesprek('derde', familie.id, opties), /niet van jou/);
  assert.equal(JSON.stringify(db.data), voor, 'selecteren schrijft geen tweede voorraad');
});

test('Alles is uitsluitend een selectie en sluit dating uit', () => {
  const { comm } = opzet();
  const g = comm.tussen('a', 'b', { levenscontext: 'dating' });
  comm.bericht({ gesprekId: g.id, van: 'b', tekst: 'afgeschermd datingbericht' });
  assert.equal(comm.inbox('a').gesprekken.length, 0);
  assert.equal(comm.zoek('a', 'dating').totaal, 0);
  assert.equal(comm.inbox('a', { levenscontext: 'dating' }).gesprekken[0].id, g.id);
  assert.throws(() => comm.draad('a', g.id, 60, { levenscontext: 'alles' }), /levenscontext/);
  assert.throws(() => comm.tussen('a', 'b', { levenscontext: 'alles' }), /overzicht/);
  assert.throws(() => comm.gesprekMaak({ deelnemers: ['a'], levenscontext: 'alles' }), /overzicht/);
});

test('werk kan niet met een ledensleutel, vreemde organisatie of privélabel worden verkregen', () => {
  const { comm } = opzet();
  for (const paar of [['a', 'b'], ['mens:AB12:1', 'mens:CD34:1'], ['a', 'mens:AB12:1']])
    assert.throws(() => comm.tussen(...paar, { levenscontext: 'werk' }), /bedrijfsidentiteit/);
  assert.throws(() => comm.tussen('mens:AB12:1', 'mens:AB12:2', { levenscontext: 'prive' }), /privécontext/);
  const g = comm.tussen('mens:AB12:1', 'mens:AB12:2');
  assert.throws(() => comm.gesprek('a', g.id, { levenscontext: 'werk' }), /niet van jou/);
  assert.throws(() => comm.gesprek('mens:CD34:1', g.id), /niet van jou/);
});

test('onbekende en ongeldige contexten vallen niet stil terug naar Alles', () => {
  const { comm, db } = opzet();
  const g = comm.tussen('a', 'b');
  for (const waarde of ['onbekend', '', '__proto__', {}, ['prive']]) {
    assert.throws(() => comm.inbox('a', { levenscontext: waarde }), /niet beschikbaar/);
    assert.throws(() => comm.zoek('a', '', { levenscontext: waarde }), /niet beschikbaar/);
    assert.throws(() => comm.tussen('a', 'b', { levenscontext: waarde }), /niet beschikbaar/);
  }
  db.data.commGesprekken[0].levenscontext = { id: 'werk', organisatie: 'AB12' };
  assert.equal(comm.inbox('a').gesprekken.length, 0, 'vervalste opgeslagen context wordt niet verbreed');
  assert.throws(() => comm.gesprek('a', g.id, { levenscontext: 'werk' }), /levenscontext/);
  assert.throws(() => comm.gesprek('a', g.id), /levenscontext/);
  assert.throws(() => comm.draad('a', g.id), /levenscontext/);
});

test('hergebruik van een modulesleutel mag een andere context niet samenvoegen', () => {
  const { comm, db } = opzet();
  comm.gesprekMaak({ deelnemers: ['a', 'b'], meta: { sleutel: 'groep:1' }, levenscontext: 'familie' });
  assert.throws(() => comm.gesprekMaak({ deelnemers: ['a', 'c'], meta: { sleutel: 'groep:1' },
    levenscontext: 'beste-vrienden' }), /andere levenscontext/);
  assert.deepEqual(db.data.commGesprekken[0].deelnemers, ['a', 'b']);
  assert.ok(Object.isFrozen(context.CONTEXTEN));
});

/* Een afspraak met anderen: de korte wijzigroute werkt hen bij, en wie de ander blokkeert
   hoort niets meer van hem. Tegen de echte samenstelling (kern/agenda-samenstelling.js). */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');

const A = 'lid:k-anna', B = 'lid:k-bram';
async function wereld() {
  const db = { data: {} }, post = [];
  const agenda = require('../server/kern/agenda-samenstelling')({ db, save() {}, bijeen: w => w(), crypto, schoon: (v, n) => String(v == null ? '' : v).trim().slice(0, n || 200),
    keyVanCodenaam: async c => (c === 'Bram' ? { key: 'k-bram' } : null), codenaamVan: k => k, sseToCustomer() {},
    notify: { vast: async lijst => { post.push(...lijst.map(([k, b]) => [k, b.title])); } }, boekingenVanKlant: () => [], reserveringenVanKlant: () => [] });
  const { id } = await agenda.bewaarAfspraak(A, { titel: 'Lunch', datum: '2027-05-10', tijd: '12:00', plek: 'De kade' });
  return { db, agenda, id, post, blok: () => { db.data.blocks = [{ door: 'k-bram', doel: 'k-anna' }]; },
    nodig: () => agenda.nodigUit(A, id, 'Bram'), kopie: () => agenda.lijst(B)[0], bron: () => db.data.agendas[A][0] };
}

test('de korte wijzigroute verzet ook de kopie van de genodigde, en vraagt opnieuw om antwoord', async () => {
  const w = await wereld(); await w.nodig();
  await w.agenda.antwoordUitnodiging(B, w.kopie().id, true);
  w.post.length = 0;
  assert.ok((await w.agenda.wijzig(A, { id: w.id, tijd: '13:00' })).ok);
  assert.equal(w.kopie().tijd, '13:00');
  assert.deepEqual([w.bron().deelnemers[0].status, w.bron().plek], ['uitgenodigd', 'De kade']);
  assert.deepEqual(w.post, [['k-bram', 'Verplaatst: Lunch']]);
  await w.agenda.wijzig(A, { id: w.id, gedaan: true });
  assert.deepEqual([w.bron().gedaan, w.post.length], [true, 1], 'afvinken is van jezelf en stuurt niets');
  await w.agenda.wijzig(A, { id: w.id, tijd: '14:00', gedaan: false });
  assert.deepEqual([w.kopie().tijd, w.bron().gedaan], ['14:00', false]);
});

test('een genodigde kan zijn kopie niet verzetten, wel afvinken', async () => {
  const w = await wereld(); await w.nodig();
  const k = w.kopie();
  assert.match((await w.agenda.wijzig(B, { id: k.id, datum: '2027-05-11' })).error, /ja of nee/);
  assert.equal(w.kopie().datum, '2027-05-10');
  assert.ok((await w.agenda.wijzig(B, { id: k.id, gedaan: true })).ok);
  assert.equal(w.kopie().gedaan, true);
});

test('na een blokkade komt er niets meer: geen uitnodiging, geen wijziging, geen bericht', async () => {
  const w = await wereld(); await w.nodig(); w.blok(); w.post.length = 0;
  await w.agenda.wijzig(A, { id: w.id, titel: 'Een vervelende tekst', tijd: '15:00' });
  assert.deepEqual([w.kopie().titel, w.kopie().tijd], ['Lunch', '12:00']);
  await w.agenda.verwijder(A, w.id);
  assert.deepEqual(w.post, []);
  const { id } = await w.agenda.bewaarAfspraak(A, { titel: 'Nog een', datum: '2027-06-10' });
  const geweigerd = await w.agenda.nodigUit(A, id, 'Bram'), onbekend = await w.agenda.nodigUit(A, id, 'Niemand');
  assert.deepEqual(geweigerd, onbekend, 'de blokkade verklapt zichzelf niet');
});

test('wat Rahul vooraf over de agenda zegt, klopt met wat er gebeurt', async () => {
  const { CONTRACTEN } = require('../server/kern/stuur/gevolgcontract/register');
  for (const pad of ['toevoegen', 'wijzig', 'bewaar', 'uitnodig', 'antwoord']) assert.ok(CONTRACTEN['/api/agenda/' + pad], pad);
  const w = await wereld(); await w.nodig();
  await w.agenda.antwoordUitnodiging(B, w.kopie().id, false);
  assert.equal(w.kopie().status || w.db.data.agendas[B][0].status, 'nee', 'wie nee zegt houdt de afspraak');
  const r = w.bron().revisie;
  assert.equal((await w.agenda.bewaarAfspraak(A, { id: w.id, revisie: r - 1, titel: 'Oud' })).status, 409);
  assert.equal(w.bron().titel, 'Lunch');
  assert.ok((await w.agenda.voegToe(A, { titel: 'Zonder datum', datum: 'morgen' })).error);
});

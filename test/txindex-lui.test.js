/* ============================================================================
   DE LUIE ZOEKINDEX VAN payBoekingen: WAT HIJ OVERSLAAT, EN WAT HIJ NIET MAG
   VERANDEREN.

   Elke betaling vervangt db.data.payBoekingen twee keer: de geboekte sleutel
   zet een concept neer (economische-boeking-sqlite.js) en de publicatie daarna
   een samengevoegde nieuwe lijst. De index in server/db/tx/index.js vond dus
   bij elke toevoeging een verouderde stand en herbouwde zich over alle rijen,
   gemeten twee keer per betaling, terwijl de enige lezer (payBoekingMetId)
   geen aanroepers heeft. Nu voegt payBoekingenVoegToe dan alleen de rij toe
   en zet hij de index op null; wie hem leest, bouwt hem.

   Wat deze toets vastlegt:
   1. toevoegen op een verouderde index leest geen enkele bestaande rij (geen
      herbouw), de eerste lezer bouwt precies een keer, en met een geldige
      index blijft het oude incrementele pad;
   2. een oude index die na een wijziging buitenom toevallig weer de goede
      lengte heeft, wordt niet als geldig gelezen (de null);
   3. orders (en de andere collecties) blijven gretig;
   4. een differentieel tegen een tweeling die dezelfde reeks over de gretige
      weg stuurt (test/txindex-lui-rit.js, eigen processen): dezelfde lijst,
      dezelfde lezingen en staarten, dezelfde archiefstaart bij een kleine
      grens zonder grootboek, en dezelfde tx_ledger-rijen met grootboek.

   Draai los: node --test test/txindex-lui.test.js
   ========================================================================== */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

process.env.RTG_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-txlui-t-'));
const { db } = require('../server/db');
// Rechtstreeks uit server/db/tx: de module waarvan dit bestand het gedrag vastlegt.
const { payBoekingMetId, payBoekingenVoegToe, orderMetRef, ordersVoegToe } = require('../server/db/tx');

const rij = i => ({ id: 'PB-' + i, soort: 'overdracht', van: 'lid:a', naar: 'lid:b', centen: 100 + i,
  ref: null, at: new Date(Date.UTC(2026, 2, 1) + i * 1000).toISOString() });

/* Een herbouw leest van elke rij de sleutel (`id`). Een spion met een teller op
   die eigenschap laat dus zien OF er herbouwd is, zonder klok of drempel. */
test('toevoegen op een verouderde index herbouwt niet; de eerste lezer bouwt een keer', () => {
  let gelezen = 0;
  db.data = { payBoekingen: [{ get id() { gelezen++; return 'PB-SPION'; }, soort: 'overdracht',
    van: 'lid:s', naar: 'lid:t', centen: 1, ref: null, at: '2026-03-01T00:00:00.000Z' }] };
  for (let i = 0; i < 20; i++) {
    db.data.payBoekingen = db.data.payBoekingen.slice();   // zoals de publicatie na elke betaling
    payBoekingenVoegToe(rij(i));
  }
  assert.equal(gelezen, 0, 'payBoekingen herbouwd bij toevoegen (' + gelezen + ' herbouw-lezingen)');
  assert.equal(db.data.payBoekingen.length, 21);
  assert.equal(db.data.payBoekingen[0].id, 'PB-19', 'nieuwste vooraan');

  assert.equal(payBoekingMetId('PB-7').centen, 107, 'de lezer vindt een lui toegevoegde rij');
  assert.equal(gelezen, 1, 'de eerste lezer bouwt de index precies een keer');
  assert.equal(payBoekingMetId('PB-SPION'), db.data.payBoekingen[20]);
  assert.equal(gelezen, 1, 'een tweede lezing bouwt niet opnieuw');

  // geldige index: het oude incrementele pad, geen herbouw en geen null
  payBoekingenVoegToe(rij(20));
  assert.equal(payBoekingMetId('PB-20').centen, 120);
  assert.equal(gelezen, 1, 'met een geldige index blijft toevoegen incrementeel');

  // dezelfde sleutel nog eens: de nieuwste wint, net als bij de gretige index
  payBoekingenVoegToe(Object.assign(rij(7), { centen: 7000 }));
  db.data.payBoekingen = db.data.payBoekingen.slice();
  payBoekingenVoegToe(Object.assign(rij(8), { centen: 8000 }));
  assert.equal(payBoekingMetId('PB-7').centen, 7000);
  assert.equal(payBoekingMetId('PB-8').centen, 8000);
});

test('een oude index met toevallig de goede lengte telt niet als geldig', () => {
  db.data = { payBoekingen: [] };
  for (const i of [101, 102, 103]) payBoekingenVoegToe(rij(i));
  assert.equal(payBoekingMetId('PB-101').centen, 201, 'de index staat, over drie rijen');
  db.data.payBoekingen.pop();            // buiten de helpers om: de oudste (PB-101) eraf
  payBoekingenVoegToe(rij(104));         // verouderd, dus de luie weg; de lengte is weer drie
  const nieuw = payBoekingMetId('PB-104');
  assert.equal(nieuw && nieuw.centen, 204, 'verouderde index gelezen: de nieuwe rij ontbreekt');
  assert.equal(payBoekingMetId('PB-101'), undefined, 'verouderde index gelezen: een weggehaalde rij staat er nog');
});

/* Alleen payBoekingen is lui. Bij orders kan een rij op dezelfde lengte op haar
   plek vervangen worden; een luie herbouw ziet dat wel en de gretige index niet,
   en dat verschil is gedrag. Orders bouwen dus nog steeds bij het toevoegen. */
test('orders blijven gretig: toevoegen op een verouderde index bouwt hem meteen', () => {
  let gelezen = 0;
  db.data = { orders: [{ get ref() { gelezen++; return 'O-SPION'; }, customerKey: 'k', supplierCode: 'Z' }] };
  ordersVoegToe({ ref: 'O-1', customerKey: 'k', supplierCode: 'Z' });
  assert.equal(gelezen, 1, 'orders bouwde niet bij het toevoegen');
  assert.equal(orderMetRef('O-1').ref, 'O-1');
  assert.equal(gelezen, 1, 'de index stond al; lezen bouwt niet opnieuw');
});

/* ---- het differentieel, in eigen processen ---- */
function rit(wijze, stand) {
  const uit = execFileSync(process.execPath, [path.join(__dirname, 'txindex-lui-rit.js'), wijze, stand],
    { env: { ...process.env, RTG_DATA_DIR: '' }, encoding: 'utf8', timeout: 120000, maxBuffer: 64 << 20 });
  return JSON.parse(uit.trim().split('\n').pop());
}

test('differentieel zonder grootboek, kleine grens: dezelfde lijst, lezingen en archiefstaart', () => {
  const lui = rit('lui', 'kap'), gretig = rit('gretig', 'kap');
  assert.equal(lui.grootboekActief, false);
  assert.ok(gretig.spionAanloop > lui.spionAanloop + 5,
    'de tweeling nam echt de gretige weg (spion ' + gretig.spionAanloop + ' tegen ' + lui.spionAanloop + ')');
  assert.ok(lui.boekingen > 250 && JSON.parse(lui.log).length > 100, 'de reeks is echt gelopen');
  assert.ok(lui.archief && lui.archief.split('\n').length > 50, 'de grens is echt vaak geraakt');
  assert.equal(lui.data, gretig.data, 'db.data.payBoekingen');
  assert.equal(lui.log, gretig.log, 'payBoekingMetId en txStaartNa onderweg');
  assert.equal(lui.archief, gretig.archief, 'archief/payBoekingen-afgekapt.jsonl');
});

test('differentieel met actief grootboek: dezelfde lijst, lezingen en tx_ledger-rijen', () => {
  const lui = rit('lui', 'grootboek'), gretig = rit('gretig', 'grootboek');
  assert.equal(lui.grootboekActief, true);
  assert.equal(gretig.grootboekActief, true);
  assert.equal(lui.spionAanloop, 0, 'zonder grens en zonder lezer leest de luie weg geen oude rij');
  assert.ok(gretig.spionAanloop >= 10, 'de tweeling herbouwde bij elke toevoeging');
  assert.ok(lui.grootboek.length > 200, 'de rijen staan echt in grootboek.db (' + lui.grootboek.length + ')');
  assert.equal(lui.data, gretig.data, 'db.data.payBoekingen');
  assert.equal(lui.log, gretig.log, 'payBoekingMetId en txStaartNa onderweg');
  assert.deepEqual(lui.grootboek, gretig.grootboek, 'tx_ledger in grootboek.db');
  assert.equal(lui.archief, null, 'met grootboek kapt de veegronde, niet de toevoeging');
});

test.after(() => { try { fs.rmSync(process.env.RTG_DATA_DIR, { recursive: true, force: true }); } catch (e) {} });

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
   1. toevoegen op een verouderde index herbouwt niet (de sleutel van een
      spionrij in de lijst wordt niet gelezen), de eerste lezer bouwt precies
      een keer, en met een geldige index komt een nieuwe rij zonder herbouw in
      de index;
   2. een oude index die na een wijziging buitenom toevallig weer de goede
      lengte heeft, wordt niet als geldig gelezen (de null). In twee vormen:
      een rij buitenom eraf en een luie toevoeging erbij, en een rij buitenom
      erbij en een luie toevoeging die de lijst terugkapt naar de oude lengte;
   3. een kap op de luie weg herbouwt niet: de staart staat in het archief, de
      lijst is ingekort, en een spionrij in het deel dat blijft wordt pas door
      de eerste lezer gelezen;
   4. kan de staart niet naar het archief, dan kapt ook de luie weg niet;
   5. lui samen met achteraan neemt de gretige weg: de rij komt achteraan en
      de index is bij het toevoegen gebouwd. Geen aanroeper in server/ geeft
      die twee samen; dit is een wacht voor een latere aanroeper;
   6. orders, boekingen, directBetalingen en betaalVerzoeken blijven gretig:
      een toevoeging op een verouderde index leest de spionrij in de lijst
      een keer, en de lezing daarna leest hem niet opnieuw;
   7. een differentieel tegen een tweeling die dezelfde reeks over de gretige
      weg stuurt (test/txindex-lui-rit.js, eigen processen): dezelfde lijst,
      dezelfde lezingen en staarten, dezelfde archiefstaart bij een kleine
      grens zonder grootboek, en dezelfde tx_ledger-rijen met grootboek;
   8. de .js-, .cjs- en .mjs-bestanden onder server/ en scripts/ waarin de
      naam payBoekingMetId staat, zijn server/db/index.js en
      server/db/tx/namen.js en geen ander.

   OPEN GRENZEN, bekend en hier niet dichtgemaakt:
   - De reeks van het differentieel vervangt geen rij op haar plek en geeft
     geen bestaande rij een andere sleutel. Daar verschillen de twee wegen
     wel: een luie herbouw ziet zo'n wijziging en de gretige index niet
     (gemeten in een losse proef buiten de repository: 8 van de 967 logregels
     anders). Dat is niet gelijkgetrokken; het mag alleen omdat
     payBoekingMetId geen aanroeper heeft (server/db/tx/namen.js).
   - Punt 8 bewaakt die afspraak als tekst en niet verder: het zoekt de naam
     in .js-, .cjs- en .mjs-bestanden onder server/ en scripts/. Niet gezien:
     een aanroep in server/db/index.js of server/db/tx/namen.js zelf, een
     aanroeper buiten server/ en scripts/ of in een ander soort bestand, een
     naam die uit delen is samengesteld, en een tweede lezer van dezelfde
     index onder een andere naam.
   - Een bestaande rij waarvan de sleutel bij het lezen gooit (een getter;
     JSON.parse maakt die niet): op de gretige weg gooit de schrijver en komt
     de nieuwe rij er niet in, op de luie weg komt de nieuwe rij erin en gooit
     pas de eerstvolgende lezer. Gemeten in een losse proef; geen toets hier.
   - Op de luie weg gaat `arr[0]` naar het grootboek (de rij zoals de lijst
     hem teruggeeft) en niet het meegegeven object. Geen toets hier ziet dat
     verschil: een mutant die `t = arr[0]` weghaalt, overleeft.
   - Het differentieel draait zonder grootboek en met het sqlite-grootboek,
     niet met het PostgreSQL-grootboek.

   Draai los: node --test test/txindex-lui.test.js
   ========================================================================== */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

process.env.RTG_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-txlui-t-'));
/* txVoegToe zelf is geen export van server/db/tx: alleen ./namen.js krijgt hem
   aangereikt. Twee gevallen bereikt payBoekingenVoegToe in dit proces niet (een
   kleine grens, en lui samen met achteraan), dus vangen we hem daar op. De
   namen zelf gaan ongewijzigd door. */
let txVoegToe;
{ const pad = require.resolve('../server/db/tx/namen'), echt = require(pad);
  require.cache[pad].exports = deps => { txVoegToe = deps.txVoegToe; return echt(deps); }; }
const { db } = require('../server/db');
// Rechtstreeks uit server/db/tx: de module waarvan dit bestand het gedrag vastlegt.
const tx = require('../server/db/tx');
const { payBoekingMetId, payBoekingenVoegToe, orderMetRef, ordersVoegToe } = tx;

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

/* Dezelfde null, nu met een kap ertussen. De index staat op drie rijen; buiten
   de helpers om komt er een vierde bij, en de luie toevoeging kapt de lijst
   terug naar drie: dezelfde array, weer de oude lengte. De grens komt als
   optie binnen, zoals bij de kap-toets hieronder. */
test('na een luie kap telt een oude index met weer de goede lengte niet als geldig', () => {
  db.data = { payBoekingen: [rij(501), rij(502), rij(503)] };
  assert.equal(payBoekingMetId('PB-503').centen, 603, 'de index staat, over drie rijen');
  db.data.payBoekingen.unshift(rij(504));                       // buiten de helpers om: vier rijen
  txVoegToe('payBoekingen', rij(505), { cap: 3, lui: true });   // vijf rijen bij grens drie
  assert.equal(db.data.payBoekingen.length, 3, 'er is niet gekapt');
  const nieuw = payBoekingMetId('PB-505');
  assert.equal(nieuw && nieuw.centen, 605, 'verouderde index gelezen na een kap: de nieuwe rij ontbreekt');
  assert.equal(payBoekingMetId('PB-503'), undefined,
    'verouderde index gelezen na een kap: een gekapte rij staat er nog');
});

/* Een kap op de luie weg. De spion staat in het deel van de lijst dat BLIJFT:
   een herbouw na de kap zou zijn sleutel lezen. De grens komt als optie binnen,
   in de vorm die ./namen.js geeft maar met een klein getal; dit proces heeft
   geen grootboek, dus txVoegToe kapt zelf. */
test('een kap via de luie weg herbouwt niet; de eerste lezer daarna bouwt een keer', () => {
  let gelezen = 0;
  db.data = { payBoekingen: [{ get id() { gelezen++; return 'PB-SPION'; }, soort: 'overdracht',
    van: 'lid:s', naar: 'lid:t', centen: 1, ref: null, at: '2026-03-01T00:00:00.000Z' }, rij(301), rij(302)] };
  txVoegToe('payBoekingen', rij(303), { cap: 3, lui: true });   // vier rijen bij grens drie
  assert.equal(db.data.payBoekingen.length, 3, 'er is niet gekapt');
  const archief = fs.readFileSync(path.join(process.env.RTG_DATA_DIR, 'archief', 'payBoekingen-afgekapt.jsonl'), 'utf8');
  assert.equal(JSON.parse(archief.trim().split('\n').pop()).id, 'PB-302', 'de oudste rij staat niet in het archief');
  assert.equal(gelezen, 0, 'de luie weg herbouwde na de kap (' + gelezen + ' herbouw-lezingen)');
  assert.equal(payBoekingMetId('PB-303').centen, 403, 'de lezer vindt de lui toegevoegde rij');
  assert.equal(gelezen, 1, 'de eerste lezer bouwt de index precies een keer');
  assert.equal(payBoekingMetId('PB-302'), undefined, 'de gekapte rij staat nog in de index');
});

/* Kan de staart niet naar het archief, dan kapt ook de luie weg niet. Na de
   twee toetsen hierboven die kappen en niet ervoor: een mislukte poging zet in
   dit proces een minuut rust op elke volgende kap (server/db/tx/staart.js).
   Een toets die in dit proces wil kappen, hoort dus boven deze. */
test('kan de staart niet naar het archief, dan kapt de luie weg niet', () => {
  const map = path.join(process.env.RTG_DATA_DIR, 'archief'), echt = console.error, gemeld = [];
  let gelezen = 0;
  fs.rmSync(map, { recursive: true, force: true });
  fs.writeFileSync(map, 'geen map');   // een BESTAND op de plek van de map: mkdir en open falen allebei
  console.error = m => gemeld.push(String(m));
  try {
    db.data = { payBoekingen: [{ get id() { gelezen++; return 'PB-SPION'; }, soort: 'overdracht',
      van: 'lid:s', naar: 'lid:t', centen: 1, ref: null, at: '2026-03-01T00:00:00.000Z' }, rij(401), rij(402)] };
    txVoegToe('payBoekingen', rij(403), { cap: 3, lui: true });   // vier rijen bij grens drie
  } finally { console.error = echt; fs.rmSync(map, { force: true }); }
  assert.equal(gelezen, 0, 'dit was niet de luie weg: de index is bij het toevoegen gebouwd');
  assert.ok(gemeld.length === 1 && /kon niet weggeschreven worden/.test(gemeld[0]),
    'het wegschrijven is niet geprobeerd of niet mislukt: ' + JSON.stringify(gemeld));
  assert.equal(db.data.payBoekingen.length, 4, 'gekapt terwijl de staart nergens staat');
  assert.equal(payBoekingMetId('PB-402').centen, 502, 'de oudste rij staat er niet meer');
});

/* lui EN achteraan samen. De luie weg zet een rij vooraan; met achteraan neemt
   txVoegToe daarom de gretige weg, ook op een verouderde index. */
test('lui samen met achteraan op een verouderde index: de rij komt achteraan en de index is meteen gebouwd', () => {
  let gelezen = 0;
  db.data = { payBoekingen: [{ get id() { gelezen++; return 'PB-SPION'; }, soort: 'overdracht',
    van: 'lid:s', naar: 'lid:t', centen: 1, ref: null, at: '2026-03-01T00:00:00.000Z' }, rij(201)] };
  txVoegToe('payBoekingen', rij(202), { lui: true, achteraan: true });
  const lijst = db.data.payBoekingen;
  assert.equal(lijst.length, 3);
  assert.equal(lijst[2].centen, 302, 'de nieuwe rij staat niet achteraan');
  assert.equal(lijst[1].centen, 301, 'de bestaande rijen zijn verschoven');
  assert.equal(gelezen, 1, 'met achteraan hoort het toevoegen zelf de index te bouwen');
  assert.equal(payBoekingMetId('PB-202'), lijst[2], 'de index kent de nieuwe rij');
  assert.equal(payBoekingMetId('PB-201'), lijst[1]);
  assert.equal(payBoekingMetId('PB-SPION'), lijst[0]);
  assert.equal(gelezen, 1, 'de index stond al; lezen bouwt niet opnieuw');
});

/* Alleen payBoekingen is lui. Een luie herbouw ziet een rij die op haar plek is
   vervangen en de gretige index niet; dat verschil is gedrag, en orderMetRef
   heeft aanroepers. Orders bouwen dus nog steeds bij het toevoegen. */
test('orders blijven gretig: toevoegen op een verouderde index bouwt hem meteen', () => {
  let gelezen = 0;
  db.data = { orders: [{ get ref() { gelezen++; return 'O-SPION'; }, customerKey: 'k', supplierCode: 'Z' }] };
  ordersVoegToe({ ref: 'O-1', customerKey: 'k', supplierCode: 'Z' });
  assert.equal(gelezen, 1, 'orders bouwde niet bij het toevoegen');
  assert.equal(orderMetRef('O-1').ref, 'O-1');
  assert.equal(gelezen, 1, 'de index stond al; lezen bouwt niet opnieuw');
});

/* Dezelfde spion voor de drie andere collecties die een grens (cap) meekrijgen:
   een grens alleen maakt een collectie niet lui. De teller staat op
   supplierCode, het veld dat een herbouw van elke rij een keer leest. */
for (const [naam, voegToe, metRef, nieuw] of [
  ['boekingen', tx.boekingenVoegToe, tx.boekingMetRef, { ref: 'B-1', customerKey: 'k', supplierCode: 'Z' }],
  ['directBetalingen', tx.directBetalingenVoegToe, tx.directBetalingMetRef,
    { ref: 'D-1', key: 'k', supplierCode: 'Z' }],
  ['betaalVerzoeken', tx.betaalVerzoekenVoegToe, tx.betaalVerzoekMetRef, { ref: 'V-1', supplierCode: 'Z' }]]) {
  test(naam + ' blijven gretig: toevoegen op een verouderde index bouwt hem meteen', () => {
    let gelezen = 0;
    db.data = { [naam]: [{ get supplierCode() { gelezen++; return 'Z'; }, ref: 'SPION' }] };
    voegToe(nieuw);
    assert.equal(gelezen, 1, naam + ' bouwde niet bij het toevoegen');
    assert.equal(metRef(nieuw.ref).ref, nieuw.ref);
    assert.equal(gelezen, 1, 'de index stond al; lezen bouwt niet opnieuw');
  });
}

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

/* De afspraak waar de luie weg op rust: payBoekingMetId heeft geen aanroeper
   (server/db/tx/namen.js). Hier als tekst bewaakt: welke .js-, .cjs- en
   .mjs-bestanden onder server/ en scripts/ dragen de naam. Wat deze wacht
   niet ziet, staat in de kop. */
test('de naam payBoekingMetId staat onder server/ en scripts/ alleen in db/index.js en db/tx/namen.js', () => {
  const wortel = path.join(__dirname, '..'), gevonden = [];
  const loop = map => {
    for (const e of fs.readdirSync(map, { withFileTypes: true })) {
      const pad = path.join(map, e.name);
      if (e.isDirectory()) loop(pad);
      else if (/\.[cm]?js$/.test(e.name) && fs.readFileSync(pad, 'utf8').includes('payBoekingMetId'))
        gevonden.push(path.relative(wortel, pad).split(path.sep).join('/'));
    }
  };
  loop(path.join(wortel, 'server')); loop(path.join(wortel, 'scripts'));
  assert.deepEqual(gevonden.sort(), ['server/db/index.js', 'server/db/tx/namen.js'],
    'payBoekingMetId staat in ' + JSON.stringify(gevonden) + '. De luie index van payBoekingen mag alleen ' +
    'zolang niemand hem leest: lees server/db/tx/namen.js voor er een aanroeper bij komt.');
});

test.after(() => { try { fs.rmSync(process.env.RTG_DATA_DIR, { recursive: true, force: true }); } catch (e) {} });

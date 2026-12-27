/* EEN EIGEN HANDELING MIDDEN IN LOPEND WERK (server/kern/eigenslot.js), en de balie die
   daarin schrijft (server/kern/marketing/balie-plek.js).

   Wat hier vast moet staan:
   - wat de werkfunctie teruggeeft, komt terug, en wat ze schreef staat dan vast;
   - gooit ze, dan is er niets gewijzigd en komt de fout bij de aanroeper: niet eerder, want
     een fout binnen de opslaghandeling zet op PostgreSQL het schrijven van het hele huis dicht;
   - een waarde die de database niet kan bewaren, houdt de handeling niet tegen;
   - de balie en haar journaal schrijven in de handeling, de rest van de zaak wordt gewoon
     gelezen, en een andere collectie aanmaken kan daar niet. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const eigenslot = require('../server/kern/eigenslot'), plekVan = require('../server/kern/marketing/balie-plek');

function wereld(data = {}, bewerk) {
  const db = { writable: true, data }, saves = [];
  const save = () => saves.push(1);
  const bewerkCollectie = bewerk || require('../server/db/collectie-bewerken')({ store: 'geheugen', db, save });
  return { db, save, saves, slot: (bakken) => eigenslot({ db, bewerkCollectie, bakken }) };
}

test('1. wat de handeling schrijft staat vast en wat zij teruggeeft komt terug', async () => {
  const w = wereld({ kaart: { a: 1 }, lijst: [1] });
  const r = await w.slot({ kaart: 'kaart', lijst: 'lijst' })((d) => { d.kaart.b = 2; d.lijst.push(2); return 'klaar'; });
  assert.equal(r, 'klaar');
  assert.deepEqual(w.db.data, { kaart: { a: 1, b: 2 }, lijst: [1, 2] });
});

test('2. een fout wijzigt niets, bereikt de aanroeper, en gaat nooit door de opslaghandeling heen', async () => {
  let binnen = 'niet gedraaid';
  const db = { data: { kaart: { a: { diep: 1 } } } };
  const bewerkCollectie = async (bakken, werk) => {
    const kopie = { kaart: JSON.parse(JSON.stringify(db.data.kaart)) };
    try { const uit = werk(kopie); binnen = 'heel'; db.data.kaart = kopie.kaart; return uit; } catch (e) { binnen = 'gegooid'; throw e; }
  };
  await assert.rejects(eigenslot({ db, bewerkCollectie, bakken: { kaart: 'kaart' } })((d) => { d.kaart.a.diep = 2; d.kaart.b = 1; throw new Error('geen pagina'); }), /geen pagina/);
  assert.equal(binnen, 'heel', 'de opslag zag geen fout');
  assert.deepEqual(db.data.kaart, { a: { diep: 1 } });
});

test('3. een waarde die niet te bewaren is, houdt de handeling niet tegen', async () => {
  const w = wereld({ kaart: { oud: { leeg: undefined, getal: 1 } } });
  await w.slot({ kaart: 'kaart' })((d) => { d.kaart.nieuw = { leeg: undefined, tekst: 'hier' }; });
  assert.deepEqual(w.db.data.kaart, { oud: { getal: 1 }, nieuw: { tekst: 'hier' } });
  /* Iets anders dan de afgesproken bak is wel een fout, en dan verandert er niets. */
  await assert.rejects(w.slot({ kaart: 'kaart' })((d) => { d.kaart = ['geen kaart']; }), /containervorm/);
  assert.deepEqual(w.db.data.kaart, { oud: { getal: 1 }, nieuw: { tekst: 'hier' } });
});

test('4. de balie schrijft in de handeling, leest de rest gewoon, en maakt geen andere collectie aan', async () => {
  const w = wereld({ marketingbalie: { ZAAK: [] }, suppliers: [{ code: 'ZAAK' }] });
  const plek = plekVan({ db: w.db, save: w.save, slot: w.slot(plekVan.BAKKEN) });
  const r = await plek.inSlot(() => {
    plek.db.data.marketingbalie.ZAAK.push({ id: 'v1' });
    plek.db.data.marketingjournaal.ZAAK = [{ wat: 'x' }];
    plek.save();
    return plek.db.data.suppliers[0].code;
  });
  assert.equal(r, 'ZAAK');
  assert.deepEqual([w.db.data.marketingbalie.ZAAK.length, w.db.data.marketingjournaal.ZAAK.length], [1, 1]);
  assert.equal(w.saves.length, 1, 'een keer bewaard, door de handeling zelf');
  await assert.rejects(plek.inSlot(() => { plek.db.data.iets = {}; }), /iets/);
  assert.equal(w.db.data.iets, undefined);
  /* Buiten de handeling is het gewoon de zaak zelf. */
  assert.equal(plek.db.data, w.db.data);
  plek.save();
  assert.equal(w.saves.length, 2);
});

test('5. zonder opslaghandeling draait het werk gewoon door', async () => {
  const w = wereld({ marketingbalie: {} });
  const plek = plekVan({ db: w.db, save: w.save });
  assert.equal(await plek.inSlot(() => { plek.db.data.marketingbalie.ZAAK = []; plek.save(); return 7; }), 7);
  assert.deepEqual([w.db.data.marketingbalie.ZAAK, w.saves.length], [[], 1]);
});

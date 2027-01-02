/* EEN BETALING DIE DE BANK LATER TOCH WEIGERDE (bedrijf/uitgave-teruggekomen.js).

   Het geld kwam al netjes terug, maar de uitgave bleef op "betaald" staan. Hier met het
   SALDO en de opdrachten bij de bank als bewijs:
   1. geweigerd: de uitgave zegt het, heropent een keer, en de tweede poging betaalt echt;
   2. de stand volgt de opdracht, en er valt niets te heropenen zolang het geld niet terug is.

   Draai los: node --test test/uitgave-teruggekomen.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { wereld, kort } = require('./lib/entiteitgeld');
const { bankstand } = require('../server/bedrijf/uitgave-teruggekomen');

test('1. de bank weigert: de uitgave zegt het, en na heropenen wordt zij precies een keer betaald', { timeout: 240000 }, async () => {
  const bank = require('./lib/wachtbank')(); let w;
  try {
    w = await wereld(bank.omgeving);
    assert.equal((await w.kies('entiteit', w.eva.context)).status, 200);
    const rij = async (id) => (await w.lijst(w.dan.context)).uitgaven.find((u) => u.id === id);
    const heropen = (id, wie = w.dan) => w.f.api('/api/bedrijf/uitgave/heropen', { ...wie.context, id });
    const id = await w.uitgave(120), goed = await w.uitgave(50);

    assert.equal((await heropen(id)).status, 409, 'niet betaald, dus niets te heropenen');
    assert.equal((await w.betaal(goed)).status, 200);
    assert.equal((await heropen(goed)).status, 409, 'een betaling die de bank aannam blijft betaald');
    const begin = await w.saldo();

    bank.weiger(true);
    const eerste = await w.betaal(id);
    assert.equal(eerste.status, 200, kort(eerste));
    const nummer = eerste.body.uitgave.betaald.kenmerk;
    assert.match(eerste.body.let, /geweigerd/, 'het antwoord verzwijgt de weigering niet');
    assert.equal(await w.saldo(), begin, 'het geld is terug');
    const terug = await rij(id);
    assert.equal(terug.stand, 'teruggekomen van de bank', 'en de uitgave heet niet meer betaald');
    assert.match(terug.bank.uitleg, /Heropen/);

    assert.equal((await w.noteer(id, 'BUITENOM')).status, 409, 'eerst heropenen');
    assert.equal((await heropen(id, w.fin)).status, 409, 'niet de indiener');
    const open = await heropen(id);
    assert.equal(open.status, 200, kort(open));
    const na = await rij(id);
    assert.deepEqual([na.stand, na.betaald, na.eerdereBetalingen.map((b) => b.kenmerk)], ['goedgekeurd', null, [nummer]], 'het spoor blijft');
    assert.equal(na.goedkeuringen.length, 1);
    assert.equal((await heropen(id)).status, 409, 'een tweede druk heropent niets');
    assert.equal(await w.saldo(), begin, 'heropenen betaalt niet');

    bank.weiger(false);
    const voor = bank.betalingen(), tweede = await w.betaal(id);
    assert.equal(tweede.status, 200, kort(tweede));
    assert.notEqual(tweede.body.uitgave.betaald.kenmerk, nummer, 'een nieuwe opdracht');
    assert.equal(bank.betalingen(), voor + 1, 'met een eigen sleutel bij de bank');
    assert.equal((await rij(id)).stand, 'betaald');
    assert.equal(await w.saldo(), begin - 12000, 'een keer afgeschreven');
    assert.deepEqual((await w.betaal(id)).body, tweede.body, 'nog eens drukken betaalt niet nog eens');
    assert.equal(await w.saldo(), begin - 12000);
  } finally { if (w) await w.f.sluit(); bank.weg(); }
});

test('2. de stand komt van de opdracht zelf, ook als de bank pas dagen later weigert', () => {
  let status = 'INGEDIEND';
  const { werkBankUitkomst } = require('../server/kern/werkbetaling')({ db: { data: {} }, save() {},
    opdrachten: { vind: (id) => (id === 'BO1' ? { id, soort: 'sepa-uit', status } : id === 'BO2' ? { id, soort: 'pay-uit', status: 'TERUGGEBOEKT' } : null) } });
  const van = (via, kenmerk = 'BO1') => bankstand({ betaald: { via, kenmerk } }, werkBankUitkomst);
  for (const goed of ['GEBOEKT', 'INGEDIEND', 'ONBEKEND', 'AFGEWIKKELD']) { status = goed; assert.equal(van('entiteit'), null, goed); }
  status = 'MISLUKT';
  assert.deepEqual([van('entiteit').terug, van('entiteit').stand], [false, 'terugboeking loopt'], 'nog niet te heropenen');
  status = 'TERUGGEBOEKT';
  assert.equal(van('entiteit').terug, true); assert.equal(van('rekening').terug, true, 'ook via de eigen RTG-rekening van een lid');
  assert.equal(van('extern'), null, 'een zelf genoteerd kenmerk is geen opdracht');
  assert.equal(van('entiteit', 'BO2'), null, 'een opdracht van een andere soort telt niet');
  assert.equal(van('entiteit', 'boeking-1'), null, 'een overboeking binnen RTG kan niet terugkomen');
  assert.equal(bankstand({}, werkBankUitkomst), null);
});

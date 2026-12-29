/* WAT EEN KEER MAG, GEBEURT EEN KEER, ook als het verzoek er twee keer tegelijk is.

   Een handtekening, een bezitsbewijs en een uitdaging zijn elk voor een gebruik, en vijf pogingen zijn er vijf. Op PostgreSQL werkt ieder verzoek
   op zijn eigen kopie, dus "kijken of hij er nog is en hem dan weghalen" ziet hem in twee verzoeken tegelijk nog
   staan. Verbruiken is daarom een eigen stap onder het slot van de collectie, vastgelegd voordat er iets gebeurt.
   Met de echte modules op de echte opslaglaag; alleen de databaseverbinding is nagespeeld (./lib/verzoekopslag.js). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { opslag, db } = require('./lib/verzoekopslag');
const context = require('../server/db/verzoekcontext');

const save = () => context.noteerSave();
const tel = lijst => lijst.reduce((n, x) => ({ ...n, [x]: (n[x] || 0) + 1 }), {});
// de anderen krijgen tien beurten: zo treffen verzoeken elkaar ook echt, zonder te gokken op een aantal milliseconden
const even = async () => { for (let i = 0; i < 10; i++) await new Promise(r => setImmediate(r)); };

function toestel() {
  const paar = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const { kty, crv, x, y } = paar.publicKey.export({ format: 'jwk' });
  return { jwk: { kty, crv, x, y }, teken: tekst =>
    crypto.sign('sha256', Buffer.from(tekst), { key: paar.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url') };
}

const handtekening = (o, voerUit) => {
  const hand = require('../server/kern/kantoor/tweedehandtekening')({ db, save, bewerkCollectie: o.stap });
  hand.registreer('proef', { wat: 'een proef', voerUit });
  return { hand, vraag: async () => (await o.verzoek(() => hand.vraag({ actie: 'proef', lijf: {}, door: 'user-1' }))).aanvraag.id };
};

/* De handeling lukt, de bank zegt nee, of zij valt om: drie keer dezelfde vraag, want alle drie verbruiken haar. */
for (const [uitslag, doe, eerst] of [
  ['lukt', () => ({ ok: true }), 200],
  ['krijgt een nee', () => ({ status: 422, error: 'de bank zegt nee' }), 422],
  ['valt om', () => { throw new Error('de lijn is weg'); }, 'fout']
]) {
  test('tweede handtekening die ' + uitslag + ': vier bevestigingen tegelijk, een uitvoering, en daarna is zij weg', async () => {
    let keer = 0;
    const o = opslag({ kantoorHandtekeningen: [] });
    const { hand, vraag } = handtekening(o, async () => { keer++; await even(); return doe(); });
    const id = await vraag();
    const teken = () => o.verzoek(() => hand.bevestig({ id, door: 'user-2' })).then(r => r.status || 200, () => 'fout');
    assert.deepEqual(tel(await Promise.all([teken(), teken(), teken(), teken()])), { [eerst]: 1, 409: 3 });
    assert.equal(await teken(), 404);
    assert.equal(keer, 1);
    assert.deepEqual(o.bewaard('kantoorHandtekeningen'), []);
  });
}

test('tweede handtekening: intrekken en bevestigen tegelijk, dan geldt er een', async () => {
  const o = opslag({ kantoorHandtekeningen: [] });
  let keer = 0;
  const { hand, vraag } = handtekening(o, () => { keer++; return { ok: true }; });
  for (let ronde = 0; ronde < 6; ronde++) {
    keer = 0;
    const id = await vraag();
    const werk = [() => hand.annuleer({ id, door: 'user-1' }), () => hand.bevestig({ id, door: 'user-2' })];
    if (ronde % 2) werk.reverse();
    const uit = await Promise.all(werk.map(w => o.verzoek(w).catch(e => ({ status: 409, code: e.code }))));
    const [eerste, tweede] = uit.map(r => r.status || 200).sort();
    assert.equal(eerste, 200); assert.ok([404, 409].includes(tweede), String(tweede));
    const [ingetrokken, uitgevoerd] = [uit.some(r => r.ingetrokken), uit.some(r => r.handeling)];
    assert.ok(ingetrokken !== uitgevoerd && (keer === 1 || !uitgevoerd), 'wie leest dat hij heeft ingetrokken, heeft dat ook');
  }
});

test('tweede handtekening: botst het verzoek aan het eind, dan is er niets gebeurd en kan dezelfde collega het nog eens doen', async () => {
  const o = opslag({ kantoorHandtekeningen: [], bank: { rood: false, saldo: 0 } });
  let tussendoor = () => o.verzoek(() => { db.data.bank.saldo = 100; save(); });
  const { hand, vraag } = handtekening(o, async () => {
    const b = db.data.bank, saldo = b.saldo;
    if (tussendoor) { const doe = tussendoor; tussendoor = null; await doe(); }
    b.rood = true; b.saldo = saldo - 5; save();
    return { ok: true };
  });
  const id = await vraag(), teken = () => o.verzoek(() => hand.bevestig({ id, door: 'user-2' }));
  await assert.rejects(teken(), { code: 'PG_REQUEST_CONFLICT' });
  assert.deepEqual(o.bewaard('bank'), { rood: false, saldo: 100 }, 'van de eerste poging staat er niets');
  assert.deepEqual((await o.verzoek(() => hand.open())).aanvragen.map(a => a.id), [id], 'en de aanvraag is er nog');
  assert.equal((await teken()).handeling, 'proef');
  assert.deepEqual(o.bewaard('bank'), { rood: true, saldo: 95 });
  assert.equal((await teken()).status, 404);
  assert.deepEqual(o.bewaard('kantoorHandtekeningen'), []);
});

/* DE LOSSE GELDMOTOR staat buiten onze vastlegging: wat hij boekte, staat er nog als het verzoek botst. Deze doet met
   een sleutel wat motor/src/pay.rs doet: dezelfde boeking nog eens geeft haar terug met de stand van nu, en een andere
   boeking onder dezelfde sleutel weigert hij. De echte motor staat in test/geld-motorsleutel.test.js. */
const { SLEUTEL } = require('../server/db/economische-identiteit');
function nepmotor(saldi) {
  const gezien = new Map(), geboekt = [];
  return { saldi, geboekt, async bankBoek({ van, naar, centen, soort, oms, ref, economischeSleutel: s }) {
    await even();
    if (s && !SLEUTEL.test(s)) return { status: 400, error: 'De economische sleutel heeft geen vaste hashvorm.' };
    const wat = [van, naar, centen, soort, ref || ''].join('|'), al = s && gezien.get(s);
    if (al && al.wat !== wat) return { status: 409, error: 'Deze economische sleutel hoort al bij een andere boeking.' };
    const b = al ? al.b : { id: 'BB' + (geboekt.length + 1), van, naar, centen, soort, oms, ref: ref || null, at: 1 };
    if (!al) { saldi[van] = (saldi[van] || 0) - centen; saldi[naar] = (saldi[naar] || 0) + centen; geboekt.push(soort); if (s) gezien.set(s, { wat, b }); }
    return { ok: true, boeking: b, herhaald: !!al, saldoVan: saldi[van], saldoNaar: saldi[naar] };
  } };
}
/* Het echte grootboek met de echte incassoronde, op de gegevens van het lopende verzoek. */
function incassobank(motorklant, geldModus, nu) {
  const d = () => db.data, saldoVan = rek => d().bankSaldi[rek] || 0, rekMeta = iban => d().bankRekeningen[iban] || null;
  let nr = 0;
  const boeker = require('../server/kern/bank/grootboek')({ MIN_CENTEN: 1, MAX_CENTEN: 1e8, d, save, saldoVan, rekMeta, geldModus, motorklant,
    saldi: () => d().bankSaldi, saldiLezen: () => d().bankSaldi, grootboek: () => d().bankBoekingen, isExtern: r => r.startsWith('extern:'),
    bodem: r => (r.startsWith('extern:') ? -Infinity : 0), id: v => v + 'J' + (++nr), schoon: s => s, nu: () => nu, bordSeintje() {} });
  return { ...boeker, ...require('../server/kern/bank/incasso')({ db, save, crypto, schoon: s => s, nu: () => nu, d, boekAsync: boeker.boekAsync,
    rekMeta, metIdem: async (k, a, fn) => fn() }) };
}
const DAG = 86400000, NU = 400 * DAG, HUUR = 80000;
const bankstand = () => ({ kantoorHandtekeningen: [], bankBoekingen: [], bankSaldi: { 'extern:kaart': -500000, LID: 500000 },
  bankRekeningen: { LID: { iban: 'LID' }, HUIS: { iban: 'HUIS' } }, bankTerugkerend: [{ id: 'TK1', vanIban: 'LID', naarIban: 'HUIS',
    centen: HUUR, interval: 'maand', actief: true, oms: 'huur', volgendeAt: NU - 61 * DAG, laatsteAt: null, mislukt: 0 }] });

for (const geldModus of ['motor', 'schaduw']) {
  test('tweede handtekening onder een incassoronde (' + geldModus + '): botst zij, dan telt elke termijn toch een keer', async () => {
    const o = opslag(bankstand()), motor = nepmotor({ 'extern:kaart': -500000, LID: 500000 });
    const bank = incassobank(motor, geldModus, NU);
    // het lid stort een euro net voordat de ronde wordt vastgelegd: twee keer hetzelfde saldo
    let tussendoor = () => o.verzoek(() => bank.boekAsync({ van: 'extern:kaart', naar: 'LID', centen: 100, soort: 'storting' }));
    const { hand, vraag } = handtekening(o, async () => {
      const uit = await bank.bankIncassoRonde();
      if (tussendoor) { const doe = tussendoor; tussendoor = null; await doe(); }
      return uit;
    });
    const id = await vraag(), teken = () => o.verzoek(() => hand.bevestig({ id, door: 'user-2' }));
    await assert.rejects(teken(), { code: 'PG_REQUEST_CONFLICT' });
    const uit = await teken();
    assert.deepEqual([uit.uitgevoerd, uit.mislukt, uit.bedragCenten], [3, 0, 3 * HUUR], 'drie maanden achter zijn drie termijnen');
    const saldi = { 'extern:kaart': -500100, LID: 500100 - 3 * HUUR, HUIS: 3 * HUUR };
    assert.deepEqual(o.bewaard('bankSaldi'), saldi);
    if (geldModus === 'motor') {
      assert.deepEqual(motor.saldi, saldi, 'bij de motor telt geen termijn een tweede keer, en ons saldo volgt hem');
      assert.equal(motor.geboekt.filter(s => s === 'incasso').length, 3);
    }
    const regels = o.bewaard('bankBoekingen').filter(b => b.soort === 'incasso');
    assert.equal(regels.length, 3); assert.equal(new Set(regels.map(b => b.id)).size, 3);
    assert.deepEqual(Object.keys(regels[0]).sort(), ['at', 'centen', 'id', 'naar', 'oms', 'ref', 'soort', 'van'], 'de regel zelf is geen veld rijker');
    const t = o.bewaard('bankTerugkerend')[0];
    assert.deepEqual([t.laatsteAt, t.volgendeAt, t.mislukt], [NU - DAG, NU + 29 * DAG, 0], 'en de volgende is die van volgende maand');
  });
}

test('vaste betalingen met de losse motor: twee rondes tegelijk tellen elke termijn een keer en slaan er geen over', async () => {
  const o = opslag(bankstand()), motor = nepmotor({ 'extern:kaart': -500000, LID: 500000 });
  const bank = incassobank(motor, 'motor', NU);
  const [een, twee] = await o.verzoek(() => Promise.all([bank.bankIncassoRonde(), bank.bankIncassoRonde()]));
  assert.equal(motor.saldi.HUIS, 3 * HUUR);
  assert.equal(een.uitgevoerd + twee.uitgevoerd, 3, 'samen melden zij de drie die er waren');
  assert.equal(o.bewaard('bankTerugkerend')[0].volgendeAt, NU + 29 * DAG);
  assert.deepEqual(o.bewaard('bankSaldi'), motor.saldi);
});

test('tweede handtekening: voert een andere server haar uit, dan wacht deze, en van een server die wegviel twee minuten', async t => {
  const o = opslag({ kantoorHandtekeningen: [] });
  let keer = 0, open;
  const een = handtekening(o, () => { keer++; return new Promise(r => { open = r; }); }), twee = handtekening(o, () => { keer++; return { ok: true }; });
  const id = await een.vraag();
  const weg = o.verzoek(() => een.hand.bevestig({ id, door: 'user-2' }), { geweigerd: r => !!r.error });
  for (let i = 0; i < 500 && !open; i++) await even();
  assert.ok(open, 'de eerste server is aan het uitvoeren');
  const geweigerd = r => !!r.error;
  const op = (hand, wat) => o.verzoek(() => hand[wat]({ id, door: 'user-3' }), { geweigerd }).then(r => r.status || 200);
  for (const hand of [een.hand, twee.hand]) for (const wat of ['bevestig', 'annuleer']) assert.equal(await op(hand, wat), 409, wat);
  assert.equal(keer, 1);
  const klok = require('../server/lib/klok'), nu = klok.nu();
  t.mock.method(klok, 'nu', () => nu + 121000); // de eerste server gaf nooit meer antwoord
  assert.equal(await op(twee.hand, 'bevestig'), 200);
  assert.equal(keer, 2);
  open({ ok: true });
  assert.equal((await weg).status, 409, 'en als hij toch nog terugkomt, legt hij niets meer vast');
  assert.deepEqual((await o.verzoek(() => een.hand.open())).aanvragen, []);
});

test('bezitsbewijs: een bewijs opent van vier betalingen tegelijk er een, ook als de klok stilstaat', async t => {
  const o = opslag({ bezitsbewijzen: {}, boek: [] });
  const { jwk, teken } = toestel();
  const { maakBezitsbewijs } = require('../server/kern/identiteit/bezitsbewijs');
  const poort = maakBezitsbewijs({ db, bewerkCollectie: o.stap, toestellen: { publiekeSleutelVan: () => jwk } });
  const sess = { key: 'user-1', sessieContext: { sleutelbinding: { keyRef: 'a'.repeat(32) } } };
  const nu = Date.now(); t.mock.method(Date, 'now', () => nu); // op dezelfde milliseconde
  for (let ronde = 0; ronde < 8; ronde++) {
    const kop = Buffer.from(JSON.stringify({ jti: 'bewijs-van-ronde-' + ronde, tijd: nu, methode: 'POST', pad: '/api/pay/tik' })).toString('base64url');
    const betaal = () => o.verzoek(async () => {
      const uit = await poort.controleer({ sess, methode: 'POST', pad: '/api/pay/tik', kop: kop + '.' + teken(kop), stand: 'verplicht' });
      if (uit.stand !== 'bewezen') return uit.reden;
      await even(); // de route doet haar werk
      await o.stap({ boek: 'lijst' }, k => { k.boek.push(ronde); });
      return uit.stand;
    });
    assert.deepEqual(tel(await Promise.all([betaal(), betaal(), betaal(), betaal()])), { bewezen: 1, 'Dit bezitsbewijs is al gebruikt.': 3 });
  }
  assert.deepEqual(o.bewaard('boek').sort(), [0, 1, 2, 3, 4, 5, 6, 7], 'een betaling per bewijs');
});

test('uitdaging van een toestel: twee koppelingen tegelijk, en alleen de eerste krijgt haar', async () => {
  const o = opslag({ toestelregister: {}, toesteluitdaging: {} });
  const t = require('../server/kern/identiteit/toestellen').maakToestellen({ db, save, bewerkCollectie: o.stap });
  const een = toestel(), twee = toestel();
  const { nonce } = await o.verzoek(() => t.uitdaging('user-1'));
  const bind = d => o.verzoek(() => t.bind('user-1', d.jwk, d.teken(nonce), 'Telefoon'));
  const uit = await Promise.all([bind(een), bind(twee)]);
  assert.deepEqual(tel(uit.map(r => r.error || 'gekoppeld')), { gekoppeld: 1, 'De uitdaging is verlopen. Probeer het opnieuw.': 1 });
  assert.equal(Object.keys(o.bewaard('toestelregister')).length, 1);
  assert.deepEqual(o.bewaard('toesteluitdaging'), {});
});

test('eigenaarsherstel: van veertig raders tegelijk krijgen er vijf een oordeel, en de regel van de start blijft staan', async () => {
  const o = opslag({});
  const herstel = require('../server/kern/eigenaarherstel')({ db, save, bewerkCollectie: o.stap, beveiligVan: () => null });
  const vreemd = () => require('../server/kern/herstelquorum').munt().delen;
  const { delen } = await o.verzoek(() => herstel.richtIn());
  await o.verzoek(() => herstel.start(delen[0], delen[1]));
  const raad = naam => o.verzoek(() => herstel[naam](...vreemd()), { geweigerd: r => !!r.error }).then(r => r.status);
  assert.deepEqual(tel(await Promise.all(Array.from({ length: 40 }, () => raad('start')))), { 401: 5, 429: 35 });
  assert.equal(await raad('start'), 429, 'en daarna is het een uur dicht');
  for (let i = 0; i < 60; i++) await raad('voltooi');
  const { log } = await o.verzoek(() => herstel.stand());
  assert.deepEqual(log.map(r => [r.code, r.aantal || 1]),
    [['eigenaarherstel-mislukt', 65], ['eigenaarherstel-gestart', 1], ['eigenaarherstel-ingericht', 1]]);
});

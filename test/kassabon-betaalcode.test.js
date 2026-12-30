/* AAN DE GEWONE KASSA KRIJGT ELKE BETALING MET EEN BETAALCODE PRECIES EEN BON (server/kern/kassa/betaalbon.js).

   Het geld beweegt met een eigen vastlegging, en de bon komt daarna met de rest van het verzoek. Dus gaat elke toets hier
   over wat er gebeurt als die laatste stap misgaat: er is een keer betaald, en die betaling krijgt een bon, een factuur en
   een keer de voorraad eraf. Van de server zelf, van een collega die dezelfde rekening opent, of van de ronde.

   De routes, de betaalkant en de verzoekgrens van PostgreSQL zijn echt (./lib/gewonekassa.js). Er wordt geteld wat er in de
   DATABASE staat. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const gewonekassa = require('./lib/gewonekassa');
const { context } = require('./lib/verzoekdeur');

const MINUUT = 60000, KAMER = [['p1', 'Kamer 4', 20], ['p2', 'Kamer 4', 15]];
/* De database wijst de laatste vastlegging `keer` keer af, zoals bij een botsing. Vaker dan de server het zelf probeert,
   en het verzoek is voorgoed weg. */
const botst = (w, keer) => { w.motor.code = 'PG_REQUEST_CONFLICT'; w.motor.faal = () => keer-- > 0; };
async function mislukt(w, doe) {
  botst(w, 99);
  const r = await doe();
  w.motor.faal = null;
  assert.equal(r.status, 409, JSON.stringify(r.body));
  assert.match(r.body.error, /De betaling van € [\d,]+ is binnen\. Reken niet opnieuw af/);
  return r;
}
const stand = w => ({ bonnen: w.kassabonnen().length, geld: w.geld(), zonderBon: w.zonderBon() });
/* Een vastlegging halverwege het verzoek stuit op een ander verzoek (server/db/postgres-poorten.js). */
const stuit = () => { const e = Object.assign(new Error('proef: een ander was eerst'), { code: 'PG_REQUEST_CONFLICT' });
  context.huidige().hardeFout = e; throw e; };

for (const [drager, haal] of [['de code', w => w.code()], ['de QR', w => w.qr()]]) {
  test('botst een verkoop na de betaling, dan maakt de server haar zelf af (' + drager + ')', async t => {
    const w = await gewonekassa(t);
    const payCode = await haal(w);
    botst(w, 2);
    const r = await w.verkoop({ payCode, idem: 'v1' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    await w.facturen_klaar();
    assert.deepEqual(stand(w), { bonnen: 1, geld: [['lid:Kobalt', 350]], zonderBon: 0 });
    assert.deepEqual([w.facturen(), w.vergoedingen().length, w.zaak().voorraad], [[[r.body.sale.id, 3.5, 'Kobalt']], 1, -1]);
    assert.equal(w.kassabonnen()[0].betaler, 'Kobalt');
    assert.doesNotMatch(JSON.stringify([w.bewaard('payKasToegang'), w.bewaard('linkCapToegang')]), /Koffie/, 'wat er gekocht is, staat alleen nog op de bon');
  });
  test('botst het uitchecken na de betaling, dan gaat de rekening een keer dicht (' + drager + ')', async t => {
    const w = await gewonekassa(t, { posten: KAMER });
    const payCode = await haal(w);
    botst(w, 2);
    const r = await w.uitchecken({ payCode, idem: 'u1', splitsMet: ['Amber'] });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.deepEqual(stand(w), { bonnen: 1, geld: [['lid:Kobalt', 3500]], zonderBon: 0 });
    assert.deepEqual([w.open(), w.zaak().rooms[0].hk.status, w.vergoedingen().length], [[], 'vuil', 1]);
    assert.deepEqual([r.body.gesplitst, new Set(w.klompjes).size], [{ vrienden: 1, perPersoon: 1750 }, 1], 'splitsen gaat onder een sleutel');
  });
}

test('gaat het opslaan voorgoed mis, dan zegt de kassa dat er betaald is en maakt de ronde de bon', async t => {
  const w = await gewonekassa(t);
  await mislukt(w, async () => w.verkoop({ payCode: await w.code(), idem: 'v1', desc: 'bij de bar' }));
  assert.deepEqual(stand(w), { bonnen: 0, geld: [['lid:Kobalt', 350]], zonderBon: 1 });
  await w.later(9 * MINUUT); await w.kassaronde();
  assert.equal(w.kassabonnen().length, 0, 'zolang de betaalcode nog kan leven, blijft de ronde eraf');
  await w.later(2 * MINUUT); await w.kassaronde(); await w.kassaronde();
  assert.deepEqual(stand(w), { bonnen: 1, geld: [['lid:Kobalt', 350]], zonderBon: 0 });
  const [bon] = w.kassabonnen();
  assert.deepEqual([bon.betaler, bon.total, bon.items, bon.desc, bon.actor, bon.betaaldienstKosten],
    ['Kobalt', 3.5, [{ name: 'Koffie', qty: 1, price: 3.5 }], 'bij de bar', 'Sam', 14]);
  assert.deepEqual([w.facturen(), w.vergoedingen().length, w.zaak().voorraad], [[[bon.id, 3.5, 'Kobalt']], 1, -1]);
});

for (const [drager, haal] of [['de code', w => w.code()], ['de QR', w => w.qr()]]) {
  test('wie daarna opnieuw afrekent, krijgt de bon en betaalt niet nog eens (' + drager + ')', async t => {
    const w = await gewonekassa(t);
    await mislukt(w, async () => w.verkoop({ payCode: await haal(w), idem: 'v1' }));
    const payCode = await haal(w);
    const meteen = await w.verkoop({ payCode, idem: 'v2' });
    assert.deepEqual([meteen.status, /over een minuut/.test(meteen.body.error)], [409, true], JSON.stringify(meteen.body));
    await w.later(2 * MINUUT);
    const r = await w.verkoop({ payCode, idem: 'v3' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.match(r.body.melding, /al binnen/);
    assert.deepEqual([stand(w), r.body.sale.id], [{ bonnen: 1, geld: [['lid:Kobalt', 350]], zonderBon: 0 }, w.kassabonnen()[0].id]);
    const erna = await w.verkoop({ payCode, idem: 'v4' });
    assert.deepEqual([erna.status, erna.body.melding, stand(w).bonnen, w.geld().length], [200, undefined, 2, 2],
      'met de code die hij toen liet zien, kan hij daarna gewoon betalen');
  });
}

test('stuit de verkoop tussen de betaling en de vergoeding, dan komt die er toch, een keer', async t => {
  const w = await gewonekassa(t);
  let nog = 1;
  w.stuk.stap = sleutel => { if (sleutel.startsWith('kas-na:') && nog-- > 0) stuit(); };
  botst(w, 1);   // en de ronde die daarna komt, botst zelf ook nog eens
  const r = await w.verkoop({ payCode: await w.code(), idem: 'v1' });
  assert.deepEqual([r.status, r.body.melding, r.body.herhaald], [200, undefined, undefined], JSON.stringify(r.body));
  assert.deepEqual([stand(w), w.vergoedingen().length], [{ bonnen: 1, geld: [['lid:Kobalt', 350]], zonderBon: 0 }, 1]);
});

test('stuit de verkoop tussen de code en het geld, dan begint de server opnieuw en betaalt de klant een keer', async t => {
  const w = await gewonekassa(t);
  let nog = 2;
  w.stuk.tussen = () => { if (nog-- > 0) stuit(); };
  const r = await w.verkoop({ payCode: await w.code(), idem: 'v1' });
  assert.deepEqual([r.status, r.body.melding, r.body.herhaald], [200, undefined, undefined], JSON.stringify(r.body));
  assert.deepEqual([stand(w), w.vergoedingen().length], [{ bonnen: 1, geld: [['lid:Kobalt', 350]], zonderBon: 0 }, 1]);
});

test('blijft het daar stuiten, dan zegt de kassa dat het niet zeker is, en is er niets betaald', async t => {
  const w = await gewonekassa(t);
  const code = await w.code();
  w.stuk.tussen = stuit;
  const r = await w.verkoop({ payCode: code, idem: 'v1' });
  assert.deepEqual([r.status, /nog niet zeker of de betaling gelukt is/.test(r.body.error), w.geld()], [409, true, []], JSON.stringify(r.body));
  w.stuk.tussen = null;
  await w.later(2 * MINUUT);
  assert.equal((await w.verkoop({ payCode: code, idem: 'v1' })).status, 200);
  assert.deepEqual(stand(w), { bonnen: 1, geld: [['lid:Kobalt', 350]], zonderBon: 0 });
});

test('dezelfde knop nog eens is dezelfde bon', async t => {
  const w = await gewonekassa(t, { posten: KAMER });
  const code = await w.code();
  await mislukt(w, () => w.verkoop({ payCode: code, idem: 'v1' }));
  const nog = await w.code();
  await mislukt(w, () => w.uitchecken({ payCode: nog, idem: 'u1' }));
  const a = await w.verkoop({ payCode: code, idem: 'v1' }), b = await w.uitchecken({ payCode: nog, idem: 'u1' });
  assert.deepEqual([a.status, b.status], [200, 200], JSON.stringify([a.body, b.body]));
  assert.deepEqual([w.kassabonnen().map(x => x.total).sort(), w.geld().length, w.zonderBon(), w.open()], [[3.5, 35], 2, 0, []]);
});

test('en dezelfde knop nadat de ronde de bon al maakte, ook', async t => {
  const w = await gewonekassa(t);
  const payCode = await w.code();
  await mislukt(w, () => w.verkoop({ payCode, idem: 'v1' }));
  await w.later(11 * MINUUT); await w.kassaronde();
  const r = await w.verkoop({ payCode, idem: 'v1' });
  assert.deepEqual([r.status, r.body.sale.id, /al binnen/.test(r.body.melding)], [200, w.kassabonnen()[0].id, true], JSON.stringify(r.body));
  assert.deepEqual(stand(w), { bonnen: 1, geld: [['lid:Kobalt', 350]], zonderBon: 0 });
});

test('dezelfde klant met hetzelfde bedrag bij een andere zaak is een andere verkoop', async t => {
  const w = await gewonekassa(t);
  await mislukt(w, async () => w.verkoop({ payCode: await w.code(), idem: 'v1' }));
  const elders = await w.kern.kasInnen({ supplierCode: 'KAPPER', supplierNaam: 'Kapper', code: await w.code(), centen: 350, oms: 'Knippen', idem: 'k1',
    bon: 'k1', stuk: { sale: { id: 'k1', total: 3.5 }, posten: null } });
  assert.deepEqual([elders.ok, w.geld().length], [true, 2], JSON.stringify(elders));
  assert.deepEqual(['MODE', 'KAPPER', 'NIEMAND'].map(supplierCode => w.kern.pay.kasZonderBon({ supplierCode }).length), [1, 1, 0]);
});

test('een rekening en een losse verkoop van hetzelfde bedrag zijn twee verkopen', async t => {
  const w = await gewonekassa(t, { posten: KAMER });
  await mislukt(w, async () => w.uitchecken({ payCode: await w.code(), idem: 'u1' }));
  const r = await w.verkoop({ payCode: await w.code(), idem: 'v1', total: 35 });
  assert.deepEqual([r.status, r.body.melding, w.geld().length, w.zonderBon()], [200, undefined, 2, 1], JSON.stringify(r.body));
});

test('een andere klant of een ander bedrag is een andere verkoop, en contant ook', async t => {
  const w = await gewonekassa(t);
  await mislukt(w, async () => w.verkoop({ payCode: await w.code(), idem: 'v1' }));
  const uit = [await w.verkoop({ payCode: await w.code('Amber'), idem: 'v2' }), await w.verkoop({ payCode: await w.code(), idem: 'v3', total: 4 }),
    await w.verkoop({ method: 'contant', idem: 'v4' })];
  assert.deepEqual(uit.map(r => [r.status, r.body.melding]), [[200, undefined], [200, undefined], [200, undefined]]);
  assert.deepEqual([w.kassabonnen().length, w.geld().length, w.zonderBon()], [3, 3, 1]);
});

test('een rekening waarvan de bon wegviel: een collega met een andere klant krijgt die bon', async t => {
  const w = await gewonekassa(t, { posten: KAMER });
  await mislukt(w, async () => w.uitchecken({ payCode: await w.code(), idem: 'u1' }));
  assert.deepEqual([stand(w).bonnen, w.open()], [0, ['p1', 'p2']]);
  const ander = await w.code('Amber');
  const r = await w.uitchecken({ payCode: ander, idem: 'u2', splitsMet: ['Ibis'] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual([r.body.betaler, /al binnen/.test(r.body.melding)], ['Kobalt', true]);
  assert.deepEqual([r.body.gesplitst, r.body.splitsFout, w.klompjes], [null, 'Niet gesplitst: dit is de bon van een betaling die er al was.', []],
    'Ibis krijgt geen verzoek uit naam van Kobalt');
  assert.deepEqual([stand(w), w.open()], [{ bonnen: 1, geld: [['lid:Kobalt', 3500]], zonderBon: 0 }, []]);
  const koffie = await w.verkoop({ payCode: ander, idem: 'v1' });
  assert.deepEqual([koffie.status, koffie.body.betaler], [200, 'Amber'], 'de code van Amber is niet gebruikt');
});

test('wie zo n rekening contant wil voldoen, hoort dat er al betaald is, en een nieuwe post blijft open', async t => {
  const w = await gewonekassa(t, { posten: [['t1', 'Tafel 1', 12]] });
  await mislukt(w, async () => w.uitchecken({ room: 'Tafel 1', payCode: await w.code(), idem: 'u1' }));
  await w.zet(d => { d.posSales.MODE.unshift({ id: 't2', room: 'Tafel 1', total: 5, method: 'tafel', at: new Date().toISOString() }); });
  const nee = await w.uitchecken({ room: 'Tafel 1', method: 'contant' });
  assert.deepEqual([nee.status, nee.body.error], [409, 'Hiervoor is al € 12,00 betaald met RTG Pay, door Kobalt. De bon staat er nu; neem hier geen geld voor aan.']);
  assert.deepEqual([w.open(), w.kassabonnen().map(b => b.method)], [['t2'], ['rtgpay']]);
  const rest = await w.uitchecken({ room: 'Tafel 1', method: 'contant' });
  assert.deepEqual([rest.status, rest.body.sale.total, w.open(), w.zaak().tables[0].status], [200, 5, [], 'vrij']);
});

test('was de rekening intussen op een andere manier voldaan, dan zegt de bon dat er dubbel betaald is', async t => {
  const w = await gewonekassa(t, { posten: KAMER });
  await mislukt(w, async () => w.uitchecken({ payCode: await w.code(), idem: 'u1' }));
  await w.zet(d => { for (const b of d.posSales.MODE) b.settled = true; });
  await w.later(11 * MINUUT); await w.kassaronde();
  assert.match(w.kassabonnen()[0].desc, /^DUBBEL BETAALD, geef dit terug: Check-out Kamer 4/);
  assert.match(w.logboek.at(-1), /^LET OP: Kamer 4 is dubbel betaald\. Geef € 35 terug aan Kobalt/);
  assert.equal(w.zaak().rooms[0].hk, undefined, 'de kamer was al klaar en wordt niet nog eens vuil');
});

test('bleef de betaling hangen voor er iets geboekt was, dan betaalt de klant gewoon opnieuw, een keer', async t => {
  const w = await gewonekassa(t);
  w.stuk.opladen = () => ({ status: 503, error: 'proef: de oplading is niet zeker' });
  const eerst = await w.verkoop({ payCode: await w.code(), idem: 'v1' });
  assert.deepEqual([eerst.status, w.geld(), w.zonderBon()], [503, [], 1]);
  const [hangt] = w.kern.pay.kasZonderBon({ supplierCode: 'MODE' });
  assert.deepEqual([await w.kern.pay.kasVerwerkt(hangt), w.zonderBon()], [null, 1], 'zolang er niet betaald is, blijft het stuk eraan hangen');
  w.stuk.opladen = null;
  assert.equal((await w.verkoop({ payCode: await w.code(), idem: 'v2' })).status, 409, 'die eerste kan nog bezig zijn');
  await w.later(2 * MINUUT);
  const r = await w.verkoop({ payCode: await w.code(), idem: 'v3' });
  assert.deepEqual([r.status, r.body.melding], [200, undefined], JSON.stringify(r.body));
  assert.deepEqual([stand(w), w.codes()], [{ bonnen: 1, geld: [['lid:Kobalt', 350]], zonderBon: 0 }, ['betaald', 'ingetrokken', 'open']], 'de code van de eerste keer ging terug');
});

test('bleef zij hangen nadat er geboekt was, dan is die boeking de betaling', async t => {
  const w = await gewonekassa(t);
  w.stuk.crash = true;
  const eerst = await w.verkoop({ payCode: await w.code(), idem: 'v1' });
  assert.deepEqual([eerst.status, w.geld().length, stand(w).bonnen], [503, 1, 0], JSON.stringify(eerst.body));
  await w.later(2 * MINUUT);
  const r = await w.verkoop({ payCode: await w.code(), idem: 'v2' });
  assert.deepEqual([r.status, /al binnen/.test(r.body.melding)], [200, true], JSON.stringify(r.body));
  assert.deepEqual([stand(w), w.vergoedingen().length], [{ bonnen: 1, geld: [['lid:Kobalt', 350]], zonderBon: 0 }, 1]);
});

for (const tweedeKans of [true, false]) {
  test('opent een collega de rekening terwijl de betaling net binnen is, dan komt er een bon (tweede kans: ' + tweedeKans + ')', async t => {
    const w = await gewonekassa(t, { posten: KAMER, tweedeKans });
    let collega;
    w.ogen.klaar = () => context.zonder(async () => { collega = await w.uitchecken({ method: 'contant', idem: 'u2' }); });
    const r = await w.uitchecken({ payCode: await w.code(), idem: 'u1' });
    assert.deepEqual([collega.status, /al € 35,00 betaald/.test(collega.body.error)], [409, true], JSON.stringify(collega.body));
    assert.equal(r.status, tweedeKans ? 200 : 409, JSON.stringify(r.body));
    assert.deepEqual([stand(w), w.open()], [{ bonnen: 1, geld: [['lid:Kobalt', 3500]], zonderBon: 0 }, []]);
  });
}

/* De collega is een ander scherm van dezelfde zaak. Hij komt precies tussen de betaling en de bon van dit verzoek. */
test('maakte een collega de bon terwijl deze verkoop hem nog schreef, dan blijft het bij die ene', async t => {
  const w = await gewonekassa(t);
  const echt = w.kern.pay.kasVerwerkt;
  let collega;
  w.kern.pay.kasVerwerkt = async args => {
    w.kern.pay.kasVerwerkt = echt;
    await context.zonder(async () => { await w.later(2 * MINUUT); collega = await w.verkoop({ payCode: await w.code(), idem: 'v2', items: [] }); });
    return echt(args);
  };
  const r = await w.verkoop({ payCode: await w.code(), idem: 'v1', items: [] });
  await w.facturen_klaar();
  assert.deepEqual([collega.status, r.status, /staat al op de kassa/.test(r.body.error)], [200, 409, true], JSON.stringify([collega.body, r.body]));
  assert.deepEqual([stand(w), w.facturen().length], [{ bonnen: 1, geld: [['lid:Kobalt', 350]], zonderBon: 0 }, 1]);
});

test('blijft een betaling zonder bon hangen, dan zegt de kassa dat en blijft zij het niet proberen', async t => {
  const w = await gewonekassa(t);
  await mislukt(w, async () => w.verkoop({ payCode: await w.code(), idem: 'v1' }));
  await w.later(2 * MINUUT);
  let keer = 0;
  w.kern.pay.kasNaloop = async () => { if (++keer > 3) throw new Error('proef: hij blijft het proberen'); return {}; };
  const r = await w.verkoop({ payCode: await w.code(), idem: 'v2' });
  assert.deepEqual([r.status, /over een minuut/.test(r.body.error), keer, w.geld().length], [409, true, 1, 1], JSON.stringify(r.body));
});

test('maakte een andere server de bon net, dan begint hier geen tweede betaling', async t => {
  const w = await gewonekassa(t);
  await mislukt(w, async () => w.verkoop({ payCode: await w.code(), idem: 'v1' }));
  await w.later(2 * MINUUT);
  // die andere server haalde het stuk er net af, en zijn bon is hier nog niet aangekomen
  const echt = w.kern.pay.kasVerwerkt;
  w.kern.pay.kasVerwerkt = async args => { await echt(args); return null; };
  const r = await w.verkoop({ payCode: await w.code(), idem: 'v2' });
  assert.deepEqual([r.status, /over een minuut/.test(r.body.error)], [409, true], JSON.stringify(r.body));
  assert.deepEqual([w.geld().length, w.codes()], [1, ['betaald', 'open']], 'de nieuwe code is niet gebruikt');
});

test('lukt het afronden van de betaling niet, dan staat de bon er toch, en de ronde maakt er geen tweede', async t => {
  const w = await gewonekassa(t);
  const echt = w.kern.pay.kasVerwerkt;
  w.kern.pay.kasVerwerkt = async () => { throw new Error('proef: nu even niet'); };
  assert.equal((await w.verkoop({ payCode: await w.code(), idem: 'v1' })).status, 200);
  assert.deepEqual([w.kassabonnen().length, w.zonderBon()], [1, 1]);
  w.kern.pay.kasVerwerkt = echt;
  await w.later(11 * MINUUT); await w.kassaronde();
  assert.deepEqual([stand(w), w.zaak().voorraad, w.facturen().length], [{ bonnen: 1, geld: [['lid:Kobalt', 350]], zonderBon: 0 }, -1, 1]);
});

test('stond de server dagen stil, dan krijgt die betaling haar bon nog steeds', async t => {
  const w = await gewonekassa(t);
  await mislukt(w, async () => w.verkoop({ payCode: await w.code(), idem: 'v1' }));
  await w.later(3 * 24 * 60 * MINUUT);
  await w.code('Amber');   // een nieuwe code ruimt de oude op
  await w.kassaronde();
  assert.deepEqual(stand(w), { bonnen: 1, geld: [['lid:Kobalt', 350]], zonderBon: 0 });
});

/* VOORAF VASTZETTEN: de claim op de code ligt al vast voor de reservering dat doet. */
test('botst het vastzetten van een bedrag, dan maakt de server het zelf af, een keer', async t => {
  const w = await gewonekassa(t);
  const code = await w.code();
  botst(w, 2);
  const r = await w.vooraf({ code, idem: 'b1' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual([w.vastgezet(), w.codes()], [[['lid:Kobalt', 5000, 'open']], ['vooraf']]);
});
test('ging het vastzetten verloren, dan zet dezelfde vraag het bedrag alsnog vast', async t => {
  const w = await gewonekassa(t);
  const code = await w.code();
  botst(w, 99);
  assert.equal((await w.vooraf({ code, idem: 'b1' })).status, 409);
  w.motor.faal = null;
  assert.deepEqual(w.vastgezet(), []);
  w.stuk.opladen = { status: 402, error: 'proef: te weinig saldo' };
  const arm = await w.vooraf({ code, idem: 'b1' });
  assert.deepEqual([arm.status, arm.body.ok, arm.body.reservering, w.vastgezet()], [402, undefined, undefined, []], 'is het geld er niet meer, dan staat het ook niet vast, en dat zegt het antwoord');
  w.stuk.opladen = null;
  const nog = await w.vooraf({ code, idem: 'b1' });
  assert.deepEqual([nog.status, w.vastgezet()], [200, [['lid:Kobalt', 5000, 'open']]], JSON.stringify(nog.body));
  const weer = await w.vooraf({ code, idem: 'b1' });
  assert.deepEqual([weer.body.reservering, w.vastgezet().length], [nog.body.reservering, 1]);
  assert.equal((await w.vooraf({ code, idem: 'b2' })).status, 404, 'voor een ander verzoek is de code op');
});

test('een zaak kan zelf geen bon aan een betaling hangen', async t => {
  const w = await gewonekassa(t);
  const vals = { sale: { id: 'vals', total: 1000 }, posten: null };
  const r = await w.kern.linkCapAanvaard({ soort: 'supplier', code: 'MODE' }, await w.qr(), null, { centen: 350, stuk: vals, STUK: vals });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual([w.geld().length, w.zonderBon()], [1, 0]);
});

/* EEN BON IS NOOIT HOGER DAN WAT ER BETAALD IS, EN EEN BETALING NOOIT VAN EEN ANDER. De gevallen hieronder zijn op de kassa
   gewone momenten: een collega zet er iets bij, de volgende klant bestelt hetzelfde, de klant neemt er nog iets bij. */
const WIJN = { method: 'tafel', room: 'Tafel 1', total: 30, idem: 'erbij', items: [{ name: 'Fles wijn', qty: 1, price: 30 }] };
for (const [drager, haal] of [['de code', (w, wie) => w.code(wie)], ['de QR', (w, wie) => w.qr(wie)]]) {
  test('komt er iets bij terwijl de betaling loopt, dan is de bon wat er betaald is, en de rest blijft open (' + drager + ')', async t => {
    const w = await gewonekassa(t, { posten: [['t1', 'Tafel 1', 12]] });
    const payCode = await haal(w);
    // de collega zet de wijn erop als het geld binnen is, en dan botst dit verzoek: de server begint het opnieuw
    w.ogen.klaar = () => context.zonder(async () => { assert.equal((await w.verkoop(WIJN)).status, 200); botst(w, 1); });
    const r = await w.uitchecken({ room: 'Tafel 1', payCode, idem: 'u1', splitsMet: ['Amber'] });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.deepEqual([r.body.sale.total, r.body.betaler, r.body.melding],
      [12, 'Kobalt', 'De betaling van Kobalt was al binnen, en dit is de bon daarvan. Er is nu niet opnieuw betaald. Betaald is € 12,00; op Tafel 1 staat nog € 30,00 open.']);
    assert.deepEqual(stand(w), { bonnen: 1, geld: [['lid:Kobalt', 1200]], zonderBon: 0 });
    assert.deepEqual([w.open().length, w.bonnen().find(b => b.id === 't1').afgerekendMet, w.zaak().tables[0].status],
      [1, r.body.sale.id, 'bezet'], 'de wijn staat nog open, en de tafel is dus niet vrij');
    assert.deepEqual([r.body.gesplitst, new Set(w.klompjes).size], [{ vrienden: 1, perPersoon: 600 }, 1], 'gesplitst wordt wat er betaald is');
  });

  test('de volgende klant met dezelfde bestelling betaalt zelf: de betaling van de vorige hing nog (' + drager + ')', async t => {
    const w = await gewonekassa(t);
    w.stuk.opladen = () => ({ status: 503, error: 'proef: de oplading is niet zeker' });
    assert.equal((await w.verkoop({ payCode: await haal(w, 'Kobalt'), idem: 'v1' })).status, 503);
    w.stuk.opladen = null;
    await w.later(2 * MINUUT);
    const r = await w.verkoop({ payCode: await haal(w, 'Amber'), idem: 'v1' });   // het scherm maakt voor dezelfde bon dezelfde sleutel
    assert.deepEqual([r.status, r.body.betaler, r.body.melding], [200, 'Amber', undefined], JSON.stringify(r.body));
    assert.deepEqual(stand(w), { bonnen: 1, geld: [['lid:Amber', 350]], zonderBon: 0 }, 'Kobalt is al weg en betaalt niets');
  });

  test('had de vorige klant al betaald, dan krijgt die betaling haar bon en hoort de kassa van wie hij is (' + drager + ')', async t => {
    const w = await gewonekassa(t);
    await mislukt(w, async () => w.verkoop({ payCode: await haal(w, 'Kobalt'), idem: 'v1' }));
    await w.later(MINUUT);
    const vanAmber = await haal(w, 'Amber');
    const r = await w.verkoop({ payCode: vanAmber, idem: 'v1' });
    assert.deepEqual([r.status, r.body.betaler, r.body.melding], [200, 'Kobalt', 'De betaling van Kobalt was al binnen, en dit is de bon daarvan. ' +
      'Er is nu niet opnieuw betaald. De klant die nu voor u staat, heeft dus nog niet betaald: sla de verkoop opnieuw aan.'], JSON.stringify(r.body));
    assert.deepEqual(stand(w), { bonnen: 1, geld: [['lid:Kobalt', 350]], zonderBon: 0 });
    const zelf = await w.verkoop({ payCode: vanAmber, idem: 'v2' });   // na dat antwoord maakt het scherm een nieuwe sleutel
    assert.deepEqual([zelf.status, zelf.body.betaler, w.geld()], [200, 'Amber', [['lid:Amber', 350], ['lid:Kobalt', 350]]], JSON.stringify(zelf.body));
  });

  test('toont de klant dezelfde drager nog eens nadat de bon wegviel, dan komt de bon meteen (' + drager + ')', async t => {
    const w = await gewonekassa(t);
    const payCode = await haal(w);
    await mislukt(w, () => w.verkoop({ payCode, idem: 'v1' }));
    const r = await w.verkoop({ payCode, idem: 'v1' });
    assert.deepEqual([r.status, r.body.betaler, stand(w)], [200, 'Kobalt', { bonnen: 1, geld: [['lid:Kobalt', 350]], zonderBon: 0 }], JSON.stringify(r.body));
  });
}

const MEER = { total: 5, items: [{ name: 'Koffie', qty: 1, price: 3.5 }, { name: 'Koekje', qty: 1, price: 1.5 }] };
const hangt = async (w, payCode) => {
  w.stuk.opladen = () => ({ status: 503, error: 'proef: de oplading is niet zeker' });
  assert.equal((await w.verkoop({ payCode, idem: 'v1' })).status, 503);
  w.stuk.opladen = null;
  await w.later(2 * MINUUT);
};
test('neemt de klant er iets bij nadat zijn betaling bleef hangen, dan betaalt hij een keer, voor wat er nu ligt', async t => {
  const w = await gewonekassa(t);
  const payCode = await w.code();
  await hangt(w, payCode);
  const r = await w.verkoop({ payCode, idem: 'v2', ...MEER });
  assert.deepEqual([r.status, r.body.sale && r.body.sale.total, r.body.melding], [200, 5, undefined], JSON.stringify(r.body));
  await w.later(11 * MINUUT); await w.kassaronde();
  assert.deepEqual(stand(w), { bonnen: 1, geld: [['lid:Kobalt', 500]], zonderBon: 0 }, 'de koffie van toen is niet alsnog afgeschreven');
});

test('een code die niet bestaat, gaat niet door op de betaling die nog aan deze bon hing', async t => {
  const w = await gewonekassa(t);
  await hangt(w, await w.code());
  const r = await w.verkoop({ payCode: 'ZZZZZZ', idem: 'v1' });
  assert.deepEqual([r.status, w.geld(), w.zonderBon()], [404, [], 0], JSON.stringify(r.body));
});

/* Een QR is voor een bedrag ondertekend, dus die betaalt het nieuwe bedrag niet. De oude gaat meteen terug. */
test('met een QR vraagt de kassa dan om een nieuwe, en ook dan betaalt hij een keer', async t => {
  const w = await gewonekassa(t);
  const payCode = await w.qr();
  await hangt(w, payCode);
  const r = await w.verkoop({ payCode, idem: 'v2', ...MEER });
  assert.deepEqual([r.status, /vraag de klant om een nieuwe code/.test(r.body.error), w.zonderBon(), w.geld()], [409, true, 0, []], JSON.stringify(r.body));
  const nieuw = await w.verkoop({ payCode: await w.qr(), idem: 'v2', ...MEER });
  assert.equal(nieuw.status, 200, JSON.stringify(nieuw.body));
  await w.later(11 * MINUUT); await w.kassaronde();
  assert.deepEqual(stand(w), { bonnen: 1, geld: [['lid:Kobalt', 500]], zonderBon: 0 });
});

for (const [drager, haal] of [['de code', w => w.code()], ['de QR', w => w.qr()]]) {
  test('was er van die hangende betaling al geboekt, dan krijgt zij haar eigen bon, en de nieuwe verkoop is niet betaald (' + drager + ')', async t => {
    const w = await gewonekassa(t);
    const payCode = await haal(w);
    w.stuk.crash = true;
    assert.equal((await w.verkoop({ payCode, idem: 'v1' })).status, 503);
    await w.later(2 * MINUUT);
    const r = await w.verkoop({ payCode, idem: 'v2', ...MEER });
    assert.deepEqual([r.status, r.body.sale.total, r.body.melding], [200, 3.5, 'De betaling van Kobalt was al binnen, en dit is de bon daarvan. ' +
      'Er is nu niet opnieuw betaald. Wat er nu op de kassa lag, is daarmee niet betaald: sla alleen aan wat erbij kwam.'], JSON.stringify(r.body));
    assert.deepEqual(stand(w), { bonnen: 1, geld: [['lid:Kobalt', 350]], zonderBon: 0 });
  });
}

/* Bij een rekening telt om welke posten het ging, niet wie er betaalt: zij is hiermee voldaan. */
test('rekent een tafelgenoot af terwijl de betaling van de eerste nog op haar bon wacht, dan is de rekening voldaan', async t => {
  const w = await gewonekassa(t, { posten: [['t1', 'Tafel 1', 12]] });
  await mislukt(w, async () => w.uitchecken({ room: 'Tafel 1', payCode: await w.code(), idem: 'u1' }));
  const r = await w.uitchecken({ room: 'Tafel 1', payCode: await w.code('Amber'), idem: 'u1' });
  assert.deepEqual([r.status, r.body.betaler, r.body.melding],
    [200, 'Kobalt', 'De betaling van Kobalt was al binnen, en dit is de bon daarvan. Er is nu niet opnieuw betaald.'], JSON.stringify(r.body));
  assert.deepEqual([stand(w), w.open(), w.zaak().tables[0].status], [{ bonnen: 1, geld: [['lid:Kobalt', 1200]], zonderBon: 0 }, [], 'vrij']);
});

test('nieuwe gasten aan een tafel waarvan de bon wegviel: zij splitsen die bon niet, en de tafel blijft bezet', async t => {
  const w = await gewonekassa(t, { posten: [['t1', 'Tafel 1', 12]] });
  await mislukt(w, async () => w.uitchecken({ room: 'Tafel 1', payCode: await w.code(), idem: 'u1' }));
  await w.zet(d => { d.posSales.MODE.unshift({ id: 't2', room: 'Tafel 1', total: 5, method: 'tafel', at: new Date().toISOString() }); });
  const r = await w.uitchecken({ room: 'Tafel 1', payCode: await w.code('Amber'), idem: 'u2', splitsMet: ['Ibis'] });
  assert.deepEqual([r.status, r.body.betaler, r.body.sale.total, r.body.gesplitst, w.klompjes], [200, 'Kobalt', 12, null, []], JSON.stringify(r.body));
  assert.match(r.body.melding, /Betaald is € 12,00; op Tafel 1 staat nog € 5,00 open\.$/);
  assert.deepEqual([w.open(), w.zaak().tables[0].status, w.geld()], [['t2'], 'bezet', [['lid:Kobalt', 1200]]]);
});

test('maakt de ronde zo n bon, dan blijft de tafel van de nieuwe gasten bezet', async t => {
  const w = await gewonekassa(t, { posten: [['t1', 'Tafel 1', 12]] });
  await mislukt(w, async () => w.uitchecken({ room: 'Tafel 1', payCode: await w.code(), idem: 'u1' }));
  await w.zet(d => { d.posSales.MODE.unshift({ id: 't2', room: 'Tafel 1', total: 5, method: 'tafel', at: new Date().toISOString() }); });
  await w.later(11 * MINUUT); await w.kassaronde();
  assert.deepEqual([stand(w).bonnen, w.open(), w.zaak().tables[0].status], [1, ['t2'], 'bezet']);
});

/* TWEE KASSA'S, EEN REKENING. Op een andere server is zij contant afgerekend terwijl hier de code werd geind. De post weet
   welke bon haar sloot, dus botst dat bij het vastleggen; de server kijkt opnieuw en zegt het meteen. */
const CONTANT = v => { const post = v.MODE.find(b => b.id === 't1'); post.settled = true; post.afgerekendMet = 'contant-1';
  v.MODE.unshift({ id: 'contant-1', room: 'Tafel 1', total: 12, method: 'contant', desc: 'Rekening Tafel 1 (1 post(en))', at: new Date().toISOString() }); };
test('sloot een andere kassa de rekening contant terwijl de code werd geind, dan hoort de kassa dat er dubbel betaald is', async t => {
  const w = await gewonekassa(t, { posten: [['t1', 'Tafel 1', 12]] });
  w.ogen.klaar = () => w.ander('posSales', CONTANT);
  const r = await w.uitchecken({ room: 'Tafel 1', payCode: await w.code(), idem: 'u1', splitsMet: ['Amber'] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual([r.body.melding, r.body.gesplitst, r.body.splitsFout],
    ['LET OP: Tafel 1 was al betaald. Geef € 12,00 terug aan Kobalt.', null, 'Niet gesplitst: deze rekening was al betaald, dus dit geld gaat terug.']);
  assert.deepEqual([w.kassabonnen().map(b => [b.method, /^DUBBEL BETAALD/.test(b.desc)]), w.geld(), w.zonderBon()],
    [[['rtgpay', true], ['contant', false]], [['lid:Kobalt', 1200]], 0]);
  assert.match(w.logboek.at(-1), /^LET OP: Tafel 1 is dubbel betaald\. Geef € 12 terug aan Kobalt/);
  assert.equal(w.zaak().tables[0].status, 'bezet', 'de tafel geeft de kassa vrij die haar echt afrekende');
});

test('zonder tweede kans zegt de kassa dat de betaling binnen is, en de ronde maakt de bon die zegt dat het terug moet', async t => {
  const w = await gewonekassa(t, { posten: [['t1', 'Tafel 1', 12]], tweedeKans: false });
  w.ogen.klaar = () => w.ander('posSales', CONTANT);
  const r = await w.uitchecken({ room: 'Tafel 1', payCode: await w.code(), idem: 'u1' });
  assert.deepEqual([r.status, /is binnen/.test(r.body.error)], [409, true], JSON.stringify(r.body));
  await w.later(11 * MINUUT); await w.kassaronde();
  assert.deepEqual([w.kassabonnen().map(b => [b.method, /^DUBBEL BETAALD/.test(b.desc)]), w.geld(), w.zonderBon()],
    [[['rtgpay', true], ['contant', false]], [['lid:Kobalt', 1200]], 0]);
});

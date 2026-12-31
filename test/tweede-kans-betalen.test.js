/* EEN BETALING WAARVAN HET VERZOEK DAARNA BOTST (server/db/herkans.js en server/db/vroegestap.js).

   Wat de bank zei en wat er is geboekt, legt een betaling halverwege het verzoek al vast. Botst het verzoek daarna nog,
   dan begint de server het zelf opnieuw. De nieuwe ronde vindt dan haar EIGEN werk: de oplading staat er al, het saldo is
   al af. Dat is geen "te weinig saldo", geen "de wallet is vol" en geen "er loopt al een betaling".

   Dus telt elke toets hier wat er in de DATABASE staat en met hoeveel sleutels de bank is gebeld: een keer geld, een sleutel.
   Echt zijn RTG Pay, de bank van het huis, het rechtstreeks betalen, het pakket en de verzoekgrens van PostgreSQL
   (./lib/verzoekdeur.js). Nagespeeld zijn de betaalrail en de databaseverbinding. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const tx = require('../server/db');
const herkans = require('../server/db/herkans');
const context = require('../server/db/verzoekcontext');
const { opzet, save, state } = require('./lib/verzoekdeur');
const { proefVrijgave } = require('../scripts/lib/proefvrijgave');
const { haversine } = require('../server/lib/geo');

const niets = () => {}, schoon = (v, n) => String(v == null ? '' : v).slice(0, n || 200);
let nummer = 0;   // het bewijsvlak is van het hele proces en kent een betaling een keer

/* RTG Pay met alles eronder, in een verzoek dat aan het eind nog kan botsen. `doe(kern, req)` is de route. */
async function wereld(t, doe, { saldo = {}, basis = {}, kosten = () => 0 } = {}) {
  const proef = { botst: null, raak: 0 };
  const rail = { stand: 'betaald', sleutels: [], gemaakt: {} };
  const antwoord = (id, bedrag) => ({ id, status: rail.stand, aanbieder: 'simulatie', bedrag, valuta: 'eur' });
  const betaal = { AANBIEDER: 'simulatie', mogelijkheden: () => ({ rails: [] }),
    maakBetaling: async v => {
      rail.sleutels.push(v.idempotentieSleutel);
      const al = rail.gemaakt[v.idempotentieSleutel] || (rail.gemaakt[v.idempotentieSleutel] = { id: 'tr_' + (++nummer), bedrag: v.bedrag });
      return antwoord(al.id, al.bedrag);
    },
    haalBetaling: async (_a, id) => antwoord(id, Object.values(rail.gemaakt).find(b => b.id === id).bedrag) };
  const paySaldi = Object.fromEntries(Object.entries(saldo).map(([c, n]) => ['lid:' + c, n]));
  paySaldi['extern:oplaad'] = -Object.values(saldo).reduce((a, b) => a + b, 0);
  let kern;
  const w = await opzet(t, { paySaldi, payBoekingen: [], payIdem: {}, payIdemAfdruk: {}, betaalWaarheid: {}, betaalWaarheidMeldingen: {},
    administratie: [], ...basis }, (app, bewerkCollectie, o) => {
    const { betaalWaarheid } = require('../server/opzet/betaalketen')({ db: state.db, save, crypto, env: {}, bewerkCollectie, log: { uitzondering: niets, warn: niets }, betaal });
    /* Een boeking die meteen vastligt en botst, zoals de database dat meldt: het verzoek draagt die fout (../server/db/postgres-poorten.js). */
    const boek = (invoer, werk) => {
      if (!proef.botst || !proef.botst(invoer)) return o.boek(invoer, werk);
      proef.botst = null; proef.raak++;
      const e = Object.assign(new Error('proef: deze boeking botst'), { code: 'PG_REQUEST_CONFLICT' }), ctx = context.huidige();
      if (ctx && !ctx.hardeFout) ctx.hardeFout = e;
      throw e;
    };
    kern = { db: state.db, save, crypto, schoon, betaal, betaalWaarheid, bewerkCollectie, boekEenmaal: boek };
    Object.assign(kern, require('../server/kern/pay')({ ...kern, bijeen: async f => f(), economischeBoekingEenmaal: boek, vrijgave: proefVrijgave(),
      payBoekingenVoegToe: require('../server/kern/pay/loshistorie')(state.db), keyVanCodenaam: async c => ({ key: 'user-' + c, codename: c }),
      sseToCustomer: niets, betaaldienstKosten: kosten, waarde: null, betaalOpdrachten: { registreerTeruggang: niets } }));
    app.use(herkans.terugpunt);
    app.post('/api/doe', async (req, res) => {
      const r = await doe(kern, req);
      if (!r.error) { state.db.data.administratie.push({ wat: 'klaar' }); save(); }
      res.status(r.error ? r.status : 200).json(r);
    });
  });
  const boekingen = () => w.bewaard('payBoekingen').map(b => [b.soort, b.van, b.naar, b.centen]).reverse();
  return { ...w, rail, doe: body => w.post('/api/doe', body), boekingen, kern: () => kern, boekBotst: welke => { proef.botst = welke; }, botsingen: () => proef.raak,
    // hoeveel verschillende betalingen de bank zag
    bank: () => new Set(rail.sleutels).size,
    saldo: c => w.bewaard('paySaldi')['lid:' + c] || 0,
    betalingen: () => Object.values(w.bewaard('betaalWaarheid')) };
}
/* De laatste vastlegging wordt `keer` keer afgewezen, zoals de database een botsing afwijst. */
const botst = (w, keer = 1) => { w.motor.code = 'PG_REQUEST_CONFLICT'; w.motor.faal = () => keer-- > 0; };
const geteld = async (reden, doe) => { const voor = herkans.stand().niet[reden] || 0; const uit = await doe(); return [uit, (herkans.stand().niet[reden] || 0) - voor]; };
/* Een betaling die klopt: een keer geld, een sleutel bij de bank, en de betaling is helemaal afgehandeld. */
function eenKeer(w, r, boekingen) {
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(w.boekingen(), boekingen);
  assert.equal(w.bewaard('administratie').length, 1, 'de eigen administratie van het verzoek staat er ook, een keer');
}

const oplaad = (c, centen) => ['oplaad', 'extern:oplaad', 'lid:' + c, centen];
const aan = (zaak, c, centen, soort = 'zaak') => [soort, 'lid:' + c, 'partner:' + zaak, centen];

test('opladen: de nieuwe ronde vindt haar eigen oplading terug, ook als de wallet daar net vol mee is', async t => {
  const kosten = [];
  const w = await wereld(t, ({ pay }, req) => pay.laadOp({ codenaam: 'Ibis', centen: 4000, idem: req.body.idem }), { saldo: { Ibis: 3000 } });
  w.kern().pay.koppelPlafond(() => 7000);
  w.kern().pay.koppelKosten(k => { kosten.push(k.centen); });
  botst(w);
  const r = await w.doe({ idem: 'knop' });
  eenKeer(w, r, [oplaad('Ibis', 4000)]);
  assert.equal(r.body.saldo, 7000);
  assert.deepEqual([w.bank(), kosten, w.betalingen().map(b => !!b.afgehandeldAt)], [1, [4000], [true]]);
  const vol = await w.doe({ idem: 'andere knop' });
  assert.deepEqual([vol.status, vol.body.code], [409, 'wallet-plafond'], 'een tweede oplading past er echt niet meer bij');
});

test('gaat het afvinken van een oplading verloren, dan doet de herstelronde dat alsnog, zonder tweede oplading', async t => {
  const kosten = [];
  const w = await wereld(t, ({ pay }, req) => pay.laadOp({ codenaam: 'Ibis', centen: 4000, idem: req.body.idem }), { saldo: { Ibis: 3000 } });
  w.kern().pay.koppelKosten(k => { kosten.push(k.centen); });
  const klopt = (afgevinkt, uitleg) => assert.deepEqual([w.bank(), kosten, w.saldo('Ibis'), w.boekingen(), w.betalingen().map(b => [b.status, !!b.afgehandeldAt])],
    [1, [4000], 7000, [oplaad('Ibis', 4000)], [['BEVESTIGD', afgevinkt]]], uitleg);
  botst(w, Infinity);   // ook elke nieuwe ronde verliest
  assert.equal((await w.doe({ idem: 'knop' })).status, 409);
  klopt(false, 'het geld staat er al, het afvinken niet');
  w.motor.faal = null;
  assert.equal((await w.kern().betaalWaarheid.ronde()).gelukt, 1);
  klopt(true, 'de ronde vinkt af en boekt niets');
  assert.equal((await w.kern().betaalWaarheid.ronde()).bekeken, 0);
  assert.equal((await w.doe({ idem: 'knop' })).status, 200);
  klopt(true, 'en dezelfde knop zegt alsnog dat het gelukt is');
});

test('een betaling die zelf bijlaadt: na de botsing een oplading, een betaling, en het lid hoort wat er is bijgeladen', async t => {
  const w = await wereld(t, ({ pay }, req) => pay.betaalZaak({ codenaam: 'Ibis', supplierCode: 'WINKEL', centen: 1700, idem: req.body.idem, ref: 'B1' }), { saldo: { Ibis: 200 } });
  botst(w, 2);
  const r = await w.doe({ idem: 'order:B1' });
  eenKeer(w, r, [oplaad('Ibis', 2000), aan('WINKEL', 'Ibis', 1700)]);
  assert.deepEqual([r.body.bijgeladen, w.saldo('Ibis'), w.bank()], [2000, 500, 1]);
  assert.deepEqual(w.betalingen().map(b => !!b.afgehandeldAt), [true], 'de oplading is meteen helemaal afgehandeld');
  const nog = await w.doe({ idem: 'order:B1' });
  assert.deepEqual([nog.body.herhaald, nog.body.bijgeladen, w.boekingen().length], [true, 2000, 2]);
});

test('ook aan de kassa is die oplading na de botsing meteen helemaal afgehandeld', async t => {
  const w = await wereld(t, ({ pay }, req) => (req.body.maak ? pay.kasCode({ codenaam: 'Ibis', maxCenten: 5000 })
    : pay.kasInt({ supplierCode: 'WINKEL', code: req.body.code, centen: 1700, idem: 'bon-1' })), { saldo: { Ibis: 200 }, basis: { payKasToegang: {}, betaaldienstFees: [] } });
  const { code } = (await w.doe({ maak: true })).body;
  botst(w);
  const r = await w.doe({ code });
  assert.deepEqual([r.status, w.bank(), w.saldo('Ibis'), w.boekingen()], [200, 1, 500, [oplaad('Ibis', 2000), aan('WINKEL', 'Ibis', 1700, 'kassa')]], JSON.stringify(r.body));
  assert.deepEqual(w.betalingen().map(b => !!b.afgehandeldAt), [true]);
});

test('zonder sleutel is een nieuwe ronde dezelfde betaling, en een nieuwe tik een andere', async t => {
  const w = await wereld(t, ({ pay }) => pay.betaalZaak({ codenaam: 'Ibis', supplierCode: 'WINKEL', centen: 1000 }));
  botst(w, 2);
  eenKeer(w, await w.doe(), [oplaad('Ibis', 1000), aan('WINKEL', 'Ibis', 1000)]);
  assert.equal(w.bank(), 1);
  assert.equal((await w.doe()).status, 200);
  assert.deepEqual([w.bank(), w.saldo('Ibis'), w.boekingen().length], [2, 0, 4]);
});

test('weigerde de bank het bijladen, dan mag het lid het met dezelfde knop nog eens proberen', async t => {
  const w = await wereld(t, ({ pay }) => pay.betaalZaak({ codenaam: 'Ibis', supplierCode: 'WINKEL', centen: 1000, idem: 'order:B2', ref: 'B2' }));
  w.rail.stand = 'geweigerd';
  const nee = await w.doe();
  assert.deepEqual([nee.status, w.boekingen()], [402, []]);
  assert.equal(w.bank(), 1, 'binnen een verzoek belt de server niet uit zichzelf nog eens');
  w.rail.stand = 'betaald';
  eenKeer(w, await w.doe(), [oplaad('Ibis', 1000), aan('WINKEL', 'Ibis', 1000)]);
  assert.deepEqual([w.bank(), w.betalingen().map(b => b.status).sort()], [2, ['BEVESTIGD', 'GEWEIGERD']]);
  assert.equal((await w.doe()).body.herhaald, true);
  assert.equal(w.bank(), 2, 'en wie daarna nog eens drukt, betaalt niet nog eens');
});

for (const idem of ['order:B3', undefined]) {
  test('wacht de bank nog, dan is er na de botsing nog steeds een betaling, en die wacht (' + (idem ? 'met' : 'zonder') + ' sleutel)', async t => {
    const w = await wereld(t, async ({ pay }) => {
      const r = await pay.betaalZaak({ codenaam: 'Ibis', supplierCode: 'WINKEL', centen: 1000, idem, ref: 'B3' });
      return r.error ? { ok: true, wacht: r.error } : r;   // de route bewaart de bestelling en laat het lid wachten
    });
    w.rail.stand = 'open'; botst(w);
    const r = await w.doe();
    assert.deepEqual([r.status, w.boekingen(), w.bank(), w.betalingen().length], [200, [], 1, 1], JSON.stringify(r.body));
    assert.match(r.body.wacht, /wacht op bevestiging/);
  });
}

/* EEN PAKKET NAAR TWEE ZAKEN (server/kern/care/pakketbetaal.js). */
/* TUSSEN DE STAPPEN. Hierboven botst het verzoek aan het eind, als alles al gedaan is. Onder druk botst ook een stap
   halverwege: de bijschrijving, of de betaling waarvoor werd bijgeladen. De nieuwe ronde maakt dan af wat er nog niet stond. */
test('botst de bijschrijving van de oplading, dan schrijft de nieuwe ronde dezelfde betaling bij en betaalt het lid een keer', async t => {
  const w = await wereld(t, ({ pay }, req) => pay.betaalZaak({ codenaam: 'Ibis', supplierCode: 'WINKEL', centen: 1700, idem: req.body.idem, ref: 'B1' }), { saldo: { Ibis: 200 } });
  w.boekBotst(i => i.sleutel.startsWith('pay-oplaad:'));
  const r = await w.doe({ idem: 'order:B1' });
  eenKeer(w, r, [oplaad('Ibis', 2000), aan('WINKEL', 'Ibis', 1700)]);
  assert.deepEqual([r.body.bijgeladen, w.saldo('Ibis'), w.bank(), w.botsingen()], [2000, 500, 1, 1]);
});

test('botst aan de kassa alleen de vergoeding, dan is de verkoop een keer betaald en blijft de vergoeding verschuldigd', async t => {
  const w = await wereld(t, ({ pay }, req) => (req.body.maak ? pay.kasCode({ codenaam: 'Ibis', maxCenten: 5000 })
    : pay.kasInt({ supplierCode: 'WINKEL', code: req.body.code, centen: 1700, idem: 'bon-1' })),
  { saldo: { Ibis: 5000 }, basis: { payKasToegang: {}, betaaldienstFees: [] }, kosten: () => 25 });
  const { code } = (await w.doe({ maak: true })).body;
  w.boekBotst(i => i.identiteit.soort === 'betaaldienstkosten');
  const r = await w.doe({ code });
  assert.deepEqual([r.status, w.saldo('Ibis'), w.boekingen()], [200, 3300, [aan('WINKEL', 'Ibis', 1700, 'kassa')]], JSON.stringify(r.body));
  assert.deepEqual([w.bewaard('betaaldienstFees').map(f => [f.status, f.centen]), w.botsingen()], [[['HERKANSING', 25]], 1]);
});

const pakketRoute = (eerste, tweede) => async ({ pay }) => {
  const deel = (zaak, centen, bundelCenten) => pay.betaalZaak({ codenaam: 'Ibis', supplierCode: zaak, centen, bundelCenten, idem: 'pakket:P1:' + zaak, ref: 'P1' });
  const een = await deel('ZORG', eerste, eerste + tweede);
  return een.error ? een : deel('HOTEL', tweede);
};
test('een pakket naar twee zaken met een lege wallet: een oplading voor het geheel, en na de botsing elke zaak een keer', async t => {
  const w = await wereld(t, pakketRoute(6000, 4000));
  botst(w);
  eenKeer(w, await w.doe(), [oplaad('Ibis', 10000), aan('ZORG', 'Ibis', 6000), aan('HOTEL', 'Ibis', 4000)]);
  assert.deepEqual([w.bank(), w.saldo('Ibis')], [1, 0]);
});

test('een pakket dat te groot is voor een oplading wordt gewoon betaald; na een botsing begint de server het niet zelf nog eens', async t => {
  const w = await wereld(t, pakketRoute(400000, 300000));
  eenKeer(w, await w.doe(), [oplaad('Ibis', 400000), aan('ZORG', 'Ibis', 400000), oplaad('Ibis', 300000), aan('HOTEL', 'Ibis', 300000)]);
  const v = await wereld(t, pakketRoute(400000, 300000));
  botst(v);
  const [r, nee] = await geteld('vastgelegd', () => v.doe());
  assert.deepEqual([r.status, r.body.reden, nee], [409, 'opslag-botsing', 1]);
  assert.equal(v.boekingen().filter(b => b[2] === 'partner:ZORG').length, 1, 'de eerste zaak kreeg haar geld niet twee keer');
});

/* Hetzelfde met het echte zorgpakket: weigert de bank het tweede deel, dan is het eerste echt betaald. */
test('een zorgpakket dat half betaald is, staat zo in de boeken, en een herhaling betaalt alleen de rest', async t => {
  const w = await wereld(t, async (kern, req) => {
    const care = require('../server/kern/care')({ ...kern, demoAanbod: true, notify: niets, zorgVoor: () => null, zorgMee: () => null,
      metingVanBehandelaar: () => null, betaalZaak: a => kern.pay.betaalZaak(a) });
    const sess = { key: 'user-1', tier: 'rtg' };
    if (req.body.boek) return care.carePakketBoek(sess, 'Ibis', { pakketId: 'herstel', tijd: '11:00', datum: new Date(Date.now() + 86400000).toISOString().slice(0, 10) });
    return care.carePakketBetaal(sess, req.body.ref);
  }, { basis: { suppliers: [{ code: 'HOSHI', rooms: [{ price: 300 }] }] }, saldo: { Ibis: 50000 } });
  const ref = (await w.doe({ boek: true })).body.pakket.ref;
  const pakket = () => w.bewaard('carePakketBoekingen').find(p => p.ref === ref);
  /* Het tweede deel vindt geen saldo meer en de bank zegt nee. De bundel vooraf dekken lukte wel: het geld was er,
     en een ander gaf het intussen uit. */
  const { pay } = w.kern(), echt = pay.betaalZaak;
  pay.betaalZaak = async a => (a.idem.endsWith(':hotel') ? { status: 402, error: 'De betaling is niet gelukt.' } : echt(a));
  const half = await w.doe({ ref });
  assert.deepEqual([half.status, half.body.deels, pakket().status, pakket().paid], [402, true, 'deels-betaald', false], JSON.stringify(half.body));
  assert.equal(w.boekingen().filter(b => b[0] === 'zorg').length, 1, 'de behandeling staat betaald in het grootboek');
  pay.betaalZaak = echt;
  assert.equal((await w.doe({ ref })).status, 200);
  const v = pakket().verdeling;
  assert.deepEqual([w.boekingen().filter(b => b[0] === 'zorg').map(b => b[3]), pakket().paid], [[v.zorgCenten, v.hotelCenten], true]);
});

/* EEN PAKKET VAN MEER ZAKEN SAMEN, UIT HET SALDO (server/kern/synergie.js). */
test('een samenpakket uit een saldo dat precies genoeg is: na de botsing betaald, en geen "onvoldoende saldo"', async t => {
  const deal = { id: 'D1', naam: 'Avond uit', status: 'actief', prijsCenten: 5000, geldigTot: null,
    aandelen: [{ code: 'ETEN', naam: 'Eten', centen: 3000, akkoord: true }, { code: 'SHOW', naam: 'Show', centen: 2000, akkoord: true }] };
  let koop;
  const w = await wereld(t, (kern, req) => {
    koop = koop || require('../server/kern/synergie').maakSynergie({ ...kern, findSupplier: niets, notifySupplier: niets }).synergie.pakketKoop;
    return koop('Ibis', 'D1', req.body.idem);
  }, { saldo: { Ibis: 5000 }, basis: { synergie: [deal], synergieKopen: [] } });
  const allebei = [aan('ETEN', 'Ibis', 3000, 'pakket'), aan('SHOW', 'Ibis', 2000, 'pakket')];
  botst(w, 2);
  eenKeer(w, await w.doe({ idem: 'knop' }), allebei);
  assert.deepEqual([w.saldo('Ibis'), w.bewaard('synergieKopen').length], [0, 1]);
  assert.equal((await w.doe({ idem: 'knop' })).body.alBetaald, true);
  assert.equal((await w.doe({ idem: 'tweede knop' })).status, 402, 'een nieuwe aankoop heeft wel geld nodig');
  await w.zet(d => { d.paySaldi['lid:Ibis'] = 5000; d.administratie = []; });
  botst(w);   // en zonder sleutel van de app
  eenKeer(w, await w.doe({}), [...allebei, ...allebei]);
});

/* RECHTSTREEKS AAN EEN ZAAK (server/kern/directpay). */
test('rechtstreeks betalen zonder sleutel van de app: na de botsing een betaling en een regel bij de zaak', async t => {
  let betaal;
  const w = await wereld(t, kern => {
    if (!betaal) {
      const zaken = { findSupplier: code => ({ code, name: 'Een zaak' }), notifySupplier: niets, logActivity: niets, sseToSupplier: niets, sseToCustomer: niets, sseToOffice: niets };
      const dp = require('../server/kern/directpay').maakDirectpay({ ...tx, ...kern, ...zaken });
      require('../server/kern/betaalwaarheid/inkomend')({ betaalWaarheid: kern.betaalWaarheid,
        settleFactuur: require('../server/kern/settlement').maakSettlement({ db: state.db, save, dpRegistreerMunt: dp.dpRegistreerMunt, dpRegistreerBevestigd: dp.dpRegistreerBevestigd }) });
      betaal = dp.dpBetaalDirect;
    }
    return betaal({ key: 'ibis', codename: 'IBIS', supplierCode: 'WINKEL', bedragCenten: 900, bron: 'app' });
  }, { basis: { directBetalingen: [], directOntvangsten: {}, betaalVerzoeken: [] } });
  botst(w, 2);
  const r = await w.doe();
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual([w.bank(), w.bewaard('directBetalingen').map(b => b.bedrag), w.bewaard('directOntvangsten').WINKEL.som, w.bewaard('administratie').length], [1, [900], 900, 1]);
});

/* EEN RIT IN HET OPENBAAR VERVOER (server/kern/ov en server/kern/pay/dienstboeking.js). De prijs volgt uit waar je in- en
   uitstapt, en dat instappunt woont alleen in het geheugen van de server. De bus staat hier naast de halte: rekent een
   tweede poging vanaf de halte, dan is dat een andere prijs. */
const BUS = { lat: 38.905, lng: 1.428 }, UITSTAP = { lat: 38.915, lng: 1.455 }, VERDEROP = { lat: 38.985, lng: 1.535 };
async function ovWereld(t, saldo) {
  let ov;
  const w = await wereld(t, (kern, req) => {
    ov = ov || require('../server/kern/ov').maakOv({ ...kern, codenaamVan: () => 'Ibis', notify: niets, haversine, etaMinutes: () => 5 });
    return req.body.in ? ov.ovHierIn('ibis', BUS) : ov.ovCheckUit('ibis', req.body.hier || UITSTAP, req.body.idem || 'uit-1');
  }, { saldo, basis: { ovRitten: [], ovVoertuigen: [{ id: 'v1', code: 'OVT', lijnId: 'L1', soort: 'bus', naam: 'Bus 1', ...BUS, at: new Date().toISOString() }],
    suppliers: [{ code: 'OVT', name: 'Proef OV', type: 'ov', lijnen: [{ id: 'L1', soort: 'bus', naam: 'Kustlijn', tarief: { basis: 180, perKm: 22 },
      haltes: [{ id: 'h1', naam: 'Stad', lat: 38.908, lng: 1.432 }, { id: 'h2', naam: 'Strand', lat: 38.915, lng: 1.455 }] }] }] } });
  assert.equal((await w.doe({ in: true })).status, 200);
  await w.zet(d => { d.administratie = []; });
  const rit = () => { const r = w.bewaard('ovRitten')[0]; return [r.status, r.prijs, r.km]; };
  return { ...w, rit, herstart: () => { ov = null; } };
}
const ritVan = centen => ['ov', 'lid:Ibis', 'partner:OVT', centen];
const RIT = 237, KM = 2.6;   // van de bus naar het strand

test('een rit uitchecken uit een saldo dat net genoeg is: na de botsing dezelfde prijs, een keer betaald en niets bijgeladen', async t => {
  const w = await ovWereld(t, { Ibis: 400 });
  botst(w, 2);
  const r = await w.doe();
  eenKeer(w, r, [ritVan(RIT)]);
  assert.deepEqual([r.body.prijs, r.body.km, w.rit(), w.bank(), w.saldo('Ibis')], [RIT, KM, ['uit', RIT, KM], 0, 400 - RIT]);
  assert.equal((await w.doe()).status, 409, 'wie uit is, checkt niet nog eens uit');
});

test('een rit uitchecken met te weinig saldo: na de botsing een oplading en een rit', async t => {
  const w = await ovWereld(t, { Ibis: 100 });
  botst(w, 2);
  eenKeer(w, await w.doe(), [oplaad('Ibis', 1000), ritVan(RIT)]);
  assert.deepEqual([w.bank(), w.rit()], [1, ['uit', RIT, KM]]);
});

/* Deze staan al in het boek en zijn het geen van drieen: de rit van gisteren, een ander lid, en een andere vervoerder. */
const ANDERE = [{ ref: 'gisteren' }, { van: 'lid:Kobalt' }, { naar: 'partner:TREIN' }].map((anders, i) => rit =>
  ({ id: 'ouder' + i, van: 'lid:Ibis', naar: 'partner:OVT', centen: 900 + i, soort: 'ov', oms: 'Rit · 9 km', ref: rit, at: '2026-01-01T10:00:00.000Z', ...anders }));
for (const [naam, hier, herstart] of [['verderop', VERDEROP, false], ['op dezelfde plek, na een herstart van de server', UITSTAP, true]]) {
  test('de rit is betaald maar het uitchecken ging verloren: ' + naam + ' alsnog uit, voor wat er betaald is', async t => {
    const w = await ovWereld(t, { Ibis: 400 });
    botst(w, 99);
    assert.equal((await w.doe()).status, 409);
    assert.deepEqual([w.boekingen(), w.rit()], [[ritVan(RIT)], ['in', null, undefined]], 'betaald, en nog niet uit');
    w.motor.faal = null;
    await w.zet(d => { d.payBoekingen.unshift(...ANDERE.map(m => m(d.ovRitten[0].id))); });
    if (herstart) w.herstart();
    const r = await w.doe({ hier, idem: 'uit-2' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.deepEqual([w.boekingen().length, w.bewaard('administratie').length], [1 + ANDERE.length, 1], 'er kwam geen boeking bij');
    assert.deepEqual([r.body.prijs, r.body.km, w.rit(), w.bank()], [RIT, KM, ['uit', RIT, KM], 0]);
  });
}

test('botst de rit zelf nadat er is bijgeladen, dan betaalt de nieuwe ronde haar van het saldo dat er al bij kwam', async t => {
  const w = await ovWereld(t, { Ibis: 100 });
  let geladen = false;   // de rit wordt eerst geprobeerd, dan bijgeladen, dan nog eens: die laatste botst
  w.boekBotst(i => { geladen = geladen || i.sleutel.startsWith('pay-oplaad:'); return geladen && i.sleutel.startsWith('pay-handeling:'); });
  eenKeer(w, await w.doe(), [oplaad('Ibis', 1000), ritVan(RIT)]);
  assert.deepEqual([w.bank(), w.rit(), w.saldo('Ibis'), w.botsingen()], [1, ['uit', RIT, KM], 1100 - RIT, 1]);
});

test('weigerde de bank, dan staat de prijs niet vast: wie doorrijdt, betaalt de hele rit', async t => {
  const w = await ovWereld(t, {});
  w.rail.stand = 'geweigerd';
  const nee = await w.doe();
  assert.deepEqual([nee.status, w.boekingen(), w.rit()], [402, [], ['in', null, undefined]]);
  assert.match(nee.body.error, /betaling is niet gelukt/, 'het lid hoort dat de bank weigerde, en niet dat hij te weinig saldo heeft');
  w.rail.stand = 'betaald';
  const r = await w.doe({ hier: VERDEROP });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual([r.body.km, r.body.prijs, w.boekingen()], [12.8, 462, [oplaad('Ibis', 1000), ritVan(462)]]);
});

/* Met de losse geldmotor staat de boeking alleen daar vast: de eigen grootboekregel gaat met het verzoek mee, en is na een
   botsing weg. Dan moet de nieuwe ronde uit zichzelf op hetzelfde bedrag uitkomen. */
test('met de losse geldmotor rekent de nieuwe ronde precies dezelfde rit na', async t => {
  const w = await ovWereld(t, { Ibis: 400 }), motor = new Map();
  w.kern().pay.boekAsync = async b => {
    const al = motor.get(b.economischeSleutel);
    if (al) return al === b.centen ? { ok: true, herhaald: true, boeking: { ...b } } : { status: 409, error: 'Deze economische sleutel hoort al bij een andere boeking.' };
    motor.set(b.economischeSleutel, b.centen);
    return { ok: true, boeking: { ...b } };
  };
  botst(w, 2);
  const r = await w.doe();
  assert.deepEqual([r.status, r.body.prijs, w.rit(), [...motor.values()]], [200, RIT, ['uit', RIT, KM], [RIT]], JSON.stringify(r.body));
});

test('een andere weigering dan te weinig saldo laadt niets bij, en blijft staan', async t => {
  const w = await ovWereld(t, { Ibis: 100 });
  const { pay } = w.kern(), echt = pay.boekAsync;
  for (const nee of [{ status: 409, error: 'Deze rekening is geblokkeerd.' }, { status: 503, error: 'Even niet.' }]) {
    pay.boekAsync = async () => nee;
    const r = await w.doe();
    assert.deepEqual([r.status, r.body.error, w.boekingen(), w.bank()], [nee.status, nee.error, [], 0]);
  }
  pay.boekAsync = echt;
  assert.equal((await w.doe()).status, 200);
});

/* EEN ABONNEMENT OP HETZELFDE VERVOER (server/kern/mobiliteit/abonnement.js). */
async function aboWereld(t, saldo) {
  const afspraak = { id: 'ok1', producten: ['abonnement'], lijnen: ['L1'], abonnementPrijs: 4500, abonnementDagen: 30 };
  const sessie = { key: 'user-1', tier: 'rtg' };
  const w = await wereld(t, (kern, req) => {
    const { db } = kern;
    return require('../server/kern/mobiliteit/abonnement')({ ...kern, id: p => p + crypto.randomBytes(4).toString('hex'), nu: () => new Date().toISOString(),
      codenaamVan: () => 'Ibis', findSupplier: code => ({ code, name: 'Proef OV', type: 'ov' }), modAan: () => ({ aan: true }), notify: niets, ensureKaartjes: niets,
      overeenkomstVoor: () => ({ geldig: true, overeenkomst: afspraak }), magVerkopen: () => ({ mag: true }),
      kaartenVan: key => db.data.mobKaartjes.filter(k => k.key === key), opslag: { bak: naam => db.data[naam] } })
      .aboKoop(sessie, { vervoerder: 'OVT', idem: req.body.idem });
  }, { saldo: { Ibis: saldo }, basis: { mobKaartjes: [] } });
  return { ...w, afspraak };
}
const abo = centen => ['ovabo', 'lid:Ibis', 'partner:OVT', centen];

test('een abonnement met te weinig saldo laadt alleen bij wat er tekort is, en na de botsing niet nog eens', async t => {
  const w = await aboWereld(t, 2000);
  botst(w, 2);
  eenKeer(w, await w.doe({ idem: 'abo-1' }), [oplaad('Ibis', 2500), abo(4500)]);
  assert.deepEqual([w.bank(), w.saldo('Ibis'), w.bewaard('mobKaartjes').length], [1, 0, 1]);
});

test('een abonnement uit een saldo dat net genoeg is: na de botsing een keer betaald, en ook na een tariefwijziging klopt het', async t => {
  const w = await aboWereld(t, 5000), { afspraak } = w;
  botst(w, 2);
  eenKeer(w, await w.doe({ idem: 'abo-1' }), [abo(4500)]);
  assert.deepEqual([w.bank(), w.saldo('Ibis'), w.bewaard('mobKaartjes').map(k => k.prijs)], [0, 500, [4500]]);
  await w.zet(d => { d.mobKaartjes = []; d.administratie = []; d.paySaldi['lid:Ibis'] = 4600; });
  botst(w, 99);
  assert.equal((await w.doe({ idem: 'abo-2' })).status, 409);
  w.motor.faal = null; afspraak.abonnementPrijs = 5200;
  eenKeer(w, await w.doe({ idem: 'abo-2' }), [abo(4500), abo(4500)]);
  assert.deepEqual([w.bank(), w.bewaard('mobKaartjes').map(k => k.prijs)], [0, [4500]], 'het abonnement kost wat er betaald is');
});

/* De bestelling en haar nummer liggen vast voor er geld beweegt (../server/kern/mall/winkelplaatsen.js). */
test('een bestelling bij een boer in de Mall: na de botsing een bestelling, een betaling, en de voorraad een keer eraf', async t => {
  const boer = () => ({ code: 'BOER', name: 'Boer', boerderij: { producten: [{ id: 'p1', naam: 'Olie', prijs: 12, voorraad: 10 }] } });
  const w = await wereld(t, (kern, req) => {
    const ctx = { ...kern, payVan: () => kern.pay, boerVan: c => state.db.data.suppliers.find(x => x.code === c), notify: niets, notifySupplier: niets, seinKantoor: niets };
    Object.assign(ctx, require('../server/kern/mall/winkelorders')(ctx));
    const p = ctx.boerVan('BOER').boerderij.producten[0];
    return ctx.winkelorders.plaats({ key: 'k1', codenaam: 'Ibis' }, { product: 'p1', productNaam: 'Olie', aantal: 2, leverancier: 'BOER', leverancierNaam: 'Boer', prijs: { totaal: 24 } },
      { sleutel: 'knop', totaal: 24 }, kijk => { if (p.voorraad < 2) return { status: 409, error: 'op' }; if (!kijk) { p.voorraad -= 2; save(); } return null; });
  }, { saldo: { Ibis: 5000 }, basis: { winkelBestellingen: [], suppliers: [boer()] } });
  botst(w);
  const r = await w.doe({});
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual([w.saldo('Ibis'), w.boekingen().length], [2600, 1]);
  assert.deepEqual(w.bewaard('winkelBestellingen').map(o => [o.status, o.teBetalen.centen]), [['nieuw', 2400]]);
  assert.equal(w.bewaard('suppliers')[0].boerderij.producten[0].voorraad, 8);
  // te weinig saldo en een bank die weigert: niets besteld, en de voorraad ligt terug, ook al lag de poging al vast
  const arm = await wereld(t, (kern, req) => {
    const ctx = { ...kern, payVan: () => ({ ...kern.pay, betaalZaak: async () => ({ status: 402, error: 'Te weinig saldo.' }) }), boerVan: c => state.db.data.suppliers.find(x => x.code === c), notify: niets, notifySupplier: niets, seinKantoor: niets };
    Object.assign(ctx, require('../server/kern/mall/winkelorders')(ctx));
    const p = ctx.boerVan('BOER').boerderij.producten[0];
    return ctx.winkelorders.plaats({ key: 'k1', codenaam: 'Ibis' }, { product: 'p1', productNaam: 'Olie', aantal: 2, leverancier: 'BOER', leverancierNaam: 'Boer', prijs: { totaal: 24 } },
      { sleutel: 'knop', totaal: 24 }, kijk => { if (!kijk) { p.voorraad -= 2; save(); } return null; });
  }, { basis: { winkelBestellingen: [], suppliers: [boer()] } });
  assert.equal((await arm.doe({})).status, 402);
  assert.deepEqual([arm.bewaard('winkelBestellingen').length, arm.bewaard('suppliers')[0].boerderij.producten[0].voorraad], [0, 10]);
});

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
const { opzet, save, state } = require('./lib/verzoekdeur');
const { proefVrijgave } = require('../scripts/lib/proefvrijgave');

const niets = () => {}, schoon = (v, n) => String(v == null ? '' : v).slice(0, n || 200);
let nummer = 0;   // het bewijsvlak is van het hele proces en kent een betaling een keer

/* RTG Pay met alles eronder, in een verzoek dat aan het eind nog kan botsen. `doe(kern, req)` is de route. */
async function wereld(t, doe, { saldo = {}, basis = {} } = {}) {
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
    kern = { db: state.db, save, crypto, schoon, betaal, betaalWaarheid, bewerkCollectie, boekEenmaal: o.boek };
    Object.assign(kern, require('../server/kern/pay')({ ...kern, bijeen: async f => f(), economischeBoekingEenmaal: o.boek, vrijgave: proefVrijgave(),
      payBoekingenVoegToe: require('../server/kern/pay/loshistorie')(state.db), keyVanCodenaam: async c => ({ key: 'user-' + c, codename: c }),
      sseToCustomer: niets, betaaldienstKosten: () => 0, waarde: null, betaalOpdrachten: { registreerTeruggang: niets } }));
    app.use(herkans.terugpunt);
    app.post('/api/doe', async (req, res) => {
      const r = await doe(kern, req);
      if (!r.error) { state.db.data.administratie.push({ wat: 'klaar' }); save(); }
      res.status(r.error ? r.status : 200).json(r);
    });
  });
  const boekingen = () => w.bewaard('payBoekingen').map(b => [b.soort, b.van, b.naar, b.centen]).reverse();
  return { ...w, rail, doe: body => w.post('/api/doe', body), boekingen, kern: () => kern,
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

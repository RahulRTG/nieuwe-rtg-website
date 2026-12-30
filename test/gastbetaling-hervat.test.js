/* DE GAST PAKT ZIJN EIGEN BETALING WEER OP (server/routes/gast/betalen-buiten.js).

   De bank geeft een keer geen antwoord, de server valt om, of de gast komt van de betaalpagina terug zonder te
   betalen. Dan liep er een betaling voor zijn bestelling, en daar bleef het bij: opnieuw betalen mocht niet, en
   een adres om haar af te maken kreeg hij ook niet. Nu gaat dezelfde betaling door, met dezelfde sleutel bij de
   bank. Dus wat deze toets telt zijn de SLEUTELS die de bank ziet: twee sleutels is twee keer geld.
   Met de echte route, de echte betaalwaarheid en de echte opslaglaag (./lib/verzoekdeur.js); de bank is nagespeeld. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { opzet, save, state } = require('./lib/verzoekdeur');
const herkans = require('../server/db/herkans');

let nummer = 0; // het bewijsvlak is van het hele proces en kent een betaling een keer

async function eettent(t) {
  const rek = { id: 'rek-' + (++nummer), van: 'gast-1', status: 'open', kanaal: 'afhaal', betalingen: [],
    regels: [{ id: 'r1', stand: 'besteld', centen: 1600 }], bedrag: 1600 };
  // `samen`: de bank antwoordt pas als er zoveel tabbladen binnen zijn
  const bank = { status: 'open', fout: null, samen: 0, binnen: 0 }, sleutels = [], gemaakt = {};
  const antwoord = (id, bedrag) => ({ id, aanbieder: 'mollie', status: bank.status, bedrag, valuta: 'eur', checkoutUrl: 'https://bank.voorbeeld/' + id });
  let bw;
  const d = await opzet(t, { H: { ZAAK: { rekeningen: { [rek.id]: rek } } }, betaalWaarheid: {}, betaalWaarheidMeldingen: {} }, (app, stap) => {
    const betaal = { mogelijkheden: () => ({ rails: [] }),
      maakBetaling: async v => {
        sleutels.push(v.idempotentieSleutel);
        for (let i = 0; bank.samen && (i < 20 || bank.binnen < bank.samen); i++) await new Promise(r => setImmediate(r));
        const id = gemaakt[v.idempotentieSleutel] || 'tr_' + nummer + '_' + (Object.keys(gemaakt).length + 1);
        if (bank.fout !== 'niet aangekomen') gemaakt[v.idempotentieSleutel] = id;
        if (bank.fout) throw new Error('time-out');
        return antwoord(id, v.bedrag);
      },
      haalBetaling: async (_a, id) => antwoord(id, 1600) };
    ({ betaalWaarheid: bw } = require('../server/opzet/betaalketen')({ db: state.db, save, crypto, env: {}, bewerkCollectie: stap,
      log: { uitzondering() {}, warn() {} }, betaal }));
    app.use(herkans.terugpunt);
    const kassa = { H: z => state.db.data.H[z], nu: () => new Date().toISOString(),
      openstaand: r => r.bedrag - r.betalingen.reduce((n, b) => n + b.centen, 0) };
    const lus = { voorraad: { boekRekeningAf() {} }, nieuweBestelling() {}, laatGeld() {} };
    require('../server/routes/gast/betalen-buiten')({ horeca: kassa, orderlaag: { audit() {} }, naad: { isVan: (r, wie) => r.van === wie },
      zaakVan: () => ({ code: 'ZAAK', name: 'Eettent' }), handleVan: q => q.body.wie || 'gast-1',
      kern: { app, auth: (_q, _r, door) => door(), betaal, appUrl: () => 'https://rtg.voorbeeld', save,
        // de lus erna (melden, voorraad) heeft haar eigen toets: test/eten-lus.test.js
        findSupplier: () => null, ...require('../server/opzet/etentoegang')({ korting: () => null, lus: () => lus, betaling: () => bw, geldbeeld: () => null }),
        sseToSupplier() {}, gegevensStop: () => { bank.binnen++; return false; } } });
  });
  const betaal = (idem, extra) => d.post('/api/gast/bezorg/betaling/start', { rekeningId: rek.id, idem, aanbieder: 'mollie', ...extra });
  const bon = () => d.bewaard('H').ZAAK.rekeningen[rek.id];
  return { d, bank, betaal, bon, zet: doe => d.zet(x => doe(x.H.ZAAK.rekeningen[rek.id], x)), verschillend: () => new Set(sleutels).size, sleutels,
    betalingen: () => Object.values(d.bewaard('betaalWaarheid')) };
}
const adres = r => [r.status, r.body.actie && r.body.actie.url];

for (const fout of ['niet aangekomen', 'antwoord kwijt']) {
  test('de bank gaf geen antwoord (' + fout + '): dezelfde knop of een herladen scherm maakt diezelfde betaling af', async t => {
    const e = await eettent(t); e.bank.fout = fout;
    const mis = await e.betaal('knop');
    assert.deepEqual([mis.status, mis.body.code], [502, 'uitkomst-onbekend']);
    assert.match(mis.body.error, /nog eens op dezelfde knop/);
    e.bank.fout = null;
    const weer = await e.betaal('knop');
    assert.equal(weer.status, 200, JSON.stringify(weer.body)); assert.match(weer.body.actie.url, /^https:\/\/bank/);
    assert.deepEqual(adres(await e.betaal('scherm-herladen')), adres(weer));
    assert.equal(e.verschillend(), 1, 'de bank zag een betaling'); assert.equal(e.betalingen().length, 1);
    assert.equal(e.bon().betaalSlot.betalingId, e.betalingen()[0].id);
  });
}

test('terug van de bank zonder te betalen: hetzelfde adres; en is die betaling dood, dan een nieuwe op dezelfde knop', async t => {
  const e = await eettent(t), eerste = adres(await e.betaal('knop'));
  assert.deepEqual(adres(await e.betaal('knop')), eerste);
  assert.deepEqual(adres(await e.betaal('andere-knop')), eerste);
  assert.equal(e.sleutels.length, 1, 'opgevraagd, niet nog eens gestart');
  for (const dood of ['expired', 'failed']) {
    e.bank.status = dood; // de bank meldde het niet zelf
    const n = e.verschillend(), uit = await e.betaal('knop');
    assert.equal(uit.status, 200); assert.equal(uit.body.betaling.definitief, false);
    assert.equal(e.verschillend(), n + 1, dood + ': een nieuwe betaling bij de bank');
    assert.equal(e.bon().betaalSlot, undefined, 'ook die is meteen dood, dus er loopt niets');
  }
  e.bank.status = 'open';
  assert.notDeepEqual(adres(await e.betaal('knop')), eerste);
});

test('viel de server om tijdens de start, dan kent de rekening de betaling niet meer en pakt de gast haar toch op', async t => {
  const e = await eettent(t); e.bank.fout = 'antwoord kwijt';
  await e.betaal('knop'); e.bank.fout = null;
  await e.zet(rek => { delete rek.betaalSlot; });
  assert.equal((await e.betaal('nieuw-scherm')).status, 200);
  assert.equal(e.verschillend(), 1);
});

test('niet zomaar: een ander bedrag, een ander mens of een betaling waar iemand naar kijkt wacht', async t => {
  for (const [wat, doe, lijf] of [
    ['bijbesteld', rek => { rek.bedrag += 500; }],
    ['een ander aan dezelfde rekening', rek => { rek.van = 'gast-2'; }, { wie: 'gast-2' }],
    ['een mens kijkt ernaar', (_rek, x) => { Object.values(x.betaalWaarheid)[0].escalatie = { at: 'nu', reden: 'geen uitsluitsel' }; }],
    ['op controle', (_rek, x) => { Object.values(x.betaalWaarheid)[0].status = 'CONTROLE_NODIG'; }]
  ]) {
    const e = await eettent(t); await e.betaal('knop'); await e.zet(doe);
    const nee = await e.betaal('knop-2', lijf);
    assert.deepEqual([nee.status, nee.body.code], [409, 'betaling-loopt'], wat);
    assert.equal(e.sleutels.length, 1, wat);
  }
});

test('twee tabbladen tegelijk, ook terwijl de bank traag is: een betaling, en geen van beide blijft steken', async t => {
  const e = await eettent(t); e.bank.samen = 2;
  const uit = await Promise.all([e.betaal('tab-1'), e.betaal('tab-2')]);
  assert.ok(uit.some(r => r.status === 200), JSON.stringify(uit.map(r => r.body)));
  assert.equal(e.verschillend(), 1);
  e.bank.samen = 0;
  const [een, twee] = [await e.betaal('tab-1'), await e.betaal('tab-2')];
  assert.equal(een.status, 200); assert.deepEqual(adres(een), adres(twee));
  assert.equal(e.verschillend(), 1); assert.deepEqual(e.d.storingen, []);
});

test('betaalde de bank meteen en botst het verzoek daarna, dan is het nog steeds die ene betaling en is de rekening dicht', async t => {
  const e = await eettent(t); e.bank.status = 'paid';
  let keer = 2; e.d.motor.code = 'PG_REQUEST_CONFLICT'; e.d.motor.faal = () => keer-- > 0;
  const r = await e.betaal('knop');
  assert.deepEqual([r.status, r.body.betaling && r.body.betaling.status], [200, 'BEVESTIGD'], JSON.stringify(r.body));
  assert.deepEqual([e.verschillend(), e.betalingen().length, e.bon().status, e.bon().betalingen.length, e.bon().betaalSlot], [1, 1, 'betaald', 1, undefined]);
  assert.ok(e.betalingen()[0].afgehandeldAt);
});

test('is er betaald, dan is de rekening dicht en begint er niets nieuws', async t => {
  const e = await eettent(t); await e.betaal('knop'); e.bank.status = 'paid';
  const klaar = await e.betaal('knop');
  assert.deepEqual([klaar.status, klaar.body.betaling.status], [200, 'BEVESTIGD']);
  assert.equal(e.bon().status, 'betaald'); assert.equal(e.bon().betalingen.length, 1);
  assert.equal((await e.betaal('nog-eens')).body.code, 'al-betaald');
  assert.equal(e.verschillend(), 1);
});

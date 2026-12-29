/* Veiligheidsgrenzen rond echt geld. Deze toetsen sturen niets naar buiten:
   Stripe wijst naar een dichte lokale poort en de DirectPay-provider is nep. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const crypto = require('node:crypto');
const { maakDirectpay } = require('../server/kern/directpay');
const { maakSettlement } = require('../server/kern/settlement');

test('Stripe negeert een partnerbestemming nooit meer stil', () => {
  const code = `
    const b=require('./server/betaal');
    b.maakBetaling({bedrag:100,bestemming:'acct_partner'}).then(()=>process.exit(9)).catch(e=>{
      if(e.code!=='STRIPE_CONNECT_NIET_ACTIEF') { console.error(e); process.exit(8); }
    });`;
  const r = spawnSync(process.execPath, ['-e', code], {
    cwd: path.join(__dirname, '..'), encoding: 'utf8',
    env: { ...process.env, RTG_DEMO: '', STRIPE_DEMO_BEWUST: '', STRIPE_SECRET_KEY: 'sk_test_veilig', STRIPE_BASE_URL: 'http://127.0.0.1:1' }
  });
  assert.equal(r.status, 0, r.stderr || r.stdout);
});

test('Stripe maakt geen schijn-payout met een IBAN in metadata', () => {
  const code = `
    const b=require('./server/betaal');
    b.maakUitbetaling({bedrag:100,iban:'NL00BANK0123456789'}).then(()=>process.exit(9)).catch(e=>{
      if(!['VRIJGAVE_DICHT','UITBETAALGRENDEL_DICHT','UITBETAALRAIL_NIET_ACTIEF'].includes(e.code)) { console.error(e); process.exit(8); }
    });`;
  const r = spawnSync(process.execPath, ['-e', code], {
    cwd: path.join(__dirname, '..'), encoding: 'utf8',
    env: { ...process.env, RTG_DEMO: '', STRIPE_DEMO_BEWUST: '', STRIPE_SECRET_KEY: 'sk_test_veilig', STRIPE_BASE_URL: 'http://127.0.0.1:1' }
  });
  assert.equal(r.status, 0, r.stderr || r.stdout);
});

function bouw(provider) {
  const data = { directBetalingen: [], betaalVerzoeken: [], directOntvangsten: {} };
  const opRef = (naam) => (ref) => data[naam].find(x => x.ref === ref);
  const opVeld = (naam, veld) => (v) => data[naam].filter(x => x[veld] === v);
  const voeg = (naam) => (x) => { data[naam].unshift(x); };
  /* Directe betalingen lopen sinds MONEY-012 door de betaalwaarheid: de
     betaling staat vast VOOR de provider wordt gebeld. */
  const bw = require('../server/kern/betaalwaarheid')({ d: () => data, save() {}, crypto, betaal: provider,
    nu: () => new Date().toISOString(), log: null });
  const api = maakDirectpay({
    db: { data }, save() {}, crypto, betaalWaarheid: bw,
    findSupplier: c => c === 'ZAAK' ? { code: 'ZAAK', name: 'Veilige Zaak', stripeAccount: 'acct_partner' } : null,
    betaal: provider, notify() {}, notifySupplier() {}, sseToSupplier() {}, sseToCustomer() {}, sseToOffice() {}, logActivity() {},
    directBetalingMetRef: opRef('directBetalingen'), directBetalingenVanKlant: opVeld('directBetalingen', 'key'),
    directBetalingenVanZaak: opVeld('directBetalingen', 'supplierCode'), directBetalingenVoegToe: voeg('directBetalingen'),
    betaalVerzoekMetRef: opRef('betaalVerzoeken'), betaalVerzoekenVoorCodenaam: opVeld('betaalVerzoeken', 'naarCodename'),
    betaalVerzoekenVanZaak: opVeld('betaalVerzoeken', 'supplierCode'), betaalVerzoekenVoegToe: voeg('betaalVerzoeken')
  });
  return { api, data, bw };
}

test('echte DirectPay staat dicht vóór er een PaymentIntent wordt gestart', async () => {
  let aangeroepen = 0;
  const x = bouw({ AANBIEDER: 'stripe', async maakBetaling() { aangeroepen++; return { status: 'succeeded' }; } });
  const r = await x.api.dpBetaalDirect({ key: 'lid', codename: 'Veilig', supplierCode: 'ZAAK', bedragCenten: 1000 });
  assert.equal(r.status, 503);
  assert.equal(aangeroepen, 0, 'de provider wordt niet eens aangeroepen');
  assert.equal(x.data.directBetalingen.length, 0);
});

test('processing telt niet als partneromzet; pas de bevestigde registrar boekt', async () => {
  const x = bouw({ AANBIEDER: 'proef', async maakBetaling() {
    return { id: 'pi_wacht', status: 'processing', clientSecret: 'pi_wacht_secret', aanbieder: 'proef' };
  } });
  const r = await x.api.dpBetaalDirect({ key: 'lid', codename: 'Veilig', supplierCode: 'ZAAK', bedragCenten: 1000, idem: 'een' });
  assert.equal(r.status, 402);
  assert.equal(r.pending, true);
  assert.equal(x.data.directBetalingen.length, 0);
  assert.equal(x.data.directOntvangsten.ZAAK, undefined);
  /* De wachtende betaling staat in de betaalwaarheid (niet meer in
     kaartWachtend, dat geen veegronde had), met het bedrag en de providerref. */
  const w = x.bw.van(r.betalingId);
  assert.equal(w.status, 'IN_BEHANDELING');
  assert.equal(w.centen, 1000);
  assert.equal(w.providerId, 'pi_wacht');

  const b = x.api.dpRegistreerBevestigd({ key: 'lid', codename: 'Veilig', supplierCode: 'ZAAK', bedragCenten: 1000,
    providerId: 'pi_wacht', idem: 'provider:pi_wacht', aanbieder: 'stripe', betaalwijze: 'kaart' });
  assert.equal(b.ok, true);
  assert.equal(x.data.directOntvangsten.ZAAK.som, 1000);
  const weer = x.api.dpRegistreerBevestigd({ key: 'lid', codename: 'Veilig', supplierCode: 'ZAAK', bedragCenten: 1000,
    providerId: 'pi_wacht', idem: 'provider:pi_wacht', aanbieder: 'stripe', betaalwijze: 'kaart' });
  assert.equal(weer.herhaald, true);
  assert.equal(x.data.directOntvangsten.ZAAK.som, 1000, 'providerretry boekt niet dubbel');
});

test('directe settlement eist exact het verwachte bedrag', async () => {
  const geboekt = [];
  const fouten = [];
  const settle = maakSettlement({
    db: { data: {} }, save() {}, accounts: {}, fonds: {},
    log: { error: (m) => fouten.push(m), warn() {} }, dpRegistreerMunt() {},
    dpRegistreerBevestigd: a => { geboekt.push(a); return { ok: true, betaling: { ref: 'DP1' } }; }
  });
  const ctx = { soort: 'direct', betaalwijze: 'kaart', key: 'lid', supplierCode: 'ZAAK', centen: 2500, idem: 'provider:pi_1' };
  const fout = await settle(ctx, { id: 'pi_1', centen: 1 });
  assert.equal(fout.status, 409);
  assert.equal(geboekt.length, 0);
  const goed = await settle(ctx, { id: 'pi_1', centen: 2500 });
  assert.equal(goed.ok, true);
  assert.equal(geboekt.length, 1);
  assert.equal(geboekt[0].bedragCenten, 2500);
});

/* MONEY-012: staat onder de idem-sleutel al een ANDERE betaling (ander bedrag),
   dan boekte de afwikkeling "herhaald" op die andere en meldde succes, terwijl
   het nu betaalde bedrag nooit bij de partner kwam. Nu weigert de registratie,
   blijft de betaling open voor de veegronde, en komt er geen vreemd antwoord
   terug. */
test('een idem-sleutel die al bij een ander bedrag hoort, geeft geen vreemd antwoord terug', async () => {
  let x;
  x = bouw({ AANBIEDER: 'demo', async maakBetaling() {
    // terwijl de betaling onderweg is, landt er een andere onder dezelfde sleutel
    x.api.dpRegistreerBevestigd({ key: 'lid', codename: 'Veilig', supplierCode: 'ZAAK', bedragCenten: 500,
      idem: 'dp:lid:een', providerId: 'pi_ander', aanbieder: 'stripe', betaalwijze: 'kaart' });
    return { id: 'pi_ok', status: 'betaald', aanbieder: 'demo' };
  } });
  const settle = maakSettlement({ db: { data: {} }, save() {}, accounts: {}, fonds: {},
    log: { error() {}, warn() {} }, dpRegistreerMunt() {}, dpRegistreerBevestigd: x.api.dpRegistreerBevestigd });
  require('../server/kern/betaalwaarheid/inkomend')({ betaalWaarheid: x.bw, settleFactuur: settle });
  const r = await x.api.dpBetaalDirect({ key: 'lid', codename: 'Veilig', supplierCode: 'ZAAK', bedragCenten: 1000, idem: 'een' });
  assert.notEqual(r.status, 200, JSON.stringify(r));
  assert.equal(r.betaling, undefined, 'het antwoord van de andere betaling komt niet terug');
  // de afwikkeling telt niet als gelukt: de betaling blijft open voor de veegronde en een mens
  assert.equal(x.bw.van(r.betalingId).afgehandeldAt, undefined);
  assert.equal(x.data.directOntvangsten.ZAAK.som, 500, 'alleen de andere betaling staat bij de partner');
});

test('dezelfde idem-sleutel met een ander bedrag wordt vooraf geweigerd, zonder de provider', async () => {
  let aangeroepen = 0;
  const x = bouw({ AANBIEDER: 'demo', async maakBetaling() { aangeroepen++; return { id: 'pi_x', status: 'betaald', aanbieder: 'demo' }; } });
  x.api.dpRegistreerBevestigd({ key: 'lid', codename: 'Veilig', supplierCode: 'ZAAK', bedragCenten: 500,
    idem: 'dp:lid:twee', providerId: 'pi_eerder', aanbieder: 'stripe', betaalwijze: 'kaart' });
  const r = await x.api.dpBetaalDirect({ key: 'lid', codename: 'Veilig', supplierCode: 'ZAAK', bedragCenten: 1000, idem: 'twee' });
  assert.equal(r.status, 409, JSON.stringify(r));
  assert.equal(aangeroepen, 0, 'de provider wordt niet gebeld');
  // dezelfde sleutel met hetzelfde bedrag blijft een gewone herhaling
  const weer = await x.api.dpBetaalDirect({ key: 'lid', codename: 'Veilig', supplierCode: 'ZAAK', bedragCenten: 500, idem: 'twee' });
  assert.equal(weer.herhaald, true);
});

test('komt er geld op een factuur die al met een andere betaling voldaan is, dan staat dat als fout in het logboek', async () => {
  const fouten = [], db = { data: { invoices: [] } };
  const settle = maakSettlement({ db, save() {}, accounts: {}, fonds: { isAbonnement: () => false }, log: { error: (_m, x) => fouten.push(x), warn() {} } });
  const na = async (inv, id) => { fouten.length = 0; db.data.invoices = [{ id: 'F1', bijdrage: 25, status: 'paid', ...inv }];
    assert.deepEqual(await settle({ soort: 'factuur', invoiceId: 'F1' }, { id, centen: 2500 }), { ok: true }); return fouten.length; };
  assert.equal(await na({ betaalId: 'pi_1' }, 'pi_2'), 1);
  assert.deepEqual(fouten, [{ factuur: 'F1', betaalId: 'pi_2', centen: 2500 }]);
  assert.equal(await na({ betaalId: 'pi_1' }, 'pi_1'), 0, 'dezelfde melding nog eens');
  assert.equal(await na({ betaalId: 'pi_2', betaalBewijzen: [{ id: 'pi_1', centen: 1000 }, { id: 'pi_2', centen: 1500 }] }, 'pi_1'), 0, 'een van de deelbetalingen');
  assert.equal(await na({}, 'pi_2'), 0, 'zonder bekende betaling valt er niets te vergelijken');
});

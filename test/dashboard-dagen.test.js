/* DE DAGBAKKEN VAN DE DASHBOARDS, rond middernacht.

   Twee dashboards telden omzet per dag op de UTC-datum van de container:
     - de backoffice van een zaak (routes/supplier/backoffice.js): sinds het
       eigenaarsbesluit van 19 oktober 2026 de OMZETDAG tot 05:00 lokaal, in de
       zone van de zaak -- dezelfde dag als de kasopmaak (HORECA.md);
     - het kantooroverzicht van RTG zelf over alle zaken
       (kern/kantoor/metrics-week.js): de kalenderdag van het huis.
   Beide toetsen draaien met TZ=UTC, zoals in productie.

   Draai los: node --test test/dashboard-dagen.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { startServer } = require('./helper');

const WORTEL = path.join(__dirname, '..');

function backofficeDagFixture(t, klok, data = {}) {
  const tz = require('../server/kern/tijdzone'), origineel = tz.omzetdag;
  t.mock.method(tz, 'omzetdag', zaak => origineel(zaak, new Date(klok)));
  const zaak = { code: 'DAG', name: 'Dagproef', tijdzone: 'Europe/Amsterdam' };
  let handler;
  require('../server/routes/supplier/backoffice')(require('./fixture-routeinterfaces')({
    app: { post(pad, auth, fn) { assert.equal(pad, '/api/supplier/backoffice'); handler = fn; } },
    supplierAuth() {}, db: { data: { rides: data.rides || [], posSales: { DAG: data.kassa || [] }, klok: { DAG: data.klok || [] } } },
    ordersVanZaak: () => data.orders || [], boekingenVanZaak: () => data.boekingen || [],
    zaakcommand: { voor: () => ({ signalen: { alerts: () => [] } }) }
  }));
  return { zaak, lees() {
    let antwoord;
    handler({ actor: { manager: true }, supplier: zaak, body: {} }, { json(value) { antwoord = value; } });
    return antwoord;
  } };
}

test('backoffice berekent 300 verschillende transactietijden eenmaal per verzoek', t => {
  const orders = Array.from({ length: 300 }, (_, i) => ({ paid: true, total: 1,
    at: new Date(Date.parse('2026-03-29T02:57:30Z') + i * 1000).toISOString() }));
  const p = backofficeDagFixture(t, '2026-03-29T12:00:00Z', { orders });
  const tz = require('../server/kern/tijdzone'), dagVan = tz.omzetdagVan;
  const teller = t.mock.method(tz, 'omzetdagVan', (zaak, at) => dagVan(zaak, at));
  const uit = p.lees();
  assert.deepEqual(uit.week.slice(5).map(d => [d.date, d.omzet, d.aantal]),
    [['2026-03-28', 150, 150], ['2026-03-29', 150, 150]]);
  assert.equal(uit.stats.omzetWeek, 300);
  assert.equal(teller.mock.callCount(), 300, 'ieder tijdstip exact eenmaal, ook boven de formattercachegrens');
});

for (const [datum, voor, na] of [
  ['2026-01-16', '2026-01-16T03:59:59Z', '2026-01-16T04:00:00Z'],
  ['2026-03-29', '2026-03-29T02:59:59Z', '2026-03-29T03:00:00Z'],
  ['2026-10-25', '2026-10-25T03:59:59Z', '2026-10-25T04:00:00Z']
]) test('backoffice behoudt alle omzetbakken rond 05:00 op ' + datum, t => {
  const tijden = [voor, na], p = backofficeDagFixture(t, datum + 'T12:00:00Z', {
    orders: tijden.map(at => ({ at, paid: true, total: 10 })),
    rides: tijden.map(at => ({ at, paid: true, supplierCode: 'DAG', quote: 20 })),
    boekingen: tijden.map(at => ({ at, paid: true, kind: 'ticket', price: 30 })),
    kassa: tijden.map(at => ({ at, method: 'contant', total: 40 })),
    klok: tijden.map((at, i) => ({ in: at, name: 'Medewerker ' + i }))
  });
  const uit = p.lees(), gisteren = require('../server/kern/tijdzone').plusDagen(datum, -1);
  assert.deepEqual(uit.week.slice(5).map(d => [d.date, d.omzet, d.aantal]),
    [[gisteren, 100, 4], [datum, 100, 4]]);
  assert.deepEqual(uit.stats, { omzetVandaag: 100, transactiesVandaag: 4,
    kassaVandaag: 40, omzetWeek: 200, binnenNu: 1, openActies: 0 });
  assert.deepEqual(uit.toppers, [{ naam: 'ticket', aantal: 2, omzet: 60 }]);
});

test('beide herhaalde DST-uren blijven dezelfde omzetdag', t => {
  const p = backofficeDagFixture(t, '2026-10-25T12:00:00Z', {
    orders: ['2026-10-25T00:30:00Z', '2026-10-25T01:30:00Z'].map(at => ({ at, paid: true, total: 10 }))
  });
  assert.deepEqual(p.lees().week.slice(5).map(d => [d.date, d.omzet, d.aantal]),
    [['2026-10-24', 20, 2], ['2026-10-25', 0, 0]]);
});

test('ongeldige tijden tellen niet mee en paidAt houdt zijn bestaande voorrang', t => {
  const tijden = ['rommel', '', null, undefined], geldig = '2026-01-16T04:00:00Z';
  const p = backofficeDagFixture(t, '2026-01-16T12:00:00Z', {
    orders: [...tijden.map(at => ({ at, paid: true, total: 100 })),
      { paidAt: '', at: geldig, paid: true, total: 10 },
      { paidAt: 'rommel', at: geldig, paid: true, total: 100 }],
    rides: tijden.map(at => ({ at, paid: true, supplierCode: 'DAG', quote: 100 })),
    boekingen: tijden.map(at => ({ at, paid: true, price: 100 })),
    kassa: tijden.map(at => ({ at, method: 'contant', total: 100 })),
    klok: tijden.map((at, i) => ({ in: at, name: 'Ongeldig ' + i }))
  });
  const tz = require('../server/kern/tijdzone'), dagVan = tz.omzetdagVan;
  const teller = t.mock.method(tz, 'omzetdagVan', (zaak, at) => dagVan(zaak, at));
  assert.deepEqual(p.lees().stats, { omzetVandaag: 10, transactiesVandaag: 1,
    kassaVandaag: 0, omzetWeek: 10, binnenNu: 0, openActies: 0 });
  assert.equal(teller.mock.calls.filter(c => c.arguments[1] === 'rommel').length, 1);
  assert.equal(teller.mock.calls.filter(c => c.arguments[1] === '').length, 1);
});

test('omzetdaghergebruik volgt een nieuwe zaakzone', t => {
  const p = backofficeDagFixture(t, '2026-01-16T12:00:00Z', {
    orders: [{ at: '2026-01-16T00:00:00Z', paid: true, total: 10 }]
  });
  assert.deepEqual(p.lees().week.slice(5).map(d => d.omzet), [10, 0]);
  p.zaak.tijdzone = 'Asia/Tokyo';
  assert.deepEqual(p.lees().week.slice(5).map(d => d.omzet), [0, 10]);
});

test('numerieke tijden en Date-objecten behouden de ongecachete tijdzoneweg', t => {
  const getal = Date.parse('2026-01-16T04:00:00Z'), datum = new Date(getal);
  const p = backofficeDagFixture(t, '2026-01-16T12:00:00Z', {
    orders: [{ at: getal, paid: true, total: 4 }, { at: datum, paid: true, total: 5 }]
  });
  const tz = require('../server/kern/tijdzone'), dagVan = tz.omzetdagVan;
  const teller = t.mock.method(tz, 'omzetdagVan', (zaak, at) => dagVan(zaak, at));
  assert.equal(p.lees().stats.omzetVandaag, 9);
  for (const at of [getal, datum]) assert.equal(teller.mock.calls.filter(c => c.arguments[1] === at).length, 1);
});

test('kantooroverzicht om 00:30 in Amsterdam: vandaag is de nieuwe dag, 23:30 hoort bij gisteren', () => {
  const uit = execFileSync(process.execPath, ['-e', `
    const m = require('./server/kern/kantoor/metrics-week')({ invoices: () => [], fondsAfdrachten: () => [], muntOntvangsten: () => [] });
    // vijf zaken per dag, zodat de groepspoort de bedragen niet dichtzet
    const zaken = ['A', 'B', 'C', 'D', 'E'];
    const orders = zaken.map(z => ({ supplierCode: z, total: 10, paidAt: '2026-07-15T21:30:00Z' }))  // 23:30 lokaal
      .concat(zaken.map(z => ({ supplierCode: z, total: 10, paidAt: '2026-07-15T22:10:00Z' })));     // 00:10 lokaal
    const { week } = m.weekEnStats(orders, [], [], Date.parse('2026-07-15T22:30:00Z'));  // 00:30 lokaal
    console.log(JSON.stringify(week.slice(5).map(d => [d.date, d.aantal])));`],
  { encoding: 'utf8', cwd: WORTEL, env: { ...process.env, TZ: 'UTC', NODE_ENV: 'test' } });
  assert.deepEqual(JSON.parse(uit.trim().split('\n').pop()), [['2026-07-15', 5], ['2026-07-16', 5]]);
});

/* De backoffice draait op een echte server met de klok op 01:30 lokale
   wintertijd (00:30 UTC). Volgens de oude regel was het dan al de 16e; voor
   de zaak is het nog de omzetdag van de 15e. De kassa stempelt met lib/klok,
   dus een bon van NU draagt het verzette moment en telt in die omzetdag. */
let srv, baas;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-dashdag-'));
async function api(pad, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(srv.base + pad, { method: 'POST', headers, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
test.before(async () => {
  srv = await startServer({ env: { RTG_DATA_DIR: TMP, SMTP_URL: '', TZ: 'UTC', RTG_KLOK: '2026-01-16T00:30:00Z' } });
  const roster = (await api('/api/supplier/roster', { code: 'KIKUNOI' })).body;
  const m = roster.staff.find(x => x.role === 'manager');
  baas = (await api('/api/supplier/login', { code: 'KIKUNOI', staffId: m.id, pin: '1234' })).body.token;
});
test.after(() => {
  if (srv && srv.child) try { srv.child.kill('SIGKILL'); } catch (e) {}
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});

test('backoffice om 01:30 lokaal: de omzetdag is nog gisteren, en de week eindigt daar', async () => {
  const b = await api('/api/supplier/backoffice', {}, baas);
  assert.equal(b.status, 200);
  const week = b.body.week;
  assert.equal(week.length, 7);
  assert.equal(week[6].date, '2026-01-15', 'de omzetdag loopt tot 05:00');
  assert.equal(week[0].date, '2026-01-09', 'en de week telt zeven omzetdagen terug');
});

test('een bon van nu op de verzette klok draagt dat moment en telt in de omzetdag', async () => {
  const bon = await api('/api/supplier/pos/sale', { total: 17, method: 'contant', kassa: 'Kassa bar',
    items: [{ name: 'Nachtcava', qty: 1, price: 17 }] }, baas);
  assert.equal(bon.status, 200);
  assert.match(bon.body.sale.at, /^2026-01-16T00:3/, 'de kassa stempelt met de klok van het huis (RTG_KLOK)');
  const b = await api('/api/supplier/backoffice', {}, baas);
  assert.equal(b.body.stats.kassaVandaag, 17, 'en de bon van 01:30 lokaal telt bij de omzetdag van gisteren');
  const x = await api('/api/supplier/kassa/kasopmaak', { geteld: 17, kassa: 'Kassa bar' }, baas);
  assert.equal(x.status, 200);
  assert.equal(x.body.opmaak.verwacht, 17, 'de kasopmaak telt hem ook');
});

/* De hotelreceptie (kern/verblijf/receptie.js) en het beveiligingsrooster
   (kern/beveiliging/rooster/planning.js) bouwen een reeks dagen vanaf vandaag.
   Om 00:30 lokale tijd is vandaag al de nieuwe dag, in de zone van de zaak. */
function zaakDagen(klok) {
  const uit = execFileSync(process.execPath, ['-e', `
    const crypto = require('crypto');
    const v = require('./server/kern/verblijf')({ db: { data: {} }, save() {}, crypto,
      schoon: (x, n) => String(x || '').slice(0, n), findSupplier: () => null,
      notify() {}, notifySupplier() {}, sseToSupplier() {}, sseToCustomer() {} });
    const { maakBeveiliging } = require('./server/kern/beveiliging');
    const b = maakBeveiliging({ db: { data: {} }, save() {}, crypto, accounts: { listStaff: () => [] },
      findSupplier: () => null, notify() {}, notifySupplier() {}, sseToSupplier() {}, sseToOffice() {},
      logActivity() {}, haversine: () => 0, afwezigOp: () => null });
    console.log(JSON.stringify({
      hotel: v.kamerplanning({ code: 'H', country: 'ES', rooms: [] }, 7).dagen[0],
      tokio: v.kamerplanning({ code: 'T', tijdzone: 'Asia/Tokyo', rooms: [] }, 7).dagen[0],
      rooster: b.bevRooster({ code: 'B', country: 'NL' }).dagen[0].datum }));`],
  { encoding: 'utf8', cwd: WORTEL, env: { ...process.env, TZ: 'UTC', RTG_KLOK: klok, NODE_ENV: 'test' } });
  return JSON.parse(uit.trim().split('\n').pop());
}

test('receptie en beveiligingsrooster om 00:30 lokale tijd beginnen op de nieuwe dag van de zaak', () => {
  // 22:30 UTC = 00:30 in Madrid en Amsterdam (zomer), 07:30 in Tokio
  assert.deepEqual(zaakDagen('2026-07-15T22:30:00Z'),
    { hotel: '2026-07-16', tokio: '2026-07-16', rooster: '2026-07-16' });
  // 14:30 UTC = 23:30 in Tokio: daar is het nog de 15e, in Europa ook
  assert.deepEqual(zaakDagen('2026-07-15T14:30:00Z'),
    { hotel: '2026-07-15', tokio: '2026-07-15', rooster: '2026-07-15' });
});


test('backoffice bepaalt de zaakzone eenmaal per verzoek en leest de volgende zone opnieuw', t => {
  const orders = Array.from({ length: 300 }, (_, i) => ({ paid: true, total: 1,
    at: new Date(Date.parse('2026-01-16T00:00:00Z') + i * 1000).toISOString() }));
  const p = backofficeDagFixture(t, '2026-01-16T12:00:00Z', { orders });
  const tz = require('../server/kern/tijdzone');
  assert.equal(tz.landVindAan(), false);
  let vragen = 0;
  tz.zetLandVind(stad => { vragen++; return stad === 'Eerste stad' ? 'NL' : 'JP'; });
  t.after(() => tz.zetLandVind(null));
  delete p.zaak.tijdzone;
  p.zaak.city = 'Eerste stad';
  assert.equal(p.lees().stats.omzetVandaag, 0);
  assert.equal(vragen, 1, 'dezelfde zaakzone wordt maar eenmaal per verzoek bepaald');
  p.zaak.city = 'Volgende stad';
  vragen = 0;
  assert.equal(p.lees().stats.omzetVandaag, 300, 'een volgende aanvraag gebruikt de actuele zaakzone');
  assert.equal(vragen, 1);
});

test('backoffice leest elke transactiedatum eenmaal voor de hele week, zonder momentopname tussen verzoeken', t => {
  let lezingen = 0;
  const orders = Array.from({ length: 300 }, () => ({ paid: true, total: 1,
    get at() { lezingen++; return '2026-01-16T04:00:00Z'; } }));
  const p = backofficeDagFixture(t, '2026-01-16T12:00:00Z', { orders });
  assert.equal(p.lees().stats.omzetWeek, 300);
  assert.equal(lezingen, 300, 'de week herleest dezelfde rij niet voor elk dagbedrag en elke dagtelling');
  orders[0].total = 17;
  lezingen = 0;
  assert.equal(p.lees().stats.omzetVandaag, 316, 'de volgende aanvraag leest de gewijzigde bedragen');
  assert.equal(lezingen, 300);
});

test('backoffice groepeert alle vier bronnen met één datumlezing en behoudt hun subtotalen', t => {
  const lezingen = [0, 0, 0, 0];
  const rij = (bron, velden) => ({ ...velden,
    get at() { lezingen[bron]++; return '2026-01-16T04:00:00Z'; } });
  const p = backofficeDagFixture(t, '2026-01-16T12:00:00Z', {
    orders: [rij(0, { paid: true, total: 0.1 }), rij(0, { paid: true, total: 0.2 })],
    rides: [rij(1, { paid: true, supplierCode: 'DAG', quote: 0.3 })],
    boekingen: [rij(2, { paid: true, price: 0.4 })],
    kassa: [rij(3, { method: 'contant', total: 0.5 })]
  });
  const uit = p.lees();
  assert.equal(uit.stats.omzetVandaag, 1.5);
  assert.equal(uit.stats.transactiesVandaag, 5);
  assert.equal(uit.stats.kassaVandaag, 0.5);
  assert.deepEqual(lezingen, [2, 1, 1, 1], 'de kassatelling gebruikt dezelfde dagbak als het weekoverzicht');
});


test('backoffice hergebruikt alleen dezelfde rij, volledige UTC-tijd en actuele zaakzone', t => {
  const orders = Array.from({ length: 300 }, (_, i) => ({ paid: true, total: 1,
    at: new Date(Date.parse('2026-03-29T02:57:30Z') + i * 1000).toISOString() }));
  const p = backofficeDagFixture(t, '2026-03-29T12:00:00Z', { orders });
  const tz = require('../server/kern/tijdzone'), origineel = tz.omzetdagVan;
  const teller = t.mock.method(tz, 'omzetdagVan', (zaak, at) => origineel(zaak, at));
  const eerste = p.lees();
  assert.equal(teller.mock.callCount(), 300);
  assert.deepEqual(p.lees(), eerste);
  assert.equal(teller.mock.callCount(), 300, 'een tweede aanvraag rekent de 300 ongewijzigde tijden niet opnieuw');
  orders[149].at = '2026-03-29T03:00:00.001Z';
  orders[150].paidAt = '2026-03-29T02:59:59.999Z';
  orders[151].total = 17;
  orders[152].status = 'terugbetaald';
  orders[153] = { ...orders[153], total: 2 };
  let uit = p.lees();
  assert.equal(teller.mock.callCount(), 303, 'tijdcorrecties en vervanging worden opnieuw bepaald');
  assert.deepEqual(uit.week.slice(5).map(d => [d.omzet, d.aantal]), [[150, 150], [166, 149]]);
  p.zaak.tijdzone = 'Asia/Tokyo';
  uit = p.lees();
  assert.equal(teller.mock.callCount(), 602, 'alle nog geselecteerde rijen volgen de nieuwe zone');
  assert.deepEqual(uit.week.slice(5).map(d => [d.omzet, d.aantal]), [[0, 0], [316, 299]]);
  orders.splice(0);
  assert.equal(p.lees().stats.omzetWeek, 0, 'verwijderde rijen tellen niet meer mee');
});

test('backoffice onthoudt geen omzetdag voor veranderlijke Date-objecten of lokale datumtekst', t => {
  const datum = new Date('2026-03-29T03:00:00.000Z');
  const orders = [{ paid: true, total: 3, at: datum },
    { paid: true, total: 7, at: '2026-03-29T03:00:00' }];
  const p = backofficeDagFixture(t, '2026-03-29T12:00:00Z', { orders });
  const tz = require('../server/kern/tijdzone'), origineel = tz.omzetdagVan;
  const teller = t.mock.method(tz, 'omzetdagVan', (zaak, at) => origineel(zaak, at));
  p.lees(); p.lees();
  assert.equal(teller.mock.callCount(), 4, 'beide waarden worden bij ieder verzoek opnieuw omgerekend');
  datum.setTime(Date.parse('2026-03-29T02:59:59.999Z'));
  orders.pop();
  assert.deepEqual(p.lees().week.slice(5).map(d => d.omzet), [3, 0]);
});


test('hergebruik bewaart geen bronselectie, kassabedrag, klokstand of huidig weekvenster', t => {
  const at = '2026-03-29T03:00:00.000Z';
  const rides = [{ at, paid: true, quote: 2, supplierCode: 'DAG' }];
  const boekingen = [{ at, paid: true, price: 3 }];
  const kassa = [{ at, total: 4, method: 'contant' }];
  const klok = [{ in: at, name: 'Eerste' }];
  const tz = require('../server/kern/tijdzone'), origineel = tz.omzetdag;
  t.after(() => {
    t.mock.restoreAll();
    assert.equal(tz.omzetdag, origineel, 'de dagwissel laat geen nagebootste klok achter');
  });
  const p = backofficeDagFixture(t, '2026-03-29T12:00:00Z', { rides, boekingen, kassa, klok });
  assert.equal(p.lees().stats.omzetVandaag, 9);
  assert.equal(p.lees().stats.binnenNu, 1);
  rides[0].quote = 12;
  boekingen[0].status = 'geweigerd';
  kassa[0].at = '2026-03-29T02:59:59.999Z';
  klok[0].out = at;
  let uit = p.lees();
  assert.equal(uit.stats.omzetVandaag, 12);
  assert.equal(uit.stats.kassaVandaag, 0);
  assert.equal(uit.stats.omzetWeek, 16);
  assert.equal(uit.stats.binnenNu, 0);
  tz.omzetdag.mock.mockImplementation(zaak => origineel(zaak, new Date('2026-03-30T12:00:00Z')));
  uit = p.lees();
  assert.equal(uit.week[6].date, '2026-03-30');
  assert.equal(uit.stats.omzetVandaag, 0);
  assert.equal(uit.stats.omzetWeek, 16, 'absolute omzetdagen blijven bruikbaar in een verschoven venster');
});


test('weeklabels behouden kalender, proceszone en nieuwe antwoordobjecten', t => {
  const oudTZ = process.env.TZ;
  t.after(() => { if (oudTZ === undefined) delete process.env.TZ; else process.env.TZ = oudTZ; });
  const p = backofficeDagFixture(t, '2026-03-29T12:00:00Z');
  const tz = require('../server/kern/tijdzone');
  for (const zone of ['UTC', 'Europe/Amsterdam', 'America/New_York', 'Asia/Kathmandu', 'Pacific/Apia']) {
    process.env.TZ = zone;
    for (const datum of ['2026-03-29', '2026-10-25', '2027-01-01', '2011-12-31']) {
      tz.omzetdag.mock.mockImplementation(() => datum);
      const uit = p.lees();
      assert.deepEqual(uit.week.map(d => d.label), uit.week.map(d =>
        new Date(d.date + 'T12:00:00').toLocaleDateString('nl-NL', { weekday: 'short' })), zone + ' ' + datum);
      if (datum === '2026-03-29') assert.deepEqual(uit.week.map(d => d.label),
        ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo']);
      uit.week[0].label = 'gewijzigd'; uit.week[0].omzet = 100;
      const opnieuw = p.lees();
      assert.notEqual(opnieuw.week[0].label, 'gewijzigd');
      assert.equal(opnieuw.week[0].omzet, 0);
    }
  }
});

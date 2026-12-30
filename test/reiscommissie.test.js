/* De commissie op een reis van een ander reisbureau (PRIJZEN.md par. 9.3.6): over het
   eigen deel, na betaling en levering. Eerst de rekenregels, daarna de echte server.
   Draai los: node --test test/reiscommissie.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { alsVerkoop } = require('../server/kern/commercie/reisverkopen');
const maakUitleg = require('../server/kern/reisbureau-ketencommissie');
const { huis, T0 } = require('./lib/commissiehuis');
const { startServer, stop } = require('./helper');
const { maakReisketenFixture, goed } = require('./lib/reisketen-fixture');

const stand = (w, a) => w.rek.reisCommissie('Z', a.ref);
const deel = extra => ({ id: 'a', supplierCode: 'HOTEL', centen: 100000, verschuldigdCenten: 90000, btwGebied: 'buiten-eu', ...extra });

test('het voorbeeld van de eigenaar: van 1.000 euro blijft 100 over, dus 15, 5 of 0', async () => {
  for (const [abonnement, pas, centen] of [['gratis', 'gratis', 1500], ['gratis', 'rtg', 1500], ['business', 'gratis', 500], ['business', 'rtg', 0]]) {
    const w = huis({ pas: abonnement }), a = w.reis({ pas });
    await w.rek.verrekenCommissie();
    const c = stand(w, a);
    assert.deepEqual([c.verkoopCenten, c.eigenDeelCenten, c.grondslagCenten, c.commissieCenten], [100000, 10000, 10000, centen]);
    assert.equal(c.status, centen ? 'verrekend' : 'geen');
    assert.equal(w.saldo['rtg:commissie'], c.inhoudingCenten);
  }
});

test('binnen de EU gaat de btw uit het eigen deel, daarbuiten niet', () => {
  const w = huis({ pas: 'gratis' });
  const a = w.reis({ onderdelen: [deel({ centen: 92100, verschuldigdCenten: 80000, btwGebied: 'eu' }), deel({ id: 'b', centen: 5000, verschuldigdCenten: 0 })] });
  assert.equal(stand(w, a).eigenDeelCenten, 17100);
  assert.equal(stand(w, a).grondslagCenten, 15000);
});

test('een onderdeel dat het bureau zelf levert telt helemaal mee', () => {
  const w = huis({ pas: 'gratis' });
  const a = w.reis({ onderdelen: [deel({ supplierCode: 'Z', centen: 50000, verschuldigdCenten: 50000 }), deel({ id: 'b' })] });
  assert.equal(stand(w, a).eigenDeelCenten, 60000);
});

test('pas na betaling en volledige levering, en twee rondes boeken een keer', async () => {
  const w = huis({ pas: 'gratis' });
  const a = w.reis({ betaald: false }), b = w.reis({ status: 'gedeeltelijk-geleverd' });
  await w.rek.verrekenCommissie();
  assert.equal(w.boek.length, 0);
  assert.equal(stand(w, b).vastgesteld, false);
  a.keten.betaling = { status: 'betaald', at: a.at }; b.status = 'geleverd';
  await w.rek.verrekenCommissie(); await w.rek.verrekenCommissie();
  assert.deepEqual(w.boek.map(x => [x.ref, x.centen]), [[a.ref, 1815], [b.ref, 1815]]);
  assert.equal(JSON.stringify(w.db.data.reisAanvragen).includes('ommissie'), false, 'het reiscontract verandert niet');
});

test('een reis van RTG zelf, van een ander of zonder afspraak kost dit bureau niets', async () => {
  const w = huis({ pas: 'gratis' });
  w.reis({ verkoper: null }); w.reis({ verkoper: 'ANDER' });
  const zonder = huis({ pas: 'gratis', akkoord: false }); zonder.reis();
  await w.rek.verrekenCommissie(); await zonder.rek.verrekenCommissie();
  assert.deepEqual([w.boek.length, zonder.boek.length], [0, 0]);
  const vroeg = huis({ pas: 'gratis' }), a = vroeg.reis();
  a.keten.akkoord.at = new Date(T0 - 1000).toISOString();
  await vroeg.rek.verrekenCommissie();
  assert.equal(vroeg.boek.length, 0, 'het akkoord van de reiziger lag voor de verkoopafspraak');
});

test('het abonnement op het moment van akkoord telt, niet dat van de betaling', async () => {
  const w = huis({ pas: 'gratis' }), a = w.reis({ betaald: false });
  w.klok += 86400000; w.abo = { pas: 'business', herkomst: 'vastgelegd' };
  a.keten.betaling = { status: 'betaald', at: new Date(w.klok).toISOString() };
  await w.rek.verrekenCommissie();
  assert.equal(stand(w, a).pct, 15);
});

test('onbekende pas of ontbrekende opgave: niets inhouden, een mens beslist', async () => {
  const w = huis({ pas: 'gratis' });
  const a = w.reis({ pas: null }), b = w.reis({ onderdelen: [deel({ btwGebied: undefined })] });
  await w.rek.verrekenCommissie();
  assert.equal(w.boek.length, 0);
  assert.match(stand(w, a).reden, /pas van de koper/); assert.match(stand(w, b).reden, /binnen of buiten de EU/);
  assert.deepEqual(w.rek.commissieOpen().uitTeZoeken.map(r => r.eigenDeelCenten), [10000, 10000]);
  assert.equal(w.rek.beslisCommissie({ code: 'Z', ref: a.ref, besluit: 'gratis', door: 'Kantoor' }).stand, 'open');
  assert.equal(w.rek.beslisCommissie({ code: 'Z', ref: b.ref, besluit: 'niet-aanrekenen', door: 'Kantoor' }).stand, 'geen');
  await w.rek.verrekenCommissie();
  assert.deepEqual(w.boek.map(x => [x.ref, x.centen]), [[a.ref, 1815]]);
});

test('zonder geldig akkoord op deze offerte is er niets verkocht', () => {
  const a = huis().reis();
  assert.equal(alsVerkoop(a).price, 1000);
  a.keten.akkoord.offerteHash = 'oud';
  assert.equal(alsVerkoop(a), null);
});

test('de maandfactuur noemt het eigen deel van de reis', async () => {
  const w = huis({ pas: 'gratis' }), a = w.reis();
  w.afspraak.zetFactuurgegevens('Z', { naam: 'Bureau BV', adres: 'Kade 1', plaats: '1011 AB Amsterdam' }, 'M');
  await w.rek.verrekenCommissie();
  w.klok = Date.parse('2026-12-02T10:00:00Z');
  assert.equal((await w.rek.factureerCommissie()).facturen, 1);
  assert.match(JSON.stringify(w.db.data.facturen), new RegExp('Commissie 15% over EUR 100,00 zonder btw, eigen deel van reis ' + a.ref));
  assert.ok(stand(w, a).factuur.nummer);
});

test('de uitleg voor het bureau volgt de stand en gokt niet', () => {
  const w = huis({ pas: 'gratis' }), a = w.reis({ betaald: false });
  const u = maakUitleg(() => ({ verkoopafspraak: w.afspraak, verkoopcommissie: w.rek }));
  assert.deepEqual([u.beeld(a).status, u.beeld(a).commissieCenten], ['open', 1500]);
  assert.deepEqual(u.regel('Z').tarieven, { gratis: 15, betaald: 15 });
  assert.equal(u.beeld(w.reis({ verkoper: null })).status, 'eigen-reis');
  assert.equal(maakUitleg(null).beeld(a).status, 'geen-afspraak');
  a.keten.akkoord = null; assert.equal(u.beeld(a).status, 'wacht-op-akkoord');
  assert.equal(u.controle({ verkoper: { supplierCode: 'Z' }, onderdelen: [deel()] }), null);
  assert.equal(u.controle({ verkoper: { supplierCode: 'Z' }, onderdelen: [deel({ btwGebied: undefined })] }).status, 400);
  assert.equal(u.controle({ verkoper: { supplierCode: 'ANDER' }, onderdelen: [deel({ btwGebied: undefined })] }), null);
});

test('echte server: van verkoopafspraak tot ingehouden commissie, ook na een herstart', async () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-reiscommissie-'));
  const env = { RTG_DATA_DIR: map, SMTP_URL: '', OFFICE_CODE: 'RTG-OFFICE', RTG_COMMERCIE_RONDE_MS: '3600000' };
  let srv = await startServer({ env });
  try {
    const x = await maakReisketenFixture(() => srv.base, { datamap: map, betaaldeReizigers: ['81'] });
    const { afspraak, verkoopReis, ronde } = require('./lib/reiscommissie-keten');
    await afspraak(x);
    const SP = '/api/supplier/reisbureau/keten';
    const start = goed(await x.api('/api/reisbureau/keten/start', { titel: 'Week Ibiza', bestemming: 'Ibiza',
      supplierCode: x.bureau.code, idem: 'reiscommissie-start' }, x.reiziger.token), 'start').reis;
    const zonder = await x.api(SP + '/offerte', x.offerte(start), x.bureau.token);
    assert.equal(zonder.status, 400); assert.match(zonder.body.error, /binnen of buiten de EU/);
    const reis = await verkoopReis(x, start);
    const vraag = { ref: reis.ref, versie: reis.versie, offerteHash: reis.offerte.hash };
    const voor = goed(await x.api(SP + '/afrekening', vraag, x.bureau.token), 'afrekening').afrekening.commissie;
    /* 50 en 20 euro binnen de EU, 30 euro erbuiten: 7000 / 1,21 + 3000 = 8785 */
    assert.deepEqual([voor.status, voor.koper, voor.pct, voor.eigenDeelCenten, voor.grondslagCenten, voor.commissieCenten], ['open', 'betaald', 15, 10000, 8785, 1318]);
    assert.equal((await ronde(x)).centen, voor.inhoudingCenten);
    await stop(srv.child); srv = await startServer({ env });
    assert.equal((await ronde(x)).centen, 0, 'na een herstart wordt niets dubbel ingehouden');
    const na = goed(await x.api(SP + '/afrekening', vraag, x.bureau.token), 'afrekening na').afrekening.commissie;
    assert.equal(na.status, 'verrekend');
    const rij = goed(await x.api('/api/supplier/verkoopafspraak', {}, x.bureau.token), 'boekhouding').maand.rijen[0];
    assert.deepEqual([rij.soort, rij.titel, rij.eigenDeelCenten, rij.commissieCenten], ['reis', 'Week Ibiza', 10000, 1318]);
    const lid = goed(await x.api('/api/reisbureau/keten', { ref: reis.ref }, x.reiziger.token), 'lid');
    assert.equal(/ommissie|koperPas|btwGebied/.test(JSON.stringify(lid)), false, 'het lid krijgt de cijfers van het bureau niet');
    const hotel = goed(await x.api('/api/supplier/reisbureau/opdrachten', {}, x.hotel.token), 'hotel');
    assert.equal(/ommissie|btwGebied/.test(JSON.stringify(hotel)), false);
  } finally { await stop(srv && srv.child); fs.rmSync(map, { recursive: true, force: true }); }
});

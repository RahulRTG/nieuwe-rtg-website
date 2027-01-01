/* De verkoopcommissie: 15, 5 of 0 procent (PRIJZEN.md par. 9.3.5).
   De verwachte bedragen komen uit dat besluit en niet uit de code. */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const m = require('../server/kern/commercie/commissiematrix');
const { huis, T0 } = require('./lib/commissiehuis');

test('de vier combinaties over 100 euro geven 15, 15, 5 en 0', () => {
  const eur = (v, k, g = 10000) => m.bereken(g, m.pctVoor(v, k), 'nl-21').commissieCenten;
  assert.deepEqual([eur('gratis', 'gratis'), eur('gratis', 'betaald'), eur('betaald', 'gratis'), eur('betaald', 'betaald')], [1500, 1500, 500, 0]);
  assert.deepEqual([eur('gratis', 'gratis', 8000), eur('gratis', 'betaald', 8000), eur('betaald', 'gratis', 8000), eur('betaald', 'betaald', 8000)], [1200, 1200, 400, 0]);
});

test('het rekenvoorbeeld van de website klopt: 121 euro inclusief 21 procent btw', () => {
  assert.deepEqual(m.voorbeeld('nl-21').regels.map(r => [r.pct, r.commissieCenten, r.btwCenten]), [[15, 1500, 315], [5, 500, 105], [0, 0, 0]]);
});

test('onbekend wordt nooit een percentage of een btw-tarief', () => {
  assert.equal(m.pctVoor(null, 'betaald'), null);
  assert.equal(m.pctVoor('constructor', 'betaald'), null);
  assert.equal(m.koperVan('iets-nieuws'), null);
  assert.equal(m.bereken(10000, 15, null), null);
  assert.equal(m.bereken(10000, 15, 'nl-9'), null, 'alleen een behandeling voor een platformdienst');
});

test('zonder akkoord blijft het nul en komt er niets op de verkoop', async () => {
  const w = huis({ akkoord: false }), o = w.bestel({ customerTier: 'guest' });
  await w.rek.verrekenCommissie();
  assert.equal(o.verkoopcommissie, undefined);
  assert.equal(w.boek.length, 0);
});

test('verkopen van voor het akkoord houden de oude afspraak', async () => {
  const w = huis(), o = w.bestel({ customerTier: 'guest', at: new Date(T0 - 1000).toISOString() });
  await w.rek.verrekenCommissie();
  assert.equal(o.verkoopcommissie, undefined);
});

test('de zaak betaalt een keer, ook als de ronde vaker draait', async () => {
  const w = huis(), o = w.bestel({ customerTier: 'guest' });
  await w.rek.verrekenCommissie(); await w.rek.verrekenCommissie();
  assert.equal(o.verkoopcommissie.status, 'verrekend');
  assert.equal(w.boek.length, 1);
  assert.equal(w.saldo['rtg:commissie'], 605);
});

test('betaalde zaak met betaald lid: een zichtbare regel van nul en geen boeking', async () => {
  const w = huis(), o = w.bestel();
  await w.rek.verrekenCommissie();
  assert.deepEqual([o.verkoopcommissie.pct, o.verkoopcommissie.status, w.boek.length], [0, 'geen', 0]);
});

test('pas na betaling en levering', async () => {
  const w = huis(), a = w.bestel({ customerTier: 'guest', status: 'klaar' }), b = w.bestel({ customerTier: 'guest', paid: false });
  await w.rek.verrekenCommissie();
  assert.equal(w.boek.length, 0);
  a.status = 'opgehaald'; b.paid = true;
  await w.rek.verrekenCommissie();
  assert.equal(w.boek.length, 2);
});

test('fooi, servicekosten en voordeel van RTG veranderen de grondslag niet', () => {
  const w = huis(), o = w.bestel({ customerTier: 'guest', total: 124.03, fooi: 10, regieKorting: 20, puntenKorting: 5, servicekosten: { inBtw: 3.03 } });
  assert.equal(w.rek.beoordeelVerkoop('bestelling', o).grondslagCenten, 10000);
});

test('eten en drank rekenen elk met hun eigen btw', () => {
  const w = huis(), o = w.bestel({ customerTier: 'guest', items: [{ price: 109, qty: 1, tarief: 9 }, { price: 60.5, qty: 2, tarief: 21 }] });
  assert.equal(w.rek.beoordeelVerkoop('bestelling', o).grondslagCenten, 20000);
});

test('een overstap geldt alleen voor nieuwe verkopen', async () => {
  const w = huis({ pas: 'gratis' }), oud = w.bestel();
  w.klok += 60000; w.abo = { pas: 'business-lite', herkomst: 'vastgelegd', sinds: w.klok };
  const net = w.bestel(); w.klok += 240000;
  assert.equal(w.afspraak.peilAbonnement('Z'), true);
  w.klok += 60000; const nieuw = w.bestel();
  await w.rek.verrekenCommissie();
  assert.deepEqual([oud, net, nieuw].map(o => o.verkoopcommissie.pct), [15, 0, 0], 'de overstap telt vanaf het moment zelf');
});

test('een onbekende koper of btw-behandeling wordt een vraag en geen afschrijving', async () => {
  const w = huis({ land: 'ES' }), a = w.bestel({ customerTier: 'guest' }), b = w.bestel({ customerTier: 'guest', koperOnbekend: true });
  await w.rek.verrekenCommissie();
  assert.match(a.verkoopcommissie.reden, /btw op de dienst/);
  assert.match(b.verkoopcommissie.reden, /pas van de koper/);
  assert.equal(w.boek.length, 0);
  assert.equal(w.rek.commissieOpen().uitTeZoeken.length, 2);
  assert.equal(w.afspraak.zetAfspraakBtw('Z', 'eu-b2b-verlegd', 'kantoor').ok, true);
  await w.rek.verrekenCommissie();
  assert.deepEqual([a.verkoopcommissie.status, a.verkoopcommissie.inhoudingCenten, a.verkoopcommissie.btwCenten], ['verrekend', 500, 0]);
  assert.equal(b.verkoopcommissie.status, 'uit-te-zoeken', 'de koper is nog steeds onbekend');
  assert.equal(w.rek.beslisCommissie({ code: 'Z', ref: a.ref, besluit: 'gratis', door: 'K' }).status, 409);
  assert.equal(w.rek.beslisCommissie({ code: 'Z', ref: b.ref, besluit: 'betaald', door: 'K' }).stand, 'geen');
});

test('een zaak op de oude terugval kan niet aanvaarden, en een oude tekst ook niet', () => {
  const w = huis({ herkomst: 'voor-de-ladder' });
  assert.equal(w.akkoord.code, 'ABONNEMENT_ONBEKEND');
  const v = huis({ akkoord: false });
  assert.equal(v.afspraak.aanvaardAfspraak('Z', { versie: 'oud', land: 'NL', door: 'M' }).code, 'AFSPRAAK_VERSIE');
});

test('volledige terugbetaling geeft commissie en btw helemaal terug, een keer', async () => {
  const w = huis(), o = w.bestel({ customerTier: 'guest' });
  await w.rek.verrekenCommissie();
  Object.assign(o, { refunded: true, status: 'terugbetaald' });
  await w.rek.verrekenCommissie(); await w.rek.verrekenCommissie();
  assert.equal(w.saldo['rtg:commissie'], 0);
  assert.equal(w.boek.length, 2);
  assert.equal(o.verkoopcommissie.terug.inhoudingCenten, 605);
});

test('delen terugbetalen telt op tot precies het origineel', async () => {
  const w = huis({ pas: 'gratis' }), o = w.bestel({ customerTier: 'rtg', items: [{ price: 33.33, qty: 1 }], total: 33.33 });
  await w.rek.verrekenCommissie();
  const heel = o.verkoopcommissie.inhoudingCenten;
  o.refunded = true;
  for (const bedrag of [11.11, 22.22, 33.33]) { o.terugbetaling = { bedrag }; await w.rek.verrekenCommissie(); }
  assert.equal(o.verkoopcommissie.terug.inhoudingCenten, heel);
  assert.equal(w.saldo['rtg:commissie'], 0);
});

test('terugbetaald voor de inhouding: er wordt niets geboekt', async () => {
  const w = huis({ saldo: 0 }), o = w.bestel({ customerTier: 'guest' });
  await w.rek.verrekenCommissie();
  assert.equal(o.verkoopcommissie.status, 'open');
  assert.equal(w.rek.commissieOpen().open.centen, 605);
  o.refunded = true; await w.rek.verrekenCommissie();
  assert.equal(o.verkoopcommissie.status, 'vervallen');
  assert.equal(w.boek.length, 0);
});

test('een kwijtgeraakt antwoord leidt niet tot dubbel boeken en wordt bij terugbetaling hersteld', async () => {
  const w = huis(), o = w.bestel({ customerTier: 'guest' });
  w.stuk = true; await w.rek.verrekenCommissie();
  assert.equal(o.verkoopcommissie.status, 'open');
  w.stuk = false; o.refunded = true; await w.rek.verrekenCommissie();
  assert.equal(w.boek.length, 2);
  assert.equal(w.saldo['rtg:commissie'], 0);
});

test('deurverkoop en de eigen kassa vallen erbuiten', async () => {
  const w = huis();
  w.db.data.boekingen.push({ ref: 'D1', supplierCode: 'Z', customerKey: null, customerTier: null, deur: true, price: 121, paid: true, status: 'afgerond', at: new Date(T0).toISOString() });
  await w.rek.verrekenCommissie();
  assert.equal(w.db.data.boekingen[0].verkoopcommissie, undefined);
});

test('de maandafrekening telt inhouding en teruggave bij elkaar', async () => {
  const w = huis(), o = w.bestel({ customerTier: 'guest' }); w.bestel({ customerTier: 'guest' }); w.bestel();
  await w.rek.verrekenCommissie();
  assert.deepEqual([w.rek.commissieMaand('Z', '2026-11').totaalCenten, w.rek.commissieMaand('Z', '2026-11').aantal], [1210, 3]);
  o.refunded = true; w.klok = Date.parse('2026-12-02T10:00:00Z'); await w.rek.verrekenCommissie();
  assert.equal(w.rek.commissieMaand('Z', '2026-11').totaalCenten, 1210, 'een afgesloten maand verandert niet');
  assert.equal(w.rek.commissieMaand('Z', '2026-12').totaalCenten, -605);
});

test('het ledenvoordeel is korting van de zaak: de commissie telt alleen wat het lid betaalde', async () => {
  const lv = require('../server/kern/ledenvoordeel'), zaak = { settings: { ledenvoordeelPct: 10 } };
  const prijs = lv.prijsVoorLid(zaak, 121);
  const w = huis(), o = w.bestel({ customerTier: 'guest', items: [{ price: prijs, qty: 1, tarief: 21 }], total: prijs, ...lv.merk(zaak, 121, prijs) });
  await w.rek.verrekenCommissie();
  assert.equal(o.ledenvoordeel.centen, 1210);
  assert.deepEqual([o.verkoopcommissie.verkoopCenten, o.verkoopcommissie.commissieCenten], [10890, 450], '5% over 90 euro zonder btw, niet over 100');
});

/* Eigenaarsbesluit 30 december 2026: koopt een medewerker voor zijn bedrijf, dan bepaalt het
   abonnement van dat bedrijf het koperdeel. Het kenmerk komt uit de echte regels van
   kern/aankoop; de verkoper en de grondslag veranderen niet. */
test('zakelijk: het abonnement van het bedrijf telt en niet de pas van de medewerker', async () => {
  const abonnement = { BEDRIJF: 'betaald', KLEIN: 'gratis', OUDE: null }, namen = Object.keys(abonnement);
  const regels = require('../server/kern/aankoop/regels')({ accounts: { listStaff: () => [] }, schoon: x => String(x || ''),
    beleid: { werktBij: (k, org) => (namen.includes(org) ? { id: 1, role: 'staff', supplier_code: org } : null), beleidVan: () => ({ inkoopVanaf: 0 }) },
    findSupplier: c => ({ code: c, name: c }), nu: () => new Date(T0).toISOString(), fout: (status, error) => ({ status, error }), besteed: () => 0,
    opRekening: () => ({ rekeningWeigering: () => null }), abonnementVan: c => abonnement[c] });
  const kenmerk = org => { const r = regels.voorstel('user-1', { org, reden: 'Teamlunch', centen: 12100, leverancier: 'Z' }); assert.ok(r.kenmerk, JSON.stringify(r)); return r.kenmerk; };
  const pct = (w, org, customerTier) => { const c = w.rek.beoordeelVerkoop('bestelling', w.bestel({ customerTier, zakelijk: org ? kenmerk(org) : undefined }));
    return [c.koper, c.pct, c.grondslagCenten]; };
  const betaald = huis(), gratis = huis({ pas: 'gratis' });
  assert.deepEqual(pct(betaald, 'BEDRIJF', 'guest'), ['betaald', 0, 10000], 'een gratis lid koopt voor een betaald bedrijf');
  assert.deepEqual(pct(betaald, 'KLEIN', 'lifestyle'), ['gratis', 5, 10000], 'een betaald lid koopt voor een gratis bedrijf');
  assert.deepEqual([pct(gratis, 'BEDRIJF', 'guest')[1], pct(gratis, 'KLEIN', 'rtg')[1]], [15, 15], 'een gratis verkoper blijft 15');
  assert.deepEqual([pct(betaald, null, 'guest')[1], pct(betaald, null, 'rtg')[1]], [5, 0], 'prive blijft de eigen pas gelden');
  // onbekend wordt niet gegokt, ook niet met de pas van de medewerker; een mens beslist
  const o = betaald.bestel({ customerTier: 'rtg', zakelijk: kenmerk('OUDE') });
  await betaald.rek.verrekenCommissie();
  assert.equal(o.verkoopcommissie.status, 'uit-te-zoeken');
  assert.match(o.verkoopcommissie.reden, /bedrijf dat kocht/);
  betaald.rek.beslisCommissie({ code: 'Z', ref: o.ref, besluit: 'gratis', door: 'Kantoor' });
  assert.equal(o.verkoopcommissie.pct, 5);
});

/* De voorwaarden beloven: betaalt de zaak de koper terug, dan komt de commissie naar
   verhouding terug. Het verschil van de ledenprijsgarantie is ook zo'n terugbetaling. */
test('een betaald prijsverschil geeft de commissie naar verhouding terug, een keer', async () => {
  const w = huis(), o = w.bestel({ customerTier: 'guest' });
  await w.rek.verrekenCommissie();
  o.prijsverschillen = [{ centen: 1210 }];                       // tien procent van 121 euro
  await w.rek.verrekenCommissie(); await w.rek.verrekenCommissie();
  assert.deepEqual([o.verkoopcommissie.terug.inhoudingCenten, w.saldo['rtg:commissie'], w.boek.length], [61, 544, 2]);
  Object.assign(o, { refunded: true, status: 'terugbetaald', terugbetaling: { bedrag: 121 } });
  await w.rek.verrekenCommissie();
  assert.deepEqual([o.verkoopcommissie.terug.inhoudingCenten, w.saldo['rtg:commissie']], [605, 0], 'daarna alles terug: precies het origineel');
});

test('stond het prijsverschil er al voor de inhouding, dan komt het in dezelfde ronde terug', async () => {
  const w = huis(), o = w.bestel({ customerTier: 'guest', prijsverschillen: [{ centen: 1210 }] });
  const r = await w.rek.verrekenCommissie();
  assert.deepEqual([r.gelukt, r.terug, w.saldo['rtg:commissie']], [1, 1, 544]);
  const arm = huis({ saldo: 0 }), p = arm.bestel({ customerTier: 'guest', prijsverschillen: [{ centen: 1210 }] });
  await arm.rek.verrekenCommissie();
  assert.deepEqual([p.verkoopcommissie.status, arm.boek.length], ['open', 0], 'niets ingehouden, dus niets terug en niet vervallen');
});

/* ---- hotelkamers en RTG Eten (PRIJZEN.md par. 9.3.8) ---- */
const KAMER = { ref: 'V1', supplierCode: 'Z', roomName: 'Suite', totaal: 121, status: 'uitgecheckt', koperPas: 'guest' };
const ETEN = { id: 'e1', status: 'betaald', koperPas: 'guest', fulfillment: { status: 'geleverd' }, fooiCenten: 500,
  regels: [{ naam: 'Ramen', centen: 12100, aantal: 1, station: 'keuken' }, { naam: 'Bezorgen', centen: 350, aantal: 1, bezorgkosten: true }] };
const metKamer = (w, extra) => { const v = { ...structuredClone(KAMER), at: new Date(w.klok).toISOString(), ...extra }; w.db.data.verblijven.push(v); return v; };
const metEten = (w, extra) => { const r = { ...structuredClone(ETEN), geopendAt: new Date(w.klok).toISOString(), ...extra }; w.rekeningen.push(r); return r; };

test('hotelkamer: commissie na het uitchecken, ook als de gast aan de balie betaalde', async () => {
  const w = huis({ pas: 'gratis' }), v = metKamer(w, { status: 'ingecheckt' }), weg = metKamer(w, { ref: 'V2', status: 'no-show' });
  await w.rek.verrekenCommissie();
  assert.equal(w.boek.length, 0);
  v.status = 'uitgecheckt';
  await w.rek.verrekenCommissie(); await w.rek.verrekenCommissie();
  assert.deepEqual([v.verkoopcommissie.pct, v.verkoopcommissie.commissieCenten, w.boek.length], [15, 1500, 1]);
  assert.equal(weg.verkoopcommissie, undefined);
});

test('RTG Eten: fooi en bezorgkosten tellen niet mee, en een correctie geeft naar verhouding terug', async () => {
  const w = huis(), r = metEten(w, { fulfillment: { status: 'onderweg' } });
  await w.rek.verrekenCommissie();
  assert.equal(w.boek.length, 0);
  r.fulfillment.status = 'geleverd';
  await w.rek.verrekenCommissie();
  assert.deepEqual([r.verkoopcommissie.grondslagCenten, r.verkoopcommissie.commissieCenten], [10000, 500]);
  r.regels.push({ naam: 'Sake', centen: 0, aantal: 1 }); r.kortingen = [{ centen: 6225 }]; // precies de helft
  await w.rek.verrekenCommissie(); await w.rek.verrekenCommissie();
  assert.equal(w.boek.length, 2);
  assert.equal(r.verkoopcommissie.terug.inhoudingCenten, 303);
  r.regels.forEach(x => { x.gecorrigeerd = { id: 'c' }; });
  await w.rek.verrekenCommissie();
  assert.equal(w.saldo['rtg:commissie'], 0, 'alles terug, op de cent');
});

test('op rekening van een bedrijf: pas na betaling van de factuur, met het abonnement van dat bedrijf', async () => {
  const w = huis(), z = { org: 'W', koperAbonnement: 'gratis', factuur: { id: 'f1' } };
  const v = metKamer(w, { koperPas: 'rtg', zakelijk: z });
  w.facturen.f1 = { id: 'f1', totaal: 121, betaald: false };
  await w.rek.verrekenCommissie();
  assert.equal(v.verkoopcommissie, undefined);
  w.facturen.f1.betaald = true;
  await w.rek.verrekenCommissie();
  assert.deepEqual([v.verkoopcommissie.koper, v.verkoopcommissie.pct, v.verkoopcommissie.status], ['gratis', 5, 'verrekend']);
  z.creditnotas = [{ centen: 12100 }];
  await w.rek.verrekenCommissie();
  assert.equal(w.saldo['rtg:commissie'], 0);
});

test('boekingen van voor deze regel tellen niet mee', async () => {
  const w = huis(), v = metKamer(w), r = metEten(w);
  delete v.koperPas; delete r.koperPas;
  await w.rek.verrekenCommissie();
  assert.deepEqual([v.verkoopcommissie, r.verkoopcommissie, w.boek.length], [undefined, undefined, 0]);
});

test('een deel gecorrigeerd terwijl er te weinig saldo was: daarna in, en het deel terug', async () => {
  const w = huis({ saldo: 0 }), r = metEten(w);
  await w.rek.verrekenCommissie();
  assert.equal(r.verkoopcommissie.status, 'open');
  r.kortingen = [{ centen: 6225 }]; w.saldo['partner:Z'] = 1e6;
  await w.rek.verrekenCommissie(); await w.rek.verrekenCommissie();
  assert.equal(r.verkoopcommissie.status, 'verrekend');
  assert.equal(w.saldo['rtg:commissie'], 605 - 303);
});

test('te weinig saldo voor een grote verkoop houdt een kleine niet tegen', async () => {
  const w = huis({ saldo: 700 }), groot = metKamer(w, { totaal: 1210 }), klein = metKamer(w, { ref: 'V2' });
  await w.rek.verrekenCommissie();
  assert.deepEqual([groot.verkoopcommissie.status, klein.verkoopcommissie.status], ['open', 'verrekend']);
});

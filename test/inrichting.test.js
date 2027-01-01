/* Een echte zaak begint leeg en vult zichzelf in (server/kern/inrichting.js).
   Er mag geen verzonnen boot, prijs, klant of collega in haar scherm staan, en
   met haar eigen gegevens moet het scherm gewoon werken.
   Draai los: node --test test/inrichting.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { SCHEMA } = require('../server/kern/inrichting');

const VLAGGEN = ['RTG_MAGNAAT_TEST', 'RTG_DEMO'];
const oud = Object.fromEntries(VLAGGEN.map(v => [v, process.env[v]]));
const demo = aan => { for (const v of VLAGGEN) delete process.env[v]; if (aan) process.env.RTG_MAGNAAT_TEST = '1'; };
test.after(() => { for (const v of VLAGGEN) if (oud[v] == null) delete process.env[v]; else process.env[v] = oud[v]; });

const EIGENAAR = { alpine: 'alpine', marina: 'marina', gebouw: 'gebouw', golf: 'golfclub', fitclub: 'fitclub', petcare: 'petcare',
  beauty: 'beauty', opvang: 'opvang', weddings: 'weddings', advies: 'advies', polis: 'polis' };
const CAPS = Object.keys(EIGENAAR);
function huis(data) {
  const suppliers = [];
  const db = { data: Object.assign({ suppliers }, data || {}), capsVan: s => s.caps };
  db.data.suppliers.push({ code: 'ECHT', name: 'De Echte Zaak', caps: CAPS });
  const st = { db, save() {}, crypto, schoon: (v, n) => String(v == null ? '' : v).trim().slice(0, n) };
  const k = {};
  for (const m of ['alpine', 'marina', 'gebouw', 'clubs', 'verzorging', 'planners']) Object.assign(k, require('../server/kern/' + m)(st));
  return { db, k, van: cap => k[EIGENAAR[cap]] };
}

test('werkvormvraag geeft alleen een boolean en herleest de actuele bevoegdheid', () => {
  const h = huis(), supplier = { code: 'ECHT' };
  let toegestaan = [], gelezen = 0;
  h.db.capsVan = actor => { assert.equal(actor, supplier); gelezen++; return toegestaan; };
  for (const cap of CAPS) {
    const vraag = h.van(cap).inrichting.magZaak;
    toegestaan = CAPS.filter(c => c !== cap);
    assert.equal(vraag(supplier), false, cap + ': andere werkvormen geven geen toegang');
    toegestaan = [cap];
    assert.equal(vraag(supplier), true, cap + ': eigen werkvorm geeft toegang');
    toegestaan = [];
    assert.equal(vraag(supplier), false, cap + ': intrekking werkt bij de volgende vraag');
  }
  assert.equal(gelezen, CAPS.length * 3);
  h.db.capsVan = () => ['alpine'];
  assert.equal(h.van('alpine').inrichting.magZaak(supplier), true, 'ook de regel zelf is laat gebonden');
});

test('alle zaakroutes bewaken hun eigen werkvorm zonder een database in hun context', () => {
  const h = huis(), routes = [], aangeroepen = [];
  const supplierAuth = () => {}, noop = () => {};
  const k = { app: { post: (pad, ...stappen) => routes.push({ pad, stappen }) },
    supplierAuth, auth: noop, liveCodename: noop, gegevensStop: noop,
    verzorgingLeden: {}, kinderopvangOuder: {} };
  for (const cap of CAPS) k[EIGENAAR[cap]] = new Proxy(h.van(cap), {
    get(bron, naam) {
      if (naam === 'inrichting') return bron.inrichting;
      return (...args) => { aangeroepen.push({ cap, naam, args }); return { ok: true }; };
    }
  });
  k.kinderopvangZaak = require('../server/opzet/zorgtoegang')({ opvang: () => k.opvang }).kinderopvangZaak;
  const grens = require('../server/opzet/domeingrens').maakVoor(k);
  for (const naam of ['alpine', 'marina', 'gebouw', 'clubs', 'planners', 'verzorging']) {
    const context = grens(naam);
    assert.equal(Reflect.ownKeys(context).includes('db'), false, naam + ': geen opslagrecht');
    require('../server/routes/' + naam)(context);
  }
  const zaakroutes = routes.filter(r => r.pad.startsWith('/api/supplier/'));
  assert.ok(zaakroutes.length > 60, 'alle handelingen, niet alleen de overzichtsroute');
  for (const { pad, stappen } of zaakroutes) {
    const cap = pad.split('/')[3], supplier = { code: 'ECHT', caps: [] };
    assert.equal(stappen[0], supplierAuth, pad + ': bestaande authenticatie blijft');
    const voer = caps => {
      supplier.caps = caps;
      const antwoord = { statusCode: 200, status(v) { this.statusCode = v; return this; }, json(v) { this.body = v; } };
      stappen.at(-1)({ supplier, body: {} }, antwoord);
      return antwoord;
    };
    const aantal = aangeroepen.length;
    assert.equal(voer(CAPS.filter(c => c !== cap)).statusCode, 403, pad);
    assert.equal(aangeroepen.length, aantal, pad + ': verboden handeling niet uitgevoerd');
    assert.equal(voer([cap]).statusCode, 200, pad);
    assert.equal(aangeroepen.length, aantal + 1, pad + ': precies eenmaal uitgevoerd');
    assert.equal(aangeroepen.at(-1).cap, cap, pad + ': juiste eigenaar');
    assert.equal(aangeroepen.at(-1).args[0], 'ECHT', pad + ': juiste zaak');
    assert.equal(voer([]).statusCode, 403, pad + ': intrekking');
    assert.equal(aangeroepen.length, aantal + 1, pad + ': na intrekking geen uitvoering');
  }
});
// alle teksten en getallen in een antwoord, zonder de vaste uitleg en keuzelijsten
function losse(o, uit = new Set(), pad = '') {
  if (o && typeof o === 'object') { for (const [s, v] of Object.entries(o)) if (!['regel', 'verwijzing', 'soorten', 'kpi'].includes(s)) losse(v, uit, s); }
  else if (typeof o === 'string' && o.length > 3) uit.add(o);
  return uit;
}

test('elke soort zaak kan zich inrichten, en begint leeg onder haar eigen naam', () => {
  assert.deepEqual(Object.keys(SCHEMA).sort(), [...CAPS, 'reservations'].sort());
  demo(true);
  const vol = huis(); const voorbeelden = {};
  for (const c of CAPS) voorbeelden[c] = losse(vol.van(c).overzicht('ECHT'));
  demo(false);
  const echt = huis();
  for (const c of CAPS) {
    const o = echt.van(c).overzicht('ECHT');
    assert.equal(o.naam, 'De Echte Zaak', c);
    const over = [...losse(o)].filter(x => voorbeelden[c].has(x) && !['gesloten'].includes(x));
    assert.deepEqual(over, [], c + ' toont nog een voorbeeld');
    assert.ok(voorbeelden[c].size > 1 || c === 'petcare', c + ' heeft in Magnaat Test wel voorbeelden');
    assert.ok(echt.van(c).inrichting.beeld('ECHT').mist.length > 0, c + ' zegt wat er nog ontbreekt');
  }
});

test('een zaak van voor de opschoning verliest de voorbeelden en houdt wat echt is', () => {
  demo(true);
  const h = huis();
  const haven = h.van('marina');
  haven.overzicht('ECHT');
  assert.equal(haven.passantMeld('ECHT', { naam: 'Blauwe Reiger', eigenaar: 'D. Kuipers', lengte: 7 }).ok, true);
  h.van('fitclub').lidMaak('ECHT', { naam: 'Echte Klant', soort: 'dag' });
  const wed = h.van('weddings');
  const dag = wed.eventMaak('ECHT', { klant: 'Echt paar', soort: 'bruiloft', datum: '2027-05-01', locatie: 'Finca Vella', gasten: 20 });
  assert.ok(dag.ok);
  demo(false);
  const na = haven.overzicht('ECHT');
  assert.deepEqual(na.ligplaatsen.map(p => p.boot.naam), ['Blauwe Reiger'], 'alleen de plaats met een echte boot blijft');
  assert.deepEqual([na.service, na.concierge], [[], []]);
  const fit = h.van('fitclub').overzicht('ECHT');
  assert.deepEqual(fit.leden.map(l => l.naam), ['Echte Klant']);
  assert.deepEqual(Object.values(fit.lidSoorten), [null, null, null], 'de voorbeeldprijzen zijn weg');
  assert.deepEqual(wed.overzicht('ECHT').events.map(e => e.klant), ['Echt paar']);
  haven.inrichting.rijZet('ECHT', 'ligplaatsen', null, { nr: 'L01', lengteMax: 12, dagprijs: 65 });
  assert.ok(haven.overzicht('ECHT').ligplaatsen.some(p => p.id === 'L01'), 'opschonen gebeurt een keer; eigen invoer blijft');
});

test('na het inrichten werkt het scherm op de eigen gegevens', () => {
  demo(false);
  const h = huis(), i = c => h.van(c).inrichting, rij = (c, l, w) => { const r = i(c).rijZet('ECHT', l, null, w); assert.equal(r.ok, true, r.error); return r; };
  // zonder prijs verkoopt niemand iets voor nul euro
  assert.equal(h.van('alpine').pasMaak('ECHT', { naam: 'Jo', dagen: 2 }).status, 409);
  assert.equal(h.van('golf').teeBoek('ECHT', { naam: 'Jo', datum: '2027-05-01', tijd: '09:00', spelers: 2 }).status, 409);
  assert.equal(h.van('fitclub').lidMaak('ECHT', { naam: 'Jo', soort: 'maand' }).status, 409);
  assert.equal(h.van('petcare').checkIn('ECHT', { naam: 'Rex', baasje: 'Jo', dier: 'hond', tot: '2027-05-01' }).status, 409);
  assert.equal(h.van('gebouw').meldingMaak('ECHT', { tekst: 'Lamp stuk', verdieping: 1 }).status, 409);

  assert.equal(i('alpine').basisZet('ECHT', { hoogte: '1200 m', dagpas: '41,50' }).ok, true);
  assert.equal(h.van('alpine').pasMaak('ECHT', { naam: 'Jo', dagen: 2 }).pas.prijs, 83);
  rij('alpine', 'pistes', { naam: 'Noordwand', kleur: 'zwart' });
  const piste = h.van('alpine').overzicht('ECHT').pistes[0];
  assert.equal(piste.status, 'dicht', 'een nieuwe piste is dicht tot iemand hem opent');
  assert.match(h.van('alpine').pisteZet('ECHT', piste.id, 'open').error, /lawineniveau/);
  h.van('alpine').lawineZet('ECHT', 2);
  assert.equal(h.van('alpine').pisteZet('ECHT', piste.id, 'open').ok, true);

  assert.equal(i('golf').basisZet('ECHT', { holes: 9, par: 34, greenfee: 40 }).ok, true);
  assert.equal(h.van('golf').overzicht('ECHT').baanStatus, 'gesloten');
  h.van('golf').baanZet('ECHT', 'open');
  assert.equal(h.van('golf').teeBoek('ECHT', { naam: 'Jo', datum: '2027-05-01', tijd: '09:00', spelers: 2 }).teetime.prijs, 80);

  assert.equal(i('fitclub').basisZet('ECHT', { 'lidSoorten.dag': 10, 'lidSoorten.maand': 30, 'lidSoorten.jaar': 300 }).ok, true, 'de baanprijs mag leeg blijven');
  assert.equal(h.van('fitclub').lidMaak('ECHT', { naam: 'Jo', soort: 'maand' }).prijs, 30);
  rij('fitclub', 'banen', { naam: 'Baan 1' });
  const baan = h.van('fitclub').overzicht('ECHT').banen[0].id;
  assert.match(h.van('fitclub').baanBoek('ECHT', { baanId: baan, naam: 'Jo', datum: '2027-05-01', van: '10:00', tot: '11:00' }).error, /baanprijs/);

  i('petcare').basisZet('ECHT', { hokken: 1 });
  assert.equal(h.van('petcare').checkIn('ECHT', { naam: 'Rex', baasje: 'Jo', dier: 'hond', tot: '2027-05-01' }).ok, true);
  i('gebouw').basisZet('ECHT', { vloeren: 4 });
  rij('gebouw', 'huurders', { naam: 'Bakker', verdiepingen: '2, 3' });
  assert.deepEqual(h.van('gebouw').overzicht('ECHT').huurders[0].verdiepingen, [2, 3]);
  assert.equal(h.van('gebouw').meldingMaak('ECHT', { tekst: 'Lamp stuk', verdieping: 1 }).ok, true);
  rij('weddings', 'locaties', { naam: 'De Schuur' });
  assert.equal(h.van('weddings').eventMaak('ECHT', { klant: 'Paar', soort: 'bruiloft', datum: '2027-05-01', locatie: 'De Schuur', gasten: 20 }).ok, true);
  rij('opvang', 'groepen', { naam: 'Beren', capaciteit: 2 }); rij('opvang', 'nannies', { naam: 'An', gescreend: 'nee' });
  assert.equal(h.van('opvang').overzicht('ECHT').nannies[0].gescreend, false, 'niemand is vanzelf gescreend');
  rij('advies', 'adviseurs', { naam: 'Mr. Echt', vak: 'notaris', uurtarief: 200 });
  rij('polis', 'producten', { naam: 'Reisadvies', indicatie: 'op aanvraag' });
  assert.deepEqual(i('polis').beeld('ECHT').mist, []);
});

test('een restaurant krijgt geen keuken, prijsklasse of gratis cava van ons', () => {
  demo(true);
  const zaak = { code: 'RESTO', name: 'Bij Jo', caps: ['reservations'], tables: [{ id: 't1', name: 'Raam', seats: 2 }] };
  const db = { data: { suppliers: [zaak], reserveringen: [] }, capsVan: s => s.caps };
  const { foodcourt } = require('../server/kern/foodcourt').maakFoodcourt({ db, save() {}, crypto });
  foodcourt.overzicht();
  assert.ok(zaak.foodcourt.keuken, 'in Magnaat Test is er een voorbeeld');
  demo(false);
  const leeg = foodcourt.overzicht().restaurants[0];
  assert.deepEqual([leeg.keuken, leeg.prijs, leeg.deal], ['Restaurant', null, null]);
  foodcourt.inrichting.basisZet('RESTO', { keuken: 'Fries', prijs: '€€', tagline: '', deal: '' });
  const eigen = foodcourt.overzicht().restaurants[0];
  assert.deepEqual([eigen.keuken, eigen.prijs, eigen.deal], ['Fries', '€€', null]);
});

test('een vervoerder, hotel en Shared Assets beginnen zonder verzonnen bezit', () => {
  const zet = s => { const db = { data: { supplierTypes: { restaurant: { caps: ['menu'] } }, suppliers: [s] }, capsVan: () => (s.type === 'taxi' ? ['rides'] : []) };
    require('../server/kern/supplierdefaults')({ db, ledenPrijs: x => x })(s); return s; };
  demo(true);
  const taxi = zet({ type: 'taxi', code: 'T' });
  assert.equal(taxi.fleet.length, 2);
  demo(false);
  zet(taxi);
  assert.deepEqual([taxi.fleet, taxi.settings.tarief], [[], undefined], 'de voorbeeldvloot en het voorbeeldtarief gaan weg');
  const eigen = zet({ type: 'taxi', code: 'E', fleet: [{ id: 'v9', name: 'Volvo', plate: 'A-1' }], settings: { tarief: { start: 3, perKm: 2, minimum: 5 } } });
  assert.deepEqual([eigen.fleet.length, eigen.settings.tarief.start], [1, 3], 'wat van de zaak zelf is blijft');
  assert.deepEqual(zet({ type: 'hotel', code: 'H' }).minibar, []);
  assert.deepEqual(zet({ type: 'restaurant', code: 'R' }).tables, []);
  const db = { data: {} };
  const assets = require('../server/kern/assets')({ db, save() {}, crypto, schoon: String, notify() {}, pay: {}, betaalWaarheid: { registreerAfhandeling() {} } });
  demo(true); assert.equal(assets.assetsOverzicht().assets.length, 3);
  db.data.assetTickets.push({ assetId: 'sa-villa', key: 'x', jaar: 2026, tot: '2036-01-01' });
  demo(false); assert.deepEqual(assets.assetsOverzicht().assets.map(a => a.id), ['sa-villa'], 'alleen waar iemand een ticket op heeft blijft tot dat is afgewikkeld');
});

test('de Ghost Driver noemt buiten Magnaat Test geen kansen, vertraging of weer', () => {
  demo(false);
  const zaak = { code: 'T', city: 'Delft', name: 'Taxi', loc: { lat: 52, lng: 4.3, label: 'Markt' }, fleet: [] };
  const db = { data: { suppliers: [zaak], rides: [{ supplierCode: 'T', plannedFor: new Date(Date.now() + 3600000).toISOString(), status: 'aangevraagd' }] }, capsVan: () => ['rides'] };
  const r = require('../server/kern/ghost').maakGhost({ db, boekingenVanZaak: () => [] }).ghostSimuleer(zaak);
  assert.deepEqual([r.feiten, r.gepland, r.momenten, r.uurbeeld, r.waarschuwingen], [true, 1, [], [], []]);
  assert.doesNotMatch(JSON.stringify(r), /kans|regen|route B/);
});

test('een lid ziet pas tijden bij een salon die haar openingstijden invulde', () => {
  demo(false);
  const h = huis(), i = h.van('beauty').inrichting;
  const zie = () => h.k.verzorgingLeden;
  i.rijZet('ECHT', 'stoelen', null, { naam: 'Stoel 1', soort: 'kapper' });
  i.rijZet('ECHT', 'behandelingen', null, { naam: 'Knippen', soort: 'kapper', duurMin: 30, prijs: 25 });
  const morgen = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const salon = () => zie().overzicht('Lid', morgen).aanbieders[0];
  assert.deepEqual([salon().naam, salon().opening, salon().behandelingen[0].tijden], ['De Echte Zaak', null, []]);
  assert.match(i.basisZet('ECHT', { 'opening.van': '17:00', 'opening.tot': '09:00' }).error, /sluitingstijd/);
  assert.equal(i.basisZet('ECHT', { 'opening.van': '10:00', 'opening.tot': '11:00' }).ok, true);
  assert.deepEqual(salon().behandelingen[0].tijden, ['10:00', '10:30']);
});

test('wijzigen en weghalen: verkeerde invoer en wat in gebruik is blijven staan', () => {
  demo(false);
  const h = huis(), i = h.van('marina').inrichting;
  const zet = (w, id) => i.rijZet('ECHT', 'ligplaatsen', id, w);
  assert.equal(zet({ nr: 'A1', lengteMax: 10, dagprijs: 20 }).ok, true);
  assert.equal(zet({ nr: 'a1', lengteMax: 10, dagprijs: 20 }).status, 409, 'hetzelfde nummer kan niet twee keer');
  assert.match(zet({ nr: 'A2', lengteMax: 'lang', dagprijs: 20 }).error, /getal/);
  assert.match(zet({ nr: '<b>1', lengteMax: 10, dagprijs: 20 }).error, /letters/);
  assert.match(zet({ nr: '', lengteMax: 1, dagprijs: 1 }).error, /nummer/);
  assert.equal(zet({ nr: 'A2', lengteMax: 12, dagprijs: 30 }, 'A1').ok, true, 'een lege plaats mag een ander nummer krijgen');
  h.van('marina').passantMeld('ECHT', { naam: 'Zee', eigenaar: 'Jo', lengte: 5 });
  assert.equal(zet({ nr: 'A3', lengteMax: 12, dagprijs: 30 }, 'A2').status, 409);
  assert.equal(i.rijWeg('ECHT', 'ligplaatsen', 'A2').status, 409, 'er ligt een boot');
  h.van('marina').vertrek('ECHT', 'A2');
  assert.equal(i.rijWeg('ECHT', 'ligplaatsen', 'A2').ok, true);
  assert.equal(i.rijWeg('ECHT', 'ligplaatsen', 'A2').status, 404);
  assert.equal(i.rijZet('ECHT', '__proto__', null, {}).status, 404);
  assert.equal(i.rijWeg('ECHT', 'service', 'x').status, 404, 'alleen wat bij de inrichting hoort');
  // een vaste ligger blijft tot de haven hem opzegt
  assert.equal(zet({ nr: 'V1', lengteMax: 12, dagprijs: 30 }).ok, true);
  assert.deepEqual(h.van('marina').passantMeld('ECHT', { naam: 'Vast', eigenaar: 'Jo', lengte: 5, vast: true }).ligplaats.boot.tot, null);
  assert.equal(h.van('marina').vertrek('ECHT', 'V1').status, 409);
  assert.equal(h.van('marina').vertrek('ECHT', 'V1', true).ligplaats.vast, false);
  // dezelfde oproep twee keer laat dezelfde stand achter
  const stand = () => JSON.stringify(h.db.data);
  for (const fn of [() => zet({ nr: 'V1', lengteMax: 14, dagprijs: 30 }, 'V1'), () => zet({ nr: 'V2', lengteMax: 14, dagprijs: 30 }),
    () => h.van('golf').inrichting.basisZet('ECHT', { holes: 9, par: 34, greenfee: 40 }), () => i.rijWeg('ECHT', 'ligplaatsen', 'V2')]) {
    assert.equal(fn().ok, true); const na = stand(); fn(); assert.equal(stand(), na);
  }
  const g = h.van('opvang').inrichting;
  g.rijZet('ECHT', 'groepen', null, { naam: 'Beren', capaciteit: 3 });
  const id = g.beeld('ECHT').lijsten[0].rijen[0].id;
  for (const voornaam of ['An', 'Bo']) h.van('opvang').kindMeld('ECHT', { groepId: id, voornaam, ouder: 'Jo' });
  assert.match(g.rijZet('ECHT', 'groepen', id, { naam: 'Beren', capaciteit: 1 }).error, /al 2 mensen/);
});

/* DE LAATSTE PLEK GAAT NAAR EEN KLANT, ook als twee klanten hem op hetzelfde moment nemen (server/db/hoogstens.js).

   Een tafel, een baan, een afspraak: het domein telt wat er bezet is en zet er een bij. Op PostgreSQL werken twee
   verzoeken die elkaar kruisen elk op hun eigen kopie. Allebei zagen ze die ene vrije plek, en daarna voegde de opslag
   hun twee rijen netjes samen. Wie telt, zegt er daarom bij hoeveel er hoogstens mogen staan, en de opslag telt dat na op
   het moment van vastleggen.

   Dit draait de ECHTE domeinfuncties op een echte HTTP-server met de echte opslaglaag; alleen de databaseverbinding is
   nagespeeld (./lib/verzoekdeur.js). Elk geval stelt twee vragen op hetzelfde moment. De tweede hoort het antwoord te
   krijgen dat het domein ook geeft als hij een tel later komt, in de woorden van het domein, en geen "laad opnieuw". */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { opzet, save, state, context, duurt } = require('./lib/verzoekdeur');
const herkans = require('../server/db/herkans');
const hoogstens = require('../server/db/hoogstens');
const { nuVast } = require('../server/db/blijvend');

const { db } = state;
const stil = () => {};
const schoon = (v, n) => String(v == null ? '' : v).slice(0, n);
const dag = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const zaakVan = code => (db.data.suppliers || []).find(s => s.code === code);
const deps = { db, save, crypto, schoon, notify: stil, notifySupplier: stil, sseToCustomer: stil, sseToSupplier: stil,
  sseToOffice: stil, findSupplier: zaakVan, id: () => crypto.randomBytes(6).toString('hex'), nu: () => new Date().toISOString(), vandaag: () => dag(0) };
// wat een module verder nog vraagt en hier niet meedoet
const metRest = eigen => new Proxy(eigen, { get: (t, k) => (k in t ? t[k] : stil) });

/* `doe(vraag, stap)` beantwoordt `/api/boek`; `routes` hangt een echte routemodule op. `samen` stelt de vragen tegelijk. */
async function wereld(t, basis, doe, { kans = true, routes = stil } = {}) {
  const w = await opzet(t, basis, (app, stap) => {
    app.use((req, res, door) => { req.session = { key: req.body.wie, tier: 'rtg', account: { codename: req.body.wie } }; door(); });
    if (kans) app.use(herkans.terugpunt);
    app.post('/api/boek', async (req, res) => { const uit = (await doe(req.body, stap)) || {}; await duurt(5); res.status(uit.status || 200).json(uit); });
    routes(app);
  });
  w.motor.traag = 10;
  w.samen = (...vragen) => Promise.all(vragen.map(v => w.post(v.pad || '/api/boek', v)));
  return w;
}
const standen = uit => uit.map(r => r.status).sort();
const nee = uit => uit.filter(r => r.status !== 200).map(r => r.body.error);

/* Elk geval: `basis(n)` is een wereld met plek voor n, `vraag(wie)` een vraag om die plek, `vol` wat het domein zegt als hij
   weg is, `wie(w)` wie er volgens de DATABASE een plek heeft. `dubbel`: wat dezelfde persoon hoort bij een tweede keer. */
const restaurant = n => ({ code: 'KLEIN', name: 'Klein', type: 'restaurant', settings: {}, tables: [{ name: 'Raam', seats: 2 * n, status: 'vrij' }] });
const tafels = () => require('../server/kern/ervaring/tafels')(deps);
const beoordeling = () => require('../server/kern/ervaring/leden/waardering')({ ...deps, rond: x => x,
  orderMetRef: ref => ({ ref, customerKey: ref.slice(0, 1), supplierCode: 'KLEIN', supplierName: 'Klein', status: 'bezorgd' }) });
const periode = { van: dag(3), tot: dag(5) };

/* `eigen`: deze zaak is al ingericht. Zonder dat haalt server/kern/inrichting.js rijen met de vaste nummers van het voorbeeld weg. */
const GEVALLEN = {
  'een tafel': {
    basis: n => ({ reserveringen: [], suppliers: [restaurant(n)] }),
    doe: v => tafels().reserveerTafel({ key: v.wie }, v.wie, v),
    vraag: wie => ({ wie, supplierCode: 'KLEIN', datum: dag(3), tijd: '21:00', personen: 2 }),
    vol: 'Dit tijdstip is inmiddels vol. Kies een andere tijd.', dubbel: 'U heeft hier al een reservering voor dit moment.',
    wie: w => w.bewaard('reserveringen').map(r => r.customerKey)
  },
  'een zorgafspraak': {
    basis: () => ({ careBoekingen: [], careIntake: [], careAanbieders: [{ id: 'a', naam: 'Spa', soort: 'spa', behandelaars: [{ id: 'p', naam: 'Nadia' }],
      behandelingen: [{ id: 'm', naam: 'Massage', soort: 'wellness', duurMin: 60, prijs: 95, behandelaarId: 'p', tijden: ['10:00'] }] }] }),
    doe: v => require('../server/kern/care')({ ...deps, zorgVoor: () => null, zorgMee: () => null }).careBoek({ key: v.wie, tier: 'rtg' }, v.wie, v),
    vraag: wie => ({ wie, aanbiederId: 'a', behandelingId: 'm', datum: dag(3), tijd: '10:00' }),
    vol: 'Dat tijdslot is al bezet. Kies een ander moment.',
    wie: w => w.bewaard('careBoekingen').map(b => b.key)
  },
  'een afspraak op het gemeentehuis': {
    basis: n => ({ _gemeenteSeed: true, supplierTypes: {}, gemeenteMeldingen: [], gemeenteAfspraken: [], gemeenteVergunningen: [], gemeenteAanslagen: [], gemeenteBekend: [],
      suppliers: [{ code: 'STAD', name: 'Stad', type: 'gemeente', gemeente: { balie: { open: true, capaciteitPerSlot: n } } }] }),
    doe: v => require('../server/kern/gemeente').maakGemeente(deps).gemeente.afspraakMaak({ key: v.wie }, v.wie, v),
    vraag: wie => ({ wie, soort: 'paspoort', datum: dag(3), tijd: '10:00' }),
    vol: 'Dit tijdslot is vol. Kies een ander tijdstip.', dubbel: 'Je hebt al een afspraak voor Paspoort openstaan.',
    wie: w => w.bewaard('gemeenteAfspraken').map(a => a.key)
  },
  'een hok in het dierenpension': {
    basis: n => ({ petcare: { DIER: { eigen: true, naam: 'Pension', hokken: n + 1, gasten: [{ id: 'd1', naam: 'Bruno', baasje: 'Vermeer', hok: 1, notities: [] }], rondes: [], trim: [] },
      ANDER: { naam: 'Ander', hokken: 9, gasten: [2, 3].map(hok => ({ id: 'a' + hok, naam: 'Mimi', baasje: 'Sol', hok, notities: [] })), rondes: [], trim: [] } } }),
    doe: v => require('../server/kern/verzorging/petcare')(deps).petcare.checkIn('DIER', v),
    vraag: wie => ({ wie, naam: 'Hond van ' + wie, baasje: wie, dier: 'hond' }),
    vol: 'Het pension zit vol; alle 2 hokken zijn bezet.',
    wie: w => w.bewaard('petcare').DIER.gasten.slice(1).map(g => g.baasje)
  },
  'de trimtafel': {
    basis: () => ({ petcare: { DIER: { eigen: true, naam: 'Pension', hokken: 2, gasten: [], rondes: [], trim: [] },
      ANDER: { naam: 'Ander', hokken: 2, gasten: [], rondes: [], trim: [{ id: 't1', datum: dag(3), tijd: '10:00', status: 'gepland' }] } } }),
    doe: v => require('../server/kern/verzorging/petcare')(deps).petcare.trimBoek('DIER', v),
    vraag: wie => ({ wie, naam: 'Mimi', baasje: wie, datum: dag(3), tijd: '10:00' }),
    vol: 'De trimtafel is dan bezet (Mimi).',
    wie: w => w.bewaard('petcare').DIER.trim.map(x => x.baasje)
  },
  'een tennisbaan': {
    basis: () => ({ fitclub: { CLUB: { eigen: true, leden: [], lessen: [], checkins: [], pt: [], banen: [{ id: 'b1', naam: 'Baan 1' }], baanboekingen: [], baanUurprijs: 20 },
      ANDER: { baanboekingen: [{ id: 'x1', baanId: 'b1', datum: dag(3), van: '10:00', tot: '12:00' }] } } }),
    doe: v => require('../server/kern/clubs/fitclub')(deps).fitclub.baanBoek('CLUB', v),
    vraag: (wie, i) => ({ wie, naam: wie, baanId: 'b1', datum: dag(3), van: i ? '10:30' : '10:00', tot: i ? '11:30' : '11:00' }),
    vol: /^Baan 1 is dan al geboekt \(10:[03]0 tot 11:[03]0\)\.$/,
    wie: w => w.bewaard('fitclub').CLUB.baanboekingen.map(b => b.naam)
  },
  'een vergaderzaal': {
    basis: () => ({ gebouw: { TOREN: { eigen: true, zalen: [{ id: 'z1', naam: 'Zaal 1', uurprijs: 50 }], boekingen: [] },
      ANDER: { boekingen: [{ id: 'x1', zaalId: 'z1', datum: dag(3), van: '10:00', tot: '12:00' }] } } }),
    doe: v => require('../server/kern/gebouw')(deps).gebouw.zaalBoek('TOREN', v),
    vraag: (wie, i) => ({ wie, huurder: wie, zaalId: 'z1', datum: dag(3), van: i ? '10:30' : '10:00', tot: i ? '11:30' : '11:00' }),
    vol: /^Zaal 1 is dan al geboekt \(10:[03]0 tot 11:[03]0\)\.$/,
    wie: w => w.bewaard('gebouw').TOREN.boekingen.map(b => b.huurder)
  },
  /* Deze vier roepen `hoogstens` niet aan. Hun rijen dragen alleen een `ref`, en twee van die lijsten voegt de opslag nooit
     samen. Krijgen ze ooit een `id`, dan valt die bescherming weg, en dan zakt het hier. */
  'het laatste kaartje': {
    basis: n => ({ boekingen: [], suppliers: [{ code: 'MUSEUM', name: 'Museum', type: 'activiteit', caps: ['tickets'], activiteiten: [{ id: 'a1', name: 'Rondleiding', prijs: 10, capaciteit: n, tijden: ['10:00'] }] }] }),
    doe: v => {
      const echt = require('../server/db');
      const { ticketsVoorSlot } = require('../server/kern/leverancier/zaak')(metRest({ ...deps, boekingenVanZaak: echt.boekingenVanZaak }));
      return require('../server/kern/lidacties')(metRest({ ...deps, db: Object.assign(Object.create(db), { capsVan: () => ['tickets'] }), ticketsVoorSlot, zorgMee: () => null }))
        .koopTicketVoor({ key: v.wie, tier: 'rtg', account: { codename: v.wie } }, v);
    },
    vraag: wie => ({ wie, supplierCode: 'MUSEUM', activiteitId: 'a1', datum: dag(3), tijd: '10:00', personen: 1 }),
    vol: 'Dit tijdslot heeft nog 0 plek(ken). Kies een ander slot.',
    wie: w => w.bewaard('boekingen').map(b => b.customerKey)
  },
  'een kamer in het afdelingshotel': {
    basis: n => ({ afdHotelBoekingen: [], afdHotels: { hr: { kamer: 'hr', naam: 'HR Huis', open: true, kamers: [{ id: 'K1', soort: 'rustkamer', naam: 'Rustkamer', aantal: n }] } } }),
    doe: v => require('../server/kern/afdelingshotel')(deps).afdelingshotel.boek('hr', 'HR', v),
    vraag: wie => ({ wie, voor: wie, soort: 'rustkamer', ...periode }),
    vol: 'Dit kamertype is die nachten vol; kies een ander type of andere datums.',
    wie: w => w.bewaard('afdHotelBoekingen').map(b => b.voor)
  },
  'een huurauto': {
    basis: () => ({ boekingen: [], suppliers: [{ code: 'AUTO', name: 'Verhuur', type: 'verhuur', autos: [{ id: 'v1', name: 'Fiat', dagprijs: 50 }] }] }),
    routes: app => require('../server/routes/member/voertuigen/huur')(voertuigen(app)),
    vraag: wie => ({ wie, pad: '/api/huur/boek', supplierCode: 'AUTO', autoId: 'v1', ...periode }),
    vol: 'Fiat is in (een deel van) deze periode al verhuurd.',
    wie: w => w.bewaard('boekingen').map(b => b.customerKey)
  },
  'een boot': {
    basis: () => ({ boekingen: [], suppliers: [{ code: 'BOOT', name: 'Charter', type: 'charter', boten: [{ id: 'b1', naam: 'Zeemeeuw', dagprijs: 500 }] }] }),
    routes: app => require('../server/routes/member/voertuigen/charter')(voertuigen(app)),
    vraag: wie => ({ wie, pad: '/api/charter/boek', supplierCode: 'BOOT', bootId: 'b1', ...periode }),
    vol: 'Zeemeeuw is in (een deel van) deze periode al gecharterd.',
    wie: w => w.bewaard('boekingen').map(b => b.customerKey)
  }
};
function voertuigen(app) {
  const echt = require('../server/db');
  return metRest({ ...deps, app, auth: (req, res, door) => door(), express: require('../server/web'), leeftijdVan: () => 40, zorgMee: () => null,
    liveCodename: s => s.key, gegevensStop: () => false,
    transactiesLid: { boekingMetRef: echt.boekingMetRef, boekingenVanZaak: echt.boekingenVanZaak, boekingenVoegToe: echt.boekingenVoegToe } });
}

for (const [wat, g] of Object.entries(GEVALLEN)) {
  test(wat + ': nemen twee klanten hem tegelijk, dan krijgt een hem en hoort de ander waarom niet', async t => {
    const w = await wereld(t, g.basis(1), g.doe, g), voor = herkans.stand().gelukt;
    const uit = await w.samen(g.vraag('A', 0), g.vraag('B', 1));
    assert.deepEqual(standen(uit), [200, 409], JSON.stringify(uit.map(r => r.body)));
    if (g.vol instanceof RegExp) assert.match(nee(uit)[0], g.vol); else assert.deepEqual(nee(uit), [g.vol]);
    assert.equal(g.wie(w).length, 1, 'en in de database staat er een');
    assert.equal(herkans.stand().gelukt - voor, 1, 'ze kruisten elkaar echt');
  });
  if (JSON.stringify(g.basis(1)) !== JSON.stringify(g.basis(2))) test(wat + ': is er plek voor allebei, dan krijgen ze die ook allebei', async t => {
    const w = await wereld(t, g.basis(2), g.doe, g), uit = await w.samen(g.vraag('A', 0), g.vraag('B', 1));
    assert.deepEqual(standen(uit), [200, 200], JSON.stringify(uit.map(r => r.body)));
    assert.deepEqual(g.wie(w).sort(), ['A', 'B']);
  });
  if (g.dubbel) test(wat + ': een dubbele tik is er geen twee', async t => {
    const w = await wereld(t, g.basis(2), g.doe, g), uit = await w.samen(g.vraag('A', 0), g.vraag('A', 0));
    assert.deepEqual([standen(uit), nee(uit), g.wie(w)], [[200, 409], [g.dubbel], ['A']]);
  });
}

test('een tafel: twee klanten die niet dezelfde tijd willen, merken niets van elkaar', async t => {
  const g = GEVALLEN['een tafel'], w = await wereld(t, g.basis(1), g.doe), voor = herkans.stand().gegeven;
  assert.deepEqual(standen(await w.samen(g.vraag('A'), { ...g.vraag('B'), tijd: '19:00' })), [200, 200]);
  assert.equal(herkans.stand().gegeven - voor, 0, 'en niemand hoefde opnieuw');
});

// een tafel is twee uur bezet (server/kern/reservering/capaciteit.js): ook wie een half uur later komt, wil dezelfde stoelen
for (const [tijd, uit] of [['20:30', [200, 409]], ['22:30', [200, 409]], ['23:00', [200, 200]]]) test('een tafel: tegelijk om 21:00 en om ' + tijd, async t => {
  const g = GEVALLEN['een tafel'], w = await wereld(t, g.basis(1), g.doe);
  assert.deepEqual(standen(await w.samen(g.vraag('A'), { ...g.vraag('B'), tijd })), uit);
});
test('een tafel: raken twee gezelschappen elkaar niet, dan staan zij een derde niet samen in de weg', async t => {
  const g = GEVALLEN['een tafel'], w = await wereld(t, g.basis(2), g.doe);
  assert.deepEqual(standen(await w.samen({ ...g.vraag('A'), tijd: '18:00' }, { ...g.vraag('B'), tijd: '20:30' }, { ...g.vraag('C'), tijd: '19:15' })), [200, 200, 200]);
});

for (const eerst of ['de zaak', 'de klant']) test('een tafel: de zaak biedt een andere tijd aan terwijl een ander die tijd net boekt, en ' + eerst + ' is het eerst', async t => {
  const g = GEVALLEN['een tafel'], basis = g.basis(1);
  basis.reserveringen = [{ id: 'r1', supplierCode: 'KLEIN', customerKey: 'A', datum: dag(3), tijd: '20:00', personen: 2, status: 'aangevraagd' }];
  const zaak = () => require('../server/kern/ervaring/tafeluitzondering')({ ...deps, reserveringen: () => db.data.reserveringen });
  const w = await wereld(t, basis, v => (v.zaak ? zaak().tegenvoorstel(zaakVan('KLEIN'), { manager: true }, 'r1', { tijd: '21:00' }) : g.doe(v)));
  const vragen = [{ zaak: true }, g.vraag('B')], uit = await w.samen(...(eerst === 'de zaak' ? vragen : vragen.reverse()));
  assert.deepEqual(standen(uit), [200, 409], JSON.stringify(uit.map(r => r.body)));
  assert.ok(['Ook om 21:00 is het vol.', g.vol].includes(nee(uit)[0]), nee(uit)[0]);
  assert.equal(w.bewaard('reserveringen').filter(r => r.tijd === '21:00').reduce((n, r) => n + r.personen, 0), 2, 'om 21:00 zitten er twee, en geen vier');
});

test('een vrije tafel voor wie binnenloopt: twee medewerkers geven hem tegelijk weg, en een van beide lukt', async t => {
  const g = GEVALLEN['een tafel'], w = await wereld(t, g.basis(1), v => tafels().walkIn(zaakVan('KLEIN'), 'Raam', 2, v.wie));
  const uit = await w.samen({ wie: 'Kim' }, { wie: 'Sam' });
  assert.deepEqual([standen(uit), nee(uit), w.bewaard('reserveringen').length], [[200, 409], ['Tafel Raam is niet vrij (bezet).'], 1]);
});

/* Wie afrekent aan de kassa, laat een vrije tafel achter en een rij die nog op "aangekomen" staat. Die oude gasten tellen
   niet mee: de tafel is vrij, en gaat ook nu naar een gezelschap. */
test('een vrije tafel waar eerder al gasten zaten: ook die gaat naar een van beide', async t => {
  const g = GEVALLEN['een tafel'], basis = g.basis(1);
  basis.reserveringen = [{ id: 'oud', supplierCode: 'KLEIN', customerKey: null, walkIn: true, status: 'aangekomen', tafel: 'Raam', datum: dag(0), tijd: '12:00', personen: 2 },
    { id: 'gast', supplierCode: 'KLEIN', customerKey: 'A', status: 'aangekomen', tafel: 'Raam', datum: dag(0), tijd: '13:00', personen: 2 }];
  const w = await wereld(t, basis, v => tafels().walkIn(zaakVan('KLEIN'), 'Raam', 2, v.wie));
  const uit = await w.samen({ wie: 'Kim' }, { wie: 'Sam' });
  assert.deepEqual([standen(uit), nee(uit), w.bewaard('reserveringen').length], [[200, 409], ['Tafel Raam is niet vrij (bezet).'], 3]);
});

test('een vrije tafel: wie binnenloopt en wie gereserveerd had komen tegelijk, en de tafel gaat naar wie gereserveerd had', async t => {
  const g = GEVALLEN['een tafel'], basis = g.basis(1);
  basis.reserveringen = [{ id: 'r1', supplierCode: 'KLEIN', customerKey: 'A', status: 'bevestigd', tafel: 'Raam', datum: dag(0), tijd: '19:00', personen: 2 }];
  const w = await wereld(t, basis, v => (v.komt ? tafels().reserveringKomst(zaakVan('KLEIN'), 'r1', 'aangekomen') : tafels().walkIn(zaakVan('KLEIN'), 'Raam', 2, v.wie)));
  // de aankomst legt het eerst vast; wie binnenloopt telt dan na, en hoort dat de tafel bezet is
  const uit = await w.samen({ komt: true }, { wie: 'Sam' });
  assert.deepEqual([standen(uit), nee(uit), w.bewaard('reserveringen').map(r => r.status)], [[200, 409], ['Tafel Raam is niet vrij (bezet).'], ['aangekomen']]);
});

/* "Tel de rijen, en geef de volgende het volgende nummer." Twee facturen op hetzelfde moment telden dezelfde lijst, en de
   opslag voegde hun twee rijen daarna samen: twee facturen met een nummer. Hier met de echte domeinfuncties. */
const NUMMERS = {
  'de factuur van een Marktplaats-deal': {
    // de verkoper deelde zijn plek al; de koper doet dat nu, en dan staat de factuur klaar
    basis: () => ({ markt: { ads: [], geblokkeerd: {}, teller: 0, chats: Object.fromEntries(['c1', 'c2'].map(c => [c, { adId: 'ad-' + c, adTitel: 'Fiets',
      koper: { key: 'koper-' + c, naam: 'Koper' }, verkoper: { key: 'verkoper-' + c, naam: 'Verkoper' }, berichten: [],
      deal: { bedrag: 50, akkoord: { verkoper: 50 }, status: 'afgesproken', wacht: { rol: 'verkoper', lat: 52.1, lng: 5.1, at: Date.now() }, gedeeld: { verkoper: Date.now() },
        samen: false, factuur: null, betaald: false } }])) } }),
    doe: v => {
      const deal = require('../server/kern/markt/handel/deal')({ ...deps, store: () => db.data.markt, kijk: () => db.data.markt, pk: p => p.key,
        vind: () => null, haversine: () => 0, chatId: (ad, koper) => ad + '|' + koper, sein: stil, betaalWaarheid: null });
      const uit = deal.dealHier(v.chat, { key: 'koper-' + v.chat }, 52.1, 5.1, 50);
      return uit.error ? uit : { nummer: uit.chat.deal.factuur.nummer };
    },
    vragen: [{ wie: 'k1', chat: 'c1' }, { wie: 'k2', chat: 'c2' }], nummers: w => Object.values(w.bewaard('markt').chats).map(c => c.deal.factuur.nummer)
  },
  'een zaak in het stadsweefsel': {
    basis: () => ({ weefselZaken: [] }),
    doe: v => {
      const geo = { plaats: () => ({ binnenStad: true, gebiedId: 'g1', zone: { id: 'z1' } }), afstand: () => 5000, label: () => 'Centrum' };
      const obj = { zorgObjecten: stil, object: () => null, dichtstbij: () => null };
      const uit = require('../server/kern/stadsweefsel/zaken')({ ...deps, d: () => db.data, nu: () => Date.now(), geo, obj, stil })
        .waarneming({ kanaal: 'gemeente', categorie: v.categorie, lat: 52.1, lng: 5.1, tekst: 'Er ligt iets los op straat', melder: v.wie });
      return uit.error ? uit : { nummer: uit.zaak.ref };
    },
    vragen: [{ wie: 'A', categorie: 'wegdek' }, { wie: 'B', categorie: 'overlast' }], nummers: w => w.bewaard('weefselZaken').map(z => z.ref)
  }
};
for (const [naam, g] of Object.entries(NUMMERS)) test('een volgnummer komt een keer voor, ook als twee het tegelijk nemen: ' + naam, async t => {
  const w = await wereld(t, g.basis(), g.doe);
  const uit = await w.samen(...g.vragen);
  assert.deepEqual(standen(uit), [200, 200], JSON.stringify(uit.map(r => r.body)));
  const gegeven = uit.map(r => r.body.nummer), staat = g.nummers(w);
  assert.equal(new Set(gegeven).size, 2, 'elk een eigen nummer: ' + gegeven);
  assert.deepEqual([...staat].sort(), [...gegeven].sort(), 'en wat er staat is wat zij te horen kregen');
});

test('een volgnummer telt per school: hetzelfde nummer bij een andere school staat niemand in de weg', async t => {
  const volgnummer = require('../server/school/volgnummer');
  const w = await wereld(t, { foundation: { scholen: { S1: { code: 'S1', facturen: [] }, S2: { code: 'S2', facturen: [{ id: 'oud', nummer: 'F00001' }] } } } }, v => {
    const sch = db.data.foundation.scholen[v.school], nummer = 'F' + String(sch.facturen.length + 1).padStart(5, '0');
    sch.facturen.unshift({ id: v.wie, nummer });
    volgnummer(sch, 'facturen', 'nummer', nummer);
    save();
    return { nummer };
  });
  const uit = await w.samen({ wie: 'Kim', school: 'S1' }, { wie: 'Sam', school: 'S1' }, { wie: 'Bo', school: 'S2' });
  assert.deepEqual(uit.map(r => r.body.nummer).sort(), ['F00001', 'F00002', 'F00002'], JSON.stringify(uit.map(r => r.body)));
  const staat = code => w.bewaard('foundation').scholen[code].facturen.map(f => f.nummer).sort();
  assert.deepEqual([staat('S1'), staat('S2')], [['F00001', 'F00002'], ['F00001', 'F00002']]);
});

test('een zitplaats in de pendel: vol is wachtlijst, ook voor wie op hetzelfde moment boekt', async t => {
  const pendel = { id: 'pd1', werkgever: 'BEDRIJF', naam: 'Pendel', capaciteit: 1, dagen: [0, 1, 2, 3, 4, 5, 6], vensters: [{ van: '08:00', tot: '08:30', elkeMin: 30 }], reserveringen: [] };
  const boek = v => {
    const ctx = { ...deps, id: p => p + crypto.randomBytes(4).toString('hex'), codenaamVan: k => k, opslag: require('../server/kern/mobiliteit/opslag')({ db }), plekBepaal: stil, opdrachtMaak: stil, opdrachtMet: stil, modAan: () => ({ aan: true }) };
    return require('../server/kern/mobiliteit/pendel-rooster')({ ...ctx, ...require('../server/kern/mobiliteit/pendel')(ctx) }).pendelReserveer({ key: v.wie }, { id: 'pd1', vertrek: dag(3) + 'T08:00' });
  };
  const w = await wereld(t, { mobPendels: [pendel] }, boek);
  const zit = () => w.bewaard('mobPendels')[0].reserveringen.map(r => r.wachtlijst).sort();
  const uit = await w.samen({ wie: 'A' }, { wie: 'B' });
  assert.deepEqual([standen(uit), uit.map(r => r.body.wachtlijst).sort(), zit()], [[200, 200], [false, true], [false, true]]);
  const nog = await w.samen({ wie: 'C' }, { wie: 'C' });
  assert.deepEqual([standen(nog), nee(nog), zit().length], [[200, 409], ['U heeft al een plaats op dit vertrek.'], 3]);
});

test('een hotelkamer: bevestigt de balie twee aanvragen tegelijk, dan krijgt een gast de kamer', async t => {
  const aanvraag = (id, van, tot) => ({ id, ref: id, supplierCode: 'HOTEL', supplierName: 'Hotel', roomId: 'k1', roomName: 'Suite', customerKey: id, codenaam: id, aankomst: dag(van), vertrek: dag(tot), status: 'aangevraagd' });
  const w = await wereld(t, { suppliers: [{ code: 'HOTEL', name: 'Hotel', type: 'hotel', rooms: [{ id: 'k1', name: 'Suite', available: true }] }], posSales: {},
    verblijven: [aanvraag('A', 3, 6), aanvraag('B', 5, 8), aanvraag('C', 8, 9)] },
  v => require('../server/kern/verblijf')(deps).verblijfBeslis(zaakVan('HOTEL'), v.wie, 'bevestig'));
  const uit = await w.samen({ wie: 'A' }, { wie: 'B' });
  assert.deepEqual([standen(uit), nee(uit)], [[200, 409], ['Suite is inmiddels bezet in die periode.']]);
  assert.equal(w.bewaard('verblijven').filter(v => v.status === 'bevestigd').length, 1);
  assert.equal((await w.post('/api/boek', { wie: 'C' })).status, 200, 'wie daarna komt logeren kan gewoon');
});

test('een beoordeling: een dubbele tik telt een keer, en twee klanten met evenveel sterren tellen allebei', async t => {
  const doe = v => beoordeling().plaatsReview({ key: v.wie }, v.wie, { soort: 'order', ref: v.wie + '-1', score: 5 });
  const w = await wereld(t, { reviews: [], reviewStats: {}, suppliers: [restaurant(1)] }, doe);
  const uit = await w.samen({ wie: 'A' }, { wie: 'A' });
  assert.deepEqual([standen(uit), nee(uit), w.bewaard('reviewStats')], [[200, 409], ['U heeft deze dienst al beoordeeld.'], { KLEIN: { som: 5, aantal: 1 } }]);
  assert.deepEqual(standen(await w.samen({ wie: 'B' }, { wie: 'C' })), [200, 200]);
  assert.deepEqual([w.bewaard('reviews').length, w.bewaard('reviewStats')], [3, { KLEIN: { som: 15, aantal: 3 } }]);
  const vers = await wereld(t, { reviews: [], reviewStats: {}, suppliers: [restaurant(1)] }, doe);
  assert.deepEqual(standen(await vers.samen({ wie: 'B' }, { wie: 'C' })), [200, 200]);
  assert.deepEqual(vers.bewaard('reviewStats'), { KLEIN: { som: 10, aantal: 2 } }, 'ook de eerste twee sterren die een zaak ooit krijgt');
});

test('een bezorgde maaltijd: een dubbele tik op de sterren telt een keer', async t => {
  const rek = { id: 'rek1', deelnemers: [{ handle: 'A' }], regels: [], status: 'betaald', bezorging: { status: 'bezorgd' } };
  const w = await wereld(t, { reviews: [], reviewStats: {}, suppliers: [restaurant(1)] }, stil, { routes: app => {
    const orders = require('../server/kern/eten/orderbeeld'), echt = orders.projecteerRekening;
    orders.projecteerRekening = () => ({ id: 'rek1', statussen: { fulfillment: 'geleverd' } });
    t.after(() => { orders.projecteerRekening = echt; });
    require('../server/routes/gast/eten')(metRest({ ...deps, app, auth: (req, res, door) => door(), horeca: { Hlees: () => ({ rekeningen: { rek1: rek } }) },
      naad: { handleVanReq: r => r.session.key, isVan: () => true } }));
  } });
  const uit = await w.samen(...[1, 2].map(() => ({ wie: 'A', pad: '/api/gast/eten/beoordeel', zaak: 'KLEIN', rekeningId: 'rek1', score: 4 })));
  assert.deepEqual([standen(uit), nee(uit), w.bewaard('reviewStats')], [[200, 409], ['Je hebt deze bestelling al beoordeeld.'], { KLEIN: { som: 4, aantal: 1 } }]);
});

/* ---- de regel zelf, los van een domein ---- */
const bezet = r => r.slot === 'x';
const neem = v => {
  const lijst = db.data.plekken;
  if (lijst.filter(bezet).length >= v.max) return { status: 409, error: 'vol' };
  lijst.push({ id: v.wie, slot: 'x' }); hoogstens('plekken', bezet, v.max); save();
  return { ok: true };
};

test('ook zonder tweede kans komt er niemand bij: de ander leest dat hij opnieuw moet laden', async t => {
  const w = await wereld(t, { plekken: [] }, neem, { kans: false });
  const uit = await w.samen({ wie: 'A', max: 1 }, { wie: 'B', max: 1 });
  assert.deepEqual([standen(uit), uit.find(r => r.status === 409).body.reden, w.bewaard('plekken').length], [[200, 409], 'opslag-botsing', 1]);
});

test('tien klanten voor drie plekken: precies drie krijgen er een', async t => {
  const w = await wereld(t, { plekken: [] }, neem);
  const uit = await w.samen(...Array.from({ length: 10 }, (_, i) => ({ wie: 'k' + i, max: 3 })));
  assert.equal(w.bewaard('plekken').length, 3);
  assert.equal(uit.filter(r => r.status === 200).length, 3);
  assert.ok(uit.every(r => r.status === 200 || r.body.error === 'vol'), JSON.stringify(uit.map(r => r.body)));
});

test('gaat het domein zelf over de grens, dan is dat een besluit en geen botsing', async t => {
  const w = await wereld(t, { plekken: [{ id: 'oud', slot: 'x' }] }, v => {
    db.data.plekken.push({ id: v.wie, slot: v.slot }); if (v.slot === 'x') hoogstens('plekken', bezet, 1); save(); return { ok: true };
  }, { kans: false });
  assert.deepEqual(standen(await w.samen({ wie: 'baas', slot: 'x' }, { wie: 'ander', slot: 'y' })), [200, 200]);
  assert.equal(w.bewaard('plekken').length, 3);
});

test('eerst de plek vastleggen en dan het geld: de opslag telt al na bij die eerste stap', async t => {
  const betaald = [];
  const w = await wereld(t, { plekken: [] }, async (v, stap) => {
    const uit = neem({ wie: v.wie, max: 1 });
    if (!uit.ok) return uit;
    await duurt(5);
    await nuVast(stap, { plekken: 'lijst' });
    betaald.push(v.wie);
    return uit;
  });
  const uit = await w.samen({ wie: 'A' }, { wie: 'B' });
  assert.deepEqual([standen(uit), w.bewaard('plekken').length, betaald.length], [[200, 409], 1, 1], 'er betaalde er ook maar een');
});

/* `sleutel`: de betaling draagt haar eigen nummer, dus een nieuwe ronde mag. `botsing`: die nieuwe ronde is er ook, en
   pas daarin komt de ander binnen. De betaling staat dan al, en legt niets meer vast. */
for (const [hoe, sleutel, botsing] of [['zonder nummer', undefined, 0], ['met een eigen nummer', 'betaling:1', 0], ['in een nieuwe ronde', 'betaling:1', 1]])
  test('wie al betaald heeft houdt zijn plek, ook als er intussen een ander zit: betaald ' + hoe, async t => {
    let ronde = 0, nogBotsen = botsing;
    const w = await wereld(t, { plekken: [], kas: {} }, async (v, stap) => {
      const uit = neem({ wie: v.wie, max: 1 });
      if (!uit.ok || !v.betaalt) return uit;
      await stap('kas', k => { if (!k[v.wie]) k[v.wie] = 10; return true; }, { stap: sleutel });   // het geld is weg voordat de plek vastligt
      if (ronde++ === botsing) await context.zonder(() => w.post('/api/boek', { wie: 'sneller' }));
      return uit;
    });
    w.motor.code = 'PG_REQUEST_CONFLICT'; w.motor.faal = () => nogBotsen-- > 0;
    assert.equal((await w.post('/api/boek', { wie: 'betaler', betaalt: true })).status, 200);
    assert.deepEqual([ronde, w.bewaard('kas'), w.bewaard('plekken').map(p => p.id).sort()], [botsing + 1, { betaler: 10 }, ['betaler', 'sneller']]);
  });

test('buiten een verzoek, en op de opslagen waar kijken en bijzetten in een tel gaan, doet het niets', () => {
  assert.equal(context.huidige(), null);
  assert.doesNotThrow(() => hoogstens('plekken', bezet, 0));
});

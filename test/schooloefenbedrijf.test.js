/* RTG School: het oefenbedrijf. Eerst de rekenregels, daarna een klas op een
   echte server: groepen, narekenen, geld bijlenen, sluiten en een herstart.
   Draai los: node --test test/schooloefenbedrijf.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop } = require('./helper');
const { SOORTEN, TARIEVEN, NIEUWS } = require('../server/kern/oefenbedrijf-soorten');
const O = require('../server/kern/oefenbedrijf');
const { regels, bedrijfBeeld, reken } = require('../server/kern/oefenbedrijf-beeld');

/* Voluit, zodat elke route in een zoekopdracht naar zijn toets te vinden is. */
const PAD = {
  lijst: '/api/foundation/school/oefenbedrijf/lijst',
  maak: '/api/foundation/school/oefenbedrijf/maak',
  bedrijf: '/api/foundation/school/oefenbedrijf/bedrijf',
  stel: '/api/foundation/school/oefenbedrijf/stel',
  leen: '/api/foundation/school/oefenbedrijf/leen',
  weg: '/api/foundation/school/oefenbedrijf/weg',
  mijn: '/api/foundation/school/oefenbedrijf/mijn',
  begin: '/api/foundation/school/oefenbedrijf/begin',
  week: '/api/foundation/school/oefenbedrijf/week',
  reken: '/api/foundation/school/oefenbedrijf/reken',
  terugblik: '/api/foundation/school/oefenbedrijf/terugblik'
};

const spelVan = (extra) => O.maakSpel(Object.assign({ soort: 'lunchroom', weken: 4 }, extra)).spel;
const zaak = (spel) => O.nieuwBedrijf(spel, 'Proef', ['a']);
const kies = (extra) => Object.assign({ prijs: 600, inkoop: 300, uren: 30, reclame: 'geen', waarom: 'proef' }, extra);
const speel = (spel, b, week, extra) => { assert.deepEqual(O.speelWeek(spel, b, week, kies(extra)), { ok: true }); const w = b.weken[b.weken.length - 1]; w.nagerekend = true; return w.uitslag; };

test('een gewone week in de lunchroom, met de hand nagerekend', () => {
  const spel = spelVan(), b = zaak(spel), u = speel(spel, b, 1);
  /* 300 x 6,00 = 1.800,00 met 9% btw: 1.651,38 omzet en 148,62 btw.
     Inkoop 540, loon 510, vast 350: samen 1.400,00 vooraf. */
  assert.deepEqual([u.klanten, u.verkocht, u.gemist, u.over], [300, 300, 0, 0]);
  assert.deepEqual([u.ontvangen, u.omzet, u.btw, u.vooraf, u.winst], [180000, 165138, 14862, 140000, 25138]);
  assert.deepEqual([b.kas, b.btwPot, b.bekend], [225138, 14862, 105]);
  assert.equal(u.rem, null);
});

test('prijs, voorraad en uren houden elk de verkoop tegen, en de uitslag zegt welke', () => {
  const spel = spelVan();
  assert.equal(speel(spel, zaak(spel), 1, { prijs: 660, inkoop: 255, uren: 26 }).klanten, 255, '10 procent duurder is 15 procent minder klanten');
  assert.equal(speel(spel, zaak(spel), 1, { prijs: 1200 }).klanten, 0, 'te duur is geen enkele klant, en nooit minder dan nul');
  let b = zaak(spel), u = speel(spel, b, 1, { inkoop: 200 });
  assert.deepEqual([u.verkocht, u.gemist, u.rem, b.bekend], [200, 100, 'voorraad', 90]);
  b = zaak(spel); u = speel(spel, b, 1, { uren: 20 });
  assert.deepEqual([u.verkocht, u.over, u.weg, u.rem], [200, 100, 18000, 'uren']);
  assert.equal(b.voorraad.aantal, 0, 'brood van vorige week verkoop je niet');
  b = zaak(spel); u = speel(spel, b, 1, { inkoop: 285 });
  assert.equal(b.bekend, 100, 'een paar klanten missen kost je naam nog niets');
  assert.deepEqual([speel(spel, zaak(spel), 1, { reclame: 'flyers', inkoop: 330, uren: 33 }).verkocht, speel(spel, zaak(spel), 1, { reclame: 'actie', inkoop: 375, uren: 38 }).verkocht], [330, 375]);
});

test('voorraad die goed blijft, ligt er volgende week nog, tegen de prijs waarvoor hij is gekocht', () => {
  const spel = spelVan({ soort: 'webwinkel', nieuws: { 2: 'duur' } }), b = zaak(spel);
  const een = speel(spel, b, 1, { prijs: 2420, inkoop: 80, uren: 15 });
  assert.deepEqual([een.verkocht, een.over, een.weg, een.gebruikt, een.winst], [60, 20, 0, 54000, 20500]);
  assert.deepEqual(b.voorraad, { aantal: 20, waarde: 18000 });
  const twee = speel(spel, b, 2, { prijs: 2420, inkoop: 43, uren: 16 });
  assert.equal(twee.inkoop, 43 * 1080, '20 procent duurder');
  assert.deepEqual([twee.ligt, twee.verkocht, twee.gebruikt, b.voorraad.aantal], [63, 63, 18000 + 43 * 1080, 0]);
});

test('het nieuws doet precies wat er staat', () => {
  const met = (id, extra) => { const s = spelVan({ nieuws: { 1: id } }); return speel(s, zaak(s), 1, extra); };
  assert.equal(met('regen').klanten, 225);
  assert.equal(met('feest').klanten, 390);
  assert.deepEqual([met('ziek').gewerkt, met('ziek').loon, met('ziek').rem], [20, 51000, 'uren']);
  assert.equal(met('ziek', { uren: 4 }).gewerkt, 0);
  assert.equal(met('kapot').extra, 15000);
  assert.equal(met('kapot').winst, 25138 - 15000);
  for (const n of Object.values(NIEUWS)) assert.ok(n.tekst.length > 20);
});

test('je kunt niet uitgeven wat je niet hebt, en onzin komt er niet in', () => {
  const spel = spelVan(), b = zaak(spel), voor = JSON.stringify(b);
  assert.match(O.speelWeek(spel, b, 1, kies({ inkoop: 1000 })).error, /kost € 2\.660,00 en je hebt € 2\.000,00/);
  for (const [fout, tekst] of [[{ prijs: 0 }, /prijs/], [{ prijs: 5.5 }, /prijs/], [{ prijs: '600' }, /prijs/], [{ prijs: 3001 }, /prijs/], [{ inkoop: -1 }, /aantal/],
    [{ inkoop: 5001 }, /aantal/], [{ uren: 1.5 }, /uren/], [{ uren: 401 }, /uren/], [{ reclame: 'toString' }, /reclame/], [{ reclame: null }, /reclame/]])
    assert.match(O.speelWeek(spel, b, 1, kies(fout)).error, tekst, JSON.stringify(fout));
  assert.equal(JSON.stringify(b), voor, 'een geweigerde week verandert niets');
  for (const [fout, tekst] of [[{ soort: 'bank' }, /soort/], [{ soort: '__proto__' }, /soort/], [{ weken: 1 }, /weken/], [{ weken: 13 }, /weken/], [{ startCenten: 49999 }, /startgeld/],
    [{ nieuws: { 5: 'regen' } }, /nieuws/], [{ nieuws: { 1: 'oorlog' } }, /nieuws/], [{ nieuws: { 0: 'regen' } }, /nieuws/]])
    assert.match(O.maakSpel(Object.assign({ soort: 'lunchroom', weken: 4 }, fout)).error, tekst, JSON.stringify(fout));
});

test('elke soort is te redden met gewone keuzes, en de btw komt uit de tabel van het huis', () => {
  for (const soort of Object.keys(SOORTEN)) {
    const spel = spelVan({ soort }), b = zaak(spel), g = spel.getallen;
    assert.equal(g.btw, TARIEVEN[SOORTEN[soort].btw]); assert.ok(g.btw > 0);
    for (let week = 1; week <= 4; week++) {
      const k = Math.round(g.klanten * b.bekend / 100), u = speel(spel, b, week, { prijs: g.prijs, inkoop: k - b.voorraad.aantal, uren: Math.ceil(k / g.perUur) });
      assert.ok(u.winst > 0, soort + ' week ' + week);
    }
    assert.equal(O.stand(spel, b).fase, 'klaar');
    const r = regels(spel); assert.deepEqual([r.prijs, r.btw, r.weken], [g.prijs, g.btw, 4]);
  }
});

test('narekenen: het antwoord gaat niet vooraf mee, en een fout krijgt een gerichte hint', () => {
  const spel = spelVan(), b = zaak(spel);
  O.speelWeek(spel, b, 1, kies({ inkoop: 310 }));
  const u = b.weken[0].uitslag, beeld = bedrijfBeeld(spel, b);
  assert.deepEqual([beeld.stand.fase, beeld.kas, beeld.weken[0].winst, beeld.weken[0].kasNa, 'winst' in beeld.weken[0].uitslag], ['rekenen', null, null, null, false]);
  assert.equal(beeld.weken[0].som.reduce((n, r) => n + r.centen, 0), u.winst, 'de som telt op tot de winst');
  const probeer = (winstCenten) => reken(b, 1, { winstCenten });
  assert.match(probeer(u.winst + u.btw).tip, /btw/); assert.match(probeer(u.omzet).tip, /omzet/);
  assert.match(probeer(-u.winst).tip, /min/); assert.match(probeer(7).tip, /een voor een/);
  assert.equal(probeer(1.5).status, 400); assert.equal(reken(b, 2, { winstCenten: 1 }).status, 409);
  assert.equal(b.weken[0].nagerekend, false);
  assert.deepEqual(probeer(u.winst + 100), { goed: true, winst: u.winst }, 'een euro ernaast mag');
  assert.equal(reken(b, 1, { winstCenten: 5 }).al, true);
  assert.equal(bedrijfBeeld(spel, b).kas, b.kas);
  O.speelWeek(spel, b, 2, kies());
  assert.deepEqual(reken(b, 2, { toon: true }), { goed: null, winst: b.weken[1].uitslag.winst }, 'wie vastloopt, mag het antwoord zien');
  const web = spelVan({ soort: 'webwinkel' }), w = zaak(web); O.speelWeek(web, w, 1, kies({ prijs: 2420, inkoop: 90, uren: 15 }));
  assert.match(reken(w, 1, { winstCenten: w.weken[0].uitslag.omzet - w.weken[0].uitslag.vooraf }).tip, /kas/);
});

test('lenen kan alleen wie stilstaat, en dan genoeg om weer open te gaan', () => {
  const spel = spelVan({ startCenten: 60000 }), b = zaak(spel);
  assert.equal(O.leenBij(spel, b, 50000).status, 409);
  speel(spel, b, 1, { inkoop: 0, uren: 14 });
  assert.deepEqual(O.stand(spel, b), { fase: 'geldop', week: 2 });
  const tekort = O.minimaal(spel, 2) - b.kas;
  assert.equal(bedrijfBeeld(spel, b).tekort, tekort);
  assert.equal(O.leenBij(spel, b, tekort - 1).status, 400); assert.equal(O.leenBij(spel, b, 0.5).status, 400);
  assert.deepEqual(O.leenBij(spel, b, tekort), { ok: true });
  assert.deepEqual([O.stand(spel, b).fase, b.lening], ['beslissen', tekort]);
  assert.equal(O.leenBij(spel, b, tekort).status, 409, 'een dubbele tik leent niet twee keer');
});

test('een klas speelt: groepen, grenzen, een dubbele tik en een herstart', async () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-oefenbedrijf-')), env = { SMTP_URL: '', RTG_DATA_DIR: map };
  let srv = await startServer({ env });
  try {
    const post = (pad, body, tok) => fetch(srv.base + pad, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body || {}) })
      .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
    const F = '/api/foundation/school/';
    const sch = (await post(F + 'school/maak', { naam: 'De Linde', plaats: 'Zwolle' })).body;
    await post('/api/office/school/decide', { code: sch.schoolCode, action: 'goedkeuren' }, (await post('/api/office/login', { code: 'RTG-OFFICE' })).body.token);
    const juf = (await post(F + 'personeel/aanmeld', { schoolCode: sch.schoolCode, naam: 'Juf Noor', rol: 'leraar' })).body;
    await post(F + 'personeel/besluit', { schoolCode: sch.schoolCode, beheerToken: sch.beheerToken, personeelId: juf.personeelId, akkoord: true });
    const klas = (await post(F + 'leraar/klas/maak', { schoolCode: sch.schoolCode, personeelToken: juf.personeelToken, naam: '2B', trap: 'po', fase: 'po-g8' })).body;
    const g = (await post('/api/foundation/gezin/maak', { gezinsnaam: 'Fam Proef', naam: 'Ouder', pin: '1234' })).body, kind = {};
    for (const naam of ['Aya', 'Bo', 'Cas']) {
      const p = (await post('/api/foundation/gezin/profiel/maak', { code: g.code, token: g.token, naam, rol: 'kind', groep: 'kind' })).body.profiel;
      const token = (await post('/api/foundation/gezin/profiel/kies', { gezinscode: g.gezinscode, profielId: p.id })).body.token;
      kind[naam] = { code: g.code, token, klasCode: klas.code }; kind[naam].id = p.id;
      await post(F + 'koppel', { code: g.code, token, klasCode: klas.code });
    }
    const leraar = { klasCode: klas.code, personeelToken: juf.personeelToken }, ouder = { code: g.code, token: g.token, klasCode: klas.code };
    const sleutel = (n) => g.code + ':' + kind[n].id;
    const oef = (wat, body) => post(PAD[wat], body);

    const nieuw = { ...leraar, titel: 'Onze lunchroom', soort: 'lunchroom', weken: 2, nieuws: { 2: 'regen' }, groepen: [[sleutel('Aya'), sleutel('Bo')]] };
    assert.match((await oef('maak', { ...nieuw, groepen: [[sleutel('Aya'), 'X:1']] })).body.error, /niet in jouw klas/);
    assert.equal((await oef('maak', { ...nieuw, titel: ' ' })).status, 400);
    assert.equal((await oef('maak', { ...nieuw, personeelToken: 'fout' })).status, 403);
    const o = (await oef('maak', nieuw)).body.oefening;
    await oef('maak', nieuw);
    let lijst = (await oef('lijst', leraar)).body;
    assert.equal(lijst.oefeningen.length, 1, 'een dubbele tik zet er geen twee klaar');
    assert.deepEqual([lijst.oefeningen[0].nieuws, lijst.oefeningen[0].nogNiet], [[{ week: 2, naam: 'Regenweek' }], ['Aya', 'Bo', 'Cas']]);
    assert.equal(lijst.keuzes.soorten.length, 3);

    const aya = { ...kind.Aya, oefeningId: o.id }, bo = { ...kind.Bo, oefeningId: o.id }, cas = { ...kind.Cas, oefeningId: o.id };
    assert.equal((await oef('week', { ...aya, week: 1, ...kies() })).status, 409, 'eerst beginnen');
    assert.equal((await oef('begin', { ...ouder, oefeningId: o.id, naam: 'Van mij' })).status, 403, 'een ouder begint geen bedrijf');
    assert.equal((await oef('begin', { ...aya, naam: 'x' })).status, 400);
    const start = (await oef('begin', { ...aya, naam: 'Broodje Zon' })).body.oefening;
    assert.deepEqual([start.samen, start.bedrijf.naam, start.bedrijf.kas], [['Bo'], 'Broodje Zon', 200000]);
    const bij = (await oef('begin', { ...bo, naam: 'Iets anders' })).body;
    assert.deepEqual([bij.al, bij.oefening.bedrijf.naam], [true, 'Broodje Zon'], 'de groep deelt een bedrijf');
    await oef('begin', { ...cas, naam: 'Alleen Cas' });

    assert.equal((await oef('week', { ...aya, week: 1, ...kies({ waarom: 'x' }) })).status, 400, 'zeg waarom');
    assert.equal((await oef('week', { ...aya, week: 2, ...kies() })).status, 409);
    const een = (await oef('week', { ...aya, week: 1, ...kies({ waarom: 'Gewoon beginnen.' }) })).body.oefening.bedrijf;
    assert.deepEqual([een.stand.fase, een.kas], ['rekenen', null]);
    assert.equal((await oef('week', { ...bo, week: 1, ...kies() })).body.al, true, 'dezelfde keuze is dezelfde week');
    const laat = await oef('week', { ...bo, week: 1, ...kies({ inkoop: 10 }) });
    assert.equal(laat.status, 409); assert.match(laat.body.error, /al gespeeld/); assert.equal(laat.body.oefening.bedrijf.weken.length, 1);
    assert.match((await oef('week', { ...aya, week: 2, ...kies() })).body.error, /Reken eerst/);
    const mis = (await oef('reken', { ...bo, week: 1, winstCenten: 40000 })).body;
    assert.deepEqual([mis.goed, mis.oefening.bedrijf.kas], [false, null]);
    const goed = (await oef('reken', { ...bo, week: 1, winstCenten: 25138 })).body;
    assert.deepEqual([goed.goed, goed.oefening.bedrijf.kas, goed.oefening.bedrijf.vooruit.nieuws.naam], [true, 225138, 'Regenweek']);

    const vanCas = JSON.stringify((await oef('mijn', kind.Cas)).body);
    assert.equal(/Broodje Zon|Gewoon beginnen/.test(vanCas), false, 'een leerling ziet het bedrijf van een ander niet');
    const mee = (await oef('mijn', { ...ouder, profielId: kind.Aya.id })).body.oefeningen[0];
    assert.equal(mee.bedrijf.naam, 'Broodje Zon', 'een ouder kijkt mee');

    assert.equal((await oef('stel', { ...leraar, oefeningId: o.id, open: 3 })).status, 400);
    assert.equal((await oef('stel', { ...leraar, oefeningId: o.id, status: 'weg' })).status, 400);
    await oef('stel', { ...leraar, oefeningId: o.id, open: 1 });
    assert.match((await oef('week', { ...aya, week: 2, ...kies() })).body.error, /nog niet open/);
    await oef('stel', { ...leraar, oefeningId: o.id, open: 2 });
    await stop(srv.child); srv = await startServer({ env });
    const twee = (await oef('week', { ...aya, week: 2, ...kies({ inkoop: 236, uren: 24, waarom: 'Het regent, dus minder.' }) })).body.oefening.bedrijf;
    assert.deepEqual([twee.weken[1].uitslag.klanten, twee.weken[1].uitslag.gemist], [236, 0], '300 x 0,75 x 1,05');
    assert.equal((await oef('stel', { ...leraar, oefeningId: o.id, open: 1 })).status, 409, 'een gespeelde week gaat niet meer dicht');
    assert.equal((await oef('terugblik', { ...aya, tekst: 'Te vroeg.' })).status, 409);
    const klaar = (await oef('reken', { ...aya, week: 2, toon: true })).body;
    assert.equal(klaar.goed, null); assert.equal(klaar.oefening.bedrijf.totaal.winst, 25138 + klaar.winst);
    assert.match((await oef('week', { ...aya, week: 3, ...kies() })).body.error, /Alle weken/);
    assert.equal((await oef('terugblik', { ...aya, tekst: 'Ik let nu op het nieuws.' })).body.oefening.bedrijf.terugblik, 'Ik let nu op het nieuws.');

    lijst = (await oef('lijst', leraar)).body.oefeningen[0];
    assert.deepEqual(lijst.bedrijven.map(b => [b.naam, b.leden]), [['Alleen Cas', ['Cas']], ['Broodje Zon', ['Aya', 'Bo']]], 'op naam, niet op geld');
    const zon = lijst.bedrijven[1], dossier = (await oef('bedrijf', { ...leraar, oefeningId: o.id, bedrijfId: zon.id })).body;
    assert.deepEqual(dossier.bedrijf.weken.map(w => w.waarom), ['Gewoon beginnen.', 'Het regent, dus minder.']);
    assert.equal((await oef('bedrijf', { ...leraar, oefeningId: o.id, bedrijfId: 'nee' })).status, 404);
    assert.equal((await oef('leen', { ...leraar, oefeningId: o.id, bedrijfId: zon.id, centen: 50000 })).status, 409);

    const krap = (await oef('maak', { ...leraar, titel: 'Krap', soort: 'webwinkel', weken: 3, startCenten: 50000 })).body.oefening, krapCas = { ...cas, oefeningId: krap.id };
    await oef('begin', { ...krapCas, naam: 'Krappe Kas' });
    await oef('week', { ...krapCas, week: 1, ...kies({ prijs: 2420, inkoop: 0, uren: 17, waarom: 'Ik koop niets in.' }) });
    await oef('reken', { ...krapCas, week: 1, toon: true });
    assert.match((await oef('week', { ...krapCas, week: 2, ...kies() })).body.error, /lening/);
    const bid = (await oef('lijst', leraar)).body.oefeningen[0].bedrijven[0].id, leen = { ...leraar, oefeningId: krap.id, bedrijfId: bid, centen: 60000 };
    assert.equal((await oef('leen', leen)).body.bedrijf.lening, 60000);
    assert.equal((await oef('leen', leen)).status, 409);
    assert.equal((await oef('mijn', kind.Cas)).body.oefeningen[0].bedrijf.lening, 60000);

    await oef('stel', { ...leraar, oefeningId: krap.id, status: 'dicht' });
    assert.match((await oef('week', { ...krapCas, week: 2, ...kies() })).body.error, /gesloten/);
    assert.equal((await oef('weg', { ...leraar, oefeningId: krap.id })).status, 409, 'werk van leerlingen gaat niet stil weg');
    assert.equal((await oef('weg', { ...leraar, oefeningId: krap.id, zeker: true })).status, 200);
    assert.equal((await oef('weg', { ...leraar, oefeningId: krap.id })).body.al, true);
    assert.equal((await oef('lijst', leraar)).body.oefeningen.length, 1);
  } finally { await stop(srv && srv.child); fs.rmSync(map, { recursive: true, force: true }); }
});

/* De vluchtorder en de reisinformatie (kern/luchthaven/orders.js, reisinfo.js),
   rechtstreeks op de kern en over HTTP. Wat hier bewezen wordt:
   - een stoel wordt nooit dubbel verkocht, ook niet bij duizenden gelijktijdige
     orders en verplaatsingen door elkaar;
   - een voorstel verandert niets, en een wijziging gaat alleen door als versie,
     prijsverschil en kenmerk nog kloppen; boeken gaat ook niet zonder kenmerk;
   - een geschrapte vlucht kost de reiziger niets extra;
   - een ander lid komt er niet bij;
   - de reisinformatie zegt "weten we nog niet" als de bron achterloopt.
   Draai los: node --test test/vluchtorder.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, maakBetaaldRtgTestaccount } = require('./helper');
const { maakLuchthaven } = require('../server/kern/luchthaven');
const melding = require('./lib/meldingstub');
const { antwoorden, vertrek } = require('../server/kern/luchthaven/reisinfo');

const dag = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const S = key => ({ key });
let teller = 0;
const idem = () => 'idem-' + (++teller);

/* De collectietransactie zoals de opslag haar belooft: een voor een, en bij een
   fout niets bewaard. Met een echte wachtbeurt ertussen, zodat gelijktijdige
   orders ook werkelijk door elkaar aankomen. */
function wereld(kern, visum) {
  const db = { data: {} };
  let rij = Promise.resolve();
  const bewerkCollectie = (naam, fn) => (rij = rij.catch(() => {}).then(async () => {
    await null;
    const kopie = structuredClone(db.data[naam] || {});
    const uit = fn(kopie);
    db.data[naam] = kopie;
    return uit;
  }));
  const { lucht } = maakLuchthaven({ db, save() {}, bewerkCollectie, crypto, visumtaakVan: () => visum || null,
    kern: () => Object.assign({ reiswereld: { komend: () => ({ komend: [], stil: [] }) }, ervaringLid: { agendaVoor: () => ({ dagen: [] }) },
      agenda: { lijst: () => [] }, notify: melding(), mobiliteitReis: { heelGevolg: () => ({ regels: [], bijkomend: 0 }), heelVolg: async () => ({ verzet: 0, mislukt: [] }) } }, kern) });
  const vlucht = async (nummer, d, tijd, stoelen, prijs, bestemming) => {
    const v = lucht.vluchtMaak('t', { nummer, bestemming: bestemming || 'Lissabon', datum: dag(d), tijd }).vlucht;
    if (stoelen) assert.equal((await lucht.verkoopZet('t', v.id, { stoelen, prijs })).ok, true);
    return v;
  };
  const bezet = id => db.data.luchthaven.boekingen.filter(b => b.vluchtId === id && b.status !== 'geannuleerd').length;
  return { db, lucht, vlucht, bezet };
}
/* Boeken met het kenmerk dat het lid op het bord ziet. */
const kenmerk = (w, id) => ((w.lucht.bord({}).vluchten.find(x => x.id === id) || {}).verkoop || {}).kenmerk;
const maak = (w, key, v, aantal, prijs, i) => w.lucht.orderMaak(S(key), 'Codenaam ' + key, { id: v.id, aantal, prijs, kenmerk: kenmerk(w, v.id), idem: i || idem() });
/* Akkoord op het voorstel van nu; `vast` is wat de proef er zelf van verwacht. */
const akkoord = async (w, key, id, wens, vast) => {
  const p = (await w.lucht.orderVoorstel(S(key), id, wens)).voorstel;
  return w.lucht.orderWijzig(S(key), id, { ...wens, kenmerk: p.kenmerk, idem: idem(), ...vast });
};

test('duizenden gelijktijdige orders: nooit een stoel dubbel, en een order is heel of niets', async () => {
  const w = wereld(), v = await w.vlucht('RT900', 5, '10:00', 180, 9900);
  const uit = await Promise.all(Array.from({ length: 2000 }, (_, i) => maak(w, 'lid' + i, v, 1 + (i % 4), 9900)));
  const goed = uit.filter(x => x.ok);
  const plaatsen = goed.reduce((s, x) => s + x.order.reizigers.length, 0);
  assert.equal(w.bezet(v.id), plaatsen);
  assert.ok(plaatsen <= 180 && plaatsen > 176, 'vol tot op de laatste passende plek: ' + plaatsen);
  assert.ok(uit.filter(x => !x.ok).every(x => x.status === 409));
  assert.equal(w.db.data.luchthaven.orders.length, goed.length, 'een geweigerde order laat niets achter');
});

test('gelijktijdig verplaatsen naar een kleine vlucht verkoopt ook daar niets dubbel', async () => {
  const w = wereld(), a = await w.vlucht('RT901', 5, '10:00', 60, 9900), b = await w.vlucht('RT902', 6, '10:00', 7, 12900);
  const orders = await Promise.all(Array.from({ length: 30 }, (_, i) => maak(w, 'v' + i, a, 2, 9900)));
  const gezien = await Promise.all(orders.map((o, i) => w.lucht.orderVoorstel(S('v' + i), o.order.id, { soort: 'verplaats', vluchtId: b.id })));
  const uit = await Promise.all(orders.map((o, i) => w.lucht.orderWijzig(S('v' + i), o.order.id,
    { soort: 'verplaats', vluchtId: b.id, versie: 1, verschil: 6000, kenmerk: gezien[i].voorstel.kenmerk, idem: idem() })));
  assert.equal(uit.filter(x => x.ok).length, 3);
  assert.equal(w.bezet(b.id), 6);
  assert.equal(w.bezet(a.id), 54);
});

test('een voorstel verandert niets; bevestigen eist dezelfde versie en hetzelfde verschil', async () => {
  const w = wereld(), a = await w.vlucht('RT903', 5, '10:00', 10, 10000), b = await w.vlucht('RT904', 6, '10:00', 10, 12500);
  const o = (await maak(w, 'x', a, 2, 10000)).order;
  const voor = JSON.stringify(w.db.data);
  const p = (await w.lucht.orderVoorstel(S('x'), o.id, { soort: 'verplaats', vluchtId: b.id })).voorstel;
  assert.equal(JSON.stringify(w.db.data), voor);
  assert.equal(p.verschil, 5000);
  await w.lucht.verkoopZet('t', b.id, { stoelen: 10, prijs: 20000 });
  const wens = { soort: 'verplaats', vluchtId: b.id, versie: p.versie, verschil: p.verschil, kenmerk: p.kenmerk };
  assert.equal((await w.lucht.orderWijzig(S('x'), o.id, { ...wens, idem: idem() })).status, 409, 'een andere prijs dan getoond gaat niet door');
  assert.equal(w.bezet(a.id), 2);
  assert.equal((await w.lucht.orderWijzig(S('x'), o.id, { ...wens, verschil: 20000, idem: idem() })).status, 409, 'en alleen het bedrag verbeteren is geen akkoord op het nieuwe voorstel');
  const opnieuw = (await w.lucht.orderVoorstel(S('x'), o.id, { soort: 'verplaats', vluchtId: b.id })).voorstel, sleutel = idem(), goed = { ...wens, verschil: opnieuw.verschil, kenmerk: opnieuw.kenmerk, idem: sleutel };
  assert.equal(opnieuw.verschil, 20000);
  assert.equal((await w.lucht.orderWijzig(S('x'), o.id, goed)).order.totaal, 40000);
  const nog = await w.lucht.orderWijzig(S('x'), o.id, goed);
  assert.equal(nog.herhaald, true);
  assert.equal(nog.order.versie, 2, 'een dubbele tik wijzigt een keer');
  assert.equal((await w.lucht.orderWijzig(S('x'), o.id, { ...goed, soort: 'annuleer' })).status, 409);
});

test('een reiziger afmelden, de hele order annuleren, en de plaatsen komen vrij', async () => {
  const w = wereld(), a = await w.vlucht('RT905', 5, '10:00', 4, 10000);
  const o = (await maak(w, 'x', a, 3, 10000)).order;
  const weg = await akkoord(w, 'x', o.id, { soort: 'reiziger-weg', nr: 2 }, { versie: 1, verschil: -10000 });
  assert.equal(weg.order.totaal, 20000);
  assert.equal(w.bezet(a.id), 2);
  const mijn = async () => (await w.lucht.mijnVeilig('x')).boekingen.map(b => b.reiziger).sort();
  assert.deepEqual(await mijn(), [1, 3], 'wie is afgemeld, staat niet meer onder Mijn reizen');
  assert.equal((await akkoord(w, 'x', o.id, { soort: 'annuleer' }, { versie: 2, verschil: -20000 })).order.status, 'geannuleerd');
  assert.equal(w.bezet(a.id), 0);
  assert.deepEqual(await mijn(), [], 'en na annuleren niemand meer');
  assert.equal((await maak(w, 'y', a, 4, 10000)).ok, true);
});

test('een geschrapte vlucht: gratis omboeken, ook naar een duurdere; ingecheckt telt dan niet als slot', async () => {
  const w = wereld(), a = await w.vlucht('RT906', 5, '10:00', 4, 10000), b = await w.vlucht('RT907', 6, '10:00', 4, 30000);
  await w.vlucht('RT908', 6, '12:00', 4, 100, 'Oslo');
  const o = (await maak(w, 'x', a, 2, 10000)).order;
  await w.lucht.vluchtStatus('t', a.id, 'inchecken');
  assert.equal((await w.lucht.incheck(S('x'), o.reizigers[0].boekingId, { koffers: 1 })).ok, true);
  assert.equal((await w.lucht.orderVoorstel(S('x'), o.id, { soort: 'verplaats', vluchtId: b.id })).status, 409, 'ingecheckt: naar de balie');
  await w.lucht.vluchtStatus('t', a.id, 'geannuleerd');
  const na = (await w.lucht.mijnOrders('x')).orders[0];
  assert.equal(na.status, 'vlucht-vervallen');
  assert.deepEqual(na.alternatieven.map(x => x.nummer), ['RT907'], 'alleen dezelfde bestemming');
  const om = await akkoord(w, 'x', o.id, { soort: 'verplaats', vluchtId: b.id }, { versie: 1, verschil: 0 });
  assert.equal(om.order.totaal, 20000);
  assert.ok(om.order.reizigers.every(r => r.status === 'geboekt'));
  const mijn = await w.lucht.mijnVeilig('x');
  assert.equal(mijn.boekingen.filter(x => x.koffers.length).length, 1, 'de koffer van de oude vlucht blijft zichtbaar');
  assert.deepEqual(w.lucht.bagage({}).koffers.map(k => k.eraf), [true], 'de kelder ziet dat hij van de vlucht af moet');
  /* geladen moet hij er nog steeds af; is hij al opgehaald niet meer, en van wie gewoon meevliegt nooit */
  const l = w.db.data.luchthaven, k = l.koffers[0], wie = l.boekingen.find(x => x.id === k.boekingId), eraf = (koffer, boeking = 'geannuleerd') => { k.status = koffer; wie.status = boeking; return w.lucht.bagage({}).koffers[0].eraf; }; assert.deepEqual([eraf('geladen'), eraf('opgehaald'), eraf('geladen', 'ingecheckt')], [true, false, false]);
});

test('de grenzen: een ander lid, een oude prijs, te weinig stoelen, buiten de order om', async () => {
  const w = wereld(), a = await w.vlucht('RT909', 5, '10:00', 4, 10000);
  const sleutel = idem(), o = (await maak(w, 'x', a, 2, 10000, sleutel)).order;
  assert.equal((await maak(w, 'x', a, 2, 10000, sleutel)).order.id, o.id, 'dubbele tik: dezelfde order');
  assert.equal((await maak(w, 'x', a, 3, 10000, sleutel)).status, 409);
  assert.equal((await w.lucht.orderVoorstel(S('y'), o.id, { soort: 'annuleer' })).status, 404);
  const gezien = (await w.lucht.orderVoorstel(S('x'), o.id, { soort: 'annuleer' })).voorstel;
  assert.equal((await w.lucht.orderWijzig(S('y'), o.id, { soort: 'annuleer', versie: 1, verschil: -20000, kenmerk: gezien.kenmerk, idem: idem() })).status, 404, 'ook met het goede kenmerk');
  assert.equal((await w.lucht.mijnOrders('y')).orders.length, 0);
  assert.equal((await w.lucht.reisinfo('y', o.reizigers[0].boekingId, [])).status, 404);
  assert.equal((await maak(w, 'y', a, 1, 1)).status, 409, 'een verzonnen prijs');
  assert.equal((await w.lucht.boek(S('y'), 'Y', a.id)).status, 409, 'geen plaats buiten de telling om');
  assert.equal((await w.lucht.verkoopZet('t', a.id, { stoelen: 1, prijs: 1 })).status, 409);
  for (const n of [0, 10, 1.5, 'x']) assert.equal((await maak(w, 'y', a, n, 10000)).status, 400);
  const lijst = JSON.stringify(await w.lucht.orderLijst());
  assert.match(lijst, /"bron":"vluchtorder:or_/, 'het totaal in de verkooplijst noemt de order waaruit het is geteld');
  assert.doesNotMatch(lijst, /"key"|"idem"/);
  assert.doesNotMatch(JSON.stringify(w.lucht.bord({})), /"bezet"|"stoelen"/, 'het bord noemt geen resterende stoelen');
});

test('een dag later: een overzicht van alle gevolgen, over de apps heen', async () => {
  const rij = (soort, titel, van, tijd, meer) => Object.assign({ soort, titel, van, tijd, kenmerk: titel }, meer);
  const w = wereld({
    reiswereld: { komend: () => ({ stil: [], komend: [rij('verblijf', 'Kamer', dag(5), null, { tot: dag(8) }), rij('activiteit', 'Museum', dag(7), '14:00')] }) },
    ervaringLid: { agendaVoor: () => ({ dagen: [{ items: [{ soort: 'reservering', titel: 'Tafel', datum: dag(5), tijd: '20:00', ref: 't' }] }] }) },
    agenda: { lijst: () => [{ id: 'a1', titel: 'Tandarts', datum: dag(6), tijd: '09:30' }, { id: 'a2', titel: 'Iets', datum: dag(6), tijd: null }, { id: 'a3', titel: 'Oud', datum: dag(6), tijd: null, gedaan: true }] }
  });
  const a = await w.vlucht('RT910', 5, '10:00', 4, 10000), b = await w.vlucht('RT911', 6, '10:00', 4, 12500);
  const o = (await maak(w, 'x', a, 1, 10000)).order;
  const voor = JSON.stringify(w.db.data);
  const g = (await w.lucht.orderVoorstel(S('x'), o.id, { soort: 'verplaats', vluchtId: b.id })).voorstel.gevolgen;
  assert.equal(JSON.stringify(w.db.data), voor, 'kijken verandert niets');
  const per = Object.fromEntries(g.regels.map(r => [r.titel, r]));
  assert.equal(per.Kamer.uitkomst, 'zelf'); assert.match(per.Kamer.uitleg, /1 nacht later/);
  assert.match(per.Tafel.uitleg, /nog niet vertrokken/);
  assert.match(per.Tandarts.uitleg, /vlak ervoor/, 'de eigen agenda botst met de nieuwe vlucht');
  assert.equal(per.Iets.uitkomst, 'nakijken', 'zonder tijd weten we het niet');
  assert.equal(per.Museum.uitkomst, 'klopt', 'wat klopt staat er ook');
  assert.equal(per['Uw reisverzekering'].uitkomst, 'nakijken');
  assert.ok(!per.Oud && g.stil.length === 0);
  const weg = (await w.lucht.orderVoorstel(S('x'), o.id, { soort: 'annuleer' })).voorstel.gevolgen;
  assert.ok(weg.regels.filter(r => r.titel === 'Kamer' || r.titel === 'Tafel').every(r => /Annuleer het apart/.test(r.uitleg)));
});

test('een bron die niet te lezen is wordt genoemd, en de rest blijft staan', async () => {
  const w = wereld({ ervaringLid: { agendaVoor: () => { throw new Error('stuk'); } }, mobiliteitReis: null, agenda: { lijst: () => [{ id: 'a', titel: 'Tandarts', datum: dag(5), tijd: null }] } });
  const a = await w.vlucht('RT910', 5, '10:00', 4, 10000), b = await w.vlucht('RT911', 6, '10:00', 4, 10000);
  const o = (await maak(w, 'x', a, 1, 10000)).order;
  const v = (await w.lucht.orderVoorstel(S('x'), o.id, { soort: 'verplaats', vluchtId: b.id })).voorstel;
  assert.deepEqual(v.gevolgen.stil, ['tafels en evenementen', 'vervoer']);
  assert.ok(v.gevolgen.regels.some(r => r.titel === 'Tandarts'));
  const r = await w.lucht.orderWijzig(S('x'), o.id, { soort: 'verplaats', vluchtId: b.id, versie: 1, verschil: 0, kenmerk: v.kenmerk, idem: idem() });
  assert.equal(r.ok, true); assert.equal(r.vervoer.mislukt.length, 1, 'de vlucht is verzet en het vervoer zegt dat het niet lukte');
});

test('reisinformatie: zes vragen, elk met stand, bron en tijd; een achterlopend bord wordt onbekend', () => {
  const v = { nummer: 'RT1', bestemming: 'Lissabon', datum: '2027-01-10', tijd: '10:00', gate: 'A1', status: 'gepland', vertraging: null };
  const basis = { b: { status: 'geboekt', koffers: [] }, v, security: [{ id: 'f1', open: true, wachtMinuten: 8 }], wijzer: null, paspoortTot: null, alternatieven: [] };
  const op = (moment, extra) => { const l = antwoorden({ ...basis, ...extra, moment: Date.parse(moment) }); return Object.fromEntries(l.map(x => [x.id, x])); };
  const voor = op('2027-01-10T07:00:00Z');
  assert.equal(Object.keys(voor).length, 6);
  for (const x of Object.values(voor)) { assert.match(x.stand, /^(zeker|verwachting|onbekend)$/); assert.ok(x.bron && x.at && x.antwoord); }
  assert.equal(voor.vlucht.stand, 'verwachting', 'een vertrektijd is nooit zeker');
  assert.equal(voor.mee.stand, 'onbekend');
  assert.equal(op('2027-01-10T09:29:00Z').vlucht.stand, 'verwachting');
  assert.equal(op('2027-01-10T09:31:00Z').vlucht.stand, 'onbekend');
  assert.equal(op('2027-01-10T07:00:00Z', { paspoortTot: '2027-01-09' }).mee.stand, 'zeker');
  assert.match(op('2027-01-10T07:00:00Z', { v: { ...v, status: 'geannuleerd' } }).rechten.antwoord, /omboeken en geld terug/);
});

test('een vertraging over middernacht houdt de goede dag', () => {
  const t = vertrek({ datum: '2027-01-10', tijd: '00:30', vertraging: { minuten: 90 } });
  assert.deepEqual([t.gepland, t.nu, t.datum], ['23:00', '00:30', '2027-01-11']);
});

/* Een vlucht van 23:30 met anderhalf uur vertraging gaat de volgende dag. Het
   bord, de instapcode en de cockpit horen dat alle drie te weten, en de dag is
   de dag hier: in UTC is het na middernacht nog een of twee uur gisteren. */
test('rond middernacht: een vertraagde vlucht blijft staan en de pas werkt tot hij gaat', async t => {
  const zet = at => t.mock.timers.setTime(Date.parse(at));
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-10T12:00:00Z') });
  const w = wereld(), a = await w.vlucht('RT23', 0, '23:30', 5, 10000), dagen = () => w.lucht.bord({}).vluchten.map(v => [v.nummer, v.datum, v.tijd]);
  await w.vlucht('RT24', 0, '20:00', 5, 10000);
  const o = (await maak(w, 'x', a, 1, 10000)).order, id = o.reizigers[0].boekingId;
  await w.lucht.vluchtStatus('t', a.id, 'inchecken');
  const code = (await w.lucht.incheck(S('x'), id, {})).pass.code, scan = zaak => w.lucht.passCheck(code, { partnerCode: zaak, actor: 'balie' }).then(r => r.geldig);
  assert.equal(await scan('EEN'), true);
  await w.lucht.vluchtVertraag('t', a.id, 90, 'late kist');
  assert.deepEqual(dagen(), [['RT24', '2027-01-10', '20:00'], ['RT23', '2027-01-11', '01:00']], 'het bord noemt de dag waarop hij echt gaat');
  assert.equal((await w.lucht.mijnVeilig('x')).boekingen[0].vlucht.datum, '2027-01-11');
  assert.equal(await scan('TWEE'), true, 'de avond zelf blijft de pas gewoon geldig');
  zet('2027-01-10T23:15:00Z');   // kwart over twaalf hier, in UTC nog de tiende
  assert.deepEqual(dagen(), [['RT23', '2027-01-11', '01:00']], 'wat gisteren ging is weg, wat nog moet staat er');
  assert.equal(await scan('DRIE'), true, 'na middernacht ook');
  assert.equal(w.lucht.cockpit().vluchtenVandaag, 1);
  assert.equal(w.lucht.charterVraag(S('x'), 'Zwaluw', { soort: 'privejet', bestemming: 'Nice', idem: 'c1' }).charter.datum, '2027-01-11', 'vandaag is de dag hier');
  zet('2027-01-11T23:15:00Z');
  assert.deepEqual(dagen(), []); assert.equal(await scan('VIER'), false);
});

test('het bord toont tachtig vluchten en zegt hoeveel er later komen; vanaf een dag begint het later', async () => {
  const w = wereld();
  for (let i = 0; i < 84; i++) await w.vlucht('RT' + (100 + i), 1 + Math.floor(i / 20), String(4 + (i % 20)).padStart(2, '0') + ':00');
  const alles = w.lucht.bord({}); assert.deepEqual([alles.vluchten.length, alles.meer], [80, 4]);
  const later = w.lucht.bord({ vanaf: dag(5) }); assert.deepEqual([later.vluchten.length, later.meer, later.vluchten.every(v => v.datum === dag(5))], [4, 0, true]);
  for (const fout of ['gisteren', dag(-3), ['x'], 7]) assert.equal(w.lucht.bord({ vanaf: fout }).vluchten.length, 80, 'iets anders dan een dag telt niet');
  assert.equal(w.lucht.vluchtMaak('t', { nummer: 'X1', bestemming: 'Oslo', datum: [dag(3)], tijd: '10:00' }).status, 400, 'een lijst is geen dag');
  assert.equal(w.lucht.vluchtMaak('t', { nummer: 'X1', bestemming: 'Oslo', datum: dag(3), tijd: ['10:00'] }).status, 400);
  const c = w.lucht.charterVraag(S('x'), 'Zwaluw', { soort: 'privejet', bestemming: 'Nice', datum: [dag(3)], tijd: ['10:00'] }).charter, al = w.db.data.luchthaven.charters[0]; assert.deepEqual([c.datum, c.tijd, al.datum, al.tijd], [dag(3), '10:00', dag(3), '10:00'], 'een charter bewaart gewoon een dag en een tijd');
});

test('een vluchtnummer staat een keer per dag op het bord, ook als het van elders vertrekt', async () => {
  const w = wereld(), maak = (soort, tijd, m) => w.lucht.vluchtMaak('t', Object.assign({ nummer: 'kl7', bestemming: 'Oslo', soort, datum: dag(5), tijd }, m)), een = maak('vertrek', '10:00');
  assert.deepEqual([een.ok, maak('vertrek', '15:00')], [true, { status: 409, error: 'KL7 staat die dag al in RTG.' }]);
  assert.equal(maak('aankomst', '08:00').ok, true, 'aankomen en onder hetzelfde nummer weer vertrekken is een tussenlanding'); assert.equal(maak('aankomst', '09:00').status, 409); assert.equal(maak('vertrek', '10:00', { datum: dag(6) }).ok, true, 'een dag later is het een andere vlucht');
  await w.lucht.vluchtStatus('t', een.vlucht.id, 'geannuleerd'); assert.equal(maak('vertrek', '15:00').ok, true, 'gaat hij niet door, dan mag het nummer opnieuw');
  const nu = tijd => maak('vertrek', tijd, { nummer: 'kl8', datum: undefined }); assert.deepEqual([nu('23:50').ok, nu('23:40')], [true, { status: 409, error: 'KL8 staat die dag al in RTG.' }], 'zonder datum is dat vandaag');
  const elders = await w.lucht.eldersMaak('t', { nummer: 'ZZ1', bestemming: 'Rome', datum: dag(5), tijd: '12:00', stoelen: 9, prijs: 9000, vertrek: { label: 'Orly', plaats: 'Parijs', lat: 48, lng: 2 }, aankomst: { label: 'Ciampino', lat: 41, lng: 12, minuten: 120 } });
  assert.deepEqual([elders.ok, maak('vertrek', '16:00', { nummer: 'zz1' }).status, maak('aankomst', '16:00', { nummer: 'zz1' }).status], [true, 409, 409]);
});

test('naar huis via RTG Airport: de order noemt ook de stad waar die ligt', async () => {
  const w = wereld(), v = w.lucht.vluchtMaak('t', { nummer: 'TH1', soort: 'aankomst', bestemming: 'RTG Airport', datum: dag(5), tijd: '18:00' }).vlucht, uit = await w.vlucht('RT1', 6, '10:00', 5, 10000); w.db.data.suppliers = [{ code: 'H', type: 'hotel', city: 'Rome' }, { code: 'LUCHT', type: 'luchthaven', city: 'Ibiza' }];
  assert.equal((await w.lucht.verkoopZet('t', v.id, { stoelen: 5, prijs: 10000, vertrek: { label: 'Portela', plaats: 'Lissabon', lat: 38, lng: -9, minuten: 150 } })).ok, true);
  /* het bord verkoopt een aankomst niet los; dit is het kenmerk dat een zoekopdracht geeft */
  const V = require('../server/kern/luchthaven/verbinding'), plek = async x => { const o = (await w.lucht.orderMaak(S('x'), 'C', { id: x.id, aantal: 1, prijs: 10000, kenmerk: V.kenmerk(V.verbinding(w.db.data.luchthaven, x.id)), idem: idem() })).order; return [o.vlucht.bestemming, o.vlucht.stad]; }; assert.deepEqual([await plek(v), await plek(uit)], [['RTG Airport', 'Ibiza'], ['Lissabon', 'Lissabon']]);
});

test('het verkoopformulier begint met wat er staat, en een leeg veld laat het vervallen', async () => {
  const w = wereld(), v = await w.vlucht('KL9', 5, '10:00', 9, 5000), rij = async () => (await w.lucht.orderLijst()).verkoop.find(x => x.id === v.id);
  const zone = 'Europe/Lisbon', aankomst = { label: 'Luchthaven Lissabon', minuten: 165, lat: 38.77, lng: -9.13, zone }, meer = { airline: 'Duinlijn', samen: 'Zeelijn', minOverstap: 60, terugDeel: 50, valuta: { code: 'GBP', bedrag: '42.00' }, aankomst };
  assert.equal((await w.lucht.verkoopZet('t', v.id, Object.assign({ stoelen: 9, prijs: 5000 }, meer))).ok, true);
  const een = await rij(); assert.equal(een.stoelen, 9); assert.deepEqual(een.opzet, Object.assign({ vertrek: null }, meer));
  /* alleen de prijs erbij: de rest blijft */
  await w.lucht.verkoopZet('t', v.id, { stoelen: 9, prijs: 8000 }); assert.deepEqual((await rij()).opzet, een.opzet);
  await w.lucht.verkoopZet('t', v.id, { stoelen: 9, prijs: 8000, airline: '', samen: '', minOverstap: 0, terugDeel: null, valuta: null, aankomst: null, vertrek: null });
  assert.deepEqual((await rij()).opzet, { aankomst: null, vertrek: null, airline: null, samen: null, minOverstap: 0, terugDeel: null, valuta: null });
  assert.equal((await w.lucht.verkoopZet('t', v.id, { stoelen: 9, prijs: 8000, aankomst: Object.assign({}, aankomst, { lng: null }) })).status, 400, 'een halve plek is geen plek');
});

test('de verkoop: een onbekende tijdzone krijgt zijn eigen melding, en een gate is per dag bezet', async () => {
  const w = wereld(), v = await w.vlucht('KL9', 5, '10:00'), plek = meer => Object.assign({ label: 'Halte', plaats: 'Porto', lat: 41, lng: -8, minuten: 60 }, meer), zone = 'Deze tijdzone kennen we niet. Schrijf hem zoals Europe/Lisbon.';
  const zet = async a => { const r = await w.lucht.verkoopZet('t', v.id, { stoelen: 9, prijs: 5000, aankomst: a }); return r.ok ? r.status : r.error; };
  for (const z of ['Europe/Lissabon', 'GMT+1', ['x'], 5]) assert.equal(await zet(plek({ zone: z })), zone, String(z));
  assert.match(await zet(plek({ label: '' })), /^Geef bij de aankomst een naam/); for (const z of ['Europe/Lisbon', null, undefined, '']) assert.equal(await zet(plek({ zone: z })), 200, String(z));
  const elders = m => w.lucht.eldersMaak('t', Object.assign({ nummer: 'E1', bestemming: 'Oslo', datum: dag(5), tijd: '09:00', stoelen: 9, prijs: 5000, vertrek: plek(), aankomst: plek() }, m));
  assert.equal((await elders({ vertrek: plek({ zone: 'Porto' }) })).error, zone); assert.equal((await elders({ vertrek: plek({ zone: 'Europe/Lisbon' }) })).ok, true);
  const naast = await w.vlucht('KL10', 5, '12:00'), later = await w.vlucht('KL11', 6, '12:00'); assert.equal(w.lucht.vluchtGate('t', v.id, 'A2').ok, true);
  assert.equal(w.lucht.vluchtGate('t', naast.id, 'A2').error, 'Gate A2 is die dag al bezet.'); assert.equal(w.lucht.vluchtGate('t', later.id, 'A2').ok, true, 'een dag later is hij vrij');
});

test('zolang niemand meldt dat hij weg is, blijft een vlucht nog een etmaal bij de verkoop staan, met wat er al stond', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-10T08:00:00Z') });
  const w = wereld(), v = await w.vlucht('KL9', 0, '10:00', 9, 5000), w2 = await w.vlucht('KL8', 0, '10:05', 9, 5000), kaal = await w.vlucht('KL7', 0, '10:10');   // tien uur hier is negen uur UTC
  const rij = async () => (await w.lucht.orderLijst()).verkoop.map(x => x.nummer + ' ' + x.opzet.airline).sort(), op = async at => { t.mock.timers.setTime(Date.parse(at)); return rij(); };
  await w.lucht.verkoopZet('t', v.id, { stoelen: 9, prijs: 5000, airline: 'Duinlijn' }); assert.deepEqual(await rij(), ['KL8 null', 'KL9 Duinlijn'], kaal.nummer + ' staat niet in de verkoop');
  assert.deepEqual(await op('2027-01-10T09:30:00Z'), ['KL8 null', 'KL9 Duinlijn'], 'de tijd is om, en hij staat er nog'); assert.equal((await maak(w, 'x', v, 1, 5000)).status, 404, 'te koop is hij niet meer');
  w.db.data.luchthaven.vluchten.find(x => x.id === w2.id).status = 'vertrokken'; assert.deepEqual(await rij(), ['KL9 Duinlijn'], 'wat weg is gemeld, is weg');
  assert.deepEqual(await op('2027-01-11T08:59:59Z'), ['KL9 Duinlijn']); assert.deepEqual(await op('2027-01-11T09:00:00Z'), []);
});

test('over HTTP: personeel verkoopt, het lid boekt en wijzigt, en de deuren zijn dicht voor de rest', async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-order-'));
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  try {
    const post = (pad, body, token) => fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) })
      .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
    const u = String(Date.now()).slice(-8);
    const lid = (await post('/api/auth/register', { name: 'Order Lid', email: 'or' + u + '@x.nl', phone: '06' + u, password: 'geheim123', geboortedatum: '1988-06-06', tier: 'rtg', pasApp: 'rtg' })).body.token;
    maakBetaaldRtgTestaccount(TMP, 'or' + u + '@x.nl');
    const man = (await post('/api/supplier/roster', { code: 'LUCHT' })).body.staff.find(m => m.role === 'manager');
    const ops = (await post('/api/supplier/login', { code: 'LUCHT', staffId: man.id, pin: '1234' })).body.token;
    const partner = (await post('/api/supplier/login', { username: 'rahul', password: 'Imran' })).body.token;
    const v = (await post('/api/lucht/vlucht/maak', { nummer: 'RT920', bestemming: 'Lissabon', datum: dag(20), tijd: '10:00' }, ops)).body.vlucht;
    const zet = { id: v.id, stoelen: 5, prijs: 14900 };
    assert.equal((await post('/api/lucht/verkoop/zet', zet, partner)).status, 403);
    assert.equal((await post('/api/lucht/verkoop/zet', zet, lid)).status, 401);
    assert.equal((await post('/api/lucht/verkoop/zet', zet, ops)).status, 200);
    const bord = (await post('/api/member/vluchten/bord', {}, lid)).body.vluchten.find(x => x.id === v.id).verkoop;
    const lijf = { id: v.id, aantal: 2, prijs: 14900, kenmerk: bord.kenmerk, idem: 'http-1' };
    assert.equal((await post('/api/member/vluchten/order/maak', lijf)).status, 401);
    assert.equal((await post('/api/member/vluchten/order/maak', lijf, lid)).status, 428, 'eerst de papieren');
    await post('/api/onboarding/paspoort', { nummer: 'NX1234567', vervaldatum: '2032-01-01', nationaliteit: 'Nederlandse', geboortedatum: '1988-06-06' }, lid);
    assert.equal((await post('/api/member/vluchten/order/maak', { ...lijf, kenmerk: undefined, idem: 'http-0' }, lid)).status, 409, 'zonder het kenmerk van het bord boekt er niets');
    const o = await post('/api/member/vluchten/order/maak', lijf, lid);
    assert.equal(o.status, 200, JSON.stringify(o.body));
    assert.match(o.body.order.betaling, /niets afgerekend/);
    assert.equal((await post('/api/member/vluchten/order/maak', lijf, lid)).body.order.id, o.body.order.id);
    const info = await post('/api/member/vluchten/reisinfo', { id: o.body.order.reizigers[0].boekingId }, lid);
    assert.equal(info.body.antwoorden.length, 6);
    assert.match(info.body.antwoorden[0].antwoord, /Portugal/);
    assert.match(info.body.antwoorden[0].antwoord, /01-01-2032/, 'de vervaldatum komt uit het eigen dossier');
    const p = await post('/api/member/vluchten/order/voorstel', { id: o.body.order.id, soort: 'reiziger-weg', nr: 2 }, lid);
    assert.deepEqual(p.body.voorstel.gevolgen, { regels: [], bijkomend: 0, stil: [] });
    const w = await post('/api/member/vluchten/order/wijzig', { id: o.body.order.id, soort: 'reiziger-weg', nr: 2, versie: 1, verschil: p.body.voorstel.verschil, kenmerk: p.body.voorstel.kenmerk, idem: 'http-2' }, lid);
    assert.equal(w.body.order.totaal, 14900);
    const staf = await post('/api/lucht/orders', {}, ops);
    assert.equal(staf.body.orders[0].reizigers, 1);
    assert.doesNotMatch(JSON.stringify(staf.body), /Order Lid|or\d+@x/);
    /* Elke route van dit domein, met een leeg lijf, een formulier en onzin: dat is
       een weigering of een leeg antwoord, nooit een storing. */
    const bron = fs.readFileSync(path.join(__dirname, '../server/routes/luchthaven.js'), 'utf8'), routes = [...bron.matchAll(/app\.post\('([^']+)', (\w+)/g)].map(m => [m[1], m[2] === 'auth' ? lid : ops]);
    assert.ok(routes.length > 30, 'alle routes: ' + routes.length);
    const raar = ['x'], onzin = JSON.stringify(Object.fromEntries(['id', 'status', 'soort', 'datum', 'tijd', 'vanaf', 'minuten', 'reden', 'gate', 'taak', 'baan', 'tag', 'code', 'aantal', 'prijs', 'stoelen', 'aankomst', 'vertrek', 'valuta', 'idem', 'heen', 'terug', 'naar', 'reizigers', 'keuzes', 'versie', 'nr', 'nummer', 'bestemming', 'categorie', 'vraag', 'rotatie', 'koffers', 'lounge'].map(k => [k, raar]).concat([['teksten', [{ toString: 'x' }, null, 5]]])));
    const kapot = [];
    await Promise.all(routes.flatMap(([pad, token]) => [[{}, undefined], [{ 'Content-Type': 'application/x-www-form-urlencoded' }, 'id=1&soort=x'], [{ 'Content-Type': 'application/json' }, onzin], [{ 'Content-Type': 'application/json' }, '[]']]
      .map(async ([kop, body]) => { const r = await fetch(srv.base + pad, { method: 'POST', headers: Object.assign({ Authorization: 'Bearer ' + token }, kop), body }); if (r.status >= 500) kapot.push([pad, r.status, String(body).slice(0, 20), (await r.text()).slice(0, 120)]); })));
    assert.deepEqual(kapot, []);
  } finally { await stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); }
});

const weeg = require('../server/kern/luchthaven/gevolgen-weeg').weeg;
const thuis = async (w, nummer, d, tijd, prijs, meer) => { const v = w.lucht.vluchtMaak('t', { nummer, soort: 'aankomst', bestemming: 'RTG Airport', datum: dag(d), tijd }).vlucht;
  assert.equal((await w.lucht.verkoopZet('t', v.id, Object.assign({ stoelen: 10, prijs, vertrek: { plaats: 'Lissabon', label: 'Portela', lat: 38.7, lng: -9.1, minuten: 180 } }, meer))).ok, true); return v; };

test('wat een andere heenreis doet, op de dag en op de minuut', () => {
  const v = (d, uur, duur, nummer = 'N1') => { const op = Date.UTC(2027, 2, d, uur), aan = duur == null ? null : op + duur * 3600000; return { nummer, datum: '2027-03-' + d, landt: new Date(aan || op).toISOString().slice(0, 10), vertrekAt: new Date(op).toISOString(), aankomstAt: aan && new Date(aan).toISOString() }; };
  const hotel = (van, tot) => ({ soort: 'verblijf', van: '2027-03-' + van, tot: '2027-03-' + tot }), om = (d, tijd) => ({ soort: 'agenda', van: '2027-03-' + d, tijd });
  assert.match(weeg(hotel(10, 14), v(10, 10, 3), v(14, 10, 3)).uitleg, /voorbij voordat u aankomt/, 'wie op de laatste dag aankomt, heeft er geen nacht meer');
  assert.match(weeg(hotel(10, 14), v(10, 10, 3), v('08', 10, 3)).uitleg, /2 nachten eerder/);
  assert.match(weeg(hotel(11, 14), v(10, 21, 6), v(11, 21, 6)).uitleg, /1 nacht later/, 'bij een nachtvlucht telt de dag van landen');
  const overstap = Object.assign(v(10, 10, 50, 'N1 + N2'), { overnacht: [{ plaats: 'Lyon', van: '2027-03-10', tot: '2027-03-11' }] });
  assert.match(weeg(hotel(10, 11), v(10, 10, 3), overstap).uitleg, /voorbij voordat u aankomt/, 'de oude reis had geen overstap: dit is het hotel op de bestemming');
  assert.equal(weeg(hotel(10, 11), overstap, overstap).uitkomst, 'klopt', 'en dit is het hotel bij de overstap');
  assert.match(weeg(om(12, '12:00'), v(10, 10, 3), v(12, 10, 3)).uitleg, /tijdens uw nieuwe vlucht/); assert.match(weeg(om(11, '09:00'), v(12, 10, 3), v(10, 10, 3)).uitleg, /al op reis/);
  assert.match(weeg(om(12, '20:00'), v(10, 10), v(12, 10)).uitleg, /niet hoe laat u landt/);
});

test('een vervanger die past, wat hij kost, en wat er niet dubbel in de lijst hoort', async () => {
  let boeking = null, vragen = [];
  const optie = (keuze, van, tot, totaal) => ({ keuze, titel: 'Kamer ' + keuze, van: dag(van), tot: dag(tot), totaal, was: 10000 }), kamer = (kenmerk, titel) => ({ soort: 'verblijf', titel, bestemming: 'Lissabon', van: dag(5), tot: dag(8), tijd: null, kenmerk });
  const w = wereld({ reiswereld: { komend: () => ({ stil: ['bagage'], komend: [kamer('duur', 'Duur'), kamer('gelijk', 'Gelijk'), kamer('aangevraagd', 'Al aangevraagd'), { soort: 'vlucht', titel: 'Deze vlucht zelf', van: dag(5), tijd: '10:00', kenmerk: boeking }] }) },
    verblijfHerstel: { vervangen: k => k === 'aangevraagd', eerder: () => null, opties: (key, k) => [optie('te-vroeg', 5, 6, 9000), optie(k, 6, 9, k === 'duur' ? 12000 : 10000)], vraag: (s, x) => { vragen.push([x.kenmerk, x.van, x.tot]); return x.kenmerk === 'duur' ? { error: 'De kamer is weg.', staat: true } : { ok: true, titel: 'Kamer gelijk' }; } } });
  const a = await w.vlucht('RT1', 5, '10:00', 4, 10000), b = await w.vlucht('RT2', 6, '10:00', 4, 10000), o = (await maak(w, 'x', a, 1, 10000)).order; boeking = o.reizigers[0].boekingId;
  const p = (await w.lucht.orderVoorstel(S('x'), o.id, { soort: 'verplaats', vluchtId: b.id })).voorstel, per = Object.fromEntries(p.gevolgen.regels.map(r => [r.titel, r]));
  assert.deepEqual([per.Duur.uitkomst, per.Duur.vervang.keuze, per.Gelijk.uitkomst], ['keuze', 'duur', 'gaat-mee'], 'duurder kiest het lid zelf, en wat ook niet past wordt niet voorgesteld');
  assert.ok(!per['Al aangevraagd'] && !per['Deze vlucht zelf']); assert.deepEqual(p.gevolgen.stil, ['reizen en verblijven'], 'een halve bron wordt genoemd');
  const wens = { soort: 'verplaats', vluchtId: b.id, versie: 1, verschil: 0, kenmerk: p.kenmerk, idem: idem(), vervang: [per.Duur.vervang, per.Gelijk.vervang] };
  const uit = await w.lucht.orderWijzig(S('x'), o.id, wens); assert.deepEqual([uit.vervangen.gevraagd, uit.vervangen.mislukt], [['Kamer gelijk'], ['De kamer is weg. Uw oude boeking staat er nog.']]);
  await w.lucht.orderWijzig(S('x'), o.id, wens); const dezelfde = [['duur', dag(6), dag(9)], ['gelijk', dag(6), dag(9)]]; assert.deepEqual(vragen, dezelfde.concat(dezelfde), 'een dubbele tik vraagt voor dezelfde dagen');
});

test('het vervoer: de kosten staan in het voorstel en in het akkoord, en alleen de heenreis raakt de ritten', async () => {
  const gezien = []; let kosten = 750;
  const w = wereld({ mobiliteitReis: { heelGevolg: () => ({ regels: [{ soort: 'rit', titel: 'Taxi', uitkomst: 'gaat-mee' }], bijkomend: kosten }), heelVolg: async (s, id, v) => { gezien.push(v && v.datum); return { verzet: 1, mislukt: [] }; } },
    reiswereld: { komend: () => ({ stil: [], komend: [{ soort: 'verblijf', titel: 'Hotel', van: dag(5), tot: dag(9), tijd: null, kenmerk: 'h' }] }) } });
  const a = await w.vlucht('RT1', 5, '10:00', 4, 10000), b = await w.vlucht('RT2', 6, '10:00', 4, 10000), t1 = await thuis(w, 'RT3', 10, '05:00', 10000), t2 = await thuis(w, 'RT4', 12, '18:00', 10000);
  const zoek = (await w.lucht.reisZoek(S('x'), { naar: 'Lissabon', datum: dag(5), terugDatum: dag(10) })), o = (await w.lucht.orderMaak(S('x'), 'C', { id: a.id, terug: t1.id, aantal: 1, prijs: 20000, kenmerk: zoek.heen.routes[0].kenmerk, terugKenmerk: zoek.terug.routes[0].kenmerk, idem: idem() })).order;
  const terug = { soort: 'verplaats', richting: 'terug', vluchtId: t2.id }, p = (await w.lucht.orderVoorstel(S('x'), o.id, terug)).voorstel;
  assert.equal(p.gevolgen.bijkomend, 0); assert.deepEqual(p.gevolgen.regels.map(r => r.titel), ['Hotel', 'Uw reisverzekering'], 'de ritten horen bij de heenreis'); assert.match(p.gevolgen.regels[0].uitleg, /3 nachten langer/);
  assert.equal((await w.lucht.orderWijzig(S('x'), o.id, Object.assign({ versie: 1, verschil: 0, kenmerk: p.kenmerk, idem: idem() }, terug))).ok, true); assert.deepEqual(gezien, [], 'een andere terugreis verzet geen rit');
  const heen = { soort: 'verplaats', vluchtId: b.id }, q = (await w.lucht.orderVoorstel(S('x'), o.id, heen)).voorstel; assert.equal(q.gevolgen.bijkomend, 750);
  kosten = 900; assert.match((await w.lucht.orderWijzig(S('x'), o.id, Object.assign({ versie: 2, verschil: 0, bijkomend: 750, kenmerk: q.kenmerk, idem: idem() }, heen))).error, /kosten van uw vervoer/); assert.deepEqual([w.bezet(a.id), w.bezet(b.id), gezien.length], [1, 0, 0], 'er is niets gewijzigd');
  assert.equal((await w.lucht.orderWijzig(S('x'), o.id, Object.assign({ versie: 2, verschil: 0, bijkomend: 900, kenmerk: q.kenmerk, idem: idem() }, heen))).ok, true);
  assert.equal((await akkoord(w, 'x', o.id, { soort: 'annuleer' }, { versie: 3, verschil: -20000, bijkomend: 900 })).ok, true); assert.deepEqual(gezien, [dag(6), null], 'bij annuleren vervallen de ritten');
});

test('de verzekering: een kapotte bron heet niet "kent RTG niet", en zonder vergoeding geen rechtstreekse betaling', async () => {
  let antwoord = () => { throw new Error('stuk'); };
  const w = wereld({ reispolis: { voorReis: () => antwoord() } }), a = await w.vlucht('RT1', 5, '10:00', 4, 10000), b = await w.vlucht('RT2', 6, '10:00', 4, 14000), o = (await maak(w, 'x', a, 1, 10000)).order;
  const regel = async () => (await w.lucht.orderVoorstel(S('x'), o.id, { soort: 'verplaats', vluchtId: b.id })).voorstel.gevolgen.regels.find(r => r.soort === 'verzekering').uitleg;
  assert.match(await regel(), /konden uw reisverzekering nu niet lezen/);
  antwoord = () => ({ verzekeraar: 'A', stand: 'antwoord', veranderd: false, onleesbaar: [], uitkomst: { totaal: 4000, verblijf: 0, onbekend: [], vergoed: 0, zelf: 4000, rechtstreeks: true, toelichting: 'Dit valt er niet onder.' } }); const nee = await regel(); assert.match(nee, /u betaalt zelf € 40,00/); assert.doesNotMatch(nee, /rechtstreeks/);
});

test('de visumtaak hangt aan de reis: erbij bij het boeken, mee bij het verplaatsen, weg bij het schrappen', async () => {
  const gebeurd = [], db = { data: {} }, vt = { bijBoeking: async (key, b) => { gebeurd.push(['erbij', b.vertrek]); return {}; }, bijAnnulering: async () => { gebeurd.push(['weg']); } };
  const { lucht } = maakLuchthaven({ db, save() {}, bewerkCollectie: async (naam, fn) => fn(db.data[naam] = db.data[naam] || {}), crypto, visumtaakVan: () => vt, kern: () => ({ notify: melding() }) });
  const vlucht = async (nummer, d) => { const v = lucht.vluchtMaak('t', { nummer, bestemming: 'Lissabon', datum: dag(d), tijd: '10:00' }).vlucht; await lucht.verkoopZet('t', v.id, { stoelen: 5, prijs: 10000 }); return v.id; };
  const a = await vlucht('RT1', 5), b = await vlucht('RT2', 6), o = (await maak({ lucht }, 'x', { id: a }, 1, 10000)).order; assert.deepEqual(gebeurd, [['erbij', dag(5)]]);
  assert.equal((await akkoord({ lucht }, 'x', o.id, { soort: 'verplaats', vluchtId: b }, { versie: 1, verschil: 0 })).ok, true); assert.deepEqual(gebeurd.slice(1), [['weg'], ['erbij', dag(6)]]);
  await lucht.vluchtStatus('t', b, 'geannuleerd'); assert.deepEqual(gebeurd.slice(3), [['weg']], 'een geschrapte vlucht vraagt geen visum meer');
});

test('valt de agenda even om, dan zet een tweede tik de visumtaak alsnog, en hoort elke reiziger toch dat zijn vlucht niet gaat', async () => {
  let stuk = true; const taken = [], weg = [], berichten = [], mag = () => { if (stuk) throw new Error('de agenda ligt eruit'); };
  const w = wereld({ notify: melding(key => berichten.push(key)) }, { bijBoeking: async (key, b) => { mag(); taken.push([key, b.ref]); return {}; }, bijAnnulering: async (key, ref) => { mag(); weg.push(ref); } }), a = await w.vlucht('RT1', 5, '10:00', 5, 10000);
  const een = await maak(w, 'x', a, 1, 10000, 'zelfde-tik'); assert.deepEqual([een.ok, taken], [true, []], 'de order staat er'); stuk = false;
  assert.equal((await maak(w, 'x', a, 1, 10000, 'zelfde-tik')).herhaald, true); assert.deepEqual([taken, w.bezet(a.id)], [[['x', een.order.reizigers[0].boekingId]], 1]);
  /* een hele reis vraagt na een weggevallen antwoord alleen of de order er is; ook dan komt de taak er */
  taken.length = 0; const zoek = idem => w.lucht.orderMaak(S('x'), 'C x', { id: a.id, aantal: 1, prijs: 10000, idem, zoek: true }); assert.equal((await zoek('zelfde-tik')).order.id, een.order.id);
  assert.deepEqual([taken, (await zoek('andere-tik')).status, w.bezet(a.id)], [[['x', een.order.reizigers[0].boekingId]], 404, 1], 'en wat er niet is, komt er ook niet');
  /* en bij een wijziging: de oude taak gaat eraf en de nieuwe erbij, ook als dat pas bij de tweede tik lukt */
  const b = await w.vlucht('RT2', 6, '10:00', 5, 10000), eerst = een.order.reizigers[0].boekingId; stuk = true; const wens = { soort: 'verplaats', vluchtId: b.id }, p = (await w.lucht.orderVoorstel(S('x'), een.order.id, wens)).voorstel, tik = () => w.lucht.orderWijzig(S('x'), een.order.id, { ...wens, versie: p.versie, verschil: p.verschil, kenmerk: p.kenmerk, idem: 'zelfde-wijziging' });
  const om = await tik(), nieuw = om.order.reizigers[0].boekingId; assert.deepEqual([om.ok, om.herhaald, taken.length, weg], [true, undefined, 1, []]); stuk = false;
  assert.deepEqual([(await tik()).herhaald, taken.slice(1), weg], [true, [['x', nieuw]], [eerst]]); assert.deepEqual([w.bezet(a.id), w.bezet(b.id)], [0, 1]);
  assert.equal((await maak(w, 'y', a, 1, 10000)).ok, true); assert.equal((await maak(w, 'z', a, 1, 10000)).ok, true); berichten.length = 0; stuk = true;
  const af = await w.lucht.vluchtStatus('t', a.id, 'geannuleerd'); assert.deepEqual([af.ok, af.gemeld, w.db.data.luchthaven.vluchten.find(v => v.id === a.id).status, berichten.sort()], [true, true, 'geannuleerd', ['y', 'z']]);
});

test('reisinformatie: grenzen, wat er misging en waar u heen moet', () => {
  const v = { nummer: 'RT1', bestemming: 'Lissabon', datum: '2027-01-10', tijd: '10:00', gate: 'A1', status: 'gepland', vertraging: null }, wijzer = { ok: true, naam: 'Portugal', visum: { tekst: 'vrij reizen' } };
  const op = (extra, moment = '2027-01-10T07:00:00Z') => Object.fromEntries(antwoorden({ b: { status: 'geboekt', koffers: [] }, v, security: [], wijzer, paspoortTot: null, alternatieven: [], ...extra, moment: Date.parse(moment) }).map(x => [x.id, x]));
  assert.match(op({ paspoortTot: '2027-01-10' }).mee.antwoord, /^Portugal: vrij reizen. Uw paspoort is geldig tot 10-01-2027/, 'op de laatste dag geldt het paspoort nog'); assert.match(op({}).mee.antwoord, /geldigheid van uw paspoort kennen we niet/);
  const elders = { ...v, soort: 'elders', verkoop: { vertrek: { plaats: 'Parijs' } } }; assert.deepEqual([op({ v: elders }).vlucht.stand, op({ v: elders }, '2027-01-10T09:01:00Z').vlucht.stand], ['verwachting', 'onbekend'], 'na de vertrektijd weten we het van elders niet meer');
  assert.match(op({ v: elders }).koffer.antwoord, /gaat niet door onze bagagekelder/); assert.match(op({ v: { ...v, status: 'boarding' }, b: { status: 'ingecheckt', koffers: [] } }).vlucht.doe, /Ga nu naar gate A1/); assert.match(op({ v: { ...v, status: 'boarding' } }).vlucht.doe, /inchecken is gesloten/, 'wie niet is ingecheckt sturen we niet naar de gate'); assert.match(op({ v: { ...v, status: 'vertrokken' } }).vlucht.antwoord, /is vertrokken/);
  assert.deepEqual([op({}).koffer.stand, op({ b: { status: 'ingecheckt', koffers: [] } }).koffer.stand], ['onbekend', 'zeker']); assert.match(op({ b: { status: 'ingecheckt', koffers: [{ tag: 'T', status: 'vermist' }] } }).koffer.doe, /bagagebalie/);
  const alternatieven = [{ nummer: 'RT9', datum: '2027-01-11', tijd: '12:00' }], weg = op({ v: { ...v, status: 'geannuleerd' }, alternatieven }); assert.match(weg.vlucht.antwoord, /gaat niet door/); assert.match(weg.hulp.antwoord, /omboeken naar RT9 op 11-01-2027 om 12:00/);
  assert.match(op({ alternatieven, overstap: { plaats: 'Parijs', minuten: 10, minimaal: 60, teKort: true, krap: true } }).hulp.antwoord, /omboeken naar RT9/); assert.doesNotMatch(op({ alternatieven }).hulp.antwoord, /omboeken/);
});

test('losse vluchten en het inchecken: alleen een vlucht van hier die nog openstaat, en alleen voor uzelf', async () => {
  const w = wereld(), los = (key, id) => w.lucht.boek(S(key), 'C ' + key, id), zet = (id, m) => Object.assign(w.db.data.luchthaven.vluchten.find(v => v.id === id), m);
  const a = await w.vlucht('RT1', 5, '10:00'), kom = w.lucht.vluchtMaak('t', { nummer: 'RT2', soort: 'aankomst', bestemming: 'RTG Airport', datum: dag(5), tijd: '12:00' }).vlucht;
  assert.equal((await los('x', kom.id)).status, 404, 'een aankomst'); const b = (await los('x', a.id)).boeking; assert.equal((await los('x', a.id)).status, 409, 'u staat er al op');
  assert.match((await w.lucht.incheck(S('x'), b.id, {})).error, /nog niet open/); await w.lucht.vluchtStatus('t', a.id, 'inchecken');
  assert.equal((await w.lucht.incheck(S('y'), b.id, {})).status, 404, 'de boeking van een ander'); await w.lucht.vluchtStatus('t', a.id, 'geannuleerd');
  assert.deepEqual((await w.lucht.mijnVeilig('x')).boekingen.map(x => x.status), ['geannuleerd'], 'een geschrapte vlucht is ook bij het lid weg'); zet(a.id, { status: 'inchecken' }); assert.match((await w.lucht.incheck(S('x'), b.id, {})).error, /kan niet worden ingecheckt/);
  zet(a.id, { status: 'vertrokken' }); assert.equal((await los('y', a.id)).status, 409, 'al vertrokken'); assert.equal((await w.lucht.vluchtStatus('t', a.id, 'geannuleerd')).status, 409, 'wat weg is schrapt niemand meer');
  const c = await w.vlucht('RT3', 6, '10:00', 5, 10000); await maak(w, 'x', c, 3, 10000); const mijn = (await w.lucht.mijnVeilig('x')).boekingen.filter(x => x.status === 'geboekt'); assert.deepEqual(mijn.map(x => x.reiziger).sort(), [1, 2, 3]);
  assert.deepEqual(w.db.data.luchthaven.boekingen.filter(x => x.vluchtId === c.id).map(x => x.codenaam).sort(), ['Codenaam x', 'Codenaam x · reiziger 2', 'Codenaam x · reiziger 3']);
});

test('de vluchtleiding: vertragingen tellen op, blijven binnen de dag, en geven een keer bericht', async () => {
  const w = wereld(), a = await w.vlucht('RT1', 5, '10:00'), b = await w.vlucht('RT2', 5, '11:00'); assert.equal((await w.lucht.vluchtVertraag('t', a.id, 721, 'x')).status, 400);
  await w.lucht.vluchtVertraag('t', a.id, 30, 'mist'); const v = (await w.lucht.vluchtVertraag('t', a.id, 20, 'mist')).vlucht; assert.deepEqual([v.tijd, v.vertraging.minuten], ['10:50', 50]);
  assert.equal(w.lucht.vluchtGate('t', b.id, 'A1').status, 409, 'die gate is die dag al bezet');
  const e = (await w.lucht.eldersMaak('t', { nummer: 'E1', bestemming: 'Oslo', datum: dag(5), tijd: '10:00', stoelen: 5, prijs: 1, vertrek: { plaats: 'Parijs', label: 'CDG', lat: 1, lng: 1 }, aankomst: { label: 'Oslo', lat: 2, lng: 2, minuten: 60 } })).vluchtId; assert.match(w.lucht.vluchtGate('t', e, 'B1').error, /geen gate/);
  await w.lucht.vluchtStatus('t', a.id, 'geannuleerd'); assert.equal((await w.lucht.vluchtVertraag('t', a.id, 30, 'x')).status, 409, 'wat geschrapt is heeft geen vertraging'); assert.equal((await w.lucht.vluchtStatus('t', a.id, 'gepland')).status, 409, 'en komt niet terug op het bord');
});

test('na het verplaatsen: de oude boeking is weg bij Mijn vluchten en telt nergens meer mee', async () => {
  const w = wereld(), a = await w.vlucht('RT1', 5, '10:00', 4, 10000), b = await w.vlucht('RT2', 6, '10:00', 4, 10000), o = (await maak(w, 'x', a, 1, 10000)).order;
  assert.equal((await akkoord(w, 'x', o.id, { soort: 'verplaats', vluchtId: b.id }, { versie: 1, verschil: 0 })).ok, true);
  const mijn = async () => (await w.lucht.mijnVeilig('x')).boekingen.map(x => x.vlucht.id); assert.deepEqual(await mijn(), [b.id], 'wat vervangen is staat er niet meer');
  const l = w.db.data.luchthaven; l.koffers.push({ tag: 'T1', vluchtId: a.id, boekingId: l.boekingen.find(x => x.vluchtId === a.id).id, status: 'ingecheckt' }); assert.deepEqual((await mijn()).sort(), [a.id, b.id].sort(), 'tenzij er nog een koffer op staat');
});

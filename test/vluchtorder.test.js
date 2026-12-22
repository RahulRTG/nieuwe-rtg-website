/* De vluchtorder en de reisinformatie (kern/luchthaven/orders.js, reisinfo.js),
   rechtstreeks op de kern en over HTTP. Wat hier bewezen wordt:
   - een stoel wordt nooit dubbel verkocht, ook niet bij duizenden gelijktijdige
     orders en verplaatsingen door elkaar;
   - een voorstel verandert niets, en een wijziging gaat alleen door als versie
     en prijsverschil nog kloppen;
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
const { antwoorden, vertrek } = require('../server/kern/luchthaven/reisinfo');

const dag = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const S = key => ({ key });
let teller = 0;
const idem = () => 'idem-' + (++teller);

/* De collectietransactie zoals de opslag haar belooft: een voor een, en bij een
   fout niets bewaard. Met een echte wachtbeurt ertussen, zodat gelijktijdige
   orders ook werkelijk door elkaar aankomen. */
function wereld(kern) {
  const db = { data: {} };
  let rij = Promise.resolve();
  const bewerkCollectie = (naam, fn) => (rij = rij.catch(() => {}).then(async () => {
    await null;
    const kopie = structuredClone(db.data[naam] || {});
    const uit = fn(kopie);
    db.data[naam] = kopie;
    return uit;
  }));
  const { lucht } = maakLuchthaven({ db, save() {}, bewerkCollectie, crypto, visumtaakVan: () => null,
    kern: () => Object.assign({ reiswereld: { komend: () => ({ komend: [], stil: [] }) }, ervaringLid: { agendaVoor: () => ({ dagen: [] }) },
      agenda: { lijst: () => [] }, mobiliteitReis: { heelGevolg: () => ({ regels: [], bijkomend: 0 }), heelVolg: async () => ({ verzet: 0, mislukt: [] }) } }, kern) });
  const vlucht = async (nummer, d, tijd, stoelen, prijs, bestemming) => {
    const v = lucht.vluchtMaak('t', { nummer, bestemming: bestemming || 'Lissabon', datum: dag(d), tijd }).vlucht;
    if (stoelen) assert.equal((await lucht.verkoopZet('t', v.id, { stoelen, prijs })).ok, true);
    return v;
  };
  const bezet = id => db.data.luchthaven.boekingen.filter(b => b.vluchtId === id && b.status !== 'geannuleerd').length;
  return { db, lucht, vlucht, bezet };
}
const maak = (w, key, v, aantal, prijs, i) => w.lucht.orderMaak(S(key), 'Codenaam ' + key, { id: v.id, aantal, prijs, idem: i || idem() });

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
  const uit = await Promise.all(orders.map((o, i) => w.lucht.orderWijzig(S('v' + i), o.order.id,
    { soort: 'verplaats', vluchtId: b.id, versie: 1, verschil: 6000, idem: idem() })));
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
  const wens = { soort: 'verplaats', vluchtId: b.id, versie: p.versie, verschil: p.verschil };
  assert.equal((await w.lucht.orderWijzig(S('x'), o.id, { ...wens, idem: idem() })).status, 409, 'een andere prijs dan getoond gaat niet door');
  assert.equal(w.bezet(a.id), 2);
  const sleutel = idem(), goed = { ...wens, verschil: 20000, idem: sleutel };
  assert.equal((await w.lucht.orderWijzig(S('x'), o.id, goed)).order.totaal, 40000);
  const nog = await w.lucht.orderWijzig(S('x'), o.id, goed);
  assert.equal(nog.herhaald, true);
  assert.equal(nog.order.versie, 2, 'een dubbele tik wijzigt een keer');
  assert.equal((await w.lucht.orderWijzig(S('x'), o.id, { ...goed, soort: 'annuleer' })).status, 409);
});

test('een reiziger afmelden, de hele order annuleren, en de plaatsen komen vrij', async () => {
  const w = wereld(), a = await w.vlucht('RT905', 5, '10:00', 4, 10000);
  const o = (await maak(w, 'x', a, 3, 10000)).order;
  const weg = await w.lucht.orderWijzig(S('x'), o.id, { soort: 'reiziger-weg', nr: 2, versie: 1, verschil: -10000, idem: idem() });
  assert.equal(weg.order.totaal, 20000);
  assert.equal(w.bezet(a.id), 2);
  assert.equal((await w.lucht.orderWijzig(S('x'), o.id, { soort: 'annuleer', versie: 2, verschil: -20000, idem: idem() })).order.status, 'geannuleerd');
  assert.equal(w.bezet(a.id), 0);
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
  const om = await w.lucht.orderWijzig(S('x'), o.id, { soort: 'verplaats', vluchtId: b.id, versie: 1, verschil: 0, idem: idem() });
  assert.equal(om.order.totaal, 20000);
  assert.ok(om.order.reizigers.every(r => r.status === 'geboekt'));
  const mijn = await w.lucht.mijnVeilig('x');
  assert.equal(mijn.boekingen.filter(x => x.koffers.length).length, 1, 'de koffer van de oude vlucht blijft zichtbaar');
});

test('de grenzen: een ander lid, een oude prijs, te weinig stoelen, buiten de order om', async () => {
  const w = wereld(), a = await w.vlucht('RT909', 5, '10:00', 4, 10000);
  const sleutel = idem(), o = (await maak(w, 'x', a, 2, 10000, sleutel)).order;
  assert.equal((await maak(w, 'x', a, 2, 10000, sleutel)).order.id, o.id, 'dubbele tik: dezelfde order');
  assert.equal((await maak(w, 'x', a, 3, 10000, sleutel)).status, 409);
  assert.equal((await w.lucht.orderVoorstel(S('y'), o.id, { soort: 'annuleer' })).status, 404);
  assert.equal((await w.lucht.orderWijzig(S('y'), o.id, { soort: 'annuleer', versie: 1, verschil: -20000, idem: idem() })).status, 404);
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
  const r = await w.lucht.orderWijzig(S('x'), o.id, { soort: 'verplaats', vluchtId: b.id, versie: 1, verschil: 0, idem: idem() });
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
    const lijf = { id: v.id, aantal: 2, prijs: 14900, idem: 'http-1' };
    assert.equal((await post('/api/member/vluchten/order/maak', lijf)).status, 401);
    assert.equal((await post('/api/member/vluchten/order/maak', lijf, lid)).status, 428, 'eerst de papieren');
    await post('/api/onboarding/paspoort', { nummer: 'NX1234567', vervaldatum: '2032-01-01', nationaliteit: 'Nederlandse', geboortedatum: '1988-06-06' }, lid);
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
    const w = await post('/api/member/vluchten/order/wijzig', { id: o.body.order.id, soort: 'reiziger-weg', nr: 2, versie: 1, verschil: p.body.voorstel.verschil, idem: 'http-2' }, lid);
    assert.equal(w.body.order.totaal, 14900);
    const staf = await post('/api/lucht/orders', {}, ops);
    assert.equal(staf.body.orders[0].reizigers, 1);
    assert.doesNotMatch(JSON.stringify(staf.body), /Order Lid|or\d+@x/);
  } finally { await stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); }
});

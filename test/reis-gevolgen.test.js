/* WAT EEN ANDERE VLUCHT DOET MET DE REST VAN DE REIS (kern/luchthaven/gevolgen*.js)
   en wat RTG daarna aanvraagt (kern/verblijf/vervang.js, kern/ervaring/tafel-vervang.js).
   Wat hier bewezen wordt:
   - de nacht bepaalt de zin: een landing midden in de nacht, een nacht bij een
     overstap, een nacht voor het vertrek en een verblijf dat bij iets anders hoort;
   - wat RTG zoekt is wat er bij de nieuwe reis past, met een vaste terugreis of
     een volgend verblijf als eind;
   - schuift de reis twee keer, dan loopt er een aanvraag; schuift hij terug, dan
     wordt die ingetrokken en blijft de eerste boeking staan;
   - gaat er iemand niet mee, dan rekent het vervoer met wie er overblijft.
   Draai los: node --test test/reis-gevolgen.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const melding = require('./lib/meldingstub');
const crypto = require('node:crypto');
const { maakLuchthaven } = require('../server/kern/luchthaven');
const V = require('../server/kern/luchthaven/verbinding');
const { maakReiswereld } = require('../server/kern/reiswereld');
const { weeg } = require('../server/kern/luchthaven/gevolgen-weeg');
const { weegTerug } = require('../server/kern/luchthaven/gevolgen-terug');

const dag = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const S = { key: 'lid', tier: 'rtg' };
const plek = (label, meer) => Object.assign({ label, lat: 40, lng: 1 }, meer);
let teller = 0;

/* ---- de nacht bepaalt de zin ---- */
const D = n => '2099-03-' + String(n).padStart(2, '0');
/* Een reis die op dag `d` om `tijd` gaat en op `landt` aankomt; `slaapt` is de eerste nacht. */
const reis = (d, meer) => Object.assign({ datum: D(d), tijd: '10:00', landt: D(d), slaapt: D(d), vertrekAt: D(d) + 'T09:00:00.000Z', aankomstAt: D(d) + 'T11:00:00.000Z', uitStad: 'Ibiza', inStad: 'Porto', overnacht: [] }, meer);
const kamer = (van, tot, bestemming = 'Porto') => ({ soort: 'verblijf', van: D(van), tot: D(tot), bestemming });
const wens = (van, tot) => ({ van: D(van), tot: D(tot) });

test('een landing midden in de nacht telt bij de nacht ervoor, en wie pas vanaf die dag boekte houdt dat', () => {
  const nacht = d => reis(d - 1, { tijd: '23:00', landt: D(d), slaapt: D(d - 1) });
  assert.equal(weeg(kamer(10, 13), reis(10), nacht(11)).uitkomst, 'klopt', 'u landt om twee uur: de kamer van de tiende is nodig');
  assert.deepEqual(weeg(kamer(10, 13), reis(10), nacht(12)).wens, wens(11, 14), 'een nacht later, en niet twee');
  assert.equal(weeg(kamer(11, 13), nacht(11), reis(11)).uitkomst, 'klopt', 'geboekt vanaf de dag van landen: overdag landen past ook');
  assert.match(weeg(kamer(11, 13), nacht(11), reis(12)).uitleg, /^U komt 1 nacht later aan/);
});
test('eerder of later: alleen de eerste nacht schuift, en het eind ligt vast als er iets op volgt', () => {
  assert.deepEqual(weeg(kamer(10, 13), reis(10), reis(11), false).wens, wens(11, 14), 'zonder terugreis: evenveel nachten');
  assert.deepEqual(weeg(kamer(10, 13), reis(10), reis(11), true).wens, wens(11, 13), 'met een terugreis blijft het eind staan');
  assert.deepEqual(weeg(kamer(10, 13), reis(10), reis(8), true).wens, wens(8, 13));
  assert.match(weeg(kamer(10, 13), reis(10), reis(8), true).uitleg, /^U bent er 2 nachten eerder/);
  assert.equal(weeg(kamer(12, 15), reis(10), reis(8), true).uitkomst, 'klopt', 'een tweede verblijf begint niet eerder');
  assert.equal(weeg(kamer(12, 15), reis(10), reis(11), true).uitkomst, 'klopt');
  const weg = weeg(kamer(10, 12), reis(10), reis(13), true); assert.match(weg.uitleg, /voorbij voordat u aankomt/); assert.equal(weg.wens, undefined, 'er past niets meer voor het vaste eind');
});
test('een kamer die bij een eerdere wijziging bleef staan telt nog, een kamer ergens anders niet', () => {
  assert.match(weeg(kamer(10, 16), reis(12), reis(14), true).uitleg, /^U komt 4 nachten later aan/, 'gerekend vanaf wat er geboekt is');
  assert.match(weeg(kamer(10, 13), reis(12), reis(14), true).uitleg, /voorbij voordat u aankomt/);
  assert.equal(weeg(kamer(1, 28, 'Ibiza'), reis(12), reis(14), true).uitkomst, 'klopt', 'de kamer waar u woont blijft gewoon staan');
});
test('een nacht bij de overstap hoort bij die overstap', () => {
  const lyon = (a, b) => ({ plaats: 'Lyon', van: D(a), tot: D(b) }), oud = reis(10, { landt: D(11), slaapt: D(11), overnacht: [lyon(10, 11)] }), k = kamer(10, 11, 'Lyon');
  assert.deepEqual(weeg(k, oud, reis(12, { landt: D(13), slaapt: D(13), overnacht: [lyon(12, 13)] })).wens, wens(12, 13));
  assert.match(weeg(k, oud, reis(10)).uitleg, /nacht bij de overstap niet meer. Annuleer de kamer/);
  assert.equal(weeg(k, oud, reis(10, { landt: D(12), slaapt: D(12), overnacht: [lyon(10, 11)] })).uitkomst, 'klopt', 'alleen het stuk erna schoof');
  assert.deepEqual(weeg(kamer(11, 14), oud, reis(12, { landt: D(13), slaapt: D(13), overnacht: [lyon(12, 13)] }), true).wens, wens(13, 14), 'de kamer op de bestemming volgt de landing');
  const terug = reis(20, { uitStad: 'Porto', inStad: 'Ibiza', overnacht: [lyon(20, 21)] });
  assert.match(weegTerug(kamer(20, 21, 'Lyon'), terug, reis(21, { uitStad: 'Porto', inStad: 'Ibiza' })).uitleg, /overstap niet meer/, 'ook op de terugweg');
});
test('een kamer voor het vertrek loopt tot de dag dat u gaat', () => {
  const k = kamer(9, 10, 'Ibiza');
  assert.deepEqual(weeg(k, reis(10), reis(12)).wens, wens(9, 12)); assert.match(weeg(k, reis(10), reis(12)).uitleg, /^U blijft 2 nachten langer/);
  assert.match(weeg(k, reis(10), reis(9)).uitleg, /al vertrokken/);
  assert.equal(weeg(k, reis(10), reis(10, { tijd: '18:00' })).uitkomst, 'klopt');
});
test('een andere terugreis: langer, korter, en wat er daarna begint', () => {
  const terug = d => reis(d, { uitStad: 'Porto', inStad: 'Ibiza' });
  assert.deepEqual(weegTerug(kamer(10, 14), terug(14), terug(16)).wens, wens(10, 16));
  assert.deepEqual(weegTerug(kamer(10, 14), terug(14), terug(13)).wens, wens(10, 13));
  assert.match(weegTerug(kamer(10, 14), terug(12), terug(11)).uitleg, /^U vertrekt 3 nachten eerder/, 'die kamer liep al te lang door; dan nu ook');
  assert.equal(weegTerug(kamer(10, 14), terug(12), terug(13)).uitkomst, 'klopt', 'later weg maakt dat niet erger');
  assert.equal(weegTerug(kamer(5, 25, 'Ibiza'), terug(14), terug(13)).uitkomst, 'klopt', 'de kamer thuis');
  assert.match(weegTerug(kamer(14, 18, 'Rome'), terug(14), terug(15)).uitleg, /nog niet terug: u landt 1 nacht later/);
  assert.equal(weegTerug(kamer(15, 18, 'Rome'), terug(14), terug(15)).uitkomst, 'klopt');
});

/* ---- de hele weg: voorstel, akkoord, aanvraag en het antwoord van de zaak ---- */
function wereld(vervoer) {
  const huis = (code, price, city = 'Porto') => ({ code, name: 'Huis ' + code, type: 'hotel', city, rooms: [{ id: 'r', name: 'Kamer', price, available: true }] });
  const eten = code => ({ code, name: 'Eten ' + code, type: 'restaurant', city: 'Porto', tables: [{ seats: 4 }] }), zaken = [huis('A', 100), huis('B', 90), huis('C', 300), huis('THUIS', 80, 'Ibiza'), eten('T1'), eten('T2')];
  const db = { data: { suppliers: zaken, verblijven: [], reserveringen: [] } }, stil = () => {}, berichten = [], vind = c => zaken.find(s => s.code === c), kern = { db, findSupplier: vind };
  let rij = Promise.resolve();
  const bewerkCollectie = (naam, fn) => (rij = rij.catch(() => {}).then(async () => { await null; const k = structuredClone(db.data[naam] || {}), uit = fn(k); db.data[naam] = k; return uit; }));
  const notify = melding((key, m) => berichten.push(m.body));
  Object.assign(kern, require('../server/kern/verblijf')({ db, save: stil, crypto, schoon: (x, n) => String(x || '').slice(0, n), findSupplier: vind, notify, notifySupplier: stil, sseToSupplier: stil, sseToCustomer: stil }));
  const tafels = () => db.data.reserveringen, reserveer = (s, c, b) => { const r = Object.assign({ id: 't' + (++teller), customerKey: s.key, customerCodename: c, supplierName: vind(b.supplierCode).name, status: 'aangevraagd' }, b); tafels().push(r); return { ok: true, reservering: r }; };
  const tafel = require('../server/kern/ervaring/tafel-vervang')({ db, save: stil, findSupplier: vind, notify, vandaag: () => dag(0) }, { reserveer, annuleer: (k, id) => { tafels().find(r => r.id === id).status = 'geannuleerd'; return { ok: true }; } });
  kern.ervaringLid = { tafelHerstel: tafel.tafelHerstel, agendaVoor: key => ({ dagen: [{ items: tafels().filter(r => r.customerKey === key && ['aangevraagd', 'bevestigd'].includes(r.status)).map(r => ({ soort: 'reservering', titel: r.supplierName, datum: r.datum, tijd: r.tijd, ref: r.id, zaak: r.supplierCode })) }] }) };
  Object.assign(kern, { agenda: { lijst: () => [] }, notify, mobiliteitReis: vervoer || { heelGevolg: () => ({ regels: [], bijkomend: 0 }), heelVolg: async () => ({ verzet: 0, mislukt: [] }) } });
  kern.lucht = maakLuchthaven({ db, save: stil, bewerkCollectie, crypto, visumtaakVan: () => null, kern: () => kern }).lucht;
  Object.assign(kern, maakReiswereld({ kern }));
  const goed = r => { assert.ok(r.ok, JSON.stringify(r)); return r; }, lucht = kern.lucht;
  const weg = async (d, tijd = '10:00') => { const v = goed(lucht.vluchtMaak('t', { nummer: 'H' + (++teller), bestemming: 'Porto', datum: dag(d), tijd })).vlucht; goed(await lucht.verkoopZet('t', v.id, { stoelen: 50, prijs: 10000, aankomst: plek('Porto', { minuten: 120 }) })); return v.id; };
  const thuis = async d => { const v = goed(lucht.vluchtMaak('t', { nummer: 'T' + (++teller), soort: 'aankomst', bestemming: 'RTG Airport', datum: dag(d), tijd: '18:00' })).vlucht; goed(await lucht.verkoopZet('t', v.id, { stoelen: 50, prijs: 10000, vertrek: plek('Porto', { plaats: 'Porto', minuten: 120 }) })); return v.id; };
  const kenmerk = id => (id ? V.kenmerk(V.verbinding(db.data.luchthaven, id)) : undefined);
  const boek = async (id, m = {}) => goed(await lucht.orderMaak(S, 'Zwaluw', Object.assign({ id, aantal: 1, prijs: m.terug ? 20000 : 10000, kenmerk: kenmerk(id), terugKenmerk: kenmerk(m.terug), idem: 'g' + (++teller) }, m))).order.id;
  const slaap = (code, a, b) => { const v = goed(kern.verblijfBoek(S, 'Zwaluw', { supplierCode: code, roomId: 'r', aankomst: dag(a), vertrek: dag(b) })).verblijf; goed(kern.verblijfBeslis(vind(code), v.id, 'bevestig')); return v.id; };
  const kijk = async (id, w) => goed(await lucht.orderVoorstel(S, id, Object.assign({ soort: 'verplaats' }, w))).voorstel;
  const doe = async (id, w, kies) => { const p = await kijk(id, w), b = Object.assign({ soort: 'verplaats', versie: p.versie, verschil: p.verschil, kenmerk: p.kenmerk, bijkomend: p.gevolgen.bijkomend, idem: 'w' + (++teller), vervang: p.gevolgen.regels.filter(kies || (r => r.uitkomst === 'gaat-mee' && r.vervang)).map(r => r.vervang) }, w);
    const uit = goed(await lucht.orderWijzig(S, id, b)); return Object.assign(uit, { nogEens: () => lucht.orderWijzig(S, id, b) }); };
  /* wat er nu staat, als code:aankomst-vertrek status, in dagen vanaf vandaag */
  const dagen = d => Math.round((Date.parse(d) - Date.parse(dag(0))) / 86400000);
  const staat = () => db.data.verblijven.filter(v => ['aangevraagd', 'bevestigd'].includes(v.status)).map(v => v.supplierCode + ':' + dagen(v.aankomst) + '-' + dagen(v.vertrek) + ' ' + v.status).sort();
  const besluit = (code, actie) => { const v = db.data.verblijven.find(x => x.supplierCode === code && x.status === 'aangevraagd'); return goed(kern.verblijfBeslis(vind(code), v.id, actie)); };
  return { kern, db, lucht, weg, thuis, boek, slaap, kijk, doe, staat, besluit, tafels, tafel, reserveer, berichten, zaken };
}
const kamerRij = p => p.gevolgen.regels.filter(r => r.soort === 'verblijf');

test('twee keer verschuiven: er loopt een aanvraag, en de eerste boeking blijft tot het ja', async () => {
  const w = wereld(), a = await w.weg(10), b = await w.weg(11), c = await w.weg(13), id = await w.boek(a); w.slaap('A', 10, 13);
  const r = kamerRij(await w.kijk(id, { vluchtId: b }))[0];
  assert.deepEqual([r.uitkomst, r.tot, r.vervang.keuze, r.vervang.van, r.vervang.tot, r.vervang.totaal], ['gaat-mee', dag(13), 'A:r', dag(11), dag(14), 30000]);
  const een = await w.doe(id, { vluchtId: b }); assert.deepEqual([een.vervangen.gevraagd, een.vervangen.mislukt], [['Huis A, Kamer'], []]);
  await een.nogEens(); assert.deepEqual(w.staat(), ['A:10-13 bevestigd', 'A:11-14 aangevraagd'], 'een dubbele tik vraagt niets dubbel');
  const twee = kamerRij(await w.kijk(id, { vluchtId: c })); assert.equal(twee.length, 1, 'alleen de aanvraag telt, niet ook de boeking die zij vervangt'); assert.deepEqual([twee[0].van, twee[0].vervang.van, twee[0].vervang.tot], [dag(11), dag(13), dag(16)]);
  await w.doe(id, { vluchtId: c }); assert.deepEqual(w.staat(), ['A:10-13 bevestigd', 'A:13-16 aangevraagd'], 'de vorige aanvraag is ingetrokken');
  w.besluit('A', 'bevestig'); assert.deepEqual(w.staat(), ['A:13-16 bevestigd'], 'pas nu vervalt de eerste');
});
test('terug naar de eerste vlucht: de aanvraag gaat eraf, ook als RTG al bij een volgend huis vroeg', async () => {
  for (const nee of [false, true]) {
    const w = wereld(), a = await w.weg(10), b = await w.weg(11), id = await w.boek(a); w.slaap('A', 10, 13); await w.doe(id, { vluchtId: b });
    if (nee) { w.besluit('A', 'weiger'); assert.deepEqual(w.staat(), ['A:10-13 bevestigd', 'B:11-14 aangevraagd']); }
    const r = kamerRij(await w.kijk(id, { vluchtId: a })); assert.equal(r.length, 1); assert.equal(r[0].uitkomst, 'gaat-mee'); assert.match(r[0].uitleg, /eerdere boeking past weer/);
    const uit = await w.doe(id, { vluchtId: a }); assert.deepEqual([uit.vervangen.hersteld, uit.vervangen.gevraagd, uit.vervangen.mislukt], [['Huis A, Kamer'], [], []]);
    assert.deepEqual(w.staat(), ['A:10-13 bevestigd'], 'er kan geen huis meer ja zeggen op de verkeerde dag');
  }
});
test('zegt een zaak ja voordat het lid terugschuift, dan staat er eerlijk dat de eerste weg is', async () => {
  const w = wereld(), a = await w.weg(10), b = await w.weg(11), id = await w.boek(a); w.slaap('A', 10, 13); await w.doe(id, { vluchtId: b });
  const p = await w.kijk(id, { vluchtId: a }); w.besluit('A', 'bevestig');
  const uit = w.kern.verblijfHerstel.vraag(S, p.gevolgen.regels.find(r => r.vervang).vervang);
  assert.equal(uit.status, 409); assert.match(uit.error, /intussen bevestigd en uw eerdere kamer is vervallen/); assert.equal(uit.staat, undefined, 'dan zeggen we niet dat de oude er nog staat');
});
test('met een terugreis: het eind blijft staan, en een latere terugreis vraagt een langere kamer', async () => {
  const w = wereld(), a = await w.weg(10), b = await w.weg(11), t = await w.thuis(14), t2 = await w.thuis(16), id = await w.boek(a, { terug: t }); w.slaap('A', 10, 14);
  assert.deepEqual([dag(11), dag(14)], (r => [r.van, r.tot])(kamerRij(await w.kijk(id, { vluchtId: b }))[0].vervang), 'niet een nacht te lang na de terugvlucht');
  const later = kamerRij(await w.kijk(id, { richting: 'terug', vluchtId: t2 }))[0];
  assert.deepEqual([later.uitkomst, later.vervang.van, later.vervang.tot, later.vervang.totaal, later.vervang.was], ['keuze', dag(10), dag(16), 60000, 40000], 'langer kost meer, dus kiest het lid');
  assert.deepEqual((await w.doe(id, { richting: 'terug', vluchtId: t2 })).vervangen.gevraagd, [], 'wat meer kost gaat nooit vanzelf mee');
  const nog = kamerRij(await w.kijk(id, { richting: 'terug', vluchtId: t })); assert.equal(nog[0].uitkomst, 'klopt');
  await w.doe(id, { richting: 'terug', vluchtId: t }); await w.doe(id, { richting: 'terug', vluchtId: t2 }, r => r.vervang); w.besluit('A', 'bevestig'); assert.deepEqual(w.staat(), ['A:10-16 bevestigd']);
});
test('een kamer na de terugreis hoort er niet bij, en een kamer daarvoor wel, ook na veertien dagen', async () => {
  const w = wereld(), a = await w.weg(10), b = await w.weg(11), t = await w.thuis(40), id = await w.boek(a, { terug: t }); w.slaap('A', 30, 40); w.slaap('B', 45, 47); w.slaap('THUIS', 9, 10);
  const rijen = kamerRij(await w.kijk(id, { vluchtId: b })); assert.deepEqual(rijen.map(r => r.van).sort(), [dag(30), dag(9)].sort());
  assert.match(rijen.find(r => r.van === dag(9)).uitleg, /RTG vraagt dit|1 nacht langer/);
  const t2 = await w.thuis(46), late = kamerRij(await w.kijk(id, { richting: 'terug', vluchtId: t2 }));
  assert.deepEqual(late.map(r => r.van).sort(), [dag(30), dag(45)], 'de nieuwe terugreis raakt ook het verblijf dat daarna komt');
});
test('een tafel schuift met de landing mee en komt terug; na de terugvlucht zoekt RTG er geen', async () => {
  const w = wereld(), a = await w.weg(10), b = await w.weg(11), t = await w.thuis(14), id = await w.boek(a, { terug: t });
  const tafel = d => { const r = w.reserveer(S, 'Zwaluw', { supplierCode: 'T1', datum: dag(d), tijd: '20:00', personen: 2 }).reservering; r.status = 'bevestigd'; return r; }, eerst = tafel(10), laatst = tafel(13);
  const rijen = async v => (await w.kijk(id, { vluchtId: v })).gevolgen.regels.filter(r => r.soort === 'reservering'), r = await rijen(b);
  assert.deepEqual(r.map(x => [x.van, x.uitkomst, x.vervang ? x.vervang.van : null]), [[dag(10), 'gaat-mee', dag(11)], [dag(13), 'klopt', null]]);
  await w.doe(id, { vluchtId: b }); const loopt = w.tafels().filter(x => x.status === 'aangevraagd'); assert.deepEqual(loopt.map(x => [x.datum, x.vervangt]), [[dag(11), eerst.id]]);
  assert.match((await rijen(a))[0].uitleg, /eerdere boeking past weer/); assert.deepEqual((await w.doe(id, { vluchtId: a })).vervangen.hersteld, ['Eten T1, tafel voor 2']);
  assert.deepEqual([eerst.status, laatst.status, loopt[0].status], ['bevestigd', 'bevestigd', 'geannuleerd']);
  const v = w.kern.ervaringLid.tafelHerstel; assert.equal(v.vraag(S, { kenmerk: eerst.id, keuze: 'terug' }).status, 409, 'er valt niets in te trekken');
  /* een tafel op de avond van de terugvlucht: een dag later is het lid al weg */
  const w2 = wereld(), a2 = await w2.weg(10), b2 = await w2.weg(12), t2 = await w2.thuis(12 + 1), id2 = await w2.boek(a2, { terug: t2 });
  w2.reserveer(S, 'Zwaluw', { supplierCode: 'T1', datum: dag(11), tijd: '20:00', personen: 2 });
  const na = (await w2.kijk(id2, { vluchtId: b2 })).gevolgen.regels.find(x => x.soort === 'reservering'); assert.deepEqual([na.uitkomst, na.vervang], ['zelf', undefined], 'twee dagen later is na de terugvlucht');
});
test('een vlucht terug naar huis botst ook; en vervalt de reis, dan staan aanvraag en boeking er allebei', async () => {
  const w = wereld(), a = await w.weg(10), b = await w.weg(11), id = await w.boek(a); w.slaap('A', 10, 13); await w.doe(id, { vluchtId: b });
  const thuis = w.lucht.vluchtMaak('t', { nummer: 'X9', soort: 'aankomst', bestemming: 'RTG Airport', datum: dag(11), tijd: '10:30' }).vlucht; w.db.data.luchthaven.boekingen.push({ id: 'los', key: 'lid', vluchtId: thuis.id, status: 'geboekt', koffers: [] });
  assert.ok((await w.kijk(id, { vluchtId: a })).gevolgen.regels.some(r => r.soort === 'vlucht' && r.titel === 'X9'), 'een losse vlucht naar huis staat ook in de lijst');
  assert.equal(kamerRij(await w.kijk(id, { soort: 'annuleer' })).length, 2);
});

test('gaat er iemand niet mee, dan staan de kamer en de tafel voor het oude aantal in beeld', async () => {
  const w = wereld(), a = await w.weg(10), id = await w.boek(a, { aantal: 3 }), v = w.slaap('A', 10, 13); w.slaap('B', 40, 42);
  const kamer = w.db.data.verblijven.find(x => x.id === v); kamer.personen = 3;
  for (const personen of [3, 2]) w.reserveer(S, 'Zwaluw', { supplierCode: 'T' + (4 - personen), datum: dag(11), tijd: '20:00', personen });
  const zonderAantal = w.kern.ervaringLid.agendaVoor; w.kern.ervaringLid.agendaVoor = key => { const r = zonderAantal(key); r.dagen[0].items.forEach(i => { i.personen = w.tafels().find(x => x.id === i.ref).personen; }); return r; };
  const p = await w.kijk(id, { soort: 'reiziger-weg', nr: 3 }), rijen = p.gevolgen.regels.map(r => [r.titel, r.van, r.uitkomst, r.uitleg]);
  assert.deepEqual(rijen.map(r => r.slice(0, 3)).sort(), [['Eten T1', dag(11), 'nakijken'], ['Kamer', dag(10), 'nakijken']].sort(), 'een tafel voor twee past nog, en een kamer weken later hoort niet bij deze reis');
  assert.ok(rijen.every(r => /staat voor 3 personen/.test(r[3])));
  assert.equal((await w.doe(id, { soort: 'reiziger-weg', nr: 3 }, () => false)).vervangen, undefined, 'RTG wijzigt hier zelf niets');
  assert.deepEqual(w.staat(), ['A:10-13 bevestigd', 'B:40-42 bevestigd']);
});
test('gaat er iemand niet mee, dan rekent het vervoer met wie er overblijft, en kosten gaan niet stil door', async () => {
  const gezien = [], vervoer = { heelGevolg: (key, o, v, n) => { gezien.push([!!v, n]); return { regels: n < 3 ? [{ soort: 'rit', titel: 'Taxi 2', uitkomst: 'gaat-mee', van: null, kosten: 750, uitleg: 'Er reizen minder mensen mee.' }] : [], bijkomend: n < 3 ? 750 : 0 }; },
    heelVolg: async (s, o, v, n) => { gezien.push(['volg', n]); return { verzet: 1, mislukt: [] }; } };
  const w = wereld(vervoer), a = await w.weg(10), id = await w.boek(a, { aantal: 3 });
  const p = await w.kijk(id, { soort: 'reiziger-weg', nr: 3 }); assert.deepEqual([p.gevolgen.bijkomend, p.gevolgen.regels.map(r => r.titel)], [750, ['Taxi 2']]); assert.deepEqual(gezien.at(-1), [true, 2], 'de vlucht blijft, met twee reizigers');
  const wil = { soort: 'reiziger-weg', nr: 3, versie: p.versie, verschil: p.verschil, kenmerk: p.kenmerk, idem: 'weg1' };
  assert.equal((await w.lucht.orderWijzig(S, id, wil)).status, 409, 'zonder de kosten te hebben gezien gaat het niet door');
  const uit = await w.lucht.orderWijzig(S, id, Object.assign(wil, { bijkomend: 750 })); assert.deepEqual([uit.vervoer, uit.order.reizigers.filter(x => !x.weg).length], [{ verzet: 1, mislukt: [] }, 2]); assert.deepEqual(gezien.at(-1), ['volg', 2]);
});

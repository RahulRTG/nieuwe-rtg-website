/* EEN REISNUMMER, EEN OVERZICHT, EN DE VERZEKERAAR DENKT MEE
   (kern/reisoverzicht.js, kern/reispolis.js). Wat hier bewezen wordt:
   - elke dienst van een reis staat onder een nummer, met stand en geld;
   - na een nee van een zaak staat er wat er op die dagen wel kan;
   - zonder ja van het lid ziet de verzekeraar niets, en vooraf ziet het lid
     precies wat er weggaat; namen van hotels gaan nooit mee;
   - alleen de eigen verzekeraar antwoordt, en nooit zonder uitleg;
   - ontkoppelen haalt de gestuurde lijst weg;
   - wat RTG niet weet is onbekend en nooit nul, en elk bedrag zegt waar het
     vandaan komt;
   - een antwoord geldt voor de bedragen en de verzekeraar van toen: verandert er
     een, dan noemt RTG geen bedrag en is het een nieuwe vraag;
   - na het akkoord telt alleen wat het lid echt koos en echt betaalde;
   - over HTTP ziet het lid in elke stap zelf waar zijn polis en zijn vraag
     staan, en een gast ziet niets.
   Draai los: node --test test/reispolis.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, maakBetaaldRtgTestaccount } = require('./helper');
const { verdeel, maakReispolis } = require('../server/kern/reispolis');
const melding = require('./lib/meldingstub');
const { maakReisoverzicht } = require('../server/kern/reisoverzicht');
const gevolgRegel = require('../server/kern/luchthaven/gevolgen-polis');
const dag = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

test('verdelen: nooit meer dan het maximum, nooit iets dat niet gedekt is', () => {
  const o = { kosten: { vlucht: 5000, rit: 1000, verblijf: 20000 }, totaal: 26000 };
  assert.deepEqual(verdeel(o, { dekt: { vlucht: true, rit: false, verblijf: true }, max: 100000 }), { vergoed: 25000, zelf: 1000 });
  assert.deepEqual(verdeel(o, { dekt: { vlucht: true, rit: true, verblijf: true }, max: 6000 }), { vergoed: 6000, zelf: 20000 });
  assert.deepEqual(verdeel(o, { dekt: {}, max: 0 }), { vergoed: 0, zelf: 26000 });
  const alles = { dekt: { vlucht: true, rit: true, verblijf: true }, max: 100000 };
  assert.deepEqual(verdeel({ kosten: { vlucht: 5000, rit: null, verblijf: 700 }, totaal: 5700 }, alles), { vergoed: 5700, zelf: 0 }, 'een onbekende post telt nergens mee');
  assert.deepEqual(verdeel(o, alles, { vlucht: 5000, rit: 1000, verblijf: 0 }), { vergoed: 6000, zelf: 0 }, 'een kamer die het lid niet nam is geen kostenpost');
  assert.deepEqual(verdeel(o, alles, { vlucht: 5000, rit: 1000, verblijf: 30000 }), { vergoed: 26000, zelf: 10000 }, 'meer dan er is voorgelegd is nooit toegezegd');
});

/* Twee verzekeraars en een lid, zonder server. `nu` is wat een andere vlucht op
   dit moment kost, `over` wat het reisoverzicht weet. */
function wereld() {
  const w = { tijdens: null,   // wat er gebeurt terwijl een vraag nog rekent
    nu: { verschil: 2500, bijkomend: 500, kamer: 9000, stil: [] }, over: { stil: [], reis: { bedrag: 18000 } }, verblijven: [], lid: [], zaak: [] };
  const db = { data: { suppliers: [{ code: 'A', name: 'Verzekeraar A' }, { code: 'B', name: 'Verzekeraar B' }] } };
  const o = { id: 'or_1234567890ab', versie: 1, status: 'actief', totaal: 10000, vlucht: { id: 'v1', bestemming: 'Porto', datum: dag(5) }, alternatieven: [{ id: 'v2', datum: dag(6), tijd: '10:00' }], historie: [] };
  const kern = { lucht: { mijnOrders: async key => ({ orders: key === 'lid' ? [o] : [] }), orderVoorstel: async () => (w.nu.dicht ? { status: 409, error: 'Vol.' } : { ok: true, voorstel: { verschil: w.nu.verschil, gevolgen: { bijkomend: w.nu.bijkomend, stil: w.nu.stil, regels: [{ soort: 'verblijf', titel: 'Hotel Geheim', uitkomst: 'keuze', vervang: { totaal: w.nu.kamer, was: 8000 } }] } } }) },
    reisoverzicht: async () => { if (w.tijdens) await w.tijdens(); return { stil: w.over.stil, reizen: w.over.reis ? [Object.assign({ orderId: o.id }, w.over.reis)] : [] }; }, mijnVerblijven: () => w.verblijven };
  let n = 0; const kan = () => { if (w.stil) throw new Error('de opslag is weg'); };   // `w.stil`: er komt geen bericht door
  const { reispolis: p } = maakReispolis({ kern, db, bewerkCollectie: async (naam, werk) => werk(db.data[naam] || (db.data[naam] = {})), crypto: { randomBytes: () => ({ toString: () => 'x' + (++n) }) }, schoon: (v, m) => String(v == null ? '' : v).trim().slice(0, m), keyVanCodenaam: async c => (c === 'Zwaluw' ? { key: 'lid' } : null), notify: melding((key, m) => w.lid.push(m.body), kan), notifySupplier: melding((code, m) => w.zaak.push(code + ': ' + m.title), kan) });
  const S = { key: 'lid' }, vraag = b => p.vraag(S, Object.assign({ orderId: o.id }, b));
  const koppel = async (code, van = 0, tot = 30) => { const r = await p.nodigUit(code, { codenaam: 'Zwaluw', van: dag(van), tot: dag(tot) }); assert.ok(r.ok, r.error); await p.koppel('lid', { id: r.polis.id, ja: true }); return r.polis; };
  const stuur = async () => { const k = await vraag(), r = await vraag({ akkoord: true, versie: k.versie, controle: k.controle }); assert.ok(r.ok, r.error); return r.vraag; };
  /* de regel die het lid bij zijn voorstel leest, bij de prijzen van nu */
  const regel = (id = 'v2') => gevolgRegel({ polisVan: () => p })('lid', { orderId: o.id, versie: o.versie, oud: { datum: dag(5) }, nieuw: id && { id }, verschil: w.nu.verschil }, { rit: w.nu.stil.includes('vervoer') ? null : w.nu.bijkomend, kamers: w.nu.stil.includes('reizen en verblijven') ? null : [w.nu.kamer - 8000] });
  /* het akkoord op een andere vlucht, zoals kern/luchthaven/order-wijzig het meldt */
  const kies = async (id, wens = {}, uit = {}) => { o.versie++; o.vlucht = Object.assign({}, o.vlucht, { id }); o.historie.push({ was: o.totaal, wordt: o.totaal + w.nu.verschil }); o.totaal += w.nu.verschil;
    await p.koos('lid', Object.assign({ vluchtId: id, bijkomend: w.nu.bijkomend }, wens), Object.assign({ ok: true, order: o, vervoer: { verzet: 1, mislukt: [] } }, uit)); };
  return Object.assign(w, { p, o, db, kern, S, vraag, koppel, stuur, regel, kies });
}
const ja = { dekt: { vlucht: true }, max: 2000, toelichting: 'De vlucht is gedekt.' };

test('de verzekeraar ziet niets zonder ja, en een andere verzekeraar nooit', async () => {
  const w = wereld(), { p, o, db, vraag, regel, kies } = w;
  assert.equal((await p.nodigUit('A', { codenaam: 'Niemand', van: dag(0), tot: dag(30) })).status, 404);
  assert.equal((await p.nodigUit('A', { codenaam: 'Zwaluw', van: dag(9), tot: dag(3) })).status, 400);
  const pol = (await p.nodigUit('A', { codenaam: 'Zwaluw', van: dag(0), tot: dag(30) })).polis;
  assert.equal((await p.nodigUit('A', { codenaam: 'Zwaluw', van: dag(0), tot: dag(30) })).status, 409, 'geen tweede uitnodiging');
  assert.equal((await vraag()).status, 409, 'uitgenodigd is niet gekoppeld');
  assert.equal((await p.koppel('ander', { id: pol.id, ja: true })).status, 404);
  assert.equal((await p.koppel('lid', { id: pol.id, ja: true })).ok, true);
  const voor = JSON.stringify(db.data), kijk = await vraag();
  assert.equal(JSON.stringify(db.data), voor, 'bekijken stuurt niets'); assert.equal(kijk.waarde, 18000);
  assert.deepEqual(kijk.opties[0].kosten, { vlucht: 2500, rit: 500, verblijf: 1000 });
  assert.equal(kijk.opties[0].bron, 'de verkoop van de vlucht, de annuleervoorwaarden van de ritten en de kamerprijzen', 'de extra kosten zeggen waar ze vandaan komen, zonder naam van een zaak');
  const c = kijk.controle; assert.equal((await vraag({ akkoord: true, versie: 9, controle: c })).status, 409, 'andere versie dan het lid zag');
  assert.match((await vraag({ akkoord: true, versie: 1, controle: 'oud' })).error, /bedragen zijn intussen veranderd/, 'andere bedragen dan het lid zag');
  assert.equal(JSON.stringify(db.data), voor, 'een geweigerde vraag stuurt niets');
  const [een, twee] = await Promise.all([vraag({ akkoord: true, versie: 1, controle: c }), vraag({ akkoord: true, versie: 1, controle: c })]);
  assert.equal(een.vraag.reden, 'eigen-wens');
  assert.equal(een.vraag.id, twee.vraag.id, 'een dubbele tik is een vraag');
  const zicht = await p.overzicht('A'); assert.equal(zicht.vragen.length, 1); assert.doesNotMatch(JSON.stringify(zicht), /Hotel Geheim|"lid"/);
  assert.doesNotMatch(JSON.stringify(zicht), /or_1234567890ab|orderId|"v[12]"/, 'geen sleutels van RTG'); assert.equal(zicht.vragen[0].opties[0].nr, 1);
  assert.equal((await p.overzicht('B')).vragen.length, 0); assert.equal((await p.antwoord('B', { id: een.vraag.id, ...ja })).status, 404);
  assert.equal((await p.antwoord('A', { id: een.vraag.id, dekt: {} })).status, 400, 'geen nee zonder reden');
  assert.equal((await p.antwoord('A', { id: een.vraag.id, dekt: { vlucht: true }, toelichting: 'x' })).status, 400, 'geen ja zonder bedrag');
  assert.equal((await p.antwoord('A', { id: een.vraag.id, ...ja })).ok, true);
  /* Hetzelfde nog eens sturen is geen tweede antwoord: niets verandert en het lid krijgt geen tweede bericht. Iets anders sturen kan niet meer. */
  const na = JSON.stringify([db.data, w.lid]); assert.deepEqual(await p.antwoord('A', { id: een.vraag.id, ...ja }), { ok: true, herhaald: true });
  for (const anders of [{ max: ja.max + 1 }, { rechtstreeks: !ja.rechtstreeks }, { toelichting: 'Iets anders.' }, { dekt: { rit: true } }]) assert.equal((await p.antwoord('A', { id: een.vraag.id, ...ja, ...anders })).status, 409, JSON.stringify(anders));
  assert.equal(JSON.stringify([db.data, w.lid]), na);
  const nu = { orderId: o.id, versie: 1, vluchtId: 'v2', datum: dag(5), verschil: 2500, rit: 500, kamers: [1000] };
  assert.deepEqual(p.voorReis('lid', nu).uitkomst, { totaal: 4000, verblijf: 1000, onbekend: [], rechtstreeks: false, toelichting: 'De vlucht is gedekt.', vergoed: 2000, zelf: 2000 });
  assert.match(regel().uitleg, /Extra kosten € 40,00\. De verzekeraar zegt € 20,00 toe; u betaalt zelf € 20,00\./);
  o.versie = 2; assert.equal((await p.mijn('lid')).vragen[0].stand, 'vervallen'); assert.equal(p.voorReis('lid', Object.assign(nu, { versie: 2 })).uitkomst, null); assert.doesNotMatch(regel().uitleg, /€/);
  o.versie = 1; await kies('v2'); assert.equal((await p.mijn('lid')).vragen[0].stand, 'gekozen'); assert.equal((await p.overzicht('A')).kpi.toegezegd, 2000);
  await p.koppel('lid', { id: pol.id, ja: false });
  assert.equal((await p.overzicht('A')).vragen.length, 0); assert.doesNotMatch(JSON.stringify(db.data.reispolis), /"kosten"|toelichting|18000/);
  assert.equal((await p.koppel('lid', { id: pol.id, ja: true })).status, 409);
});

test('een lid dat intussen zijn account verwijderde, krijgt geen uitnodiging meer op zijn sleutel', async () => {
  const db = { data: { suppliers: [] } };
  const kern = { accounts: { getUserById: id => (id === 8 ? { id } : null) } };
  const { reispolis: p } = maakReispolis({ kern, db, bewerkCollectie: async (naam, werk) => werk(db.data[naam] || (db.data[naam] = {})), crypto: { randomBytes: () => ({ toString: () => 'x' }) },
    schoon: String, keyVanCodenaam: async c => ({ key: c === 'Weg' ? 'user-7' : 'user-8' }), notify: melding(() => {}), notifySupplier: melding(() => {}) });
  const nodig = codenaam => p.nodigUit('A', { codenaam, van: dag(0), tot: dag(3) });
  assert.equal((await nodig('Weg')).status, 404);
  assert.equal(JSON.stringify(db.data).includes('"polissen":[{'), false, 'er staat niets op zijn sleutel');
  assert.equal((await nodig('Hier')).ok, true);
});

test('losgekoppeld terwijl de vraag nog rekent: er gaat niets naar de verzekeraar', async () => {
  const w = wereld(), { p, db, vraag } = w, pol = await w.koppel('A');
  const kijk = await vraag(), voor = JSON.stringify(db.data.reispolis.lid.vragen);
  w.tijdens = () => { w.tijdens = null; return p.koppel('lid', { id: pol.id, ja: false }); };
  const r = await vraag({ akkoord: true, versie: kijk.versie, controle: kijk.controle });
  assert.equal(r.status, 409); assert.match(r.error, /intussen losgekoppeld\. Er is niets gestuurd/);
  assert.equal(JSON.stringify(db.data.reispolis.lid.vragen), voor); assert.deepEqual((await p.overzicht('A')).vragen, []);
});

test('wat RTG niet kan lezen is onbekend en nooit nul, en beide partijen lezen dat', async () => {
  const w = wereld(), { p, vraag } = w, pol = await w.koppel('A'), eerst = await vraag();
  assert.deepEqual([eerst.waarde, eerst.waardeMist], [18000, []], 'alles gelezen: dan is het de waarde van de hele reis');
  w.nu.stil = ['vervoer']; const rit = await vraag();
  assert.deepEqual([rit.opties[0].kosten, rit.opties[0].totaal, rit.opties[0].bron], [{ vlucht: 2500, rit: null, verblijf: 1000 }, 3500, 'de verkoop van de vlucht en de kamerprijzen']);
  assert.notEqual(rit.controle, eerst.controle, 'een akkoord op de volledige lijst geldt niet voor een lijst met een gat');
  assert.equal((await vraag({ akkoord: true, versie: 1, controle: eerst.controle })).status, 409);
  w.nu.stil = ['tafels en evenementen', 'reizen en verblijven', 'vervoer']; w.nu.bijkomend = 0; const kaal = (await vraag()).opties[0];
  assert.deepEqual([kaal.kosten, kaal.goedkoper, kaal.totaal, kaal.bron], [{ vlucht: 2500, rit: null, verblijf: null }, { vlucht: 0, verblijf: null }, 2500, 'de verkoop van de vlucht']);

  w.over = { stil: ['verblijven', 'vervoer'], reis: { bedrag: 10000, zonderBedrag: 2 } };
  const mist = ['hotels (nu niet te lezen)', 'vervoer (nu niet te lezen)', '2 onderdelen zonder bekend bedrag'], v = await w.stuur();
  assert.deepEqual([v.waarde, v.waardeMist], [10000, mist]);
  const bij = (await p.overzicht('A')).vragen[0]; assert.deepEqual([bij.waarde, bij.waardeMist, bij.opties[0].kosten.rit], [10000, mist, null], 'de verzekeraar ziet hetzelfde gat');
  assert.ok((await p.antwoord('A', { id: v.id, dekt: { vlucht: true, rit: true, verblijf: true }, max: 50000, rechtstreeks: true, toelichting: 'Alles is gedekt.' })).ok);
  assert.deepEqual([w.regel().uitkomst, /zegt € 25,00 toe; u betaalt zelf € 0,00\. Onbekend en niet meegeteld: de kosten van uw vervoer en een andere kamer\./.test(w.regel().uitleg)], ['nakijken', true], w.regel().uitleg);
  await p.koppel('lid', { id: pol.id, ja: false }); const weg = (await p.mijn('lid')).vragen[0];
  assert.deepEqual([weg.stand, weg.waarde, weg.waardeMist, weg.opties], ['ingetrokken', null, [], []], 'ontkoppelen haalt ook weg wat er miste');

  w.over = { stil: [], reis: null }; await w.koppel('A');
  assert.equal((await vraag()).waarde, null, 'een reis die in het overzicht ontbreekt heeft geen bekende waarde, ook niet die van de vlucht alleen');
});

test('wat goedkoper wordt staat er als feit naast en gaat niet stil van de extra kosten af', async () => {
  const w = wereld(); await w.koppel('A'); w.nu.verschil = -2000; w.nu.kamer = 7000;
  const { kosten, goedkoper, totaal } = (await w.vraag()).opties[0];
  assert.deepEqual([kosten, goedkoper, totaal], [{ vlucht: 0, rit: 500, verblijf: 0 }, { vlucht: 2000, verblijf: 1000 }, 500]);
});

test('verandert de prijs, dan noemt RTG geen bedrag meer en is het een nieuwe vraag', async () => {
  const w = wereld(), { p, vraag, regel } = w; await w.koppel('A');
  const een = await w.stuur(); assert.equal((await vraag()).vraag.id, een.id, 'zonder verandering blijft het dezelfde vraag');
  assert.ok((await p.antwoord('A', { id: een.id, ...ja })).ok); assert.match(regel().uitleg, /€ 20,00 toe/);
  const oud = 'De prijs is veranderd sinds uw vraag. Vraag het opnieuw.';
  w.nu.bijkomend = 900; assert.deepEqual([regel().uitkomst, regel().uitleg], ['nakijken', oud], 'de rit kost nu iets anders'); w.nu.bijkomend = 500;
  w.nu.kamer = 9500; assert.deepEqual([regel().uitkomst, regel().uitleg], ['nakijken', oud], 'de andere kamer kost nu iets anders'); w.nu.kamer = 9000; assert.match(regel().uitleg, /€ 20,00 toe/);
  /* niet te lezen is geen andere prijs, en ook geen antwoord dat nog zeker klopt */
  for (const [stil, wat] of [[['vervoer'], 'uw vervoer'], [['reizen en verblijven'], 'een andere kamer'], [['vervoer', 'reizen en verblijven'], 'uw vervoer en een andere kamer'], [['tafels en evenementen'], null]]) { w.nu.stil = stil; const r = regel();
    if (wat) assert.deepEqual([r.uitkomst, r.uitleg], ['nakijken', 'We konden de kosten van ' + wat + ' nu niet lezen. Daarom weten we niet of het antwoord van uw verzekeraar nog klopt.']); else assert.match(r.uitleg, /€ 20,00 toe/); }
  w.nu.stil = [];
  w.nu.verschil = 28000; assert.deepEqual([regel().uitkomst, regel().uitleg], ['nakijken', oud], 'de vlucht kost nu iets anders');
  const kijk = await vraag(); assert.deepEqual([kijk.herhaald, kijk.vorige, kijk.opties[0].kosten.vlucht], [undefined, true, 28000], 'de lopende vraag houdt een nieuwe niet tegen');
  assert.equal((await p.mijn('lid')).vragen[0].stand, 'antwoord', 'bekijken laat de oude vraag met rust');
  const twee = await w.stuur(); assert.deepEqual((await p.mijn('lid')).vragen.map(v => [v.id, v.stand]), [[twee.id, 'open'], [een.id, 'vervallen']]);

  /* de verzekeraar antwoordt nooit op een oude prijs, en het lid hoort het */
  w.nu.kamer = 9900; w.lid.length = 0; const laat = await p.antwoord('A', { id: twee.id, ...ja });
  assert.equal(laat.status, 409); assert.match(laat.error, /prijzen zijn veranderd sinds deze vraag/); assert.match(w.lid.join(), /Vraag het opnieuw/);
  const na = (await p.mijn('lid')).vragen[0]; assert.deepEqual([na.stand, na.antwoord], ['vervallen', null]); assert.equal((await p.overzicht('A')).kpi.open, 0);
  /* wat nu niet te lezen of niet te kiezen is, zegt niets over de prijs */
  const drie = await w.stuur(); w.nu.stil = ['vervoer', 'reizen en verblijven']; w.nu.bijkomend = 0; assert.ok((await p.antwoord('A', { id: drie.id, ...ja })).ok);
  w.nu.stil = []; w.nu.verschil = 100; const vier = await w.stuur(); w.nu.dicht = true; assert.ok((await p.antwoord('A', { id: vier.id, ...ja })).ok);
});

test('komt er geen bericht door, dan gaat het koppelen, vragen en antwoorden gewoon door en staat het bij allebei', async () => {
  const w = wereld(); w.stil = true; await w.koppel('A'); const v = await w.stuur();
  assert.deepEqual((await w.p.overzicht('A')).vragen.map(x => x.id), [v.id]); assert.equal((await w.p.antwoord('A', { id: v.id, dekt: { vlucht: true }, max: 2500, rechtstreeks: false, toelichting: 'Extra kosten.' })).ok, true);
  assert.equal((await w.p.mijn('lid')).vragen[0].stand, 'antwoord'); assert.deepEqual([w.lid, w.zaak], [[], []]);
});

test('de nieuwste vraag telt, ook als twee servers hun lijsten andersom samenvoegen', async () => {
  const w = wereld(), { p, db } = w, ids = []; await w.koppel('A');
  for (let i = 0; i < 45; i++) { w.nu.verschil = 2500 + i; ids.unshift((await w.stuur()).id); }
  const lijst = () => db.data.reispolis.lid.vragen; assert.deepEqual(lijst().map(v => v.id), ids.slice(0, 40), 'de oudste vallen weg');
  lijst().forEach((v, i) => { v.at = new Date(Date.UTC(2026, 0, 1, 0, 0, -i)).toISOString(); }); lijst().reverse();
  assert.equal((await p.mijn('lid')).vragen[0].id, ids[0]);
  const bij = await p.overzicht('A'); assert.deepEqual([bij.vragen[0].id, bij.kpi.open], [ids[0], 1], 'de verzekeraar ziet er tien, en de open vraag zit daarbij');
  await w.koppel('B'); const b = await w.stuur(); assert.deepEqual(lijst().map(v => v.id), [b.id, ...ids.slice(0, 39)], 'ook nu valt de oudste weg');
  lijst().reverse(); assert.equal(w.regel().titel, 'Reisverzekering bij Verzekeraar B', 'wie het laatst gevraagd is staat bij het voorstel');
});

test('een akkoord geldt voor de verzekeraar die op het scherm stond', async () => {
  const w = wereld(), { p, vraag } = w; await w.koppel('A');
  const kijk = await vraag(); assert.equal(kijk.verzekeraar, 'Verzekeraar A'); await w.koppel('B');
  const r = await vraag({ akkoord: true, versie: kijk.versie, controle: kijk.controle }); assert.equal(r.status, 409); assert.match(r.error, /verzekeraar is een andere/);
  assert.deepEqual([(await p.overzicht('A')).vragen, (await p.overzicht('B')).vragen], [[], []], 'er ging niets naar een van beide');
});

test('alleen wat het lid echt koos telt, en dat blijft staan zolang die vlucht in de order zit', async () => {
  const alles = { dekt: { vlucht: true, rit: true, verblijf: true }, max: 50000, toelichting: 'Alles is gedekt.' }, kamer = { soort: 'verblijf', kenmerk: 'k1', keuze: 'HX:r2', totaal: 1, was: 99999 };
  const gekozen = async (wens, uit, wijs) => { const w = wereld(), { p } = w; await w.koppel('A'); const v = await w.stuur(); assert.ok((await p.antwoord('A', { id: v.id, ...alles })).ok);
    w.verblijven = [{ id: 'k2', vervangt: 'k1', status: 'aangevraagd', totaal: 90 }, { id: 'k1', status: 'bevestigd', totaal: 80 }]; if (wijs) wijs(w); await w.kies('v2', wens, uit);
    const x = (await p.mijn('lid')).vragen[0], z = (await p.overzicht('A')), o = x.opties[0]; return { w, stand: x.stand, rij: [o.kosten, o.totaal, o.vergoed, o.zelf], toegezegd: z.kpi.toegezegd }; };
  const zonder = await gekozen({}); assert.deepEqual([zonder.stand, zonder.rij, zonder.toegezegd], ['gekozen', [{ vlucht: 2500, rit: 500, verblijf: 0 }, 3000, 3000, 0], 3000], 'de kamer stond uit, dus daarvoor is niets betaald en niets toegezegd');
  const met = await gekozen({ vervang: [kamer, kamer] }); assert.deepEqual([met.rij, met.toegezegd], [[{ vlucht: 2500, rit: 500, verblijf: 1000 }, 4000, 4000, 0], 4000], 'de prijs komt uit het verblijf zelf en telt een keer');
  const mislukt = await gekozen({ vervang: [kamer] }, {}, w => { w.verblijven.shift(); }); assert.equal(mislukt.toegezegd, 3000, 'een kamer die er niet kwam kost niets');
  const rit = await gekozen({}, { vervoer: { verzet: 0, mislukt: ['Uw vervoer kon nu niet worden bijgewerkt.'] } }); assert.deepEqual(rit.rij, [{ vlucht: 2500, rit: 0, verblijf: 0 }, 2500, 2500, 0], 'een rit die niet is verzet kostte niets');
  const half = await gekozen({}, { vervoer: { verzet: 1, mislukt: ['Taxi: deze rit is al begonnen.'] } }); assert.deepEqual([half.rij[0].rit, half.rij[1]], [null, 2500], 'maar half gelukt: dan weten we het bedrag niet');
  const duurder = await gekozen({}, {}, w => { w.nu.verschil = 9000; }); assert.deepEqual([duurder.stand, duurder.toegezegd], ['vervallen', 0], 'bij een andere prijs dan is voorgelegd is er niets toegezegd');
  /* daarna een terugreis erbij (de order verandert, de vlucht niet), en dan een andere vlucht */
  const { w } = zonder, stand = async () => [(await w.p.mijn('lid')).vragen[0].stand, (await w.p.overzicht('A')).kpi.toegezegd];
  w.o.versie++; w.o.terug = { id: 'v9' }; assert.deepEqual(await stand(), ['gekozen', 3000]);
  w.o.versie++; w.o.vlucht = Object.assign({}, w.o.vlucht, { id: 'v3' }); assert.deepEqual(await stand(), ['vervallen', 0]);
  /* gekozen voordat er een antwoord was: dan is er niets toegezegd */
  const kaal = wereld(); await kaal.koppel('A'); await kaal.stuur(); await kaal.kies('v2'); assert.equal((await kaal.p.mijn('lid')).vragen[0].stand, 'vervallen');
  const niets = wereld(); await niets.kies('v2'); assert.equal(niets.db.data.reispolis, undefined, 'wie niets voorlegde, krijgt ook geen lege kaart');
});

test('betaalt het lid zelf iets, dan staat de regel bij nakijken, met de reden van de verzekeraar', async () => {
  const lees = async a => { const w = wereld(); await w.koppel('A'); const v = await w.stuur(); assert.ok((await w.p.antwoord('A', Object.assign({ id: v.id }, a))).ok); return w.regel(); };
  const nee = await lees({ dekt: {}, toelichting: 'Een eigen wens is niet gedekt.' });
  assert.equal(nee.uitkomst, 'nakijken'); assert.match(nee.uitleg, /zegt € 0,00 toe; u betaalt zelf € 40,00.*De verzekeraar schrijft: Een eigen wens is niet gedekt\./);
  const deel = await lees(ja); assert.equal(deel.uitkomst, 'nakijken'); assert.match(deel.uitleg, /schrijft: De vlucht is gedekt\./);
  const alles = await lees({ dekt: { vlucht: true, rit: true, verblijf: true }, max: 4000, rechtstreeks: true, toelichting: 'Alles.' });
  assert.equal(alles.uitkomst, 'klopt'); assert.match(alles.uitleg, /€ 10,00 voor een andere kamer\. Dat geldt alleen als u die kamer aanzet\. Hij wil de zaken rechtstreeks betalen\.$/);
});

test('een nieuwe uitnodiging mag zodra de dagen niet overlappen, en verdringt nooit een koppeling', async () => {
  const w = wereld(), { p, db } = w, nodig = (code, van, tot) => p.nodigUit(code, { codenaam: 'Zwaluw', van: dag(van), tot: dag(tot) });
  const een = await w.koppel('A', 0, 30); assert.equal((await nodig('A', 30, 60)).status, 409, 'dag 30 zit in allebei');
  const v = await w.stuur(), twee = await nodig('A', 31, 400); assert.ok(twee.ok, twee.error); assert.ok((await nodig('B', 0, 30)).ok, 'van een andere verzekeraar weet deze niets');
  assert.equal((await nodig('A', 100, 110)).status, 409, 'ook met een openstaande uitnodiging');
  /* de oude is voorbij: het nieuwe jaar kan */
  const x = wereld(); await x.koppel('A', 0, 1); Object.assign(x.db.data.reispolis.lid.polissen[0], { van: dag(-370), tot: dag(-5) }); assert.ok((await x.p.nodigUit('A', { codenaam: 'Zwaluw', van: dag(0), tot: dag(365) })).ok);
  /* een nee op de ene polis haalt de vraag onder de andere niet weg */
  await p.koppel('lid', { id: twee.polis.id, ja: false }); assert.equal((await p.mijn('lid')).vragen.find(q => q.id === v.id).stand, 'open');
  for (let i = 0; i < 25; i++) await nodig('B', 40 + 2 * i, 40 + 2 * i);
  const lijst = db.data.reispolis.lid.polissen; assert.equal(lijst.length, 20); assert.ok(lijst.some(q => q.id === een.id && q.status === 'gekoppeld'), 'de koppeling staat er nog');
});

test('wie het langst op een antwoord wacht staat bovenaan, daarna wat het laatst gesteld is', async () => {
  const w = wereld(); await w.koppel('A'); await w.stuur(); const bak = w.db.data.reispolis.lid, [v] = bak.vragen, uur = n => new Date(Date.now() - n * 3600000).toISOString();
  /* elk een eigen order, zoals bij vier leden; de volgorde in de opslag zegt niets */
  w.db.data.reispolis = Object.fromEntries([['oud-antwoord', 'antwoord', 9], ['net-open', 'open', 1], ['lang-open', 'open', 7], ['vers-antwoord', 'antwoord', 2]].map(([id, stand, n]) => [id, { polissen: bak.polissen, vragen: [Object.assign(structuredClone(v), { id, at: uur(n), orderId: w.o.id, stand, antwoord: stand === 'open' ? null : { dekt: { vlucht: true }, max: 100, toelichting: 'Ja.', at: uur(n) } })] }]));
  w.kern.lucht.mijnOrders = async () => ({ orders: [w.o] });
  const r = await w.p.overzicht('A'); assert.deepEqual(r.vragen.map(x => x.id), ['lang-open', 'net-open', 'vers-antwoord', 'oud-antwoord']); assert.equal(r.kpi.open, 2);
});

test('het overzicht zegt het als een bron niet te lezen is', async () => {
  const kern = { db: { data: {} }, lucht: { mijnOrders: async () => ({ orders: [{ id: 'or_abcdef012345', status: 'vlucht-vervallen', totaal: 100, vlucht: { nummer: 'R1', bestemming: 'Porto', datum: dag(2), tijd: '10:00' } }] }) } };
  const r = await maakReisoverzicht({ kern }).reisoverzicht({ key: 'x' });
  assert.deepEqual(r.stil, ['verblijven', 'tafels', 'boekingen', 'vervoer']); assert.equal(r.reizen[0].tel.letOp, 1); assert.equal(r.reizen[0].reisnummer, 'RTG-R-ABCDEF0123');
});

/* Een echte server met de zaken die meedoen en een manier om een lid te maken. */
async function opHttp(werk) {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-reispolis-')); let nr = 0;
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  const post = (pad, body, token) => fetch(srv.base + pad, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}), body: JSON.stringify(body || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
  const goed = async (...a) => { const r = await post(...a); assert.equal(r.status, 200, a[0] + ': ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
  const inlog = async code => { const m = (await post('/api/supplier/roster', { code })).body.staff.find(x => x.role === 'manager'); return (await goed('/api/supplier/login', { code, staffId: m.id, pin: '1234' })).token; };
  const maakLid = async tussen => { const u = String((Date.now() + 7919 * nr++) % 1e8).padStart(8, '0'), mail = 'rp' + u + '@x.nl';
    const lid = (await post('/api/auth/register', { name: 'Reiziger', email: mail, phone: '06' + u, password: 'geheim123', geboortedatum: '1990-05-05', geslacht: 'v', pasApp: 'rtg' })).body.token;
    if (tussen) await tussen(lid);
    maakBetaaldRtgTestaccount(TMP, mail);
    await goed('/api/onboarding/paspoort', { nummer: 'NX' + u.slice(1), vervaldatum: '2032-01-01', nationaliteit: 'Nederlandse', geboortedatum: '1990-05-05' }, lid);
    return lid; };
  try { await werk({ post, goed, inlog, maakLid, ops: await inlog('LUCHT'), segur: await inlog('SEGUR'), hoshi: await inlog('HOSHI') }); }
  finally { stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); }
}

test('over HTTP: een nummer, een nee met alternatief, en een antwoord tijdens de reis', () => opHttp(async ({ post, goed, maakLid, ops, segur, hoshi }) => {
    const lid = await maakLid(async t => { const gast = await post('/api/member/reispolis', {}, t); assert.equal(gast.status, 403, 'een gast heeft geen polis'); assert.match(gast.body.error, /voor leden/); });
    const v = [];
    for (const [nummer, d, prijs] of [['RT701', 5, 10000], ['RT702', 6, 14000]]) {
      v.push((await goed('/api/lucht/vlucht/maak', { nummer, soort: 'vertrek', bestemming: 'Ibiza', datum: dag(d), tijd: '10:00' }, ops)).vlucht);
      await goed('/api/lucht/verkoop/zet', { id: v[v.length - 1].id, stoelen: 10, prijs }, ops);
    }
    const { kenmerk } = (await goed('/api/member/vluchten/bord', {}, lid)).vluchten.find(x => x.id === v[0].id).verkoop;
    const order = (await goed('/api/member/vluchten/order/maak', { id: v[0].id, aantal: 2, prijs: 10000, kenmerk, idem: 'rp1' }, lid)).order;
    const over = async () => (await goed('/api/member/reisoverzicht', {}, lid)).reizen[0];
    const kamer = (await goed('/api/verblijf', { supplierCode: 'HOSHI', roomId: 'r1', aankomst: dag(5), vertrek: dag(7), personen: 2 }, lid)).verblijf;
    let r = await over(); assert.match(r.reisnummer, /^RTG-R-[0-9A-F]{10}$/); assert.deepEqual(r.tel, { vast: 1, wacht: 1, letOp: 0, zelf: 0 });
    assert.deepEqual([r.bedrag, r.betaald], [20000 + 156000, 0]);
    await goed('/api/supplier/verblijf/beslis', { id: kamer.id, actie: 'weiger' }, hoshi);
    r = await over(); const nee = r.diensten.find(d => d.soort === 'verblijf'); assert.equal(nee.signaal, 'let-op'); assert.ok(nee.anders.length);
    const [code, roomId] = nee.anders[0].keuze.split(':'); await goed('/api/verblijf', { supplierCode: code, roomId, aankomst: nee.anders[0].van, vertrek: nee.anders[0].tot, personen: 2 }, lid);
    r = await over(); assert.deepEqual(r.diensten.map(d => d.signaal), ['vast', 'wacht'], 'het nee is opgelost');
    // de verzekeraar
    const codenaam = (await goed('/api/state', {}, lid)).state.user.codename;
    assert.equal((await post('/api/supplier/reispolis', {}, hoshi)).status, 403); assert.equal((await post('/api/member/reispolis')).status, 401);
    // wat het lid zelf ziet: [zijn polis met haar stand, de stand van zijn vraag, wat de verzekeraar aan de eerste optie bijdraagt]
    const eigen = async () => { const b = await goed('/api/member/reispolis', {}, lid), q = b.vragen[0];
      return [b.polissen.map(p => p.id + ' ' + p.status).join(), q ? q.stand : null, q && q.opties[0] ? q.opties[0].vergoed ?? null : null]; };
    assert.deepEqual(await eigen(), ['', null, null], 'nog geen polis en geen vraag');
    const pol = (await goed('/api/supplier/reispolis/uitnodigen', { codenaam, van: dag(0), tot: dag(30) }, segur)).polis;
    assert.deepEqual(await eigen(), [pol.id + ' uitgenodigd', null, null], 'de uitnodiging staat klaar, gekoppeld is er nog niets');
    const wissel = { id: order.id, soort: 'verplaats', vluchtId: v[1].id }, regel = async () => (await goed('/api/member/vluchten/order/voorstel', wissel, lid)).voorstel.gevolgen.regels.find(x => x.soort === 'verzekering');
    assert.match((await regel()).uitleg, /RTG kent uw reisverzekering niet/);
    await goed('/api/member/reispolis/koppel', { id: pol.id, ja: true }, lid); assert.match((await regel()).uitleg, /vooraf vragen/);
    const kijk = await goed('/api/member/reispolis/vraag', { orderId: order.id }, lid); assert.equal(kijk.opties[0].kosten.vlucht, 8000);
    assert.deepEqual(await eigen(), [pol.id + ' gekoppeld', null, null], 'bekijken stuurt nog niets');
    const vr = (await goed('/api/member/reispolis/vraag', { orderId: order.id, akkoord: true, versie: kijk.versie, controle: kijk.controle }, lid)).vraag;
    assert.deepEqual(await eigen(), [pol.id + ' gekoppeld', 'open', null], 'gestuurd, nog geen antwoord');
    await goed('/api/supplier/reispolis/antwoord', { id: vr.id, dekt: { vlucht: true, verblijf: true }, max: 5000, rechtstreeks: true, toelichting: 'Extra vluchtkosten tot 50 euro.' }, segur);
    assert.deepEqual(await eigen(), [pol.id + ' gekoppeld', 'antwoord', 5000], 'het antwoord staat bij de optie');
    assert.match((await regel()).uitleg, /€ 50,00 toe; u betaalt zelf € 30,00.*rechtstreeks/);
    const vs = (await goed('/api/member/vluchten/order/voorstel', wissel, lid)).voorstel;
    await goed('/api/member/vluchten/order/wijzig', Object.assign({ versie: vs.versie, verschil: vs.verschil, bijkomend: vs.gevolgen.bijkomend, kenmerk: vs.kenmerk, idem: 'w1' }, wissel), lid);
    assert.equal((await goed('/api/supplier/reispolis', {}, segur)).kpi.opgelost, 1); assert.deepEqual(await eigen(), [pol.id + ' gekoppeld', 'gekozen', 5000]);
    const consent = await goed('/api/toestemming', {}, lid); assert.ok(consent.toestemmingen.some(t => t.laag === 'reispolis'));
    await goed('/api/toestemming/intrek', { laag: 'reispolis', id: pol.id }, lid); assert.equal((await goed('/api/supplier/reispolis', {}, segur)).vragen.length, 0);
    const weg = (await goed('/api/member/reispolis', {}, lid)).vragen[0]; assert.equal((await eigen())[0], pol.id + ' losgekoppeld');
    assert.deepEqual([weg.stand, weg.opties, weg.waarde, weg.waardeMist, weg.antwoord], ['ingetrokken', [], null, [], null], 'ook bij het lid is de gestuurde lijst weg');
}));

/* Het hele pad met een echt hotel: de andere kamer kost meer en staat uit tot het
   lid hem aanzet. */
test('over HTTP: de prijs verandert, het lid vraagt opnieuw, kiest, en alleen dat telt', () => opHttp(async ({ post, goed, inlog, maakLid, ops, segur, hoshi }) => {
    const balie = { HOSHI: hoshi, SAKURA: await inlog('SAKURA') }, plek = { label: 'Aeroport Ibiza', lat: 38.873, lng: 1.373, minuten: 60 }, ander = await maakLid();
    const maak = async (nummer, d, prijs, m = {}) => { const id = (await goed('/api/lucht/vlucht/maak', Object.assign({ nummer, soort: 'vertrek', bestemming: 'Ibiza', datum: dag(d), tijd: '10:00' }, m.vlucht), ops)).vlucht.id;
      await goed('/api/lucht/verkoop/zet', Object.assign({ id, stoelen: 20, prijs }, m.verkoop || { aankomst: plek }), ops); return id; };
    const a = await maak('RT801', 5, 10000), b = await maak('RT802', 6, 14000), terug = await maak('RT809', 9, 10000, { vlucht: { soort: 'aankomst', bestemming: 'RTG Airport', tijd: '18:00' }, verkoop: { vertrek: Object.assign({ plaats: 'Ibiza' }, plek) } });
    const kamer = async (wie, huis, roomId, van, tot) => { const k = (await goed('/api/verblijf', { supplierCode: huis, roomId, aankomst: dag(van), vertrek: dag(tot), personen: 1 }, wie)).verblijf; await goed('/api/supplier/verblijf/beslis', { id: k.id, actie: 'bevestig' }, balie[huis]); };
    await kamer(ander, 'HOSHI', 'r2', 7, 8); await kamer(ander, 'SAKURA', 'a1', 7, 8);   // zo kan de eigen kamer niet een dag later
    const zaak = () => goed('/api/supplier/reispolis', {}, segur);
    /* Een lid met een order en een gekoppelde polis. Het stuurt terug wat het bord
       en het voorstel hem gaven, zoals het scherm dat doet. */
    const reiziger = async idem => { const lid = await maakLid(), bord = (await goed('/api/member/vluchten/bord', {}, lid)).vluchten.find(v => v.id === a).verkoop;
      const order = (await goed('/api/member/vluchten/order/maak', { id: a, aantal: 1, prijs: bord.prijs, kenmerk: bord.kenmerk, idem }, lid)).order;
      const codenaam = (await goed('/api/state', {}, lid)).state.user.codename, pol = (await goed('/api/supplier/reispolis/uitnodigen', { codenaam, van: dag(0), tot: dag(30) }, segur)).polis; await goed('/api/member/reispolis/koppel', { id: pol.id, ja: true }, lid);
      const kijk = () => goed('/api/member/reispolis/vraag', { orderId: order.id }, lid), stuur = async () => { const k = await kijk(); return (await goed('/api/member/reispolis/vraag', { orderId: order.id, akkoord: true, versie: k.versie, controle: k.controle }, lid)).vraag; };
      const voorstel = async wens => (await goed('/api/member/vluchten/order/voorstel', Object.assign({ id: order.id }, wens), lid)).voorstel, mijn = async () => (await goed('/api/member/reispolis', {}, lid)).vragen;
      const wijzig = async (wens, sleutel, vervang) => { const p = await voorstel(wens); return goed('/api/member/vluchten/order/wijzig', Object.assign({ id: order.id, versie: p.versie, verschil: p.verschil, kenmerk: p.kenmerk, bijkomend: p.gevolgen.bijkomend, vervang: vervang ? p.gevolgen.regels.filter(r => r.vervang).map(r => r.vervang) : [], idem: sleutel }, wens), lid); };
      return { lid, order, codenaam, pol, kijk, stuur, voorstel, mijn, wijzig, regel: async () => (await voorstel({ soort: 'verplaats', vluchtId: b })).gevolgen.regels.find(r => r.soort === 'verzekering') }; };

    const x = await reiziger('h1'); await kamer(x.lid, 'HOSHI', 'r2', 5, 7);
    const k = await x.kijk(), meer = k.opties[0].kosten.verblijf; assert.ok(meer > 0, 'er is alleen een duurdere kamer vrij'); assert.equal(k.opties[0].totaal, 4000 + meer);
    assert.deepEqual([k.opties[0].bron, k.waardeMist], ['de verkoop van de vlucht, de annuleervoorwaarden van de ritten en de kamerprijzen', []]); assert.match(k.deelt, /welke van deze vluchten u kiest.*veranderd of geannuleerd/);
    const een = await x.stuur(), bij = (await zaak()).vragen[0];
    assert.ok(![x.order.id, a, b].some(id => JSON.stringify(bij).includes(id)), 'geen sleutel van de order of een vlucht naar de verzekeraar'); assert.deepEqual([bij.waarde, bij.waardeMist], [k.waarde, k.waardeMist]);
    const wat = (await goed('/api/toestemming', {}, x.lid)).toestemmingen.find(t => t.laag === 'reispolis').wat; assert.match(wat, /welke van die vluchten u kiest.*veranderd of geannuleerd/, 'ook het Consent Center zegt het');

    /* de airline verhoogt de prijs voordat de verzekeraar antwoordt */
    await goed('/api/lucht/verkoop/zet', { id: b, stoelen: 20, prijs: 24000 }, ops);
    assert.equal((await x.regel()).uitleg, 'De prijs is veranderd sinds uw vraag. Vraag het opnieuw.');
    const antwoord = (id, m) => post('/api/supplier/reispolis/antwoord', Object.assign({ id, dekt: { vlucht: true, verblijf: true }, max: 1000000, rechtstreeks: true, toelichting: 'Vlucht en kamer zijn gedekt.' }, m), segur);
    const laat = await antwoord(een.id); assert.equal(laat.status, 409); assert.match(laat.body.error, /prijzen zijn veranderd/); assert.equal((await x.mijn())[0].stand, 'vervallen');
    const twee = await x.stuur(); assert.equal(twee.opties[0].kosten.vlucht, 14000); assert.equal((await antwoord(twee.id)).status, 200);
    const r = await x.regel(); assert.equal(r.uitkomst, 'klopt'); assert.match(r.uitleg, /voor een andere kamer\. Dat geldt alleen als u die kamer aanzet/);
    /* en na het antwoord nog eens */
    await goed('/api/lucht/verkoop/zet', { id: b, stoelen: 20, prijs: 15000 }, ops); assert.doesNotMatch((await x.regel()).uitleg, /€/); const drie = await x.stuur(); assert.equal((await antwoord(drie.id)).status, 200);

    /* akkoord zonder de duurdere kamer; daarna een terugreis erbij, en dan alles weg */
    const telt = async y => { const q = (await y.mijn())[0], z = (await zaak()).vragen.find(v => v.id === q.id), o = z.opties.find(v => v.gekozen); return [q.stand, z.stand, o ? [o.kosten, o.vergoed, o.zelf] : null]; };
    await x.wijzig({ soort: 'verplaats', vluchtId: b }, 'w1'); const vast = ['gekozen', 'gekozen', [{ vlucht: 5000, rit: 0, verblijf: 0 }, 5000, 0]];
    assert.deepEqual(await telt(x), vast, 'de andere kamer stond uit'); assert.equal((await zaak()).kpi.toegezegd, 5000);
    await x.wijzig({ soort: 'terug-erbij', vluchtId: terug }, 'w2'); assert.deepEqual(await telt(x), vast, 'de gekozen vlucht zit nog in de order');
    /* een ander lid zet de kamer wel aan */
    const y = await reiziger('h2'); await kamer(y.lid, 'SAKURA', 'a1', 5, 7);
    const kj = await y.kijk(), meerY = kj.opties[0].kosten.verblijf, vier = await y.stuur(); assert.ok(meerY > 0); assert.equal((await antwoord(vier.id)).status, 200);
    await y.wijzig({ soort: 'verplaats', vluchtId: b }, 'w1', true); assert.deepEqual((await telt(y))[2], [{ vlucht: 5000, rit: 0, verblijf: meerY }, 5000 + meerY, 0]);
    assert.equal((await zaak()).kpi.toegezegd, 10000 + meerY);
    await x.wijzig({ soort: 'annuleer' }, 'w3'); assert.deepEqual(await telt(x), ['vervallen', 'vervallen', null]);
}));

/* Een reis met een terugreis, een verzekeraar die vragen krijgt, en wat het lid te horen krijgt. */
function polis() {
  const db = { data: { suppliers: [{ code: 'A', name: 'Verzekeraar A' }, { code: 'B', name: 'Verzekeraar B' }] } }, berichten = [], gevraagd = [];
  const o = { id: 'or_1234567890ab', versie: 1, status: 'actief', terugStatus: 'actief', totaal: 20000, vlucht: { id: 'v1', bestemming: 'Porto', datum: dag(5) }, terug: { id: 't1' },
    alternatieven: [{ id: 'v2', nummer: 'WEG', datum: dag(5), tijd: '08:00', nieuw: { nummer: 'NIEUW', datum: dag(6), tijd: '10:00' } }], terugAlternatieven: [{ id: 't2', nummer: 'T2', datum: dag(9), tijd: '12:00' }] };
  const kern = { lucht: { mijnOrders: async key => ({ orders: key === 'lid' ? [o] : [] }), orderVoorstel: async (s, id, wens) => { gevraagd.push([wens.vluchtId, wens.richting]); return { ok: true, voorstel: { verschil: 1000, gevolgen: { bijkomend: 0, stil: [], regels: [{ soort: 'tafel', uitkomst: 'zelf', vervang: { totaal: 500, was: 0 } }] } } }; } }, reisoverzicht: async () => ({ stil: [], reizen: [] }), mijnVerblijven: () => [] };
  let n = 0;
  const bewerkCollectie = async (naam, fn) => { const k = structuredClone(db.data[naam] || {}), uit = fn(k); db.data[naam] = k; return uit; };
  const { reispolis: p } = maakReispolis({ kern, db, bewerkCollectie, crypto: { randomBytes: () => ({ toString: () => 'y' + (++n) }) }, schoon: (v, m) => String(v == null ? '' : v).trim().slice(0, m), keyVanCodenaam: async () => ({ key: 'lid' }), notify: melding((key, m) => berichten.push([key, m.title])), notifySupplier: melding() });
  const S = { key: 'lid' }, vraag = b => p.vraag(S, Object.assign({ orderId: o.id }, b)), nodig = (code, van, tot) => p.nodigUit(code, { codenaam: 'Zwaluw', van: dag(van), tot: dag(tot) });
  const koppel = async (code, van = 0, tot = 30) => { const x = (await nodig(code, van, tot)).polis; assert.equal((await p.koppel('lid', { id: x.id, ja: true })).ok, true); return x.id; };
  const stuur = async () => { const k = await vraag(); return (await vraag({ akkoord: true, versie: k.versie, controle: k.controle })).vraag; };
  return { p, o, db, S, berichten, gevraagd, vraag, nodig, koppel, stuur, stand: async () => (await p.mijn('lid')).vragen[0].stand };
}

test('wat er naar de verzekeraar gaat: heen en terug, het eerste stuk dat anders wordt, alleen de kamer als verblijf, en waarom', async () => {
  const w = polis(); await w.koppel('A'); const k = await w.vraag();
  assert.deepEqual([k.opties.map(x => [x.id, x.richting, x.nummer]), w.gevraagd], [[['v2', 'heen', 'NIEUW'], ['t2', 'terug', 'T2']], [['v2', 'heen'], ['t2', 'terug']]]);
  assert.deepEqual([k.opties[0].kosten, k.opties[0].zelfRegelen, k.reden], [{ vlucht: 1000, rit: 0, verblijf: 0 }, 1, 'eigen-wens'], 'een duurdere tafel is geen verblijf');
  w.o.terugStatus = 'overstap-gemist'; assert.equal((await w.vraag()).reden, 'overstap-gemist'); w.o.status = 'vlucht-vervallen'; const g = await w.vraag(); assert.deepEqual([g.reden, g.geschrapt], ['geschrapt', true]);
  const voor = JSON.stringify(w.db.data); await w.vraag({ akkoord: 'ja', versie: 1, controle: g.controle }); assert.equal(JSON.stringify(w.db.data), voor, 'alleen een echt ja stuurt de lijst');
  w.o.status = 'geannuleerd'; assert.equal((await w.vraag()).status, 404);
});

test('een andere vlucht waarvan we het landen of de plaatselijke tijd niet kennen, gaat gewoon mee', async () => {
  const w = polis(); await w.koppel('A'); w.o.alternatieven[0].nieuw.nlTijd = true; w.o.terugAlternatieven[0].aankomst = null;
  const zien = v => v.opties.map(x => [x.id, x.tijd, x.nlTijd, 'aankomst' in x]), hoort = [['v2', '10:00', true, false], ['t2', '12:00', false, false]]; assert.deepEqual(zien(await w.vraag()), hoort);
  await w.stuur(); assert.deepEqual((await w.p.overzicht('A')).vragen[0].opties.map(x => [x.tijd, x.nlTijd]), [['10:00', true], ['12:00', false]], 'de verzekeraar leest ook dat het Nederlandse tijd is');
});

test('een antwoord hoort bij deze reis en deze verzekeraar: een stap verder en gekozen, en anders vervallen', async () => {
  const w = polis(); await w.koppel('A', 6); assert.equal((await w.vraag()).status, 409, 'de polis begint pas na de vlucht'); await w.p.koppel('lid', { id: w.db.data.reispolis.lid.polissen[0].id, ja: false });
  /* wat het gevolgenoverzicht vraagt, bij de prijzen van nu */
  const reis = vluchtId => w.p.voorReis('lid', { orderId: w.o.id, versie: 1, vluchtId, datum: dag(5), verschil: 1000, rit: 0, kamers: [] });
  await w.koppel('A'); const v = await w.stuur(); w.o.versie = 2; w.o.terug.id = 't2'; assert.equal(await w.stand(), 'vervallen', 'gekozen kan alleen na een antwoord');
  assert.equal((await w.p.antwoord('A', { id: v.id, ...ja })).status, 409, 'een antwoord op een reis die al veranderd is'); w.o.versie = 1; w.o.terug.id = 't1'; w.o.status = 'geannuleerd'; assert.equal(await w.stand(), 'vervallen'); w.o.status = 'actief';
  assert.equal((await w.p.antwoord('A', { id: v.id, ...ja })).ok, true); assert.equal(reis('v9').uitkomst, null, 'over deze vlucht is niets gevraagd');
  const b = await w.koppel('B'); assert.deepEqual([reis('t2').verzekeraar, w.p.koppelingen('lid').map(x => x.code)], ['Verzekeraar A', ['B', 'A']], 'het antwoord van wie de vraag kreeg'); await w.p.koppel('lid', { id: b, ja: false });
  assert.deepEqual([await w.stand(), w.p.koppelingen('lid').map(x => x.code)], ['antwoord', ['A']], 'de ander ontkoppelen raakt deze vraag niet');
  Object.assign(w.o, { versie: 2, terug: { id: 't2' }, historie: [{ was: 20000, wordt: 21000 }] }); await w.p.koos('lid', { vluchtId: 't2', bijkomend: 0 }, { ok: true, order: w.o, vervoer: { verzet: 0, mislukt: [] } });
  assert.equal(await w.stand(), 'gekozen', 'ook een gekozen terugreis'); w.o.versie = 3; assert.equal(await w.stand(), 'gekozen', 'iets anders gewijzigd: die terugvlucht zit er nog in'); w.o.terug = { id: 't3' }; assert.equal(await w.stand(), 'vervallen', 'en nu niet meer');
});

test('de kant van de verzekeraar: grenzen, alleen de eigen polissen, een nee is een nee, en het lid hoort het', async () => {
  const w = polis(), kpi = async () => { const k = (await w.p.overzicht('A')).kpi; return [k.gekoppeld, k.open]; };
  assert.equal((await w.nodig('A', -9, -1)).status, 400, 'die polis is al voorbij'); const pol = (await w.nodig('A', 0, 30)).polis; assert.deepEqual([w.berichten, await kpi()], [[['lid', 'Verzekeraar A']], [0, 0]]);
  await w.p.koppel('lid', { id: pol.id, ja: true }); assert.equal((await w.p.overzicht('B')).polissen.length, 0, 'de polis van een ander'); assert.equal((await w.nodig('B', 0, 30)).ok, true, 'en B hoort niet dat er al een ander is');
  const v = await w.stuur(); assert.deepEqual(await kpi(), [1, 1]);
  for (const max of [0, -100, 5000001]) assert.equal((await w.p.antwoord('A', { id: v.id, ...ja, max })).status, 400, 'hoogstens ' + max);
  assert.equal((await w.p.antwoord('A', { id: v.id, dekt: { vlucht: 'false' }, max: 5000, rechtstreeks: true, toelichting: 'Niet gedekt.' })).ok, true); assert.deepEqual(await kpi(), [1, 0]);
  const a = (await w.p.mijn('lid')).vragen[0].antwoord; assert.deepEqual([a.dekt.vlucht, a.max, a.rechtstreeks], [false, 0, false]); assert.deepEqual(w.berichten.slice(-1), [['lid', 'Verzekeraar A']], 'er is een antwoord'); assert.equal(w.berichten.length, 3);
});

/* Het reisoverzicht van een lid, met alles wat hij erbij kan hebben, zonder server. */
const deel = (id, d, overstap, wijze) => ({ id, wijze, vertrek: { datum: dag(d) }, overstap: overstap || null });
const order = (id, d, m) => Object.assign({ id: 'or_' + id, status: 'actief', terugStatus: null, totaal: 10000, terugTotaal: 0, terug: null, vlucht: { nummer: 'R' + d, bestemming: 'Porto', datum: dag(d), tijd: '10:00' }, heen: { nummer: 'R' + d, datum: dag(d), tijd: '10:00', delen: [deel(id, d)] } }, m);
const kamer = (titel, code, van, tot, status = 'bevestigd') => ({ id: titel, status, supplierCode: code, supplierName: code, roomName: titel, aankomst: dag(van), vertrek: dag(tot), totaal: 100 });
const lijst = async m => { const zaken = [{ code: 'P', city: 'Porto', events: m.avonden || [] }, { code: 'L', city: 'Lyon' }];
  const kern = { db: { data: { suppliers: zaken } }, lucht: { mijnOrders: async () => ({ orders: m.orders }) }, mijnVerblijven: () => m.kamers || [], ervaringLid: { mijnReserveringen: () => m.tafels || [] }, transactiesLid: { boekingenVanKlant: () => m.boekingen || [] }, mobiliteitReis: { heelMijn: async () => ({ reizen: m.heel || [] }) } };
  const r = await maakReisoverzicht({ kern }).reisoverzicht({ key: 'lid' }); assert.deepEqual(r.stil, []); return Object.assign(r, { titels: r.reizen.map(x => x.diensten.map(d => d.titel)) }); };

test('welke boeking bij welke reis hoort: de plaats, na de vlucht, voor de terugreis, binnen twee weken, bij de laatste', async () => {
  const terug = { nummer: 'T9', naar: 'RTG Airport', datum: dag(9), tijd: '18:00', delen: [deel('t', 9)] };
  const r = await lijst({ orders: [order('een', 5, { totaal: 14000, terugTotaal: 4000, terug, terugStatus: 'vlucht-vervallen' }), order('twee', 12), order('drie', 20), order('weg', 6, { status: 'geannuleerd' })],
    kamers: [kamer('goed', 'P', 5, 9), kamer('laatste', 'P', 21, 23), kamer('te vroeg', 'P', 3, 4), kamer('na de terugreis', 'P', 10, 11), kamer('te laat', 'P', 35, 36), kamer('andere stad', 'L', 6, 7), kamer('geannuleerd', 'P', 6, 7, 'geannuleerd')] });
  assert.deepEqual(r.titels, [['Vlucht R5 naar Porto', 'Terug met T9 naar RTG Airport', 'goed'], ['Vlucht R12 naar Porto'], ['Vlucht R20 naar Porto', 'laatste']]);
  const [heen, tr] = r.reizen[0].diensten; assert.deepEqual([heen.bedrag, tr.bedrag, tr.signaal, r.reizen[0].bedrag], [10000, 4000, 'let-op', 24000], 'heen en terug apart, en de geschrapte terugreis valt op');
});

test('het geld van de reis: alleen wat echt betaald is heet betaald, en een avond telt per gast', async () => {
  const tafel = (id, aanbetaald) => ({ id, status: 'bevestigd', supplierCode: 'P', personen: 2, datum: dag(6), tijd: '19:00', aanbetalingCenten: 2500, aanbetaling: { centen: 2500, stand: aanbetaald ? 'betaald' : 'wacht', terugCenten: 0, uitleg: 'x' } }), boeking = (id, paid) => ({ id, status: 'bevestigd', supplierCode: 'P', activiteitNaam: id, datum: dag(6), price: 50, paid });
  const avond = (name, guests) => ({ id: name, name, date: dag(6), price: 20, guests }), rit = (soort, prijs, betaald = 0) => ({ soort, id: soort, titel: soort, prijs, betaald, vast: true, past: true, stand: 'x' });
  const r = await lijst({ orders: [order('een', 5)], tafels: [tafel('a', false), tafel('b', true)], boekingen: [boeking('open', false), boeking('klaar', true)], avonden: [avond('Avond', [{ key: 'ander', qty: 1 }, { key: 'lid', qty: 4 }]), avond('Van een ander', [{ key: 'ander', qty: 2 }])],
    heel: [{ id: 'h', orderId: 'or_een', status: 'geboekt', onderdelen: [rit('taxi', 1500), rit('kaartje', 600, 600)] }] });
  assert.deepEqual([r.reizen[0].bedrag, r.reizen[0].betaald], [10000 + 5000 + 10000 + 8000 + 2100, 2500 + 5000 + 600]); assert.ok(!r.titels[0].includes('Van een ander'), 'de gastenlijst van een ander');
});

test('wat er nog openstaat: vervoer dat achterloopt, een boeking die bleef hangen, een nee, en een overstap zonder bed of rit', async () => {
  const over = [order('een', 5, { heen: { nummer: 'R5', datum: dag(5), tijd: '10:00', delen: [deel('1', 5, null, 'trein'), deel('2', 6, { plaats: 'Lyon', nacht: true, wissel: { van: 'Noord', naar: 'Zuid' } })] } })];
  const heel = (d, status = 'geboekt') => [{ id: 'h', orderId: 'or_een', status, titel: 'Reis', onderdelen: [Object.assign({ soort: 'taxi', id: 't', titel: 'Taxi', vast: true, past: true, stand: 'chauffeur bevestigd' }, d)] }];
  const kaal = ['Reis R5 naar Porto', 'Van Noord naar Zuid', 'Nacht in Lyon'], r = await lijst({ orders: over }); assert.deepEqual(r.titels[0], kaal); assert.equal(r.reizen[0].diensten[0].wie, 'De vervoerder', 'een trein is niet van een airline');
  const rit = stand => heel({ wissel: 'Lyon|Noord|Zuid', stand, vast: stand !== 'geannuleerd' }), titels = async m => (await lijst(Object.assign({ orders: over }, m))).titels[0];
  assert.deepEqual([await titels({ heel: rit('chauffeur bevestigd') }), await titels({ heel: rit('geannuleerd') })], [['Reis R5 naar Porto', 'Taxi', 'Nacht in Lyon'], ['Reis R5 naar Porto', 'Taxi', 'Van Noord naar Zuid', 'Nacht in Lyon']], 'een geannuleerde rit regelt niets');
  assert.deepEqual(await titels({ kamers: [kamer('bed', 'L', 5, 6)] }), ['Reis R5 naar Porto', 'bed', 'Van Noord naar Zuid'], 'de kamer in de tussenstop hoort bij de reis');
  for (const [wat, k] of [['een geweigerde kamer', kamer('bed', 'L', 5, 6, 'geweigerd')], ['een kamer in een andere stad', kamer('bed', 'P', 5, 6)], ['een kamer op een andere dag', kamer('bed', 'L', 3, 4)]]) assert.ok((await titels({ kamers: [k] })).includes('Nacht in Lyon'), wat + ' is geen bed voor deze nacht');
  const los = [order('een', 5)], achter = await lijst({ orders: los, heel: heel({ past: false }) }); assert.equal(achter.reizen[0].diensten[1].signaal, 'let-op', 'de vlucht schoof en de rit niet');
  const hangt = await lijst({ orders: los, heel: heel({}, 'herstel') }); assert.deepEqual([hangt.titels[0], hangt.open.map(x => x.id)], [['Vlucht R5 naar Porto'], ['h']], 'niet afgerond is niet geregeld');
  const tafel = (d, status) => ({ id: d + status, status, supplierCode: 'P', personen: d, datum: dag(d), tijd: '19:00' }); assert.deepEqual((await lijst({ orders: los, tafels: [tafel(6, 'geweigerd'), tafel(7, 'bevestigd')] })).titels[0], ['Vlucht R5 naar Porto', 'Tafel voor 6', 'Tafel voor 7'], 'een tafel op een andere dag lost het nee niet op');
});

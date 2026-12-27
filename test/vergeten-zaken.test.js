/* VERGETEN: WAT EEN LID BIJ EEN ZAAK BESTELDE OF BOEKTE (server/kern/vergeten/zaken.js).

   Twee leden doen precies hetzelfde bij dezelfde zaken: een tafel, een kamer, een
   dienst, een ticket, een bestelling, een zorgafspraak. Wilma laat zich vergeten,
   Bram niet. Daarna staat er van Wilma geen zorgprofiel, notitie of toestemming
   meer, heeft de zaak haar administratie nog, en is er van Bram niets veranderd.

   De zorgtekst en de notitie dragen de sleutel van het lid, zodat een kopie op een
   plek die niemand bedacht (een bel, een tafellijst) ook gevonden wordt.

   Draai los: node --test test/vergeten-zaken.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startServer, stop, maakBetaaldRtgTestaccount } = require('./helper');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-vergeten-zaken-'));
let srv, W, B, kikunoi, hotel;
const post = async (pad, lijf, token) => {
  const r = await fetch(srv.base + pad, { method: 'POST',
    headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}),
    body: JSON.stringify(lijf || {}) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const goed = async (pad, lijf, token) => {
  const r = await post(pad, lijf, token);
  assert.equal(r.status, 200, pad + ': ' + JSON.stringify(r.body).slice(0, 200));
  return r.body;
};
const dag = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const opSchijf = () => JSON.parse(fs.readFileSync(path.join(TMP, 'db.json'), 'utf8'));

async function lid(naam, i) {
  const mail = naam + '@vergeten-zaken.test';
  const r = await goed('/api/auth/register', { name: naam + ' Zaken', email: mail, phone: '061234567' + i,
    password: 'geheim12345', geboortedatum: '1988-05-05', tier: 'rtg', pasApp: 'rtg' });
  maakBetaaldRtgTestaccount(TMP, mail);
  const st = await goed('/api/state', {}, r.token);
  const u = (st.state || st).user;
  return { token: r.token, codenaam: u.codename, key: 'user-' + u.id };
}
async function manager(code) {
  const m = (await goed('/api/supplier/roster', { code })).staff.find(x => x.role === 'manager');
  return (await goed('/api/supplier/login', { code, staffId: m.id, pin: '1234' })).token;
}

/* Alles wat een lid bij een zaak achterlaat; `i` houdt de twee uit elkaars slot. */
async function laatSporenNa(l, i) {
  const t = l.token, notitie = 'NOTITIE-' + l.key + '-';
  await goed('/api/zorgprofiel/zet', { allergenen: ['noten', 'kiwi'], medisch: 'MEDISCH-' + l.key + '-', delen: true }, t);

  const tafel = async d => (await goed('/api/reserveer', { supplierCode: 'KIKUNOI', datum: dag(d),
    tijd: (17 + i) + ':00', personen: 2, notitie }, t)).reservering.id;
  l.tafel = await tafel(20);
  await goed('/api/supplier/reservering/beslis', { id: l.tafel, action: 'bevestig' }, kikunoi);
  const plan = await goed('/api/supplier/tafelplan', { datum: dag(20) }, kikunoi);
  await goed('/api/supplier/reservering/tafel', { id: l.tafel, tafel: plan.tafels[0].name }, kikunoi);
  l.tafelOpen = await tafel(21);

  const kamer = async (d, r) => (await goed('/api/verblijf', { supplierCode: 'HOSHI', roomId: r,
    aankomst: dag(d), vertrek: dag(d + 2), personen: 2, notitie }, t)).verblijf.id;
  l.kamer = await kamer(0, 'r' + i);
  await goed('/api/supplier/verblijf/beslis', { id: l.kamer, actie: 'bevestig' }, hotel);
  l.kamerOpen = await kamer(10, 'r' + i);

  const zaken = (await goed('/api/suppliers', {}, t)).suppliers;
  const dienst = zaken.find(z => (z.services || []).length);
  await goed('/api/booking/request', { supplierCode: dienst.code, serviceId: dienst.services[0].id, date: dag(9), time: '10:00', note: notitie }, t);
  const uit = (await goed('/api/tickets/aanbod', {}, t)).partners.find(p => p.activiteiten.length);
  await goed('/api/ticket/koop', { supplierCode: uit.code, activiteitId: uit.activiteiten[0].id, datum: dag(9), tijd: uit.activiteiten[0].tijden[0], personen: 1 }, t);
  l.order = (await goed('/api/order', { supplierCode: 'KIKUNOI', items: [{ id: 'm1', qty: 1 }], allergieAkkoord: true, allergyNote: notitie }, t)).order.ref;
  await goed('/api/order/pay', { ref: l.order }, t);

  await goed('/api/locatie/deel', { supplierCode: 'HOSHI' }, t);
  await goed('/api/care/intake/deel', { aanbiederId: 'zenith', medisch: 'huid' }, t);
  await goed('/api/care/vastleggen/deel', { aanbiederId: 'zenith' }, t);
  await goed('/api/care/wachtlijst/zet', { aanbiederId: 'zenith' }, t);
  const zorg = await goed('/api/care/boek', { aanbiederId: 'zenith', behandelingId: 'zt1', datum: dag(10 + i), tijd: '10:00' }, t);
  await goed('/api/care/betaal', { ref: zorg.ref || zorg.boeking.ref }, t);

  // RTG Eten: afhalen, met een herhaalsleutel zodat het antwoord ook bewaard wordt
  const kaart = await goed('/api/gast/bezorg/kaart', { zaak: 'KIKUNOI' }, t);
  const gerecht = (kaart.kaart || kaart.items).flatMap(g => g.items || [g])[0].id;
  await goed('/api/gast/afhaal/bestel', { zaak: 'KIKUNOI', items: [{ itemId: gerecht, aantal: 1, notitie }], allergie: notitie,
    opmerking: notitie, idem: 'herhaal-' + i + '-abcdefgh', betalingWijze: 'ontvangst' }, t);
  // een aankomst met wensen
  await goed('/api/arrival/request', { requestToken: 'f'.repeat(40) + i, supplierCode: 'KIKUNOI', datum: dag(3), tijd: (17 + 2 * i) + ':00',
    personen: 2, allergie: true, toegankelijk: false, gelegenheid: notitie, zone: 'zaal' }, t);
  // twee offertes: een met akkoord, een die nog openstaat
  const vraag = async code => post('/api/vak/offerte/vraag', { supplierCode: code, omschrijving: notitie + ' een klus die wat meer woorden nodig heeft, zodat de bel van de zaak hem halverwege afkapt.' }, t);
  for (const z of zaken) {
    const o = await vraag(z.code);
    if (o.status !== 200) continue;
    l.vak = z.code; l.offerte = o.body.offerte.id;
    const baas = await manager(z.code);
    await goed('/api/supplier/vak/offerte/antwoord', { id: l.offerte, prijs: 100 }, baas);
    await goed('/api/vak/offerte/akkoord', { id: l.offerte }, t);
    l.offerteOpen = (await vraag(z.code)).body.offerte.id;
    break;
  }
  await goed('/api/aandacht', { supplierCode: 'KIKUNOI', reden: 'AANDACHT-' + notitie, table: '1' }, t);
  await goed('/api/partner/chat/send', { supplierCode: 'KIKUNOI', dept: '', text: 'CHAT-' + notitie }, t);
  // een huurauto met een noodmelding
  for (const z of (await goed('/api/verhuur/aanbod', {}, t)).partners || []) {
    const h = (z.autos || []).length && (await post('/api/huur/boek', { supplierCode: z.code, autoId: z.autos[i - 1].id, van: dag(1), tot: dag(2) }, t)).body.huur;
    if (!h) continue;
    await goed('/api/booking/pay', { ref: h.ref }, t);
    await goed('/api/huur/sos', { ref: h.ref, bericht: notitie, lat: 52.1, lng: 4.3 }, t);
    await goed('/api/huur/locatie', { ref: h.ref, aan: true, lat: 52.123, lng: 4.321 }, t);
    l.huur = h.ref;
    break;
  }
}

/* Per collectie: draagt hij nog de sleutel, codenaam of tekst van dit lid? */
function spoor(data, l) {
  const re = new RegExp(l.key + '(?![0-9])');
  const uit = {};
  for (const [tak, waarde] of Object.entries(data)) {
    const s = JSON.stringify(waarde == null ? null : waarde);
    const wat = [];
    if (s.includes('MEDISCH-' + l.key + '-') || s.includes('NOTITIE-' + l.key + '-')) wat.push('tekst');
    if (re.test(s.replaceAll('MEDISCH-' + l.key, '').replaceAll('NOTITIE-' + l.key, ''))) wat.push('sleutel');
    if (s.includes(l.codenaam)) wat.push('codenaam');
    if (wat.length) uit[tak] = wat;
  }
  return uit;
}

let voor, na;
test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, RTG_STORE: 'json', RTG_DEMO: '1' } });
  W = await lid('wilma', 1); B = await lid('bram', 2);
  kikunoi = await manager('KIKUNOI'); hotel = await manager('HOSHI');
  await laatSporenNa(W, 1); await laatSporenNa(B, 2);
  for (let k = 0; k < 100; k++) {   // de gewone opslag schrijft even later
    try { voor = spoor(opSchijf(), W); } catch (e) { voor = {}; }
    if (voor.careBoekingen && voor.tafelWensen && voor.commGesprekken && spoor(opSchijf(), B).careBoekingen) break;
    await new Promise(r => setTimeout(r, 100));
  }
  voor.bram = spoor(opSchijf(), B);
  await goed('/api/privacy/delete', {}, W.token);   // antwoordt pas als het op schijf staat
  na = opSchijf();
});
test.after(async () => { if (srv) await stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

test('de proef zaaide echt: elke tak die hieronder schoon moet zijn, was gevuld', () => {
  for (const tak of ['orders', 'boekingen', 'reserveringen', 'verblijven', 'tafelWensen', 'supplierNotifications', 'horeca', 'vakOffertes', 'aandacht'])
    assert.ok((voor[tak] || []).includes('tekst') || tak === 'verblijven' && voor[tak], tak + ' droeg niets van Wilma');
  for (const tak of ['careIntake', 'careVastlegging', 'careWachtlijst', 'careBoekingen', 'locatieDelen', 'zorgInzageStil', 'commGesprekken'])
    assert.ok(voor[tak], tak + ' droeg niets van Wilma');
  assert.ok(W.offerteOpen && W.huur, 'offerte en huur zijn echt gemaakt');
});

test('geen zorgprofiel, notitie of toestemming van Wilma meer, waar dan ook', () => {
  const over = spoor(na, W);
  assert.deepEqual(Object.keys(over).filter(t => over[t].includes('tekst')), []);
  /* Wat hier staat mag blijven, en verder niets: de sleutel op rijen waar geld aan
     hangt, de facturen, het logboek van de zaak en het handelingsspoor. */
  const MAG = { orders: ['sleutel', 'codenaam'], boekingen: ['sleutel', 'codenaam'], careBoekingen: ['sleutel', 'codenaam'],
    horeca: ['codenaam'], facturen: ['sleutel', 'codenaam'], supplierActivity: ['codenaam'], handelingLog: ['sleutel'], notifications: ['sleutel'],
    paySaldi: ['codenaam'], payBoekingen: ['codenaam'], betaalWaarheid: ['codenaam'],
    payIdem: ['codenaam'], payIdemAfdruk: ['codenaam'] };   // de rem op dubbel afschrijven, op dezelfde codenaam als het grootboek
  const teveel = Object.entries(over).flatMap(([tak, wat]) => wat.filter(w => !(MAG[tak] || []).includes(w)).map(w => tak + ': ' + w));
  assert.deepEqual(teveel, []);
  assert.deepEqual(na.notifications[W.key] || [], [], 'haar eigen bel is leeg');
  for (const lijst of [na.orders, na.boekingen, na.careBoekingen])
    for (const r of lijst.filter(x => (x.customerKey || x.key) === W.key)) assert.ok(!r.zorg && !r.intake && !r.allergyNote && (!r.note || /^Akkoord op offerte OF-/.test(r.note)));
});

test('de zaak houdt haar administratie, en van Bram is niets weg', () => {
  assert.equal(na.reserveringen.find(r => r.id === W.tafel).status, 'bevestigd');
  assert.equal(na.verblijven.find(v => v.id === W.kamer).status, 'bevestigd');
  assert.ok(na.orders.find(o => o.ref === W.order).items.length);
  const nu = spoor(na, B);
  for (const [tak, wat] of Object.entries(voor.bram)) for (const w of wat)
    assert.ok((nu[tak] || []).includes(w), tak + ': van Bram is ' + w + ' verdwenen');
  const gasten = na.tafelWensen.KIKUNOI.flatMap(t => t.gasten.map(g => g.naam));
  assert.deepEqual(gasten, [B.codenaam], 'alleen Bram zit nog op de tafellijst');
});

test('de zaak hoort dat ze allergieen opnieuw moet vragen, zonder te lezen welke of van wie', () => {
  const bel = code => (na.supplierNotifications[code] || []).filter(n => /opnieuw/.test(n.title)).map(n => n.body).join('\n');
  assert.ok(bel('KIKUNOI').includes(W.order), 'de lopende bestelling staat erbij');
  assert.ok(bel('KIKUNOI').includes(dag(20)) && bel('KIKUNOI').includes(dag(21)), 'en beide tafels');
  assert.ok(bel('HOSHI').length, 'en de kamer');
  assert.match(bel('KIKUNOI'), /afhaalcode/);
  assert.match(bel('KIKUNOI'), /de aankomst van/);
  assert.ok(bel(na.careAanbieders.find(a => a.id === 'zenith').supplierCode).includes('de afspraak '), 'en de zorgaanbieder');
  assert.ok(!bel(W.vak).includes(W.offerteOpen), 'een ingetrokken aanvraag vraagt niets meer');
  for (const code of ['KIKUNOI', 'HOSHI'])
    for (const verboden of [W.codenaam, W.key, 'noten', 'kiwi', 'MEDISCH']) assert.equal(bel(code).includes(verboden), false);
});

test('een offerte: de klus blijft, de open aanvraag stopt, en een SOS houdt alleen dat hij er was', () => {
  const o = id => na.vakOffertes.find(x => x.id === id);
  assert.equal(o(W.offerte).status, 'akkoord');
  assert.equal(o(W.offerteOpen).status, 'ingetrokken');
  const b = na.boekingen.find(x => x.ref === o(W.offerte).boekingRef);
  assert.equal(b.note, 'Akkoord op offerte ' + W.offerte);
  assert.equal(b.service.name, 'Offerte');
  const klusbel = na.supplierNotifications[W.vak].filter(n => n.body.includes('zodat de bel'));
  assert.ok(klusbel.length && klusbel.every(n => n.body.startsWith(B.codenaam)), 'ook het tweede deel van een lange tekst is weg');
  const sos = na.boekingen.find(x => x.ref === W.huur).sos;
  assert.deepEqual(sos.map(s => [s.bericht, s.lat, s.lng]), [['Noodsignaal', undefined, undefined]]);
});

test('live meekijken bij een huurauto stopt, bij Bram niet', () => {
  assert.equal(na.huurLocaties[W.huur], undefined);
  assert.equal(na.huurLocaties[B.huur].aan, true);
});

test('de zaak kan met de tafel en de kamer gewoon verder', async () => {
  await goed('/api/supplier/reservering/beslis', { id: W.tafelOpen, action: 'bevestig' }, kikunoi);
  await goed('/api/supplier/reservering/komst', { id: W.tafel, actie: 'aangekomen' }, kikunoi);
  await goed('/api/supplier/verblijf/checkin', { id: W.kamer }, hotel);
  await goed('/api/supplier/verblijf/beslis', { id: W.kamerOpen, actie: 'weiger' }, hotel);
  await goed('/api/supplier/tafelplan', { datum: dag(20) }, kikunoi);
});

/* Een kern zonder server, om te sturen wat de proef hierboven niet snel haalt. */
const nepKern = (data, meer) => Object.assign({ db: { data }, crypto: require('node:crypto'),
  transactiesLid: { ordersVanKlant: () => [], boekingenVanKlant: key => (data.boekingen || []).filter(b => b.customerKey === key),
    txLedgerAlles: async () => [], txLedgerSchrijf: async () => true, txZonderVeeg: werk => werk(), archiefHerschrijf: () => 0 },
  notifySupplier() {}, sseToSupplier() {},
  careVergeet: () => [], verblijfVergeet: () => [], tafelwensen: { gastVergeet: () => [] },
  vakwerk: { offertesVergeet: () => [], ritmesVergeet() {} } }, meer);
const wis = (kern, key, cn) => require('../server/kern/vergeten/zaken')(kern).wisZaken(key, cn).vragen;
const rond = (kern, key, cn) => require('../server/kern/vergeten/zaken')(kern).wisAlles(key, cn, async doe => doe());

test('een bericht komt er alleen als de zaak het nog nodig heeft', () => {
  const rij = (datum, status, notitie = 'n') => ({ customerKey: 'user-1', customerCodename: 'C', supplierCode: 'X', datum, tijd: '19:00', status, notitie });
  const rijen = [rij(dag(1), 'bevestigd'), rij(dag(0), 'aangekomen'), rij(dag(-9), 'bevestigd'), rij(dag(1), 'geannuleerd'), rij(dag(2), 'bevestigd', '')];
  const vragen = wis(nepKern({ reserveringen: rijen }), 'user-1', 'C');
  assert.deepEqual(vragen.map(v => v.wat), ['de tafel van ' + dag(1) + ' om 19:00', 'de tafel van ' + dag(0) + ' om 19:00']);
  for (const r of rijen) assert.deepEqual([r.customerKey, r.customerCodename, r.notitie], [null, '(verwijderd)', '']);
});

test('een tafel op twee namen: de ander houdt zijn plek, wie er ook betaalde', () => {
  for (const key of ['user-1', 'user-2']) {
    const r = { id: 'r1', customerKey: 'user-1', customerCodename: 'Wilma & Bram', supplierCode: 'BAR', datum: dag(5), tijd: '20:00', status: 'bevestigd', notitie: 'Vonk-date (aanbetaling voldaan)' };
    const vragen = wis(nepKern({ reserveringen: [r] }), key, key === 'user-1' ? 'Wilma' : 'Bram');
    assert.deepEqual(vragen, []);
    assert.equal(r.customerCodename, key === 'user-1' ? '(verwijderd) & Bram' : 'Wilma & (verwijderd)');
    assert.equal(r.customerKey, key === 'user-1' ? null : 'user-1');
    assert.match(r.notitie, /aanbetaling voldaan/);
  }
});

test('een vaste afspraak stopt en wordt niet nog eens ingepland', () => {
  const data = { boekingen: [], vakRitmes: ['user-1', 'user-2'].map((k, i) => ({ id: 'RT-AAA00' + i, supplierCode: 'VAK', customerKey: k,
    customerCodename: 'C' + i, serviceId: 's', dienstNaam: 'Knippen', intervalWeken: 1, tijd: '10:00', start: dag(3), actief: true })) };
  const pro = require('../server/kern/vakwerk/pro3')({ db: { data }, save() {}, isVak: () => true, scho: String, crypto: require('node:crypto'),
    findSupplier: () => ({ code: 'VAK', name: 'Vak', services: [{ id: 's', name: 'Knippen', price: 10 }] }), notify() {}, notifySupplier() {},
    sseToCustomer() {}, sseToSupplier() {}, boekingenVoegToe: b => data.boekingen.push(b), boekingenVanZaak: () => data.boekingen,
    vandaagStr: () => dag(0), geldigeTijd: () => true });
  assert.equal(pro.ritmeTick('VAK'), 2);
  const vragen = wis(nepKern(data, { vakwerk: { offertesVergeet: () => [], ritmesVergeet: pro.ritmesVergeet } }), 'user-1', 'C0');
  assert.deepEqual(vragen, [], 'een notitie van de motor is geen wens');
  assert.equal(pro.ritmeTick('VAK'), 0);
  assert.equal(data.boekingen.length, 2);
  assert.deepEqual(data.vakRitmes.map(r => r.customerKey), ['user-2']);
});

test('een stoel op de tafellijst zonder eigen reservering: de zaak hoort het, en de rest blijft zitten', () => {
  const stoel = (naam, allergenen) => ({ naam, allergenen, wensen: [], notitie: '' });
  const data = { tafelWensen: { EVENT: [{ id: 't', tafel: '4', wanneer: dag(1), gastvrouw: null, gasten: [stoel('Wilma', ['noten']), stoel('Bram', ['kiwi'])] }] } };
  const kern = nepKern(data);
  Object.assign(kern, require('../server/kern/tafelwensen')(Object.assign({ save() {}, schoon: String }, kern)));
  assert.deepEqual(wis(kern, 'user-1', 'Wilma').map(v => [v.code, v.wat]), [['EVENT', 'tafel 4 op de tafellijst']]);
  assert.deepEqual(data.tafelWensen.EVENT[0].gasten.map(g => g.naam), ['Bram']);
});

test('aan een gedeelde tafel houdt een tafelgenoot zijn allergie', () => {
  const regel = (door, stand) => ({ door, stand, allergie: 'noten', notitie: 'zonder ui' });
  const rek = { id: 'k', tafel: '7', status: 'open', gastId: null, at: new Date().toISOString(), regels: [regel('Wilma', 'besteld'), regel('Bram', 'besteld')] };
  rek.regels.forEach((r, i) => { r.id = 'r' + i; });
  const kopie = { rekening: { rekeningId: 'k', regels: rek.regels.map(r => ({ ...r })) } };
  const klaar = { ...rek, id: 'k2', tafel: '8', regels: [regel('Wilma', 'uitgegeven')] };
  const vragen = wis(nepKern({ horeca: { Z: { rekeningen: { k: rek, k2: klaar }, idem: { x: { uit: kopie } } } } }), 'user-1', 'Wilma');
  assert.deepEqual(vragen.map(v => v.wat), ['de rekening van tafel 7'], 'wat al is uitgeserveerd vraagt niets meer');
  assert.deepEqual(rek.regels.map(r => r.allergie), [null, 'noten']);
  assert.deepEqual(kopie.rekening.regels.map(r => r.allergie), [null, 'noten'], 'ook in het bewaarde antwoord');
  assert.equal(klaar.regels[0].notitie, null);
});

test('een stoel op twee namen blijft staan, met de allergie van wie blijft', () => {
  for (const [key, wie, over] of [['user-1', 'Wilma', []], ['user-2', 'Bram', ['noten']]]) {
    const r = { id: 'r1', customerKey: 'user-1', customerCodename: 'Wilma & Bram', supplierCode: 'BAR', datum: dag(5), tijd: '20:00', status: 'bevestigd', tafel: '4' };
    const data = { reserveringen: [r], tafelWensen: { BAR: [{ tafel: '4', wanneer: dag(5), gastvrouw: 'Wilma & Bram',
      gasten: [{ naam: 'Wilma & Bram', allergenen: ['noten'], wensen: [], notitie: '' }] }] } };
    const kern = nepKern(data);
    Object.assign(kern, require('../server/kern/tafelwensen')(Object.assign({ save() {}, schoon: String }, kern)));
    assert.equal(wis(kern, key, wie).length, over.length ? 0 : 1, 'alleen als er een allergie wegging');
    const tafel = data.tafelWensen.BAR[0], naam = r.customerCodename;
    assert.ok(naam.includes('(verwijderd)') && !naam.includes(wie));
    assert.deepEqual([tafel.gastvrouw, tafel.gasten[0].naam, tafel.gasten[0].allergenen], [naam, naam, over]);
  }
});

test('een klus zonder dag blijft lopen, een oude bestelling niet', () => {
  const oud = new Date(Date.now() - 9 * 864e5).toISOString();
  const kern = nepKern({ boekingen: [{ ref: 'B1', customerKey: 'user-1', supplierCode: 'X', status: 'bevestigd', wanneer: null, note: 'n', at: oud }] });
  kern.transactiesLid.ordersVanKlant = () => [{ ref: 'O1', customerKey: 'user-1', supplierCode: 'X', status: 'nieuw', allergyNote: 'n', at: oud }];
  assert.deepEqual(wis(kern, 'user-1', 'C').map(v => v.wat), ['boeking B1']);
});

test('een aankomst en een noodsignaal zonder eigen woorden geven geen bericht', () => {
  const kern = nepKern({ boekingen: [{ ref: 'C1', customerKey: 'user-1', supplierCode: 'Z', status: 'bevestigd', wanneer: dag(3), sos: [{ bericht: 'Noodsignaal op zee', lat: 1 }] }],
    reserveringen: [{ id: 'r', arrivalId: 'a', customerKey: 'user-1', customerCodename: 'C', supplierCode: 'Z', datum: dag(3), tijd: '19:00', status: 'aangevraagd', notitie: 'zaal' }],
    horeca: { Z: { arrivals: { a: { reserveringId: 'r', datum: dag(3), tijd: '19:00', status: 'aangevraagd', wensen: { zone: 'zaal' }, beloften: [{ id: 'tafel' }] } } } } });
  assert.deepEqual(wis(kern, 'user-1', 'C'), []);
});

test('horeca: betaald maar nog niet gekookt telt als lopend, en zijn eigen woorden gaan overal uit', () => {
  const rek = (id, stand) => ({ id, status: 'betaald', gastId: 'Wilma', at: new Date().toISOString(), afhaal: { code: id, opmerking: 'bel aan' }, bezorg: { opmerking: 'achterom', adres: 'Straat 1' },
    regels: [{ id: 'r' + id, door: 'Wilma', stand, allergie: 'noten', bevestigingUitleg: 'De allergie is via Rahul aangepast van "geen" naar "noten"' }] });
  const Z = { rekeningen: { a: rek('A1', 'besteld'), b: rek('B2', 'uitgegeven') },
    verzoeken: [{ door: 'Wilma', tekst: 'epipen', stand: 'open' }, { door: 'Bram', tekst: 'water', stand: 'open' }],
    arrivals: { x: { reserveringId: 'r', datum: dag(3), tijd: '19:00', status: 'aangevraagd', wensen: { allergie: true, zone: 'bar' },
      beloften: [{ id: 'tafel', status: 'persoonlijk-bevestigd' }, { id: 'allergie', status: 'wacht-op-mens' }] } } };
  const kern = nepKern({ horeca: { Z }, reserveringen: [{ id: 'r', arrivalId: 'x', customerKey: 'user-1', customerCodename: 'Wilma', supplierCode: 'Z', datum: dag(3), tijd: '19:00', status: 'aangevraagd' }] });
  assert.deepEqual(wis(kern, 'user-1', 'Wilma').map(v => v.wat), ['de rekening met afhaalcode A1', 'de aankomst van ' + dag(3) + ' om 19:00']);
  assert.doesNotMatch(JSON.stringify(Z), /noten|epipen|bel aan|achterom/);
  assert.equal(Z.rekeningen.a.bezorg.adres, 'Straat 1');
  assert.deepEqual(Z.verzoeken.map(v => [v.door, v.tekst, v.stand]), [['Gast', null, 'open'], ['Bram', 'water', 'open']]);
  assert.deepEqual(Z.arrivals.x.beloften.map(b => [b.id, b.status]), [['tafel', 'persoonlijk-bevestigd'], ['wensen', 'wacht-op-mens']], 'de zaak kan de aankomst nog afronden');
});

test('een afgezegde aankomst gaat niet weer open', () => {
  for (const [status, open, bericht] of [['geannuleerd', 0, 0], ['aangekomen', 0, 1], ['bevestigd', 1, 1]]) {
    const a = { reserveringId: 'r', datum: dag(1), tijd: '19:00', status: 'bevestigd', beloften: [{ id: 'tafel', status: 'persoonlijk-bevestigd' }, { id: 'allergie', status: 'persoonlijk-bevestigd' }] };
    const vragen = wis(nepKern({ horeca: { Z: { arrivals: { a } } }, reserveringen: [{ id: 'r', arrivalId: 'a', customerKey: 'user-1', customerCodename: 'C', supplierCode: 'Z', datum: dag(1), tijd: '19:00', status }] }), 'user-1', 'C');
    assert.deepEqual([a.beloften.filter(b => /wacht/.test(b.status)).length, vragen.length], [open, bericht], status);
    assert.ok(!a.beloften.some(b => b.id === 'allergie'));
  }
});

test('twee tafels op een dag worden allebei gemeld, en een stoel zonder naam blijft', () => {
  const gast = (naam, allergenen) => ({ naam, allergenen, wensen: [], notitie: '' });
  const data = { reserveringen: [{ id: 'r', customerKey: 'user-1', customerCodename: 'C', supplierCode: 'Z', datum: dag(1), tijd: '12:00', tafel: '2', status: 'bevestigd', notitie: 'raam' },
    { id: 's', customerKey: 'user-1', customerCodename: null, supplierCode: 'Z', datum: dag(1), tijd: '15:00', status: 'bevestigd' }],
    tafelWensen: { Z: [{ tafel: '2', wanneer: dag(1), gasten: [gast('C', ['noten'])] }, { tafel: '9', wanneer: dag(1), gasten: [gast('C', ['noten']), gast(null, ['vis'])] }] } };
  const kern = nepKern(data);
  Object.assign(kern, require('../server/kern/tafelwensen')(Object.assign({ save() {}, schoon: String }, kern)));
  assert.deepEqual(wis(kern, 'user-1', 'C').map(v => v.wat), ['de tafel van ' + dag(1) + ' om 12:00', 'tafel 9 op de tafellijst']);
  assert.deepEqual(data.tafelWensen.Z[1].gasten.map(g => g.allergenen), [['vis']]);
});

test('de bel: alleen het hele stuk tekst gaat eruit, een datum blijft heel', () => {
  const bel = ['Wilma: 2027-01-01 20:00, 2p · 2 · in bedenktijd', 'Wilma: 2026-12-31 19:00, 4p · 2 kinderstoelen', 'Bram: 2 · 2'].map(body => ({ title: 't', body }));
  const kern = nepKern({ supplierNotifications: { X: bel }, reserveringen: [{ customerKey: 'user-1', customerCodename: 'Wilma', supplierCode: 'X', status: 'geannuleerd', notitie: '2' }] });
  wis(kern, 'user-1', 'Wilma');
  assert.deepEqual(bel.map(n => n.body), ['Wilma: 2027-01-01 20:00, 2p · in bedenktijd', 'Wilma: 2026-12-31 19:00, 4p · 2 kinderstoelen', 'Bram: 2 · 2']);
});

test('grootboek en archief gaan mee, met bericht als het nog loopt; een storing vooraf wist niets', async () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-vergeten-grootboek-'));
  const ledger = require('../server/db/tx/ledger');
  const { rijVan } = require('../server/db/tx/rij');
  const opslag = { DATA_DIR: map, besloten() {}, beslotenMap() {} };
  await ledger.initLedgerSqlite(opslag, null);
  const order = (i, key) => ({ ref: 'O-' + key + i, customerKey: key, supplierCode: 'X', total: 5, status: i === 2 ? 'nieuw' : 'geserveerd',
    at: new Date(i === 2 ? Date.now() : 1e12 + i % 3).toISOString(), zorg: { medisch: 'x' }, allergyNote: 'n' });
  const boek = require('../server/db/tx/sqliteachter')(opslag); await boek.schema();
  await boek.upsert([...Array(450).keys()].map(i => rijVan('orders', order(i, 'user-1'))).concat([rijVan('orders', order(0, 'user-2')),
    rijVan('boekingen', { ref: 'B-1', customerKey: 'user-1', supplierCode: 'X', status: 'bevestigd', wanneer: dag(30), at: new Date(1e12).toISOString(), note: 'n' })]));
  const archief = require('../server/archief')({ db: { writable: true, data: {} }, save() {}, DATA_DIR: map });
  fs.mkdirSync(archief.MAP, { recursive: true });
  const f = path.join(archief.MAP, 'orders-2001-09.jsonl'), ander = JSON.stringify(order(1, 'user-10'));
  fs.writeFileSync(f, JSON.stringify(order(1, 'user-1')) + '\n' + ander + '\n{halve regel');
  fs.writeFileSync(path.join(archief.MAP, 'boekingen-afgekapt.jsonl'), JSON.stringify({ ref: 'B-2', customerKey: 'user-1', note: 'n' }) + '\n'
    + JSON.stringify({ ref: 'B-3', customerKey: 'user-1', sos: [{ bericht: 'Noodsignaal', lat: 52.1, lng: 4.3 }] }) + '\n');

  const gebeld = [], ram = { ...order(2, 'user-1'), status: 'bezorgd', paid: true };   // in het werkgeheugen al verder dan in het grootboek
  const kern = nepKern({}, { notifySupplier: (code, n) => gebeld.push(n.body) });
  Object.assign(kern.transactiesLid, { archiefHerschrijf: archief.herschrijf, ordersVanKlant: () => [ram], txLedgerSchrijf: ledger.txLedgerSchrijf, txZonderVeeg: ledger.txZonderVeeg,
    txLedgerAlles: async () => { throw new Error('opslag weg'); } });
  await assert.rejects(() => rond(kern, 'user-1', 'C'), /opslag weg/);
  assert.equal(ram.allergyNote, 'n', 'er is nog niets gewist');

  kern.transactiesLid.txLedgerAlles = ledger.txLedgerAlles;
  await rond(kern, 'user-1', 'C');
  const rijen = await ledger.txLedgerAlles('orders', 'user-1');
  assert.equal(rijen.length, 450);
  assert.ok(rijen.every(o => !o.zorg && !o.allergyNote && o.total === 5));
  assert.equal(rijen.find(o => o.ref === ram.ref).status, 'bezorgd', 'de nieuwste stand wint');
  assert.equal((await ledger.txLedgerAlles('boekingen', 'user-1'))[0].note, '');
  assert.equal((await ledger.txLedgerAlles('orders', 'user-2'))[0].allergyNote, 'n');
  assert.equal(gebeld.length, 1, 'de oude stand in het grootboek telt niet mee');
  assert.ok(gebeld[0].includes('boeking B-1'));
  const [een, twee, half] = fs.readFileSync(f, 'utf8').split('\n');
  assert.deepEqual([JSON.parse(een).allergyNote, JSON.parse(een).zorg, JSON.parse(een).total], ['', undefined, 5]);
  assert.deepEqual([twee, half], [ander, '{halve regel'], 'andermans regels staan er letterlijk nog');
  const afgekapt = fs.readFileSync(path.join(archief.MAP, 'boekingen-afgekapt.jsonl'), 'utf8').trim().split('\n').map(x => JSON.parse(x));
  assert.equal(afgekapt[0].note, '');
  assert.deepEqual(afgekapt[1].sos, [{ bericht: 'Noodsignaal' }]);
  fs.rmSync(map, { recursive: true, force: true });
});

test('een verzegeld archief gaat ook mee, en blijft verzegeld als er intussen iets bij komt', () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-vergeten-zegel-'));
  const uit = require('child_process').execFileSync(process.execPath, ['-e', `
    const fs = require('fs'), path = require('path'), regels = require('./server/archiefregels');
    const archief = require('./server/archief')({ db: { writable: true, data: {} }, save() {}, DATA_DIR: ${JSON.stringify(map)} });
    fs.mkdirSync(archief.MAP, { recursive: true });
    const f = path.join(archief.MAP, 'orders-2001-09.jsonl'), rij = (ref, customerKey) => ({ ref, customerKey, allergyNote: 'noten' });
    regels.voegToe(f, [rij('A', 'user-1'), rij('B', 'user-10')]);
    fs.appendFileSync(f, JSON.stringify(rij('C', 'user-1')) + '\\n');   // van voor de sleutel
    const ander = fs.readFileSync(f, 'utf8').split('\\n')[1];
    let keer = 0;
    const n = archief.herschrijf('orders', 'user-1', o => { if (!keer++) regels.voegToe(f, [rij('D', 'user-1')]); o.allergyNote = ''; return true; });
    const alles = [...archief.leesAlles()].map(o => o.ref + ':' + o.allergyNote), ruw = fs.readFileSync(f, 'utf8');
    process.stdout.write(JSON.stringify({ n, alles, zelfde: ruw.split('\\n')[1] === ander, open: /user-1|noten/.test(ruw), mappen: fs.readdirSync(archief.MAP) }));
  `], { cwd: path.join(__dirname, '..'), env: { ...process.env, RTG_ENC_KEY: 'a'.repeat(64) }, encoding: 'utf8' });
  assert.deepEqual(JSON.parse(uit), { n: 3, alles: ['A:', 'B:noten', 'C:', 'D:'], zelfde: true, open: false, mappen: ['orders-2001-09.jsonl'] });
  fs.rmSync(map, { recursive: true, force: true });
});

test('zolang het wissen loopt slaat de veegronde over, en andersom wacht het wissen', async () => {
  let ronde = 0, los;
  const veeg = require('../server/db/tx/vegen')({ db: { writable: true, data: { orders: [{ ref: 'O', at: 'x' }] } }, actief: () => true, venster: () => ({}),
    txBekend: new Proxy({}, { get: () => new Set() }), txLedgerBulk: () => { ronde++; return new Promise(k => { los = k; }); }, TX_KAP: 10, TX_KOP: 0 });
  await veeg.zonderVeeg(async () => { await veeg(); assert.equal(ronde, 0); });
  const bezig = veeg(); let klaar = false;
  const wacht = veeg.zonderVeeg(async () => { klaar = true; });
  for (let i = 0; i < 20; i++) await new Promise(setImmediate);
  assert.equal(klaar, false);
  let af = false; bezig.then(() => { af = true; });
  while (!af) { los(); await new Promise(setImmediate); }
  await wacht;
  assert.equal(klaar, true);
});

test('ontbreekt een domeindeur, dan faalt het wissen hardop en verandert er niets', () => {
  const r = { customerKey: 'user-1', supplierCode: 'X', status: 'bevestigd', notitie: 'n' };
  for (const naam of ['verblijfVergeet', 'careVergeet', 'tafelwensen', 'vakwerk']) {
    assert.throws(() => wis(nepKern({ reserveringen: [r] }, { [naam]: undefined }), 'user-1', 'C'), new RegExp(naam + '.* ontbreekt'));
    assert.equal(r.notitie, 'n');
  }
});

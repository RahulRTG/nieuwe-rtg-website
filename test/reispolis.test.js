/* EEN REISNUMMER, EEN OVERZICHT, EN DE VERZEKERAAR DENKT MEE
   (kern/reisoverzicht.js, kern/reispolis.js). Wat hier bewezen wordt:
   - elke dienst van een reis staat onder een nummer, met stand en geld;
   - na een nee van een zaak staat er wat er op die dagen wel kan;
   - zonder ja van het lid ziet de verzekeraar niets, en vooraf ziet het lid
     precies wat er weggaat; namen van hotels gaan nooit mee;
   - alleen de eigen verzekeraar antwoordt, en nooit zonder uitleg;
   - ontkoppelen haalt de gestuurde lijst weg;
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
const { maakReisoverzicht } = require('../server/kern/reisoverzicht');
const dag = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

test('verdelen: nooit meer dan het maximum, nooit iets dat niet gedekt is', () => {
  const o = { kosten: { vlucht: 5000, rit: 1000, verblijf: 20000 }, totaal: 26000 };
  assert.deepEqual(verdeel(o, { dekt: { vlucht: true, rit: false, verblijf: true }, max: 100000 }), { vergoed: 25000, zelf: 1000 });
  assert.deepEqual(verdeel(o, { dekt: { vlucht: true, rit: true, verblijf: true }, max: 6000 }), { vergoed: 6000, zelf: 20000 });
  assert.deepEqual(verdeel(o, { dekt: {}, max: 0 }), { vergoed: 0, zelf: 26000 });
});

/* Twee verzekeraars en een lid, zonder server. */
function wereld() {
  const db = { data: { suppliers: [{ code: 'A', name: 'Verzekeraar A' }, { code: 'B', name: 'Verzekeraar B' }] } };
  const o = { id: 'or_1234567890ab', versie: 1, status: 'actief', totaal: 10000, vlucht: { id: 'v1', bestemming: 'Porto', datum: dag(5) }, alternatieven: [{ id: 'v2', datum: dag(6), tijd: '10:00' }] };
  const kern = { lucht: { mijnOrders: async key => ({ orders: key === 'lid' ? [o] : [] }), orderVoorstel: async () => ({ ok: true, voorstel: { verschil: 2500, gevolgen: { bijkomend: 500, regels: [{ soort: 'verblijf', titel: 'Hotel Geheim', uitkomst: 'keuze', vervang: { totaal: 9000, was: 8000 } }] } } }) },
    reisoverzicht: async () => ({ reizen: [{ orderId: o.id, bedrag: 18000 }] }) };
  let n = 0;
  const { reispolis: p } = maakReispolis({ kern, db, save() {}, crypto: { randomBytes: () => ({ toString: () => 'x' + (++n) }) }, schoon: (v, m) => String(v == null ? '' : v).trim().slice(0, m), keyVanCodenaam: async c => (c === 'Zwaluw' ? { key: 'lid' } : null), notify() {}, notifySupplier() {} });
  return { p, o, db, S: { key: 'lid' } };
}
const ja = { dekt: { vlucht: true }, max: 2000, toelichting: 'De vlucht is gedekt.' };

test('de verzekeraar ziet niets zonder ja, en een andere verzekeraar nooit', async () => {
  const { p, o, db, S } = wereld(), vraag = b => p.vraag(S, Object.assign({ orderId: o.id }, b));
  assert.equal((await p.nodigUit('A', { codenaam: 'Niemand', van: dag(0), tot: dag(30) })).status, 404);
  assert.equal((await p.nodigUit('A', { codenaam: 'Zwaluw', van: dag(9), tot: dag(3) })).status, 400);
  const pol = (await p.nodigUit('A', { codenaam: 'Zwaluw', van: dag(0), tot: dag(30) })).polis;
  assert.equal((await p.nodigUit('A', { codenaam: 'Zwaluw', van: dag(0), tot: dag(30) })).status, 409, 'geen tweede uitnodiging');
  assert.equal((await vraag()).status, 409, 'uitgenodigd is niet gekoppeld');
  assert.equal(p.koppel('ander', { id: pol.id, ja: true }).status, 404);
  assert.equal(p.koppel('lid', { id: pol.id, ja: true }).ok, true);
  const voor = JSON.stringify(db.data), kijk = await vraag();
  assert.equal(JSON.stringify(db.data), voor, 'bekijken stuurt niets'); assert.equal(kijk.waarde, 18000);
  assert.deepEqual(kijk.opties[0].kosten, { vlucht: 2500, rit: 500, verblijf: 1000 });
  assert.equal(kijk.opties[0].bron, 'reis:RTG-R-1234567890', 'de extra kosten noemen de reis waarop ze zijn gerekend, met het nummer dat het lid toch al deelt');
  const c = kijk.controle; assert.equal((await vraag({ akkoord: true, versie: 9, controle: c })).status, 409, 'andere versie dan het lid zag');
  assert.match((await vraag({ akkoord: true, versie: 1, controle: 'oud' })).error, /bedragen zijn intussen veranderd/, 'andere bedragen dan het lid zag');
  assert.equal(JSON.stringify(db.data), voor, 'een geweigerde vraag stuurt niets');
  const [een, twee] = await Promise.all([vraag({ akkoord: true, versie: 1, controle: c }), vraag({ akkoord: true, versie: 1, controle: c })]);
  assert.equal(een.vraag.reden, 'eigen-wens');
  assert.equal(een.vraag.id, twee.vraag.id, 'een dubbele tik is een vraag');
  const zicht = await p.overzicht('A'); assert.equal(zicht.vragen.length, 1); assert.doesNotMatch(JSON.stringify(zicht), /Hotel Geheim|"lid"/);
  assert.equal((await p.overzicht('B')).vragen.length, 0); assert.equal((await p.antwoord('B', { id: een.vraag.id, ...ja })).status, 404);
  assert.equal((await p.antwoord('A', { id: een.vraag.id, dekt: {} })).status, 400, 'geen nee zonder reden');
  assert.equal((await p.antwoord('A', { id: een.vraag.id, dekt: { vlucht: true }, toelichting: 'x' })).status, 400, 'geen ja zonder bedrag');
  assert.equal((await p.antwoord('A', { id: een.vraag.id, ...ja })).ok, true); assert.equal((await p.antwoord('A', { id: een.vraag.id, ...ja })).status, 409);
  assert.deepEqual(p.voorReis('lid', o.id, 1, 'v2', dag(5)).uitkomst, { totaal: 4000, rechtstreeks: false, vergoed: 2000, zelf: 2000 });
  o.versie = 2; assert.equal((await p.mijn('lid')).vragen[0].stand, 'vervallen'); assert.equal(p.voorReis('lid', o.id, 2, 'v2', dag(5)).uitkomst, null);
  o.vlucht.id = 'v2'; assert.equal((await p.mijn('lid')).vragen[0].stand, 'gekozen'); assert.equal((await p.overzicht('A')).kpi.toegezegd, 2000);
  p.koppel('lid', { id: pol.id, ja: false });
  assert.equal((await p.overzicht('A')).vragen.length, 0); assert.doesNotMatch(JSON.stringify(db.data.reispolis), /"kosten"|toelichting/);
  assert.equal(p.koppel('lid', { id: pol.id, ja: true }).status, 409);
});

test('het overzicht zegt het als een bron niet te lezen is', async () => {
  const kern = { db: { data: {} }, lucht: { mijnOrders: async () => ({ orders: [{ id: 'or_abcdef012345', status: 'vlucht-vervallen', totaal: 100, vlucht: { nummer: 'R1', bestemming: 'Porto', datum: dag(2), tijd: '10:00' } }] }) } };
  const r = await maakReisoverzicht({ kern }).reisoverzicht({ key: 'x' });
  assert.deepEqual(r.stil, ['verblijven', 'tafels', 'boekingen', 'vervoer']); assert.equal(r.reizen[0].tel.letOp, 1); assert.equal(r.reizen[0].reisnummer, 'RTG-R-ABCDEF0123');
});

test('over HTTP: een nummer, een nee met alternatief, en een antwoord tijdens de reis', async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-reispolis-'));
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  const post = (pad, body, token) => fetch(srv.base + pad, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}), body: JSON.stringify(body || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
  const goed = async (...a) => { const r = await post(...a); assert.equal(r.status, 200, a[0] + ': ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
  const inlog = async code => { const m = (await post('/api/supplier/roster', { code })).body.staff.find(x => x.role === 'manager'); return (await goed('/api/supplier/login', { code, staffId: m.id, pin: '1234' })).token; };
  try {
    const ops = await inlog('LUCHT'), segur = await inlog('SEGUR'), hoshi = await inlog('HOSHI'), u = Date.now().toString().slice(-8), mail = 'rp' + u + '@x.nl';
    const lid = (await post('/api/auth/register', { name: 'Reiziger', email: mail, phone: '06' + u, password: 'geheim123', geboortedatum: '1990-05-05', geslacht: 'v', pasApp: 'rtg' })).body.token;
    const gast = await post('/api/member/reispolis', {}, lid); assert.equal(gast.status, 403, 'een gast heeft geen polis'); assert.match(gast.body.error, /voor leden/);
    maakBetaaldRtgTestaccount(TMP, mail);
    await goed('/api/onboarding/paspoort', { nummer: 'NX1234567', vervaldatum: '2032-01-01', nationaliteit: 'Nederlandse', geboortedatum: '1990-05-05' }, lid);
    const v = [];
    for (const [nummer, d, prijs] of [['RT701', 5, 10000], ['RT702', 6, 14000]]) {
      v.push((await goed('/api/lucht/vlucht/maak', { nummer, soort: 'vertrek', bestemming: 'Ibiza', datum: dag(d), tijd: '10:00' }, ops)).vlucht);
      await goed('/api/lucht/verkoop/zet', { id: v[v.length - 1].id, stoelen: 10, prijs }, ops);
    }
    const order = (await goed('/api/member/vluchten/order/maak', { id: v[0].id, aantal: 2, prijs: 10000, idem: 'rp1' }, lid)).order;
    const over = async () => (await goed('/api/member/reisoverzicht', {}, lid)).reizen[0];
    const kamer = (await goed('/api/verblijf', { supplierCode: 'HOSHI', roomId: 'r1', aankomst: dag(5), vertrek: dag(7), personen: 2 }, lid)).verblijf;
    let r = await over(); assert.match(r.reisnummer, /^RTG-R-[0-9A-F]{10}$/); assert.deepEqual(r.tel, { vast: 1, wacht: 1, letOp: 0 });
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
    await goed('/api/member/vluchten/order/wijzig', Object.assign({ versie: vs.versie, verschil: vs.verschil, bijkomend: vs.gevolgen.bijkomend, idem: 'w1' }, wissel), lid);
    assert.equal((await goed('/api/supplier/reispolis', {}, segur)).kpi.opgelost, 1); assert.deepEqual(await eigen(), [pol.id + ' gekoppeld', 'gekozen', 5000]);
    const consent = await goed('/api/toestemming', {}, lid); assert.ok(consent.toestemmingen.some(t => t.laag === 'reispolis'));
    await goed('/api/toestemming/intrek', { laag: 'reispolis', id: pol.id }, lid); assert.equal((await goed('/api/supplier/reispolis', {}, segur)).vragen.length, 0);
    const weg = (await goed('/api/member/reispolis', {}, lid)).vragen[0]; assert.equal((await eigen())[0], pol.id + ' losgekoppeld');
    assert.deepEqual([weg.stand, weg.opties, weg.waarde, weg.antwoord], ['ingetrokken', [], 0, null], 'ook bij het lid is de gestuurde lijst weg');
  } finally { stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); }
});

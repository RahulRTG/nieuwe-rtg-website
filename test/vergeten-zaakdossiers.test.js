/* WAT EEN ZAAK ZELF OVER EEN LID BIJHOUDT EN VOOR HEM KLAARHOUDT, PER DOMEIN (AVG art. 17):
   de vakzaak, de modezaak, het restaurant, de werklijst, de gastenlijst, de verkoopcijfers en
   het reviewscherm. Voor elk domein gelden dezelfde drie dingen als in
   test/vergeten-zaakboeken.test.js: wie er alleen op lijkt verliest niets, wissen legt niets
   aan, en een kapotte (lege) rij houdt het verwijderen niet tegen.

   Dat de verwijderroute dit ook doet bewaken test/vergeten-zaakdossiers-route.test.js en de
   bezem van test/vergeten.test.js. Draai: node --test test/vergeten-zaakdossiers.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const S = path.join(__dirname, '..', 'server');
const heelnaam = require('../server/lib/heelnaam');
const { WEG, OP_VERZOEK } = heelnaam;
const WILMA = 'user-7', BRAM = 'user-70';
const W = 'Zeearend 08A4', B = 'Zeearend 08A5', W_VERLENGD = 'Zeearend 08A44';
const kopie = (x) => JSON.parse(JSON.stringify(x));
const schept = (db, wis) => { const voor = JSON.stringify(db.data); wis(); assert.equal(JSON.stringify(db.data), voor, 'wissen legt niets aan'); };
const dag = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

/* ---------- de naam ---------- */
test('1. een codenaam in kleine letters is dezelfde naam, en de staart telt nog steeds', () => {
  const n = heelnaam(W), demo = heelnaam('Amberen Vos');
  for (const t of ['dag zeearend 08a4, tot dan', 'ZEEAREND 08A4', 'Zeearend 08a4']) assert.equal(n.noemt(t), true, t);
  for (const t of ['zeearend 08a5', 'zeearend 08a44', 'zeearend', 'dezeearend 08a4']) assert.equal(n.noemt(t), false, t);
  assert.equal(n.zonder('Dag zeearend 08a4, net als Zeearend 08A4 en zeearend 08a5.', WEG), 'Dag (verwijderd), net als (verwijderd) en zeearend 08a5.');
  // de vaste demonaam heeft geen staart: die van een ander mag er ook in kleine letters niet in opgaan
  for (const t of ['amberen vos 1a2b kocht', 'Amberen Vos 1a2b', 'amberen vos · 1a2b', 'Amberen Vos ABCD']) assert.equal(demo.noemt(t), false, t);
  for (const t of ['amberen vos belde', 'Amberen Vos deed navraag', 'amberen vos cafe', 'Amberen Vos 2027']) assert.equal(demo.noemt(t), t !== 'Amberen Vos 2027', t);
  assert.equal(heelnaam('Élan Ibis 1A2B').noemt('élan ibis 1a2b'), true, 'ook een letter met een accent');
  assert.equal(heelnaam('A.b (c) 1A2B').noemt('axb (c) 1a2b'), false, 'een punt in de naam is een punt');
});

/* ---------- de vakzaak ---------- */
function vakzaak(data) {
  const db = { data }, berichten = [], boekingen = [];
  const zaak = { code: 'AYAKA', name: 'Ayaka', services: [{ id: 'd1', name: 'Sieraad op maat', price: 90 }] };
  const ctx = { db, save() {}, crypto, findSupplier: (c) => (c === 'AYAKA' ? zaak : null), isVak: () => true, scho: (t) => String(t || ''), geldigeTijd: () => true,
    notify: (key, n) => berichten.push([key, n.body]), notifySupplier() {}, sseToCustomer() {}, sseToSupplier() {}, ordersVanZaak: () => [], geldDag: (b) => b.at,
    boekingenVoegToe: (b) => boekingen.push(b), boekingenVanZaak: () => boekingen, vandaagStr: () => dag(0),
    // de boekingenpoort (kern/vakwerk/boekingsclaim.js) op dezelfde rijen; elk tijdvak is hier vrij
    boekingsWerk: async (opties, werk) => werk({ boekingen, vakRitmes: db.data.vakRitmes || [] }, ctx.findSupplier, { controleerAanvraag: () => ({ ok: true }) }) };
  return { db, berichten, boekingen, pro2: require(path.join(S, 'kern', 'vakwerk', 'pro2'))(ctx), pro3: require(path.join(S, 'kern', 'vakwerk', 'pro3'))(ctx) };
}
const ritme = (id, key, naam) => ({ id, supplierCode: 'AYAKA', supplierName: 'Ayaka', customerKey: key, customerCodename: naam, customerTier: 'rtg', serviceId: 'd1',
  dienstNaam: 'Sieraad op maat', intervalWeken: 1, tijd: '10:00', start: dag(1), laatst: null, actief: true });
const wacht = (id, key, naam) => ({ id, supplierCode: 'AYAKA', customerKey: key, codenaam: naam, dienst: null, datum: dag(9), uitgenodigd: null });

test('2. de vakzaak: vaste afspraak, wachtlijst en onthouden herinnering gaan weg; het bord plant en nodigt niemand meer voor haar uit', async () => {
  const v = vakzaak({ vakRitmes: [ritme('RT-1', WILMA, W), null, ritme('RT-2', BRAM, B), ritme('RT-3', null, W), ritme('RT-4', 'user-9', W)],
    vakWachtlijst: [wacht('WL-1', WILMA, W), null, wacht('WL-2', BRAM, B)],
    vakHerinnerd: { ['AYAKA|' + W + '|d1']: 'x', ['AYAKA|' + B + '|d1']: 'x', ['ANDER|' + W + '|d2']: 'x', ['AYAKA|' + W_VERLENGD + '|d1']: 'x' } });
  assert.deepEqual(v.pro3.afsprakenVergeet(WILMA, W), { ritmes: 2, wachtlijst: 1 });
  assert.equal(v.pro2.herinnerdVergeet(W), 2);
  assert.deepEqual(v.db.data.vakRitmes.map((r) => r && r.id), [null, 'RT-2', 'RT-4'], 'RT-4 is van wie later dezelfde codenaam kreeg: een sleutel gaat voor');
  assert.deepEqual(v.db.data.vakWachtlijst.map((w) => w && w.id), [null, 'WL-2']);
  assert.deepEqual(Object.keys(v.db.data.vakHerinnerd), ['AYAKA|' + B + '|d1', 'AYAKA|' + W_VERLENGD + '|d1']);

  // het bord openen is wat de volgende afspraak inplant
  v.db.data.vakRitmes = v.db.data.vakRitmes.filter(Boolean); v.db.data.vakWachtlijst = v.db.data.vakWachtlijst.filter(Boolean);
  await v.pro3.ritmeTick('AYAKA'); v.pro3.wachtVrij('AYAKA', dag(9)); v.pro3.wachtVrij('AYAKA', dag(9));
  assert.deepEqual(v.boekingen.map((b) => b.customerKey).sort(), [BRAM, 'user-9']);
  assert.deepEqual([...new Set(v.berichten.map(([key]) => key))].sort(), [BRAM, 'user-9'], 'op haar nummer komt niets meer binnen');

  assert.deepEqual(v.pro3.afsprakenVergeet(null, null), { ritmes: 0, wachtlijst: 0 });
  assert.equal(v.pro2.herinnerdVergeet(null), 0);
  const leeg = vakzaak({}); schept(leeg.db, () => { leeg.pro3.afsprakenVergeet(WILMA, W); leeg.pro2.herinnerdVergeet(W); });
});

/* ---------- de modezaak ---------- */
test('3. de modezaak: het dossier gaat weg, wat apart lag gaat terug in de verkoop en een open paskamerverzoek vervalt', () => {
  const { vergeet } = require(path.join(S, 'kern', 'retail', 'vergeten'));
  const dossier = (naam) => ({ maten: { taille: '44' }, voorkeuren: 'Draagt een stoma', wishlist: ['a1'], notities: [{ tekst: 'Voor ' + naam, door: 'Camille', at: 'x' }], historie: [{ bedrag: 320 }], sinds: 'x' });
  const apart = (id, key, status) => ({ id, supplierCode: 'MAISON', key, codenaam: key === BRAM ? B : W, vsku: 'V1', status, price: 320, at: 'x' });
  const pas = (id, key, status) => ({ id, supplierCode: 'MAISON', key, codenaam: key === BRAM ? B : W, vsku: 'V1', paskamer: '2', status, at: 'x' });
  const db = { data: {
    suppliers: [null, { code: 'MAISON', artikelen: [{ id: 'a1', varianten: [{ vsku: 'V1', voorraad: 3 }] }, { id: 'a2' }], klanten: { [WILMA]: dossier(W), [BRAM]: dossier(B) } }, { code: 'KIKUNOI' }, { code: 'LEEG', klanten: { [WILMA]: dossier(W) } }],
    retailApart: [apart('open', WILMA, 'apart'), null, apart('gehaald', WILMA, 'opgehaald'), apart('bram', BRAM, 'apart')],
    paskamerVerzoeken: [pas('open', WILMA, 'gevraagd'), null, pas('klaar', WILMA, 'gebracht'), pas('bram', BRAM, 'gevraagd'), pas('balie', null, 'gevraagd')],
    stylingVoorstellen: [{ id: 's1', supplierCode: 'MAISON', key: WILMA, bericht: 'Voor de uitvaart' }, null, { id: 's2', supplierCode: 'MAISON', key: BRAM, bericht: 'Voor Bram' }] } };
  const voor = kopie(db.data);
  assert.deepEqual(vergeet(db, WILMA, W), { dossiers: 2, apart: 2, paskamer: 3, styling: 1 });
  assert.deepEqual(db.data.suppliers[1].klanten, { [BRAM]: voor.suppliers[1].klanten[BRAM] }, 'user-7 is niet user-70');
  assert.deepEqual(db.data.suppliers[3].klanten, {});
  assert.equal(db.data.suppliers[1].artikelen[0].varianten[0].voorraad, 4, 'alleen het stuk dat nog apart lag komt terug, niet wat al is opgehaald');
  const per = (lijst) => Object.fromEntries(lijst.filter(Boolean).map((r) => [r.id, [r.key, r.codenaam, r.status]]));
  assert.deepEqual(per(db.data.retailApart), { open: [null, null, 'vervallen'], gehaald: [null, null, 'opgehaald'], bram: [BRAM, B, 'apart'] });
  assert.deepEqual(per(db.data.paskamerVerzoeken), { open: [null, null, 'vervallen'], klaar: [null, null, 'gebracht'], bram: [BRAM, B, 'gevraagd'], balie: [null, null, 'vervallen'] });
  assert.deepEqual(db.data.stylingVoorstellen, [null, voor.stylingVoorstellen[2]]);
  assert.deepEqual(vergeet(db, WILMA, W), { dossiers: 0, apart: 0, paskamer: 0, styling: 0 }, 'een tweede keer telt de voorraad niet nog eens op');
  assert.deepEqual(vergeet(db, null, null), { dossiers: 0, apart: 0, paskamer: 0, styling: 0 });
  assert.equal(db.data.suppliers[1].artikelen[0].varianten[0].voorraad, 4);
  const leeg = { data: {} }; schept(leeg, () => vergeet(leeg, WILMA, W));
});

/* ---------- het restaurant ---------- */
const horeca = (data) => { const db = { data }; return { db, ...require(path.join(S, 'kern', 'horeca'))({ db, crypto }) }; };
const regel = (id, door, gastNr, extra) => ({ id, naam: 'Gerecht ' + id, aantal: 1, centen: 1000, door, gastNr, stand: 'besteld', notitie: 'Wens bij ' + id, allergie: 'Lupine bij ' + id, ...extra });
const stoel = (nr, naam, account = naam) => ({ nr, handle: naam, lid: true, account, leeftijd: 40, leeftijdGeverifieerd: true, hash: 'h' + nr });
const rekening = (id, extra) => ({ id, kanaal: 'tafel', tafel: 'T' + id, naam: null, status: 'open', gastId: null, deelnemers: [], regels: [], kortingen: [], betalingen: [], audit: [], door: 'gast', ...extra });
const tekstenVan = (r) => r.regels.map((g) => [g.id, g.notitie, g.allergie, g.door]);

test('4. aan een gedeelde tafel gaat alleen haar stoel leeg; wat een tafelgenoot bestelde blijft met zijn allergie staan', () => {
  const gedeeld = rekening('a', { deelnemers: [stoel(1, B), stoel(2, 'De jarige', W), null], regels: [regel('1', B, 1), regel('2', W, 2), regel('3', 'Mateo Ferrer', 2), regel('4', 'Mateo Ferrer', 1), regel('5', 'Mateo Ferrer', null), regel('6', B, 2)],
    betalingen: [{ centen: 1000, door: W, gastNr: 2 }, { centen: 1000, door: B, gastNr: 1 }],
    audit: [{ actor: W, wat: 'regel-erop', reden: 'allergie-ernstig', apparaat: 'iPhone van Wilma' }, { actor: W, wat: 'betaling', reden: 'op de kaart' }, { actor: B, wat: 'regel-erop', reden: 'allergie-ernstig', apparaat: 'x' }] });
  const getypt = rekening('c', { deelnemers: [{ nr: 1, handle: 'zeearend 08a4', lid: false }, { nr: 2, handle: 'Tante Truus', lid: false }], kortingen: [{ reden: 'Zeearend 08A4 is jarig', centen: 100 }],
    regels: [regel('8', 'Mateo Ferrer', 1), regel('9', 'Mateo Ferrer', 2, { notitie: 'Hetzelfde als zeearend 08a4, zonder ui' })] });
  const h = horeca({ horeca: { KIKUNOI: { rekeningen: { a: gedeeld, leeg: null, b: rekening('b', { deelnemers: [stoel(1, B)], regels: [regel('7', B, 1)] }), c: getypt } } } });
  const voor = kopie(h.db.data.horeca.KIKUNOI.rekeningen), som = h.totaal(gedeeld);
  assert.deepEqual(h.vergeetGast(W), { rekeningen: 2, gasten: 0, vragen: 0 });
  const r = h.db.data.horeca.KIKUNOI.rekeningen.a;
  assert.deepEqual(tekstenVan(r), [['1', 'Wens bij 1', 'Lupine bij 1', B], ['2', null, OP_VERZOEK, 'gast'], ['3', null, OP_VERZOEK, 'Mateo Ferrer'],
    ['4', 'Wens bij 4', 'Lupine bij 4', 'Mateo Ferrer'], ['5', 'Wens bij 5', 'Lupine bij 5', 'Mateo Ferrer'], ['6', 'Wens bij 6', 'Lupine bij 6', B]]);
  assert.deepEqual(r.deelnemers, [stoel(1, B), { nr: 2, handle: 'Gast 2', lid: true, account: null, leeftijd: null, leeftijdGeverifieerd: false, hash: null }, null]);
  assert.deepEqual(r.betalingen.map((b) => [b.centen, b.door]), [[1000, 'gast'], [1000, B]]);
  assert.deepEqual(r.audit.map((a) => [a.actor, a.reden, a.apparaat]), [['gast', null, null], ['gast', 'op de kaart', null], [B, 'allergie-ernstig', 'x']]);
  assert.deepEqual(h.totaal(r), som, 'geen cent verschil');
  assert.deepEqual(h.db.data.horeca.KIKUNOI.rekeningen.b, voor.b);
  // een stoel waar de bediening haar codenaam bij typte, en een ander die haar noemt
  assert.deepEqual(getypt.deelnemers.map((d) => d.handle), ['Gast 1', 'Tante Truus']);
  assert.deepEqual(tekstenVan(getypt), [['8', null, OP_VERZOEK, 'Mateo Ferrer'], ['9', 'Hetzelfde als (verwijderd), zonder ui', 'Lupine bij 9', 'Mateo Ferrer']]);
  assert.deepEqual(getypt.kortingen, [{ reden: '(verwijderd) is jarig', centen: 100 }]);
});

test('5. na het samenvoegen van twee tafels zegt een stoelnummer niets meer: de allergie van een ander blijft staan', () => {
  // haar tafel en die van Bram zijn samengevoegd; allebei zaten zij op stoel 1
  const samen = rekening('a', { deelnemers: [stoel(1, W)], samengevoegdUit: [{ id: 'b' }], regels: [regel('1', W, 1), regel('2', B, 1), regel('3', 'Mateo Ferrer', 1)] });
  const opNaam = rekening('c', { deelnemers: [], gastId: W, samengevoegdUit: [{ id: 'b' }], regels: [regel('4', 'Mateo Ferrer', null), regel('5', B, 1)] });
  const h = horeca({ horeca: { KIKUNOI: { rekeningen: { a: samen, b: rekening('b', { status: 'samengevoegd', deelnemers: [stoel(1, B)] }), c: opNaam } } } });
  h.vergeetGast(W);
  assert.deepEqual(tekstenVan(samen), [['1', null, OP_VERZOEK, 'gast'], ['2', 'Wens bij 2', 'Lupine bij 2', B], ['3', 'Wens bij 3', 'Lupine bij 3', 'Mateo Ferrer']]);
  assert.deepEqual(tekstenVan(opNaam), [['4', null, OP_VERZOEK, 'Mateo Ferrer'], ['5', 'Wens bij 5', 'Lupine bij 5', B]], 'op een rekening op haar naam is van haar wat niet van een ander is');
});

test('6. een rekening op haar naam: het adres, de opmerkingen en de allergie weg; wat nog moet gebeuren zegt dat er iets is verwijderd', () => {
  const bezorg = (stand) => ({ adres: 'Damstraat 18', postcode: '1011AB', lat: 52.3, lng: 4.9, opmerking: 'Bel bij de buren', stand, zone: { id: 'z1' }, kostenCenten: 350 });
  const uitleg = 'De allergie is via Rahul aangepast van "noten" naar "lupine" en bevestigd door Mateo.';
  const thuis = (id, status, stand, stap) => rekening(id, { kanaal: 'bezorging', tafel: null, naam: 'Fam. Jansen', status, gastId: W, door: W, deelnemers: [{ ...stoel(1, W), account: undefined }], bezorg: bezorg(stap),
    regels: [regel('g', W, 1, { stand, bevestiging: 'wacht', bevestigingCode: 'allergie-gewijzigd', bevestigingUitleg: uitleg }), regel('z', 'Mateo Ferrer', null, { stand })], afgewezen: [{ regelId: 'x', naam: 'Kip', reden: 'Dat past niet bij uw allergie' }, null] });
  const h = horeca({ horeca: { KIKUNOI: { rekeningen: { onderweg: thuis('onderweg', 'betaald', 'klaar', 'onderweg'), binnen: thuis('binnen', 'betaald', 'uitgegeven', 'geleverd'), dicht: thuis('dicht', 'geannuleerd', 'besteld', 'aangenomen'),
    afhaal: rekening('afhaal', { gastId: W, afhaal: { code: 'M03', opmerking: 'Mijn oppas haalt het op', stand: 'aangenomen' } }), deel: rekening('deel', { naam: 'Tafel van zeearend 08a4 · deel 2', regels: [regel('d', 'Mateo Ferrer', null)] }), bram: thuis('bram', 'open', 'besteld', 'aangenomen') } } } });
  const alle = h.db.data.horeca.KIKUNOI.rekeningen;
  Object.assign(alle.bram, { gastId: B, door: B, deelnemers: [stoel(1, B)] }); alle.bram.regels[0].door = B;
  const vanBram = kopie(alle.bram);
  assert.equal(h.vergeetGast(W).rekeningen, 5);
  const adres = (r) => [r.bezorg.adres, r.bezorg.postcode, r.bezorg.lat, r.bezorg.lng, r.bezorg.opmerking, r.bezorg.stand, r.bezorg.kostenCenten];
  assert.deepEqual([alle.onderweg, alle.binnen, alle.dicht].map(adres), [[OP_VERZOEK, null, null, null, null, 'onderweg', 350], [null, null, null, null, null, 'geleverd', 350], [null, null, null, null, null, 'aangenomen', 350]]);
  assert.deepEqual([alle.onderweg, alle.binnen, alle.dicht].map((r) => r.regels.map((g) => [g.notitie, g.allergie])), [[[null, OP_VERZOEK], [null, OP_VERZOEK]], [[null, null], [null, null]], [[null, null], [null, null]]]);
  for (const r of [alle.onderweg, alle.binnen, alle.dicht]) {
    assert.deepEqual([r.gastId, r.door, r.naam, r.deelnemers[0].handle, r.afgewezen[0].reden], [W, 'gast', 'Gast', 'Gast 1', null], 'alleen `gastId` houdt haar codenaam');
    assert.equal(/noten|lupine|Mateo\./i.test(r.regels[0].bevestigingUitleg), false, 'ook de uitleg herhaalt de allergie niet');
    assert.equal(r.regels[0].bevestiging, 'wacht', 'een mens moet er nog steeds naar kijken');
  }
  assert.equal(alle.afhaal.afhaal.opmerking, null); assert.equal(alle.afhaal.afhaal.code, 'M03');
  assert.deepEqual([alle.deel.naam, ...tekstenVan(alle.deel)], ['Tafel van (verwijderd) · deel 2', ['d', null, OP_VERZOEK, 'Mateo Ferrer']], 'een afgesplitst deel van haar rekening is ook van haar');
  assert.deepEqual(alle.bram, vanBram);
  assert.deepEqual(h.vergeetGast(null), { rekeningen: 0, gasten: 0, vragen: 0 });
  const leeg = horeca({}); schept(leeg.db, () => leeg.vergeetGast(W));
});

test('7. wat de rekening elders nog herhaalt: het bewaarde antwoord, de actiebon en de vraag aan de zaal', () => {
  const beeld = (ik) => ({ ik: { nr: ik, handle: ik === 1 ? B : W }, deelnemers: [{ nr: 1, handle: B, lid: true }, { nr: 2, handle: W, lid: true }],
    regels: [{ id: '1', gastNr: 1, doorHandle: B, allergie: 'Pinda', notitie: 'x', bevestigingUitleg: 'y' }, { id: '2', gastNr: 2, doorHandle: W, allergie: 'Lupine', notitie: 'x', bevestigingUitleg: 'y' }] });
  const bon = (id, regelId) => ({ id, handeling: 'allergie.aanpassen', stand: 'wacht', waarom: 'De gast meldt lupine', gegevens: { rekeningId: 'a', regelId, allergie: 'Lupine' } });
  const h = horeca({ horeca: { KIKUNOI: { idem: { een: { at: 'x', uit: { ok: true, rekening: beeld(1) } }, twee: { at: 'x', uit: { ok: true, rekening: beeld(2) } }, los: { at: 'x', uit: { ok: true } }, leeg: null },
    rahulBonnen: [bon('b1', '2'), null, bon('b2', '1'), { id: 'b3', gegevens: null }], verzoeken: [{ id: 'v1', rekeningId: 'a', tekst: 'Mijn dochter is ziek', door: W, stand: 'open' }, null, { id: 'v2', rekeningId: 'eigen', tekst: 'Een haar', door: 'Gast 1', stand: 'opgepakt' }, { id: 'v3', rekeningId: 'a', tekst: 'Water voor zeearend 08a4 graag', door: B, stand: 'open' }],
    rekeningen: { a: rekening('a', { deelnemers: [stoel(1, B), stoel(2, W)], regels: [regel('1', B, 1), regel('2', W, 2)] }), eigen: rekening('eigen', { gastId: W }) } }, LEEG: null } });
  assert.equal(h.vergeetGast(W).vragen, 2);
  const d = h.db.data.horeca.KIKUNOI, over = d.idem.een.uit.rekening;
  assert.deepEqual(Object.keys(d.idem), ['een', 'los', 'leeg'], 'haar eigen antwoord is weg; dat van Bram niet, anders werd een tweede tik een tweede bestelling');
  assert.deepEqual(over.deelnemers.map((x) => x.handle), [B, 'Gast 2']);
  assert.deepEqual(over.regels.map((g) => [g.doorHandle, g.allergie, g.notitie]), [[B, 'Pinda', 'x'], ['Gast 2', null, null]]);
  assert.deepEqual(d.rahulBonnen.filter(Boolean).map((b) => [b.id, b.waarom, b.gegevens && b.gegevens.allergie]), [['b1', null, OP_VERZOEK], ['b2', 'De gast meldt lupine', 'Lupine'], ['b3', undefined, null]]);
  assert.deepEqual(d.verzoeken.filter(Boolean).map((v) => [v.id, v.tekst, v.door, v.stand]), [['v1', null, 'Gast', 'open'], ['v2', null, 'Gast', 'opgepakt'], ['v3', 'Water voor (verwijderd) graag', B, 'open']]);
});

test('7a. de gastopdrachten die de rekening zelf onthoudt (gastherhaling.js) dragen haar allergie ook niet meer', () => {
  const beeld = { deelnemers: [{ nr: 1, handle: B, lid: true }, { nr: 2, handle: W, lid: true }],
    regels: [{ id: '1', gastNr: 1, doorHandle: B, allergie: 'Pinda', notitie: 'x' }, { id: '2', gastNr: 2, doorHandle: W, allergie: 'Lupine', notitie: 'Rolstoel' }] };
  const stap = (actor, stand, uit) => ({ versie: 1, stand, inhoudHash: 'h-' + actor, at: 'x', context: { actor, sessie: 's-' + actor, idem: 'i-' + actor, handeling: 'bestel' }, ...(uit ? { uit: kopie(uit) } : {}) });
  const r = rekening('a', { deelnemers: [stoel(1, B), stoel(2, W)], regels: [regel('1', B, 1), regel('2', W, 2)],
    gastherhaling: { versie: 1, intenties: { haar: stap(W, 'voltooid', { ok: true, rekening: beeld }), open: stap(W, 'onbeslist'), bram: stap(B, 'voltooid', { ok: true, rekening: beeld }), leeg: null } } });
  const h = horeca({ horeca: { KIKUNOI: { rekeningen: { a: r, zonder: rekening('zonder', { gastId: W }) } } } });
  h.vergeetGast(W);
  const rijen = h.db.data.horeca.KIKUNOI.rekeningen.a.gastherhaling.intenties, tekst = JSON.stringify(rijen);
  assert.deepEqual(Object.keys(rijen), ['open', 'bram', 'leeg'], 'wat van Bram is blijft, anders werd zijn tweede tik een tweede bestelling');
  assert.equal(rijen.open.stand, 'onbeslist', 'een onbesliste betaling houdt de rekening bij de bediening');
  assert.equal(new RegExp(W + '|Lupine|Rolstoel').test(tekst), false, tekst);
  assert.deepEqual([rijen.bram.context.actor, rijen.bram.inhoudHash, rijen.bram.uit.rekening.regels[0].allergie], [B, 'h-' + B, 'Pinda']);
});

test('8. het gastprofiel gaat in zijn geheel weg, ook als de bediening de naam in kleine letters typte', () => {
  const profiel = (naam, extra) => ({ naam, allergie: 'Noten', voorkeur: null, punten: 3, bezoeken: 2, notities: [{ tekst: 'Komt met ' + naam, door: 'Mateo', at: 'x' }], ...extra });
  const h = horeca({ horeca: { KIKUNOI: { gasten: { [W.toLowerCase()]: profiel(W.toLowerCase()), ['mevrouw ' + W.toLowerCase()]: profiel('Mevrouw ' + W), leeg: null,
    [B.toLowerCase()]: profiel(B, { voorkeur: 'Zit graag naast zeearend 08a4' }), [W_VERLENGD.toLowerCase()]: profiel(W_VERLENGD) } } } });
  assert.equal(h.vergeetGast(W).gasten, 2);
  const { gasten } = h.db.data.horeca.KIKUNOI;
  assert.deepEqual(Object.keys(gasten), ['leeg', B.toLowerCase(), W_VERLENGD.toLowerCase()]);
  assert.deepEqual([gasten[B.toLowerCase()].voorkeur, gasten[B.toLowerCase()].allergie, gasten[B.toLowerCase()].punten], ['Zit graag naast (verwijderd)', 'Noten', 3]);
});

/* ---------- de werklijst en de bel ---------- */
const { vergeet: wisWerklijst, afzender } = require(path.join(S, 'kern', 'leverancier', 'werklijst-vergeten'));
const sleutelVoor = (doel) => crypto.createHash('sha256').update('geheim|' + doel).digest();
const VERVALLEN = ['Melding vervallen', 'De inhoud is niet meer beschikbaar.'];
const T0 = '2026-12-01T19:15:42.000Z', T1 = '2026-12-01T19:15:42.250Z', LATER = '2026-12-03T08:00:00.000Z';
const klus = (id, woorden, by, extra) => ({ id, text: 'Vraag via de website: ' + woorden, room: null, status: 'open', by, at: T0, ...extra });
const bel = (id, title, body, extra) => ({ id, read: false, at: T1, icon: 'berichten', title, body, ...extra });

test('9. een bericht via de site: de klus blijft met haar stand, zonder naam en zonder woorden, ook als een medewerker haar al oppakte', () => {
  const zegel = (key, id) => afzender(sleutelVoor, key, id);
  const db = { data: { suppliers: [null, { code: 'KIKUNOI', name: 'Sal de Mar' }],
    notifications: { [WILMA]: [{ title: 'Verstuurd naar Sal de Mar', at: '2026-12-02T10:00:00.120Z' }, null] },
    tickets: { KIKUNOI: [
      klus('nieuw', 'Mijn moeder heeft een infuus', 'RTG-web · ' + W, { webVan: zegel(WILMA, 'nieuw'), webIdem: 'i', webVinger: 'v' }),
      klus('opgepakt', 'Kan de rolstoel erin?', 'Mateo Ferrer', { status: 'klaar', doneBy: 'Mateo Ferrer', webVan: zegel(WILMA, 'opgepakt') }),
      klus('oud', 'Is er een lift?', 'RTG-web · ' + W, { at: LATER }),
      klus('oudOpgepakt', 'Mijn hond is blind', 'Mateo Ferrer', { status: 'bezig', at: '2026-12-02T10:00:00.000Z' }), null,
      klus('bram', 'Kan ik fietsen stallen?', 'RTG-web · ' + B, { webVan: zegel(BRAM, 'bram') }),
      klus('bramOpgepakt', 'Tot hoe laat zijn jullie open?', 'Mateo Ferrer', { at: LATER }),
      { id: 'eigen', text: 'Kamer 4 klaar voor zeearend 08a4', room: '4', status: 'open', by: 'Mateo Ferrer', at: T0 }
    ], LEEG: null },
    supplierNotifications: { KIKUNOI: [
      bel('n1', 'Vraag via uw website', 'Mijn moeder heeft een infuus', { over: { soort: 'klus', id: 'nieuw' } }), bel('n2', 'Vraag via uw website', 'Is er een lift?', { at: LATER }),
      bel('n3', 'Vraag via uw website', 'Mijn hond is blind', { at: '2026-12-02T10:00:00.004Z' }), null,
      bel('b1', 'Vraag via uw website', 'Kan ik fietsen stallen?', { over: { soort: 'klus', id: 'bram' } }), bel('b2', 'Vraag via uw website', 'Is er een lift?', { at: T0 })
    ] } } };
  const voor = kopie(db.data);
  assert.deepEqual(wisWerklijst(db, { key: WILMA, codenaam: W, sleutelVoor }), { hulpvragen: 0, klussen: 4, meldingen: 3 });
  const per = Object.fromEntries(db.data.tickets.KIKUNOI.filter(Boolean).map((t) => [t.id, t])), was = Object.fromEntries(voor.tickets.KIKUNOI.filter(Boolean).map((t) => [t.id, t]));
  const leeg = 'Vraag via de website: ' + OP_VERZOEK;
  assert.deepEqual(['nieuw', 'opgepakt', 'oud', 'oudOpgepakt'].map((id) => [per[id].text, per[id].by, per[id].status]),
    [[leeg, 'RTG-web · (verwijderd)', 'open'], [leeg, 'Mateo Ferrer', 'klaar'], [leeg, 'RTG-web · (verwijderd)', 'open'], [leeg, 'Mateo Ferrer', 'bezig']]);
  for (const id of ['nieuw', 'opgepakt', 'oud', 'oudOpgepakt']) for (const veld of ['webVan', 'webIdem', 'webVinger']) assert.equal(veld in per[id], false, id + ' ' + veld);
  assert.deepEqual([per.bram, per.bramOpgepakt], [was.bram, was.bramOpgepakt], 'een klus van een ander blijft zoals zij was');
  assert.equal(per.eigen.text, 'Kamer 4 klaar voor (verwijderd)', 'een klus van de zaak zelf blijft, zonder de naam');
  const n = Object.fromEntries(db.data.supplierNotifications.KIKUNOI.filter(Boolean).map((x) => [x.id, x])), wasN = voor.supplierNotifications.KIKUNOI;
  for (const id of ['n1', 'n2', 'n3']) { assert.deepEqual([n[id].title, n[id].body], VERVALLEN, id); assert.equal('over' in n[id], false); assert.match(n[id].at, /T00:00:00/); }
  assert.deepEqual([n.b1, n.b2], [wasN[4], wasN[5]], 'dezelfde woorden van een ander, op een ander moment, zijn van een ander');
});

test('10. het zegel op een klus zegt de zaak niets: het is niet na te rekenen, en zonder kluis komt er geen', () => {
  const zegel = afzender(sleutelVoor, WILMA, 'k1'), [merk, lid] = zegel.split('.');
  assert.match(zegel, /^[0-9a-f]{8}\.[0-9a-f]{32}$/);
  for (const ander of [afzender(sleutelVoor, WILMA, 'k2'), afzender(sleutelVoor, BRAM, 'k1')]) {
    assert.equal(ander.split('.')[0], merk, 'het voorste deel is van de server en voor iedereen gelijk');
    assert.notEqual(ander.split('.')[1], lid, 'twee klussen van hetzelfde lid zijn niet aan elkaar te knopen, en van een ander is het ook anders');
  }
  for (let i = 0; i < 100; i++) for (const t of ['user-' + i, 'user-' + i + '|k1']) assert.equal(crypto.createHash('sha256').update(t).digest('hex').startsWith(lid.slice(0, 16)), false);
  assert.deepEqual([afzender(() => null, WILMA, 'k1'), afzender(sleutelVoor, null, 'k1')], [null, null]);
});

test('10b. is de sleutel van de server intussen vervangen, dan telt een oud zegel niet meer en vindt de naam of het moment de klus', () => {
  const vorige = (doel) => crypto.createHash('sha256').update('vorig geheim|' + doel).digest(), was = (key, id) => ({ webVan: afzender(vorige, key, id) });
  const tickets = () => [klus('eigen', 'Kan de rolstoel erin?', 'RTG-web · ' + W, was(WILMA, 'eigen')), klus('opgepakt', 'Mijn hond is blind', 'Mateo Ferrer', { ...was(WILMA, 'opgepakt'), at: LATER }),
    klus('bram', 'Kan ik fietsen stallen?', 'RTG-web · ' + B, was(BRAM, 'bram')), klus('naamgenoot', 'Is er een lift?', 'RTG-web · ' + W, { webVan: afzender(sleutelVoor, 'user-9', 'naamgenoot') })];
  const db = { data: { suppliers: [{ code: 'KIKUNOI', name: 'Sal de Mar' }], notifications: { [WILMA]: [{ title: 'Verstuurd naar Sal de Mar', at: LATER }] }, tickets: { KIKUNOI: tickets() } } };
  assert.equal(wisWerklijst(db, { key: WILMA, codenaam: W, sleutelVoor }).klussen, 2);
  assert.deepEqual(db.data.tickets.KIKUNOI.map((t) => t.text.includes(OP_VERZOEK)), [true, true, false, false], 'een zegel van nu gaat voor de naam: die klus is van wie later dezelfde codenaam kreeg');
});

test('11. "Beslissing gevraagd" en een hulpvraag aan tafel: op de verwijzing, en voor wat er al stond op de reden en het moment', () => {
  const r = (id, key, reden, op) => ({ id, supplierCode: 'KIKUNOI', customerKey: key, datum: '2027-03-05', tijd: '18:45', personen: 3, doorgezet: { op, reden, door: 'Mateo' } });
  const zin = (reden) => '2027-03-05 18:45, 3p: ' + reden + '. Mogelijk: nee, wachtlijst, andere tijd of een alternatief.';
  const db = { data: {
    reserveringen: [r('r1', WILMA, 'Een gebarentolk', T0), null, r('r2', WILMA, 'Een blindengeleidehond', LATER), r('r3', BRAM, 'Een gebarentolk', LATER), { id: 'r4', supplierCode: 'KIKUNOI', customerKey: WILMA }],
    supplierNotifications: { KIKUNOI: [bel('n1', 'Beslissing gevraagd', zin('Een gebarentolk'), { over: { soort: 'reservering', id: 'r1' } }), bel('n2', 'Beslissing gevraagd', zin('Een blindengeleidehond'), { at: LATER }),
      bel('b1', 'Beslissing gevraagd', zin('Een gebarentolk'), { at: LATER, over: { soort: 'reservering', id: 'r3' } }), bel('b2', 'Beslissing gevraagd', zin('Een gebarentolk'), { at: LATER })] },
    aandacht: { KIKUNOI: [{ id: 'a1', key: WILMA, codename: W, tafel: '4', reden: 'Mijn man valt flauw' }, null, { id: 'a2', key: BRAM, codename: B, reden: 'De rekening' }, { id: 'a3', codename: W }, { id: 'a4', key: 'user-9', codename: W }], AYAKA: null } } };
  const voor = kopie(db.data);
  assert.deepEqual(wisWerklijst(db, { key: WILMA, codenaam: W, sleutelVoor }), { hulpvragen: 2, klussen: 0, meldingen: 2 });
  const n = db.data.supplierNotifications.KIKUNOI;
  assert.deepEqual(n.slice(0, 2).map((x) => [x.title, x.body]), [VERVALLEN, VERVALLEN]);
  assert.deepEqual(n.slice(2), voor.supplierNotifications.KIKUNOI.slice(2), 'dezelfde reden bij de reservering van Bram blijft staan');
  assert.deepEqual(db.data.reserveringen, voor.reserveringen, 'de reservering zelf is van de transactielaag');
  assert.deepEqual(db.data.aandacht.KIKUNOI.map((x) => x && x.id), [null, 'a2', 'a4'], 'op sleutel, en op codenaam alleen waar geen sleutel staat');
  assert.deepEqual(wisWerklijst(db, { key: null, codenaam: null, sleutelVoor }), { hulpvragen: 0, klussen: 0, meldingen: 0 });
  const leeg = { data: {} }; schept(leeg, () => wisWerklijst(leeg, { key: WILMA, codenaam: W, sleutelVoor }));
});

/* ---------- de avonden en de wachtlijst ---------- */
function uitjes(data) {
  const db = { data }, berichten = [], bellen = [];
  const api = require(path.join(S, 'kern', 'ervaring', 'leden', 'annuleren'))({ db, save() {}, findSupplier: (c) => (data.suppliers || []).find((s) => s && s.code === c), notify: (key, n) => berichten.push([key, n.title]),
    notifySupplier: (code, n) => bellen.push(n), sseToSupplier() {}, sseToOffice() {}, sseToCustomer() {}, ticketsVoorSlot: () => [], id: () => 'x', nu: () => new Date().toISOString(), payVan: () => null });
  return { db, berichten, bellen, ...api };
}
const gast = (key, codename, extra) => ({ key, codename, qty: 2, at: 'x', checkedIn: false, ...extra });
const wil = (id, doel, key, codename) => ({ id, doel, supplierCode: 'CLUB', omschrijving: 'de avond', key, codename, at: 'x' });

test('12. van een komende gastenlijst gaat zij af, en de eerste wachtende krijgt hetzelfde bericht als bij een gewone afmelding', () => {
  const avonden = () => [{ id: 'komt', name: 'Wijn', date: dag(30), guests: [gast(WILMA, W), null, gast(BRAM, B)] }, { id: 'geweest', name: 'Kaas', date: dag(-20), guests: [gast(WILMA, W, { qty: 3 }), gast(BRAM, B)] },
    { id: 'binnen', name: 'Nu', date: dag(0), guests: [gast(WILMA, W, { checkedIn: true })] }, { id: 'vol', name: 'Zonder wachtlijst', date: dag(5), guests: [gast(WILMA, W)] }, null, { id: 'zonder', date: dag(5) }];
  const u = uitjes({ suppliers: [null, { code: 'CLUB', name: 'Club', events: avonden() }, { code: 'KAAL' }],
    wachtlijsten: [wil('w1', 'event:CLUB:komt', WILMA, W), null, wil('w2', 'slot:CLUB:a:' + dag(3) + ':10:00', WILMA, W), wil('w3', 'drop:CLUB:d', WILMA, W), wil('w4', 'event:CLUB:komt', BRAM, B), wil('w5', 'event:CLUB:komt', 'user-9', W), wil('w6', 'event:CLUB:geweest', BRAM, B)] });
  assert.deepEqual(u.uitjesVergeet(WILMA, W), { wachtlijst: 3, avonden: 4 });
  const per = Object.fromEntries(u.db.data.suppliers[1].events.filter(Boolean).map((e) => [e.id, (e.guests || []).filter(Boolean).map((g) => [g.key, g.codename, g.qty, g.checkedIn])]));
  assert.deepEqual(per, { komt: [[BRAM, B, 2, false]], geweest: [[null, WEG, 3, false], [BRAM, B, 2, false]], binnen: [[null, WEG, 2, true]], vol: [], zonder: [] });
  assert.deepEqual(u.berichten, [[BRAM, 'Er is een plek vrij!']], 'een bericht, aan de eerste op de lijst; voor een avond die geweest is niet');
  assert.deepEqual(u.db.data.wachtlijsten.map((w) => w && w.id), [null, 'w5', 'w6'], 'user-9 kreeg later dezelfde codenaam en houdt zijn plek');
  assert.deepEqual(u.bellen, [], 'de zaak krijgt geen melding met haar naam');

  // de gewone afmelding doet voor de wachtende precies hetzelfde
  const g = uitjes({ suppliers: [{ code: 'CLUB', name: 'Club', events: avonden().slice(0, 1).map((e) => ({ ...e, guests: e.guests.filter(Boolean) })) }], wachtlijsten: [wil('w4', 'event:CLUB:komt', BRAM, B)] });
  g.rsvpAnnuleer(WILMA, 'CLUB', 'komt');
  assert.deepEqual(g.berichten, u.berichten);

  assert.deepEqual(u.uitjesVergeet(null, null), { wachtlijst: 0, avonden: 0 }, 'zonder sleutel en naam raakt hij niets, ook geen gast waar beide al uit zijn');
  const leeg = uitjes({}); schept(leeg.db, () => leeg.uitjesVergeet(WILMA, W));
  const stil = uitjes({ suppliers: [{ code: 'CLUB', name: 'Club', events: [{ id: 'vol', date: dag(5), guests: [gast(WILMA, W)] }] }] });
  stil.uitjesVergeet(WILMA, W);
  assert.equal('wachtlijsten' in stil.db.data, false, 'komt er een plek vrij waar niemand op wacht, dan ontstaat er geen wachtlijst');
});

/* ---------- de verkoopcijfers ---------- */
test('13. een offerte die openstond toen de klant zijn gegevens liet verwijderen, is geen verloren verkoop', () => {
  const eigen = (db) => require(path.join(S, 'kern', 'eigencollectie'))({ db, domein: 'proef', bezit: { vakOffertes: 'lijst' } });
  const { offertes } = require(path.join(S, 'kern', 'vakwerk', 'vergeten'));
  const o = (id, status, key = BRAM, extra) => ({ id, supplierCode: 'AYAKA', customerKey: key, customerCodename: key === WILMA ? W : B, omschrijving: 'x', status, at: LATER, ...extra });
  const db = { data: { vakOffertes: [...[1, 2, 3, 4, 5].map((i) => o('win' + i, 'akkoord')), o('wv', 'aangevraagd', WILMA), o('wb', 'aangeboden', WILMA, { prijs: 1200, antwoordAt: LATER })] } };
  const { pijplijn } = require(path.join(S, 'kern', 'onderneming', 'pijplijn'))({ db, zaakVan: () => ({ code: 'AYAKA' }) });
  const stand = () => { const p = pijplijn({}, Date.parse(LATER)); return [p.scoringskans.percentage, p.stadia.find((s) => s.id === 'ingetrokken').aantal, p.open.bedrag]; };
  assert.deepEqual(stand(), [100, 0, 1200]);
  offertes({ eigen: eigen(db), boekingenVanZaak: () => [] })(WILMA, W);
  assert.deepEqual(stand(), [100, 0, null], 'de kans blijft 100% en er staat geen "De klant trok de aanvraag in"');
  // wie zelf afhaakte telt nog steeds, ook als hij daarna zijn gegevens laat verwijderen
  db.data.vakOffertes.push(o('zelf', 'ingetrokken', WILMA));
  assert.deepEqual(stand().slice(0, 2), [83, 1]);
  offertes({ eigen: eigen(db), boekingenVanZaak: () => [] })(WILMA, W);
  assert.deepEqual(stand().slice(0, 2), [83, 1]);
});

/* ---------- het reviewscherm ---------- */
test('14. het reviewscherm zegt niet "1 review(s)" en "Nog geen reviews" tegelijk', () => {
  const bron = fs.readFileSync(path.join(__dirname, '..', 'public', 'apps', 'leverancier', 'leverancier-82.js'), 'utf8');
  const van = bron.indexOf('function renderReviews(){'), tot = bron.indexOf('el.innerHTML = h;', van);
  assert.ok(van > 0 && tot > van, 'het scherm staat waar deze toets het zoekt');
  const toon = (rating, recent) => {
    const el = {};
    new Function('$', 'state', 'T', 'esc', 'timeAgo', bron.slice(van, tot) + 'el.innerHTML = h; }\nrenderReviews();')(() => el, { reviews: { rating, recent } }, (k, t) => t, String, () => 'zojuist');
    return el.innerHTML.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  };
  const gewist = toon({ score: 1, aantal: 1 }, []);
  assert.match(gewist, /1 review\(s\)/);
  assert.match(gewist, /Er zijn geen beoordelingen meer te lezen; het cijfer telt nog mee\./);
  assert.doesNotMatch(gewist, /Nog geen reviews/);
  assert.match(toon(null, []), /Nog geen reviews\. Na elke afgeronde dienst/, 'een zaak zonder beoordelingen leest wat zij altijd las');
  assert.doesNotMatch(toon({ score: 4, aantal: 1 }, [{ id: 'r', score: 4, codename: B, tekst: 'Mooi', at: T0 }]), /geen/);
});

/* ---------- hoofdletters en het adres ---------- */
test('15. een notitie en een concept vinden haar ook in kleine letters en onder haar RTMAIL-adres', () => {
  const db = { data: { vakKlantNotities: { AYAKA: { [W.toLowerCase()]: 'Moeder is ziek', [B.toLowerCase()]: 'Zus van zeearend 08a4', [W_VERLENGD.toLowerCase()]: 'Vaste klant' }, LEEG: null } } };
  const boek = require(path.join(S, 'kern', 'klantenboek'))({ db, save() {}, scho: (t) => t, boekingenVanZaak: () => [], ordersVanZaak: () => [] });
  assert.equal(boek.vergeet(W), 1);
  assert.deepEqual(db.data.vakKlantNotities.AYAKA, { [B.toLowerCase()]: 'Zus van (verwijderd)', [W_VERLENGD.toLowerCase()]: 'Vaste klant' });

  const adres = require(path.join(S, 'kern', 'rtmail-adres'));
  const lade = require(path.join(S, 'kern', 'rtmail-schrijf'))({ db, save() {}, crypto, rtmail: { normAdres: (a) => adres.ontleed(a).adres } });
  const zaak = adres.adresVoor('zaak', 'AYAKA'), bram = adres.adresVoor('rtg', B), haar = adres.adresVoor('lifestyle', W), oud = 'Zeearend08a4@rtmail';
  const lang = adres.adresVoor('rtg', W_VERLENGD), buiten = 'zeearend-08a4@elders.example';
  const id = lade.bewaar(zaak, { naar: bram, onderwerp: 'Stuur door naar ' + haar, tekst: `Schrijf ${haar}, of ${oud}. Niet ${lang} en niet ${buiten}; dag zeearend 08a4!` }).concept.id;
  db.data.rtmailSchrijf.concepten.push(null, { id: 'kaal', bus: 'x', van: zaak, naar: bram });
  assert.equal(lade.vergeet(W), 0, 'het concept is aan een ander en blijft');
  const c = db.data.rtmailSchrijf.concepten.find((x) => x && x.id === id);
  assert.equal(c.onderwerp, 'Stuur door naar (verwijderd)');
  assert.equal(c.tekst, `Schrijf (verwijderd), of (verwijderd). Niet ${lang} en niet ${buiten}; dag (verwijderd)!`, 'een adres buiten het huis is van een ander');
  assert.deepEqual(db.data.rtmailSchrijf.concepten.slice(-1), [{ id: 'kaal', bus: 'x', van: zaak, naar: bram }], 'een concept zonder tekst krijgt er geen');
});

/* ---------- een kapotte rij ---------- */
test('16. een lege rij tussen de Mall-vragen houdt het verwijderen niet tegen', () => {
  const rij = (id, key) => ({ id, versie: 1, key, codename: 'x', wat: 'Een vraag', status: 'open', reacties: [], verloop: [] });
  const db = { data: { mallAanvragen: [null, rij('a', WILMA), rij('b', BRAM)] } };
  const { mallAanvragen } = require(path.join(S, 'kern', 'mall', 'aanvragen'))({ db, crypto, plek: require(path.join(S, 'kern', 'mall', 'plek'))({}), bijeen: async (werk) => werk(), save() {} });
  assert.equal(mallAanvragen.vergeet(WILMA), 1);
  assert.deepEqual(db.data.mallAanvragen, [null, rij('b', BRAM)]);
});

/* ---------- bedragen, passen en een lopende terugbetaling ---------- */
test('17. zijn budget en zijn pas gaan van de offerte en de Mall-klus, ook als de zaak de klus houdt', () => {
  const db = { data: { vakOffertes: [{ id: 'OF-1', supplierCode: 'AYAKA', customerKey: WILMA, customerTier: 'business', customerCodename: W, omschrijving: 'x', budget: 1234, prijs: 900, status: 'akkoord' }],
    mallAanvragen: [{ id: 'a', versie: 1, key: WILMA, tier: 'business', codename: W, wat: 'x', budget: 1234, status: 'afgerond', reacties: [], verloop: [] }] } };
  require(path.join(S, 'kern', 'vakwerk', 'vergeten')).offertes({ eigen: { kijk: (n) => db.data[n] }, boekingenVanZaak: () => [] })(WILMA, W);
  const { mallAanvragen } = require(path.join(S, 'kern', 'mall', 'aanvragen'))({ db, crypto, plek: require(path.join(S, 'kern', 'mall', 'plek'))({}), bijeen: async (werk) => werk(), save() {} });
  mallAanvragen.vergeet(WILMA);
  assert.deepEqual([db.data.vakOffertes[0].budget, db.data.vakOffertes[0].customerTier, db.data.vakOffertes[0].prijs], [null, null, 900], 'de prijs is van de zaak');
  assert.deepEqual([db.data.mallAanvragen[0].budget, db.data.mallAanvragen[0].tier], [null, null]);
  assert.equal(JSON.stringify(db.data).includes('1234'), false);
});
test('18. een terugbetaling die al liep, is na het wissen van de omschrijving nog af te ronden', async () => {
  const boeking = { ref: 'B1', supplierCode: 'AYAKA', customerKey: WILMA, customerTier: 'rtg', customerCodename: W, price: 50, status: 'bevestigd', paid: true, service: { id: 'offerte-1', name: 'Offerte: de badkamer', price: 50 } };
  const waarden = { boekingen: [boeking], suppliers: [] };
  const claim = require(path.join(S, 'kern', 'vakwerk', 'boekingsclaim'))({ crypto, bewerkCollectie: (vorm, doe) => doe(waarden) });
  const mag = { actueel: () => true }, sessie = { key: WILMA };
  const start = claim.annuleerClaim(sessie, 'B1', mag);
  assert.equal(start.ok, true, JSON.stringify(start));
  require(path.join(S, 'kern', 'vergeten', 'zaakrij')).KAAL.boekingen(boeking);
  assert.equal(boeking.service.name, 'Offerte');
  const af = { poging: boeking.betaalClaim.poging, na: { status: 'terugbetaald' } };
  boeking.price = 60;
  assert.match(claim.annuleerClaim(sessie, 'B1', mag, af).error, /veranderd/, 'een ander bedrag houdt hem nog steeds tegen');
  boeking.price = 50;
  assert.equal(claim.annuleerClaim(sessie, 'B1', mag, af).ok, true);
  assert.equal(boeking.status, 'terugbetaald');
});

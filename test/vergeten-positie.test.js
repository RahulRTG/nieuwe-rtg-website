/* VERGETEN: DE POSITIE VAN EEN LID, IN ELK DOMEIN MET EEN EIGEN DEUR.

   server/kern/vergeten/positie.js vraagt elf domeinen om de plek van een lid
   te wissen dat vergeten wil worden. Deze toets zet in ELK van die domeinen een
   herkenbare plek van Wilma (en, waar het een gedeeld dossier is, ook een van
   Bram), draait de positiewisser met de ECHTE domeinmodules, en leest daarna de
   hele database: geen coordinaat en geen sleutel of codenaam van Wilma meer,
   en van Bram staat alles er nog.

   Dat laatste is net zo belangrijk als het eerste. Een rit, een date en een
   alarm zijn ook van een ander: een wisser die het hele dossier weggooit, haalt
   POSITIESTROOM.json ook naar nul en pakt intussen andermans geschiedenis af.

   De koppeling met de echte kern (staan de functies er ook op?) bewaakt
   test/vergeten.test.js, die de route op een draaiende server doorloopt; deze
   toets bewaakt wat elke wisser DOET.

   Draai los: node --test test/vergeten-positie.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const S = path.join(__dirname, '..', 'server', 'kern');
const WILMA = 'user-901', BRAM = 'user-902';
const WCN = 'Wilma Wegduiker', BCN = 'Bram Bewaard';
// herkenbare coordinaten: elke plek van Wilma ligt op 52.111/4.111, van Bram op 51.222/5.222
const W = { lat: 52.111, lng: 4.111 }, B = { lat: 51.222, lng: 5.222 };
const nu = () => new Date().toISOString();

/* Een vlucht met drie stoelen: twee van Wilma, een van Bram. Zij staat ook los op
   een andere vlucht en op een bevestigd charter; hij heeft een open aanvraag. */
const lidHash = key => crypto.createHash('sha256').update('rtg-airport-pass-lid-v1|' + key).digest('hex');
function luchthaven() {
  const vlucht = (id, extra) => ({ id, nummer: id.toUpperCase(), soort: 'vertrek', bestemming: 'Porto', datum: '2099-01-01', tijd: '15:00', status: 'inchecken', ...extra });
  const pas = (key, extra) => ({ code_hash: 'c'.repeat(64), onderwerp: { soort: 'boarding-pass', lid_hash: lidHash(key) }, rotatie: 1, ...extra });
  const boeking = (id, vluchtId, key, codenaam, extra) => ({ id, vluchtId, key, codenaam, status: 'geboekt', stoel: null, koffers: 0,
    pass_id: null, toegang: null, pass_historie: [], pass_claims: [], at: nu(), ...extra });
  const order = (id, key, codenaam, reis, ids) => ({ id, key, codenaam, versie: 2, status: 'actief', heen: 'vl1', terug: null, idem: 'hr:' + reis + ':vlucht', start: 'vl1|' + ids.length,
    reizigers: ids.map((b, i) => ({ nr: i + 1, heen: { boekingen: [b], prijzen: [12900] }, terug: null })), at: nu(),
    historie: [{ wat: 'Order gemaakt op VL1', at: nu(), wordt: 12900 * ids.length, idem: 'hr:' + reis + ':vlucht' }, { wat: 'Verplaatst naar VL1', at: nu(), idem: 'scherm-' + reis }] });
  return {
    vluchten: [vlucht('vl1', { verkoop: { stoelen: 3, prijs: 12900 } }), vlucht('vl2'), vlucht('vl3', { categorie: 'helikopter' })],
    orders: [order('or1', WILMA, WCN, 'hr1', ['bk1', 'bk2']), order('or2', BRAM, BCN, 'hr2', ['bk3'])],
    boekingen: [
      boeking('bk1', 'vl1', WILMA, WCN, { orderId: 'or1', reiziger: 1, status: 'ingecheckt', stoel: '1A', koffers: 1, pass_id: 'bp1', toegang: pas(WILMA),
        pass_historie: [pas(WILMA, { rotatie: 0, ingetrokken_door: lidHash(WILMA) })] }),
      boeking('bk2', 'vl1', WILMA, WCN + ' · reiziger 2', { orderId: 'or1', reiziger: 2 }),
      boeking('bk3', 'vl1', BRAM, BCN, { orderId: 'or2', reiziger: 1, status: 'ingecheckt', stoel: '1B', koffers: 1, pass_id: 'bp3', toegang: pas(BRAM) }),
      boeking('bk4', 'vl2', WILMA, WCN), boeking('bk5', 'vl3', WILMA, WCN)],
    koffers: [{ tag: 'RTG-W', vluchtId: 'vl1', boekingId: 'bk1', codenaam: WCN, status: 'ingecheckt' }, { tag: 'RTG-B', vluchtId: 'vl1', boekingId: 'bk3', codenaam: BCN, status: 'ingecheckt' }],
    lounge: [{ id: 'lg1', lounge: 'salon', boekingId: 'bk1', codenaam: WCN, in: nu(), uit: null }, { id: 'lg2', lounge: 'salon', boekingId: 'bk3', codenaam: BCN, in: nu(), uit: null }],
    charters: [{ id: 'ch1', code: 'CH-W', soort: 'helikopter', bestemming: 'Mallorca', key: WILMA, codenaam: WCN, status: 'bevestigd', vluchtId: 'vl3', idem: 'charter-wilma' },
      { id: 'ch2', code: 'CH-B', soort: 'privejet', bestemming: 'Nice', key: BRAM, codenaam: BCN, status: 'aangevraagd', vluchtId: null, idem: 'charter-bram' }],
    security: [], vips: []
  };
}

function zaai() {
  const data = {
    mobOpdrachten: [
      { ref: 'R1', reiziger: WILMA, reizigerCodenaam: WCN, betaler: { soort: 'reiziger', key: WILMA }, notitie: 'bel aan bij Wilma',
        van: { ...W, label: 'Thuis' }, naar: { lat: 52.3, lng: 4.9, label: 'Station' }, positie: { ...W, at: nu() },
        status: 'onderweg', km: 4, prijs: 12, gebeurtenissen: [{ soort: 'trip.location_updated', ...W, at: nu() }], heelReis: 'hr1:voor-0:t1' },
      { ref: 'R2', reiziger: BRAM, reizigerCodenaam: BCN, betaler: { soort: 'reiziger', key: BRAM },
        van: { ...B, label: 'Kantoor' }, naar: { lat: 51.3, lng: 5.3, label: 'Hotel' }, status: 'aangevraagd', gebeurtenissen: [], heelReis: 'hr2:voor-0:t1' }
    ],
    mobHeleReizen: [{ id: 'hr1', key: WILMA, codenaam: WCN, onderdelen: [] }, { id: 'hr2', key: BRAM, codenaam: BCN, onderdelen: [] }],
    mobReizen: [{ id: 'rs1', key: WILMA, codenaam: WCN, van: { ...W }, etappes: [] }, { id: 'rs2', key: BRAM, codenaam: BCN, van: { ...B }, etappes: [] }],
    mobFavorieten: { [WILMA]: [{ id: 'f1', naam: 'Huis', ...W }], [BRAM]: [{ id: 'f2', naam: 'Werk', ...B }] },
    luchthaven: luchthaven(),
    veilig: {
      plek: { [WILMA]: { lat: W.lat, lon: W.lng, at: nu() }, [BRAM]: { lat: B.lat, lon: B.lng, at: nu() } },
      vensters: { [WILMA]: { tot: Date.now() + 60000, spoor: [{ lat: W.lat, lon: W.lng }] } },
      kring: { [WILMA]: { contacten: [{ handle: BRAM }], mails: [] }, [BRAM]: { contacten: [{ handle: WILMA }], mails: [] } },
      rust: { [WILMA]: { aan: true } }, codewoord: { [WILMA]: { hash: 'x' } },
      wachten: [{ id: 'w1', handle: WILMA, codenaam: WCN, status: 'loopt' }, { id: 'w2', handle: BRAM, codenaam: BCN, status: 'loopt' }],
      momenten: [{ id: 'm1', handle: WILMA, ontvangers: [] }, { id: 'm2', handle: BRAM, ontvangers: [{ soort: 'contact', id: WILMA }] }],
      alarmen: [{ id: 'a1', handle: WILMA, vanCodenaam: WCN, notitie: 'help', naar: [BRAM], afgesloten: false, plek: { lat: W.lat, lon: W.lng } },
        { id: 'a2', handle: BRAM, vanCodenaam: BCN, naar: [WILMA], afgesloten: true, plek: { lat: B.lat, lon: B.lng } }]
    },
    ontmoetVoorkeur: {}, ontmoetPosities: {},
    ontmoetVoorstellen: [{ id: 'v1', a: WILMA, b: BRAM, keuzes: { [WILMA]: 'koffie' }, status: 'open' }],
    ontmoetDates: [{ id: 'd1', a: WILMA, b: BRAM, status: 'noodgeval', contract: { ondertekend: { [WILMA]: nu(), [BRAM]: nu() } },
      posities: { [WILMA]: { ...W, at: nu() }, [BRAM]: { ...B, at: nu() } },
      sos: [{ id: 's1', door: WILMA, codenaam: WCN, ...W, ok: null }, { id: 's2', door: BRAM, codenaam: BCN, ...B, ok: null }] }],
    flitsMeldingen: [{ id: 'fl1', soort: 'file', ...W, door: WCN, stemmers: [BRAM], at: nu() },
      { id: 'fl2', soort: 'file', ...B, door: BCN, stemmers: [WILMA], at: nu() }],
    plaatsVensters: [{ id: 'pv1', codenaam: WCN, doel: 'zaak', sluit: new Date(Date.now() + 60000).toISOString() },
      { id: 'pv2', codenaam: BCN, doel: 'zaak', sluit: new Date(Date.now() + 60000).toISOString() }],
    plaatsWaarnemingen: [{ id: 'pw1', codenaam: WCN, venster: 'pv1', hek: 'h1' }, { id: 'pw2', codenaam: BCN, venster: 'pv2', hek: 'h1' }],
    plaatsLog: [{ id: 'pl1', codenaam: WCN, wat: 'waargenomen', hek: 'h1' }, { id: 'pl2', codenaam: BCN, wat: 'waargenomen', hek: 'h1' }],
    gemeenteMeldingen: [{ ref: 'M1', melderKey: WILMA, melder: WCN, ...W, status: 'nieuw' }, { ref: 'M2', melderKey: BRAM, melder: BCN, ...B, status: 'nieuw' }],
    weefselZaken: [{ id: 'Z1', ...W, status: 'open', waarnemingen: [{ id: 'W1', melder: WCN }, { id: 'W2', melder: BCN }] }],
    horeca: { ZAAK1: { rekeningen: {
      r1: { id: 'r1', gastId: WCN, status: 'gesloten', bezorg: { adres: 'Wilmastraat 1', postcode: '1000AA', ...W } },
      r2: { id: 'r2', gastId: BCN, status: 'open', bezorg: { adres: 'Bramweg 2', postcode: '2000BB', ...B } } }, instel: {}, wachtrij: [] } },
    modeBezorg: [{ ref: 'MB1', key: WILMA, codenaam: WCN, status: 'afgeleverd', adres: 'Wilmastraat 1', loc: { ...W }, gps: { ...W } },
      { ref: 'MB2', key: BRAM, codenaam: BCN, status: 'onderweg', adres: 'Bramweg 2', loc: { ...B }, gps: { ...B } }]
  };
  const orders = [{ ref: 'O1', customerKey: WILMA, adres: 'Wilmastraat 1', geo: { ...W } }, { ref: 'O2', customerKey: BRAM, geo: { ...B } }];
  return { db: { data }, orders };
}

/* De kern zoals de vergeetroute hem krijgt, maar dan met alleen de domeinen die
   de positietabel bevraagt -- elk met zijn ECHTE module. */
function kernVoor(db, orders) {
  const save = () => {};
  const { maakModebezorg } = require(path.join(S, 'modebezorg'));
  // de bezorgcode wil een collectietransactie; de vergeetstap raakt die niet
  const mode = maakModebezorg({ db, save, crypto, bewerkCollectie: () => { throw new Error('niet in deze toets'); },
    dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'vergeten-positie-')) });
  const H = { zaken: () => db.data.weefselZaken, zaak: () => null, open: z => z.status === 'open', schoon: String, CATS: {}, STATUS: [], PRIOS: [] };
  const ontmoetLijsten = () => {};
  return {
    db, save, crypto,
    mobiliteitPrivacy: Object.freeze(require(path.join(S, 'mobiliteit', 'vergeten'))({ opslag: require(path.join(S, 'mobiliteit', 'opslag'))({ db }), save, nu })),
    veiligheidLid: Object.freeze(require(path.join(S, 'veiligheid', 'vergeten'))({ opslag: require(path.join(S, 'veiligheid', 'opslag'))({ db }), save })),
    ...require(path.join(S, 'ontmoeting', 'vergeten'))({ dateLijst: () => db.data.ontmoetDates,
      voorstelLijst: () => db.data.ontmoetVoorstellen, save, lijsten: ontmoetLijsten, nu }),
    flitsVergeet: require(path.join(S, 'flits')).maakFlits({ db, save, crypto }).flitsVergeet,
    plaats: { plaatsVergeet: require(path.join(S, 'plaats', 'opslag'))({ db, save, crypto }).vergeet },
    /* met de deur van het domein, zoals kern/gemeente/index.js hem meegeeft */
    gemeente: { vergeetMelder: require(path.join(S, 'gemeente', 'meldingen'))({ db, save, nu,
      opslag: require(path.join(S, 'gemeente', 'opslag'))({ db }) }).vergeetMelder },
    weefsel: { weefselVergeetMelder: require(path.join(S, 'stadsweefsel', 'zaakbeeld'))({ save, nu }, H).vergeetMelder },
    transactiesLid: { ordersVanKlant: key => orders.filter(o => o.customerKey === key) },
    modebezorgLid: Object.freeze({ mbVergeet: mode.mbVergeet })
  };
}

/* De luchthaven staat niet op de kern van een ledenroute; opzet/routes.js geeft haar
   vergeetfunctie los mee. Hier dezelfde, met haar echte schrijfweg eronder. */
function privacyVoor(db) {
  const bewerkCollectie = require('../server/db/collectie-bewerken')({ store: 'memory', db: Object.assign(db, { writable: true }), save() {} });
  const boardingPass = require(path.join(S, 'luchthaven', 'boarding-pass'))({ db, bewerkCollectie, crypto });
  return require(path.join(S, 'luchthaven', 'vergeten'))({ boardingPass });
}
/* De positiewisser, en daarna de luchthaven: die is een opdracht voor na het vastleggen. */
async function wis(db, orders) {
  const privacy = privacyVoor(db), voor = JSON.stringify(db.data.luchthaven);
  await Promise.all(Object.values(require(path.join(S, 'vergeten', 'positie'))(kernVoor(db, orders), privacy).wisPosities(WILMA, WCN)));
  assert.equal(JSON.stringify(db.data.luchthaven), voor, 'voor het vastleggen blijft de luchthaven ongemoeid');
  await privacy.luchtVergeetLid(WILMA);
}

const tekst = v => JSON.stringify(v);
const heeftPunt = (v, p) => tekst(v).includes(String(p.lat)) || tekst(v).includes(String(p.lng));

test('na de positiewisser staat er geen plek, sleutel of codenaam van Wilma meer -- en alles van Bram nog wel', async () => {
  const { db, orders } = zaai();
  await wis(db, orders);

  /* Bij een melding openbare ruimte is de plek die van het PROBLEEM en blijft
     hij (NAVIGATIE.md N21); daar moet de weg naar Wilma weg zijn, niet de plek. */
  const PLEK_VAN_HET_PROBLEEM = ['gemeenteMeldingen', 'weefselZaken'];
  const { POSITIE_TAKKEN } = require(path.join(S, 'vergeten', 'positie'));
  for (const [tak] of POSITIE_TAKKEN) {
    const v = tak === 'orders' ? orders : db.data[tak];
    assert.ok(v !== undefined, tak + ': de toets zaaide hier niets en bewijst dus niets');
    if (!PLEK_VAN_HET_PROBLEEM.includes(tak))
      assert.equal(heeftPunt(v, W), false, tak + ': er staat nog een coordinaat van Wilma in ' + tekst(v).slice(0, 300));
    /* Twee uitzonderingen, en dit is een POSITIEwisser: hij haalt de plek weg,
       niet de administratie. Een bestelling houdt haar klantsleutel (de index
       van de transactielaag) en een horecarekening de codenaam van de gast,
       zoals het grootboek van RTG Pay (test/vergeten.test.js, AUDITTAK). Dat
       die twee nog een persoon dragen staat als open punt in positie.js. */
    if (tak !== 'orders') assert.equal(tekst(v).includes(WILMA), false, tak + ': haar sleutel staat er nog in');
    if (tak !== 'orders' && tak !== 'horeca')
      assert.equal(tekst(v).includes(WCN), false, tak + ': haar codenaam staat er nog in');
  }
  // en Bram: elke plek van hem is er nog
  for (const tak of ['mobOpdrachten', 'mobReizen', 'mobHeleReizen', 'mobFavorieten', 'luchthaven', 'veilig', 'ontmoetDates', 'flitsMeldingen',
    'plaatsLog', 'plaatsWaarnemingen', 'gemeenteMeldingen', 'horeca', 'modeBezorg'])
    assert.ok(heeftPunt(db.data[tak], B) || tekst(db.data[tak]).includes(BCN) || tekst(db.data[tak]).includes(BRAM),
      tak + ': van Bram is ook iets verdwenen');
  assert.ok(heeftPunt(orders, B), 'de bestelling van Bram houdt zijn punt');
});

test('een gedeeld dossier blijft staan, alleen zonder Wilma', async () => {
  const { db, orders } = zaai();
  await wis(db, orders);
  const rit = db.data.mobOpdrachten.find(o => o.ref === 'R1');
  assert.ok(rit, 'de rit is de administratie van de vervoerder en blijft');
  assert.equal(rit.van.label, 'Thuis', 'het label op de factuur blijft');
  assert.equal(rit.reiziger, null);
  const date = db.data.ontmoetDates[0];
  assert.equal(date.b, BRAM, 'Bram blijft deelnemer');
  assert.ok(date.posities[BRAM], 'en zijn eigen positie bij zijn open SOS blijft (N18)');
  assert.equal(date.sos.find(s => s.id === 's1').codenaam, '(verwijderd)', 'haar SOS blijft voor het kantoor, zonder naam');
  const alarm = db.data.veilig.alarmen.find(a => a.id === 'a1');
  assert.ok(alarm && alarm.afgesloten, 'haar open alarm sluit; er is niemand meer om naar te kijken');
  assert.deepEqual(db.data.veilig.kring[BRAM].contacten, [], 'en ze staat niet meer in de kring van Bram');
  const melding = db.data.gemeenteMeldingen.find(m => m.ref === 'M1');
  assert.equal(melding.lat, W.lat, 'de plek blijft bij het probleem (N21)');
  assert.ok(melding.melderLos && !('melderKey' in melding) && !('melder' in melding), 'maar de melder is eraf');
  assert.equal(db.data.horeca.ZAAK1.rekeningen.r1.bezorg.adres, null, 'een gesloten rekening houdt haar adres niet');
  assert.equal(db.data.horeca.ZAAK1.rekeningen.r2.bezorg.adres, 'Bramweg 2');
});

test('een vluchtorder blijft voor de vervoerder staan, zonder Wilma en met dezelfde stoelen', async () => {
  const { db, orders } = zaai();
  const R = require(path.join(S, 'luchthaven', 'order-regels'));
  const vrij = l => l.vluchten.map(v => [R.bezet(l, v.id), R.vrij(l, v)]);
  const voor = JSON.parse(tekst(db.data.luchthaven));
  await wis(db, orders);
  const l = db.data.luchthaven, van = (rij, id) => rij.find(x => x.id === id);
  assert.deepEqual(vrij(l), vrij(voor), 'geen stoel komt vrij en geen stoel raakt dubbel verkocht');
  const o = van(l.orders, 'or1');
  assert.equal(o.status, 'actief', 'een order die nog moet vliegen blijft staan; RTG annuleert niet ongevraagd');
  assert.deepEqual(o.reizigers, van(voor.orders, 'or1').reizigers, 'met zijn boekingen en prijzen');
  assert.deepEqual(o.historie.map(h => h.wat), ['Order gemaakt op VL1', 'Verplaatst naar VL1'], 'en wat er wijzigde');
  assert.equal(tekst(l.orders.concat(l.charters).filter(x => x.key === null)).includes('"idem"'), false, 'zonder de herhaalsleutels, ook in de historie');
  // de weg terug: een afdruk van een oplopend nummer rekent men zo uit
  assert.equal(tekst(l).includes(lidHash(WILMA)), false, 'haar instapkaart draagt nog een afdruk van haar sleutel');
  const b = van(l.boekingen, 'bk1');
  assert.deepEqual([b.status, b.stoel, b.koffers, b.toegang], ['ingecheckt', '1A', 1, null], 'stoel en koffer blijven, de instapkaart niet');
  assert.equal(l.koffers.find(k => k.tag === 'RTG-W').codenaam, '(verwijderd)', 'haar koffer blijft vindbaar op het label');
  assert.equal(van(l.charters, 'ch1').bestemming, 'Mallorca', 'het charter blijft voor operations');
  for (const naam of ['orders', 'boekingen', 'charters', 'lounge'])
    assert.deepEqual(l[naam].filter(x => tekst(x).includes(BCN)), voor[naam].filter(x => tekst(x).includes(BCN)), naam + ': van Bram verandert niets');
  assert.deepEqual(l.koffers[1], voor.koffers[1]);
});

test('het nummer van haar hele reis staat nergens meer, dus de rit is niet terug te voeren', async () => {
  const { db, orders } = zaai();
  await wis(db, orders);
  for (const [tak, v] of Object.entries(db.data)) assert.equal(tekst(v).includes('hr1'), false, tak + ': draagt nog het nummer van haar hele reis');
  assert.equal(db.data.mobOpdrachten.find(o => o.ref === 'R2').heelReis, 'hr2:voor-0:t1', 'de rit van Bram houdt zijn merk');
});

test('MUTATIE: een wisser die ontbreekt, faalt hardop in plaats van de plek te laten staan', () => {
  const { db, orders } = zaai();
  const kern = kernVoor(db, orders), positie = require(path.join(S, 'vergeten', 'positie'));
  assert.throws(() => positie(kern).wisPosities(WILMA, WCN), /lucht\.luchtVergeetLid ontbreekt/);
  delete kern.veiligheidLid;
  assert.throws(() => positie(kern, privacyVoor(db)).wisPosities(WILMA, WCN), /veiligheidLid\.veiligVergeet ontbreekt/);
});

/* De luchthaven wist in een eigen transactie. Gebeurde dat vóór het vastleggen en botste de wissing
   daarna, dan bestond het lid nog en waren zijn vluchten al van niemand. */
test('de luchthaven komt pas na het vastleggen; mislukt dat, dan is er geen vlucht losgemaakt', async () => {
  const { db, orders } = zaai();
  const volgorde = []; let gelegd = null;
  const kern = Object.assign(kernVoor(db, orders), { accounts: { deleteUser() {} }, sessions: new Map(), forgetSession() {} });
  Object.assign(db.data, { cvs: {}, live: {}, posts: [], notifications: {} });
  const rest = require(path.join(S, 'vergeten', 'rest'))({ db, inSlot: async (werk) => werk({ vergeetRest: db.data.vergeetRest }),
    weg: { luchthaven: async (key) => { volgorde.push('luchthaven ' + key); throw new Error('nog niet'); } } });
  const opdracht = rest.leg(new Set([{ soort: 'luchthaven', wat: WILMA }]));
  gelegd = JSON.parse(JSON.stringify(db.data.vergeetRest));
  assert.deepEqual(volgorde, [], 'leggen wist niets');
  const oud = console.error; console.error = () => {};
  try { await rest.maakAf(opdracht); } finally { console.error = oud; }
  assert.deepEqual(volgorde, ['luchthaven ' + WILMA]);
  assert.deepEqual(db.data.vergeetRest, gelegd, 'lukte het niet, dan blijft de opdracht staan voor de bewaarveger');
  const bron = fs.readFileSync(path.join(S, 'vergeten.js'), 'utf8');
  assert.match(bron, /\{ soort: 'luchthaven', wat: key \}/, 'de wissing zelf legt die opdracht');
  assert.equal(typeof require(path.join(S, 'vergeten', 'positie'))(kern, privacyVoor(db)).wisPosities(WILMA, WCN).wisLuchthaven.then, 'undefined');
});

test('de meter leest de tabel, en een rij zonder wisser telt niet', () => {
  const P = require('../scripts/positiestroom');
  const b = P.termijnBronnen();
  for (const t of ['mobOpdrachten', 'mobReizen', 'mobHeleReizen', 'mobFavorieten', 'luchthaven', 'veilig', 'ontmoetDates', 'flitsMeldingen',
    'plaatsLog', 'plaatsWaarnemingen', 'gemeenteMeldingen', 'weefselZaken', 'horeca', 'orders', 'modeBezorg'])
    assert.ok(b.vergeten.has(t), t + ': de vergeetroute wist hem, maar de meter ziet het niet');
  /* De vorm van de herkenning, nagespeeld op een kopie: een rij waarvan de
     wisser niet bestaat, mag de meter niet als vergeten tellen. */
  const bron = fs.readFileSync(path.join(S, 'vergeten', 'positie.js'), 'utf8');
  const kapot = bron.replace("['veilig', 'wisVeilig']", "['veilig', 'wisBestaatNiet']");
  assert.notEqual(kapot, bron, 'de rij voor veilig staat niet meer in deze vorm in positie.js');
  const tabel = /POSITIE_TAKKEN\s*=\s*Object\.freeze\(\[([\s\S]*?)\]\)/.exec(kapot);
  const telt = [...tabel[1].matchAll(/\[\s*'(\w+)'\s*,\s*'(\w+)'\s*\]/g)]
    .filter(m => new RegExp('\\b' + m[2] + '\\s*:\\s*\\(').test(kapot)).map(m => m[1]);
  assert.equal(telt.includes('veilig'), false);
});

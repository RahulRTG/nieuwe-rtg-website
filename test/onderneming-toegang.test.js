/* Ronde: de toegang -- wie kan wat, over de twee werelden die er al zijn.

   Vijf beweringen:

   1. ER KOMT GEEN DERDE RECHTENMODEL BIJ. De zaak kent manager/staff, de
      werkruimte kent achttien rechten en veertien rollen. Deze laag leest ze
      allebei; een derde model zou een derde waarheid zijn over dezelfde vraag.
   2. ER WORDT NIETS GEZET. Geen enkele functie verleent of ontneemt toegang.
      Een tweede deur naar hetzelfde slot is een deur die niemand bewaakt.
   3. HET VENSTER IS PRECIES DAT VAN DE POORT. Een verlopen rol telt niet mee,
      een rol die nog moet ingaan ook niet -- anders zegt dit scherm iets anders
      dan de poort die de toegang echt bewaakt.
   4. HET GAT WORDT BENOEMD EN NIET GEDICHT. Op de zaak kan een beheerder alles;
      dat staat er, want een scherm dat nuance suggereert geeft schijnzekerheid.
   5. HIER STAAN GEEN NAMEN.

   Draai los: node --test test/onderneming-toegang.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');

/* Koppelen vraagt sinds deze ronde BEWIJS dat de zaak van de aanvrager is: in
   de route komt dat uit de sessie (een actieve beheerplek in het
   personeelsregister), of uit de eigen aanvraag waar RTG de zaak uit maakte.
   Een toets heeft geen sessie, dus zegt hij het hier met zoveel woorden: in
   deze opzet IS de zaak van dit lid. Zonder deze regel zou een toets stil
   uitgaan van een recht dat de code niet meer geeft. */
const MIJN_ZAAK = () => true;

const maakOnderneming = require('../server/kern/onderneming');
const TGN = require('../server/kern/onderneming/toegang');
const ROL = require('../server/bedrijf/rollen');

const NU = Date.parse('2026-06-15T10:00:00Z');
const dag = (n) => new Date(NU + n * 86400000).toISOString().slice(0, 10);

function stubKern(opties) {
  const o = opties || {};
  const zaak = { code: 'ZAAK', name: 'Zaak', type: 'zzp', city: 'Haarlem', staff: [{ id: 1 }],
    online: true, salon: { bio: 'Wij doen werk.', foto: 'f.jpg' },
    rondleiding: { kassa: 'j', werk: 'j' }, services: [{ id: 's', name: 'K', price: 100 }],
    boekingen: [], orders: [] };
  /* DE WERKRUIMTE HANGT AAN DE ONDERNEMING VIA DE KETEN, niet onder de
     zaakcode. Tot 22 december 2026 zette deze opzet de werkruimte onder 'ZAAK'
     neer, precies zoals de code hem zocht -- en bewees daarmee alleen zichzelf:
     een echte werkruimte heeft een eigen code ('W' + vijf hex) en werd dus
     nooit gevonden. Nu staat hij onder zijn eigen code en wijst hij via een
     entiteit naar de onderneming (bedrijf/zaakketen.js). `o.ruimtes` zet er
     meer neer, elk met zijn eigen entiteit; `o.entiteiten` overschrijft wat de
     Concern-laag teruggeeft.
     DE ONDERNEMER IS ER ZELF LID, met vandaag een rol die de werkruimte mag
     beheren: zonder dat is de koppeling een aantekening van iemand die er weg is,
     en toont dit scherm niets (toets 'de ondernemer zelf'). Hij staat achteraan
     en telt dus overal als een directielid extra mee; `o.eigenaar` vervangt hem. */
  const ruimtes = Object.assign({}, o.ruimtes || {});
  if (o.werkruimte) ruimtes.W1A2B3 = Object.assign({ entiteitId: 'E1' }, o.werkruimte, { code: 'W1A2B3' });
  for (const w of Object.values(ruimtes)) w.leden = Object.assign({}, w.leden,
    o.eigenaar === null ? {} : { EIG: Object.assign({ id: 'EIG', naam: 'Ondernemer', rtgKey: 'LID1', status: 'actief', rollen: [{ id: 'directie' }] }, o.eigenaar) });
  const data = { ondernemingen: [], suppliers: [zaak], posts: [], vakOffertes: [], facturen: [],
    werkruimtes: ruimtes, vacatures: {}, applications: {},
    thuisHuizen: {}, supplierTypes: { zzp: { label: 'Zelfstandige', caps: ['services'] } } };
  const db = require('../server/kern/werkvormen').haakAan({ data });
  const entiteiten = () => Object.assign({ E1: { id: 'E1', eigenaar: 'LID1', onderneming: K._ond } },
    typeof o.entiteiten === 'function' ? o.entiteiten(K._ond) : {});
  const K = maakOnderneming({
    entiteitVind: o.zonderConcern ? undefined : (id) => (Object.prototype.hasOwnProperty.call(entiteiten(), id) ? entiteiten()[id] : null),
    db, save: () => {}, crypto: require('crypto'),
    schoon: (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : ''),
    ondernemerpoort: require('../server/opzet/salonregel')({ data }).ondernemerpoort,
    findSupplier: (c) => (c === 'ZAAK' ? zaak : null),
    beheertZaak: MIJN_ZAAK,   // en hij beheert haar nu ook nog: de kern vraagt dat bij elke lezing
    ordersVanZaak: () => [], boekingenVanZaak: () => [],
    aanmeldingen: { aanvraag: () => ({ ok: true }), een: () => ({ status: 404 }) },
    staffLijst: () => o.staff || []
  });
  K._data = data;
  return K;
}

function ond(K, koppel) {
  const o = K.ondernemingVind(K.ondernemingNieuw('LID1', { naam: 'Proef' }).onderneming.id);
  K._ond = o.id;
  if (koppel !== false) K.ondernemingKoppel(o, 'ZAAK', MIJN_ZAAK);
  return o;
}
const zaakDeel = (t) => t.delen.find(d => d.soort === 'zaak');
const ruimteDeel = (t) => t.delen.find(d => d.soort === 'werkruimte');
/* De rollen naast die van de ondernemer zelf. */
const rollenNaastHem = (w) => w.rollen.map(r => r.id).filter(id => id !== 'directie');

const lid = (rollen, over) => Object.assign({ id: 'L' + Math.random().toString(16).slice(2, 6),
  naam: 'Iemand', rollen, status: 'actief' }, over || {});

/* ---------------- geen derde model, en niets zetten ---------------- */

test('de twee bestaande modellen worden gelezen, niet nagebouwd', () => {
  const K = stubKern({
    staff: [{ role: 'manager', active: 1 }, { role: 'staff', active: 1 }],
    werkruimte: { leden: { a: lid([{ id: 'hr' }]) } }
  });
  const t = K.ondernemingToegang(ond(K), NU);
  assert.equal(t.stand, 'bestaat');
  assert.equal(t.delen.length, 2);
  assert.equal(zaakDeel(t).rollen.length, 2, 'de zaak kent er precies twee');
  assert.equal(ruimteDeel(t).rollen[0].id, 'hr');
  assert.equal(ruimteDeel(t).rollen[0].rechten, ROL.ROLLEN.find(r => r.id === 'hr').rechten.length,
    'het aantal rechten komt uit de werkruimte-laag en is hier niet overgetypt');
  assert.deepEqual(t.delen.find(d => d.soort === 'werkruimte').redenNodig, ROL.REDEN_NODIG);
});

test('er wordt niets geschreven en er is geen route die toegang verleent', () => {
  const K = stubKern({ staff: [{ role: 'manager', active: 1 }] });
  const o = ond(K);
  const voor = JSON.stringify(K._data);
  K.ondernemingToegang(o, NU);
  assert.equal(JSON.stringify(K._data), voor);

  const bron = require('fs').readFileSync('server/kern/onderneming/toegang.js', 'utf8');
  assert.ok(!/\bsave\s*\(/.test(bron), 'geen schrijfactie in de laag');
  const route = require('fs').readFileSync('server/routes/member/onderneming-bestuur.js', 'utf8');
  assert.ok(!/toegang\/(zet|geef|weg)/.test(route),
    'een tweede deur naar hetzelfde slot is een deur die niemand bewaakt');
  assert.ok(!Object.keys(K).some(k => /^ondernemingToegang(Zet|Geef|Weg)/.test(k)));
});

test('zonder zaak kan er niemand bij, en dat is iets anders dan niemand', () => {
  const K = stubKern({});
  const t = K.ondernemingToegang(ond(K, false), NU);
  assert.equal(t.stand, 'geen-zaak');
  assert.equal(t.delen, undefined, 'geen lege lijsten die op een leeg team lijken');
});

/* ---------------- de zaak-kant ---------------- */

test('de zaak telt beheerders en medewerkers, en zegt wat een beheerder kan', () => {
  const K = stubKern({ staff: [
    { role: 'manager', active: 1, member_id: 7 }, { role: 'manager', active: 1 },
    { role: 'staff', active: 1 }, { role: 'staff', active: 0 }
  ] });
  const z = zaakDeel(K.ondernemingToegang(ond(K), NU));
  assert.equal(z.totaal, 3, 'wie niet actief is telt niet mee');
  assert.equal(z.managers, 2);
  assert.equal(z.medewerkers, 1);
  assert.equal(z.gekoppeld, 1, 'aan een RTG-account');
  assert.ok(z.let.includes('een beheerder kan dus alles'),
    'het gat wordt benoemd en niet gedicht');
});

test('zonder werkruimte staat er waarom dat uitmaakt', () => {
  const K = stubKern({ staff: [{ role: 'manager', active: 1 }] });
  const t = K.ondernemingToegang(ond(K), NU);
  assert.equal(t.werkruimte, false);
  assert.ok(t.werkruimteUitleg.includes('fijnmazige rechten'));
  assert.ok(t.geenTweedeDeur.includes('eigen journaal'));
});

/* ---------------- welke werkruimte ---------------- */

/* De keten werkruimte -> entiteit -> onderneming (bedrijf/zaakketen.js). Elke
   toets hier is een manier waarop het scherm de werkruimte van een ANDER zou
   kunnen tonen, of zijn eigen werkruimte zou kunnen missen. */
const HR = { leden: { a: lid([{ id: 'hr' }]) } };

test('een werkruimte onder de zaakcode is niet de werkruimte van de zaak', () => {
  // precies wat de code tot 22 december 2026 zocht: een werkruimte die toevallig (of met opzet) ZAAK heet
  const K = stubKern({ ruimtes: { ZAAK: Object.assign({ code: 'ZAAK' }, HR) } });
  const t = K.ondernemingToegang(ond(K), NU);
  assert.equal(t.werkruimte, false, 'geen keten, geen werkruimte');
  assert.equal(t.delen.length, 1);
  assert.match(t.werkruimteUitleg, /aan de entiteit van deze onderneming/);
});

test('de werkruimte wordt gevonden onder haar eigen code, via de entiteit', () => {
  const K = stubKern({ werkruimte: HR });
  const t = K.ondernemingToegang(ond(K), NU);
  assert.equal(t.werkruimte, true);
  assert.equal(ruimteDeel(t).code, 'W1A2B3');
  assert.equal(t.werkruimteUitleg, null);
});

test('een entiteit van een ander, of een die een andere onderneming aanwijst, telt niet', () => {
  for (const [wat, entiteit] of [
    ['de entiteit is van een ander', (id) => ({ id: 'E1', eigenaar: 'IEMAND-ANDERS', onderneming: id })],
    ['de entiteit wijst een andere onderneming aan', () => ({ id: 'E1', eigenaar: 'LID1', onderneming: 'ond-van-een-ander' })],
    ['de entiteit wijst geen onderneming aan', () => ({ id: 'E1', eigenaar: 'LID1', onderneming: null })],
    ['de entiteit heeft geen eigenaar', (id) => ({ id: 'E1', eigenaar: null, onderneming: id })]
  ]) {
    const K = stubKern({ werkruimte: HR, entiteiten: (id) => ({ E1: entiteit(id) }) });
    const t = K.ondernemingToegang(ond(K), NU);
    assert.equal(t.werkruimte, false, wat);
    assert.equal(t.delen.length, 1, wat + ': er staat niets van die werkruimte');
  }
  // de entiteit bestaat niet (meer), de werkruimte wijst nergens heen, of er is geen Concern-laag
  for (const [wat, opties] of [
    ['de entiteit bestaat niet', { werkruimte: Object.assign({ entiteitId: 'E-WEG' }, HR) }],
    ['de werkruimte hangt aan geen entiteit', { werkruimte: Object.assign({ entiteitId: null }, HR) }],
    ['er is geen Concern-laag', { werkruimte: HR, zonderConcern: true }]
  ]) {
    const K = stubKern(opties);
    assert.equal(K.ondernemingToegang(ond(K), NU).werkruimte, false, wat);
  }
});

test('twee werkruimtes van dezelfde onderneming staan er allebei, en de opvolging telt ze samen', () => {
  const K = stubKern({
    werkruimte: { leden: { a: lid([{ id: 'auditor', tot: dag(-1) }]) } },
    ruimtes: {
      W9F9F9: { code: 'W9F9F9', entiteitId: 'E1', leden: { b: lid([{ id: 'auditor', tot: dag(-2) }]), c: lid([{ id: 'financieel' }]) } },
      WVREEM: { code: 'WVREEM', entiteitId: 'E2', leden: { d: lid([{ id: 'auditor', tot: dag(-9) }]) } }
    },
    entiteiten: () => ({ E2: { id: 'E2', eigenaar: 'IEMAND-ANDERS', onderneming: 'ond-van-een-ander' } })
  });
  const t = K.ondernemingToegang(ond(K), NU);
  const ruimtes = t.delen.filter(d => d.soort === 'werkruimte');
  assert.deepEqual(ruimtes.map(d => d.code), ['W1A2B3', 'W9F9F9'], 'op code, en de vreemde werkruimte staat er niet bij');
  const r = TGN.toegangOpvolging(t).filter(x => x.id === 'verlopen-rollen');
  assert.equal(r.length, 1, 'een seintje, niet een per werkruimte');
  assert.equal(r[0].aantal, 2, 'en de verlopen rol van de vreemde werkruimte telt niet mee');
});

/* ---------------- het venster ---------------- */

test('een verlopen rol telt niet mee en wordt apart genoemd', () => {
  const K = stubKern({ werkruimte: { leden: {
    a: lid([{ id: 'auditor', tot: dag(-1) }]),
    b: lid([{ id: 'financieel' }])
  } } });
  const w = ruimteDeel(K.ondernemingToegang(ond(K), NU));
  assert.equal(w.verlopen, 1);
  assert.deepEqual(rollenNaastHem(w), ['financieel'],
    'een tijdelijk recht dat je zelf moet intrekken, is een permanent recht');
});

test('een rol die nog moet ingaan telt ook niet mee', () => {
  const K = stubKern({ werkruimte: { leden: {
    a: lid([{ id: 'jurist', van: dag(5) }])
  } } });
  const w = ruimteDeel(K.ondernemingToegang(ond(K), NU));
  assert.equal(w.nogNiet, 1);
  assert.deepEqual(rollenNaastHem(w), [], 'anders zegt dit scherm iets anders dan de poort');
});

test('een rol die vandaag afloopt geldt vandaag nog', () => {
  const K = stubKern({ werkruimte: { leden: {
    a: lid([{ id: 'auditor', tot: dag(0) }])
  } } });
  const w = ruimteDeel(K.ondernemingToegang(ond(K), NU));
  assert.equal(w.verlopen, 0);
  assert.equal(w.tijdelijk, 1);
  assert.equal(w.rollen[0].alleenLezen, true, 'en de auditor leest alleen');
});

test('alleen wie actief is telt mee: wie wacht, is afgewezen of uit dienst is, komt er bij de deur ook niet in', () => {
  const K = stubKern({ werkruimte: { leden: {
    a: lid([{ id: 'hr' }]), b: lid([{ id: 'hr' }], { status: 'wacht' }),
    c: lid([{ id: 'hr' }], { status: 'afgewezen' }), d: lid([{ id: 'hr' }], { status: 'uit dienst' })
  } } });
  const w = ruimteDeel(K.ondernemingToegang(ond(K), NU));
  assert.equal(w.leden, 2, 'een actief lid en de ondernemer');
  assert.equal(w.rollen.find(r => r.id === 'hr').aantal, 1);
});

test('de ondernemer zelf: is hij er geen actief lid meer met het recht om haar te beheren, dan ziet hij haar niet', () => {
  /* De koppeling aan de entiteit is van toen hij er werkte. Vertrekt hij, dan zet
     niemand die los -- en dit scherm zegt wie waar bij kan, over een bedrijf waar
     hij niet meer hoort. */
  for (const [wat, eigenaar] of [
    ['uit dienst', { status: 'uit dienst' }], ['zonder rol', { rollen: [] }],
    ['een rol zonder dit recht', { rollen: [{ id: 'hr' }] }],
    ['een rol die gisteren afliep', { rollen: [{ id: 'directie', tot: dag(-1) }] }],
    ['een rol die morgen ingaat', { rollen: [{ id: 'directie', van: dag(1) }] }],
    ['een ander account', { rtgKey: 'LID2' }], ['helemaal geen lid', null]
  ]) {
    const K = stubKern({ werkruimte: HR, eigenaar });
    const t = K.ondernemingToegang(ond(K), NU);
    assert.equal(t.werkruimte, false, wat);
    assert.equal(t.delen.length, 1, wat);
    assert.match(t.werkruimteUitleg, /Er hangt geen werkruimte/, wat);
  }
  const vandaag = stubKern({ werkruimte: HR, eigenaar: { rollen: [{ id: 'directie', tot: dag(0) }] } });
  assert.equal(vandaag.ondernemingToegang(ond(vandaag), NU).werkruimte, true, 'tegenproef: tot en met vandaag wel');
});

test('een werkruimte van een organisatie in bewaring staat er niet: ook geen aantallen per rol', () => {
  const K = stubKern({ werkruimte: HR }), o = ond(K);
  K._data.tenants = { T1: { org: 'T1', werkruimtes: ['W1A2B3'], actief: true, levensloop: { stand: 'actief' } } };
  assert.equal(K.ondernemingToegang(o, NU).werkruimte, true, 'tegenproef: een lopende organisatie telt mee');
  for (const stand of ['bewaring', 'vernietigd']) {
    K._data.tenants.T1.levensloop.stand = stand;
    const t = K.ondernemingToegang(o, NU);
    assert.equal(t.werkruimte, false, stand);
    assert.equal(ruimteDeel(t), undefined, stand);
  }
});

/* ---------------- de opvolging ---------------- */

test('veel beheerders is een seintje, weinig niet', () => {
  const weinig = stubKern({ staff: [{ role: 'manager', active: 1 }, { role: 'manager', active: 1 }] });
  assert.deepEqual(TGN.toegangOpvolging(weinig.ondernemingToegang(ond(weinig), NU)), [],
    'bij twee mensen zegt een percentage niets');

  const veel = stubKern({ staff: [{ role: 'manager', active: 1 }, { role: 'manager', active: 1 },
    { role: 'manager', active: 1 }] });
  const v = TGN.toegangOpvolging(veel.ondernemingToegang(ond(veel), NU));
  assert.equal(v[0].id, 'veel-beheerders');
  assert.ok(v[0].waarom.includes('geen tussenrol'));
});

test('verlopen rollen worden gemeld als seintje en niet als openstaand werk', () => {
  const K = stubKern({ staff: [], werkruimte: { leden: {
    a: lid([{ id: 'auditor', tot: dag(-3) }])
  } } });
  const v = TGN.toegangOpvolging(K.ondernemingToegang(ond(K), NU));
  const r = v.find(x => x.id === 'verlopen-rollen');
  assert.ok(r.waarom.includes('gaat vanzelf'));
  assert.ok(r.waarom.includes('niet dat er iets openstaat'));
});

/* ---------------- geen namen ---------------- */

test('er komt geen enkele naam in het antwoord', () => {
  const K = stubKern({
    staff: [{ role: 'manager', active: 1, name: 'Jan Jansen', pin_hash: 'geheim' }],
    werkruimte: { leden: { a: lid([{ id: 'hr' }], { naam: 'Petra de Vries' }) } }
  });
  const tekst = JSON.stringify(K.ondernemingToegang(ond(K), NU));
  assert.ok(!tekst.includes('Jan Jansen'));
  assert.ok(!tekst.includes('Petra'));
  assert.ok(!tekst.includes('geheim'));
});

/* ---------------- het dagbeeld ---------------- */

test('het dagbeeld draagt de toegang', () => {
  const K = stubKern({ staff: [{ role: 'manager', active: 1 }] });
  const d = K.ondernemingDagbeeld(ond(K), NU);
  assert.ok(d.toegang, 'de toegang hangt in het dagbeeld');
  assert.equal(d.toegang.stand, 'bestaat');
});

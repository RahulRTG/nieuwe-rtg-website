/* Ronde: de contractklok op het dagbeeld.

   Vier beweringen:

   1. ER WORDT GEEN TWEEDE REGISTER GEBOUWD. RTG Werk OS heeft de
      contractbibliotheek al; deze laag LEEST hem en schrijft niets. Ook de klok
      is gedeeld (server/bedrijf/contractklok.js) en niet overgetypt.
   2. GEEN WERKRUIMTE IS EEN EIGEN STAND, GEEN LEGE LIJST. Wie niets koppelde,
      heeft geen "nul contracten" maar een register dat wij niet zien -- en dat
      verschil hoort zichtbaar te zijn, anders leest het als "alles in orde".
   3. DE LAATSTE OPZEGDAG WORDT UITGEREKEND. Uit de einddatum en de
      opzegtermijn; hij staat nergens overgetypt.
   4. EEN GEMISTE OPZEGDAG GAAT VOOR EEN NADERENDE. De eerste is al gebeurd en
      kost een jaar; de tweede is nog te halen.

   Draai los: node --test test/onderneming-contracten.test.js */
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
const CON = require('../server/kern/onderneming/contracten');
const KLOK = require('../server/bedrijf/contractklok');

const VANDAAG = '2026-06-15';
const DAG = 86400000;
const dag = (n) => new Date(Date.parse(VANDAAG) + n * DAG).toISOString().slice(0, 10);

function contract(over) {
  return Object.assign({
    id: 'c' + Math.random().toString(16).slice(2, 8), titel: 'Verzekering',
    wederpartij: 'Assurantie Noord', soort: 'verzekering', status: 'actief',
    eindigt: dag(60), opzegtermijnDagen: 30, stilzwijgend: true
  }, over || {});
}

/* Een lid van een werkruimte zoals bedrijf/werkruimte.js het aanmaakt. */
function lidVan(rtgKey, over) {
  return Object.assign({ id: 'L' + Math.random().toString(16).slice(2, 6), naam: 'Directie', status: 'actief',
    rtgKey, rollen: [{ id: 'directie', van: null, tot: null }] }, over || {});
}

function stubKern(contracten, werkruimteCode) {
  const zaak = { code: 'GLAS', name: 'Glas', type: 'zzp', city: 'Haarlem', staff: [{ id: 1 }], online: true,
    salon: { bio: 'Wij wassen ramen bij bedrijven in Haarlem.', foto: 'f.jpg' },
    rondleiding: { kassa: 'j', werk: 'j' }, services: [{ id: 's', name: 'R', price: 1 }],
    boekingen: [], orders: [] };
  const wr = {};
  if (werkruimteCode !== null) {
    /* De eigenaar van de proefonderneming (LID1) is hier directielid met een
       gekoppeld RTG-account. Zonder dat lid weigert de brug -- en dat is sinds
       22 december 2026 de regel, zie de toetsen onder "van wie is de werkruimte". */
    wr[werkruimteCode || 'WAB12'] = { code: werkruimteCode || 'WAB12', naam: 'Glas BV',
      leden: { L1: lidVan('LID1') },
      contracten: Object.fromEntries((contracten || []).map(c => [c.id, c])) };
  }
  const data = { ondernemingen: [], suppliers: [zaak], posts: [], vakOffertes: [], facturen: [],
    werkruimtes: wr,
    supplierTypes: { zzp: { label: 'Zelfstandige', caps: ['services', 'agenda'] } }, thuisHuizen: {} };
  const db = require('../server/kern/werkvormen').haakAan({ data });
  const K = maakOnderneming({
    db, save: () => {}, crypto: require('crypto'),
    schoon: (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : ''),
    ondernemerpoort: require('../server/opzet/salonregel')({ data }).ondernemerpoort,
    findSupplier: (code) => (code === 'GLAS' ? zaak : null),
    beheertZaak: MIJN_ZAAK,   // en hij beheert haar nu ook nog: de kern vraagt dat bij elke lezing
    ordersVanZaak: () => [], boekingenVanZaak: () => zaak.boekingen,
    aanmeldingen: { aanvraag: () => ({ ok: true, aanmelding: { id: 'x' } }), een: () => ({ status: 404 }) }
  });
  K._db = db;
  return K;
}

function ond(K, koppel) {
  const o = K.ondernemingVind(K.ondernemingNieuw('LID1', { naam: 'Proef' }).onderneming.id);
  K.ondernemingKoppel(o, 'GLAS', MIJN_ZAAK);
  if (koppel) K.ondernemingWerkruimte(o, koppel);
  return o;
}

/* ---------------- geen tweede register ---------------- */

test('de klok is gedeeld met RTG Werk OS en niet overgetypt', () => {
  const bron = require('fs').readFileSync('server/bedrijf/contract.js', 'utf8');
  assert.ok(bron.includes("require('./contractklok')"), 'het Werk OS gebruikt de gedeelde klok');
  assert.ok(!/function klok\s*\(c\)\s*\{/.test(bron), 'en heeft geen eigen berekening meer');

  const eigen = require('fs').readFileSync('server/kern/onderneming/contracten.js', 'utf8');
  assert.ok(eigen.includes("require('../../bedrijf/contractklok')"), 'het Ondernemers-OS ook');
  assert.ok(!/laatsteOpzegdag\s*=/.test(eigen), 'en rekent de opzegdag niet zelf uit');
});

test('deze laag schrijft geen contracten', () => {
  const eigen = require('fs').readFileSync('server/kern/onderneming/contracten.js', 'utf8');
  for (const woord of ['contracten[', '.contracten =', 'delete w.contracten']) {
    assert.ok(!eigen.includes(woord), 'contracten worden hier niet geschreven: ' + woord);
  }
});

/* ---------------- geen werkruimte ---------------- */

test('zonder gekoppelde werkruimte is er een eigen stand, geen lege lijst', () => {
  const K = stubKern([contract()]);
  const c = K.ondernemingContracten(ond(K), VANDAAG);
  assert.equal(c.stand, 'geen-werkruimte');
  assert.equal(c.aantal, null, 'null en niet 0: wij weten het niet');
  assert.ok(c.let.includes('geen bevestiging dat er niets loopt'));
  assert.deepEqual(CON.contractenOpvolging(c), [], 'en zonder zicht geen beweringen op het dagbeeld');
});

test('een werkruimte die niet bestaat wordt geweigerd', () => {
  const K = stubKern([contract()]);
  const o = ond(K);
  assert.equal(K.ondernemingWerkruimte(o, 'WZZZZ').status, 404,
    'een code uit het lichaam is geen bewijs dat er iets achter zit');
  assert.equal(K.ondernemingContracten(o, VANDAAG).stand, 'geen-werkruimte');

  assert.equal(K.ondernemingWerkruimte(o, 'WAB12').ok, true);
  assert.equal(K.ondernemingContracten(o, VANDAAG).stand, 'gekoppeld');
  assert.equal(K.ondernemingWerkruimte(o, '').werkruimte, null, 'loskoppelen kan ook');
});

test('een werkruimte die verdwijnt geeft een eigen melding', () => {
  const K = stubKern([contract()], 'WAB12');
  const o = ond(K, 'WAB12');
  delete K._db.data.werkruimtes.WAB12;
  const c = K.ondernemingContracten(o, VANDAAG);
  assert.equal(c.stand, 'werkruimte-weg');
  assert.equal(c.aantal, null, 'ook hier: niet weten is geen nul');
});

/* ---------------- van wie is de werkruimte ---------------- */

/* DE PROEF VAN 22 DECEMBER 2026, als toets. Een code volstond: wie een
   bestaande werkruimtecode stuurde, kreeg de koppeling en las de contracten van
   een vreemde organisatie. Deze toetsen leggen vast wie de brug over mag, en dat
   een weigering niets prijsgeeft -- ook niet of de code bestaat. */
const GEHEIM = { titel: 'GEHEIM-CONTRACT-ZETA', wederpartij: 'Vertrouwelijke Wederpartij NV' };
const lekt = (x) => /GEHEIM-CONTRACT-ZETA|Vertrouwelijke Wederpartij/.test(JSON.stringify(x));

test('een werkruimte van een ander is niet te koppelen, en de weigering is geen orakel', () => {
  const K = stubKern([contract(GEHEIM)]);
  K._db.data.werkruimtes.WAB12.leden = { L1: lidVan('IEMAND-ANDERS') };   // LID1 hoort er niet bij
  const o = ond(K);

  const vreemd = K.ondernemingWerkruimte(o, 'WAB12');
  const nergens = K.ondernemingWerkruimte(o, 'WZZZZ');
  assert.equal(vreemd.status, 404, 'een bestaande code van een ander wordt geweigerd');
  assert.deepEqual(vreemd, nergens, 'bestaat-niet en niet-van-u geven hetzelfde antwoord: anders is raden lonend');
  assert.equal(o.werkruimte, undefined, 'er is niets gekoppeld');
  assert.equal(lekt(vreemd), false);

  const c = K.ondernemingContracten(o, VANDAAG);
  assert.equal(c.stand, 'geen-werkruimte');
  assert.equal(lekt(c), false, 'en er is niets te lezen');
});

test('alleen een actief lid met het contractrecht mag de brug over', () => {
  const gevallen = [
    ['geen leden', undefined],
    ['een lid zonder gekoppeld RTG-account', { L1: lidVan(null) }],
    ['een lid dat is uitgeschreven', { L1: lidVan('LID1', { status: 'uit' }) }],
    ['een lid dat nog op toelating wacht', { L1: lidVan('LID1', { status: 'wacht' }) }],
    ['een rol zonder het contractrecht', { L1: lidVan('LID1', { rollen: [{ id: 'medewerker', van: null, tot: null }] }) }],
    ['een rol waarvan het venster dicht is', { L1: lidVan('LID1', { rollen: [{ id: 'jurist', van: null, tot: dag(-1) }] }) }],
    ['een rol die pas morgen ingaat', { L1: lidVan('LID1', { rollen: [{ id: 'directie', van: dag(1), tot: null }] }) }],
    ['een lid zonder rollen', { L1: lidVan('LID1', { rollen: [] }) }]
  ];
  for (const [wat, leden] of gevallen) {
    const K = stubKern([contract(GEHEIM)]);
    K._db.data.werkruimtes.WAB12.leden = leden;
    const o = ond(K);
    const r = K.ondernemingWerkruimte(o, 'WAB12', VANDAAG);
    assert.equal(r.status, 404, wat + ': koppelen hoort geweigerd te worden');
    assert.equal(o.werkruimte, undefined, wat + ': er is niets gekoppeld');
  }
  // de tegenproef: directie en jurist mogen wel, ook met een venster dat vandaag open staat
  for (const rollen of [[{ id: 'directie', van: null, tot: null }], [{ id: 'jurist', van: dag(-5), tot: dag(5) }]]) {
    const K = stubKern([contract(GEHEIM)]);
    K._db.data.werkruimtes.WAB12.leden = { L1: lidVan('LID1', { rollen }) };
    const o = ond(K);
    assert.equal(K.ondernemingWerkruimte(o, 'WAB12', VANDAAG).ok, true, rollen[0].id + ' mag koppelen');
    assert.equal(lekt(K.ondernemingContracten(o, VANDAAG)), true, 'en leest dan zijn eigen contracten');
  }
});

test('het recht wordt bij elke lezing opnieuw gewogen: een oude koppeling leest niets meer', () => {
  const K = stubKern([contract(Object.assign({ eindigt: dag(20), opzegtermijnDagen: 30 }, GEHEIM))], 'WAB12');
  const o = ond(K, 'WAB12');
  assert.equal(K.ondernemingContracten(o, VANDAAG).stand, 'gekoppeld', 'uitgangspunt: gekoppeld en leesbaar');

  // het lid gaat uit dienst; de koppeling blijft als aantekening staan
  K._db.data.werkruimtes.WAB12.leden.L1.status = 'uit';
  const c = K.ondernemingContracten(o, VANDAAG);
  assert.equal(c.stand, 'geen-toegang');
  assert.equal(c.aantal, null, 'niet weten is geen nul');
  assert.deepEqual(c.contracten, []);
  assert.equal(lekt(c), false, 'niets uit de werkruimte gaat mee in de weigering');
  assert.match(c.uitleg, /directie of jurist/);
  assert.deepEqual(CON.contractenOpvolging(c), [], 'en het dagbeeld beweert niets over contracten die wij niet mogen zien');
  assert.equal(o.werkruimte, 'WAB12', 'lezen schrijft niet: de koppeling is niet stil gewist');

  // een koppeling die er al stond van voor de regel (een code volstond) is hiermee ook dicht
  const K2 = stubKern([contract(GEHEIM)]);
  K2._db.data.werkruimtes.WAB12.leden = { L1: lidVan('IEMAND-ANDERS') };
  const o2 = ond(K2);
  o2.werkruimte = 'WAB12';
  const c2 = K2.ondernemingContracten(o2, VANDAAG);
  assert.equal(c2.stand, 'geen-toegang');
  assert.equal(lekt(c2), false);
});

test('een gesloten werkruimte zwijgt: in bewaring, vernietigd, of als Werk OS dicht staat', () => {
  /* Dan kan ook een medewerker met de juiste rol er niet meer bij. De brug mag nooit
     ruimer zijn dan de poort waar hij omheen loopt. */
  const geheim = () => [contract(Object.assign({ eindigt: dag(20), opzegtermijnDagen: 30 }, GEHEIM))];
  const dicht = (c, wat) => {
    assert.equal(c.stand, 'geen-toegang', wat);
    assert.equal(c.aantal, null, wat);
    assert.deepEqual(c.contracten, [], wat);
    assert.equal(lekt(c), false, wat + ': niets uit de contracten');
  };
  const tenant = (stand) => ({ T1: { org: 'T1', werkruimtes: ['WAB12'], actief: true, levensloop: { stand } } });
  for (const stand of ['bewaring', 'vernietigd']) {
    const K = stubKern(geheim(), 'WAB12'), o = ond(K, 'WAB12');
    K._db.data.tenants = tenant('actief');
    assert.equal(lekt(K.ondernemingContracten(o, VANDAAG)), true, 'tegenproef: met een lopende organisatie leest hij ze');
    K._db.data.tenants = tenant(stand);
    dicht(K.ondernemingContracten(o, VANDAAG), 'de organisatie staat op ' + stand);
    assert.equal(K.ondernemingWerkruimte(ond(K), 'WAB12', VANDAAG).status, 404, 'en opnieuw koppelen kan ook niet');
  }
  /* RTG_WERKOS_DICHT telt alleen in productie en staat vast per processtart; een verse
     module leest de omgeving opnieuw. */
  const K = stubKern(geheim(), 'WAB12'), o = ond(K, 'WAB12');
  const { NODE_ENV, RTG_WERKOS_DICHT } = process.env;
  const vers = ['../server/config/werkos-vrijgave', '../server/bedrijf/zaakketen', '../server/kern/onderneming/contracten'];
  const vergeet = () => { for (const m of vers) delete require.cache[require.resolve(m)]; };
  const zet = (naam, v) => { if (v === undefined) delete process.env[naam]; else process.env[naam] = v; };
  const lees = () => { vergeet(); return require('../server/kern/onderneming/contracten')({ db: K._db }).contracten(o, VANDAAG); };
  try {
    process.env.NODE_ENV = 'production'; delete process.env.RTG_WERKOS_DICHT;
    assert.equal(lekt(lees()), true, 'tegenproef: in productie zonder het slot leest hij ze');
    process.env.RTG_WERKOS_DICHT = '1';
    dicht(lees(), 'Werk OS dicht');
  } finally { zet('NODE_ENV', NODE_ENV); zet('RTG_WERKOS_DICHT', RTG_WERKOS_DICHT); vergeet(); }
});

test('loskoppelen mag altijd, ook als het recht weg is', () => {
  const K = stubKern([contract()], 'WAB12');
  const o = ond(K, 'WAB12');
  K._db.data.werkruimtes.WAB12.leden = {};
  assert.equal(K.ondernemingWerkruimte(o, '').ok, true);
  assert.equal(o.werkruimte, undefined);
});

/* ---------------- de klok ---------------- */

test('de laatste opzegdag wordt uitgerekend uit einddatum en opzegtermijn', () => {
  const K = stubKern([contract({ eindigt: dag(60), opzegtermijnDagen: 30 })], 'WAB12');
  const r = K.ondernemingContracten(ond(K, 'WAB12'), VANDAAG).contracten[0];
  assert.equal(r.laatsteOpzegdag, dag(30), '60 dagen tot het eind, 30 dagen opzegtermijn');
  assert.equal(r.dagenTotOpzegdag, 30);
  assert.equal(r.dagenTotEinde, 60);
  assert.equal(r.stand, 'opzegtermijn loopt af', 'precies op de grens van 30 dagen');
});

test('de standen volgen de datum', () => {
  const K = stubKern([
    contract({ id: 'a', eindigt: dag(365), opzegtermijnDagen: 30 }),   // loopt
    contract({ id: 'b', eindigt: dag(20), opzegtermijnDagen: 30 }),    // opzegdag voorbij
    contract({ id: 'c', eindigt: dag(-5), opzegtermijnDagen: 30 })     // verlopen
  ], 'WAB12');
  const c = K.ondernemingContracten(ond(K, 'WAB12'), VANDAAG);
  const per = Object.fromEntries(c.contracten.map(x => [x.id, x.stand]));
  assert.equal(per.a, 'loopt');
  assert.equal(per.b, 'stilzwijgend verlengd (opzegdag voorbij)');
  assert.equal(per.c, 'verlopen');
  assert.equal(c.verlopen, 1);
});

test('een contract zonder einddatum wordt apart geteld en niet als "loopt"', () => {
  const K = stubKern([contract({ eindigt: null })], 'WAB12');
  const c = K.ondernemingContracten(ond(K, 'WAB12'), VANDAAG);
  assert.equal(c.zonderEinddatum, 1);
  assert.equal(c.contracten[0].stand, 'zonder einddatum');
  assert.equal(c.binnenkortOpzeggen.length, 0);
  assert.equal(c.opzegdagVoorbij.length, 0);
});

test('alleen actieve contracten leveren aandacht op', () => {
  const K = stubKern([
    contract({ id: 'a', status: 'concept', eindigt: dag(20), opzegtermijnDagen: 30 }),
    contract({ id: 'b', status: 'opgezegd', eindigt: dag(20), opzegtermijnDagen: 30 })
  ], 'WAB12');
  const c = K.ondernemingContracten(ond(K, 'WAB12'), VANDAAG);
  assert.equal(c.opzegdagVoorbij.length, 0, 'een concept verlengt niet stilzwijgend');
  assert.equal(c.binnenkortOpzeggen.length, 0);
  assert.equal(c.aantal, 2, 'maar ze staan er wel');
});

test('de drie emmers sluiten elkaar uit', () => {
  const K = stubKern([
    contract({ id: 'voorbij', eindigt: dag(10), opzegtermijnDagen: 30 }),
    contract({ id: 'nadert', eindigt: dag(50), opzegtermijnDagen: 30 }),
    contract({ id: 'ver', eindigt: dag(400), opzegtermijnDagen: 30 })
  ], 'WAB12');
  const c = K.ondernemingContracten(ond(K, 'WAB12'), VANDAAG);
  assert.deepEqual(c.opzegdagVoorbij.map(x => x.id), ['voorbij']);
  assert.deepEqual(c.binnenkortOpzeggen.map(x => x.id), ['nadert']);
  const ids = c.opzegdagVoorbij.concat(c.binnenkortOpzeggen).map(x => x.id);
  assert.equal(new Set(ids).size, ids.length, 'een contract staat in precies een emmer');
});

/* ---------------- de opvolging ---------------- */

test('een gemiste opzegdag gaat voor een naderende', () => {
  const K = stubKern([
    contract({ id: 'nadert', titel: 'Licentie', eindigt: dag(50), opzegtermijnDagen: 30 }),
    contract({ id: 'voorbij', titel: 'Verzekering', eindigt: dag(10), opzegtermijnDagen: 30 })
  ], 'WAB12');
  const v = CON.contractenOpvolging(K.ondernemingContracten(ond(K, 'WAB12'), VANDAAG));
  assert.equal(v.length, 2);
  assert.equal(v[0].id, 'opzegdag-voorbij', 'wat al gebeurd is en een jaar kost, staat boven');
  assert.ok(v[0].waarom.includes('Verzekering'));
  assert.equal(v[1].id, 'opzegdag-nadert');
  assert.ok(v[1].waarom.includes('20 dagen'), 'met hoeveel tijd er nog is');
});

test('rustige contracten leveren geen opvolging op', () => {
  const K = stubKern([contract({ eindigt: dag(400), opzegtermijnDagen: 30 })], 'WAB12');
  assert.deepEqual(CON.contractenOpvolging(K.ondernemingContracten(ond(K, 'WAB12'), VANDAAG)), []);
});

test('het dagbeeld zet de contractklok na het geld en voor de gewone opvolging', () => {
  const K = stubKern([contract({ id: 'voorbij', eindigt: dag(10), opzegtermijnDagen: 30 })], 'WAB12');
  K._db.data.suppliers[0].boekingen = [{ customerCodename: 'A', status: 'aangevraagd', at: VANDAAG }];
  const d = K.ondernemingDagbeeld(ond(K, 'WAB12'), Date.parse(VANDAAG + 'T12:00:00Z'));
  const iCon = d.acties.findIndex(a => a.id === 'contract:opzegdag-voorbij');
  const iOpv = d.acties.findIndex(a => a.id === 'opvolging:aanvragen');
  assert.ok(iCon >= 0 && iOpv >= 0, 'allebei staan er');
  assert.ok(iCon < iOpv, 'een gemiste opzegdag is niet meer te repareren, een klant terugbellen wel');
  assert.ok(d.contracten, 'en het beeld hangt aan het dagbeeld');
});

/* ---------------- de gedeelde klok, puur ---------------- */

test('de klok is te zetten, zodat hij te toetsen is', () => {
  const c = { eindigt: '2026-12-31', opzegtermijnDagen: 60, stilzwijgend: true };
  assert.equal(KLOK.klok(c, '2026-01-01').laatsteOpzegdag, '2026-11-01');
  assert.equal(KLOK.klok(c, '2026-11-02').stand, 'stilzwijgend verlengd (opzegdag voorbij)');
  assert.equal(KLOK.klok(c, '2027-01-01').stand, 'verlopen');
  assert.equal(KLOK.klok({}, '2026-01-01').stand, 'zonder einddatum');
});

/* DE KETEN PER STUK (server/lib/keten-stukken.js, server/lib/stukgeheugen.js en
   de stukken van server/db/audit-stukken.js).

   WAT HIER BEWEZEN WORDT. De ketenverificatie rekende bij elke aanroep de hash
   van elke regel na: 250 ms op de lus bij 18.000 regels handelingsspoor. Nu
   wordt een gesloten pagina van de rijopslag een keer nagerekend en daarna
   onthouden. Dat is alleen een verbetering als het OORDEEL geen haar verandert:
   elke vervalsing die de oude verificatie aanwees, hoort op dezelfde plaats, met
   dezelfde reden en op hetzelfde moment aangewezen te worden.

   Daarom ligt hier steeds de oude verificatie (./keten-verifieer.js) naast de
   nieuwe: over duizenden vervalste journalen, op de naad tussen twee pagina's,
   na een toevoeging, na een herschrijving en met de retentie halverwege een
   pagina. En er wordt geteld hoe vaak er gehasht wordt, want een geheugen dat
   niets onthoudt is geen fout die een oordeel verraadt.

   DE OUDE VERIFICATIE LAS DE LIJST DIE DE LEZER KRIJGT; de nieuwe rekent uit de
   tekst van de pagina's. Op de echte rijopslag ligt de maat daarom twee keer
   naast het oordeel: over de lijst van de lezer en over wat er in SQLite
   staat. Alleen naast een kopie leggen zegt niets over een projectie die iets
   anders uitdeelt dan er staat, en precies dat deed zij met de voorlopige
   regel van een mislukte bundel (gevonden bij de tegenlezing van 17 december
   2026, in dezelfde ronde bij het API-spoor).

   Draai los: node --test test/keten-stukken.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const keten = require('../server/lib/keten');
const maakVerifieer = require('../server/lib/keten-verifieer');
const maakStukVerifieer = require('../server/lib/keten-stukken');
const { stukkenVan } = require('../server/lib/stukgeheugen');
const metStukken = require('../server/db/audit-stukken');
const vorm = require('../server/db/audit-vorm');
const proef = require('./lib/audit-rijen-fixture');
const deur = require('./lib/projectie-deur');
const { DatabaseSync } = require('node:sqlite');

/* De projectie zoals db/audit-sqlite.js haar maakt: met haar stukken erbij. */
const maakProjectie = () => metStukken(require('../server/db/audit-projectie')());
const { WAAROM } = maakVerifieer;
const referentie = maakVerifieer(keten.hashVan);
const PAGINA = 128;
const VELDEN = ['ok', 'gebroken', 'afgekapt', 'zonderKeten', 'geteld'];
const oordeelVan = stand => Object.fromEntries(VELDEN.map(k => [k, stand[k]]));

/* Een opslag die haar belofte breekt, bestaat alleen in een toets: de echte
   stukken komen uit db/audit-stukken.js en zijn niet na te maken. `zet` hangt
   zelfgemaakte stukken aan een lijst, `bron` is wat het stukgeheugen dan leest. */
function nepOpslag() {
  const kaart = new WeakMap();
  return { zet(lijst, stukken) { kaart.set(lijst, stukken); return lijst; }, bron: l => (kaart.has(l) ? kaart.get(l)() : null) };
}

/* Een vaste toevalsbron: een zakkende toets hoort morgen op dezelfde regel te
   zakken. */
function toeval(zaad) {
  let s = zaad >>> 0;
  return n => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return Math.floor(s / 4294967296 * n); };
}

/* Een geldige keten, OUDSTE EERST (de volgorde van de rijopslag), met
   desgewenst `erfenis` hashloze regels van voor de keten eronder. */
function geldig(n, erfenis = 0) {
  const uit = [];
  for (let i = 0; i < erfenis; i++) uit.push({ at: 'oud-' + i, pad: '/erfenis' });
  let vorige = null;
  for (let i = 1; i <= n; i++) {
    vorige = keten.schakel({ at: 'T' + i, wie: 'user-' + (i % 7), methode: 'POST', pad: '/api/p/' + i, status: 200 }, vorige && vorige.hash, i);
    uit.push(vorige);
  }
  return uit;
}

/* Rijen (oudste eerst) als leesprojectie, precies zoals db/audit-sqlite.js hem
   uitgeeft: de lijstproxy van de projectie in de alleen-lezen wikkel.

   De retentie komt er net zo in als in de opslag: eerst staan de rijen er, en
   pas een VOLGEND beeld schuift het minimum op. Een vers beeld krijgt van de
   opslag nooit rijen onder zijn minimum aangereikt (leesBinnen leest ze niet),
   dus dat doet deze helper ook niet. */
function alsProjectie(rijen, { projectie = maakProjectie(), oud = null, vanafNr = 1, minimum = 1, omgekeerd = true } = {}) {
  const nieuw = rijen.map((r, i) => ({ nr: vanafNr + i, tekst: JSON.stringify(r) }));
  let beeld = projectie.volgende(oud, nieuw, oud ? minimum : 1);
  if (!oud && minimum > 1) beeld = projectie.volgende(beeld, [], minimum);
  return { projectie, beeld, lijst: vorm.alleenLezen(projectie.lijst(beeld, omgekeerd)) };
}
const nieuwsteEerst = rijen => JSON.parse(JSON.stringify(rijen)).reverse();

/* De manieren waarop iemand geschiedenis herschrijft; `r` staat oudste eerst.
   Ook de lelijke: een regel die geen object meer is, een hash die geen tekst
   meer is. De oude verificatie heeft daar een oordeel over, dus de nieuwe ook. */
const regelOp = (r, i) => (r[i] && typeof r[i] === 'object' ? r[i] : null);
const VERVALSINGEN = [
  (r, i) => { if (regelOp(r, i)) r[i].pad = '/vervalst'; },
  (r, i) => { r.splice(i, 1); },
  (r, i) => { if (regelOp(r, i)) delete r[i].hash; },
  (r, i) => { if (i + 1 < r.length) [r[i], r[i + 1]] = [r[i + 1], r[i]]; },
  (r, i) => { r[i] = null; },
  (r, i) => { if (regelOp(r, i)) r[i] = keten.schakel({ at: r[i].at, pad: '/herzegeld' }, 'f'.repeat(32), r[i].nr); },
  (r, i) => { r.splice(i, 0, keten.schakel({ at: 'vreemd', pad: '/ertussen' }, null, 1)); },
  (r, i) => { if (regelOp(r, i)) r[i].vorige = null; },
  (r, i) => { if (regelOp(r, i)) r[i].hash = 0; },
  (r, i) => { r[i] = 'geen regel meer'; },
  (r, i) => { r[i] = 0; }
];

test('de stukken sluiten aan, dekken de lijst en lezen dezelfde rijen als de lijst zelf, in beide leesrichtingen', () => {
  for (const omgekeerd of [true, false]) {
    for (const [n, minimum] of [[0, 1], [1, 1], [127, 1], [128, 1], [129, 1], [300, 1], [300, 40], [300, 129], [300, 257], [300, 300]]) {
      const { lijst } = alsProjectie(geldig(n), { minimum, omgekeerd });
      const stukken = metStukken.stukkenVan(lijst);
      let verwacht = 0;
      for (const st of stukken) {
        assert.equal(st.vanaf, verwacht, 'aaneengesloten bij n=' + n + ' minimum=' + minimum);
        assert.ok(st.einde > st.vanaf);
        assert.deepEqual(st.lees(), Array.from({ length: st.einde - st.vanaf }, (_, i) => lijst[st.vanaf + i]),
          'lees() geeft de rijen van de lijst, in lijstvolgorde');
        verwacht = st.einde;
      }
      assert.equal(verwacht, lijst.length);
      assert.equal(stukkenVan(lijst).length, stukken.length, 'en de nagerekende belofte neemt ze aan');
    }
  }
});

test('een gesloten pagina houdt haar merk; de staart en een aangevreten pagina hebben er geen; een nieuwe projectie geeft nieuwe merken', () => {
  const rijen = geldig(300);
  const een = alsProjectie(rijen);
  const merken = l => metStukken.stukkenVan(l).map(st => st.sleutel);
  const [staart, p2, p1] = merken(een.lijst);
  assert.equal(staart, null, 'de open staart belooft niets');
  assert.ok(p1 && p2 && p1 !== p2, 'elke gesloten pagina een eigen merk');

  /* Een toevoeging laat de gesloten pagina's ongemoeid. */
  const meer = alsProjectie([keten.schakel({ at: 'T301' }, rijen[299].hash, 301)], { projectie: een.projectie, oud: een.beeld, vanafNr: 301 });
  assert.deepEqual(merken(meer.lijst).slice(1), [p2, p1]);

  /* De retentie haalt 40 rijen van de oudste pagina: dat stuk belooft niets meer. */
  const gesnoeid = alsProjectie([], { projectie: een.projectie, oud: een.beeld, minimum: 41 });
  assert.deepEqual(merken(gesnoeid.lijst), [null, p2, null]);

  /* Een herschrijving bouwt alle pagina's opnieuw: geen enkel oud merk past. */
  const opnieuw = alsProjectie(rijen, { projectie: een.projectie });
  for (const m of merken(opnieuw.lijst)) assert.ok(m === null || (m !== p1 && m !== p2));

  /* En het merk staat ook voor de VOLGORDE: dezelfde pagina andersom gelezen
     is een ander stuk. */
  const andersom = vorm.alleenLezen(een.projectie.lijst(een.beeld, false));
  assert.ok(!merken(andersom).includes(p1) && !merken(andersom).includes(p2));
});

test('lees() geeft een eigen kopie: wie hem wijzigt, verandert het journaal niet', () => {
  const { lijst } = alsProjectie(geldig(200));
  const gesloten = metStukken.stukkenVan(lijst).find(st => st.sleutel);
  assert.ok(lijst[gesloten.vanaf].pad, 'de lijst heeft deze pagina nu in haar eigen cache');
  const kopie = gesloten.lees();
  kopie[0].pad = '/vervalst via de kopie';
  assert.notEqual(lijst[gesloten.vanaf].pad, '/vervalst via de kopie');
  assert.equal(keten.verifieer(lijst).ok, true);
});

test('elke vervalsing krijgt per stuk hetzelfde oordeel als over de hele keten: plaats, reden, afkap en telling', () => {
  const kies = toeval(20261217);
  for (let ronde = 0; ronde < 400; ronde++) {
    const erfenis = kies(4) === 0 ? kies(140) : 0;
    const rijen = geldig(kies(420), erfenis);
    for (let k = kies(4); k > 0 && rijen.length; k--) VERVALSINGEN[kies(VERVALSINGEN.length)](rijen, kies(rijen.length));
    const minimum = kies(3) === 0 ? 1 + kies(rijen.length + 1) : 1;
    const { lijst } = alsProjectie(rijen, { minimum });
    const zichtbaar = nieuwsteEerst(rijen.slice(minimum - 1));
    assert.ok(stukkenVan(lijst), 'dit journaal loopt per stuk en niet door de terugval');
    const uit = keten.verifieer(lijst);
    assert.deepEqual(uit, referentie(zichtbaar), 'ronde ' + ronde);
    assert.deepEqual(uit, referentie(lijst), 'ronde ' + ronde + ': en over de lijst zoals de lezer haar krijgt');
  }
});

test('op en rond de naad tussen twee paginas wordt elke vervalsing op dezelfde plaats aangewezen', () => {
  for (const plek of [PAGINA - 2, PAGINA - 1, PAGINA, PAGINA + 1, 2 * PAGINA - 1, 2 * PAGINA]) {
    for (const vervals of VERVALSINGEN) {
      const rijen = geldig(300, 3);
      vervals(rijen, plek);
      const { lijst } = alsProjectie(rijen);
      assert.deepEqual(keten.verifieer(lijst), referentie(nieuwsteEerst(rijen)), 'plek ' + plek);
    }
  }
  /* Het scherpste geval met naam: precies de regel op de naad is weg. Binnen
     elk stuk klopt dan alles; alleen de naad zelf verraadt het. */
  const rijen = geldig(300);
  rijen.splice(PAGINA, 1);
  const uit = keten.verifieer(alsProjectie(rijen).lijst);
  assert.equal(uit.ok, false);
  assert.deepEqual(uit.gebroken, referentie(nieuwsteEerst(rijen)).gebroken);
  assert.equal(uit.gebroken[0].waarom, WAAROM.tussenuit);
});

test('een hashloze regel is erfenis onder de oudste geketende regel van het HELE journaal, en een gat daarboven', () => {
  /* 200 regels erfenis (meer dan een pagina) onder 100 geketende: de oudste
     geketende regel staat in een ANDER stuk dan de meeste hashloze. */
  const rijen = geldig(100, 200);
  const heel = keten.verifieer(alsProjectie(rijen).lijst);
  assert.equal(heel.ok, true);
  assert.equal(heel.zonderKeten, 200);

  /* Haal nu de hash weg van de OUDSTE regel van de staart. Binnen zijn eigen
     stuk staat er geen geketende regel meer onder hem; dat het toch een gat is,
     weet alleen wie naar het hele journaal kijkt. */
  delete rijen[256].hash;
  const uit = keten.verifieer(alsProjectie(rijen).lijst);
  assert.deepEqual(uit, referentie(nieuwsteEerst(rijen)));
  assert.equal(uit.zonderKeten, 200, 'de erfenis blijft erfenis');
  assert.ok(uit.gebroken.some(g => g.index === 43 && g.waarom === WAAROM.hashloos), 'en het gat is een breuk');
});

test('een gesloten pagina wordt een keer gehasht; alleen de staart en wat erbij kwam opnieuw', () => {
  /* De hele keten hoort hier nooit te lopen: een geheugen dat bij elke vraag
     afvalt en stil op de oude verificatie terugvalt, hasht in deze teller
     evenveel als een geheugen dat werkt. */
  let gehasht = 0, heel = 0;
  const verifieer = maakStukVerifieer(r => { gehasht++; return keten.hashVan(r); }, r => { heel++; return referentie(r); });
  const rijen = geldig(300);                       // twee gesloten pagina's, 44 in de staart
  const een = alsProjectie(rijen);
  assert.equal(verifieer(een.lijst).ok, true);
  assert.equal(gehasht, 300, 'de eerste keer alles');

  gehasht = 0;
  assert.equal(verifieer(een.lijst).ok, true);
  assert.equal(gehasht, 44, 'daarna alleen de staart');

  /* Vijf regels erbij: de staart is nu 49, de gesloten pagina's blijven onthouden. */
  let vorige = rijen[299]; const erbij = [];
  for (let i = 301; i <= 305; i++) { vorige = keten.schakel({ at: 'T' + i }, vorige.hash, i); erbij.push(vorige); }
  const twee = alsProjectie(erbij, { projectie: een.projectie, oud: een.beeld, vanafNr: 301 });
  gehasht = 0;
  const uit = verifieer(twee.lijst);
  assert.equal(uit.ok, true);
  assert.equal(uit.geteld, 305);
  assert.equal(gehasht, 49);
  assert.equal(heel, 0, 'en geen enkele keer de hele keten');
});

test('keten.verifieer zelf loopt een journaal uit de rijopslag per stuk: de tweede keer hasht hij alleen de staart', t => {
  /* Dit is de functie die het kantoor, de AVG-export en de auditwacht
     aanroepen. Een teller op de sha256 van lib/keten.js ziet de oude
     verificatie elke regel opnieuw hashen; de nieuwe doet dat alleen voor de
     staart (de afdruk van een pagina loopt niet langs deze teller).

     lib/keten.js bindt crypto.hash bij het laden, zodat een latere patch
     daarop het onthouden oordeel niet raakt. De teller staat er daarom al als
     deze toets een eigen exemplaar van die module laadt; het exemplaar dat er
     al was, rekent buiten de teller om. */
  const { lijst } = alsProjectie(geldig(300));
  const crypto = require('crypto'), echt = crypto.hash; let gehasht = 0;
  t.mock.method(crypto, 'hash', (...a) => { gehasht++; return echt.apply(crypto, a); });
  const pad = require.resolve('../server/lib/keten'), was = require.cache[pad];
  delete require.cache[pad];
  let geteld;
  try { geteld = require(pad); } finally { require.cache[pad] = was; }
  const maat = maakVerifieer(geteld.hashVan)(lijst);
  assert.equal(gehasht, 300, 'de teller ziet de oude verificatie elke regel hashen');
  gehasht = 0;
  assert.deepEqual(geteld.verifieer(lijst), maat);
  assert.equal(gehasht, 300, 'de eerste keer alles');
  gehasht = 0;
  assert.deepEqual(geteld.verifieer(lijst), maat);
  assert.equal(gehasht, 44, 'daarna alleen de staart van 44');
  gehasht = 0;
  assert.deepEqual(keten.verifieer(lijst), maat);
  assert.equal(gehasht, 0, 'een patch op crypto.hash na het laden raakt de rekenweg niet');
});

test('een vervalste toevoeging valt op, ook als alles daaronder al als heel onthouden is', () => {
  /* Precies twee volle pagina's: de toevoeging begint een nieuwe staart, en
     haar voorganger is de kop van een pagina die alleen nog onthouden is. */
  const rijen = geldig(2 * PAGINA);
  const een = alsProjectie(rijen);
  assert.equal(keten.verifieer(een.lijst).ok, true);
  /* De nieuwe regel verwijst niet naar de kop: er is iets tussenuit. */
  const vreemd = keten.schakel({ at: 'T257' }, 'a'.repeat(32), 2 * PAGINA + 1);
  const twee = alsProjectie([vreemd], { projectie: een.projectie, oud: een.beeld, vanafNr: 2 * PAGINA + 1 });
  const uit = keten.verifieer(twee.lijst);
  assert.deepEqual(uit, referentie(nieuwsteEerst(rijen.concat([vreemd]))));
  assert.deepEqual(uit.gebroken, [{ index: 0, waarom: WAAROM.tussenuit }]);
  assert.equal(uit.afgekapt, false);
});

test('een herschreven journaal wordt helemaal opnieuw nagerekend: het geheugen van voor de herschrijving telt niet', () => {
  const rijen = geldig(300);
  const een = alsProjectie(rijen);
  assert.equal(keten.verifieer(een.lijst).ok, true, 'onthouden als heel');
  /* Dezelfde opslag bouwt na een herschrijving een nieuw beeld (oud = null). */
  const vervalst = JSON.parse(JSON.stringify(rijen));
  vervalst[60].pad = '/achteraf bijgesteld';
  const twee = alsProjectie(vervalst, { projectie: een.projectie });
  const uit = keten.verifieer(twee.lijst);
  assert.equal(uit.ok, false);
  assert.deepEqual(uit.gebroken, [{ index: 239, waarom: WAAROM.inhoud }]);
});

test('de retentie halverwege een pagina: de afkap wordt gemeld en de aangevreten pagina telt alleen wat er nog staat', () => {
  const rijen = geldig(300);
  const een = alsProjectie(rijen);
  assert.equal(keten.verifieer(een.lijst).afgekapt, false);
  for (const minimum of [2, 40, 128, 129, 200, 257, 300]) {
    const gesnoeid = alsProjectie([], { projectie: een.projectie, oud: een.beeld, minimum });
    const uit = keten.verifieer(gesnoeid.lijst);
    assert.deepEqual(uit, referentie(nieuwsteEerst(rijen.slice(minimum - 1))), 'minimum ' + minimum);
    assert.equal(uit.afgekapt, true);
    assert.equal(uit.geteld, 301 - minimum);
  }
});

/* EEN HAAK DIE ERBIJ HANGT TERWIJL EEN STUK VOOR HET EERST WORDT NAGEREKEND
   (aanval op de vierde herstelronde, december 2026: probe tojson, en
   kanoniek() in lib/keten.js, dat op een gewoon object schrijft). Het
   stukgeheugen onthoudt een samenvatting alleen als Object.prototype en
   Array.prototype voor EN na het rekenen hun stand bij het laden hebben
   (ongemoeid() in server/db/audit-vorm.js). Dezelfde vier gevallen als bij
   afgeleid() in test/sqlite-audit-snapshot.test.js: een haak op elk van beide
   die blijft hangen, een die halverwege het rekenen wordt opgehangen, en een
   die zichzelf bij de eerste aanroep weghaalt. Twee volle pagina's en geen
   staart: elk stuk heeft een merk, dus de eerste aanroep valt altijd in een
   stuk dat onthouden kan worden. Een regel draagt een lijst (`rollen`), zodat
   een toJSON op Array.prototype de hash raakt. */
test('een haak die tijdens het narekenen aan Object.prototype of Array.prototype hangt, laat geen samenvatting onthouden', () => {
  let vorige = null; const rijen = [];
  for (let i = 1; i <= 2 * PAGINA; i++) {
    vorige = keten.schakel({ at: 'T' + i, pad: '/api/p/' + i, rollen: ['lid'] }, vorige && vorige.hash, i);
    rijen.push(vorige);
  }
  const haak = (proto, eenmalig) => Object.defineProperty(proto, 'toJSON', { configurable: true, writable: true,
    value() { if (eenmalig) delete proto.toJSON; return 'x'; } });
  const gevallen = [['op Object.prototype', () => haak(Object.prototype)], ['op Array.prototype', () => haak(Array.prototype)],
    ['halverwege het rekenen opgehangen', null], ['eenmalig, haalt zichzelf weg', () => haak(Object.prototype, true)]];
  for (const [naam, zet] of gevallen) {
    let ophangen = !zet;
    const verifieer = maakStukVerifieer(r => {
      if (ophangen && r.nr === 250) { ophangen = false; haak(Object.prototype); }
      return keten.hashVan(r);
    }, referentie);
    const { lijst } = alsProjectie(rijen), maat = referentie(lijst);
    assert.equal(maat.ok, true);
    assert.ok(stukkenVan(lijst).every(st => st.sleutel), 'elk stuk heeft een merk');
    let tijdens;
    try { if (zet) zet(); tijdens = verifieer(lijst); } finally { delete Object.prototype.toJSON; delete Array.prototype.toJSON; }
    assert.equal(tijdens.ok, false, naam + ': de haak raakte het oordeel van die aanroep');
    assert.deepEqual(verifieer(lijst), maat, naam + ': en daarna is het niet onthouden');
  }
});

test('bij twijfel de hele keten: stukken die de lijst niet dekken of niet bij hun lengte passen, tellen niet', () => {
  const nep = nepOpslag(); let heel = 0;
  const verifieer = maakStukVerifieer(keten.hashVan, r => { heel++; return referentie(r); }, nep.bron);
  const rijen = nieuwsteEerst(geldig(10));
  rijen[7].pad = '/vervalst';
  const eerlijk = referentie(rijen);
  assert.equal(eerlijk.ok, false);

  /* Eerst de tegenproef: stukken die WEL kloppen worden gebruikt, anders
     bewijst de rest van deze toets alleen dat een gewone array de hele keten
     loopt. */
  const goed = nep.zet(rijen.slice(), () => [{ sleutel: null, vanaf: 0, einde: 4, lees: () => rijen.slice(0, 4) },
    { sleutel: null, vanaf: 4, einde: 10, lees: () => rijen.slice(4, 10) }]);
  assert.equal(stukkenVan(goed, nep.bron).length, 2);
  assert.deepEqual(verifieer(goed), eerlijk);
  assert.equal(heel, 0, 'kloppende stukken lopen per stuk');

  /* Een lijst die beweert uit een stuk van vijf rijen te bestaan terwijl er tien staan. */
  const tekort = nep.zet(rijen.slice(), () => [{ sleutel: null, vanaf: 0, einde: 5, lees: () => rijen.slice(0, 5) }]);
  assert.equal(stukkenVan(tekort, nep.bron), null);
  assert.deepEqual(verifieer(tekort), eerlijk);

  /* Stukken met een gat ertussen. */
  const gat = nep.zet(rijen.slice(), () => [{ sleutel: null, vanaf: 0, einde: 5, lees: () => rijen.slice(0, 5) },
    { sleutel: null, vanaf: 6, einde: 10, lees: () => rijen.slice(6, 10) }]);
  assert.equal(stukkenVan(gat, nep.bron), null);
  assert.deepEqual(verifieer(gat), eerlijk);

  /* Een stuk dat tien rijen belooft en er vijf teruggeeft. */
  const kort = nep.zet(rijen.slice(), () => [{ sleutel: null, vanaf: 0, einde: 10, lees: () => rijen.slice(0, 5) }]);
  assert.deepEqual(verifieer(kort), eerlijk);
  assert.equal(heel, 3, 'en alle drie liepen de hele keten');

  /* Een merk dat eerst voor vijf hele rijen stond en nu voor tien rijen wordt
     aangeboden: wat er bij dat merk onthouden is, mag niet voor de tien gelden. */
  const merk = {}, vijf = nieuwsteEerst(geldig(5));
  const eerst = nep.zet(vijf.slice(), () => [{ sleutel: merk, vanaf: 0, einde: 5, afdruk: () => 'a', lees: () => vijf.slice() }]);
  assert.equal(verifieer(eerst).ok, true, 'onthouden onder dit merk');
  const hergebruikt = nep.zet(rijen.slice(), () => [{ sleutel: merk, vanaf: 0, einde: 10, afdruk: () => 'a', lees: () => rijen.slice() }]);
  assert.deepEqual(verifieer(hergebruikt), eerlijk);
});

test('alleen een lijst die de opslag zelf maakte heeft stukken: een kopie, een omhulsel of een nagemaakt merk loopt de hele keten', () => {
  const rijen = geldig(300);
  const { lijst, projectie, beeld } = alsProjectie(rijen);
  assert.ok(stukkenVan(lijst), 'de lijst in de alleen-lezen wikkel, zoals db.data haar draagt');
  assert.ok(stukkenVan(projectie.lijst(beeld, true)), 'en elke lijst die de opslag van dit beeld maakt');
  assert.equal(keten.verifieer(lijst).ok, true, 'als heel onthouden');

  /* Een vervalste kopie die de echte stukken probeert te lenen. De echte
     functie is van buiten te pakken, maar zij hangt aan de lijst waar zij bij
     hoort en aan geen andere. */
  const vals = nieuwsteEerst(rijen);
  vals[150].pad = '/vervalst';
  const eerlijk = referentie(vals);
  assert.equal(eerlijk.ok, false);
  const oudMerk = Symbol.for('rtg.audit.stukken'), echt = () => metStukken.stukkenVan(lijst);
  const geleend = vals.slice(); geleend[oudMerk] = echt;
  assert.equal(stukkenVan(geleend), null);
  assert.deepEqual(keten.verifieer(geleend), eerlijk);
  /* Ook niet via Array.prototype, waar elke array het zou erven. */
  Object.defineProperty(Array.prototype, oudMerk, { value: echt, configurable: true });
  try { assert.deepEqual(keten.verifieer(vals), eerlijk); } finally { delete Array.prototype[oudMerk]; }
  /* Een omhulsel om de echte lijst is niet de echte lijst: geen stukken, de
     hele keten, hetzelfde oordeel. */
  const omhulsel = new Proxy(lijst, {});
  assert.equal(stukkenVan(omhulsel), null);
  assert.deepEqual(keten.verifieer(omhulsel), referentie(lijst));
  assert.equal(stukkenVan([...lijst]), null, 'en een kopie evenmin');
});

test('elk volgend beeld krijgt een eigen rijkaart: een voorbeeld dat nooit is vastgelegd komt niet terug bij de lezer', () => {
  /* Het voorlopige beeld van een bundel en het beeld na de commit bouwen op
     dezelfde staart. Onder hetzelfde rijnummer kunnen ze een ANDERE regel
     dragen; de lijst hoort dan de regel van haar eigen tekst uit te delen. */
  const projectie = maakProjectie();
  const basis = projectie.volgende(null, [1, 2, 3].map(nr => ({ nr, tekst: JSON.stringify({ nr, pad: '/p/' + nr }) })), 1);
  const eerste = projectie.lijst(basis, false)[0];
  const voorlopig = projectie.lijst(projectie.volgende(basis, [{ nr: 4, tekst: '{"nr":4,"pad":"/teruggedraaid"}' }], 1), false);
  const spook = voorlopig[3];
  assert.equal(spook.pad, '/teruggedraaid', 'het voorbeeld is gelezen en wordt vastgehouden');
  const vast = projectie.lijst(projectie.volgende(basis, [{ nr: 4, tekst: '{"nr":4,"pad":"/vastgelegd"}' }], 1), false);
  assert.equal(vast[3].pad, '/vastgelegd', 'de lezer krijgt wat er staat, niet het voorbeeld van een ander beeld');
  assert.deepEqual([...vast], metStukken.stukkenVan(vast).flatMap(st => st.lees()), 'en dat is wat de stukken lezen');
  assert.equal(spook.pad, '/teruggedraaid', 'wie het voorbeeld nog vasthoudt, houdt zijn eigen rij');
  /* Wat al was uitgedeeld voor de toevoeging, blijft in elk beeld dezelfde rij. */
  assert.equal(vast[0], eerste);
  assert.equal(voorlopig[0], eerste);
});

test('een pagina waarvan de bytes in RAM veranderen, telt niet meer als onthouden: de afdruk wordt bij elke vraag opnieuw genomen', () => {
  /* De oude verificatie pakte elke pagina bij elke aanroep opnieuw uit en zag
     dus ook een pagina die in het geheugen van het proces beschadigd raakte.
     Wat onthouden is, mag dat niet verbergen. Product-code komt niet bij de
     bytes van een pagina (buiten de projectie draagt zij alleen bevroren
     nummers); deze toets bootst geheugen dat buiten iedere API om omvalt na
     via de toetsdeur, die alleen onder NODE_ENV=test bestaat. */
  const uitkomst = f => { try { return { uit: f() }; } catch (e) { return { fout: e.name }; } };
  const rijen = geldig(3 * PAGINA + 10);
  const binnen = deur.laad(), metDeur = () => metStukken(binnen()), bytesVan = pagina => binnen.proef.inhoud(pagina);

  /* 1. Andere, geldige bytes onder hetzelfde merk: de regel is bijgesteld. De
     deur vervangt bytes en som samen (vervang()); alleen andere bytes laten
     het uitpakken gooien, zie test/sqlite-audit-snapshot.test.js. */
  const een = alsProjectie(rijen, { projectie: metDeur() });
  assert.equal(keten.verifieer(een.lijst).ok, true, 'onthouden als heel');
  const pagina = een.beeld.paginas[1], merken = metStukken.stukkenVan(een.lijst).map(st => st.sleutel);
  const bijgesteld = JSON.parse(JSON.stringify(rijen.slice(PAGINA, 2 * PAGINA)));
  bijgesteld[5].pad = '/in het geheugen bijgesteld';
  deur.vervang(bytesVan(pagina), JSON.stringify(bijgesteld));
  assert.deepEqual(metStukken.stukkenVan(een.lijst).map(st => st.sleutel), merken, 'het merk is hetzelfde gebleven');
  const uit = keten.verifieer(een.lijst);
  assert.deepEqual(uit, referentie(nieuwsteEerst(rijen.slice(0, PAGINA).concat(bijgesteld, rijen.slice(2 * PAGINA)))));
  assert.deepEqual(uit.gebroken, [{ index: rijen.length - 1 - (PAGINA + 5), waarom: WAAROM.inhoud }]);

  /* 2. Een omgevallen bit midden in de bytes: wat de oude verificatie daarmee
     doet (een breuk melden of struikelen over het uitpakken), doet de nieuwe ook. */
  const twee = alsProjectie(rijen, { projectie: metDeur() });
  assert.equal(keten.verifieer(twee.lijst).ok, true);
  const bytes = bytesVan(twee.beeld.paginas[0]).bytes;
  bytes[bytes.length >> 1] ^= 0x10;
  const nieuw = uitkomst(() => keten.verifieer(twee.lijst));
  assert.deepEqual(nieuw, uitkomst(() => referentie(twee.lijst)));
  assert.notEqual(nieuw.uit && nieuw.uit.ok, true, 'een beschadigde pagina is nooit heel');
});

/* ---------- op de echte rijopslag (SQLite) ---------- */

const regel = (pad, wie = 'persoon') => ({ wie, methode: 'POST', pad, status: 200 });
/* De fixture laadt de serverlaag opnieuw, en de stukken horen bij de opslag
   van DIE lading: vraag ze dus ook daar op. */
const stukkenNu = lijst => require('../server/lib/stukgeheugen').stukkenVan(lijst);

test('echte rijopslag: de ketenstand is gelijk aan de hele verificatie, bij elke toevoeging over de paginagrens heen', t => {
  const p = proef(t), h = p.handeling();
  for (let i = 1; i <= 270; i++) {
    h.noteer(regel('/pad/' + i));
    if (i % 45 && i !== 128 && i !== 129 && i !== 256 && i !== 257) continue;
    const stand = h.ketenstand(), maat = referentie(p.lees('handelingLog'));
    assert.equal(stand.regels, i);
    assert.equal(stand.top, p.lees('handelingLog')[0].hash);
    for (const k of Object.keys(maat)) assert.deepEqual(stand[k], maat[k], k + ' bij ' + i + ' regels');
    assert.equal(stand.ok, true);
  }
  assert.ok(stukkenNu(p.db.data.handelingLog).some(st => st.sleutel), 'en dit liep werkelijk per stuk');
});

test('echte rijopslag: een vervanging met een bijgestelde regel breekt de ketenstand en de auditwacht, ook nadat alles als heel onthouden is', t => {
  const p = proef(t), h = p.handeling();
  t.mock.method(console, 'error', () => {});
  const wacht = require('../server/lib/auditwacht'); wacht._wis();
  for (let i = 1; i <= 300; i++) h.noteer(regel('/pad/' + i));
  assert.equal(h.ketenstand().ok, true, 'onthouden als heel');
  assert.equal(wacht.controleer(p.db).handelingLog.ok, true);

  const vervalst = JSON.parse(JSON.stringify(p.db.data.handelingLog));
  vervalst[200].pad = '/achteraf bijgesteld';
  p.db.data.handelingLog = vervalst; p.save();

  const stand = h.ketenstand();
  assert.equal(stand.ok, false);
  assert.deepEqual(stand.gebroken, [{ index: 200, waarom: WAAROM.inhoud }]);
  assert.deepEqual(stand.gebroken, referentie(p.lees('handelingLog')).gebroken);
  const ronde = wacht.controleer(p.db);
  assert.equal(ronde.handelingLog.ok, false);
  assert.match(ronde.handelingLog.reden, /regel 200/);
  wacht._wis();
});

/* WAT DE LEZER KRIJGT, IS WAT ER STAAT -- EN DAAR GAAT DE KETENSTAND OVER.
   `naast` legt de ketenstand naast de oude verificatie over de lijst van de
   lezer (dat is wat zij altijd las) en over wat er werkelijk in SQLite staat
   (p.lees leest de tabel zelf en niet de projectie). */
function naast(p, h, wat) {
  const stand = h.ketenstand(), lezer = p.db.data.handelingLog, staat = p.lees('handelingLog');
  assert.deepEqual(oordeelVan(stand), referentie(lezer), wat + ': het oordeel van de oude verificatie over de lijst van de lezer');
  assert.deepEqual(oordeelVan(stand), referentie(staat), wat + ': en over wat er in SQLite staat');
  assert.deepEqual(JSON.parse(JSON.stringify(lezer)), staat, wat + ': de lezer krijgt wat er staat');
  assert.equal(stand.regels, staat.length);
  return stand;
}
/* Een commit die mislukt: de bundel heeft dan niets vastgelegd. */
function commitfout(t) {
  const proto = DatabaseSync.prototype, exec = proto.exec, schakelaar = { stuk: false };
  t.mock.method(proto, 'exec', function (sql) {
    if (sql === 'COMMIT' && schakelaar.stuk) { schakelaar.stuk = false; throw new Error('commitfout'); }
    return exec.call(this, sql);
  });
  return schakelaar;
}

test('echte rijopslag: de voorlopige regel van een mislukte bundel komt niet terug bij de lezer, en de ketenstand gaat over wat hij krijgt', async t => {
  const p = proef(t), h = p.handeling(), fout = commitfout(t);
  for (let i = 1; i <= 3; i++) h.noteer(regel('/pad/' + i));
  naast(p, h, 'drie regels');
  let voorbeeld;
  await assert.rejects(p.bijeen(async () => {
    h.noteer(regel('/NOOIT VASTGELEGD'));
    voorbeeld = h.lijst({ max: 1 }).regels[0]; // gelezen en vastgehouden: zo blijft de voorlopige rij in leven
    assert.equal(voorbeeld.pad, '/NOOIT VASTGELEGD');
    const binnen = h.ketenstand();
    assert.equal(binnen.regels, 4, 'binnen de bundel telt het voorbeeld mee');
    assert.equal(binnen.ok, true);
    fout.stuk = true;
  }), /commitfout/);
  assert.equal(p.lees('handelingLog').length, 3, 'de bundel heeft niets vastgelegd');
  h.noteer(regel('/echt/4')); h.noteer(regel('/echt/5'));
  const stand = naast(p, h, 'na twee echte regels');
  assert.equal(stand.ok, true);
  assert.deepEqual(h.lijst({ max: 10 }).regels.map(r => r.pad), ['/echt/5', '/echt/4', '/pad/3', '/pad/2', '/pad/1']);
  assert.equal(voorbeeld.pad, '/NOOIT VASTGELEGD', 'wie het voorbeeld nog vasthoudt, houdt zijn eigen rij');
});

test('echte rijopslag: na iedere soort bewerking hetzelfde oordeel als de oude verificatie over de lijst van de lezer, met een warm geheugen', async t => {
  /* Een vaste, gezaaide wandeling door alles wat het spoor kan veranderen:
     toevoegen over paginagrenzen heen, vervalsen en herstellen via een
     vervanging, een regel van een andere schrijver (geldig en vals), een
     bundel die slaagt, een die mislukt en een die door een andere schrijver
     wordt ingehaald, alle drie met en zonder het voorbeeld te lezen. Het
     geheugen is hier steeds warm: precies de toestand waarin een onthouden
     oordeel iets zou kunnen verbergen. */
  const p = proef(t), h = p.handeling(), fout = commitfout(t), kies = toeval(20261217);
  const sql = () => p.lees('handelingLog');
  const vervang = lijst => { p.db.data.handelingLog = lijst; p.save(); };
  const herketen = l => {
    const uit = []; let vorige = null;
    for (const r of l.slice().reverse()) {
      const kaal = { ...r }; delete kaal.hash; delete kaal.vorige; delete kaal.nr;
      vorige = keten.schakel(kaal, vorige && vorige.hash, uit.length + 1); uit.push(vorige);
    }
    return uit.reverse();
  };
  const extern = vorigeHash => {
    const m = p.conn.prepare("SELECT * FROM audit_meta WHERE naam='handelingLog'").get();
    const r = keten.schakel(regel('/extern/' + kies(1e6), 'lid-' + kies(5)), vorigeHash, m.kop + 1);
    p.conn.prepare("INSERT INTO audit_rij VALUES('handelingLog',?,?)").run(m.kop + 1, JSON.stringify(r));
    p.conn.prepare("UPDATE audit_meta SET versie=?,kop=?,totaal=? WHERE naam='handelingLog'").run(m.versie + 1, m.kop + 1, m.totaal + 1);
  };
  const stappen = {
    toevoegen: () => { for (let n = 1 + kies(150); n > 0; n--) h.noteer(regel('/pad/' + kies(1e6), 'lid-' + kies(5))); },
    vervalsen: () => {
      const l = structuredClone(sql()), i = kies(l.length), soort = kies(4);
      if (soort === 0) l[i].pad = '/vervalst'; else if (soort === 1) l.splice(i, 1); else if (soort === 2) l[i].vorige = 'elders'; else delete l[i].hash;
      vervang(l);
    },
    herstellen: () => vervang(herketen(sql())),
    externGeldig: () => extern(sql()[0].hash),
    externVals: () => extern('nergens'),
    bundel: () => p.bijeen(async () => {
      h.noteer(regel('/in-bundel', 'lid-' + kies(5)));
      if (kies(2)) { h.lijst({ max: 1 + kies(3) }); h.ketenstand(); }
      p.db.data.ander.waarde++; p.save();
    }),
    mislukteBundel: () => assert.rejects(p.bijeen(async () => {
      h.noteer(regel('/NOOIT VASTGELEGD', 'lid-' + kies(5)));
      if (kies(2)) { h.lijst({ max: 1 }); h.ketenstand(); }
      fout.stuk = true;
    }), /commitfout/),
    /* Terwijl de bundel openstaat legt een ander een regel vast onder het
       nummer van het voorbeeld; de commit hangt de eigen regel daarachter. */
    ingehaaldeBundel: () => p.bijeen(async () => {
      h.noteer(regel('/lokaal', 'lid-' + kies(5)));
      if (kies(2)) h.lijst({ max: 2 });
      extern(sql()[0].hash);
      p.db.data.ander.waarde++; p.save();
    })
  };
  const namen = Object.keys(stappen), gedaan = new Set(), oordelen = new Set();
  for (let i = 0; i < 200; i++) h.noteer(regel('/begin/' + i, 'lid-' + (i % 5)));
  naast(p, h, 'begin');
  for (let i = 0; i < 64; i++) {
    const naam = namen[kies(namen.length)]; gedaan.add(naam);
    await stappen[naam]();
    oordelen.add(naast(p, h, 'stap ' + i + ' (' + naam + ')').ok);
    /* En de selectie "over wie" (lib/handelingselectie.js) deelt dit geheugen
       van stukken: ook zij geeft na elke stap wat het filter over SQLite geeft. */
    const over = 'lid-' + kies(6), max = [1, 7, 200, 500, -2][kies(5)];
    const mijn = h.lijst({ over, max }), gefilterd = sql().filter(r => r.wie === over);
    assert.equal(mijn.totaal, gefilterd.length, 'stap ' + i + ': het totaal over ' + over);
    assert.deepEqual(mijn.regels, gefilterd.slice(0, max), 'stap ' + i + ': de regels over ' + over + ' met max ' + max);
  }
  assert.deepEqual([...gedaan].sort(), [...namen].sort(), 'iedere soort bewerking is aan bod geweest');
  assert.deepEqual([...oordelen].sort(), [false, true], 'en de wandeling heeft hele en gebroken sporen gezien');
  assert.ok(stukkenNu(p.db.data.handelingLog).filter(st => st.sleutel).length >= 3, 'over meer dan drie gesloten paginas, per stuk');
});

test('echte rijopslag: de lijst die een eigenaar leest heeft stukken, in db.data, via de journaalpoort en binnen een bundel', async t => {
  /* Wie de ketenstand vraagt, leest db.data (de auditwacht), view() (het
     handelingsspoor) of het voorbeeld binnen een bundel. Valt een van die drie
     buiten de kaart van de opslag, dan loopt daar stil de hele keten. */
  const p = proef(t), h = p.handeling(), poort = p.save.audit.open('handelingLog');
  for (let i = 1; i <= 140; i++) h.noteer(regel('/pad/' + i));
  for (const [wat, lijst] of [['db.data', p.db.data.handelingLog], ['view()', poort.view()]])
    assert.ok(stukkenNu(lijst).some(st => st.sleutel), wat);
  await p.bijeen(async () => {
    h.noteer(regel('/in-bundel'));
    assert.equal(stukkenNu(poort.voorlopig()).reduce((n, st) => n + st.einde - st.vanaf, 0), 141, 'het voorbeeld binnen de bundel');
    p.db.data.ander.waarde++; p.save();
  });
  assert.equal(stukkenNu(JSON.parse(JSON.stringify(p.db.data.handelingLog))), null, 'een kopie heeft er geen');
});

test('echte rijopslag aan de bewaargrens: bij elke toevoeging valt er een regel af, en het oordeel blijft dat van de oude verificatie', t => {
  /* Het beveiligingslogboek houdt 5000 regels. Aan die grens snijdt de
     retentie bij elke toevoeging midden in de oudste pagina: dat stuk heeft
     dan geen merk meer en wordt elke keer nagerekend, de rest blijft onthouden. */
  const p = proef(t, { securityLog: nieuwsteEerst(geldig(4990)) });
  const spoor = p.save.audit.open('securityLog');
  const erbij = i => spoor.append(vorige => keten.schakel({ at: 'N' + i, soort: 'inlog', wie: 'lid-' + (i % 3) }, vorige?.hash || null,
    (Number(vorige?.nr) || 0) + 1), r => Boolean(r?.hash));
  const vergelijk = wat => {
    const lijst = spoor.view(), uit = require('../server/lib/keten').verifieer(lijst);
    assert.deepEqual(uit, referentie(p.lees('securityLog')), wat + ': over wat er in SQLite staat');
    return uit;
  };
  assert.deepEqual(vergelijk('voor de grens'), { ok: true, gebroken: [], afgekapt: false, zonderKeten: 0, geteld: 4990 });
  for (let i = 1; i <= 300; i++) {
    erbij(i);
    if (![9, 10, 11, 12, 137, 138, 139, 140, 300].includes(i)) continue;
    const uit = vergelijk('na ' + i + ' erbij');
    assert.equal(uit.ok, true);
    assert.equal(uit.geteld, Math.min(4990 + i, 5000));
    assert.equal(uit.afgekapt, i > 10, 'vanaf de elfde is de oudste regel weg');
  }
  const lijst = spoor.view(), stukken = stukkenNu(lijst);
  assert.equal(stukken.at(-1).sleutel, null, 'de aangevreten oudste pagina belooft niets');
  assert.ok(stukken.filter(st => st.sleutel).length >= 37, 'de rest loopt per stuk');
  assert.deepEqual(require('../server/lib/keten').verifieer(lijst), referentie(lijst), 'en over de lijst van de lezer');
});

/* EEN INDEX-SETTER OP Array.prototype BIJ EEN WARM STUKGEHEUGEN (aanval op
   de vijfde herstelronde, december 2026, probe stukmemo). perStuk gaf een
   onthouden stuk terug via delen.push({ ..., uit }); een setter ERBIJ op
   Array.prototype kreeg zo het ONTHOUDEN `uit` in handen. Dat was maar
   ondiep bevroren en de telling van de selectie was een Map: hij leegde de
   breuk, zette de kop om of haalde een lid uit de telling, en dat bleef zo.
   Nu bouwen perStuk, het oordeel en de selectie zonder push (de setter
   krijgt geen stuk, geen breuk en geen regel) en is wat onthouden wordt diep
   bevroren (de toets hieronder). */
function indexHaak(doe) {
  const KEYS = ['0', '1', '2', '3'], st = { geroepen: 0, geraakt: 0, anders: 0 };
  for (const k of KEYS) Object.defineProperty(Array.prototype, k, { configurable: true, get() { return undefined; }, set(v) {
    // Wat zlib zelf bij het uitpakken in een lijst zet (zijn buffers) telt niet; iedere rij, breuk of stuk wel.
    if (v && typeof v === 'object' && !ArrayBuffer.isView(v)) st.anders++;
    if (v && typeof v === 'object' && Object.hasOwn(v, 'uit')) { st.geroepen++; try { doe(v.uit); st.geraakt++; } catch { /* bevroren */ } }
    Object.defineProperty(this, k, { value: v, writable: true, enumerable: true, configurable: true });
  } });
  st.weg = () => { for (const k of KEYS) delete Array.prototype[k]; };
  return st;
}
const zonderTop = ({ top, regels, ...o }) => o;
function vervalsInSql(p, nr, pad) {
  const rij = JSON.parse(p.kluis.ontsleutel(p.conn.prepare("SELECT waarde FROM audit_rij WHERE naam='handelingLog' AND nr=?").get(nr).waarde));
  rij.pad = pad;
  p.conn.prepare("UPDATE audit_rij SET waarde=? WHERE naam='handelingLog' AND nr=?").run(p.kluis.versleutel(JSON.stringify(rij)), nr);
  p.conn.exec("UPDATE audit_meta SET versie=versie+1, epoch=epoch+1 WHERE naam='handelingLog'");
}

test('echte rijopslag: een index-setter krijgt bij een warme ketenstand geen onthouden breuk en geen kop, en verandert het oordeel niet', t => {
  const p = proef(t), h = p.handeling();
  p.save.audit.batch(() => { for (let i = 0; i < 300; i++) h.noteer(regel('/p/' + i)); });
  const oud = () => referentie(p.db.data.handelingLog);
  assert.equal(h.ketenstand().ok, true);
  const kop = indexHaak(uit => { uit.kop.hash = 'x'; });
  let tijdens; try { tijdens = h.ketenstand(); } finally { kop.weg(); }
  assert.deepEqual([kop.geroepen, kop.geraakt, kop.anders], [0, 0, 0], 'een hele keten: de setter kreeg geen stuk en niets anders');
  assert.deepEqual(zonderTop(tijdens), oud());
  assert.deepEqual(zonderTop(h.ketenstand()), oud(), 'en daarna het oordeel van de oude verificatie');
  const nr = p.conn.prepare("SELECT nr FROM audit_rij WHERE naam='handelingLog' ORDER BY nr LIMIT 1 OFFSET 5").get().nr;
  vervalsInSql(p, nr, '/IN SQL VERVALST');
  const voor = h.ketenstand();
  assert.equal(voor.ok, false, 'de breuk wordt gezien');
  assert.deepEqual(zonderTop(voor), oud());
  const breuk = indexHaak(uit => { uit.gebroken.length = 0; });
  try { tijdens = h.ketenstand(); } finally { breuk.weg(); }
  assert.deepEqual([breuk.geroepen, breuk.geraakt, breuk.anders], [0, 0, 0], 'een vervalsing: de setter kreeg geen stuk en geen breuk');
  assert.deepEqual(zonderTop(tijdens), oud());
  assert.deepEqual(zonderTop(h.ketenstand()), oud(), 'en daarna nog steeds de breuk');
});

test('echte rijopslag: een index-setter krijgt bij een warme selectie geen onthouden telling, en de export mist niets', t => {
  const p = proef(t), h = p.handeling();
  p.save.audit.batch(() => { for (let i = 0; i < 300; i++) h.noteer(regel('/p/' + i, i % 3 ? 'ander' : 'lid-7')); });
  const { selectie } = require('../server/lib/handelingselectie'), L = p.db.data.handelingLog;
  const echt = L.filter(r => r.wie === 'lid-7').length;
  assert.equal(selectie(L, 'lid-7', 1000).totaal, echt);
  const st = indexHaak(uit => { if (uit instanceof Map) uit.delete('lid-7'); else delete uit['lid-7']; });
  let tijdens; try { tijdens = selectie(L, 'lid-7', 1000); } finally { st.weg(); }
  assert.deepEqual([st.geroepen, st.geraakt, st.anders], [0, 0, 0], 'de setter kreeg geen stuk en geen regel');
  assert.equal(tijdens.totaal, echt);
  const na = selectie(L, 'lid-7', 1000);
  assert.deepEqual([na.totaal, na.regels.length], [echt, echt], 'en daarna hetzelfde totaal als het filter');
});

/* Wat `maak` teruggeeft, wordt onthouden en dus DIEP bevroren: de toets vangt
   het via een stukgeheugen dat alleen meekijkt. */
function gevangenMaak() {
  const pad = require.resolve('../server/lib/stukgeheugen'), mod = require.cache[pad], echt = mod.exports, gevangen = [];
  const namen = ['../server/lib/keten-stukken', '../server/lib/handelingselectie'].map(n => require.resolve(n));
  const was = namen.map(n => require.cache[n]);
  mod.exports = { ...echt, maakStukgeheugen: (maak, bron) => echt.maakStukgeheugen(r => { const u = maak(r); gevangen.push(u); return u; }, bron) };
  try { for (const n of namen) delete require.cache[n]; return { gevangen, K: require(namen[0]), S: require(namen[1]) }; }
  finally { mod.exports = echt; namen.forEach((n, i) => { if (was[i]) require.cache[n] = was[i]; else delete require.cache[n]; }); }
}
function diepBevroren(v, pad = 'uit') {
  if (!v || typeof v !== 'object') return [];
  const los = Object.isFrozen(v) ? [] : [pad];
  for (const k of Reflect.ownKeys(v)) los.push(...diepBevroren(v[k], pad + '.' + String(k)));
  return los;
}
test('wat het stukgeheugen onthoudt, is diep bevroren: de samenvatting van de keten en de telling van de selectie', () => {
  const { gevangen, K, S } = gevangenMaak();
  const rijen = geldig(2 * PAGINA + 20, 3);
  rijen[40].pad = '/vervalst'; rijen[200].vorige = 'f'.repeat(32); delete rijen[150].hash;
  /* De opslag van de lading die het stukgeheugen nu kent (zie stukkenNu). */
  const nu = q => require('../server/db/' + q), pr = nu('audit-stukken')(nu('audit-projectie')());
  const lijst = nu('audit-vorm').alleenLezen(pr.lijst(pr.volgende(null, rijen.map((r, i) => ({ nr: i + 1, tekst: JSON.stringify(r) })), 1), true));
  const v = K(keten.hashVan, referentie);
  assert.deepEqual(v(lijst), referentie(lijst));
  assert.equal(gevangen.length, 3, 'drie stukken samengevat');
  assert.ok(gevangen.some(u => u.gebroken.length) && gevangen.some(u => u.hashloos.length) && gevangen.some(u => u.voet), 'met breuk, hashloze regel en voet');
  for (const u of gevangen) assert.deepEqual(diepBevroren(u), [], 'de samenvatting');
  gevangen.length = 0;
  const sel = S.maakSelectie();
  assert.equal(sel(lijst, 'user-3', 1000).totaal, [...lijst].filter(r => r.wie === 'user-3').length);
  assert.equal(gevangen.length, 3);
  for (const u of gevangen) {
    assert.deepEqual(diepBevroren(u), [], 'de telling');
    assert.equal(Object.getPrototypeOf(u), null, 'zonder prototype');
  }
});

/* TUSSENDOOR OPGEHANGEN EN WEER WEG, BIJ DE STUKKEN (aanval op de vijfde
   herstelronde, probe tussendoor). perStuk keek voor het lezen of er iets
   bij hing. Een eigen copy op de werkbuffer van zlib (probes toprim2 en
   tussendoor) loopt TIJDENS het lezen, hangt een toJSON op Object.prototype
   en die haalt zichzelf weg bij de laatste regel van het stuk. De tweede blik
   komt nu na het lezen: dat stuk wordt niet onthouden. */
function werkbuffer(na) {
  const zlib = require('node:zlib'), kopieer = Buffer.prototype.copy;
  let werk = null;
  Object.defineProperty(Object.prototype, 'onerror', { configurable: true, set(v) {
    const handvat = this, writeSync = handvat.writeSync;
    Object.defineProperty(handvat, 'onerror', { value: v, writable: true, configurable: true });
    Object.defineProperty(handvat, 'writeSync', { configurable: true, value(...a) { werk = a[4]; return writeSync.apply(handvat, a); } });
  } });
  try { zlib.inflateRawSync(zlib.deflateRawSync('x')); } finally { delete Object.prototype.onerror; }
  assert.ok(werk, 'de aanval liep: het handvat gaf de werkbuffer');
  Object.defineProperty(werk, 'copy', { configurable: true, value(doel, ...rest) {
    const r = kopieer.call(this, doel, ...rest); na(doel); return r;
  } });
  return () => delete werk.copy;
}
test('een haak die tijdens het lezen van een stuk erbij komt en zichzelf weghaalt, laat geen samenvatting onthouden', () => {
  const rijen = Array.from({ length: 2 * PAGINA }, () => null);
  let vorige = null;
  for (let i = 1; i <= 2 * PAGINA; i++) rijen[i - 1] = vorige = keten.schakel({ at: 'T' + i, pad: '/p/' + i }, vorige && vorige.hash, i);
  const { lijst } = alsProjectie(rijen), maat = referentie(lijst), verifieer = maakStukVerifieer(keten.hashVan, referentie);
  assert.equal(maat.ok, true);
  let geplant = 0, geroepen = 0, actief = true, tijdens;
  const weg = werkbuffer(() => {
    if (!actief || geplant) return;
    geplant++;
    Object.defineProperty(Object.prototype, 'toJSON', { configurable: true, writable: true, value() {
      geroepen++;
      if (this.nr === PAGINA + 1) delete Object.prototype.toJSON; // de laatste regel van het eerste stuk (nieuwste eerst)
      return this.nr === 200 ? { ...this, pad: '/NEP' } : this;
    } });
  });
  try { tijdens = verifieer(lijst); } finally { actief = false; weg(); delete Object.prototype.toJSON; }
  assert.equal(geplant, 1, 'de aanval liep: de copy hing de haak tijdens het lezen op');
  assert.ok(geroepen >= PAGINA && !Object.hasOwn(Object.prototype, 'toJSON'), 'de haak liep een stuk lang en haalde zichzelf weg');
  assert.equal(tijdens.ok, false, 'die aanroep zag de vervalsing');
  assert.deepEqual(verifieer(lijst), maat, 'en daarna is niets daarvan onthouden');
});

/* Een index-setter die tijdens het lezen van een stuk erbij komt, ziet bij het
   samenvatten van dat stuk geen breuk: `gebroken` en `hashloos` komen niet via
   push tot stand. Het stuk wordt niet onthouden (de tweede blik). */
test('een index-setter die tijdens het lezen erbij komt, krijgt bij het samenvatten geen breuk', () => {
  const rijen = Array.from({ length: 2 * PAGINA }, () => null);
  let vorige = null;
  for (let i = 1; i <= 2 * PAGINA; i++) rijen[i - 1] = vorige = keten.schakel({ at: 'T' + i, pad: '/p/' + i }, vorige && vorige.hash, i);
  rijen[199].pad = '/vervalst'; delete rijen[180].hash;
  const { lijst } = alsProjectie(rijen), maat = referentie(lijst), verifieer = maakStukVerifieer(keten.hashVan, referentie);
  assert.equal(maat.ok, false);
  const KEYS = ['0', '1'], gezien = new Set(); // geen array: haar push zou de setter zelf roepen
  let geplant = 0, actief = true, tijdens;
  const weg = werkbuffer(() => {
    if (!actief || geplant++) return;
    for (const k of KEYS) Object.defineProperty(Array.prototype, k, { configurable: true, get() { return undefined; }, set(v) {
      if (v && typeof v === 'object' && !ArrayBuffer.isView(v)) gezien.add(v);
      Object.defineProperty(this, k, { value: v, writable: true, enumerable: true, configurable: true });
    } });
  });
  try { tijdens = verifieer(lijst); } finally { actief = false; weg(); for (const k of KEYS) delete Array.prototype[k]; }
  assert.equal(geplant >= 1, true, 'de aanval liep');
  assert.deepEqual([...gezien], [], 'de setter kreeg geen breuk');
  assert.deepEqual(tijdens, maat);
  assert.deepEqual(verifieer(lijst), maat);
});

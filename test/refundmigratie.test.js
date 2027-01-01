/* DE MIGRATIEKAART VAN DE BETAALSTAND (scripts/refundmigratie.js).

   De eigenaar heeft besloten dat een terugstorting een TEGENBOEKING is en geen
   wisser. Dat is voor alle vier de collecties uitgevoerd. Deze kaart telt de lezers per collectie, zodat
   die omzetting niet op een gok hoeft te beginnen.

   WAT DEZE TOETS BEWAAKT is niet de migratie maar de KAART. Twee dingen kunnen
   er stil mee misgaan, en allebei sturen ze het werk verkeerd:

     - zij raakt haar eigen werk kwijt. Dat is gebeurd: de collectie van een
       bestand werd gezocht op `\borders\b`, en dat vond `order.paid` niet en
       `ordersVanZaak(...)` evenmin. Twee verklaarde lezers vielen uit de
       telling en werden gemeld als VERDWENEN. Toets 0 houdt dat vast.
     - zij groeit stil. Een nieuwe lezer die niemand indeelt, is precies de
       plek waar de omzetting straks op stukloopt. Toets 4 is daarom een ratel:
       het aantal onverklaarde lezers mag alleen omlaag.

   WAT ZIJ NIET BEWAAKT: of een verklaring KLOPT. Dat is een oordeel op gelezen
   code en geen meting -- dezelfde grens als test/ritmigratie.test.js.

   Draai los: node --test test/refundmigratie.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const WORTEL = path.join(__dirname, '..');
const M = require('../scripts/refundmigratie');

/* DE RATEL. Gemeten op 13 september 2026, nadat alle lezers van BESTELLINGEN
   met de hand waren nagelopen; wat overblijft leest tickets of boekingen, en
   die collecties zijn nog niet om. Hij mag alleen omlaag: elke lezer die iemand
   indeelt, verlaagt hem. Wie hem verhoogt om een toets groen te krijgen, haalt
   de reden weg waarom deze kaart bestaat.

   Het getal staat sinds 6 oktober 2026 in NORM.json (meter `refundOnverklaard`)
   en niet meer als constante hier: zo kan het niet omhoog zonder een notitie
   die scripts/normbasis.js leest. */
const ONVERKLAARD_MAX = require('../scripts/lib/normwaarde').normwaarde('refundOnverklaard');

test('0. de kaart raakt haar eigen werk niet kwijt', () => {
  const u = M.meet();
  assert.deepEqual(u.verdwenen, [],
    'de kaart verklaart een bestand dat de meter niet meer vindt. Dat is bijna nooit een verwijderd ' +
    'bestand en bijna altijd de TOEWIJZING: controleer scripts/refundmigratie.js (STAM, VENSTER, BUNDELS)');
});

test('1. elke plek in de kaart bestaat ook echt', () => {
  for (const rel of Object.keys(M.LEZERS).concat(Object.keys(M.GEEN_LEZER)))
    assert.ok(fs.existsSync(path.join(WORTEL, rel)), rel + ' bestaat niet');
});

test('2. elke lezer draagt een soort, een collectie, een stand en een reden', () => {
  for (const [rel, l] of Object.entries(M.LEZERS)) {
    assert.ok(['toont', 'telt', 'grendel'].includes(l.soort), rel + ': onbekende soort');
    for (const c of [].concat(l.collectie))
      assert.ok(M.COLLECTIES.includes(c), rel + ': onbekende collectie ' + c);
    assert.ok(['om', 'geen-werk', 'wacht'].includes(l.stand), rel + ': onbekende stand');
    assert.ok(l.wat && l.wat.length > 15, rel + ': zegt niet wat hij leest');
    /* Een stand die zegt dat er NIETS te doen is, en een stand die zegt dat er
       LATER iets te doen is, dragen een ander veld -- en allebei een reden. Een
       `wacht` zonder `tedoen` is een lezer die op de dag van de omzetting nog
       een keer helemaal gelezen moet worden, en dan is de kaart niets waard. */
    if (l.stand === 'wacht')
      assert.ok(l.tedoen && l.tedoen.length > 25, rel + ': wacht, maar zegt niet waarop');
    else
      assert.ok(l.gedaan && l.gedaan.length > 25, rel + ': zegt niet wat ermee gedaan is');
  }
});

test('2c. geen enkele schrijver wist nog een betaalstand bij een teruggave', () => {
  const fout = [];
  (function loop(map) {
    for (const n of fs.readdirSync(map)) {
      if (n === 'node_modules' || n === 'data') continue;
      const p = path.join(map, n);
      if (fs.statSync(p).isDirectory()) loop(p);
      else if (n.endsWith('.js') && /paid: false[^;\n]*(terugVelden|refunded: true)|[^`]\b\w+\.paid = false/.test(fs.readFileSync(p, 'utf8'))) fout.push(path.relative(WORTEL, p));
    }
  })(path.join(WORTEL, 'server'));
  assert.deepEqual(fout, [], 'zet `refunded` met een datum NAAST `paid` (server/kern/pay/bonterug.js, terugVelden)');
});

test('2b. de collectie die OM is, heeft geen enkele onverklaarde lezer meer', () => {
  /* Bestellingen dragen de tegenboeking sinds 13 september, dus daar is een
     onverklaarde lezer geen schuld maar een RISICO: hij leest vandaag een
     `paid` die iets anders betekent dan toen hij geschreven werd. Ritten, tickets
     en boekingen volgden op 1 januari 2027. */
  const u = M.meet();
  assert.deepEqual(Object.keys(M.LEZERS).filter(f => M.LEZERS[f].stand === 'wacht'), [], 'geen lezer wacht nog');
  const open = u.onbekend.map(o => o.bestand);
  assert.deepEqual(open, [],
    'deze lezer(s) raken bestellingen en zijn niet ingedeeld, terwijl die collectie al om is');
});

test('3. de twee lezers die geld OPTELDEN, lezen de terugstorting nu ook', () => {
  /* Lexicaal, en dat staat er met opzet bij: dit bewijst niet dat het scherm
     het juiste bedrag toont, alleen dat het de stand kan zien. Het gedrag van
     de PROJECTIES eronder staat als storing in scripts/omzetproef.js, tegen een
     echte server, met een mutatie nagetrokken. Deze twee regels zijn stil
     gebroken toen `paid` bij een terugstorting bleef staan, en een stille
     breuk verdient een wachter die hem terugziet. */
  for (const rel of ['public/apps/leverancier/leverancier-58.js', 'public/apps/app-main/app-main-43.js']) {
    const bron = fs.readFileSync(path.join(WORTEL, rel), 'utf8');
    const somRegels = bron.split('\n').filter(r => /\.paid\b/.test(r) && /filter|reduce/.test(r));
    assert.ok(somRegels.length, rel + ': geen optelling meer gevonden -- is deze regel verplaatst?');
    for (const r of somRegels)
      assert.match(r, /refunded/,
        rel + ': telt geld op uit `paid` zonder `refunded` ernaast -- een teruggestorte bon telt dan mee:\n    ' + r.trim());
  }
});

test('4. de kaart groeit niet stil: onverklaarde lezers mogen alleen omlaag', () => {
  const u = M.meet();
  assert.ok(u.telling.onbekend <= ONVERKLAARD_MAX,
    'er staan ' + u.telling.onbekend + ' onverklaarde lezers in de kaart en de ratel (NORM.json, refundOnverklaard) staat op ' +
    ONVERKLAARD_MAX + '. Deel de nieuwe in (scripts/refundmigratie.js) in plaats van de ratel te verhogen.');
});

function controleerTelling() {
  const u = M.meet();
  /* Een benoemde uitzondering hoeft geen treffer te zijn: app-main-45.js
     noemt alleen de vertaling `app.paid` en geen betrokken collectie. Vraag
     DEZELFDE scanner welke bestanden hij vindt, tijdelijk zonder uitsluitingen;
     geen tweede kopie van zijn zoekregels en geen blind aftrekken van de lijst. */
  const uitsluitingen = { ...M.GEEN_LEZER };
  let alles;
  try {
    for (const rel of Object.keys(uitsluitingen)) delete M.GEEN_LEZER[rel];
    alles = M.meet();
  } finally { Object.assign(M.GEEN_LEZER, uitsluitingen); }
  assert.equal(alles.telling.bestanden, u.telling.bestanden, 'indelen verandert de gevonden bronbestanden niet');
  const gevonden = new Set(alles.verklaard.concat(alles.onbekend).map(r => r.bestand));
  assert.equal(gevonden.size, alles.telling.bestanden, 'zonder uitsluitingen heeft elk gevonden bestand één rij');
  const uitgesloten = Object.keys(uitsluitingen).filter(rel => gevonden.has(rel));
  assert.equal(u.telling.verklaard + u.telling.onbekend, u.telling.bestanden - uitgesloten.length,
    'verklaard + onbekend dekt niet alle gevonden bestanden');
  assert.equal(u.telling.scherp + u.telling.ruim, u.telling.verklaard + u.telling.onbekend,
    'elke rij hoort een leesbreedte te dragen (venster of bestand)');
  assert.equal(u.telling.server + u.telling.scherm, u.telling.verklaard + u.telling.onbekend,
    'elke rij hoort een laag te dragen (server of scherm)');
  return { u, uitgesloten };
}

test('5. de telling spreekt zichzelf niet tegen', () => {
  controleerTelling();
});

test('5b. alleen een werkelijk gevonden uitsluiting verandert het aantal lezers', () => {
  const voor = controleerTelling();
  const vertaling = 'public/apps/app-main/app-main-45.js';
  const gevonden = 'server/kern/mall/bestellingen.js';
  assert.ok(M.GEEN_LEZER[vertaling] && M.GEEN_LEZER[gevonden]);
  assert.ok(!voor.uitgesloten.includes(vertaling), 'een vertaalsleutel zonder collectie is geen scanner-treffer');
  assert.ok(voor.uitgesloten.includes(gevonden), 'de positieve tegenproef heeft werkelijk een treffer');
  const bewaard = { ...M.GEEN_LEZER };
  try {
    delete M.GEEN_LEZER[vertaling];
    const zonderVertaling = controleerTelling();
    assert.deepEqual(zonderVertaling.u.telling, voor.u.telling,
      'een niet-gevonden uitzondering verwijderen verandert geen enkele telling');
    assert.deepEqual(zonderVertaling.uitgesloten, voor.uitgesloten);

    delete M.GEEN_LEZER[gevonden];
    const zonderTreffer = controleerTelling();
    assert.equal(zonderTreffer.u.telling.bestanden, voor.u.telling.bestanden);
    assert.equal(zonderTreffer.u.telling.verklaard, voor.u.telling.verklaard);
    assert.equal(zonderTreffer.u.telling.onbekend, voor.u.telling.onbekend + 1,
      'een gevonden uitzondering verwijderen levert precies één onverklaarde lezer op');
    assert.ok(zonderTreffer.u.onbekend.some(r => r.bestand === gevonden));
    assert.equal(zonderTreffer.uitgesloten.length, voor.uitgesloten.length - 1);
  } finally { Object.assign(M.GEEN_LEZER, bewaard); }
});

test('6. het register bestaat en klopt met een verse meting', () => {
  const pad = path.join(WORTEL, 'REFUNDMIGRATIE.json');
  assert.ok(fs.existsSync(pad), 'REFUNDMIGRATIE.json ontbreekt -- draai: npm run refundmigratie:vast');
  const j = JSON.parse(fs.readFileSync(pad, 'utf8'));
  const u = M.meet();
  assert.equal(j.telling.bestanden, u.telling.bestanden,
    'het register loopt achter op de code -- draai npm run refundmigratie:vast');
  assert.equal(j.telling.verklaard, u.telling.verklaard);
  assert.equal(j.telling.onbekend, u.telling.onbekend);
});

test('7. de server laadt de migratiekaart niet in', () => {
  /* Zelfde grens als scripts/ritmigratie.js en CODE-AI-001: een meter LEEST de
     bron en bedient niets. Zou server-code deze kaart inladen, dan bepaalt een
     handgeschreven lijst opeens gedrag. */
  const uit = [];
  (function loop(map) {
    for (const naam of fs.readdirSync(map)) {
      if (naam === 'node_modules' || naam === 'data') continue;
      const p = path.join(map, naam);
      if (fs.statSync(p).isDirectory()) { loop(p); continue; }
      if (naam.endsWith('.js') && /refundmigratie/.test(fs.readFileSync(p, 'utf8')))
        uit.push(path.relative(WORTEL, p));
    }
  })(path.join(WORTEL, 'server'));
  assert.deepEqual(uit, [], 'server-code laadt de migratiekaart in');
});

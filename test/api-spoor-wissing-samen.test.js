/* EEN AVG-WISSING EN DE REST VAN DE SITE OP HETZELFDE MOMENT (server/pg/verzoekspoor-api.js).

   "Verwijder mijn gegevens" herzegelt het API-spoor. Op PostgreSQL landt dat pas aan het eind
   van het verzoek, en tot 27 december 2026 kon het alleen landen als er intussen niemand
   anders iets had bewaard. Dit houdt vast dat beide kanten blijven staan: de wissing op de
   actuele stand, en de regels van anderen erachter of eronder. En dat het externe anker de
   uitkomst kan verklaren (server/lib/ankerherzegel.js), ook als de ankertimer precies
   ertussen een kop wegbracht.

   Het tegendeel staat er ook: een herschrijving die geen wissing is, blijft een conflict.
   De strengere controle van het verzoek zelf staat in test/api-spoor-wissing-append.test.js.
   Draai los: node --test test/api-spoor-wissing-samen.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const { maakJournaal } = require('../server/kern/command/journaal');
const { mergeApiSpoor, commandHeel } = require('../server/pg/verzoeksporen');
const { commandHash } = require('../server/pg/spoorketen');
const { maakAnkerdienst } = require('../server/lib/ankerdienst');
const kopie = structuredClone;

/* Een verzoek: een eigen kopie van de stand, met het echte journaal erop. */
function werk(bron = {}) {
  const v = kopie(bron);
  const j = maakJournaal({ db: { data: {} }, save() {}, crypto, vak: () => v });
  return { v, noteer: (actor, actie) => j.noteer({ actor, actie, niveau: 'api', uitslag: '200' }), wis: (actor) => j.wisActor(actor) };
}
const BASIS = () => { const w = werk(); for (const [a, b] of [['user-1', 'een'], ['user-2', 'twee'], ['user-1', 'drie']]) w.noteer(a, b); return w.v; };
const wissing = (basis, actor = 'user-1') => { const w = werk(basis); w.wis(actor); w.noteer('gewist', 'POST /api/privacy/delete'); return w.v; };
const acties = (v) => v.commandJournaal.map((r) => r.actie);
const wisregels = (v) => v.commandJournaal.filter((r) => r.actie === 'wissing in het spoor');
const botst = (fn, tekst) => assert.throws(fn, (e) => e.code === 'PG_REQUEST_CONFLICT', tekst);
const heel = (v) => assert.equal(commandHeel(v.commandJournaal), true, 'de keten klopt');

test('een wissing landt op wat een ander intussen vastlegde, en die regel blijft', () => {
  const basis = BASIS(), ander = werk(basis);
  ander.noteer('user-2', 'intussen');
  const uit = mergeApiSpoor(basis, wissing(basis), ander.v);
  heel(uit);
  assert.deepEqual(acties(uit), ['een', 'twee', 'drie', 'intussen', 'wissing in het spoor', 'POST /api/privacy/delete']);
  assert.deepEqual(uit.commandJournaal.map((r) => r.actor), ['gewist', 'user-2', 'gewist', 'user-2', 'systeem', 'gewist']);
  assert.equal(uit.commandJournaalTotaal, 6);
  assert.deepEqual(wisregels(uit)[0].voor, { kopVoorWissing: ander.v.commandJournaal[3].zegel }, 'de wisregel noemt de kop van deze stand');
  assert.equal(wisregels(uit)[0].na.regelsGewist, '2');
});

test('een regel van de gewiste persoon die er nog net tussen kwam, gaat mee', () => {
  const basis = BASIS(), zelf = werk(basis);
  zelf.noteer('user-1', 'nog onderweg');
  const uit = mergeApiSpoor(basis, wissing(basis), zelf.v);
  heel(uit);
  assert.equal(JSON.stringify(uit).includes('user-1'), false, 'zijn sleutel staat nergens meer');
  assert.ok(acties(uit).includes('nog onderweg'), 'wat er gebeurde blijft');
  assert.equal(wisregels(uit)[0].na.regelsGewist, '3');
});

test('wie iets bewaart terwijl een ander zich laat wissen, wordt niet geweigerd', () => {
  const basis = BASIS(), ons = werk(basis);
  ons.noteer('user-2', 'van ons');
  const eerder = werk(basis);
  eerder.noteer('user-3', 'ervoor');                       // een derde verzoek, voor de wissing
  const gewist = werk(wissing(eerder.v));
  gewist.noteer('user-3', 'erna');
  const uit = mergeApiSpoor(basis, ons.v, gewist.v);
  heel(uit);
  assert.deepEqual(acties(uit), acties(gewist.v).concat('van ons'));
  assert.equal(uit.commandJournaalTotaal, gewist.v.commandJournaalTotaal + 1);
  assert.equal(JSON.stringify(uit).includes('user-1'), false);
});

test('een verzoek van de gewiste persoon dat nog onderweg was, zet zijn sleutel niet terug', () => {
  const basis = BASIS(), ons = werk(basis);
  ons.noteer('user-1', 'te laat');
  const uit = mergeApiSpoor(basis, ons.v, wissing(basis));
  heel(uit);
  assert.equal(uit.commandJournaal.at(-1).actie, 'te laat');
  assert.equal(uit.commandJournaal.at(-1).actor, 'gewist');
  assert.equal(JSON.stringify(uit).includes('user-1'), false);
});

test('een regel die al door een vroege commit landde, komt er na een wissing niet nog eens bij', () => {
  const basis = BASIS(), ons = werk(basis);
  ons.noteer('user-2', 'vroeg vastgelegd');
  const gewist = wissing(ons.v);
  assert.deepEqual(mergeApiSpoor(basis, ons.v, gewist), gewist);
  const eigen = werk(basis); eigen.noteer('user-1', 'vroeg, en daarna gewist');
  const daarna = wissing(eigen.v);
  assert.deepEqual(mergeApiSpoor(basis, eigen.v, daarna), daarna, 'ook als juist die regel zijn actor verloor');
});

test('twee wissingen tegelijk blijven een conflict', () => {
  const basis = BASIS();
  botst(() => mergeApiSpoor(basis, wissing(basis, 'user-1'), wissing(basis, 'user-2')));
});

test('een herschrijving die geen wissing is, blijft een conflict', () => {
  const basis = BASIS(), ons = werk(basis); ons.noteer('user-2', 'van ons');
  const zegel = (v) => { let vorig = v.commandJournaal[0].vorig; for (const r of v.commandJournaal) { delete r.zegel; r.vorig = vorig; r.zegel = commandHash(r); vorig = r.zegel; } return v; };
  const gewist = wissing(basis);
  for (const [naam, vervals] of [
    ['de inhoud van een oude regel', (x) => { x.commandJournaal[1].actie = 'verzonnen'; }],
    ['een andere actor dan "gewist"', (x) => { x.commandJournaal[1].actor = 'user-9'; }],
    ['een actor die er maar half uit is', (x) => { x.commandJournaal[2].actor = 'user-1'; }],
    ['een tweede actor zonder eigen wissing', (x) => { x.commandJournaal[1].actor = 'gewist'; }],
    ['geen regel die de wissing vastlegt', (x) => { x.commandJournaal.splice(3, 1); x.commandJournaalTotaal--; }],
    ['een wisregel die niet van het systeem is', (x) => { x.commandJournaal[3].actor = 'user-9'; }],
    ['een teller die niet meeloopt', (x) => { x.commandJournaalTotaal++; }],
    ['een onbekend veld', (x) => { x.erbij = true; }]
  ]) {
    const vals = kopie(gewist); vervals(vals); zegel(vals); heel(vals);
    botst(() => mergeApiSpoor(basis, ons.v, vals), naam);
  }
  const schuif = kopie(basis); schuif.commandJournaal[0].vorig = 'elders'; zegel(schuif);
  const erachter = werk(schuif); erachter.noteer('user-3', 'x');
  botst(() => mergeApiSpoor(basis, ons.v, erachter.v), 'opnieuw gezegeld zonder dat er iemand gewist is');
});

/* HET EXTERNE ANKER, met de echte dienst en een echte handtekening. `blok` is wat de
   ankertimer op die stand naar buiten bracht; `rekenAf` is de volgende ronde. */
const dienst = (data, zaad = 5) => maakAnkerdienst({ db: { data }, sleutel: () => Buffer.alloc(32, zaad), omgeving: {} });
const blok = (spoor) => dienst({ apiSpoor: spoor }).blok();
const rekenAf = (data, buiten) => dienst(data).reken(buiten).perJournaal.apiSpoor;
/* De wissing zoals kern/vergeten.js haar doet (eerst tekenen, dan wissen), geland op `hun`. */
function wisSamen(stand, hun, actor = 'user-1', zaad = 5) {
  const data = { ankerHerzegelingen: [], ...kopie(stand) };
  dienst(data, zaad).herzegelVoor({ journaal: 'apiSpoor', actor, reden: 'AVG art. 17', door: { rol: 'lid' } });
  return { ...data, apiSpoor: mergeApiSpoor(stand.apiSpoor, wissing(stand.apiSpoor, actor), hun) };
}
function herketen(v) {
  let vorig = v.commandJournaal[0].vorig;
  for (const r of v.commandJournaal) { delete r.zegel; r.vorig = vorig; r.zegel = commandHash(r); vorig = r.zegel; }
  heel(v);
}

test('het externe anker verklaart de samengevoegde wissing, ook een kop die er net tussen weggebracht is', () => {
  const basis = BASIS(), ander = werk(basis);
  ander.noteer('user-2', 'intussen');
  const uit = wisSamen({ apiSpoor: basis }, ander.v);
  assert.equal(rekenAf(uit, blok(basis)).ok, true, 'de kop van voor de wissing');
  assert.equal(rekenAf(uit, blok(ander.v)).ok, true, 'de kop die tijdens de wissing wegging');
  uit.apiSpoor.commandJournaal[3].actie = 'iets anders';
  herketen(uit.apiSpoor);
  assert.equal(rekenAf(uit, blok(ander.v)).ok, false, 'een vervalsing in die regel blijft een afwijking');
});

/* Zijn andere toestel bewaart iets terwijl de wissing loopt, en de ankertimer brengt juist die
   regel weg. Daarna staat zijn sleutel er niet meer, dus uit de regel zelf is de oude zegel niet
   na te rekenen: alleen een getekend bewijs van dat moment kan het nog zeggen. */
function onderweg() {
  const basis = BASIS(), w = werk(basis), standen = { 'de kop van voor de wissing': kopie(basis) };
  for (const [actor, actie] of [['user-2', 'van een ander'], ['user-1', 'zijn andere toestel'], ['user-2', 'nog een van een ander']]) {
    w.noteer(actor, actie); standen['de regel "' + actie + '"'] = kopie(w.v);
  }
  return { basis, hun: w.v, standen };
}

test('een regel van het gewiste lid die al bij het externe anker lag voor de wissing landde, is geen vals alarm', () => {
  const { basis, hun, standen } = onderweg(), uit = wisSamen({ apiSpoor: basis }, hun);
  heel(uit.apiSpoor);
  assert.equal(JSON.stringify(uit).includes('user-1'), false, 'ook het bewijs noemt zijn sleutel niet');
  for (const [wat, stand] of Object.entries(standen)) {
    const oordeel = rekenAf(uit, blok(stand));
    assert.equal(oordeel.ok, true, 'geankerd op ' + wat + ': ' + (oordeel.herzegeling || oordeel.reden));
  }
  /* Ook als het anker daarna een tijd niet langskwam, en de ander zich toen liet verwijderen. */
  const w = werk(uit.apiSpoor); w.noteer('user-3', 'erna');
  const later = wisSamen({ ...uit, apiSpoor: w.v }, w.v, 'user-2');
  for (const [wat, stand] of Object.entries(standen)) {
    const oordeel = rekenAf(later, blok(stand));
    assert.equal(oordeel.ok, true, 'na een tweede wissing, geankerd op ' + wat + ': ' + (oordeel.herzegeling || oordeel.reden));
  }
});

test('een echte wijziging blijft opvallen, voor en na zo een wissing, in elke geankerde regel', () => {
  const { basis, hun } = onderweg(), buiten = blok(hun), geankerd = hun.commandJournaal.length;
  const vervals = {
    'andere inhoud': (l, i) => { l[i].actie = 'POST /nooit-gebeurd'; },
    'een andere afzender': (l, i) => { l[i].actor = 'user-9'; },
    'een regel weg': (l, i) => { l.splice(i, 1); }
  };
  for (const [wat, doe] of Object.entries(vervals)) for (let i = 0; i < geankerd; i++) {
    const na = wisSamen({ apiSpoor: basis }, hun);
    doe(na.apiSpoor.commandJournaal, i); herketen(na.apiSpoor);
    if (wat !== 'een regel weg' || i > 0) assert.equal(rekenAf(na, buiten).ok, false, wat + ' na de wissing, regel ' + (i + 1));
    if (i < 3) continue;                          // wat al in de basis stond, houdt de samenvoeging zelf tegen
    const vals = kopie(hun);
    doe(vals.commandJournaal, i); if (wat === 'een regel weg') vals.commandJournaalTotaal--;
    herketen(vals);
    if (vals.commandJournaal.length === 3) continue;
    assert.equal(rekenAf(wisSamen({ apiSpoor: basis }, vals), buiten).ok, false, wat + ' tijdens de wissing, regel ' + (i + 1));
  }
});

test('het bewijs over de regels van dat moment telt alleen met onze handtekening, en alleen bij zijn eigen wissing', () => {
  const { basis, hun, standen } = onderweg(), buiten = blok(standen['de regel "zijn andere toestel"']);
  const goed = wisSamen({ apiSpoor: basis }, hun);
  assert.equal(rekenAf(goed, buiten).ok, true);
  const wisregel = (data) => wisregels(data.apiSpoor)[0];
  const bijgesteld = kopie(goed);
  wisregel(bijgesteld).herzegeling.regels[0].gewist = true; herketen(bijgesteld.apiSpoor);
  assert.equal(rekenAf(bijgesteld, buiten).ok, false, 'een bijgesteld bewijs');
  const zonder = kopie(goed);
  delete wisregel(zonder).herzegeling; herketen(zonder.apiSpoor);
  assert.equal(rekenAf(zonder, buiten).ok, false, 'geen bewijs');
  assert.equal(rekenAf(wisSamen({ apiSpoor: basis }, hun, 'user-1', 9), buiten).ok, false, 'getekend door een ander');
  const los = kopie(goed); los.ankerHerzegelingen = [];
  assert.equal(rekenAf(los, buiten).ok, false, 'zonder het bewijs van de wissing zelf');
});

test('een vol venster: de regels die eruit schoven tellen mee, zodat de getekende zegels kloppen', () => {
  const w = werk();
  for (let i = 0; i < 5000; i++) w.noteer(i === 0 || i === 4000 ? 'user-1' : 'user-2', 'regel-' + i);
  const basis = w.v, ander = werk(basis);
  for (let i = 0; i < 3; i++) ander.noteer(i === 1 ? 'user-1' : 'user-2', 'intussen-' + i);
  assert.equal(ander.v.commandJournaal.length, 5000);
  assert.equal(ander.v.commandJournaal[0].actie, 'regel-3', 'de eerste regel van het lid is al uit het venster');
  const uit = wisSamen({ apiSpoor: basis }, ander.v);
  heel(uit.apiSpoor);
  assert.equal(uit.apiSpoor.commandJournaal.length, 5000);
  assert.equal(JSON.stringify(uit).includes('"user-1"'), false);
  assert.equal(rekenAf(uit, blok(basis)).ok, true);
  assert.equal(rekenAf(uit, blok(ander.v)).ok, true);
});

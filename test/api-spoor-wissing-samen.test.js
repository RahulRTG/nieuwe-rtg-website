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
const herzegel = require('../server/lib/ankerherzegel');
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

/* Het anker. `geldig` is hier altijd waar: de handtekening staat in test/ankerherzegel.test.js. */
function verklaard(basis, uit, anker) {
  const plan = herzegel.plan(basis.commandJournaal, basis.commandJournaalTotaal, 'user-1');
  const nr = (i) => uit.commandJournaalTotaal - uit.commandJournaal.length + 1 + i;
  const nu = uit.commandJournaal.find((r, i) => nr(i) === anker.nr);
  return herzegel.verklaar({ naam: 'apiSpoor', anker, lijst: uit.commandJournaal, totaal: uit.commandJournaalTotaal,
    records: [{ journaal: 'apiSpoor', ...plan }], geldig: () => true, huidigeHash: nu.zegel });
}
const kop = (v) => ({ nr: v.commandJournaalTotaal, hash: v.commandJournaal.at(-1).zegel });

test('het externe anker verklaart de samengevoegde wissing, ook een kop die er net tussen weggebracht is', () => {
  const basis = BASIS(), ander = werk(basis);
  ander.noteer('user-2', 'intussen');
  const uit = mergeApiSpoor(basis, wissing(basis), ander.v);
  assert.equal(verklaard(basis, uit, kop(basis)).verklaard, true, 'de kop van voor de wissing');
  assert.equal(verklaard(basis, uit, kop(ander.v)).verklaard, true, 'de kop die tijdens de wissing wegging');
  const vals = kopie(uit);
  vals.commandJournaal[3].actie = 'iets anders';
  let vorig = vals.commandJournaal[2].zegel;
  for (const r of vals.commandJournaal.slice(3)) { delete r.zegel; r.vorig = vorig; r.zegel = commandHash(r); vorig = r.zegel; }
  heel(vals);
  assert.equal(verklaard(basis, vals, kop(ander.v)).verklaard, false, 'een vervalsing in die regel blijft een afwijking');
});

test('een vol venster: de regels die eruit schoven tellen mee, zodat de getekende zegels kloppen', () => {
  const w = werk();
  for (let i = 0; i < 5000; i++) w.noteer(i === 0 || i === 4000 ? 'user-1' : 'user-2', 'regel-' + i);
  const basis = w.v, ander = werk(basis);
  for (let i = 0; i < 3; i++) ander.noteer('user-2', 'intussen-' + i);
  assert.equal(ander.v.commandJournaal.length, 5000);
  assert.equal(ander.v.commandJournaal[0].actie, 'regel-3', 'de eerste regel van het lid is al uit het venster');
  const uit = mergeApiSpoor(basis, wissing(basis), ander.v);
  heel(uit);
  assert.equal(uit.commandJournaal.length, 5000);
  assert.equal(JSON.stringify(uit).includes('"user-1"'), false);
  assert.equal(verklaard(basis, uit, kop(basis)).verklaard, true);
  assert.equal(verklaard(basis, uit, kop(ander.v)).verklaard, true);
});

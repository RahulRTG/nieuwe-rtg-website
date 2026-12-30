/* EEN NIEUWE ROUTE KOMT MET EEN SCHERM -- de grendel tegen half aansluiten.

   scripts/lib/routezonderscherm.js zoekt per route of public/ hem ergens noemt.
   Wat er op de invoerdag al los hing staat in routes-zonder-scherm.json; dat is
   achterstand en geen goedkeuring. De lijst mag alleen krimpen.

   DE GRENS VAN DEZE TOETS. De meter is voorzichtig en mist dus gevallen: een
   route die hij wel genoemd vindt, kan nog steeds geen knop hebben. Hij vervangt
   geen toets die op het scherm klikt.

   Draai: node --test test/routezonderscherm.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { meet, genoemd } = require('../scripts/lib/routezonderscherm');
const LIJST = require('../scripts/lib/routes-zonder-scherm.json');

const PLAFOND = 441;   // aantal open routes, 527 op de invoerdag; alleen omlaag

const uitslag = meet();
const extern = (r) => LIJST.extern.find((e) => r.split(' ')[1].startsWith(e.begin));

test('de meter ziet het huis, en herkent wel en niet genoemd', () => {
  assert.ok(uitslag.totaal > 4000, 'te weinig routes gevonden: ' + uitslag.totaal);
  const s = { overal: new Set(['bank/passen', 'uit', 'mijn/twee', 'notities']), dynamisch: new Set(['mijn/twee']),
    mappen: [new Set(['bank/passen', 'uit']), new Set(['mijn/drie', 'uit'])] };
  assert.equal(genoemd('/api/bank/passen', s), true, 'het hele pad');
  assert.equal(genoemd('/api/rtf/bank/passen', s), true, 'een staart van twee delen');
  assert.equal(genoemd('/api/mijn/drie/uit', s), true, 'begin en staart in dezelfde map');
  assert.equal(genoemd('/api/mijn/twee/om', s), true, 'het begin gaat dynamisch verder');
  assert.equal(genoemd('/api/mijn/vier/uit', s), false, 'een los woord ergens anders is geen aansluiting');
});

test('elke route zonder scherm staat op de lijst: een nieuwe hoort er een te hebben', () => {
  const open = new Set(LIJST.open);
  const nieuw = uitslag.zonder.filter((r) => !open.has(r) && !extern(r)).map((r) => r + '  (' + uitslag.bron.get(r) + ')');
  assert.deepEqual(nieuw, [], 'deze routes noemt geen enkel scherm. Sluit ze aan; roept een ander systeem ze aan, ' +
    'zet ze dan met de reden bij `extern` in scripts/lib/routes-zonder-scherm.json');
});

test('de lijst krimpt mee: wat is aangesloten of verwijderd gaat eraf', () => {
  const los = new Set(uitslag.zonder);
  assert.deepEqual(LIJST.open.filter((r) => !los.has(r)), [], 'schrap deze regels uit `open`');
  assert.equal(new Set(LIJST.open).size, LIJST.open.length, 'geen dubbele regels');
  /* `gelijkluidend`: de meter ziet het woord ergens staan, maar geen scherm roept de
     route aan. Dat blijft achterstand en telt dus mee voor het plafond. */
  const stuk = LIJST.open.length + LIJST.gelijkluidend.length;
  assert.ok(stuk <= PLAFOND, 'de achterstand is gegroeid: ' + stuk + ' > ' + PLAFOND);
  for (const g of LIJST.gelijkluidend) {
    assert.ok(g.reden, g.route + ' heeft geen reden');
    assert.ok(uitslag.bron.has(g.route), g.route + ' bestaat niet meer; schrap de regel');
    assert.ok(!los.has(g.route), g.route + ' ziet de meter weer als los; zet hem terug bij `open`');
  }
  for (const e of LIJST.extern) {
    assert.ok(e.reden, e.begin + ' heeft geen reden');
    assert.ok(uitslag.zonder.some((r) => r.split(' ')[1].startsWith(e.begin)), e.begin + ' dekt niets meer');
  }
});

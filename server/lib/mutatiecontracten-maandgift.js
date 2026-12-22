/* ============================================================================
   Handgelezen contracten voor de MAANDGIFT aan de lokale foundation
   (routes/rtfos/ruil.js -> kern/rtfos/gift-maand.js, 22 december 2026).

   ELKE REGEL IS GEMETEN. test/rtfos-gift-ruil-routes.test.js, toets 17b, roept
   elk van de drie routes twee keer aan tegen een echte server; wat daar de
   tweede keer gebeurde, staat hier.

   GEEN VAN DE DRIE BEWEEGT GELD. De gift zelf gaat pas na een bevestigde
   pasbetaling (kern/maandgift-haak.js) en loopt dan langs gift-betalen.js, met
   een eigen idempotentiesleutel per pastermijn; een machtiging wordt vastgelegd
   en niet geind. Twee keer `zet` is dus nooit twee keer betalen.
   ========================================================================== */
'use strict';

const LID = { klasse: 'AUTHENTICATED', deur: 'auth' };
const OP = '2026-12-22';
const AFGETEKEND = {
  door: 'gelezen handler plus test/rtfos-gift-ruil-routes.test.js (17b) tegen een echte server',
  op: OP
};
const contract = (mutatieId, klasse, stand, gemeten, nagekeken, waarom) => Object.assign({
  mutatieId, herkomst: 'mens', semantiek: { klasse }, toegang: LID, stand,
  bewijs: { gemeten: 'test/rtfos-gift-ruil-routes.test.js 17b: ' + gemeten, op: OP },
  nagekeken, afgetekend: AFGETEKEND
}, waarom ? { waarom } : {});

const CONTRACTEN = {
  'POST /api/rtfos/gift/maand/mijn': contract('rtfos.gift.maand.mijn', 'idempotent', 'NOT_APPLICABLE',
    'twee keer 200 met hetzelfde antwoord; er ontstond geen afspraak',
    'de handler roept alleen mijn() aan, dat leest op de codenaam uit de sessie en niets wegschrijft'),

  /* NIET idempotent en ook niet "nog een keer hetzelfde": de tweede aanroep is
     een NIEUWE afspraak met een nieuw kenmerk, die de eerste vervangt. Dat is de
     bedoeling -- zo wijzigt iemand zijn bedrag -- en er lopen er nooit twee. */
  'POST /api/rtfos/gift/maand/zet': contract('rtfos.gift.maand.zet', 'nietHerhaalbaar',
    'INTENTIONALLY_NON_IDEMPOTENT',
    'de tweede oproep gaf 200 met `vervangen` gelijk aan de eerste afspraak en een ander ' +
    'machtigingskenmerk; daarna toonde /mijn precies een lopende maandgift',
    'zet() stopt de lopende afspraak van dezelfde codenaam voordat de nieuwe wordt weggeschreven, ' +
    'en roept de betaallaag niet aan. Of het samen met de pas gaat, volgt uit het account in de ' +
    'sessie en een lopend getekend contract, niet uit het lijf.',
    'Een tweede `zet` is hoe iemand zijn bedrag of stad wijzigt: het is een nieuwe afspraak en hoort ' +
    'dat te zijn. Er beweegt hier geen geld, en omdat de nieuwe de oude vervangt lopen er nooit twee; ' +
    'een dubbeltik laat dus een afspraak achter en geen dubbele gift.'),

  /* Een toestandscontrole en geen idempotentie: de tweede wordt GEWEIGERD. */
  'POST /api/rtfos/gift/maand/stop': contract('rtfos.gift.maand.stop', 'hooguitEens', 'PROTECTED',
    'de eerste oproep gaf 200 en trok de machtiging in; de tweede gaf 404 "geen lopende maandgift"',
    'stop() zoekt de lopende afspraak van de codenaam uit de sessie; is die er niet, dan verandert er niets')
};

module.exports = { CONTRACTEN };

/* Wat een gever leest over zijn maandgift (./gift-maand.js).

   EEN PLEK VOOR DE GEVOLGEN. Het scherm toont ze VOOR de bevestiging en de
   bevestiging geeft ze nog eens terug; komen ze van twee plekken, dan belooft
   het scherm straks iets anders dan er is vastgelegd. */
'use strict';
const regels = require('../machtiging');
const { anbiZin } = require('./gift-vormen');

const tekst = c => '\u20ac ' + (Math.round(c) / 100).toFixed(2).replace('.', ',');

function fiscaal(g) {
  return [anbiZin(g.anbi, g.rsin, 'los'),
    'Een maandgift is een gewone gift en geen periodieke gift. Aftrek zonder drempel kan alleen met een vastgelegde overeenkomst van ten minste vijf jaar; die kun je als plan voorstellen.',
    'De transactiekosten gaan van de gift af, dus er komt iets minder dan het volle bedrag aan.'];
}

function gevolgen(weg, centen, stadNaam, nietGeind) {
  if (weg === 'pas') {
    return ['Bij elke pastermijn gaat er ' + tekst(centen) + ' per maand uit je RTG Pay-saldo naar de RTFoundation in ' + stadNaam + '.',
      'Betaal je je pas per jaar, dan gaat de gift van twaalf maanden in een keer: ' + tekst(centen * 12) + '.',
      'Staat er niet genoeg op je saldo, dan slaan we die termijn over en krijg je daar bericht van. We halen niets later in.'];
  }
  return ['Je tekent een machtiging voor ' + tekst(centen) + ' per maand aan de RTFoundation in ' + stadNaam + '.',
    'Je krijgt elke termijn ' + regels.AANKONDIGING_DAGEN + ' dagen van tevoren bericht met het bedrag en de datum.',
    'Een afschrijving kun je tot ' + regels.STORNO_WEKEN + ' weken terug laten boeken via je bank, zonder opgaaf van reden.',
    'Er wordt nu niets afgeschreven: ' + nietGeind.uitleg];
}

/* Klopt de afspraak nog met wie iemand NU is? Een pas kan aflopen en een
   niet-lid kan lid worden; de afspraak verandert dan niet vanzelf van weg. */
function letOp(a, lid) {
  if (!a) return null;
  if (a.weg === 'pas' && !lid) return 'Je hebt geen lopende pas meer, dus er gaat op dit moment niets naar de stichting. Zet je maandgift opnieuw als je los van een pas wilt geven.';
  if (a.weg === 'machtiging' && lid) return 'Je hebt nu een pas. Zet je maandgift opnieuw, dan gaat hij samen met je pas in plaats van met een machtiging.';
  return null;
}

module.exports = { tekst, fiscaal, gevolgen, letOp };

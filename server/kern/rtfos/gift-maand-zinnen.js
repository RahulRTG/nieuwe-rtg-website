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

const dag = iso => String(iso).slice(0, 10).split('-').reverse().join('-');

/* `volgende` is het begin van de eerstvolgende pastermijn, of null als er geen
   meer komt. Wie een jaar vooruit betaalde, leest hier dat er tot dan niets gaat. */
function gevolgen(weg, centen, stadNaam, nietGeind, volgende) {
  if (weg === 'pas') {
    return ['Bij elke volgende pasbetaling gaat er ' + tekst(centen) + ' per maand uit je RTG Pay-saldo naar de RTFoundation in ' + stadNaam + '.',
      volgende ? 'Je volgende pastermijn begint op ' + dag(volgende) + '. Dan gaat de gift voor het eerst mee; voor die tijd geef je niets.'
        : 'Er staat geen volgende pasbetaling gepland, dus er gaat nu niets.',
      'Betaal je later een heel jaar vooruit, dan gaat de gift voor dat jaar in een keer mee: ten hoogste ' + tekst(centen * 12) + '.',
      'Staat er niet genoeg op je saldo, dan slaan we die termijn over en krijg je daar bericht van. We laden je saldo er niet voor bij en halen niets later in.'];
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

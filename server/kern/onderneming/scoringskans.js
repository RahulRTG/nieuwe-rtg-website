/* De gemeten scoringskans van uitgebrachte offertes. Alleen beslissingen
   van de klant tellen; onder de steekproefgrens blijft de verwachting onbekend. */
'use strict';
/* Onder dit aantal afgeronde offertes geen scoringskans. Vijf: bij minder is
   elke uitkomst een sprong van twintig procentpunt of meer. */
const MIN_BESLIST = 5;

const GEWONNEN = 'akkoord';
/* Alleen wat de KLANT liet lopen. Wat de zaak zelf afwees telt niet als
   verloren verkoop; zie de kop. Een offerte die openstond toen de klant zijn
   gegevens liet verwijderen (`gewist`, kern/vakwerk/vergeten.js) telt ook niet:
   die klant koos niet voor een ander. */
const KLANT_WEG = 'ingetrokken';

/* De scoringskans uit de eigen geschiedenis. Alleen offertes die de zaak
   ook echt heeft uitgebracht tellen mee: een aanvraag die de zaak zelf
   afwees, is geen verloren verkoop maar een niet-gevoerde. */
function scoringskans(alle) {
  const gewonnen = alle.filter(x => x.status === GEWONNEN);
  const verloren = alle.filter(x => x.status === KLANT_WEG && !x.gewist);
  const beslist = gewonnen.length + verloren.length;
  if (beslist < MIN_BESLIST) {
    return { percentage: null, beslist, minimum: MIN_BESLIST,
      reden: 'Er zijn ' + beslist + ' offertes afgerond en wij rekenen pas vanaf ' + MIN_BESLIST +
        '. Een scoringskans op minder is eerder een indruk dan een meting.' };
  }
  return { percentage: Math.round((gewonnen.length / beslist) * 100),
    beslist, gewonnen: gewonnen.length,
    grondslag: 'Uitgebrachte offertes die de klant heeft beslist. Aanvragen die u zelf afwees tellen niet mee: dat is geen verloren verkoop.' };
}

module.exports = { MIN_BESLIST, scoringskans };

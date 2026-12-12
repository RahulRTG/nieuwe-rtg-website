/* App-gids voor handel, de eigen zaakwebsite en merken met vestigingen. */
const G = require('./entry');
module.exports = {
  '/apps/handel.html': G('RTG Handel: inkoop tussen zaken -- een aanvraag uitzetten bij een heel soort bedrijf, offertes vergelijken, gunnen, laten leveren en betalen.',
    ['Zet een aanvraag uit bij een SOORT bedrijf en niet bij een adres; elke zaak van dat soort ziet hem, ook een die zich gisteren aanmeldde',
      'Vergelijk de offertes die binnenkomen en gun er een; daarmee ligt de prijs vast',
      'Volg dezelfde weg tot het eind: inplannen, leveren met bewijs, factureren, voldaan melden'],
    'Een leverancier ziet de prijs van zijn concurrent niet, en een factuur die afwijkt van het gegunde bedrag weigert: dat is dan een nieuwe afspraak en geen correctie.'),
  '/apps/zaakweb.html': G('Mijn RTG-website: de automatische bedrijfssite van uw zaak op naam.rtg -- in een keer gebouwd uit uw bedrijfsprofiel, daarna van u.',
    ['Druk op de knop en RTG bouwt de site uit uw profiel: naam, aanbod, foto\'s, reviews en contact',
      'De live blokken volgen uw bedrijfsprofiel vanzelf: past u de menukaart aan, dan staat hij op de site',
      'Zet de site online of offline, of bouw hem opnieuw op uit uw profiel -- dat laatste gooit uw eigen aanpassingen weg en zegt dat er ook bij'],
    'Berichten die bezoekers via het formulier sturen, landen als klus in uw werklijst, op de codenaam van het lid. Het adres leeft binnen het RTG-web (naam.rtg); een eigen extern domein bestaat hier bewust niet.'),
  '/apps/merken.html': G('Merken & vestigingen: een keten bundelen tot een hoofdontwerp waar elke vestiging haar eigen site uit krijgt.',
    ['Maak een merk en koppel er bestaande zaken aan als vestiging',
      'Zet een hoofdontwerp; zaakdata-blokken zijn live en vullen zich per vestiging met haar eigen kaart, foto\'s en openingstijden',
      'Rol het uit: elke vestiging krijgt het ontwerp en gaat online op haar eigen naam'],
    'Dit ligt bij het kantoor en niet bij de zaken: een zaak kan zich niet tot moederbedrijf van een andere zaak uitroepen. Een vestiging beheert haar eigen inhoud, maar de huisstijl komt van het merk en wordt bij elke bewaring opnieuw opgelegd.')
};

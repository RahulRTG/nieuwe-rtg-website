/* De kalenderindeling van de sociale lijn. Eén eigenaar voor dag-, week- en
   maandvakken en de bestaande horizon van vijf weken. */
'use strict';
/* De weekdagen, voor de vakken binnen deze week. Nederlandse namen, want dit is
   schermtaal; de sleutel blijft machineleesbaar. */
const WD = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];

/* De maandnamen, voor de vakken voorbij deze maand. Schermtaal, net als WD --
   en met opzet zonder jaartal: binnen vijf weken is "September" niet dubbelzinnig,
   en een jaartal in een vaklabel zou een getal zijn waar er geen hoort. */
const MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni',
  'juli', 'augustus', 'september', 'oktober', 'november', 'december'];

/* HOE VER DE LIJN VOORUIT KIJKT. Vijf weken: ver genoeg voor "over twee weken"
   en "over een maand", kort genoeg om geen archief te worden. Verander je dit
   getal, dan verandert wat een lid van zijn eigen leven ziet -- dat is een
   besluit en geen instelling. */
const HORIZON_DAGEN = 35;

/* Hoeveel maanden ligt deze datum voorbij de huidige? Op de maand gerekend en
   niet op dagen, want dat is wat het vak betekent. */
function maandAfstand(nu, datum) {
  return (Number(datum.slice(0, 4)) - Number(nu.slice(0, 4))) * 12 +
    (Number(datum.slice(5, 7)) - Number(nu.slice(5, 7)));
}

/* Op het middaguur rekenen, zodat een zomertijdgrens nooit een dag verschuift --
   dezelfde truc als in levensgraaf/hulp.js, en om dezelfde reden. */
const dagen = (van, tot) =>
  Math.round((new Date(tot + 'T12:00:00Z') - new Date(van + 'T12:00:00Z')) / 86400000);

/* Maandag als eerste dag van de week: dat is hoe een agenda hier leest. Geeft
   het aantal dagen tot en met zondag van de lopende week. */
function totZondag(dag) {
  const d = new Date(dag + 'T12:00:00Z').getUTCDay(); // 0 = zondag
  return d === 0 ? 0 : 7 - d;
}

  /* In welk vak valt deze datum? Geeft de sleutel en het label. Een datum in het
     verleden hoort hier niet te komen -- de aanroeper filtert die er al uit --
     en levert daarom null in plaats van een vak dat "gisteren" heet. */
  function vakVan(datum, nu) {
    const n = dagen(nu, datum);
    if (n < 0) return null;
    if (n === 0) return { sleutel: 'vandaag', label: 'Vandaag', rang: 0 };
    if (n === 1) return { sleutel: 'morgen', label: 'Morgen', rang: 1 };

    const rest = totZondag(nu);
    if (n <= rest) {
      const wd = new Date(datum + 'T12:00:00Z').getUTCDay();
      /* De dag bij naam, want zo staat hij in iemands hoofd: niet "over 3 dagen"
         maar "vrijdag". Dat is ook meteen het verschil met een afteller. */
      return { sleutel: 'wd' + wd, label: WD[wd].charAt(0).toUpperCase() + WD[wd].slice(1), rang: 2 + n };
    }
    if (n <= rest + 7) return { sleutel: 'volgendeweek', label: 'Volgende week', rang: 20 };

    /* Voorbij volgende week telt de MAAND, niet de kalendergrens alleen. Een
       datum in deze maand heet "Deze maand"; een datum daarna heet bij zijn
       naam, zolang hij binnen de horizon valt. Een formule en geen twee takken:
       de afstand in maanden bepaalt zowel de sleutel als de volgorde, dus een
       derde maand kan er nooit tussenuit vallen. */
    if (n <= HORIZON_DAGEN) {
      const m = maandAfstand(nu, datum);
      if (m === 0) return { sleutel: 'dezemaand', label: 'Deze maand', rang: 30 };
      const naam = MAANDEN[Number(datum.slice(5, 7)) - 1];
      return { sleutel: 'maand:' + datum.slice(0, 7),
        label: naam.charAt(0).toUpperCase() + naam.slice(1), rang: 30 + m };
    }
    return { sleutel: 'later', label: 'Later', rang: 40 };
  }


module.exports = { vakVan, WD };

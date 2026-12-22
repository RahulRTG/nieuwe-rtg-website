/* De drie dingen die de luchthaven van buiten haar eigen domein LEEST: de
   andere delen van een reis, de landregels en tot wanneer het paspoort van dit
   lid geldig is. Alleen deze drie, en alleen lezend; de rest van het domein
   krijgt de kern niet. `kern` is laat gebonden, want deze lagen worden later in
   de opbouw gezet dan de luchthaven. Ontbreekt er een, dan gooit de aanroep en
   zegt het antwoord dat we het niet weten. */
'use strict';

module.exports = kern => ({
  reisVan: key => kern().mijnReizen(key),
  reiswijzerVan: bestemming => kern().reiswijzer(bestemming),
  paspoortTotVan: key => kern().paspoortLevensloop.paspoortVervaldatumVan(key)
});

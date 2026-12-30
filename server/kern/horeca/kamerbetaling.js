/* Horeca OS: een rekening op een hotelkamer boeken.

   Dat kan alleen als daar een open gastrekening staat. Zo verdwijnt een rekening nooit
   in een kamer die leegstaat; dat merkt niemand tot de dagafsluiting. De folio-laag wordt
   na de betaalroute gemount, dus die geeft hem pas bij het betalen mee. */
'use strict';

function opDeKamer(folioBoek, r, { zaak, kamer, centen, door }) {
  if (!folioBoek) return { status: 409, error: 'De hotellaag staat niet aan; op de kamer boeken kan hier niet.' };
  return folioBoek(zaak, kamer, {
    soort: r.kanaal === 'roomservice' ? 'roomservice' : 'restaurant',
    omschrijving: (r.tafel || r.kanaal) + ' · rekening ' + r.id, centen, door, bron: r.id });
}

module.exports = { opDeKamer };

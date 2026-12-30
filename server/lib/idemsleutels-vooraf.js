/* WAT VOORAF IS AFGESPROKEN: aanbetaling tafel, kosten rit, kaartje annuleren.
   Geen ervan bewaart een antwoord: de stand op de rij en de vaste sleutel van de
   boeking in RTG Pay bepalen wat een tweede keer doet. */
'use strict';
const stand = (waarom) => ({ nietIdempotent: true, waarom });

const SLEUTELS = {
  'POST /api/reservering/betaal': stand('de reservering draagt haar betaling en RTG Pay een vaste sleutel per tafel; een tweede keer geeft de bestaande betaling'),
  'POST /api/supplier/reservering/aanbetaling/terug': stand('de reservering draagt haar teruggave en RTG Pay een vaste sleutel per tafel; een tweede keer boekt niets'),
  'POST /api/mob/ritkosten/betaal': stand('de rit draagt de stand van de kosten en RTG Pay een vaste sleutel per rit; een tweede keer geeft de bestaande betaling'),
  'POST /api/supplier/mob/ritkosten': stand('zet een vaste instelling op de zaak; dezelfde waarden geven dezelfde stand'),
  'POST /api/supplier/mob/ritkosten/vervalt': stand('de rit draagt de stand van de kosten en RTG Pay een vaste sleutel per rit; een tweede keer boekt niets')
};
module.exports = { SLEUTELS };

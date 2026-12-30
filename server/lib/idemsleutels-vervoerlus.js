/* RITTEN, TICKETS EN VRACHT: de schrijfroutes die een halve lus rond maken.
   Geen ervan bewaart een antwoord: de stand op de rij, of de vaste sleutel van de
   boeking in RTG Pay, bepaalt wat een tweede keer doet. */
'use strict';
const stand = (waarom) => ({ nietIdempotent: true, waarom });

const SLEUTELS = {
  'POST /api/mob/annuleer': stand('een geannuleerde rit geeft 409; het geld van een app-rit gaat met een vaste sleutel terug'),
  'POST /api/mob/betaal': stand('de rit draagt haar betaling en RTG Pay een vaste sleutel per rit; een tweede keer geeft de bestaande betaling'),
  'POST /api/supplier/mob/zegaf': stand('een rit die al is afgezegd geeft hetzelfde antwoord en geen tweede bericht'),
  'POST /api/supplier/mob/terugbetaal': stand('de rit draagt haar terugbetaling en RTG Pay een vaste sleutel per rit; een tweede keer boekt niets'),
  'POST /api/supplier/activiteit/annuleer': stand('een kaartje dat klaar is heeft een eindstand; nog eens drukken doet alleen wat open staat, met een vaste sleutel per terugbetaling'),
  'POST /api/vracht/mijn': { leest: true },
  'POST /api/vracht/koppel': stand('de zending heeft een ontvanger; nog eens koppelen verandert niets'),
  'POST /api/vracht/los': stand('wie losgekoppeld is vindt de zending niet meer bij zich'),
  'POST /api/vracht/weiger': stand('een geweigerde zending blijft geweigerd en belt de zaak niet nog eens'),
  'POST /api/vracht/schade': stand('dezelfde melding staat er al en komt er geen tweede keer bij'),
  'POST /api/supplier/vracht/antwoord': { zelfdeVerzoek: true },
  'POST /api/supplier/mob/rekening': { leest: true },
  'POST /api/supplier/mob/rekening/factuur': stand('elke rit draagt haar factuur; een tweede keer vindt geen open ritten en geeft 409')
};
module.exports = { SLEUTELS };

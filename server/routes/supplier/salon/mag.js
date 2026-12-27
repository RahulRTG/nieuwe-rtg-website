/* MAG DEZE ZAAK NU OP DE SALON PUBLICEREN? Een vraag zonder HTTP, op een plek: null als
   het mag, anders de reden met een statuscode. Wie hem stelt:
   - de Salon-routes van de zaak (../salon.js) en de marketingbalie (../marketing-salon.js);
   - de PR-kamer bij het inplannen (../prplus.js) en de klok die de geplande post later
     plaatst (../prplus-klok.js).

   De klok is waarom hier ook de partnerstand staat. Een geschorste of beëindigde zaak
   komt nergens meer binnen, maar wat zij had ingepland stond nog klaar: tot 22 december
   2026 ging dat gewoon de deur uit, met een melding aan al haar volgers. En een zaak die
   haar Salon-marketing uitzet, bedoelt ook de post van morgen. */
'use strict';
const { stilgezet } = require('../../../kern/partnerstand');

module.exports = ({ zaakFunctieAan, salonZaak }) => function mag(zaak) {
  if (stilgezet(zaak)) return { error: 'Deze zaak is door RTG stilgezet en publiceert nu niets op De Salon.', status: 403 };
  if (!zaakFunctieAan(zaak, 'salon')) return { error: 'Salon-marketing staat uit in uw boardroom. Zet het aan om te publiceren.', status: 409 };
  if (!salonZaak.salonProfielCompleet(zaak)) return { error: 'Vul eerst uw Salon-profiel in (een bio en een profielfoto). De Salon is de plek voor uw marketing, producten en folders.', status: 409 };
  return null;
};

/* DE VERKOOPAFSPRAAK EN DE COMMISSIE -- wat is hier "hetzelfde verzoek"?

   Deze routes leggen een stand vast (akkoord, btw-behandeling, besluit) en verplaatsen
   geen geld; dat doet de ronde. Een dubbeltik is dus een herhaling, en de kern laat bij
   dezelfde invoer ook zelf dezelfde stand staan. */
'use strict';
const SLEUTELS = {
  'POST /api/supplier/verkoopafspraak': { leest: true },
  'POST /api/supplier/verkoopafspraak/aanvaard': { zelfdeVerzoek: true },          // versie, land en akkoord in de body
  'POST /api/supplier/verkoopafspraak/factuurgegevens': { zelfdeVerzoek: true },   // de hele stand in de body
  'POST /api/office/commissie': { leest: true },
  'POST /api/office/commissie/btw': { zelfdeVerzoek: true },
  'POST /api/office/commissie/besluit': { zelfdeVerzoek: true }
};
module.exports = { SLEUTELS };

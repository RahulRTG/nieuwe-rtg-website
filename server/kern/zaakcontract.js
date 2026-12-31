/* Het zaakcontract: wat er nog mee kan. Een voorstel van een zaak aan een lid of
   aan een medewerker, dat op handtekeningen wacht, kent vier eindes: getekend,
   geweigerd door de ontvanger, ingetrokken door de zaak, of verlopen.

   VERLOPEN WORDT BIJ HET LEZEN GEREKEND en niet weggeschreven door een klok: een
   contract dat dertig dagen niet door beide partijen is getekend, is geen voorstel
   meer. Contracten van voor deze regel dragen geen `verloopt` en verlopen niet
   vanzelf; de zaak kan ze intrekken. */
'use strict';
const klok = require('../lib/klok');

const TERMIJN_DAGEN = 30;
const REDEN = { getekend: 'Dit contract is al getekend.', geweigerd: 'Dit contract is geweigerd.',
  ingetrokken: 'Dit contract is ingetrokken door de zaak.', verlopen: 'Dit contract is verlopen. Vraag de zaak om een nieuw contract.' };

const vervaldag = () => new Date(klok.nu() + TERMIJN_DAGEN * 86400000).toISOString();
const standVan = (c) => c.status === 'wacht' && c.verloopt && Date.parse(c.verloopt) < klok.nu() ? 'verlopen' : c.status;
/* Mag er nog iets mee? null = ja, anders het antwoord aan de vrager. */
function dicht(c) {
  const s = standVan(c);
  return s === 'wacht' ? null : { status: 409, error: REDEN[s] || 'Dit contract is afgesloten.' };
}
function sluit(c, stand, door, reden) {
  const nee = dicht(c);
  if (nee) return nee;
  c.status = stand;
  c.gesloten = { door, at: klok.datum().toISOString(), ...(reden ? { reden } : {}) };
  return { ok: true };
}

module.exports = { standVan, dicht, sluit, vervaldag, TERMIJN_DAGEN };

/* Leesbeeld van de herstelceremonie (EIGENAAR.md par. 5).
   Deze module kent geen opslag, quorumcontrole of schrijfweg. Alleen de
   benoemde statusvelden mogen naar het scherm; verifier, venster en eventuele
   interne logvelden niet. Ook de logregels zijn nieuwe objecten: een lezer
   krijgt nooit een schrijfbare verwijzing naar het hersteljournaal. */
'use strict';

module.exports = (s, wachttijdMs) => ({
  ingericht: !!s.verifier,
  ingerichtOp: s.ingerichtOp || null,
  lopend: s.lopend ? { klaarOp: s.lopend.klaarOp, gestartOp: s.lopend.gestartOp } : null,
  wachttijdDagen: Math.round(wachttijdMs / 86400000),
  log: (s.log || []).slice(0, 10).map(r => ({ code: r.code, at: r.at, ...(r.aantal > 1 ? { aantal: r.aantal } : {}) }))
});

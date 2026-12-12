/* Migratie van onveilige oude vrachtvolgcoden. Oude toegang wordt
   ingetrokken en het kale geheim verwijderd binnen de bestaande transactie. */
'use strict';
module.exports = ({ rijen, nu, bearer, DOEL, SCOPE, GELDIG_MS, MAX_GEBRUIK }) => {
  function migreerLegacy(kaart) {
    let aantal = 0;
    for (const z of rijen(kaart)) {
      if (!z || !Object.prototype.hasOwnProperty.call(z, 'volgcode')) continue;
      const oud = String(z.volgcode || '').trim();
      if (!z.volg_toegang && oud) {
        const begin = Number.isFinite(Date.parse(z.gemaakt)) ? z.gemaakt : nu();
        z.volg_toegang = {
          code_hash: bearer.hash(oud), issuer: 'legacy-migratie', doel: DOEL,
          scope: [...SCOPE], onderwerp: { soort: 'vrachtzending', id: z.id, zaak: null },
          issued_at: begin, expires_at: new Date(Date.parse(begin) + GELDIG_MS).toISOString(),
          max_gebruik: MAX_GEBRUIK, gebruik: 0, laatst_gebruikt_at: null,
          ingetrokken_at: nu(), ingetrokken_door: 'legacy-migratie',
          intrekreden: 'oude 32-bit volgcode vereist rotatie', rotatie: 1
        };
      }
      delete z.volgcode;
      aantal++;
    }
    return aantal;
  }

  return { migreerLegacy };
};

/* Migratie van oude reisuitnodigingen binnen de bestaande transactie.
   Oude querygeheimen worden gehasht én ingetrokken; alleen rotatie heropent ze. */
'use strict';
module.exports = ({ nu, bearer, DAGEN_GELDIG, DOEL, SCOPE }) => {
  function migreerLegacy(bron) {
    for (const u of Object.values(bron || {})) {
      if (!u || u.toegang || !u.code) continue;
      const issued = Number.isFinite(Date.parse(u.at)) ? u.at : nu();
      const eind = /^\d{4}-\d{2}-\d{2}$/.test(String(u.geldigTot || ''))
        ? u.geldigTot + 'T23:59:59.999Z'
        : new Date(Date.parse(issued) + DAGEN_GELDIG * 86400000).toISOString();
      u.toegang = {
        code_hash: bearer.hash(u.code), issuer: u.doorWie || u.door || 'legacy',
        doel: DOEL, scope: [...SCOPE], onderwerp: { soort: 'reisuitnodiging', id: u.id },
        issued_at: issued, expires_at: eind, max_gebruik: 1,
        gebruik: u.opgeeist ? 1 : 0, laatst_gebruikt_at: u.opgeeist && u.opgeeist.at || null,
        /* Ook een cryptografisch sterke legacy-code stond in een query-URL en
           kan dus in browser-, proxy- of maillogs zijn beland. Hashen maakt zo'n
           reeds gelekt geheim niet opnieuw veilig: alleen bewuste rotatie wel. */
        ingetrokken_at: nu(), ingetrokken_door: 'legacy-migratie',
        intrekreden: u.ingetrokken ? 'oude uitnodiging was ingetrokken'
          : 'legacy querycredential vereist rotatie', rotatie: 1
      };
      delete u.code;
      delete u.geldigTot;
      delete u.ingetrokken;
    }
  }

  return { migreerLegacy };
};

/* DE KOPER MELDT DAT HIJ VOLDAAN HEEFT.

   Dat is een opgave en geen betaling: alleen de verkoper weet of het geld binnen is
   (./afboeken.js). De factuur krijgt er daarom het moment bij, `koperVoldaanOp`, en
   blijft openstaan tot de verkoper hem afboekt. Zo spreken twee schermen elkaar niet
   tegen: de handelsketen zegt "voldaan", de factuur "open, de koper meldt voldaan op".

   Alleen de koper van deze factuur kan het melden, en de eerste keer telt. Zegt de
   verkoper "Toch niet betaald", dan vervalt de melding: hij keek, en het geld is er niet. */
'use strict';
const klok = require('../../lib/klok');

module.exports = ({ vind, factuurSave, sseToSupplier }) => ({
  koperMeldtVoldaan(id, koperCode) {
    const f = vind(String(id || ''));
    if (!f || f.documentSoort === 'creditnota' || f.koperVoldaanOp) return false;
    if (!koperCode || !f.koper || f.koper.supplierCode !== koperCode) return false;
    f.koperVoldaanOp = klok.datum().toISOString();
    factuurSave();
    if (sseToSupplier) for (const code of [f.verkoper.code, koperCode]) if (code) sseToSupplier(code, 'sync', { scope: 'facturen' });
    return true;
  }
});

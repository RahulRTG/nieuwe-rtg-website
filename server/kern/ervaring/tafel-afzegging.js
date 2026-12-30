/* Een gast zegt zijn eigen tafel af (deelmodule van ./tafels.js). De zaak die afzegt: ./tafel-einde.js. */
'use strict';
const beleid = require('../reservering/beleid');

module.exports = ({ save, notifySupplier, sseToSupplier, vindEigen }) => {
  return function annuleerReservering(key, rid) {
    const r = vindEigen(key, rid);
    if (!r) return { status: 404, error: 'Reservering niet gevonden.' };
    if (!['aangevraagd', 'tegenvoorstel', 'bevestigd'].includes(r.status)) return { status: 409, error: 'Deze reservering is al ' + r.status + '.' };
    // per-direct oversloeg de bedenktijd: annuleren kost de kleine straf (de rest gratis)
    const boeteCenten = r.status === 'tegenvoorstel' ? 0 : beleid.annuleerBoeteCenten(r);   // een andere tijd niet aannemen is gratis
    r.status = 'geannuleerd';
    if (boeteCenten) r.annuleerBoeteCenten = boeteCenten;
    save();
    notifySupplier(r.supplierCode, { icon: 'table', title: 'Reservering geannuleerd', body: r.customerCodename + ': ' + r.datum + ' ' + r.tijd + ', ' + r.personen + 'p' });
    sseToSupplier(r.supplierCode, 'sync', { scope: 'reserveringen' });
    return { ok: true, reservering: r, boeteCenten };
  };
};

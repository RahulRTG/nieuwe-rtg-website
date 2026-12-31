/* Een gast zegt zijn eigen tafel af (deelmodule van ./tafels.js). De zaak die afzegt: ./tafel-einde.js. */
'use strict';
const beleid = require('../reservering/beleid');

module.exports = ({ save, notifySupplier, sseToSupplier, vindEigen, naAfzegging }) => {
  return function annuleerReservering(key, rid) {
    const r = vindEigen(key, rid);
    if (!r) return { status: 404, error: 'Reservering niet gevonden.' };
    if (!['wacht-op-betaling', 'aangevraagd', 'tegenvoorstel', 'bevestigd'].includes(r.status)) return { status: 409, error: 'Deze reservering is al ' + r.status + '.' };
    // per-direct oversloeg de bedenktijd: annuleren kost de kleine straf (de rest gratis)
    const stond = r.status, geld = naAfzegging ? naAfzegging(r) : null;   // vooraf betaald: terug, of voor de zaak
    const boeteCenten = geld || ['tegenvoorstel', 'wacht-op-betaling'].includes(stond) ? 0 : beleid.annuleerBoeteCenten(r);   // een andere tijd niet aannemen is gratis
    r.status = 'geannuleerd';
    if (boeteCenten) r.annuleerBoeteCenten = boeteCenten;
    save();
    if (stond === 'wacht-op-betaling') return { ok: true, reservering: r, boeteCenten };   // de zaak zag hem nog niet
    notifySupplier(r.supplierCode, { icon: 'table', title: 'Reservering geannuleerd', body: r.customerCodename + ': ' + r.datum + ' ' + r.tijd + ', ' + r.personen + 'p' + (geld === 'behouden' ? '. Te laat: de aanbetaling is voor u' : '') });
    sseToSupplier(r.supplierCode, 'sync', { scope: 'reserveringen' });
    return { ok: true, reservering: r, boeteCenten };
  };
};

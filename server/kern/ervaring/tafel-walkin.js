/* Ervaring-deel "tafel-walkin": een gast zonder reservering aan een vrije tafel. */
'use strict';
const { zaakbeeld } = require('../reservering/zaakbeeld');
const tijdzone = require('../tijdzone');

module.exports = ({ save, sseToSupplier, id, nu, vandaag, zetVooraan }, { tafelVan }) => {
  function walkIn(supplier, tafelNaam, personenIn, actorName) {
    const t = tafelVan(supplier, tafelNaam);
    if (!t) return { status: 404, error: 'Deze tafel bestaat niet.' };
    if (t.status !== 'vrij') return { status: 409, error: 'Tafel ' + t.name + ' is niet vrij (' + t.status + ').' };
    const personen = Math.min(20, Math.max(1, parseInt(personenIn, 10) || 2));
    t.status = 'bezet';
    const r = {
      id: id(), supplierCode: supplier.code, supplierName: supplier.name,
      customerKey: null, customerCodename: 'Walk-in', tier: null,
      datum: vandaag(), tijd: tijdzone.hhmmIn(undefined, tijdzone.zaakZoneOfHuis(supplier)), personen,
      notitie: actorName ? 'ontvangen door ' + actorName : '',
      status: 'aangekomen', tafel: t.name, walkIn: true, at: nu()
    };
    zetVooraan(r);
    save();
    sseToSupplier(supplier.code, 'sync', { scope: 'reserveringen' });
    return { ok: true, reservering: zaakbeeld(r) };
  }
  return walkIn;
};

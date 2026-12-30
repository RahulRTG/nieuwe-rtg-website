/* Ervaring-deel "tafel-walkin": een gast zonder reservering aan een vrije tafel. */
'use strict';
const { zaakbeeld } = require('../reservering/zaakbeeld');
const tijdzone = require('../tijdzone');
const hoogstens = require('../../db/hoogstens');

module.exports = ({ db, save, sseToSupplier, id, nu, vandaag, zetVooraan }, { tafelVan }) => {
  function walkIn(supplier, tafelNaam, personenIn, actorName) {
    const t = tafelVan(supplier, tafelNaam);
    if (!t) return { status: 404, error: 'Deze tafel bestaat niet.' };
    if (t.status !== 'vrij') return { status: 409, error: 'Tafel ' + t.name + ' is niet vrij (' + t.status + ').' };
    const personen = Math.min(20, Math.max(1, parseInt(personenIn, 10) || 2));
    /* De tafel is vrij: wie hier nog als aangekomen staat, is al weg (de kassa gaf de tafel vrij en liet de rij staan). */
    const zitHier = x => x.status === 'aangekomen' && x.tafel === t.name && x.supplierCode === supplier.code;
    const alWeg = new Set((db.data.reserveringen || []).filter(zitHier).map(x => x.id));
    t.status = 'bezet';
    const r = {
      id: id(), supplierCode: supplier.code, supplierName: supplier.name,
      customerKey: null, customerCodename: 'Walk-in', tier: null,
      datum: vandaag(), tijd: tijdzone.hhmmIn(undefined, tijdzone.zaakZoneOfHuis(supplier)), personen,
      notitie: actorName ? 'ontvangen door ' + actorName : '',
      status: 'aangekomen', tafel: t.name, walkIn: true, at: nu()
    };
    zetVooraan(r);
    // twee medewerkers die dezelfde vrije tafel tegelijk geven: een van beide, ook als hier eerder al gasten zaten
    hoogstens('reserveringen', x => zitHier(x) && !alWeg.has(x.id), 1);
    save();
    sseToSupplier(supplier.code, 'sync', { scope: 'reserveringen' });
    return { ok: true, reservering: zaakbeeld(r) };
  }
  return walkIn;
};

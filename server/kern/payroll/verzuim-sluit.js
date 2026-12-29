/* Payroll OS (deelmodule van ./verzuim.js): het einde van een ziekmelding. */
'use strict';

module.exports = ({ rijVan, isDatum, SOORTEN, save, tijd }) => {
  /* BETER MELDEN. Een ziekmelding komt binnen zonder einddatum, en er was geen
     enkele weg om er een op te zetten: wie een keer ziek was gemeld, bleef dat
     voor de loonrun elke volgende maand, met doorbetaling in plaats van loon.
     `tot` is de LAATSTE ziektedag. Alleen een open medische melding sluit
     hier; verlof heeft zijn einddatum al. */
  function sluit(code, staffId, tot, door) {
    if (!isDatum(tot)) return { status: 400, error: 'tot is geen datum (JJJJ-MM-DD).' };
    if (!door) return { status: 400, error: 'Noteer wie de melding afsluit.' };
    const m = rijVan(code, staffId).slice().reverse()
      .find(x => !x.tot && SOORTEN[x.soort] && SOORTEN[x.soort].medisch);
    if (!m) return { status: 404, error: 'Er loopt geen ziekmelding om af te sluiten.' };
    if (tot < m.van) return { status: 400, error: 'De laatste ziektedag ligt voor het begin van de melding.' };
    m.tot = tot; m.hersteldDoor = door; m.hersteldOp = tijd();
    save();
    return { ok: true, melding: { van: m.van, tot: m.tot, soort: m.soort } };
  }
  return { sluit };
};

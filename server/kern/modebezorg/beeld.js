/* Modebezorg (deelmodule): wat de winkel en het lid van een bezorging zien. Hier wordt
   niets bewaard. De winkel ziet de codenaam en nooit de lidsleutel. */
'use strict';

module.exports = ({ etaMinutes, haversine }) => {
  function winkelBeeld(b) {
    return {
      ref: b.ref, codenaam: b.codenaam, items: b.items, waarde: b.waarde, kosten: b.kosten,
      adres: b.adres, idVereist: b.idVereist, idOk: b.idOk, status: b.status,
      betaald: !!b.betaling, koerier: b.koerier ? b.koerier.naam : null, foto: b.foto ? true : false, at: b.at, stappen: b.stappen,
      retourReden: b.retourReden || null
    };
  }
  function klantBeeld(b) {
    const eta = (b.gps && b.loc) ? etaMinutes(haversine(b.gps, b.loc), 'driving') : null;
    return {
      ref: b.ref, supplierCode: b.supplierCode, supplierName: b.supplierName, items: b.items, waarde: b.waarde, kosten: b.kosten,
      status: b.status, idVereist: b.idVereist, betaald: !!b.betaling, terugbetaald: b.terugbetaald || null,
      koerier: b.koerier ? b.koerier.naam : null, gps: b.gps || null, etaMin: eta, at: b.at
    };
  }

  return { winkelBeeld, klantBeeld };
};

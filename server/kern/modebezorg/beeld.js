/* Modebezorg (deelmodule): wat de winkel en het lid van een bezorging zien. Hier wordt
   niets bewaard. De winkel ziet de codenaam en nooit de lidsleutel. */
'use strict';

const LABEL = { 'wacht-op-betaling': 'Nog niet betaald', aangevraagd: 'Wacht op de winkel', klaargezet: 'Staat klaar', onderweg: 'Onderweg', afgeleverd: 'Geleverd', retour: 'Terug naar de winkel', geannuleerd: 'Geannuleerd' };

module.exports = ({ etaMinutes, haversine }) => {
  function winkelBeeld(b) {
    return {
      ref: b.ref, codenaam: b.codenaam, items: b.items, waarde: b.waarde, kosten: b.kosten,
      adres: b.adres, idVereist: b.idVereist, idOk: b.idOk, status: b.status,
      betaald: !!b.betaling, koerier: b.koerier ? b.koerier.naam : null, foto: b.foto ? true : false, at: b.at, stappen: b.stappen,
      retourReden: b.retourReden || null, wijze: b.wijze || 'koerier', zending: b.zending || null, nietOntvangen: b.nietOntvangen || null, online: !!b.online
    };
  }
  function klantBeeld(b) {
    const eta = (b.gps && b.loc) ? etaMinutes(haversine(b.gps, b.loc), 'driving') : null;
    return {
      ref: b.ref, supplierCode: b.supplierCode, supplierName: b.supplierName, items: b.items, waarde: b.waarde, kosten: b.kosten,
      status: b.status, idVereist: b.idVereist, betaald: !!b.betaling, terugbetaald: b.terugbetaald || null,
      koerier: b.koerier ? b.koerier.naam : null, gps: b.gps || null, etaMin: eta, at: b.at,
      wijze: b.wijze || 'koerier', zending: b.zending || null, nietOntvangen: b.nietOntvangen || null, statusLabel: LABEL[b.status] || b.status, reden: b.reden || b.retourReden || null,
      kanBetalen: b.status === 'wacht-op-betaling', kanAnnuleren: ['wacht-op-betaling', 'aangevraagd', 'klaargezet'].includes(b.status)
    };
  }

  return { winkelBeeld, klantBeeld };
};

'use strict';
const { NA, GROND, RETOURSTAND } = require('./retourlijst');

/* Wat een scherm te zien krijgt. `besluit` gaat mee inclusief `uitgevoerd:
   false` -- een klaargezet bedrag dat eruitziet als een betaald bedrag is
   precies het soort stilte dat deze laag hoort te vermijden. */
function publiek(r) {
  return {
    id: r.id, titel: r.titel, verkoper: r.verkoper, verkoperNaam: r.verkoperNaam,
    bron: r.bron, orderRef: r.orderRef, orderGecontroleerd: !!r.orderGecontroleerd,
    /* Niet de codenaam zelf naar buiten -- alleen of een teruggave uitvoerbaar
       is. Een codenaam op een verkopersscherm is een gegeven dat daar niets
       toevoegt. */
    uitbetaalbaar: !!r.codenaam,
    orderKenmerk: r.orderKenmerk || null, aantal: r.aantal || null, voorraadGeboekt: !!r.voorraadGeboekt,
    grond: r.grond, grondLabel: (GROND.get(r.grond) || {}).label || r.grond,
    toelichting: r.toelichting,
    stand: r.stand, standLabel: (RETOURSTAND.get(r.stand) || {}).label || r.stand,
    volgende: (NA[r.stand] || []).map(id => ({ id, label: (RETOURSTAND.get(id) || {}).label, door: (RETOURSTAND.get(id) || {}).door })),
    staat: r.staat, voorraadKan: r.voorraadKan == null ? null : !!r.voorraadKan,
    centen: r.centen, btw: r.btw, btwOnbekend: r.btwOnbekend,
    uitkomst: r.uitkomst, besluit: r.besluit,
    at: r.at, bij: r.bij, stappen: r.stappen
  };
}

module.exports = publiek;

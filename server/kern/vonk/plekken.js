/* Vonk (deelmodule): waar twee mensen elkaar ontmoeten, en welke zaken daarvoor open staan. */
'use strict';
const H = require('./halfweg');
const V = require('./vak');
const ConnectionPartner = require('../connection-partner');

module.exports = ({ haversine, etaMinutes, zaken, reserveringen }) => ({
  /* De drie plekken rond het midden. De aardrijkskunde blijft hier -- halfweg
     rekent niet zelf aan afstanden maar krijgt ze aangeleverd. */
  optiesVoor: (pa, pb, planning) => {
    const P = V.paar(pa, pb);   // middens van de vakken (N21)
    if (!P) return null;
    return H.drieOpties({ ...P, suppliers: zaken(),
      afstandM: (p, l) => haversine({ lat: p.lat, lng: p.lng }, { lat: l.lat, lng: l.lng }),
      reisMin: m => etaMinutes(m, 'driving'), date: planning && planning.date,
      time: planning && planning.time, bookings: reserveringen() });
  },
  partnerEligible: (supplierCode, context) => {
    const s = Object.values(zaken() || {}).find(x => x.code === supplierCode);
    return !!(s && ConnectionPartner.eligible(s, 'vonk', { ...context,
      bookings: reserveringen(), activeBookings: ConnectionPartner.activeBookings(
        reserveringen(), s.code, context && context.date, context && context.time) }).ok);
  }
});

/* Leesadvies bij lange werkdagen, uitsluitend voor het gekoppelde lid.
   Het advies verandert geen rooster en neemt geen werkbesluit. */
'use strict';
const klok = require('../../lib/klok');
const tijdzone = require('../tijdzone');
module.exports = ({ db, klokVan, zorgVan }) => {
  /* Rahuls advies: kijkt (alleen lezend) naar de agenda van het gekoppelde
     lid, de geklokte uren en het zorgprofiel. Geeft hooguit een zin terug;
     null betekent: niets aan de hand, geen gepush. Nooit blokkerend. */
  function werkAdvies({ code, staffId, lidKey, d }) {
    const nu = d || klok.datum();
    const redenen = [];
    if (code != null && staffId != null && klokVan) {
      try {
        const k = klokVan(code, Number(staffId));
        if (k.vandaagUren >= 10) redenen.push('je hebt vandaag al ' + k.vandaagUren + ' uur geklokt');
        else if (k.weekUren >= 44) redenen.push('je zit deze week al op ' + k.weekUren + ' uur');
      } catch (e) {}
    }
    if (lidKey) {
      const dag = tijdzone.datumIn(nu);
      const items = (db.data.agendas || {})['lid:' + lidKey] || [];
      const vrij = !items.some(i => !i.gedaan && String(i.datum) === dag);
      const L = (db.data.live || {})[lidKey];
      if (vrij && !(L && L.active) && redenen.length) redenen.push('je agenda is vandaag leeg');
      try {
        const z = zorgVan && zorgVan(lidKey);
        if (z && z.medisch && redenen.length) redenen.push('en met wat er in je zorgprofiel staat is rust extra waardevol');
      } catch (e) {}
    }
    if (!redenen.length) return null;
    return { tekst: 'Rahul denkt met je mee: ' + redenen.join(', ') + '. Misschien is iets anders doen nu beter; jij beslist, dit is alleen een advies.' };
  }

  return { werkAdvies };
};

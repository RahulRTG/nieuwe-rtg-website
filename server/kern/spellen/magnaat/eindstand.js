/* Magnaat-eindstand op nettovermogen. Eigen aandeel telt eenmaal;
   open schuld gaat van het vermogen af, banen en reputatie bepalen geen winnaar. */
'use strict';
const { waarde } = require('./stap');
const { uitCenten, euroTonen, zorgEenheid } = require('./centen');
module.exports = ({ codenaamVan, rond, eigenDeel, belangwaarde }) => {
  function eindstand(potje) {
    const st = potje.staat;
    zorgEenheid(st);
    return potje.spelers.map(h => {
      const rij = st.vestigingen[h] || [];
      /* ALLEEN JE EIGEN DEEL, want een deelneming verplaatst waarde (./aandeel.js).
         Zou een eigenaar de hele waarde meetellen en de aandeelhouder ook zijn
         deel, dan staat dezelfde euro bij twee mensen op de eindstand en klopt
         de optelsom van de partij niet meer. */
      const ondernemingswaarde = rij.reduce((n, v) => n + waarde(v) * eigenDeel(st, v.id), 0)
        + belangwaarde(st, h);
      /* SCHULD GAAT ERAF, en dat is geen boekhoudkundige nettigheid maar een
         gat dat de geldpomp-keuring vond. Zonder deze regel telt geleend geld
         als vermogen: drie spelers die samen negen ton opnemen zetten negen ton
         op de eindstand, en op de laatste speeldag lenen is dan de goedkoopste
         manier om te winnen. Wat je van de bank hebt, is niet van jou. */
      const schuld = (st.leningen || [])
        .filter(l => l.speler === h && l.status === 'loopt')
        .reduce((n, l) => n + uitCenten(l.restant), 0);
      const banen = rij.reduce((n, v) => n + v.personeel, 0);
      const reputatie = rij.length ? Math.round(rij.reduce((n, v) => n + v.reputatie, 0) / rij.length) : 0;
      const omzet = rij.reduce((n, v) => n + (v.omzetTotaal || 0), 0);
      return {
        codenaam: codenaamVan(h),
        geld: euroTonen(st.geld[h]), waarde: rond(ondernemingswaarde), schuld: rond(schuld),
        vermogen: rond(uitCenten(st.geld[h]) + ondernemingswaarde - schuld),
        vestigingen: rij.length, banen, reputatie, omzet: rond(omzet)
      };
    }).sort((a, b) => b.vermogen - a.vermogen);
  }

  return { eindstand };
};

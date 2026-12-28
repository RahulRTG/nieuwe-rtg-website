/* Voorstellen voor energiegebruik, met hun grens en terugvalstand. De
   registratie van een opdracht en de menselijke controles blijven elders. */
'use strict';
const { magAutomatisch } = require('./ainiveau');
module.exports = ({ beeld, DIM_MIN, RESERVE_PCT }) => {
  /* De maatregelen die het systeem KENT. Elke maatregel draagt zijn effect,
     zijn grens en zijn terugvalstand -- dat laatste is het veld dat er in de
     praktijk altijd ontbreekt en dat het verschil maakt tussen een tijdelijke
     ingreep en een sluipende nieuwe normaal. */
  const MAATREGELEN = { __proto__: null,
    'laden-uitstellen': { effect: 'gemeentelijke voertuigen laden twee uur later', winstKw: 60, terug: 'laden hervat automatisch', soorten: ['laadpaal'] },
    'verlichting-dimmen': { effect: 'niet-kritieke verlichting naar ' + DIM_MIN + '%', winstKw: 25, terug: 'verlichting terug naar het normale regime', soorten: ['lantaarn'] },
    'batterij-inzetten': { effect: 'gebouwbatterijen leveren tijdens de piek', winstKw: 120, terug: 'batterijen laden weer bij buiten de piek', soorten: [] },
    'bedrijven-waarschuwen': { effect: 'bedrijven krijgen bericht over verwachte netdrukte', winstKw: 0, terug: 'geen; dit is alleen een bericht', soorten: [] }
  };

  /* Het advies. Kijkt naar de bezetting per gebied en stelt maatregelen voor,
     op volgorde van hoe weinig ze kosten. Geen enkele wordt uitgevoerd; dat is
     niveau 2 uit ainiveau.js en dat staat er ook bij. */
  function energieAdvies() {
    const b = beeld();
    const voorstellen = [];
    for (const g of b.gebieden) {
      if (g.bezetPct < 70) continue;
      const zwaar = g.bezetPct >= (100 - RESERVE_PCT);
      for (const [naam, m] of Object.entries(MAATREGELEN)) {
        if (!zwaar && m.winstKw > 60) continue;   // zware middelen alleen bij echte drukte
        voorstellen.push({ gebied: g.gebied, gebiedNaam: g.gebiedNaam, maatregel: naam,
          effect: m.effect, winstKw: m.winstKw, terugvalstand: m.terug,
          waarom: g.gebiedNaam + ' zit op ' + g.bezetPct + '% van zijn capaciteit' });
      }
    }
    return { status: 200, aantal: voorstellen.length, voorstellen,
      maatregelen: MAATREGELEN, niveau: magAutomatisch('energie-advies'),
      let_op: voorstellen.length ? 'Voorstellen. Een mens zet ze door, en dan nog vraagt dit systeem het alleen -- het schakelt niet.'
        : 'Het net heeft ruimte; er is niets voor te stellen.' };
  }

  return { MAATREGELEN, energieAdvies };
};

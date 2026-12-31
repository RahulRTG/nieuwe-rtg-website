/* Het leesbeeld, niet de gezondheidsregistratie. De gezinsdeur en
   toestemmingsmotor blijven bij de route; hier geen bak(), save of mutatie.
   Alleen de bestaande benoemde velden worden voor het toegelaten gezin
   ontsleuteld. Gasten krijgen geen kaart in dit overzicht. */
'use strict';

const { zelfstandig } = require('../../lib/leeftijd');

module.exports = ({ s, kijk, decS, vandaag, toestemming }) => {
  const laatste = (arr, veld) => { for (let i = arr.length - 1; i >= 0; i--) if (arr[i][veld] != null) return arr[i]; return null; };
  const personen = Object.entries(s.g.profielen)
    // een kaart van iemand van 18 of ouder ziet alleen hijzelf (../gezinachttien.js)
    .filter(([pid, p]) => p.rol !== 'gast' && (pid === s.p.id || !zelfstandig(p)))
    .map(([pid, p]) => {
      const h = kijk(s.g, pid);
      const medicijnen = h.medicijnen.map(m => ({
        id: m.id, naam: decS(m.naam), dosis: decS(m.dosis) || '', tijd: m.tijd || '',
        gegevenVandaag: !!(m.gegeven && m.gegeven.datum === vandaag)
      }));
      const afspraken = h.afspraken
        .map(a => ({ id: a.id, wat: decS(a.wat), datum: a.datum, tijd: a.tijd || '', waar: decS(a.waar) || '', voorbij: a.datum < vandaag,
          dagenTot: Math.round((new Date(a.datum + 'T12:00') - new Date(vandaag + 'T12:00')) / 86400000) }))
        .sort((a, b) => (a.datum + (a.tijd || '99:99')).localeCompare(b.datum + (b.tijd || '99:99')));
      const metingen = h.metingen.map(m => ({ id: m.id, datum: m.datum, gewicht: m.gewicht, lengte: m.lengte }));
      const laatsteGewicht = laatste(metingen, 'gewicht');
      const laatsteLengte = laatste(metingen, 'lengte');
      return {
        pid, naam: p.naam, avatar: p.avatar, kleur: p.kleur,
        medicijnen, teGeven: medicijnen.filter(m => !m.gegevenVandaag).length,
        afspraken, volgende: afspraken.find(a => !a.voorbij) || null,
        metingen,
        laatsteGewicht: laatsteGewicht ? { datum: laatsteGewicht.datum, gewicht: laatsteGewicht.gewicht } : null,
        laatsteLengte: laatsteLengte ? { datum: laatsteLengte.datum, lengte: laatsteLengte.lengte } : null
      };
    });
  // de allergiekaart komt uit het zorgprofiel (oppasinfo), gedeeld voor het gezin
  const o = s.g.oppasinfo || {};
  const allergie = decS(o.allergie) || '';
  return { personen, allergie, mijnId: s.p.id, magZorgprofiel: ['beheerder', 'ouder'].includes(s.p.rol),
    toestemming };
};

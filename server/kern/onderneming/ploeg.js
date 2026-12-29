/* DE PLOEG VAN VANDAAG: hoeveel mensen staan er ingepland en hoeveel vallen er uit.

   ALLEEN EEN VASTGESTELD ROOSTER TELT. Zonder vastgesteld rooster toont
   kern/personeel.js een standaardpatroon, zodat het weekscherm niet leeg is.
   Dat patroon is geen planning: niemand heeft het besloten. "12 van 14" daarop
   zou een verzinsel zijn, dus staat hier dan `gemeten: false` met de reden.

   EEN OPEN DIENST is iemand die in het vastgestelde rooster staat en die dag
   volgens het verzuimregister niet inplanbaar is (../payroll/inplanbaar.js,
   dezelfde regel als de planners). Is dat register niet te lezen, dan is `open`
   null en nooit nul.

   Alleen aantallen: wie het is en waarom, staat in het rooster van de zaak. */
'use strict';

const tijdzone = require('../tijdzone');
const { SHIFT_NAMES } = require('../personeel');
const { maakInplanbaar } = require('../payroll/inplanbaar');

const VRIJ = SHIFT_NAMES[2];

module.exports = ({ zaakVan, staffLijst, afwezigOp }) => {
  const inplanbaar = maakInplanbaar(afwezigOp);

  function ploeg(o, nuMs) {
    const s = zaakVan(o);
    const team = (s && staffLijst && staffLijst(s.code)) || [];
    if (!team.length) return null;
    const datum = tijdzone.datumIn(nuMs, tijdzone.zaakZoneOfHuis(s));
    const vast = (s.roosterVast || {})[datum];
    if (!vast) return { gemeten: false, datum, team: team.length, reden: 'Voor vandaag is geen rooster vastgesteld.' };
    const ingepland = team.filter(m => vast[m.id] && vast[m.id] !== VRIJ);
    const oordeel = ingepland.map(m => inplanbaar(s.code, m.id, datum));
    return { gemeten: true, datum, team: team.length, ingepland: ingepland.length,
      open: oordeel.some(x => x.onbekend) ? null : oordeel.filter(x => !x.plan).length };
  }

  return { ploeg };
};

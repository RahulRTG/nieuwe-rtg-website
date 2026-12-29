/* Administratie van een medische afspraak is ook gevoelige informatie.
   De leverancierspoort blijft de organisatie controleren; hier komt daar
   de actuele persoonlijke casustoewijzing bij. Alleen expliciet niet-medische
   wellness behoudt de bestaande administratieve leveranciersrechten. */
'use strict';
module.exports = ctx => {
  const bevoegd = require('./bevoegdheid')(ctx);
  return (aanbieder, boeking, actor) => {
    if (!aanbieder || aanbieder.id !== boeking.aanbiederId) return false;
    if (boeking.soort === 'wellness' && ['spa','wellness'].includes(aanbieder.soort)) return true;
    return bevoegd(aanbieder, boeking, actor);
  };
};

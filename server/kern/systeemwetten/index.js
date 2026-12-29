/* RTG SYSTEEMWETTEN -- gedeelde ingang voor alle domeinen.
   Geen tweede waarheid: elke module delegeert naar de canonieke kern
   (frictie, stuur, herkomst, uitvoering). */
'use strict';

module.exports = {
  gezag: require('./gezag'),
  herkomst: require('./herkomst'),
  uitvoering: require('./uitvoering'),
  vooruitblik: require('../stuur/taakbeeld-vooruitblik')
};

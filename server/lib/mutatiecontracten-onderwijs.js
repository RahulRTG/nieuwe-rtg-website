/* Onderwijs: het Leerhuis (RTG Academy) en de lesruimte van School. Twee eigen
   lijsten met elk hun eigen routes; hier komen ze alleen bij elkaar. */
'use strict';
const leerhuis = require('./mutatiecontracten-leerhuis').CONTRACTEN;
const lesruimte = require('./mutatiecontracten-schoollesruimte').CONTRACTEN;
module.exports = { CONTRACTEN: Object.assign({}, leerhuis, lesruimte) };

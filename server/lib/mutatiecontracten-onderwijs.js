/* Onderwijs: het Leerhuis (RTG Academy) en de lesruimte van School. Drie eigen
   lijsten met elk hun eigen routes; hier komen ze alleen bij elkaar. */
'use strict';
const leerhuis = require('./mutatiecontracten-leerhuis').CONTRACTEN;
const lesruimte = require('./mutatiecontracten-schoollesruimte').CONTRACTEN;
const nakijken = require('./mutatiecontracten-leerstofnakijk').CONTRACTEN; // het nakijkscherm voor vakspecialisten
const oefenbedrijf = require('./mutatiecontracten-oefenbedrijf').CONTRACTEN;
module.exports = { CONTRACTEN: Object.assign({}, leerhuis, lesruimte, nakijken, oefenbedrijf) };

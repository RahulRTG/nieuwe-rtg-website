/* HOE EEN BEDRAG EN EEN DAG IN EEN BERICHT AAN EEN KLANT STAAN. Op een plek, omdat de
   uitgang (routes/supplier/marketing-uitgangen.js) een bericht vlak voor het
   klaarzetten nog eens naast de stand van nu legt: staat er een bedrag of een dag in
   die intussen anders is, dan gaat het niet de deur uit. */
'use strict';

const { naarCenten } = require('../geld/eenheid');

function euro(bedrag) {
  const c = naarCenten(bedrag) || 0;
  const [heel, deel] = (Math.abs(c) / 100).toFixed(2).split('.');
  return (c < 0 ? '-' : '') + '€ ' + heel.replace(/\B(?=(\d{3})+$)/g, '.') + ',' + deel;
}

/* 2027-01-05 wordt 5-1-2027; iets anders wordt niets. */
function dag(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return m ? Number(m[3]) + '-' + Number(m[2]) + '-' + m[1] : '';
}

module.exports = { euro, dag };

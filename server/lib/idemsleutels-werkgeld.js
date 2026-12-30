/* WERK, LOON EN LIDMAATSCHAP: de schrijfroutes die een halve lus rond maken.
   Geen ervan bewaart een antwoord: de stand op de rij zelf weigert de tweede keer. */
'use strict';
const stand = (waarom) => ({ nietIdempotent: true, waarom });

const SLEUTELS = {
  'POST /api/staff/klok/voorstel': stand('na een afwijzing mag dezelfde eindtijd opnieuw; dezelfde eindtijd die al wacht verandert niets en meldt niets'),
  'POST /api/staff/klok/beoordeel': stand('een dienst die al is nagekeken geeft 409: een toestandscontrole in de route'),
  'POST /api/supplier/payroll/terug': stand('een loonrun die al vervallen of definitief is geeft 409'),
  'POST /api/office/payroll/run/vervallen': stand('een loonrun die al vervallen of definitief is geeft 409')
};
module.exports = { SLEUTELS };

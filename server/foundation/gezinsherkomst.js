/* DE HERKOMST VAN EEN GEZINSSESSIE (./gezinstoken.js): opende iemand haar met zijn eigen
   account, of deed een ander dat voor hem? Hier wordt alleen gelezen, niets uitgegeven. */
'use strict';

const ONBEKEND = Object.freeze({ soort:'onbekend', zelfstandig:false });
const GEDELEGEERD = Object.freeze({ soort:'gedelegeerd', zelfstandig:false });

// Een ondertekend eigen bewijs is pas bruikbaar na actuele account-,
// credential- en profielcontrole door gezinsidentiteit. Nooit hier al openen.
const authenticatieVan = t => {
  const a = t.contractversie === 2 && t.onderwerp?.authenticatie;
  if (!a || a.versie !== 1) return ONBEKEND;
  if (a.soort === 'eigen' && a.doel === 'steun-historie-v1' && a.binding && a.credential && a.sid && a.tot)
    return { soort:'eigen', zelfstandig:false, bewijs:a };
  return a.soort === 'gedelegeerd' ? GEDELEGEERD : ONBEKEND;
};

module.exports = { authenticatieVan };

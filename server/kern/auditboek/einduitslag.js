/* DE EINDUITSLAG van een verificatie: van losse bevindingen naar een oordeel. Wat
   een ernst betekent, staat in ./verifieer.js. `onbekend` is hier dus nooit `ok`. */
'use strict';

function eindUitslag(b, stats) {
  const tel = ernst => b.filter(x => x.ernst === ernst).length;
  const fataal = tel('fataal'), onbekend = tel('onbekend'), waarschuwingen = tel('waarschuwing');
  return { ok: fataal === 0 && onbekend === 0, uitslag: fataal ? 'gemanipuleerd-of-inconsistent' : onbekend ? 'niet-vast-te-stellen' : waarschuwingen ? 'in-orde-met-achterstand' : 'in-orde',
    fataal, onbekend, waarschuwingen, bevindingen: b, stats };
}

module.exports = { eindUitslag };

/* Een stub voor notify en notifySupplier. Net als de echte (server/opzet/meldingen.js)
   kent hij twee wegen: een gewoon bericht, en `vast`, dat zijn lijst zelf vastlegt en
   klaagt als dat niet lukt. `werk` krijgt elk bericht een voor een. `keur` ziet eerst
   de hele lijst van `vast`; gooit hij, dan is er niets bewaard: alles of niets. */
'use strict';
module.exports = (werk = () => {}, keur = () => {}) => Object.assign((wie, bericht) => werk(wie, bericht), {
  async vast(lijst) { for (const [wie] of lijst) keur(wie); for (const [wie, bericht] of lijst) werk(wie, bericht); }
});

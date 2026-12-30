/* WANNEER WAS DIT LID VOOR HET LAATST HIER -- een dag, en verder niets.

   Besluit van de eigenaar (25 september 2026): retentie wordt op twee manieren
   gemeten, als WAARDE (een geslaagde uitkomst in de periode) en als AANWEZIGHEID.
   Voor die tweede is dit het spoor. De vorm is met opzet het minimum:

     - per lid EEN dag (JJJJ-MM-DD), overschreven bij het eerste bezoek van een
       nieuwe dag. Geen tijd, geen route, geen apparaat, geen journaal: wie wil
       weten WAT iemand deed, heeft hier niets te zoeken;
     - op codenaam, net als de ledengids waarnaast hij wordt aangeraakt
       (kern/gids.js dirTouch -- hetzelfde keelgat, zodat "aanwezig" niet op twee
       deuren iets anders betekent);
     - na dertien maanden zonder bezoek weg (server/bewaarbeleid-operationeel.js):
       genoeg voor een retentie over 30, 90 en 365 dagen, en niet meer.

   Wat de kostenmeter al weet (verzoeken per drager per MAAND, kern/kosten/meter.js)
   blijft daar; dit bestand voegt alleen de dag toe die de eigenaar vroeg. */
'use strict';

const { alsNietVast } = require('../db/terugdraaien');
const BEWAAR_DAGEN = 395;

/* DE LATE BINDING. De ledengids (kern/gids.js) wordt eerder gebouwd dan deze
   module (server/opzet/kernlaag4.js), dus hij raakt de aanwezigheid via `raak`
   hieronder: zolang er nog geen instantie is, gebeurt er niets. Een instantie
   meldt zich bij het bouwen aan als de actieve. */
let actief = null;
const NAAM = 'laatstActief';

/* De opslag is een kaart { codenaam: [{ dag }] } en schrijft via
   ./eigentransactie.js: bij het eerste bezoek van de dag schrijven vele leden
   tegelijk, en in de PostgreSQL-stand met meer instanties botst een gedeelde
   lijst dan in de requestcommit. De ene rij per lid staat in een lijstje zodat
   de bewaarveger hem op zijn dag kan laten verlopen (vorm mapVanLijsten, met
   `leegWeg`: een verlopen lid verdwijnt ook als sleutel). */
function maakAanwezigheid({ db, save, bewerkCollectie, nu }) {
  const eigen = require('./eigencollectie')({ db, domein: 'kern/aanwezigheid', bezit: { [NAAM]: 'kaart' } });
  const schrijf = require('./eigentransactie')({ naam: NAAM, eigen, save, bewerkCollectie });
  const klok = typeof nu === 'function' ? nu : Date.now;
  /* Wat dit proces vandaag al heeft laten schrijven. Zonder dit gaat elk verzoek
     van een lid tot de commit zichtbaar is opnieuw een transactie in. */
  let vandaag = null, gezien = new Set(), gewist = new Set();
  function dagNu() {
    const dag = new Date(klok()).toISOString().slice(0, 10);
    if (dag !== vandaag) { vandaag = dag; gezien = new Set(); gewist = new Set(); }
    return dag;
  }

  function raakAanwezig(codenaam) {
    if (!codenaam) return false;
    const cn = String(codenaam), dag = dagNu();
    if (gezien.has(cn)) return false;
    const r = eigen.kijk(NAAM)[cn], dagset = gezien, wisset = gewist;
    gezien.add(cn);
    if (Array.isArray(r) && r[0] && r[0].dag === dag) return false;
    // Staat hij er straks toch niet, dan schrijft zijn volgende verzoek hem op. Anders miste hij deze dag.
    const nogNiet = () => { dagset.delete(cn); };
    alsNietVast(nogNiet);
    schrijf(kaart => { if (!wisset.has(cn)) kaart[cn] = [{ dag }]; }, nogNiet);
    return true;
  }

  function laatstActief() {
    const kaart = eigen.kijk(NAAM), uit = [];
    for (const cn of Object.keys(kaart || {}))
      if (Array.isArray(kaart[cn]) && kaart[cn][0]) uit.push({ codenaam: cn, dag: kaart[cn][0].dag });
    return uit;
  }

  /* Recht op vergetelheid: de dag gaat mee weg. Er is geen grond om hem te
     houden -- hij bestaat alleen voor retentie, en een verwijderd lid telt daar
     niet meer in mee. Aangeroepen vanuit kern/vergeten.js.

     DIT GAAT MEE IN DE VASTLEGGING VAN DE WISSING, en niet in een eigen transactie
     ervoor. Zo'n transactie neemt het handelingsspoor van het verzoek mee
     (../pg/collectietransactie.js): botste de wissing daarna, dan stond er in het
     spoor dat hij gewist was terwijl hij er nog was.

     EN EEN VERZOEK DAT HIER NOG LOOPT schrijft hem niet meer op: dat van zijn telefoon
     niet, en dat van de wissing zelf niet als dat zijn eerste van de dag is. */
  function vergeet(codenaam) {
    if (!codenaam) return false;
    const cn = String(codenaam); dagNu();
    const dagset = gezien, wisset = gewist, had = gezien.has(cn);
    gezien.add(cn); gewist.add(cn);
    alsNietVast(() => { wisset.delete(cn); if (!had) dagset.delete(cn); });   // de wissing ging niet door: hij is er nog
    if (cn in eigen.kijk(NAAM)) delete eigen.bak(NAAM)[cn];
    return true;
  }

  const api = { raakAanwezig, laatstActief, vergeet, BEWAAR_DAGEN };
  actief = api;
  return api;
}

module.exports = maakAanwezigheid;
module.exports.raak = (codenaam) => (actief ? actief.raakAanwezig(codenaam) : false);
module.exports.vergeet = (codenaam) => (actief ? actief.vergeet(codenaam) : false);

/* HET EENMALIGE BEWIJS VAN EEN VERZOEK DAT OPNIEUW BEGINT.

   Een bewijs van de tweede inlogstap, een bevestigingslink of een overdracht werkt een keer: wie hem gebruikt, trekt
   hem in (./intreklijst.js, trekInActie). Botst dat verzoek daarna in de opslag, dan begint de server het zelf opnieuw
   (../db/herkans.js), en die nieuwe ronde vond haar eigen bewijs op de lijst: "deze inlogpoging is verlopen", terwijl
   er met dat bewijs nog niets was gebeurd.

   Daarom mag het verzoek dat een bewijs introk het in zijn volgende ronde nog een keer tonen. Er wordt niets
   teruggedraaid: het bewijs blijft ingetrokken, en voor elk ander verzoek is het op. Alleen voor bewijzen met een
   doel; een sessietoken komt hier niet langs. */
'use strict';
const context = require('../db/verzoekcontext');
const { bijNieuweRonde } = require('../db/terugdraaien');

const mag = new WeakMap();   // req -> de vingers van de bewijzen die een vorige ronde introk en deze nog niet
const nu = () => (context.huidige() || {}).req;
const vingers = req => mag.get(req) || [];

/* Dit verzoek trekt nu een bewijs in: in deze ronde is het daarmee op, in de volgende mag het weer. */
function onthoud(vinger) {
  const req = nu();
  if (!req) return;
  mag.set(req, vingers(req).filter(v => v !== vinger));
  bijNieuweRonde(() => mag.set(req, [...vingers(req), vinger]));
}
function vanVorigeRonde(vinger) { const req = nu(); return !!req && vingers(req).includes(vinger); }

module.exports = { onthoud, vanVorigeRonde };

/* DE ISOLATIECONTEXT VAN EEN LUS -- uit de sessie, en nergens anders vandaan.

   Afgesplitst van ./lus.js, dat over de tienduizend bytes ging. Het is een klein
   stuk met een groot gevolg, en dat is precies waarom het een eigen plek
   verdient: zou deze context uit `opties` komen in plaats van uit de sessie, dan
   kiest de aanroeper zelf welke beveiligingsstand op hem van toepassing is -- en
   dan is de hele isolatielaag een instelling.

   ONTBREEKT DE SESSIE (een dienstlus, een zaak-token), dan blijft de context leeg
   en versmalt er niets. Dat is bewust: een lege context betekent "geen drager
   bekend" en niet "alles dicht". Wie het HUIS in isolatie zet, doet dat via de
   incidentcontrole, en die geldt sowieso -- ook zonder deze context.

   DE VERTALING ZELF STAAT IN ../isolatie/sessiedragers.js en niet hier. Hier
   stond `s.id || s.sid || s.key`, en `s.id` en `s.sid` bestaan nergens: de
   sessie wordt per verzoek opgebouwd als `{ tier, key, account }`. `sessie` viel
   dus stil terug op de identiteitsleutel, en `apparaat` en `organisatie` werden
   op deze -- de enige handhavingsweg -- helemaal niet meegegeven. De join was
   daarmee precies op de plek waar hij telt het minst volledig. */
'use strict';

const menscontext = require('./menscontext');
const { inhoudswoorden } = require('./resolver-woorden');

const { dragersVanVerzoek } = require('../isolatie/sessiedragers');

module.exports = function maakLusContext({ isolatie }) {
  return function isoContextVan(req) {
    const s = (req && req.session) || null;
    if (!s) return null;
    const laag = typeof isolatie === 'function' ? isolatie() : isolatie;
    if (!laag) return null;
    try { return laag.context(dragersVanVerzoek(req).sleutels); }
    catch (e) { return null; }
  };
};

/* Gespreksinhoud wordt apart gesaneerd en levert nooit sessiegezag. */
function gesprekscontext(vraag, opties, spoor) {
  /* DE MENSELIJKE CONTEXT, gesaneerd voor hij ergens aankomt (./menscontext.js).
     Hij levert WOORDEN voor de resolver en EEN REGEL voor het gesprek -- nooit
     een pad, een rol of een bevoegdheid. De stand is die van ./spoor.js zelf:
     geen context is OVERGESLAGEN, context zonder bruikbare rest is NOT_RUN. En
     PASS zegt alleen dat er iets gesaneerd is; of de resolver hem GEBRUIKT
     heeft staat op INTENT_RESOLVED (./lusstap.js). */
  /* De opzoeking komt van de ROUTE, die de sessie kent (./menscontext-opzoek.js);
     zonder haar blijft elke verwijzing ONOPGELOST, zoals voorheen. */
  const ctx = menscontext.saneer(opties && opties.context, opties && opties.opzoeking);
  const verw = ctx.verwijzingenUitslag || [];
  spoor && spoor.mark('CONTEXT_SANITIZED', ctx.stand, { woorden: ctx.woorden.length,
    gewist: ctx.gewist.length, verwijzingen: verw.length,
    canoniek: verw.filter((v) => v.stand === 'CANONIEK').length });
  const ctxRegel = menscontext.handtekening(ctx);
  /* WAT DE CONTEXT TOEVOEGT BOVENOP DE VRAAG, en niet meer dan dat. Een woord
     dat de mens zelf al typte, bewijst niets over de context -- alleen het
     verschil maakt `contextGebruikt` in ./lusstap.js een echte bewering. */
  const gezegd = new Set(inhoudswoorden(vraag));
  const ctxEigen = ctx.woorden.filter((w) => !gezegd.has(w));
  const metContext = (t) => (ctxRegel ? t + '\n\nActieve context: ' + ctxRegel : t);
  return { ctxRegel, ctxEigen, metContext };
}

module.exports.gesprekscontext = gesprekscontext;

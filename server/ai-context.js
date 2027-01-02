/* ============================================================================
   WIE DOET DEZE MODELAANROEP.

   Twee lagen hebben dat nodig en ze hebben het om verschillende redenen nodig:
   ./ai-rem.js telt aanroepen per minuut (daar is een IP genoeg), ./ai-budget.js
   houdt een dag- of maandbudget bij per PERSOON (daar is een IP juist fout).
   Dat is een reden voor twee lagen, niet voor twee contexten -- dus staat het
   hier een keer.

   HET PATROON. AsyncLocalStorage, hetzelfde als db/index.js al gebruikt. De
   middleware zet de context aan de buitenkant van het verzoek; alles wat
   daarbinnen gebeurt kan hem lezen, ook diep in een kern-module, zonder dat er
   een parameter door twintig functies hoeft.

   WAAROM HIJ HET VERZOEK BEWAART EN NIET DE SESSIE. De middleware hangt VOOR de
   routers (zie middleware/remmen.js), en daar heeft auth() nog niet gedraaid:
   req.session bestaat op dat moment nog niet. Zou de context de sessie nu
   uitlezen, dan stond er altijd null in. Hij bewaart daarom het verzoek zelf en
   leest de sessie pas op het moment van de aanroep -- dan heeft auth() hem
   allang gezet. Laat-gebonden, hetzelfde patroon als de regie in server.js.

   GEEN CONTEXT IS EEN ANTWOORD. Een achtergrondtaak, een script, de opstart of
   een cron heeft geen verzoek en dus geen persoon. Die horen niet stil te
   vallen doordat een bezoeker druk was, en ze horen ook niemands budget op te
   maken. Beide lagen lezen dat hier als "geen rem, geen budget". Dit verleent
   geen modelbevoegdheid: achtergrondwerk vereist een expliciete broncontrole.
   ========================================================================== */
'use strict';
const { AsyncLocalStorage } = require('async_hooks');

const opslag = new AsyncLocalStorage();

/* De context. `ip` is er altijd, `req` alleen bij een echt verzoek -- een toets
   mag ook een kale sleutel meegeven zonder een heel verzoek na te bouwen. */
function inContext(wat, fn) {
  const ctx = (wat && typeof wat === 'object') ? wat : { ip: String(wat || ''), req: null };
  return opslag.run(ctx, fn);
}

const huidig = () => opslag.getStore() || null;

/* Het IP van deze aanroep, of null. Dit is de sleutel van de rem. */
function ip() {
  const c = huidig();
  return (c && c.ip) || null;
}

/* De sessie van deze aanroep, of null. Pas HIER uitgelezen, niet bij het zetten
   -- zie de kop. */
function sessie() {
  const c = huidig();
  return (c && c.req && c.req.session) || null;
}

/* Het handvat van een KANTOORmedewerker of de eigenaar (kern/kantoor:
   officeAuth zet req.officeKey), of null. ./ai-budget.js leest hieraan af dat
   dit werk van het huis is en geen lid met een tegoed. Pas HIER uitgelezen,
   om dezelfde reden als de sessie. */
function kantoor() {
  const c = huidig();
  return (c && c.req && c.req.officeKey) || null;
}

/* Het pad van deze aanroep, of ''. ./ai-budget.js leest hieraan af of dit een
   oppervlak is dat nooit mag sluiten. */
function pad() {
  const c = huidig();
  return (c && c.req && c.req.path) || '';
}

/* WAAR DIT ANTWOORD WERKELIJK IS UITGEVOERD. Het label onder een antwoord
   kwam uit de CONFIGURATIE (./ai-stand.js): "hybride" stond er ook als het
   lokale model antwoordde, en "lokaal" ook als er helemaal geen model aan te
   pas kwam. En de keten hield de laatst gebruikte aanbieder bij op een GEDEELD
   object (`client.actief` in ./ai.js), dus bij twee gelijktijdige vragen kon
   het ene antwoord de herkomst van het andere krijgen. Een herkomst hoort bij
   de AANROEP, en de enige plek die per verzoek bestaat is deze context.

   Het blijft bij de NAAM van de aanbieder en de PLAATS: geen prompt, geen
   tokens, geen persoon. Buiten een verzoek (cron, opstart) is er niets om aan
   te hangen, en dan wordt er ook niets bijgehouden. */
function noteerUitvoering(aanbieder, plaats) {
  const c = huidig();
  if (!c) return;
  /* Na afloop is het antwoord al weg en leest niemand dit label meer: geteld in
     opzet/handeling.js in plaats van stil bewaard (I5). */
  const h = c.req && c.req.handeling;
  if (h && h.gesloten) { require('./opzet/handeling').naAfloopMeld('ai-context', aanbieder); return false; }
  if (!Array.isArray(c.uitvoering)) c.uitvoering = [];
  if (c.uitvoering.length < 50) c.uitvoering.push({ aanbieder: String(aanbieder || ''), plaats: String(plaats || '') });
  return true;
}

const uitvoeringen = () => {
  const c = huidig();
  return c && Array.isArray(c.uitvoering) ? c.uitvoering.slice() : [];
};

/* Bind de actuele broncontrole aan deze aanroep. Het request wordt door auth
   aangevuld vóór de AI-call; een latere vervanging van de callback mag een
   reeds gestarte aanroep geen nieuwe bevoegdheid geven. Dit bewijst alleen de
   aangesloten sessiegrenzen, niet doelbinding van iedere contextbouwer. */
function bevoegdheidswacht() {
  const context = huidig(), req = context?.req, bron = context?.bronAuthority, bronVervers = bron?.ververs;
  const namen = ['documentAuthority', 'zaakAuthority', 'officeAuthority', 'aiAuthority', 'schoolAuthority', 'techAuthority'];
  const controles = req ? namen.filter(n => n in req).map(n => [n, req[n], req[n]?.ververs]) : [];
  const hadBron = !!context && Object.hasOwn(context, 'bronAuthority');
  // Zowel HTTP als achtergrondwerk heeft positief bronbewijs nodig.
  // Een ontbrekend verzoek maakt een onbekende aanroep niet openbaar.
  const beschermd = !!req;
  let dicht = false;
  const bewaak = () => {
    let geldig = !dicht && !!context && (!!req || hadBron) && context.req === req && !(req && req.handeling && req.handeling.gesloten);
    if (beschermd) {
      geldig = geldig && controles.length > 0 &&
        namen.filter(n => n in req).length === controles.length && controles.every(([n, controle, ververs]) => {
        try { return typeof controle === 'function' && req[n] === controle && controle.ververs === ververs &&
          (ververs === undefined || typeof ververs === 'function') && controle() === true; } catch (_) { return false; }
      });
    }
    if (hadBron || (context && Object.hasOwn(context, 'bronAuthority'))) {
      try { geldig = geldig && context.bronAuthority === bron && typeof bron === 'function' && bron.ververs === bronVervers &&
        (bronVervers === undefined || typeof bronVervers === 'function') && bron() === true; }
      catch (_) { geldig = false; }
    }
    dicht = !geldig;
    if (!geldig) throw Object.assign(new Error('De bevoegdheid voor deze AI-aanroep is niet meer geldig.'),
      { code: 'AI_BEVOEGDHEID_INGETROKKEN', status: 403 });
    return true;
  };
  // Een bron-eigenaar kan actuele gedeelde opslag lezen. Deze callback blijft
  // aan de oorspronkelijke bevoegdheid gebonden; een storing sluit blijvend.
  bewaak.actueel = async () => {
    bewaak();
    for (const [, , ververs] of [...controles, ...(hadBron ? [[null, bron, bronVervers]] : [])]) {
      if (ververs === undefined) continue;
      try { if (await ververs() !== true) dicht = true; } catch (_) { dicht = true; }
      bewaak();
    }
    return true;
  };
  return bewaak;
}

// De bestaande bron-eigenaar kan een contextrevisie aan alle providerpogingen
// binden. Dit voegt een eis toe en vervangt nooit de HTTP-bevoegdheid.
function metBroncontrole(controle, fn) {
  const ouder = huidig(), vorig = ouder?.bronAuthority;
  const hadBron = !!ouder && Object.hasOwn(ouder, 'bronAuthority');
  const uitvoering = ouder ? (ouder.uitvoering ||= []) : [];
  const bronnen = (hadBron ? [vorig, controle] : [controle]).map(bron => [bron, bron?.ververs]);
  const bronAuthority = () => (!hadBron || ouder.bronAuthority === vorig) && bronnen.every(([bron, ververs]) =>
    typeof bron === 'function' && bron.ververs === ververs &&
    (ververs === undefined || typeof ververs === 'function') && bron() === true);
  bronAuthority.ververs = async () => {
    if (!bronAuthority()) return false;
    for (const [, ververs] of bronnen) {
      if (ververs !== undefined && await ververs() !== true) return false;
      if (!bronAuthority()) return false;
    }
    return true;
  };
  return inContext({ ...ouder, uitvoering, bronAuthority }, fn);
}

/* De middleware. Meer doet hij niet: het tellen en het remmen gebeurt pas als
   er echt een model wordt aangeroepen. */
function contextMiddleware() {
  return (req, res, next) => inContext({ ip: req.ip || '', req }, () => next());
}

module.exports = { metBroncontrole, bevoegdheidswacht, inContext, huidig, ip, sessie, kantoor, pad, noteerUitvoering, uitvoeringen, contextMiddleware };

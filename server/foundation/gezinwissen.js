/* RTFoundation (deelmodule van ./zorg.js): EEN GEZIN WISSEN, en de bewaartermijn die dat aanvraagt.
   Wie het mag en met hoeveel ogen, staat bij de routes in ./zorg.js. */
'use strict';
const { haakNaCommit } = require('../db/verzoekcontext');
const { klokbeurt } = require('../lib/klokbeurt');
module.exports = (ctx) => {
  const { G, save, nu } = ctx;
  const wisSporen = (...profiel) => require('../kern/vergeten/gezinsprofiel')({ db: ctx.db })(...profiel); // pas bij het wissen

/* Wissen is het hele gezin, ook wat buiten het gezinsrecord woont: de
   gezinsagenda staat sinds 23 september 2026 op de agendamotor (sleutel
   gezin:<code>), en een gewist gezin mag daar geen punten achterlaten. De
   helper komt laat op de context (foundation/gasten/gezinsagenda.js wordt na
   deze module gemount), dus hij wordt bij het wissen opgehaald en niet bij het
   laden -- en ontbreekt hij, dan gaat het wissen niet door. */
function wisGezin(g, { alles } = {}) {
  if (typeof ctx.wisGezinsagenda !== 'function') throw new Error('gezinsagenda-wisser ontbreekt');
  ctx.wisGezinsagenda(g.code);
  // wat van een 18-jarige met een eigen account is, blijft (./gezinachttien.js)
  const blijft = !alles && ctx.houdZelfstandig ? ctx.houdZelfstandig(g) : null;
  // en wat van de anderen buiten het gezin staat gaat mee: sollicitaties, vrienden, berichten
  for (const p of Object.values(g.profielen || {}))
    if (!blijft || !blijft.profielen[p.id]) wisSporen(g.code, p.id, p.codenaam);
  if (blijft) G()[g.code] = blijft; else delete G()[g.code];
  save();
  /* foto's bij schoolwerk gaan mee zodra het wissen vaststaat, in een eigen beurt: de opslag van beelden laat op
     zich wachten, en dan is dit verzoek al klaar. Lukt het niet, dan bij de volgende ronde van de bewaarveger. */
  const beelden = ctx.bijlageBrug && ctx.bijlageBrug.veeg, ruim = () => klokbeurt('schoolbijlagen', beelden);
  if (beelden && !haakNaCommit(ruim)) ruim();
  /* De gezinscode gaat mee (B18). Lukt dat nu niet, dan opent hij toch niets:
     zonder gezin, of bij een nieuw gezin op hetzelfde adres, weigert hij. */
  if (ctx.gezinscode) ctx.gezinscode.vergeet(g.code).catch(() => null);
}
ctx.wisGezin = wisGezin; // ook voor foundation.js vergeetAccount: een verwijderd ouderaccount
/* De bewaartermijn (./gezinbewaren.js). Is de gezinscode-laag er niet, dan telt
   een gezin als MET code: bij twijfel geen kandidaat om te wissen. */
// wie is vrijgegeven leest een datum; tot die dag wacht de wisronde (./gezinachttien-hulp.js)
const heeftVrijgave = g => !!ctx.achttien && Object.values(g.profielen || {}).some(p => ctx.achttien.hulp.lopendeVrijgave(g, p));
ctx.gezinBewaren = require('./gezinbewaren')({ G, save, nu, wisGezin, heeftVrijgave, heeftGezinscode: (code) => {
  try { return !ctx.gezinscode || ctx.gezinscode.publiek(code).stand !== 'geen'; } catch (e) { return true; } } });
return wisGezin;
};

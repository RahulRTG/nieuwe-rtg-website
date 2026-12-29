/* Domeinwerk dat NA een bevestigde commit en buiten het verzoek loopt, met
   dezelfde commitstappen als een gewoon verzoek.

   WAAROM DIT BESTAAT (gemeten op 27 december 2026). De factuur van een betaling
   wordt geboekt nadat het geld vaststaat, buiten de context van het verzoek. De
   kennisgeving erna (melding en RTMail) riep gewoon save() aan. Op PostgreSQL
   is dat een mutatie zonder eigenaar: de opslag sluit de schrijfpoort en leest
   eerst alles terug, en de eerstvolgende klant kreeg een 503. Dat gebeurde na
   iedere geboekte factuur; op SQLite en JSON was er niets van te zien.

   Hier krijgt zulk werk een eigen context en een eigen commit. Loopt er al een
   verzoek, of is de opslag geen PostgreSQL, dan verandert er niets.

   WAT HET NIET IS: geen wachtrij. Sterft het proces hiertussen, dan is de
   kennisgeving weg; het geld en de factuur staan dan al vast. */
'use strict';
const context = require('./verzoekcontext');
let koppeling = null;

/* De eigenaar van de requestcommit (./postgres-verzoeken.js) meldt zich hier. */
function koppel(k) { koppeling = k; }

async function eenmaal(fn) {
  const ctx = context.nieuw(null);
  try {
    return await context.voer(ctx, async () => {
      const uit = await fn();
      await context.draaiVoorCommit(ctx);
      if (context.onbevestigdeWijzigingen(ctx).length && !ctx.opslaan)
        throw Object.assign(new Error('save() ontbreekt na een mutatie buiten het verzoek'), { code: 'PG_SAVE_ONTBREEKT' });
      if (ctx.hardeFout) throw ctx.hardeFout;
      if (koppeling.commits.teCommitten(ctx)) await koppeling.commits.commit(ctx);
      context.draaiNaCommit(ctx);
      return uit;
    });
  } finally { context.sluit(ctx); }
}

/* Een conflict is niets vastgelegd: dan mag hetzelfde werk precies een keer
   opnieuw, op de verse stand. Elke andere fout gaat naar de aanroeper. */
async function voer(fn) {
  if (!koppeling || !koppeling.actief() || context.huidige()) return fn();
  try { return await eenmaal(fn); }
  catch (e) {
    if (!e || e.code !== 'PG_REQUEST_CONFLICT') throw e;
    if (koppeling.commits.leesBij) await koppeling.commits.leesBij(e);
    return eenmaal(fn);
  }
}

module.exports = { koppel, voer };

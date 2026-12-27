/* RTG Werk OS (deellaag): EERST VASTLEGGEN, DAN DE BUITENWERELD BELLEN.

   Op SQLite en JSON staat een bundel (`kern.bijeen`) vast zodra hij klaar is. Op
   PostgreSQL landt alles van een verzoek in EEN commit, aan het eind; botst die, of
   eindigt het verzoek in een weigering, dan is alles weg. Voor een stap waarna er
   buiten RTG iets gebeurt is dat te laat: tot 22 december 2026 had de bank een
   opdracht terwijl RTG van niets meer wist, en kon dezelfde rekening nog eens met de
   hand worden betaald.

   `vast(g, doe)` keert pas terug als de stap vaststaat. Op PostgreSQL is dat een eigen
   transactie op de werkruimtes (db/collectie-postgres.js). Die wacht op andere
   schrijvers in plaats van te botsen, neemt de auditregel mee, en blijft staan wat er
   daarna ook met het verzoek gebeurt.

   DRIE REGELS VOOR `doe(g)`:
   - hij krijgt de werkruimte en het lid zoals zij in DIE transactie staan, en vraagt
     dus opnieuw of het mag: een ander kan er net voor zijn geweest;
   - hij is synchroon, en wijzigt pas als er niets meer kan misgaan;
   - hij wijzigt alleen deze werkruimte.
   De objecten van voor de aanroep zijn daarna oud, en na elke andere await ook:
   `vers(g)` zoekt ze opnieuw op, op ELKE opslag: ook op SQLite en JSON kan een ander
   de werkruimtes intussen hebben vervangen. Wie zelf uit het ledenboek verdween, houdt
   daarbij zijn naam van toen; zo landt wat er al gebeurd was nog op zijn naam. */
'use strict';
const verzoek = require('../db/verzoekcontext');

module.exports = (sctx) => {
  const { kern, eigenVeld } = sctx;
  /* Loopt dit verzoek op PostgreSQL? Alleen daar komt de commit pas na het antwoord. */
  const laat = () => { const c = verzoek.huidige(); return !!(c && c.open) && typeof sctx.bewerkCollectie === 'function'; };
  const zoek = (ruimtes, g) => {
    const w = eigenVeld(ruimtes || {}, g.w.code);
    return { ...g, w, l: w ? eigenVeld(w.leden || {}, g.l.id) : null };
  };

  async function vast(g, doe) {
    let uit, fout = null;
    if (!laat()) { await kern.bijeen(() => { uit = doe(g); }, { duurzaam: true }); return uit; }
    /* Een worp in de transactie zet de opslag voor iedereen dicht; hij gaat er dus
       pas buiten verder. */
    await sctx.bewerkCollectie('werkruimtes', (ruimtes) => {
      try { uit = doe(zoek(ruimtes, g)); } catch (e) { fout = e; }
    }, { duurzaam: true });
    if (fout) throw fout;
    return uit;
  }
  const vers = (g) => { const na = zoek(sctx.werkruimtesKijk(), g); return { ...na, l: na.l || g.l }; };

  return { vast, vers, laat };
};

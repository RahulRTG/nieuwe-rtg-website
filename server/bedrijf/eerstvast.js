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

  /* De stand van nu. Binnen `vast` blijft een verdwenen lid leeg, want daar telt of het nog mag. */
  const nu = (g) => (typeof sctx.werkruimtesKijk === 'function' ? zoek(sctx.werkruimtesKijk(), g) : g);
  const vers = (g) => { const na = nu(g); return { ...na, l: na.l || g.l }; };

  async function vast(g, doe) {
    let uit, fout = null;
    if (!laat()) { await kern.bijeen(() => { uit = doe(nu(g)); }, { duurzaam: true }); return uit; }
    /* Een worp in de transactie zet de opslag voor iedereen dicht; hij gaat er dus
       pas buiten verder. */
    await sctx.bewerkCollectie('werkruimtes', (ruimtes) => {
      try { uit = doe(zoek(ruimtes, g)); } catch (e) { fout = e; }
    }, { duurzaam: true });
    if (fout) throw fout;
    return uit;
  }

  /* In productie gaat een stap door de bestaande zakelijke commit (./experience-commit.js):
     account, lid, rechten en tekengrenzen komen dan uit dezelfde transactie als de wijziging,
     en die commit bewaart zelf. Een weigering daar staat in `nee`. */
  const productie = !!sctx.productieIdentiteit && sctx.productieIdentiteit.productie === true;
  const bewaar = () => { if (!productie) sctx.save(); };
  async function stap(g, req, doe) {
    if (!productie) return vast(g, doe);
    if (typeof sctx.uitgaveCommit !== 'function') throw new Error('De autoritatieve uitgavecommit is niet beschikbaar.');
    const uit = await sctx.uitgaveCommit(req, (nuG) => { const r = doe(nuG); return r === undefined ? null : r; });
    return uit.status === 200 ? uit.body : { nee: { status: uit.status, body: uit.body } };
  }

  return { vast, stap, bewaar, productie, vers, laat };
};

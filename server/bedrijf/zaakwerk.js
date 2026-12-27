/* RTG Werk OS (deellaag): WAT DE AFDELINGEN VAN EEN ZAAK UIT WERK OS LEZEN
   (MARKETING.md par. 6.2 en 6.6).

   Een zaak zonder vakgenre heeft geen offertes in de vakmodule; haar verkoop
   staat als kansen in de werkruimtes die voor haar werken. WELKE dat zijn,
   zegt ./zaakketen.js (dezelfde keten als ./service.js `zaakTickets`): bevoegd
   op dit moment, en met zoveel woorden aangezet. De Pipeline-afdeling leest hier
   de kansen die in de fase "offerte" stilstaan; de Delivery-afdeling leest de
   lopende projecten. Het nummer van een kans of project draagt zijn werkruimte
   mee, zodat twee werkruimtes van dezelfde zaak elkaar niet in de weg zitten bij
   "hier lag al een voorstel voor".

   Een praktijkvraag (./praktijk-werk.js) staat vanaf het eerste contact als
   lopend project in de werkruimte. Een klant die alleen iets VROEG, of die nee
   zei, krijgt geen "stand van uw project": Delivery begint pas bij een akkoord.

   Alleen LEZEN: wat een agent voorstelt, gaat na goedkeuring als concept naar
   de ondernemer, die het via zijn eigen kanaal stuurt. Voortgang komt uit
   taken die af zijn (./project.js), nooit uit een ingevuld percentage. */
'use strict';

const KETEN = require('./zaakketen');

module.exports = (sctx) => {
  const { eigenVeld, nu } = sctx;
  const ruimtes = (code) => KETEN.ruimtesVanZaak(sctx.werkruimtesKijk(), code, KETEN.zoekers(sctx.kern, sctx.db));
  const ONDERWEG = ['bevestigd', 'ingepland', 'uitgevoerd'];
  const DAG = 86400000;

  function zaakKansen(code, nuMs) {
    const t = Number.isFinite(nuMs) ? nuMs : Date.parse(nu());
    return ruimtes(code).flatMap((w) => Object.values(w.kansen || {}).filter((k) => k && k.fase === 'offerte').map((k) => {
      /* De dag waarop hij in de fase offerte kwam, en anders de laatste stap die wij kennen. */
      const h = k.historie || [], naarOfferte = h.filter((x) => x && x.naar === 'offerte').pop();
      const laatst = (naarOfferte || h[h.length - 1] || k).at;
      return { id: KETEN.sleutel(w, k.id), werkruimte: w.code, klant: k.klant || null, titel: k.titel, bedragCenten: k.bedragCenten || 0,
        dagen: Math.floor((t - Date.parse(laatst)) / DAG) };
    }));
  }

  function zaakProjecten(code) {
    const kansVan = (w, p) => (p.praktijkRef ? eigenVeld(w.kansen || {}, p.praktijkRef) : null);
    const onderweg = (k) => !k || !k.praktijk || typeof k.praktijk !== 'object' || ONDERWEG.includes(k.praktijk.stand);
    return ruimtes(code).flatMap((w) => Object.values(w.projecten || {}).filter((p) => p && p.status === 'loopt' && onderweg(kansVan(w, p))).map((p) => {
      const kans = kansVan(w, p);
      const v = sctx.voortgang(w, p);
      const volgende = (p.mijlpalen || []).filter((m) => m && !m.gehaald && m.datum).sort((a, b) => String(a.datum).localeCompare(String(b.datum)))[0];
      return { id: KETEN.sleutel(w, p.id), werkruimte: w.code, naam: p.naam, klant: kans ? kans.klant || null : null, eind: p.eind || null,
        taken: v.taken, klaar: v.klaar, teLaat: v.teLaat, mijlpaal: volgende ? { naam: volgende.naam, datum: volgende.datum } : null };
    }));
  }

  /* Welke werkruimtes er NU voor deze zaak meelezen: alleen hun codes. De balie
     laat er een voorstel uit Werk OS niet langer mee zien dan de koppeling leeft. */
  const zaakRuimtecodes = (code) => ruimtes(code).map((w) => w.code);

  return { zaakKansen, zaakProjecten, zaakRuimtecodes };
};

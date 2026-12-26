/* RTG Werk OS (deellaag): WAT DE AFDELINGEN VAN EEN ZAAK UIT WERK OS LEZEN
   (MARKETING.md par. 6.2 en 6.6).

   Een zaak zonder vakgenre heeft geen offertes in de vakmodule; haar verkoop
   staat als kansen in de werkruimte onder de zaakcode (dezelfde sleutel als
   ./service.js `zaakTickets`). De Pipeline-afdeling leest hier de kansen die in
   de fase "offerte" stilstaan; de Delivery-afdeling leest de lopende projecten.
   Alleen LEZEN: wat een agent voorstelt, gaat na goedkeuring als concept naar
   de ondernemer, die het via zijn eigen kanaal stuurt. Voortgang komt uit
   taken die af zijn (./project.js), nooit uit een ingevuld percentage. */
'use strict';

module.exports = (sctx) => {
  const { eigenVeld, nu } = sctx;
  const ruimte = (code) => eigenVeld(sctx.W(), String(code || '')) || null;
  const DAG = 86400000;

  function zaakKansen(code, nuMs) {
    const w = ruimte(code);
    const t = Number.isFinite(nuMs) ? nuMs : Date.parse(nu());
    return Object.values((w && w.kansen) || {}).filter((k) => k && k.fase === 'offerte').map((k) => {
      const laatst = (k.historie || []).length ? k.historie[k.historie.length - 1].at : k.at;
      return { id: k.id, klant: k.klant || null, titel: k.titel, bedragCenten: k.bedragCenten || 0,
        dagen: Math.floor((t - Date.parse(laatst)) / DAG) };
    });
  }

  function zaakProjecten(code) {
    const w = ruimte(code);
    if (!w) return [];
    return Object.values(w.projecten || {}).filter((p) => p && p.status === 'loopt').map((p) => {
      const kans = p.praktijkRef ? eigenVeld(w.kansen || {}, p.praktijkRef) : null;
      const v = sctx.voortgang(w, p);
      const volgende = (p.mijlpalen || []).filter((m) => m && !m.gehaald && m.datum).sort((a, b) => String(a.datum).localeCompare(String(b.datum)))[0];
      return { id: p.id, naam: p.naam, klant: kans ? kans.klant || null : null, eind: p.eind || null,
        taken: v.taken, klaar: v.klaar, teLaat: v.teLaat, mijlpaal: volgende ? { naam: volgende.naam, datum: volgende.datum } : null };
    });
  }

  return { zaakKansen, zaakProjecten };
};

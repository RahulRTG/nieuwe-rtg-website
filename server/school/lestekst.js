/* School (deelmodule): een tekst uit LibraryOS in een les (besluit van de eigenaar,
   29 december 2026). LibraryOS bezit de tekst en de rechten; zie
   kern/library/education-school.js.

   1. ALLEEN DE VERWIJZING STAAT IN DE LES. Bij elke keer openen vragen we de
      tekst opnieuw. Is het recht weg, dan is de tekst weg.
   2. ALLEEN LEZEN, MET DE BRON ERBIJ.
   3. WIJ HOUDEN NIET BIJ WIE LAS. Er is geen knop "gelezen" bij dit stuk en het
      houdt een volgende les niet tegen. */
'use strict';
const NIET_NU = 'De bibliotheek is nu niet bereikbaar.';

module.exports = (sctx) => {
  const { router, klasVan, bijlageBrug } = sctx;
  const bron = () => (bijlageBrug && bijlageBrug.teksten) || null;

  /* Geeft { titel, bron, delen } of { dicht } met de reden. */
  function haal(k, ref) {
    if (!k.schoolCode) return { dicht: 'Deze klas hoort niet bij een school.' };
    const r = bron() ? bron().lees(ref, k.schoolCode) : { ok: false, error: NIET_NU };
    return r.ok ? { titel: r.titel, bron: r.bron, delen: r.delen } : { dicht: r.error };
  }
  // wat er bij een stuk uit de bibliotheek hoort om het te tonen; anders niets
  const erbij = (k, s) => s.soort === 'tekst' ? Object.assign({}, haal(k, s.ref), { titel: s.titel }) : {};

  router.post('/school/tekst/lijst', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    if (!k.schoolCode) return res.json({ ok: true, teksten: [], schoolCode: null });
    const r = bron() ? bron().lijst(k.schoolCode) : { ok: false, error: NIET_NU };
    if (!r.ok) return res.status(503).json({ error: r.error });
    res.json({ ok: true, teksten: r.teksten, schoolCode: k.schoolCode });
  });
  return { haal, erbij };
};

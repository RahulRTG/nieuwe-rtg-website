/* RTG Vonk, deelbestand "vergeten": WAT ER GEBEURT MET EEN LID DAT ZIJN GEGEVENS LAAT
   VERWIJDEREN (AVG art. 17), gevraagd door ../vergeten/eigenladen.js.

   Zijn profiel gaat weg in ../vergeten/eigen.js. Hier staat wat hij bij een ander achterliet:
   zijn like, zijn match en de blokkade op zijn naam. In de lijst van zijn match stond hij
   daarna als "user-37", met een gesprek waar niemand meer op antwoordt.

   DE MATCH EINDIGT ZOALS NA EEN BLOKKADE (./match.js): zij staat bij geen van beiden meer. Wat
   er betaald is staat in het grootboek van RTG Pay, en de tafel zelf bij de zaak.

   EEN VEILIGHEIDSMELDING BLIJFT bij het kantoor, zonder zijn codenaam: die kan later van een
   ander zijn. */
'use strict';
const doorgang = require('../vergeten/doorgang');
const { WEG } = require('../../lib/heelnaam');

module.exports = ({ db }) => function vonkVergeet(key, codenaam) {
  const tak = doorgang(db);
  const v = tak('vonk');
  if (!v) return;
  for (const p of Object.values(v.profielen || {})) {
    if (p && Array.isArray(p.blokkade)) p.blokkade = p.blokkade.filter((k) => k !== key);
  }
  if (Array.isArray(v.likes)) v.likes = v.likes.filter((l) => !l || (l.van !== key && l.naar !== key));
  if (Array.isArray(v.matches)) v.matches = v.matches.filter((m) => !m || (m.a !== key && m.b !== key));
  for (const m of v.meldingen || []) {
    for (const veld of ['van', 'over']) if (m && codenaam && m[veld] === codenaam) m[veld] = WEG;
  }
};

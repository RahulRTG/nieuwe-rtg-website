/* MAG DIT VOORSTEL OP DE BALIE, EN VAN WELKE AFDELING IS HET (./balie.js).

   Marketing bouwt op het merkdossier en kiest daaruit zijn uitgang. De andere
   afdelingen niet: Finance, Support en de klantafdelingen (./vorm.js) hebben geen
   merkdossier nodig en wel een eigen uitgang, en zo'n voorstel komt alleen uit de
   motor (`intern`), nooit uit een verzoek. Soort, uitgang en bron moeten dus bij
   DEZELFDE afdeling horen; klopt dat niet, dan een reden en geen voorstel. */
'use strict';
const V = require('./vorm');

const nee = (error, status = 400) => ({ error, status });

module.exports = function toelating(b, intern, d) {
  const fin = !!(intern && intern.factuur);
  const sup = !!(intern && intern.gastlijn);
  if (!V.BALIE_SOORTEN.includes(b.soort)) return nee('Onbekende soort voorstel.');
  if (fin !== V.FINANCE_SOORTEN.includes(b.soort) || fin !== (b.uitgang === V.FINANCE_UITGANG)) {
    return nee('Dit soort voorstel maakt alleen de Finance-afdeling.');
  }
  if (sup !== V.SUPPORT_UITGANGEN.includes(b.uitgang) || (sup && b.soort !== 'antwoord')) {
    return nee('Een antwoord aan een gast, klant of melder maakt alleen de Support-afdeling.');
  }
  /* Een soort kan bij meer dan een afdeling horen (opvolging: vakofferte of
     Werk OS-kans); uitgang en bron moeten dan bij dezelfde afdeling passen. */
  for (const a of V.KLANTAFDELINGEN) {
    const ja = !!(intern && intern[a.veld]);
    if (ja !== (b.uitgang === a.uitgang) || (ja && !a.soorten.includes(b.soort))) return nee(a.fout);
  }
  const klant = V.KLANTAFDELINGEN.find((a) => intern && intern[a.veld]);
  const klantSoort = V.KLANTAFDELINGEN.find((a) => a.soorten.includes(b.soort));
  if (!klant && klantSoort) return nee(klantSoort.fout);
  if (!fin && !sup && !klant) {
    if (!d) return nee('Leg eerst het merkdossier vast: elk voorstel wordt daarop gebouwd.', 409);
    if (!d.uitgangen.includes(b.uitgang)) return nee('Deze uitgang staat niet in het merkdossier van de zaak.');
  }
  return { fin, sup, klant };
};

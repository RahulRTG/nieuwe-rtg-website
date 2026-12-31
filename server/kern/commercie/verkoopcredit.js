/* DE CREDITNOTA BIJ EEN TERUGBETAALDE VERKOOP: bestelling, rit of boeking.

   Bij een annulering of terugstorting daalde de omzet in het maandoverzicht, maar de
   factuur bleef staan en daarmee de btw in de aangifte. Nu krijgt de factuur een
   creditnota voor alles wat er nog op staat; een prijsverschil dat al is gecrediteerd,
   gaat daar vanzelf af.

   ALLEEN WAT VANAF NU TERUGGAAT. Wie terugbetaalt, zet `creditnota: { stand: 'open' }` op
   de verkoop (../pay/bonterug.js). Oudere terugbetalingen dragen dat niet en worden hier
   alleen GETELD: daar kan al een aangifte over zijn gedaan, en dan is bijwerken een besluit
   van een mens en geen ronde. */
'use strict';
const { boekCredit, werkAf } = require('./creditstuk');
const { creditruimte } = require('../facturatie/creditnota');

function maakVerkoopcredit({ verkopen, facturen, save, facturatie, tijd }) {
  const teruggestort = () => verkopen().filter(v => v && v.refunded && v.ref && v.supplierCode);
  const boek = v => boekCredit(facturatie, tijd, { code: v.supplierCode, ref: v.ref, merk: 'terug:' + v.supplierCode + ':' + v.ref,
    actor: 'RTG terugbetaling', reden: 'De verkoop is geannuleerd of terugbetaald.', referentie: 'terug:' + v.ref,
    terugReden: v.payTerugCenten > 0 ? 'Teruggeboekt op het RTG Pay-saldo van het lid.' : 'Door de zaak zelf terugbetaald.',
    kies: ruimte => ruimte.map(r => ({ bronRegel: r.bronRegel, bedragMinor: r.resterendMinor })) });

  const crediteer = () => werkAf({ facturatie, facturen, save, boek,
    open: teruggestort().filter(v => v.creditnota && v.creditnota.stand === 'open'),
    sleutel: v => v.supplierCode + '|' + v.ref, klaar: (v, stuk) => { v.creditnota = { stand: 'klaar', ...stuk }; } });

  /* Terugbetaald van voor deze regel, met een factuur waar nog geld op staat. */
  function zonderCreditnota() {
    const oud = new Set(teruggestort().filter(v => !v.creditnota).map(v => v.supplierCode + '|' + v.ref));
    const rijen = !oud.size ? [] : facturen().filter(f => f.documentSoort !== 'creditnota' && f.totaal > 0 && f.verkoper && oud.has(f.verkoper.code + '|' + f.ref))
      .map(f => ({ zaak: f.verkoper.code, centen: creditruimte(f).reduce((s, r) => s + r.resterendMinor, 0) })).filter(r => r.centen > 0);
    return { aantal: rijen.length, zaken: new Set(rijen.map(r => r.zaak)).size, centen: rijen.reduce((s, r) => s + r.centen, 0) };
  }

  return { crediteer, zonderCreditnota };
}

module.exports = { maakVerkoopcredit };

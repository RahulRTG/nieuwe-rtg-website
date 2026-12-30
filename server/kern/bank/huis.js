/* RTG Bank, deel "huis": RTG betaalt een lid op zijn RTG Rekening.

   RTG Pay is de wallet: hooguit 5.000 euro per boeking en niet uit te betalen
   (./walletbrug.js). Een terugkoop van een Asset-ticket is groter en is van het
   lid, dus die hoort op zijn rekening (besluit eigenaar, 29 december 2026: RTG
   moet zelf kunnen terugboeken, veilig en misbruikbestendig).

   Dit bestand beslist niet OF er betaald wordt: dat doen de mensen in de
   geldketen (routes/kantoren/terugkoop.js). Het bewaakt alleen WAARHEEN: een
   open betaalrekening van precies dit lid, een keer per sleutel, en niet terwijl
   de noodstop op intern saldo aan staat. */
'use strict';
const REK_HUIS = 'extern:treasury'; // dezelfde tegenrekening als kern/pay/huis.js

module.exports = ({ lezen, rekMeta, boekAsync, metIdem, seintje, pay, MAX_CENTEN }) => {
  const past = (m, codenaam) => !!m && m.soort === 'betaal' && !m.bevroren && m.codenaam === codenaam;

  // de oudste open betaalrekening van dit lid, of null
  function eersteBetaalRekening(codenaam) {
    let beste = null;
    for (const m of Object.values(lezen.rekeningen()))
      if (past(m, codenaam) && (!beste || m.geopend < beste.geopend)) beste = m;
    return beste;
  }

  async function bankHuisUit({ codenaam, iban, centen, oms, idem }) {
    const c = Number(centen);
    if (!Number.isSafeInteger(c) || c < 1 || c > MAX_CENTEN) return { status: 400, error: 'Dat bedrag kan niet.' };
    if (!idem) return { status: 400, error: 'Een uitbetaling door RTG draagt altijd een sleutel.' };
    return metIdem('huisuit:' + iban + ':' + idem, 'huisuit|' + iban + '|' + c, async () => {
      if (!past(rekMeta(iban), String(codenaam || ''))) return { status: 409, error: 'Dit is geen open betaalrekening van dit lid.' };
      const b = await boekAsync({ van: REK_HUIS, naar: iban, centen: c, soort: 'huis', oms: oms || 'Van RTG' });
      if (b.error) return b;
      seintje(codenaam);
      return { ok: true, centen: c, boeking: b.boeking.id };
    }, { geld: 'betaalt een lid vanaf de huisrekening', poort: pay && pay.vrijgavePoort ? pay.vrijgavePoort.intern : undefined });
  }

  return { eersteBetaalRekening, bankHuisUit, bankBetaalrekeningVan: c => { const m = eersteBetaalRekening(c); return m ? m.iban : null; } };
};

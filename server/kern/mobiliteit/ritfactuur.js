/* Mobility OS (deelmodule): ELKE MET RTG PAY BETAALDE RIT KRIJGT ZIJN FACTUUR, PRECIES EEN.

   De factuur komt normaal meteen na de betaling (./ritgeld.js). Viel dat antwoord weg, dan
   vindt RTG de betaling later terug in het grootboek en vroeg niemand meer om de factuur: het
   lid had geen bon, de btw miste een rit en een creditnota kon nergens op.

   Deze ronde legt factuur en verwijzing in EEN vastlegging. Stond de factuur er al, dan
   krijgt de rit alleen de verwijzing. Tien minuten wacht, zodat de gewone weg voorgaat. */
'use strict';
const huisklok = require('../../lib/klok');
const WACHT_MS = 10 * 60000;

module.exports = (ctx) => {
  const { opslag, findSupplier } = ctx;
  const zonder = o => !!(o && o.ritBetaling && !o.ritBetaling.factuur && !(huisklok.nu() - Date.parse(o.ritBetaling.at) < WACHT_MS));

  async function ritFactuurRonde() {
    const facturatie = ctx.facturatieVan && ctx.facturatieVan();
    if (!facturatie || !facturatie.metCollecties) return 0;
    let n = 0;
    for (const ref of opslag.lees('mobOpdrachten').filter(zonder).map(o => o.ref)) {
      const uit = await facturatie.metCollecties({ mobOpdrachten: 'lijst' }, {}, (w, motor, naCommit) => {
        const o = w.mobOpdrachten.find(x => x.ref === ref);
        if (!zonder(o)) return { ok: true };
        const zaak = findSupplier(o.vervoerder), codenaam = o.ritBetaling.codenaam || null;
        let f = w.facturen.find(x => x.ref === ref && x.documentSoort !== 'creditnota' && x.verkoper && x.verkoper.code === o.vervoerder);
        if (!f) {
          const r = motor.boekInBundel({ soort: 'dienst', verkoperCode: o.vervoerder, verkoperNaam: zaak && zaak.name,
            koper: { key: o.reiziger || null, codenaam }, ref, methode: 'rtg', betaald: true,
            regels: [{ omschrijving: 'Rit van ' + ctx.ritRoute(o), aantal: 1, stuk: o.ritBetaling.centen / 100 }] });
          if (r.uit.error) return r.uit;
          f = r.uit.factuur; naCommit(r.seinen); n++;
        }
        o.ritBetaling.factuur = f.nummer;
        return { ok: true };
      }, { alleenBoeken: true });
      if (uit && uit.error) require('../../log').log.warn('Een betaalde rit wacht op zijn factuur', { ref, reden: uit.error });
    }
    return n;
  }
  return { ritFactuurRonde };
};

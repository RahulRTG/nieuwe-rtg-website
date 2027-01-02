/* RTG Bank, deel "overboeken": geld in beweging. Interne overboekingen tussen
   rekeningen (direct), storten (waar de 3-standen knop van de boardroom bijt: via
   de externe kaart-naad of als eigen emissie), de brug van/naar de RTG Pay-wallet
   en uitgaande SEPA achter de betaal-naad. Idempotent op de clearende paden:
   dubbeltikken kan nooit dubbel afschrijven of dubbel storten.

   De brug met de RTG Pay-wallet staat in ./walletbrug: dat is het enige pad dat
   twee grootboeken tegelijk raakt, en die regel hoort niet tussen deze.
   Krijgt de gedeelde ctx van kern/bank/index.js. */
const { magBij } = require('./eigendom');
const { naVastleggen } = require('../betaalopdracht/aanbieden');

module.exports = (ctx) => {
  const { db, save, bijeen, crypto, nu, d, boekAsync, rekMeta, saldoVan, betaal, pay, bankregie, seintje, metIdem } = ctx;

  /* Dezelfde eigendomsvraag als in de andere bankmodules, en dus dezelfde
     ene plek (./eigendom.js). Deze helper had de fail-open vorm onder een
     andere naam -- `!codenaam ||` -- en dekt uitgerekend het UITGAANDE
     geldpad: storten, overboeken, SEPA en naar-wallet. */
  const eigenaar = (iban, aanvrager) => magBij(rekMeta(iban), aanvrager);
  const stort = require('./stortwaarheid')(ctx);

  /* Idempotentie die een herstart overleeft: dezelfde sleutel geeft exact
     hetzelfde antwoord terug en clearet nooit twee keer. Hij werd hier gemaakt
     en woont sinds 4.57 in de gedeelde ctx (kern/bank/index.js), zodat de hele
     bank er gebruik van maakt en niet alleen dit bestand. */

  /* Storten: extern geld op een rekening zetten. De knop bepaalt hoe het clearet:
     - partner/hybride: via de kaart-naad (Apple Pay/kaart), tegenrekening extern:kaart;
     - eigen:           als eigen emissie van de bank, tegenrekening extern:emissie.
     Route 'auto' kiest de eigen bank zodra die meedraait, anders de kaart. */
  async function storten({ iban, centen, route = 'auto', codenaam, idem, oms }) {
    if (!eigenaar(iban, codenaam)) return { status: 404, error: 'De rekening bestaat niet.' };
    const c = Math.round(Number(centen));
    if (!Number.isFinite(c) || c < 100) return { status: 400, error: 'Storten kan vanaf 1 euro.' };
    const cl = bankregie.bankClearing();
    let via = route;
    if (via === 'auto') via = cl.eigen ? 'eigen' : 'kaart';
    if (via === 'eigen' && !cl.eigen) return { status: 409, error: 'De eigen bank clearet nu niet; zet de knop verder.' };
    if (via === 'kaart' && !cl.kaart) return { status: 409, error: 'De kaart-rails staan uit; de eigen bank clearet.' };
    return metIdem(idem ? 'stort:' + iban + ':' + idem : null, 'stort|' + iban + '|' + c + '|' + via, async () => {
      /* De kaart loopt via de betaalwaarheid, en daar schrijft de afhandelaar
         bij (./stortwaarheid.js); hier blijft alleen de eigen emissie. */
      if (via === 'kaart') return stort.viaKaart({ iban, centen: c, idem, oms });
      const ref = 'eigen';
      const b = await boekAsync({ van: 'extern:emissie', naar: iban, centen: c, soort: 'storting', oms: oms || 'Storting', ref });
      if (b.error) { bankregie.bankClearingMislukt('emissie-boek'); return b; }
      bankregie.bankClearingGelukt(); // een geslaagde eigen-clearing wist de mislukt-teller
      seintje(rekMeta(iban).codenaam);
      return { ok: true, iban, via, saldoCenten: saldoVan(iban), gestort: c };
    }, { geld: 'stort geld op een rekening' });
  }

  /* Interne overboeking tussen twee rekeningen (direct, geen kosten).

     De idem-sleutel stond hier NIET, en dat is precies wat de idemproef vond
     (TAKEN.md 4.57): een retry na een timeout boekte het bedrag nog een keer
     naar de tegenrekening. De kop van dit bestand belooft idempotentie op de
     CLEARENDE paden -- storten en sepa -- en die belofte klopte; een interne
     overboeking viel er alleen buiten en niemand had dat opgeschreven.

     De afdruk draagt de geld-bepalende velden en NIET de omschrijving: een
     andere tekst is geen ander verzoek en mag geen 409 geven (zie de kop van
     ../../lib/idem.js).

     `poort` (hier en bij sepaUit) houdt NIEUW werk tegen en laat een herhaling
     door (../../lib/idem-nieuwwerk.js): zo vraagt ./entiteit.js wat er van een
     eerdere betaling werd, zonder dat er iets kan worden geboekt. */
  async function overboek({ vanIban, naarIban, centen, oms, codenaam, idem, poort }) {
    if (!eigenaar(vanIban, codenaam)) return { status: 404, error: 'De bronrekening bestaat niet.' };
    if (!rekMeta(naarIban)) return { status: 404, error: 'De tegenrekening bestaat niet.' };
    const c = Math.round(Number(centen));
    return metIdem(idem ? 'overboek:' + vanIban + ':' + idem : null, 'overboek|' + vanIban + '|' + naarIban + '|' + c, async () => {
      const b = await boekAsync({ van: vanIban, naar: naarIban, centen: c, soort: 'overboeking', oms: oms || 'Overboeking' });
      if (b.error) return b;
      seintje(rekMeta(vanIban).codenaam);
      seintje(rekMeta(naarIban).codenaam);
      return { ok: true, saldoCenten: saldoVan(vanIban), boeking: b.boeking };
    }, { geld: 'boekt van de ene rekening naar de andere', poort });
  }

  /* Uitgaande SEPA naar een externe bank, achter de betaal-naad (payout). Een
     eventueel tarief (boardroom) gaat naar rtg:reserve. */
  async function sepaUit({ iban, codenaam, centen, naarIban, begunstigde, oms, idem, poort }) {
    if (!eigenaar(iban, codenaam)) return { status: 404, error: 'De rekening bestaat niet.' };
    const c = Math.round(Number(centen));
    if (!Number.isFinite(c) || c < 100) return { status: 400, error: 'Een SEPA-overboeking is minimaal 1 euro.' };
    const dest = String(naarIban || '').replace(/\s/g, '').toUpperCase();
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(dest)) return { status: 400, error: 'Vul een geldig IBAN in.' };
    const fooi = bankregie.bankTarief('sepaUitCenten');
    return naVastleggen(ctx.opdrachten, await metIdem(idem ? 'sepa:' + iban + ':' + idem : null, 'sepa|' + iban + '|' + c + '|' + dest, async () => {
      // bedrag en tarief samen: anders gaat de betaling weg en blijft het tarief liggen
      if (fooi > 0 && saldoVan(iban) - c - fooi < ctx.bodem(iban)) return { status: 402, error: 'Er staat te weinig op de rekening voor het bedrag en het tarief samen.' };
      const b = await boekAsync({ van: iban, naar: 'extern:sepa', centen: c, soort: 'sepa-uit', oms: oms || ('SEPA naar ' + dest), ref: dest });
      if (b.error) return b;
      let tariefRef = null;
      if (fooi > 0) {
        const t = await boekAsync({ van: iban, naar: 'rtg:reserve', centen: fooi, soort: 'tarief', oms: 'SEPA-tarief' });
        if (!t.error) tariefRef = t.boeking.id;
      }
      /* Eerst de opdracht VASTLEGGEN, dan pas de rail bellen. Hier stond een
         aanroep met een lege catch eronder: mislukte de payout, dan was het
         geld van de rekening af, stond het op extern:sepa, sloot het grootboek
         netjes en gebeurde er buiten RTG nooit meer iets. Nu overleeft de
         opdracht de mislukking en zelfs een herstart; ../betaalopdracht.js
         probeert hem opnieuw met dezelfde sleutel en boekt terug als de rail
         het blijft weigeren. */
      const op = ctx.opdrachten.maak({
        soort: 'sepa-uit', rail: 'betaalnaad', centen: c, bron: iban, bestemming: dest,
        begunstigde: begunstigde || '', oms: oms || 'RTG Bank SEPA', ledgerRef: b.boeking.id,
        tariefCenten: tariefRef ? fooi : 0, tariefRef,
        idemSleutel: 'bank-sepa:' + iban + ':' + (idem || b.boeking.id)
      });
      seintje(rekMeta(iban).codenaam);
      /* Wat het lid te horen krijgt is nu de waarheid en niet "gelukt": de
         opdracht staat, maar of hij bij de bank van de ontvanger is aangekomen
         weten we hier nog niet. Vandaar de status erbij. */
      return { ok: true, saldoCenten: saldoVan(iban), overgemaakt: c, tarief: tariefRef ? fooi : 0, naar: dest,
        opdrachtId: op.id, opdrachtStatus: op.status };
    }, { geld: 'stuurt geld het huis uit, naar een IBAN buiten RTG', poort }));
  }

  return { bankStorten: storten, bankOverboek: overboek, bankSepaUit: sepaUit };
};

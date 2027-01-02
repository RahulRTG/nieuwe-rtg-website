/* RTG Pay, opladen via de betaalwaarheid (MONEY-012, de inkomende kant).

   WAAROM. laadOp riep hier een kale betaal.maakBetaling aan, en daarmee zaten
   er drie gaten in het enige pad waar geld van buiten de wallet in komt:
     - zonder `idem` was de providersleutel bij elke poging anders, dus een
       herhaling na een verloren antwoord belastte de kaart twee keer;
     - bij een fout werd er NIETS vastgelegd, dus de eerste betaling werd nooit
       bijgeschreven en niemand wist dat hij bestond;
     - een wachtende betaling ging naar kaartWachtend, zonder veegronde en met
       een stille wis boven de 20.000 rijen.
   kern/betaalwaarheid legt de betaling vast VOOR de aanroep, gebruikt een
   vaste sleutel en vraagt na wat geen uitsluitsel gaf (./hervat.js daar).

   DIT BESTAND is de afhandelaar: de enige plek waar een bevestigde oplading
   wordt bijgeschreven, of hij nu meteen, via een webhook of via de veegronde
   bevestigd werd. Precies een keer:
     - `w.geboekt` is een geheugensteun en GEEN bewijs: kern/pay/opslag.js
       schrijft alleen de pay-collecties, dus de bijschrijving en deze
       afhandeling committen APART. Stond hier eerst dat ze samen gingen, en
       een `kill -9` ertussen plus de herhaalde webhook schreef de oplading
       twee keer bij (test/oplaadwebhook-crash.test.js);
     - het bewijs is de economische sleutel `pay-oplaad:<sha256 van w.id>`: in
       motorstand ontdubbelt de motor erop, in het JS-grootboek commit hij in
       dezelfde transactie als de saldi;
     - een boeking die een fout TERUGGEEFT heeft niets geboekt, dus dan gaat het
       bewijs weg; een boeking die GOOIT kan in het geheugen al gelopen zijn.
       Dan beslist het grootboek zelf: staat de regel er, dan blijft het bewijs
       staan, en anders moet de volgende ronde het gewoon opnieuw doen. De
       sleutel zorgt dat dat nooit twee keer bijschrijft.

   WISTE HET LID INTUSSEN ZIJN ACCOUNT (`context.lidWeg`, kern/vergeten/betaalsporen.js), dan is er
   geen saldo meer om bij te schrijven. Het geld gaat dan terug naar de betaalmethode waar het vandaan
   kwam. Stond het al op het saldo voor hij wegging, dan blijft het daar: de geldcode haalt het op. */
'use strict';

module.exports = function hangOplaadwaarheid({ betaalWaarheid, oplaadAfronden, staatInBoeken, alGeboekt, nu }) {
  if (!betaalWaarheid) return;
  async function lidWeg(w) {
    const al = await alGeboekt(w);
    if (al && al.ok) return;
    if (!al || al.onbekend !== true) throw new Error('Niet zeker of deze oplading al was bijgeschreven; er gaat nog niets terug.');
    const id = w.id;
    try { await betaalWaarheid.terugbetalen(id, { centen: w.centen, reden: 'RTG-account opgeheven', idem: 'lidweg-' + id }); }
    catch (e) { if (!bijMens(betaalWaarheid.van(id))) throw e; } // de ronde probeert het opnieuw, met dezelfde sleutel
    return { terug: true };
  }
  // op controle, of vastgelopen bij de bank: dan staat hij al op de lijst van de betaalkamer
  const bijMens = r => !!r && (r.status === 'CONTROLE_NODIG' || (r.terugbetaalOpdrachten || []).some(o => o.escalatie));
  betaalWaarheid.registreerAfhandeling('pay-oplaad', async (w) => {
    if (w.geboekt) return;
    const c = w.context || {};
    if (c.lidWeg) return lidWeg(w);
    w.geboekt = { at: nu() };
    // de sleutel volgt in oplaadAfronden uit w.id: `pay-oplaad:<sha256>`
    let r;
    try { r = await oplaadAfronden({ codenaam: c.codenaam, centen: w.centen, oms: c.oms, ref: w.id }); }
    catch (e) { if (staatInBoeken && !staatInBoeken(w.id)) delete w.geboekt; throw e; }
    if (r && r.error) { delete w.geboekt; throw new Error(r.error); }
  });
};

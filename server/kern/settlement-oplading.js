/* Een OPLADING van de RTG Pay-wallet. Deze tak ontbrak, en daarmee viel de
   hele oplaad-stroom bij een echte aanbieder in het niets: de kaart werd
   afgeschreven, de wallet nooit bijgeschreven, en de webhook antwoordde
   200 ok. Zelfde blinde vlek als bij de facturen (./settlement.js) -- in demostand
   is een betaling meteen 'betaald' en komt de code hier niet eens langs.

   Het bijschrijven gaat door DEZELFDE boeking als de directe oplading
   (payOplaadAfronden in kern/pay). Sinds MONEY-012 komt hier alleen nog een
   oude kaartWachtend-rij langs; nieuwe lopen via
   kern/pay/oplaadwaarheid.js. */
'use strict';
module.exports = ({ log, payOplaadAfronden, payIbanBevestigd }) => async function oplading(ctx, betaling) {
  if (!payOplaadAfronden) { (log && log.error || console.error)('[settlement] oplading kan niet worden bijgeschreven: de betaalkern ontbreekt', { id: betaling && betaling.id }); return { status: 500, error: 'Betaalkern ontbreekt.' }; }
  try {
    const r = await payOplaadAfronden({ codenaam: ctx.codenaam, centen: betaling.centen, oms: ctx.oms, ref: betaling.id });
    if (r && r.error) { (log && log.error || console.error)('[settlement] oplading NIET bijgeschreven: ' + r.error, { id: betaling && betaling.id }); return r; }
    /* HET BETALER-IBAN BEVESTIGEN, als de aanbieder het meestuurde. Heeft dit
       lid dezelfde rekening als uitbetaalrekening ingesteld, dan is die
       daarmee bewezen van hem en vervalt de wachttijd: hij haalt zijn geld
       terug naar de rekening waarvandaan het kwam.

       Dit ZET geen rekening -- het bevestigt er alleen een die het lid zelf
       heeft ingevoerd (kern/pay/uitbetaalrekening.js weigert als het IBAN niet
       overeenkomt). Zou een providerantwoord een bestemming kunnen aanmaken,
       dan is een nagebootste melding genoeg om geld om te leiden.

       Buiten de foutafhandeling van de boeking om, en met opzet: een mislukte
       bevestiging is een gemiste versnelling, geen verloren cent. De oplading
       laten mislukken omdat een comfortstap niet lukte, zou het lid zijn geld
       kosten voor een detail. */
    if (payIbanBevestigd && betaling.betalerIban && ctx.userId) {
      try { payIbanBevestigd({ userId: ctx.userId, iban: betaling.betalerIban }); }
      catch (e) { /* comfort, geen geld */ }
    }
    return { ok: true };
  } catch (e) {
    (log && log.error || console.error)('[settlement] oplading NIET bijgeschreven: ' + e.message, { id: betaling && betaling.id });
    return { status: 500, error: 'Oplading kon niet worden bijgeschreven.' };
  }
};

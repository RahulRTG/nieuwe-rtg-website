/* De betaalopdracht, deel "beurt": wie mag deze opdracht NU bij de rail aanbieden.
   Een proces tegelijk, en alleen zolang aanbieden nog veilig is. De stappen eromheen
   staan in ./inzending.js. */
'use strict';
const { randomUUID } = require('node:crypto');
// langer dan een rail mag zwijgen; daarna is wie de beurt had er niet meer
const BEURT_MS = 300000;
/* Zo lang mag een poging die MISSCHIEN is aangekomen met dezelfde sleutel opnieuw worden
   aangeboden. Een rail onthoudt een sleutel niet voor altijd (Stripe: 24 uur); na die tijd is
   een herhaling een tweede betaling. Ruim daaronder dus, en daarna alleen nog navragen. */
const SLEUTEL_MS = 20 * 3600000;

module.exports = (ctx) => {
  const { save, nu, klacht, publiek, zet, STATUS, AF } = ctx;

  function neemBeurt(id) {
    const o = ctx.vind(id);
    if (!o) return { beeld: { status: 404, error: 'Die betaalopdracht bestaat niet.' } };
    if (AF.has(o.status) || (o.beurt && o.beurt.tot > nu())) return { beeld: publiek(o) };
    const voor = o.status;
    if (o.beurt) o.misschienVerstuurd = true;
    /* Aangenomen is aangenomen: dan is er niets aan te bieden, alleen na te vragen (./navraag.js). */
    if (o.status === STATUS.INGEDIEND) return { beeld: publiek(o) };
    if (o.misschienVerstuurd && nu() - (o.eersteVerzondAt || o.at) >= SLEUTEL_MS) {
      delete o.beurt;
      zet(o, STATUS.ONBEKEND, { volgendeAt: null });
      save();
      klacht('te lang geleden om veilig opnieuw aan te bieden; alleen de rail of het afschrift kan dit sluiten', { id: o.id });
      return { beeld: publiek(o) };
    }
    const wasAangenomen = !!o.settlementRef;
    // met de hand opnieuw: terug naar "geboekt", want de rail heeft nog niets aangenomen
    if (o.status === STATUS.MISLUKT) { o.status = STATUS.GEBOEKT; o.pogingen = 0; }
    if (!o.misschienVerstuurd) o.eersteVerzondAt = nu();
    o.pogingen += 1;
    o.laatstePogingAt = nu();
    o.beurt = { id: randomUUID(), tot: nu() + BEURT_MS };
    save();
    return { mag: true, id: o.id, beurt: o.beurt.id, voor, wasAangenomen, opdracht: Object.assign({}, o) };
  }

  return { neemBeurt };
};

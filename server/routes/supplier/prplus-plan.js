/* EEN POST ERBIJ OP DE PLANNING VAN DE PR-KAMER (./prplus.js), EN DEZELFDE NOOIT TWEE KEER.

   Een dubbele klik, een tweede tabblad of een verzoek dat nog eens wordt gestuurd is geen
   tweede post. Gelijk is: dezelfde soort, tekst, titel, einddatum en foto, op hetzelfde
   moment. Alleen wat op de planning staat telt: wat is tegengehouden gaat nergens heen, en
   mag dus wel opnieuw. De marketingbalie zet in dezelfde planning en vraagt met `staatAl`
   hetzelfde (./salon/voorbalie.js).

   KIJKEN EN NEERZETTEN IS EEN HANDELING, dezelfde als die van de klok (kern/salon/gepland.js).
   Met PostgreSQL legt een verzoek pas vast bij zijn antwoord, tegen de stand waarmee het
   begon: twee verzoeken tegelijk zagen elkaars post dan niet, en zetten hem er allebei neer.
   Hier wacht het tweede even, en krijgt het de post van het eerste terug. */
'use strict';

const MAX_GEPLAND = 20;
const INHOUD = ['soort', 'tekst', 'titel', 'geldigTot', 'photo', 'publiceerOp'];
const inhoud = (c) => JSON.stringify(INHOUD.map((v) => c[v] || null));
const staatAl = (lijst, c) => lijst.find((x) => x && x.status === 'gepland' && inhoud(x) === inhoud(c));

/* Geeft { campagne }, met stondAl als hij er al stond, of { error } als de planning vol is. */
module.exports = Object.assign(({ salonZaak }) => (code, c) => salonZaak.legGeplandVast((data) => {
  const lijst = Array.isArray(data.campagnes[code]) ? data.campagnes[code] : [], zelfde = staatAl(lijst, c);
  if (zelfde) return { campagne: zelfde, stondAl: true };
  if (lijst.filter((x) => x && x.status === 'gepland').length >= MAX_GEPLAND) return { error: 'Maximaal ' + MAX_GEPLAND + ' geplande campagnes tegelijk.' };
  data.campagnes[code] = [...lijst, c];
  return { campagne: c };
}), { staatAl });

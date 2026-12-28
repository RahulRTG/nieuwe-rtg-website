/* DE TERUGBETAALOPDRACHT: welke hoort bij deze vraag, welke bij dit bericht van de bank, en wanneer mag dezelfde
   vraag nog eens (./terug.js).

   De sleutel volgt uit de vraag, dus twee keer vragen is een opdracht. Een uitzondering: zag een mens dat het geld
   niet terug is, en gaf de bank nooit een kenmerk, dan is die opdracht afgedaan. Dezelfde vraag is daarna een nieuwe
   opdracht met een eigen sleutel, want de oude kan de bank al vergeten zijn. Weigerde de bank zelf, dan blijft de
   opdracht op controle staan (eigenaarsbesluit van 19 oktober 2026, ./controle.js). */
'use strict';
const ACTIEF = new Set(['VASTGELEGD', 'BIJ_PROVIDER']);

module.exports = ({ hash, definitiefBetaald, gesprek }) => {
  function opdrachten(r) {
    if (!Array.isArray(r.terugbetaalOpdrachten)) r.terugbetaalOpdrachten = [];
    return r.terugbetaalOpdrachten;
  }
  const afgedaan = op => op.status === 'CONTROLE_NODIG' && !op.providerRefundId && !!op.mens && op.mens.uitkomst === 'niet-terug';
  /* Afgedaan, en de controle van de betaling is ook afgerond: er mag weer iets terug. */
  const vrij = (r, op) => !!r && !!op && afgedaan(op) && definitiefBetaald(r.status);

  function bijVraag(r, invoer, centen) {
    const eigen = String(invoer.idem || '').trim();
    const grond = eigen ? 'idem:' + hash(eigen) : 'stand:' + (r.terugbetaaldCenten || 0) + ':' + centen;
    const basis = 'terug:' + r.id + ':' + hash(grond).slice(0, 24);
    for (let n = 1; ; n++) {
      const sleutel = n === 1 ? basis : basis + ':' + n, op = opdrachten(r).find(x => x.idemSleutel === sleutel);
      if (!op || !afgedaan(op)) return { sleutel, op };
    }
  }

  /* Bij een bericht van de bank: op kenmerk, en anders op bedrag. Sloot een mens er een af voordat het bericht kwam,
     dan gaat het bericht daarover en niet over ander geld, ook als die mens het geld nog niet zag; tenzij er nu
     een gesprek over hetzelfde bedrag loopt. */
  function bijBericht(r, invoer) {
    const lijst = opdrachten(r), kenmerk = String(invoer.providerRefundId || '');
    if (invoer.opdrachtId) return lijst.find(x => x.id === invoer.opdrachtId) || null;
    const eigen = kenmerk && lijst.find(x => x.providerRefundId === kenmerk);
    if (eigen) return eigen;
    const zelfde = lijst.filter(x => x.centen === Math.round(Number(invoer.centen)));
    const actief = zelfde.filter(x => ACTIEF.has(x.status));
    const gezien = kenmerk && zelfde.find(x => x.mens && !x.providerRefundId && !ACTIEF.has(x.status));
    if (gezien && !actief.some(gesprek.bezig)) return gezien;
    return actief.length === 1 ? actief[0] : null;
  }

  return { ACTIEF, opdrachten, bijVraag, bijBericht, vrij };
};

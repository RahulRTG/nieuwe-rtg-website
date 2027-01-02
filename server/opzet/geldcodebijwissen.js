/* DE GELDCODE BIJ HET WISSEN VAN EEN ACCOUNT (../kern/pay/geldcode.js). Het lid krijgt hem in de
   vraag VOORAF en stuurt hem mee als het doorgaat: valt het antwoord op het wissen weg, dan heeft hij
   de code al. Een oud scherm stuurt hem niet mee en krijgt hem in dat antwoord. */
'use strict';
// dag-maand-jaar in cijfers, in elke taal leesbaar
const dag = iso => new Date(iso).toLocaleDateString('sv', { timeZone: 'Europe/Amsterdam' }).split('-').reverse().map(Number).join('-');
const euro = c => '\u20AC ' + (c / 100).toFixed(2).replace('.', ',');

module.exports = (kern) => {
  const van = sessie => kern.liveCodename(sessie), code = () => kern.pay.geldcode;
  return Object.freeze({
    vooraf(sessie) {
      const s = code().stand(van(sessie));
      if (!s.nodig) return null;
      const zinnen = [];
      if (s.centen) zinnen.push('Er staat nog ' + euro(s.centen) + ' op uw RTG-saldo. Maak het eerst op, of bewaar de geldcode hieronder: daarmee zet u het later op het saldo van een nieuw RTG-account.');
      else zinnen.push('Bewaar de geldcode hieronder: staat er straks toch nog geld op uw RTG-saldo, dan haalt u het daarmee op.');
      if (s.open) zinnen.push('Een oplading van u is nog niet bevestigd. Blijkt later dat er is afgeschreven, dan gaat het geld terug naar de betaalmethode die u gebruikte.');
      zinnen.push('De code is geldig tot ' + dag(code().geldigTot()) + '. Wij bewaren de code niet; raakt u hem kwijt, dan kunnen wij u het geld niet meer geven.');
      return { zin: zinnen.join(' '), geldcode: code().nieuw() };
    },
    async leg(sessie, gekregen) {
      const wie = van(sessie), mee = code().geldig(gekregen) ? gekregen : null;
      if (!mee && !code().stand(wie).nodig) return null;
      const geldcode = mee || code().nieuw();
      await code().leg(wie, geldcode);
      return geldcode;
    }
  });
};

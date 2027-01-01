/* WAT IEMAND HOORT VOOR HIJ ZIJN ACCOUNT WIST, als er nog geld van hem onderweg is (besluit
   van 31 december 2026). Elk domein zegt zelf wat er openstaat:
     - een betaling zonder bevestiging: blijkt later dat er toch is afgeschreven, dan bestaat
       zijn rekening niet meer en kan er niets naar terug;
     - geld dat nog terug moet en niet kon, meestal omdat de zaak te weinig saldo heeft.
   RTG Thuis voegt zijn eigen zinnen toe (../kern/thuis/geldrest.js). Wat RTG Pay al bevestigt
   staat hier niet: dat gaat voor het wissen vanzelf terug (./geldvoorvertrek.js).

   Het is een waarschuwing en geen slot: daarna mag hij gewoon weg. Kan een domein het niet
   zeggen, dan zegt de zin dat, want stilte zou hier "niets aan de hand" betekenen. */
'use strict';
const MAX = 5;
const rij = (d, c) => d.slice(0, MAX).join(', ') + (d.length > MAX ? ' en ' + (d.length - MAX) + ' andere' : '') + c;

module.exports = (kern) => {
  const BRONNEN = [
    ({ key }) => kern.podiumEvenement.onzeker(key),
    ({ key }) => kern.mall.winkelOrders.onzeker(key),
    ({ key }) => kern.modebezorgLid.mbGeld.onzeker(key),
    ({ key }) => kern.ervaringLid.tafelHerstel.geld.onzeker(key),
    ({ key }) => kern.ervaringLid.betaalNaloop.onzeker(key),
    ({ key }) => kern.mobiliteitKlok.ritNaloop.onzeker(key),
    ({ codenaam }) => kern.rtfos.winkel.naloop.onzeker(codenaam)
  ];
  return (session) => {
    const wie = { key: session.key, codenaam: kern.liveCodename(session) }, zinnen = [], open = [];
    let stil = false;
    for (const bron of BRONNEN) {
      try { open.push(...bron(wie)); } catch (e) { stil = true; console.warn('[vertrek] een domein kon niet zeggen wat er openstaat:', e && e.message); }
    }
    const onzeker = open.filter(x => !x.tekort).map(x => x.wat), tekort = open.filter(x => x.tekort).map(x => x.wat);
    if (onzeker.length) zinnen.push('Uw betaling is nog niet bevestigd voor: ' + rij(onzeker, '. ') + 'Blijkt later toch dat er is afgeschreven, dan kunnen wij dat zonder account niet terugboeken. Wacht liever tot dit duidelijk is.');
    if (tekort.length) zinnen.push('U krijgt nog geld terug voor: ' + rij(tekort, '. ') + 'Lukt dat niet voordat u weggaat, bijvoorbeeld omdat de zaak te weinig saldo heeft, dan kunnen wij het later niet meer overboeken.');
    const thuis = kern.thuis.thuisGeldBijWissen(wie.codenaam);
    if (thuis) zinnen.push(thuis);
    if (stil) zinnen.push('Wij konden niet alles nakijken. Het kan zijn dat er nog een betaling van u openstaat; probeer het liever later opnieuw.');
    return zinnen.length ? zinnen.join(' ') : null;
  };
};

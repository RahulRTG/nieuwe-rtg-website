/* Herkomstmeldingen voor vaste taalhulp en de handmatige vertaalroute. */
(function () {
  'use strict';
  function handmatigeVertaling(d) {
    var kaart = d && d.werkkaart || {}, stappen = (kaart.volgende || []).map(function (stap) {
      return String(stap && stap.label || '').trim(); }).filter(Boolean);
    return 'Handmatige route: ' + (kaart.titel || 'Controleer de bronzin') + '. ' +
      (kaart.tekst || 'Deze vrije tekst is niet automatisch vertaald.') +
      (stappen.length ? ' Volgende stap: ' + stappen.join(' Daarna: ') : '');
  }
  function vertaalHerkomst(d) {
    if (!d) return '';
    if (d.handmatig === true && d.werkkaart) return handmatigeVertaling(d);
    if (d.ai === false && d.modus === 'woordenboek') return 'Vaste taalhulp: deze vertaling komt uit het woordenboek, niet uit een model.';
    if (d.ai === false && d.modus === 'handmatig') return 'Handmatige route: deze vrije tekst is niet automatisch vertaald.';
    return '';
  }
  window.RTGVertaalHerkomst = vertaalHerkomst;
})();

/* RTG Werk OS (scherm): de tweede helft van de handelingenlijst. Zelfde vorm en zelfde regels
   als ./handelingen.js; die zat aan zijn maat. Hier staat wat over MODULES HEEN kijkt: wat hangt
   waaraan vast, hoe stond het toen, en waar komt een stuk werk vandaan. */
(function () {
  'use strict';
  var H = window.RTGWerkHandelingen;
  var SOORT = ['type', 'Soort', 'keuze:project,taak,klant,kans,contract,besluit,ticket,storing,release,apparaat,licentie,kennis', '9rem'];
  var WERK = ['soort', 'Soort', 'keuze:ticket,taak', '8rem'];
  H.samenhang = [
    ['Wat hangt hieraan vast', '/api/bedrijf/wandel', [SOORT, ['id', 'Welke', 'kies:@type'], ['diepte', 'Hoeveel stappen', 'keuze:2,1,3,4', '6rem']], 'wandel'],
    ['Hoe stond dit op een datum', '/api/bedrijf/toen/object', [SOORT, ['id', 'Welke', 'kies:@type'], ['datum', 'Op welke dag', 'datum', '9rem']], 'toen'],
    ['Waar komt dit werk vandaan', '/api/bedrijf/herkomst/open', [WERK, ['id', 'Welk werk', 'kies:@soort']], 'herkomst'],
    ['Herkomst vastleggen', '/api/bedrijf/herkomst/zet', [WERK, ['id', 'Welk werk', 'kies:@soort'], ['ref', 'RTG-verwijzing, zoals rtg://zaak/…', 'tekst']]]
  ];
  H.besluit.push(['Onderwerp van een besluit terugtrekken', '/api/bedrijf/besluit/raakt-terug',
    [['besluitId', 'Besluit', 'kies:besluit'], ['koppelId', 'Welk onderwerp', 'kies:raakt@besluitId'], ['reden', 'Waarom hoort het er niet bij', 'tekst']]]);
})();

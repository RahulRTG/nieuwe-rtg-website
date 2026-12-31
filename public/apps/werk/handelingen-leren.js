/* RTG Werk OS (scherm): LEREN VAN STORINGEN, de lus die een storing een betere werkwijze laat
   worden. Zelfde vorm als ./handelingen.js; hoe een rij de vorm van de server krijgt en hoe een
   antwoord eruitziet, staat in ./leren.js. In de volgorde waarin het gebeurt:
   les vastleggen -> voorstel en stemming (Besluiten) -> artikel vernieuwen -> later terugzien. */
(function () {
  'use strict';
  window.RTGWerkHandelingen.leren = [
    ['Les uit een storing vastleggen', '/api/bedrijf/loop/incident/observe', [['incidentId', 'Storing', 'kies:storing'], ['title', 'De les in één zin', 'tekst'], ['text', 'Wat gebeurde er en waarom', 'lang'], ['dag', 'Wanneer zag u dit', 'datum', '9rem'],
      ['draaiboek', 'Bij draaiboek (optioneel)', 'kies:draaiboek'], ['bewijs', 'Controleert deze wijziging (optioneel)', 'kies:wijziging'], ['assessment', 'Hielp die wijziging (optioneel)', 'keuze:,improved=Ja,not-improved=Nee,mixed=Deels,unmeasurable=Niet te zeggen', '9rem']]],
    ['Lessen bekijken en een wijziging voorstellen', '/api/loop/observation/inbox', [], 'lessen'],
    ['Werkwijze vernieuwen na een besluit', '/api/bedrijf/loop/procedure/change', [['decisionId', 'Aangenomen besluit', 'kies:besluit-procedure'], ['title', 'Titel', 'tekst'], ['text', 'De nieuwe tekst', 'lang'], ['validUntil', 'Geldig tot', 'datum', '9rem']]],
    ['Draaiboek vernieuwen na een besluit', '/api/bedrijf/loop/runbook/change', [['decisionId', 'Aangenomen besluit', 'kies:besluit-runbook'], ['title', 'Titel', 'tekst'], ['text', 'De nieuwe tekst', 'lang'], ['validUntil', 'Geldig tot', 'datum', '9rem']]],
    ['Welke les zit er achter deze werkwijze', '/api/loop/recall/present', [['artikel', 'Artikel', 'kies:kennis']], 'terugzien'],
    ['Les intrekken', '/api/bedrijf/loop/incident/lifecycle', [['les', 'Les', 'kies:les'], ['status', 'Hoe', 'keuze:deleted=Verwijderen,anonymized=Anoniem maken,expired=Verlopen', '9rem'], ['reason', 'Waarom', 'tekst']]],
    ['Wat hebben we aangepast', '/api/loop/proof', [], 'aangepast']
  ];
})();

/* Bestaande modulehandelingen; uitvoering en bevestiging blijven in acties.js. */
(function () {
  'use strict';
  window.RTGWerkActieregister = {
    projecten: [
      ['Nieuw project', '/project/maak', [['naam', 'Naam', 'tekst'], ['werkvorm', 'Werkvorm', 'keuze:algemeen,software,stadsuitrol,horeca-implementatie,school-implementatie,juridisch,campagne,expansie'], ['budget', 'Budget', 'getal', '7rem'], ['uurtarief', 'Uurtarief', 'getal', '7rem']]],
      ['Nieuwe taak', '/api/bedrijf/taak/maak', [['titel', 'Wat moet er gebeuren', 'tekst'], ['wie', 'Voor wie', 'tekst', '9rem'], ['deadline', 'Deadline', 'tekst', '8rem'], ['prioriteit', 'Prioriteit', 'keuze:normaal,laag,hoog,kritiek', '8rem']]],
      ['Taak verplaatsen', '/taak/kolom', [['taakId', 'Taak-id', 'tekst', '9rem'], ['kolom', 'Naar kolom', 'keuze:te doen,bezig,review,klaar', '9rem']]],
      ['Uren schrijven', '/taak/uren', [['taakId', 'Taak-id', 'tekst', '9rem'], ['uren', 'Uren', 'getal', '6rem']]]
    ],
    kennis: [
      ['Artikel schrijven', '/kennis/schrijf', [['titel', 'Titel', 'tekst'], ['tekst', 'Tekst', 'lang'], ['soort', 'Soort', 'keuze:procedure,handleiding,beleid,onboarding,architectuurbesluit,verkoop,product,faq,lessons learned,nieuws'], ['geldigTot', 'Geldig tot', 'tekst', '8rem']]],
      ['Nagekeken', '/kennis/nagekeken', [['artikelId', 'Artikel-id', 'tekst', '9rem'], ['geldigTot', 'Nieuwe datum', 'tekst', '8rem']]]
    ],
    klanten: [
      ['Klant vastleggen', '/klant/zet', [['naam', 'Naam', 'tekst'], ['branche', 'Branche', 'tekst', '9rem'], ['land', 'Land', 'tekst', '5rem']]],
      ['Product koppelen', '/klant/product', [['klantId', 'Klant-id', 'tekst', '9rem'], ['product', 'Product', 'keuze:horeca-os,school-os,werk-os,betalingen,communicatie,bezorging,consument'], ['verwijzing', 'Code daar', 'tekst', '9rem']]],
      ['Nieuwe kans', '/kans/maak', [['klantId', 'Klant-id', 'tekst', '9rem'], ['titel', 'Waarover', 'tekst'], ['bedrag', 'Bedrag', 'getal', '7rem']]],
      ['Kans verzetten', '/kans/fase', [['kansId', 'Kans-id', 'tekst', '9rem'], ['fase', 'Fase', 'keuze:gesprek,demo,offerte,gewonnen,verloren', '8rem'], ['bedrag', 'Bedrag', 'getal', '7rem'], ['reden', 'Reden', 'tekst']]]
    ],
    service: [
      ['Ticket aanmaken', '/ticket/maak', [['onderwerp', 'Onderwerp', 'tekst'], ['prioriteit', 'Prioriteit', 'keuze:normaal,kritiek,hoog,laag', '8rem'], ['melder', 'Melder', 'tekst', '9rem']]],
      ['Reageren', '/ticket/reageer', [['ticketId', 'Ticket-id', 'tekst', '9rem'], ['tekst', 'Antwoord', 'lang']]],
      ['Sluiten', '/ticket/sluit', [['ticketId', 'Ticket-id', 'tekst', '9rem'], ['oplossing', 'Hoe opgelost', 'lang']]]
    ],
    bouw: [
      ['Issue melden', '/issue/maak', [['titel', 'Titel', 'tekst'], ['soort', 'Soort', 'keuze:bug,wens,schuld,beveiliging', '8rem'], ['ticketId', 'Uit ticket', 'tekst', '9rem']]],
      ['Release vastleggen', '/release/maak', [['versie', 'Versie', 'tekst', '7rem'], ['omgeving', 'Omgeving', 'keuze:test,ontwikkel,acceptatie,productie', '9rem'], ['toetsenGedraaid', 'Toetsen gedraaid', 'getal', '8rem'], ['toetsenGezakt', 'Gezakt', 'getal', '6rem'], ['goedgekeurdDoor', 'Goedgekeurd door', 'tekst', '10rem']]],
      ['Vlag zetten', '/vlag/zet', [['naam', 'Naam', 'tekst', '9rem'], ['opruimen', 'Opruimen op', 'tekst', '8rem'], ['aanIn', 'Aan in', 'keuze:,ontwikkel,test,acceptatie,productie', '9rem']]]
    ],
    it: [
      ['Apparaat vastleggen', '/apparaat/zet', [['soort', 'Soort', 'keuze:laptop,telefoon,tablet,monitor,toegangspas,sleutel,overig', '9rem'], ['nummer', 'Nummer', 'tekst', '9rem'], ['model', 'Model', 'tekst', '9rem'], ['versleuteld', 'Versleuteld', 'vink']]],
      ['Uitgeven', '/apparaat/uitgeven', [['apparaatId', 'Apparaat-id', 'tekst', '9rem'], ['lidId', 'Lid-id', 'tekst', '9rem']]],
      ['Innemen', '/apparaat/innemen', [['apparaatId', 'Apparaat-id', 'tekst', '9rem']]],
      ['Uitdienststap', '/uitdienst/stap', [['lidId', 'Lid-id', 'tekst', '9rem'], ['stap', 'Stap', 'keuze:accounts geblokkeerd,sessies beeindigd,sleutels ingetrokken,apparaten terug,bestanden overgedragen,toegang bij klanten verwijderd']]]
    ],
    recht: [
      ['Contract vastleggen', '/contract/zet', [['titel', 'Titel', 'tekst'], ['wederpartij', 'Wederpartij', 'tekst', '10rem'], ['soort', 'Soort', 'keuze:klant,leverancier,arbeid,huur,licentie,verwerkers,geheimhouding,verzekering,vergunning,overig', '9rem'], ['medewerkerId', 'Medewerker-id (arbeid, optioneel)', 'tekst'], ['employmentId', 'Dienstverband-id (optioneel)', 'tekst'], ['begint', 'Begint', 'tekst'], ['eindigt', 'Eindigt', 'tekst', '8rem'], ['opzegtermijnDagen', 'Opzegtermijn (dagen)', 'getal', '8rem']]],
      ['Tekenen', '/contract/teken', [['contractId', 'Contract-id', 'tekst', '9rem'], ['partij', 'Namens', 'keuze:wij,wederpartij', '8rem'], ['naam', 'Naam', 'tekst', '9rem']]],
      ['Opzeggen', '/contract/opzeggen', [['contractId', 'Contract-id', 'tekst', '9rem'], ['reden', 'Reden', 'tekst']]]
    ],
    besluit: [
      ['Voorstel indienen', '/besluit/maak', [['titel', 'Titel', 'tekst'], ['soort', 'Soort', 'keuze:overig,product,investering,prijs,lancering,beveiliging,personeel,contract', '9rem'], ['onderbouwing', 'Onderbouwing', 'lang']]],
      ['Advies of bezwaar', '/besluit/advies', [['besluitId', 'Besluit-id', 'tekst', '9rem'], ['tekst', 'Advies', 'lang'], ['bezwaar', 'Dit is een bezwaar', 'vink']]],
      ['Stemronde openen', '/besluit/stemronde', [['besluitId', 'Besluit-id', 'tekst', '9rem']]],
      ['Stemmen', '/besluit/stem', [['besluitId', 'Besluit-id', 'tekst', '9rem'], ['stem', 'Stem', 'keuze:voor,tegen,onthouding', '8rem']]],
      ['Sluiten', '/besluit/sluit', [['besluitId', 'Besluit-id', 'tekst', '9rem'], ['evalueerOp', 'Evalueren op', 'tekst', '8rem']]]
    ]
  };
})();

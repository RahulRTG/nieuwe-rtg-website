/* RTG Werk OS (scherm): WAT je per module kunt doen. Alleen de lijst; ./acties.js maakt er
   formulieren van en ./startacties.js brengt u ernaartoe. Een rij is: naam, route, velden en
   (alleen bij een vraag die niets wijzigt) hoe het antwoord eruitziet, uit ./antwoorden.js.

   EEN VELD VRAAGT NOOIT OM EEN ID. "kies:taak" is een keuzelijst uit het objectregister
   van de werkruimte (./kiezers.js). Tot 30 december 2026 stond hier 'Taak-id', terwijl
   geen enkel scherm dat id liet zien. */
(function () {
  'use strict';
  window.RTGWerkHandelingen = {
    projecten: [
      ['Nieuw project', '/project/maak', [['naam', 'Naam', 'tekst'], ['werkvorm', 'Werkvorm', 'keuze:algemeen,software,stadsuitrol,horeca-implementatie,school-implementatie,juridisch,campagne,expansie'], ['budget', 'Budget', 'getal', '7rem'], ['uurtarief', 'Uurtarief', 'getal', '7rem']]],
      ['Nieuwe taak', '/api/bedrijf/taak/maak', [['titel', 'Wat moet er gebeuren', 'tekst'], ['wie', 'Voor wie', 'tekst', '9rem'], ['deadline', 'Deadline', 'datum', '8rem'], ['prioriteit', 'Prioriteit', 'keuze:normaal,laag,hoog,kritiek', '8rem'], ['projectId', 'Bij project (optioneel)', 'kies:project']]],
      ['Taak verplaatsen', '/taak/kolom', [['taakId', 'Taak', 'kies:taak'], ['kolom', 'Naar kolom', 'keuze:te doen,bezig,review,klaar', '9rem']]],
      ['Uren schrijven', '/taak/uren', [['taakId', 'Taak', 'kies:taak'], ['uren', 'Uren', 'getal', '6rem']]],
      ['Taak laten wachten', '/api/bedrijf/taak/wacht-op', [['taakId', 'Deze taak', 'kies:taak'], ['wachtOpId', 'Wacht op', 'kies:taak']]],
      ['Mijlpaal toevoegen', '/api/bedrijf/project/mijlpaal', [['projectId', 'Project', 'kies:project'], ['naam', 'Mijlpaal', 'tekst'], ['datum', 'Datum', 'datum', '9rem']]],
      ['Risico noteren', '/api/bedrijf/project/risico', [['projectId', 'Project', 'kies:project'], ['wat', 'Welk risico', 'tekst'], ['maatregel', 'Wat doen we eraan', 'tekst'], ['kans', 'Kans', 'keuze:middel,klein,groot', '8rem']]],
      ['Wat houdt dit project op', '/api/bedrijf/project/waarom', [['projectId', 'Project', 'kies:project']], 'waarom']
    ],
    kennis: [
      ['Artikel schrijven', '/kennis/schrijf', [['titel', 'Titel', 'tekst'], ['tekst', 'Tekst', 'lang'], ['soort', 'Soort', 'keuze:procedure,handleiding,beleid,onboarding,architectuurbesluit,verkoop,product,faq,lessons learned,nieuws,runbook=draaiboek'], ['geldigTot', 'Geldig tot', 'datum', '8rem']]],
      ['Nagekeken', '/kennis/nagekeken', [['artikelId', 'Artikel', 'kies:kennis'], ['geldigTot', 'Nieuwe datum', 'datum', '8rem']]]
    ],
    klanten: [
      ['Klant vastleggen', '/klant/zet', [['naam', 'Naam', 'tekst'], ['branche', 'Branche', 'tekst', '9rem'], ['land', 'Land', 'tekst', '5rem']]],
      ['Product koppelen', '/klant/product', [['klantId', 'Klant', 'kies:klant'], ['product', 'Product', 'keuze:horeca-os,school-os,werk-os,betalingen,communicatie,bezorging,consument'], ['verwijzing', 'Code daar', 'tekst', '9rem']]],
      ['Nieuwe kans', '/kans/maak', [['klantId', 'Klant', 'kies:klant'], ['titel', 'Waarover', 'tekst'], ['bedrag', 'Bedrag', 'getal', '7rem']]],
      ['Kans verzetten', '/kans/fase', [['kansId', 'Kans', 'kies:kans'], ['fase', 'Fase', 'keuze:gesprek,demo,offerte,gewonnen,verloren', '8rem'], ['bedrag', 'Bedrag', 'getal', '7rem'], ['reden', 'Reden', 'tekst']]]
    ],
    service: [
      ['Ticket aanmaken', '/ticket/maak', [['onderwerp', 'Onderwerp', 'tekst'], ['prioriteit', 'Prioriteit', 'keuze:normaal,kritiek,hoog,laag', '8rem'], ['melder', 'Melder', 'tekst', '9rem']]],
      ['Reageren', '/ticket/reageer', [['ticketId', 'Ticket', 'kies:ticket'], ['tekst', 'Antwoord', 'lang']]],
      ['Sluiten', '/ticket/sluit', [['ticketId', 'Ticket', 'kies:ticket'], ['oplossing', 'Hoe opgelost', 'lang']]],
      ['Storing melden', '/api/bedrijf/storing/meld', [['wat', 'Wat is er aan de hand', 'tekst'], ['ernst', 'Ernst', 'keuze:verstoring,vertraging,uitval', '9rem']]],
      ['Ticket bij storing zetten', '/api/bedrijf/storing/koppel', [['storingId', 'Storing', 'kies:storing'], ['ticketId', 'Ticket', 'kies:ticket']]],
      ['Storing evalueren', '/api/bedrijf/storing/evalueer', [['storingId', 'Storing', 'kies:storing'], ['oorzaak', 'Oorzaak', 'lang'], ['maatregel', 'Wat voorkomt herhaling', 'lang']]],
      ['Tevredenheid noteren', '/api/bedrijf/ticket/waardeer', [['ticketId', 'Gesloten ticket', 'kies:ticket'], ['cijfer', 'Cijfer', 'keuze:5,4,3,2,1', '6rem']]]
    ],
    bouw: [
      ['Issue melden', '/issue/maak', [['titel', 'Titel', 'tekst'], ['soort', 'Soort', 'keuze:bug,wens,schuld,beveiliging', '8rem'], ['ticketId', 'Uit ticket', 'kies:ticket']]],
      ['Release vastleggen', '/release/maak', [['versie', 'Versie', 'tekst', '7rem'], ['omgeving', 'Omgeving', 'keuze:test,ontwikkel,acceptatie,productie', '9rem'], ['toetsenGedraaid', 'Toetsen gedraaid', 'getal', '8rem'], ['toetsenGezakt', 'Gezakt', 'getal', '6rem'], ['goedgekeurdDoor', 'Goedgekeurd door', 'tekst', '10rem']]],
      ['Vlag zetten', '/vlag/zet', [['naam', 'Naam', 'tekst', '9rem'], ['opruimen', 'Opruimen op', 'datum', '8rem'], ['aanIn', 'Aan in', 'keuze:,ontwikkel,test,acceptatie,productie', '9rem']]],
      ['Issue bijwerken', '/api/bedrijf/issue/stand', [['issueId', 'Issue', 'kies:issue'], ['status', 'Stand', 'keuze:bezig,open,opgelost,vervalt', '8rem'], ['reden', 'Reden (verplicht bij vervalt)', 'tekst']]],
      ['Release terugdraaien', '/api/bedrijf/release/terug', [['releaseId', 'Release', 'kies:release'], ['reden', 'Waarom terug', 'tekst']]],
      ['Vlag opruimen', '/api/bedrijf/vlag/weg', [['naam', 'Vlag', 'kies:vlag']]],
      ['Repository vastleggen', '/api/bedrijf/repo/zet', [['naam', 'Naam', 'tekst'], ['url', 'Adres', 'tekst'], ['taal', 'Taal', 'tekst', '8rem']]]
    ],
    it: [
      ['Apparaat vastleggen', '/apparaat/zet', [['soort', 'Soort', 'keuze:laptop,telefoon,tablet,monitor,toegangspas,sleutel,overig', '9rem'], ['nummer', 'Nummer', 'tekst', '9rem'], ['model', 'Model', 'tekst', '9rem'], ['versleuteld', 'Versleuteld', 'vink']]],
      ['Uitgeven', '/apparaat/uitgeven', [['apparaatId', 'Apparaat', 'kies:apparaat'], ['lidId', 'Medewerker', 'kies:lid']]],
      ['Innemen', '/apparaat/innemen', [['apparaatId', 'Apparaat', 'kies:apparaat']]],
      ['Uitdienststap', '/uitdienst/stap', [['lidId', 'Wie vertrekt', 'kies:vertrokken'], ['stap', 'Stap', 'keuze:accounts geblokkeerd,sessies beeindigd,sleutels ingetrokken,apparaten terug,bestanden overgedragen,toegang bij klanten verwijderd']]],
      ['Licentie vastleggen', '/api/bedrijf/licentie/zet', [['product', 'Product', 'tekst'], ['aantal', 'Aantal plekken', 'getal', '8rem'], ['kostenPerJaar', 'Kosten per jaar', 'getal', '8rem'], ['verlooptOp', 'Verloopt op', 'datum', '9rem']]]
    ],
    recht: [
      ['Contract vastleggen', '/contract/zet', [['titel', 'Titel', 'tekst'], ['wederpartij', 'Wederpartij', 'tekst', '10rem'], ['soort', 'Soort', 'keuze:klant,leverancier,arbeid,huur,licentie,verwerkers,geheimhouding,verzekering,vergunning,overig', '9rem'], ['medewerkerId', 'Medewerker (arbeid, optioneel)', 'kies:lid'], ['employmentId', 'Dienstverband-id (optioneel)', 'tekst'], ['begint', 'Begint', 'datum'], ['eindigt', 'Eindigt', 'datum', '8rem'], ['opzegtermijnDagen', 'Opzegtermijn (dagen)', 'getal', '8rem']]],
      ['Tekenen', '/contract/teken', [['contractId', 'Contract', 'kies:contract'], ['partij', 'Namens', 'keuze:wij,wederpartij', '8rem'], ['naam', 'Naam', 'tekst', '9rem']]],
      ['Opzeggen', '/contract/opzeggen', [['contractId', 'Contract', 'kies:contract'], ['reden', 'Reden', 'tekst']]],
      ['Als deze partij uitvalt', '/api/bedrijf/uitval', [['wederpartij', 'Naam van de wederpartij', 'tekst']], 'uitval']
    ],
    besluit: [
      ['Voorstel indienen', '/besluit/maak', [['titel', 'Titel', 'tekst'], ['soort', 'Soort', 'keuze:overig,product,investering,prijs,lancering,beveiliging,personeel,contract', '9rem'], ['onderbouwing', 'Onderbouwing', 'lang']]],
      ['Advies of bezwaar', '/besluit/advies', [['besluitId', 'Besluit', 'kies:besluit'], ['tekst', 'Advies', 'lang'], ['bezwaar', 'Dit is een bezwaar', 'vink']]],
      ['Stemronde openen', '/besluit/stemronde', [['besluitId', 'Besluit', 'kies:besluit']]],
      ['Stemmen', '/besluit/stem', [['besluitId', 'Besluit', 'kies:besluit'], ['stem', 'Stem', 'keuze:voor,tegen,onthouding', '8rem']]],
      ['Sluiten', '/besluit/sluit', [['besluitId', 'Besluit', 'kies:besluit'], ['evalueerOp', 'Evalueren op', 'datum', '8rem']]],
      ['Waar gaat dit besluit over', '/api/bedrijf/besluit/raakt', [['besluitId', 'Besluit', 'kies:besluit'], ['type', 'Soort', 'keuze:project,klant,contract,kans,ticket,storing,release,apparaat,licentie,taak,kennis', '9rem'], ['id', 'Welke', 'kies:@type']]],
      ['Besluiten zonder onderwerp', '/api/bedrijf/besluiten/zonder-koppeling', [], 'zonderkoppeling']
    ]
  };
  /* De vaste naam van een handeling is haar route, niet haar tekst: "werk.doe-taak-maak".
     Rahul, de Edge en de widgets verwijzen daarnaar (scripts/handelingindex.js). */
  window.RTGWerkHandelingId = function (pad) {
    return 'doe-' + pad.replace(/^(?:\/api\/bedrijf)?\//, '').replace(/\//g, '-');
  };
})();

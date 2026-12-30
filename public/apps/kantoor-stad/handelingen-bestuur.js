/* STAD BEHEREN, de bestuurskant: geld, besluiten, inspraak, voorzieningen en de noodstand.
   Zelfde vorm als ./handelingen.js. */
(function (w) {
  'use strict';
  var L = w.RTGKantoorHandelingen, SOORT = w.RTGStadSoorten;
  var HULP = 'buurthuis=Buurthuis,consultatiebureau=Consultatiebureau,wijkteam=Wijkteam,schuldhulp=Schuldhulpverlening,voedselhulp=Voedselbank,dagopvang=Dagopvang,crisisopvang=Crisisopvang,jeugdteam=Jeugdteam,ouderensteunpunt=Ouderensteunpunt';
  L['Begroting en cijfers'] = [
    ['Cijfers van de stad', 'indicatoren', [['dagen', 'Over hoeveel dagen (optioneel)', 'getal'], ['gebied', 'Gebied (optioneel)', 'kies:gebied']], 'toon'],
    ['Wijken vergelijken', 'wijken', [['dagen', 'Over hoeveel dagen (optioneel)', 'getal']], 'toon'],
    ['Begroting', 'begroting', [['jaar', 'Jaar (optioneel)', 'getal']], 'toon'],
    ['Beleidsdoel toevoegen', 'doel/maak', [['doelNaam', 'Doel', 'tekst'], ['omschrijving', 'Toelichting (optioneel)', 'lang'], ['jaar', 'Jaar (optioneel)', 'getal'], ['indicator', 'Waaraan meet u het (optioneel)', 'kies:indicator']]],
    ['Project starten', 'project/maak', [['doelId', 'Bij welk doel', 'kies:doel'], ['projectNaam', 'Naam', 'tekst'], ['budget', 'Budget in euro', 'getal'], ['gebied', 'Gebied (optioneel)', 'kies:gebied'], ['indicator', 'Waaraan meet u het (optioneel)', 'kies:indicator'], ['besluitId', 'Besluit dat dit dekt (optioneel)', 'kies:besluit']]],
    ['Project bekijken', 'project', [['id', 'Project', 'kies:project']], 'toon'],
    ['Werk aan een project hangen', 'project/koppel', [['projectId', 'Project', 'kies:project'], ['werkorderId', 'Werkorder', 'kies:werk']]],
    ['Project afsluiten', 'project/sluit', [['projectId', 'Project', 'kies:project'], ['evaluatie', 'Wat leverde het op (optioneel)', 'lang']]],
    ['Project onderzoeken', 'onderzoek', [['projectId', 'Project', 'kies:project']], 'toon'],
    ['Jaarbeeld', 'jaarbeeld', [['jaar', 'Jaar (optioneel)', 'getal']], 'toon']
  ];
  L['Besluiten'] = [
    ['Organen en fracties', 'organen', [], 'toon'],
    ['Wie mag dit bedrag besluiten', 'mandaat', [['bedrag', 'Bedrag in euro', 'getal'], ['kritiek', 'Het raakt iets veiligheidskritieks', 'vink']], 'toon'],
    ['Besluiten bekijken', 'besluiten', [['status', 'Stand (optioneel)', 'keuze:ingediend=Ingediend,aangenomen=Aangenomen,verworpen=Verworpen']], 'toon'],
    ['Besluit openen', 'besluit', [['id', 'Besluit', 'kies:besluit']], 'toon'],
    ['Voorstel aan een orgaan voorleggen', 'voorstel', [['orgaan', 'Bij welk orgaan', 'kies:beslisorgaan'], ['titel', 'Waar gaat het over', 'tekst'], ['toelichting', 'Toelichting (optioneel)', 'lang'], ['bedrag', 'Bedrag in euro (optioneel)', 'getal'], ['projectId', 'Project (optioneel)', 'kies:project'], ['gebied', 'Gebied (optioneel)', 'kies:gebied']]],
    ['Advies vastleggen', 'advies', [['besluitId', 'Voorstel', 'kies:voorstel'], ['orgaan', 'Van wie', 'kies:adviesorgaan'], ['standpunt', 'Standpunt', 'keuze:voor=Voor,tegen=Tegen,aandacht=Vraagt aandacht'], ['toelichting', 'Toelichting (optioneel)', 'lang']]],
    ['Stem vastleggen', 'stem', [['besluitId', 'Voorstel', 'kies:voorstel'], ['fractie', 'Fractie of collegelid', 'tekst'], ['zetels', 'Zetels, bij een nieuwe fractie (optioneel)', 'getal'], ['voor', 'Stemt voor', 'keuze:ja=Voor,nee=Tegen']]],
    ['Uitslag vaststellen', 'besluit/sluit', [['besluitId', 'Voorstel', 'kies:voorstel']]],
    ['Raadplegingen bekijken', 'raadplegingen', [], 'toon'],
    ['Raadpleging uitzetten', 'raadpleging/maak', [['vraag', 'Vraag aan bewoners', 'tekst'], ['toelichting', 'Toelichting (optioneel)', 'lang'], ['opties', 'Antwoorden, elk op een eigen regel', 'regels'], ['gebied', 'Gebied (optioneel)', 'kies:gebied'], ['dagen', 'Hoeveel dagen open (optioneel)', 'getal'], ['besluitId', 'Bij voorstel (optioneel)', 'kies:voorstel']]],
    ['Raadpleging sluiten', 'raadpleging/sluit', [['id', 'Raadpleging', 'kies:raadpleging']]]
  ];
  L['Werk, panden en ondernemers'] = [
    ['Kansen in de stad', 'kansen', [], 'toon'],
    ['Tekorten', 'tekorten', [], 'toon'],
    ['Opdrachten voor ondernemers', 'opdrachten', [], 'toon'],
    ['Hinder voor ondernemers', 'hinder', [['gebied', 'Gebied (optioneel)', 'kies:gebied']], 'toon'],
    ['Leegstand', 'leegstand', [], 'toon'],
    ['Pand bijwerken', 'pand/zet', [['objectId', 'Pand', 'kies:pand'], ['leeg', 'Staat het leeg', 'keuze:ja=Ja,nee=Nee'], ['m2', 'Vierkante meters (optioneel)', 'getal'], ['huur', 'Huur per maand (optioneel)', 'getal']]]
  ];
  L['Voorzieningen'] = [
    ['Voorzieningen en vraag', 'voorzieningen', [], 'toon'],
    ['Voorziening toevoegen', 'voorziening/maak', [['soort', 'Soort', 'keuze:' + HULP], ['voorzieningNaam', 'Naam', 'tekst'], ['plek', 'In welk gebied', 'plek'], ['plekken', 'Aantal plekken (optioneel)', 'getal'], ['wachtDagen', 'Wachttijd in dagen (optioneel)', 'getal'], ['organisatie', 'Organisatie (optioneel)', 'tekst']]],
    ['Voorziening bijwerken', 'voorziening/zet', [['id', 'Voorziening', 'kies:voorziening'], ['plekken', 'Aantal plekken (optioneel)', 'getal'], ['wachtDagen', 'Wachttijd in dagen (optioneel)', 'getal'], ['open', 'Is hij open (optioneel)', 'keuze:ja=Ja,nee=Nee']]],
    ['Aantal per wijk vastleggen', 'telling', [['stroom', 'Waarvoor', 'keuze:' + HULP], ['gebied', 'Wijk', 'kies:wijk'], ['aantal', 'Hoeveel vragen deze maand', 'getal'], ['maand', 'Maand (optioneel)', 'maand']]],
    ['Wat deze laag niet weet', 'sociaalgrenzen', [], 'toon']
  ];
  L['Als het platform uitvalt'] = [
    ['Noodkaart', 'noodkaart', [], 'toon'],
    ['Netwerkzones', 'vertrouwenszones', [], 'toon'],
    ['Noodstand vastleggen', 'terugval/zet', [['soort', 'Voor welk object', 'keuze:' + SOORT], ['terugval', 'Wat doet het uit zichzelf', 'tekst'], ['lokaal', 'Hoe bedient u het ter plaatse (optioneel)', 'tekst'], ['papier', 'Waar staat het op papier (optioneel)', 'tekst'], ['notitie', 'Notitie (optioneel)', 'tekst']]],
    ['Noodoefening vastleggen', 'oefening', [['soort', 'Voor welk object', 'keuze:' + SOORT], ['gelukt', 'Is het gelukt', 'keuze:ja=Ja,nee=Nee'], ['notitie', 'Notitie (optioneel)', 'tekst']]]
  ];
})(window);

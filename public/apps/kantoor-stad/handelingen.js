/* STAD BEHEREN: wat u kunt doen, als lijst. ../../shared/kantoorscherm/lijst.js maakt er
   formulieren van; Rahul, de Edge en de handelingindex lezen dezelfde lijst.

   Een rij: naam, route onder /api/office/weefsel/, velden, en 'toon' als het een vraag is
   die niets wijzigt. Een veld: sleutel, etiket, soort. Staat er "(optioneel)" in het
   etiket, dan mag het leeg. Een veld vraagt nooit om een id: "kies:object" is een
   keuzelijst uit ./scherm.js en "meer:" een lijst waar u er meer uit aanvinkt. */
(function (w) {
  'use strict';
  var SOORT = 'lantaarn=Lantaarnpaal,container=Afvalcontainer,sensor=Stadsdoos,verkeerslicht=Verkeerslicht,gemaal=Rioolgemaal,transformator=Transformatorstation,laadpaal=Laadpunt,put=Straatkolk,brug=Brug,boom=Boom,speeltoestel=Speeltoestel,halte=OV-halte,pand=Bedrijfspand';
  var CATEGORIE = 'verlichting=Straatverlichting,afval=Afval en vuil,wegdek=Wegdek en stoep,groen=Groen en bomen,riool=Riool en water,overlast=Overlast,speeltuin=Speeltuin,overig=Overig';
  var PRIO = 'normaal=Normaal,laag=Laag,hoog=Hoog,urgent=Urgent', RISICO = 'laag=Laag,midden=Midden,hoog=Hoog,kritiek=Kritiek';
  var METING = 'lucht=Lucht,geluid=Geluid,water=Water,energie=Energie';
  w.RTGKantoorHandelingId = function (route) { return 'doe-' + route.replace(/[^a-z0-9]+/gi, '-'); };
  w.RTGStadSoorten = SOORT;
  w.RTGKantoorHandelingen = {
    'Objecten': [
      ['Objecten die aandacht vragen', 'aandacht', [], 'toon'],
      ['Object bekijken', 'object', [['id', 'Object', 'kies:object']], 'toon'],
      ['Objecten zoeken', 'objecten', [['soort', 'Soort (optioneel)', 'keuze:' + SOORT], ['gebied', 'Gebied (optioneel)', 'kies:gebied'], ['risico', 'Risico (optioneel)', 'keuze:' + RISICO]], 'toon'],
      ['Object toevoegen', 'object/maak', [['soort', 'Soort', 'keuze:' + SOORT], ['objectNaam', 'Naam', 'tekst'], ['plek', 'In welk gebied', 'plek'], ['beheerder', 'Beheerder (optioneel)', 'tekst'], ['bouwjaar', 'Bouwjaar (optioneel)', 'getal'], ['conditie', 'Conditie (optioneel)', 'keuze:1=Uitstekend,2=Goed,3=Redelijk,4=Matig,5=Slecht,6=Zeer slecht']]],
      ['Object bijwerken', 'object/zet', [['id', 'Object', 'kies:object'], ['status', 'Stand (optioneel)', 'keuze:in-dienst=In dienst,storing=Storing,onderhoud=In onderhoud,uit-dienst=Uit dienst'], ['conditie', 'Conditie (optioneel)', 'keuze:1=Uitstekend,2=Goed,3=Redelijk,4=Matig,5=Slecht,6=Zeer slecht'], ['risico', 'Risico (optioneel)', 'keuze:' + RISICO], ['beheerder', 'Beheerder (optioneel)', 'tekst']]],
      ['Welke objecten hangen samen', 'keten', [['id', 'Object', 'kies:object']], 'toon'],
      ['Als dit object uitvalt', 'uitval', [['id', 'Object', 'kies:object'], ['minuten', 'Hoeveel minuten (optioneel)', 'getal']], 'toon'],
      ['Objecten verbinden', 'relatie/maak', [['van', 'Dit object', 'kies:object'], ['soort', 'Verband', 'keuze:voedt=voedt met stroom,afvoer-naar=voert af naar,stuurt=stuurt aan,hoort-bij=hoort bij,vervangt=vervangt'], ['naar', 'Dat object', 'kies:object']]],
      ['Verbinding verwijderen', 'relatie/weg', [['id', 'Verbinding', 'kies:relatie']]]
    ],
    'Gebieden': [
      ['Kaart van een gebied', 'kaart', [['gebied', 'Gebied (optioneel)', 'kies:gebied']], 'toon'],
      ['Alle gebieden', 'gebieden', [['niveau', 'Niveau (optioneel)', 'keuze:wijk=Wijken,buurt=Buurten,zone=Zones,straatsegment=Straten']], 'toon'],
      ['Waar ligt dit punt', 'plaats', [['lat', 'Breedtegraad', 'getal'], ['lng', 'Lengtegraad', 'getal']], 'toon'],
      ['Gebied toevoegen', 'gebied/maak', [['gebiedNaam', 'Naam', 'tekst'], ['niveau', 'Niveau', 'keuze:straatsegment=Straat (in een zone),zone=Zone (in een buurt),buurt=Buurt (in een wijk),wijk=Wijk (in de stad)'], ['ouder', 'Ligt in', 'kies:gebied'], ['punten', 'Rond het midden van', 'punt']]]
    ],
    'Zaken en werk': [
      ['Zaken bekijken', 'zaken', [['categorie', 'Waarover (optioneel)', 'keuze:' + CATEGORIE], ['gebied', 'Gebied (optioneel)', 'kies:gebied'], ['alles', 'Ook wat al klaar is', 'vink']], 'toon'],
      ['Zaak openen', 'zaak', [['id', 'Zaak', 'kies:zaak']], 'toon'],
      ['Melding aannemen', 'waarneming', [['categorie', 'Waarover', 'keuze:' + CATEGORIE], ['tekst', 'Wat is er gemeld', 'lang'], ['gebied', 'Waar', 'kies:gebied'], ['objectId', 'Over welk object (optioneel)', 'kies:object']]],
      ['Zaak bijwerken', 'zaak/zet', [['id', 'Zaak', 'kies:zaak'], ['status', 'Stand (optioneel)', 'keuze:in-behandeling=In behandeling,klaar=Klaar,afgewezen=Afgewezen,open=Open'], ['prioriteit', 'Prioriteit (optioneel)', 'keuze:' + PRIO], ['ploeg', 'Ploeg (optioneel)', 'tekst'], ['notitie', 'Notitie (optioneel)', 'lang']]],
      ['Werkorders bekijken', 'werk', [['gebied', 'Gebied (optioneel)', 'kies:gebied'], ['ploeg', 'Ploeg (optioneel)', 'tekst']], 'toon'],
      ['Werkorder maken', 'werk/maak', [['omschrijving', 'Wat moet er gebeuren', 'tekst'], ['zaakId', 'Bij zaak (optioneel)', 'kies:zaak'], ['objectId', 'Aan object (optioneel)', 'kies:object'], ['soort', 'Soort (optioneel)', 'keuze:storing=Storing,onderhoud=Onderhoud,inspectie=Inspectie,vervanging=Vervanging,schouw=Schouw'], ['prioriteit', 'Prioriteit (optioneel)', 'keuze:' + PRIO], ['ploeg', 'Ploeg (optioneel)', 'tekst']]],
      ['Werkorder toewijzen', 'werk/zet', [['id', 'Werkorder', 'kies:werk'], ['uitvoerder', 'Uitvoerder (optioneel)', 'tekst'], ['ploeg', 'Ploeg (optioneel)', 'tekst'], ['status', 'Stand (optioneel)', 'keuze:toegewezen=Toegewezen,bezig=Bezig,open=Open,geannuleerd=Geannuleerd']]],
      ['Werkorder klaarmelden', 'werk/klaar', [['id', 'Werkorder', 'kies:werk'], ['notitie', 'Wat is er gedaan (optioneel)', 'lang'], ['uren', 'Uren (optioneel)', 'getal'], ['kosten', 'Kosten in euro (optioneel)', 'getal']]]
    ],
    'Onderhoud en contracten': [
      ['Onderhoud dat nodig is', 'onderhoud', [['soort', 'Soort (optioneel)', 'keuze:' + SOORT], ['gebied', 'Gebied (optioneel)', 'kies:gebied']], 'toon'],
      ['Onderhoudsvoorstel', 'onderhoud/plan', [['soort', 'Soort (optioneel)', 'keuze:' + SOORT], ['gebied', 'Gebied (optioneel)', 'kies:gebied']], 'toon'],
      ['Onderhoud gunnen', 'onderhoud/gun', [['objectIds', 'Welke objecten', 'meer:plan'], ['notitie', 'Notitie (optioneel)', 'tekst']]],
      ['Contracten bekijken', 'contracten', [], 'toon'],
      ['Contract afsluiten', 'contract/maak', [['partij', 'Met welke partij', 'tekst'], ['soorten', 'Voor welke objecten', 'meer:' + SOORT], ['gebied', 'Gebied (optioneel)', 'kies:gebied'], ['tariefUur', 'Tarief per uur (optioneel)', 'getal'], ['tariefVoorrijden', 'Voorrijkosten (optioneel)', 'getal'], ['eind', 'Loopt tot (optioneel)', 'dag']]],
      ['Contract aanpassen', 'contract/zet', [['id', 'Contract', 'kies:contract'], ['actief', 'Loopt het contract (optioneel)', 'keuze:ja=Ja,nee=Nee'], ['tariefUur', 'Tarief per uur (optioneel)', 'getal'], ['eind', 'Loopt tot (optioneel)', 'dag']]],
      ['Prestaties per partij', 'prestatie', [['contractId', 'Contract (optioneel)', 'kies:contract']], 'toon']
    ],
    'Energie en klimaat': [
      ['Belasting van het net', 'energie', [], 'toon'],
      ['Energieadvies', 'energie/advies', [], 'toon'],
      ['Energiemaatregel geven', 'energie/opdracht', [['maatregel', 'Maatregel', 'kies:maatregel'], ['gebied', 'Gebied', 'kies:gebied'], ['reden', 'Waarom (optioneel)', 'tekst']]],
      ['Energiemaatregel intrekken', 'energie/intrek', [['id', 'Maatregel', 'kies:energie']]],
      ['Klimaatbeeld', 'klimaat', [], 'toon'],
      ['Risico van een gebied vastleggen', 'klimaat/kenmerk', [['gebied', 'Gebied', 'kies:gebied'], ['lijst', 'Waar is dit gebied gevoelig voor (leeg is niets)', 'meer:laag=Ligt laag,hitte=Wordt snel heet,kade=Ligt aan een kade']]]
    ],
    'Meten en vooruitkijken': [
      ['Metingen terugkijken', 'reeks', [['sens', 'Meting', 'keuze:' + METING], ['gebied', 'Gebied (optioneel)', 'kies:gebied'], ['laag', 'Per', 'keuze:dag=Dag,uur=Uur']], 'toon'],
      ['Trend van een meting', 'trend', [['sens', 'Meting', 'keuze:' + METING], ['gebied', 'Gebied (optioneel)', 'kies:gebied'], ['dagen', 'Over hoeveel dagen (optioneel)', 'getal']], 'toon'],
      ['Oude metingen opruimen', 'reeks/veeg', [['akkoord', 'Ik wil metingen over hun bewaartermijn nu verwijderen', 'akkoord']]],
      ['Leefomgeving', 'leefomgeving', [['gebied', 'Gebied (optioneel)', 'kies:gebied']], 'toon'],
      ['Druk bezoek doorrekenen', 'drukte', [['gebied', 'Waar', 'kies:gebied'], ['bezoekers', 'Hoeveel bezoekers', 'getal'], ['uren', 'Hoeveel uur (optioneel)', 'getal']], 'toon'],
      ['Welke berekeningen zijn er', 'simulaties', [], 'toon'],
      ['Straat afsluiten of weer doorrekenen', 'simuleer', [['soort', 'Wat rekent u door', 'keuze:wegafsluiting=Een straat afsluiten,klimaat=Extreem weer'], ['gebied', 'Straat (bij afsluiten, optioneel)', 'kies:straat'], ['dagen', 'Hoeveel dagen dicht (optioneel)', 'getal'], ['scenario', 'Welk weer (optioneel)', 'keuze:extreme-regen=Extreme regen,hittegolf=Hittegolf,droogte=Langdurige droogte,hoogwater=Hoogwater']], 'toon']
    ]
  };
})(window);

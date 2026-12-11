# RTG App Store: van eigen idee tot duurzaam product

Eigenaarsrichting uit het gesprek van 11 december 2026. Dit ontwerp verbindt de
opleiding, Create, Developer Cloud en de bestaande App Store. Het is geen nieuw
completion-register en geen verklaring dat de volledige richting al draait.
`AFBOUWPROGRAMMA.md` en de bestaande kwalificatie blijven leidend.

## 1. De besloten productrichting

- Deelnemers houden de rechten op hun eigen werk. RTG neemt die niet over.
- Hun toepassingen draaien binnen het RTG-platform. Bestaande RTG-onderdelen en
  onderdelen van derden behouden hun eigen rechten en licenties.
- De maker kiest privé of openbaar. Openbaar gebruik is een andere keuze dan
  broncode of projectinhoud ter beschikking stellen voor hergebruik.
- Dezelfde App Store is toegankelijk voor zelfstandige ontwikkelaars en
  organisaties van buiten RTG. Een opleiding volgen is geen toelatingseis.
- Een bedrijf zoals Meta kan in deze beoogde inrichting zelf een RTG-uitvoering
  van een product zoals Instagram ontwikkelen en indienen. Dit is een voorbeeld
  van de gewenste mogelijkheid, geen samenwerking of bestaande compatibiliteit.

De opleiding is een instroomroute naar zelfstandig makerschap. De Developer
Cloud levert de ontwikkelvoorzieningen; de App Store verzorgt distributie en de
levensloop. De bestaande persoonlijke en zakelijke uitgeverspoorten blijven één
motor gebruiken. Er komt geen los identiteitsmodel voor studenten of enterprises.

## 2. De volledige lus

```mermaid
flowchart TD
  A[Student, zelfstandige of organisatie] --> B[Identiteit, eigendom en uitgeversplek]
  B --> C[Eigen project bouwen en lokaal beproeven]
  C --> D[Versie indienen en onafhankelijk beoordelen]
  D -->|Afwijzing met herstelweg| C
  D --> E[Eigenaar kiest publiek en distributie]
  E --> F[Ontdekken, kiezen, installeren en toestemming geven]
  F --> G[Gebruiken binnen de RTG-runtime]
  G --> H[Feedback, fouten en afgesproken metingen]
  H --> I[Maker kiest verbetering en verifieert het resultaat]
  I --> C
  H -->|Toegestane leerinzichten| J[Begeleiding en onderwijs verbeteren]
  J --> A
  H -->|Platformproblemen| K[RTG herstelt en toetst de voorziening]
  K --> G
  G --> L[Verwijderen, pauzeren, intrekken of stoppen]
  L --> M[Toegang sluiten, gegevens beheren en aankoop afhandelen]
  M -->|Bewuste herstart en nieuwe beoordeling| C
```

Een lus is pas afgerond wanneer de uitkomst terug is bij degene die de volgende
keuze moet maken. Een ingediende klacht vraagt dus een antwoord en controle door
de melder; een update vraagt bewijs dat de bedoelde verbetering werkt; een
intrekking vraagt ook een vindbare uitgang voor de gebruiker.

| Stap | Verantwoordelijke | Wat wordt overgedragen | Herstelweg |
|---|---|---|---|
| Aanmelden | Persoon/organisatie en RTG | Gecontroleerde uitgeversidentiteit en bevoegdheden | Ontbrekende gegevens of afwijzingsreden aanvullen; geen automatische toelating |
| Bouwen | Maker | Eigen broncode, manifest, afhankelijkheden en testresultaten | Lokaal ontwikkelen en proefkeuren zonder publicatie |
| Indienen | Bevoegde maker | Exacte versie en wie die inzond | Bevindingen per bestand met concrete verbeteractie |
| Beoordelen | Onafhankelijke RTG-beoordelaar | Besluit over die versie, met onderbouwing | Aanpassen, opnieuw laten meten en opnieuw indienen |
| Distribueren | Maker binnen goedgekeurde mogelijkheden | Openbare Store-vermelding of besloten distributie | Zichtbaarheid wijzigen zonder extra gegevensrechten toe te kennen |
| Installeren | Gebruiker of bevoegde organisatie | Expliciete keuze van app, prijs en machtigingen | Weigeren of beperken blijft een geldige keuze |
| Gebruiken | Gebruiker; runtime bewaakt | Resultaat van een handeling en eventuele storing | Uitleg, ondersteuning, intrekken van toestemming |
| Verbeteren | Maker | Feedback naar een wijziging, geteste versie en antwoord aan melder | Opnieuw onderzoeken als het probleem terugkomt |
| Beheren | Maker en RTG ieder op eigen terrein | Beschikbaarheid, kosten, ondersteuning, incidentafhandeling | Herstel of intrekking; geen stilzwijgende uitbreiding van toegang |
| Stoppen | Maker/gebruiker/RTG volgens eigen bevoegdheid | Beëindiging, gegevenskeuze en eventuele aankoopafhandeling | Bewaren of opnieuw beginnen onder de actuele voorwaarden |

## 3. Eigendom, distributie en toegang zijn afzonderlijke besluiten

De eigenaar bepaalt de productrichting en verleent RTG de benodigde toestemming
voor uitvoering en distributie. RTG beheert de platformtechniek en de
toelatingsvoorwaarden. Een installatie geeft de uitgever geen eigendom over
gebruikersgegevens en geen automatische klantidentiteit.

Bij een teamproject worden rechten en bevoegdheden vooraf vastgelegd. De
publieke uitgeversnaam bewijst op zichzelf geen volledig intellectueel eigendom.
Hergebruik van een studentenproject als RTG-voorbeeld, lesmateriaal of onderdeel
van een andere app krijgt afzonderlijke toestemming en herkomst.

De beoogde distributie heeft twee hoofdstanden:

1. **Privé:** standaard voor nieuwe projecten; zichtbaar en uitvoerbaar voor de
   eigenaar en expliciet toegelaten mensen of organisaties.
2. **Openbaar:** een goedgekeurde versie met een openbare Store-vermelding binnen
   het RTG-platform. De ontwikkelversie en gegevens blijven afzonderlijk beschermd.

De private route is nog niet gebouwd. `CREATE.md` §7.5 geeft de richting:
gebruik bestaande entitlements en identiteitsbronnen, geen derde ledenregister.
De controle moet gelden bij zoeken, detail, dossier, installatie, opening,
brugaanroep, alle bundelbestanden en intrekking. Alleen een tegel verbergen is
onvoldoende. De huidige celbundels zijn publieke, langdurig cachebare inhoud;
private distributie vraagt dus ook een andere geautoriseerde uitlevering en
cachebehandeling. Eerder openbaar gemaakte code kan niet achteraf uit alle
kopieën verdwijnen.

Het ontwerp belooft eigendom en RTG als uitvoeromgeving tegelijk. Het belooft
geen onafhankelijk uitvoerbaar pakket buiten RTG. Export van eigen broncode en
toegestane projectgegevens moet wel een expliciet ontworpen uitgang krijgen,
naast bewaartermijnen, toegang bij stoppen en de voorwaarden voor hervatten.

## 4. Wat een externe grote uitgever nodig heeft

Een externe organisatie gebruikt dezelfde toelating en publicatiegrenzen als een
persoonlijke maker. Teamrechten, ontwikkel- en testomgevingen, stabiele SDK/API's,
releasegeschiedenis en ondersteuning maken de route geschikt voor organisaties.
Een merknaam verleent geen extra gegevensrechten.

Het voorbeeld van een sociaal mediaproduct vraagt meer dan de huidige runtime:
gedeelde gegevens, mediaopslag, verwerking, mogelijk realtime communicatie,
identiteitskoppeling, moderatie en een operationele ondersteuningsketen. Vandaag
draait derdencode in een browsercel zonder netwerk, met beperkte eigen opslag en
een gecontroleerde brug. De SDK en CLI bestaan voor die beperkte runtime.

Daarom worden grotere mogelijkheden afzonderlijke bewezen capabilities. Iedere
nieuwe capability krijgt een eigenaar, een doel, een gegevensgrens, quota,
intrekking, een storingstoestand en een getoetste herstelweg. Waar nodig komt er
een expliciete connector of geïsoleerde serveruitvoering. De bestaande CSP
openzetten of een willekeurige externe website insluiten levert dat bewijs niet.

RTG hoeft geen kopie van een extern product te maken. De externe rechthebbende
bouwt zijn RTG-uitvoering tegen het beschikbare contract. De Store vermeldt wie
de uitgever is, wat het product werkelijk kan en welke voorwaarden gelden.

## 5. De gebruiker sluit zijn eigen lus

De gebruiker vindt een toepassing op doel en bruikbaarheid, leest de uitgever,
mogelijkheden, prijs, voorwaarden en machtigingen, en maakt een bewuste keuze.
Er komen geen verslavende ranglijsten of verzonnen populariteitsclaims bij.

De huidige installatiepoort vraagt een betalend lidmaatschap. Een opleiding of
uitgeversplek kent dat recht niet automatisch toe. Bij de opleidingsuitwerking
moet het inbegrepen gebruik expliciet via de bestaande bevoegdheden worden
geleverd; de toegangspoort stil overslaan is geen koppeling.

Feedback krijgt in het vervolgontwerp een retouradres binnen RTG: melding →
ontvangst → antwoord → geplande verbetering of onderbouwde afwijzing → versie →
controle door de melder → sluiten of heropenen. Gebruik hiervoor de bestaande
serviceverantwoordelijkheid waar die betekenis overeenkomt. Het delen van
persoonlijke inhoud met een uitgever vraagt een zichtbare keuze. Een app krijgt
geen vrije toegang tot het supportdossier van het lid.

Dagelijkse tellingen van brugaanroepen en weigeringen bestaan al. Dat zijn geen
unieke gebruikers of bewijs van tevredenheid. Het toeschrijven van een effect
aan een specifieke release en structurele gebruikersfeedback zijn nog open.

Na verwijderen kunnen eigen gegevens achterblijven zolang de gebruiker daarvoor
kiest. Na intrekken mag de code niet meer worden geopend; gegevensbeheer en
aankoopafhandeling blijven bereikbaar. Terugbetaling blijft een menselijk
besluit via RTG Pay. Een open recht is geen bevestiging van een betaling.

## 6. De opleiding en de economie sluiten aan

Een deelnemer doorloopt dezelfde productcyclus met begeleiding. Gebruikersvragen
kunnen leerdoelen worden; een oplossing levert bewijs van vakmanschap op. Een
privéproject telt ook. Afstuderen vraagt zelfstandigheid en begrip, en is geen
voorwaarde om als externe maker te publiceren.

De dagelijkse ervaring wordt opgebouwd rond iets kunnen, iemand helpen en het
effect van eigen beslissingen zien. Online deelnemers beschikken over dezelfde
bouw-, test-, feedback- en publicatiemogelijkheden; op kantoor komen de fysieke
werkplek en faciliteiten erbij. Privéwerk wordt niet automatisch lesmateriaal.

De genoemde opleidingsprijzen zijn €1.500 per maand online en €2.500 fysiek.
Platformgebruik na de opleiding, inbegrepen verbruik, ondersteuning en eventuele
extra diensten moeten afzonderlijk worden uitgewerkt. In de bestaande Store
staat de afdracht standaard op 0%; dit werk wijzigt dat niet. Betaalde distributie
loopt vandaag via een zakelijke uitgever en RTG Pay; persoonlijke uitgevers
publiceren gratis. Een andere commerciële route vraagt een expliciete uitwerking.

Inkomsten worden gekoppeld aan de werkelijke kosten van begeleiding, beoordeling,
uitvoering en onderhoud. Nieuwe deelnemers of meer apps bewijzen op zichzelf
geen houdbaar model. De pilot meet begeleidingsuren, herstelwerk, gebruikskosten,
zelfstandig vakmanschap en de ervaren waarde van online en fysieke deelname.

## 7. Concrete verbetering in deze werklijn

Basis: `fdb376b90fe7b9e6ffe2f9579d9f532ee3a6e151` van `origin/main`, in een
afzonderlijke werkboom. De eerder overgedragen megataakwerkboom is niet gewijzigd.

- **Herinzenden:** een ingetrokken bundel kan opnieuw de machinepoort in. De
  inzending krijgt een eigen identiteit, nieuwe toegankelijkheidsmeting en
  menselijke beoordeling. Wachtende en live duplicaten blijven geweigerd.
- **Historie:** afwijzen van een herinzending verwijdert geen bundel die ook
  bewijs van een eerder gepubliceerde, ingetrokken versie is.
- **Schorsen:** uitgeversschorsing gebruikt dezelfde volledige intrekking als
  andere intrekacties: code sluiten, tijdlijn aanvullen en teruggaverecht
  klaarzetten. Er wordt geen geld automatisch verplaatst.
- **Nazorg:** de bestaande ledenroute geeft naast actieve apps een afzonderlijk
  beheerbeeld terug. De Store toont resterende inhoud en eigen teruggavestatus,
  ook na verwijderen van de installatie. Geen nieuwe rechten of uitvoering.
- **Herhaald intrekken:** dezelfde al terugbetaalde aankoop krijgt bij herstel
  en opnieuw intrekken geen tweede teruggaverecht.
- **Uitgeversbureau:** de volgende stap en verantwoordelijke worden afgeleid
  uit de bestaande toestand. Toegankelijkheidsbevindingen worden getoond. Een
  persoonlijke maker zonder uitgeversplek kan het bureau weer openen.

Dit is een verbetering van de bestaande levensloop. Private distributie,
volledige projecteigendomsovereenkomsten, externe serveruitvoering en de
opleidingskoppeling worden hiermee niet als gebouwd aangemerkt.

## 8. Bouwvolgorde en bewijs van voltooiing

| Volgorde | Uit te werken | Pas klaar wanneer |
|---|---|---|
| 1 | Herstel en nazorg van de bestaande Store | Herinzending, schorsing, gegevensbeheer en geldafhandeling werken over de echte poorten; isolatie blijft aantoonbaar |
| 2 | Eigen project en private distributie | Dezelfde app is door een onbevoegde actor nergens te vinden, lezen of starten, ook niet via bestanden, cache of oude toegang; de eigenaar kan bewust publiceren |
| 3 | Feedback en releasebewijs | Een gebruiker meldt iets, de juiste maker reageert, koppelt een verbetering aan een versie en de gebruiker kan de uitkomst bevestigen of heropenen |
| 4 | Externe ontwikkelaarsroute | Een geverifieerde externe maker bouwt met het SDK-contract, test lokaal, dient in, begrijpt afwijzing, publiceert en onderhoudt zonder RTG-opleiding |
| 5 | Grotere platformvoorzieningen | Iedere nieuwe capability heeft isolatie, quota, toestemming, observatie en herstel bewezen; minimaal één echte toepassing doorloopt de volledige keten |
| 6 | Opleiding en vervolg | Beginner en ervaren deelnemer doorlopen online en fysiek de lus, tonen zelfstandig begrip en kunnen na afloop voortzetten of stoppen met behoud van hun rechten |

De acceptatieproef omvat een persoonlijke maker, een onafhankelijke studio en
een organisatie met meerdere ontwikkelaars; publiek en privé; gratis en betaald
waar bevoegd; afwijzing, storing, update met extra rechten, intrekking, herstel
en vertrek. Een geslaagde demonstratie van één publieke app bewijst niet de
private of enterprise-route.

## 9. Verificatie van deze wijziging

Lokaal uitgevoerd met Node 26.13.0:

- `node --test test/appstore*.test.js`: 171 geslaagd, geen overgeslagen toetsen.
- `node --test test/appstore.e2e.js`: 3 geslaagd, geen overgeslagen toetsen.
  De browser bedient ook intrekken, resterende inhoud terugvinden, installatie
  verwijderen en eigen inhoud wissen via de werkelijke schermen.
- `node scripts/build.js`: geslaagd.
- `node scripts/check.js`: geslaagd voor de statische huisregels, registers en
  documentwaarheid; `node scripts/bewijs.js --controle` bevestigt het bijgewerkte
  toetsregister.
- `git diff --check`: geen witruimtefouten.

Deze uitslagen bewijzen de gewijzigde App Store-route binnen de lokale
proefomgeving. De kernproeven gebruiken een testscanner en betaalstub; de
bestaande route- en browserproeven vullen die aan. Ze bewijzen geen nieuwe
private distributie, productiebetalingen of capaciteit voor een groot sociaal
platform. De algemene controle meldt bovendien 912 vervallen APPWERKT-bewijzen;
de platformbrede releasekwalificatie is hiermee niet afgerond. Er is niets
samengevoegd naar main of uitgerold naar productie.

# Het afbouwprogramma — wat RTG heeft toegezegd, afbouwen en bewijzen

### Navigatie: proefkaart vóór de serverstart — 31 december 2026

Basis `470aff65c`. De volledige bcc-appmeting eindigde met een 503 op
/api/nav/kaart ondanks de bestaande SQLite-fixture. De oorspronkelijke meet()
reproduceert die fout lokaal. De navigatiemotor bewaart de eerste netlezing;
de proef legde het pakket pas na de serverstart neer.

De bestaande fixture staat nu vóór de serverstart naast een afzonderlijke,
lege serverdatamap. De bestaande RTG_NAV_NL_DB-instelling wijst naar dat pakket.
Daarmee blijft de controle op een verloren store intact en hoeft de
productiecache niet te veranderen. De volledige Navigatie-meter slaagt nu;
alle gevonden bediening is geraakt. Vier volledige bestanden slagen 47/47,
nul skips, inclusief de bestaande weigering bij ontbrekende Nederlandse data.
Dit kleine synthetische pakket bewijst geen Nederlandse landsdekking.

CURE: schuldreductie verhelpt de te late fixture-initialisatie; consolidatie
behoudt de bestaande pakketbouwer, serverhelper en configuratie; retirement
vervangt alleen de onjuiste opstartvolgorde. Preflight blijft
INSUFFICIENT_CONTEXT, geen onafhankelijk oordeel. Originele nulmeting,
herstelronden en bronnen: `../bronnen/kaartpakket-opstart-herstel/manifest.json`.

De oorspronkelijke mutatiemotor kwalificeert de nieuwe browserproef op
`ac44d5728`: groen, na terugzetten van de late opstartvolgorde precies de
ontbrekende-kaartassertie rood, en weer groen na gecontroleerd bronherstel.
Nul skips; originele producentuitvoer staat in hetzelfde archief.

De volledige bcc-appmeting `52969268180` is intussen bewaard:
114/114 ingangen, 90 BEWEZEN, 23 NIET_GETEST, één configuratieblokkade en geen
defectmelding. Alle zeven producentstappen zijn geslaagd, maar de volledige
uitkomst blijft INCOMPLETE. Originele registers en rapport:
`../bronnen/kandidaat-bcc42e2b1/remote-appbewijs/manifest.json`. Resultaten blijven
bij bcc; de lokaal voorbereide en gepushte `470aff65c` heeft zijn eigen
20 geslaagde stappen, NORM, routecontrole en build in
`../bronnen/kandidaat-470aff65c/manifest.json`. PR #848 blijft concept.


### Afwijzende keuze eerst en gerichte apphermeting — 31 december 2026

Basis `83103705d`. De oorspronkelijke meter bevestigde de proefopzegging
voordat Niet opzeggen was bediend. De bestaande risicosortering zet de
expliciete afwijzing nu vóór de bevestiging. Alle gevonden bediening blijft
meetellen; risico-interceptie, productopzegging en tijdgrenzen veranderen niet.
De echte browserfixture faalt vooraf op precies de klikvolgorde (1 groen,
1 bedoeld rood). Na herstel slagen zes volledige bestanden 49/49, nul skips.
De oorspronkelijke Mecenaat-meter bewijst vervolgens 16/16 in plaats van 15/16.
Bronnen en originele uitvoer: `../bronnen/afwijzende-keuze-herstel/manifest.json`.

CURE: schuldreductie herstelt de volgordefout; consolidatie gebruikt dezelfde
meter en bestaande risicosortering; retirement vervangt geen productfunctie.
Preflight blijft INSUFFICIENT_CONTEXT; geen onafhankelijk oordeel.

De eerdere zeven-schermenmeting op `83103705d` bewijst Nieuws 14/14,
Veilig 42/42, RTG ONE 37/37 en Werk OS 17/17. Wereld blijft 21/25 met Open werk,
Bewaren, Bekijk zaak en Bekijk meer momenten onaangeraakt. Living blijft 19/22:
BUSINESS en LIFESTYLE zijn aria-disabled voor de RTG-persona, Annuleer blijft
onaangeraakt. Deze restpunten worden niet administratief groen gemaakt.
Originele volledige uitvoer: `../bronnen/gebiedsopeners-appmeting/manifest.json`.
Dit zijn gerichte hermetingen; het volledige appregister blijft ongewijzigd.

De oorspronkelijke mutatiemotor kwalificeert de nieuwe volgordeproef op
`39b076ad0`: groen, de bedoelde rode volgordeassertie na verwijderen van de
reparatie, en weer groen na gecontroleerd bronherstel; nul skips. Originele
producentuitvoer en hashes staan in hetzelfde archief onder gerichte-mutatie.


### Websitebeeld na Werk OS-herstel — 31 december 2026

Kandidaat `f9baa6124` haalt NORM, maar de lokale voorbereiding stopt op één
huisregel: het websitebeeld voor organisatie hoort nog bij de vorige
schermbron. De mislukte ronde is volledig bewaard in
`../bronnen/kandidaat-f9baa6124/manifest.json`; routes en build zijn daarna niet
uitgevoerd. De bestaande websitebeeldenproducent legt het echte ingelogde
organisatiescherm opnieuw vast, hergebruikt de twee ongewijzigde beelden op
bron- en beeldhash en actualiseert de websitewaarheid. Het organisatiebeeld
is visueel geïnspecteerd; de pixels bleven gelijk. Geen handmatige herstempel
of normuitzondering. Originele uitvoer: `../bronnen/websitebeelden-herstel/manifest.json`.


### Werk OS: vertraagde focus blijft onder de bovenste laag — 31 december 2026

Basis `8e565437d`. De eerder waargenomen Escape-fout is deterministisch
herleid: de 180ms-callback van ai-toggle focust de opdrachtinvoer opnieuw
nadat een gebruiker een andere dialoog opent. Escape bereikt daarna de
onderliggende invoer en sluit ook het opdrachtgebied. Een echte browserfixture
stuurt uitsluitend de callbackvolgorde en faalt op precies deze focusdiefstal.

De bestaande callback focust nu alleen een nog geopend opdrachtgebied wanneer
er geen zichtbare dialoog openstaat. De 180ms-grens verandert niet. De proef
bewaakt normale focus, een later geopende dialoog, Escape op alleen de bovenste
laag en een intussen gesloten opdrachtgebied. Daarnaast wacht de bestaande
Nieuws-geometrieproef binnen dezelfde timeout ook wanneer haar uitvoerknop
kortstondig nog ontbreekt; alle geometrische eisen blijven behouden.

De nulmeting is 0 groen/1 bedoeld rood. De volledige gelijktijdige selectie die
eerder timingfouten toonde slaagt nu, inclusief de nieuwe focusfixture: zeven
bestanden, 18/18, nul skips. CURE: schuldreductie verhelpt focusdiefstal en een
onveilige wachtpredicate; consolidatie gebruikt bestaande dialoogsemantiek;
retirement vervangt alleen onvoorwaardelijke focus. Preflight blijft
INSUFFICIENT_CONTEXT, geen onafhankelijk oordeel. Originele logs en bronnen:
`../bronnen/vertraagde-focus-herstel/manifest.json`.

De oorspronkelijke mutatiemotor kwalificeert op `1ec3f99c6` de nieuwe
focusbewaking en de actuele Nieuws-proef: groen, precies de bedoelde rode
assertie en weer groen na bronherstel, zonder skips. Originele producentlogs
en hashes zijn bewaard onder `gerichte-mutatie/` in hetzelfde archief.


### Gebiedsopeners: Nieuws, Veilig, Werk, Living en Wereld — 31 december 2026

Basis `12b9fb9d7`. Vijf bestaande gebiedsopeners missen aria-controls. De
artikelknop verwijst nu naar main, Meer naar veiligMeer, de Rahul-knop naar
zijn bestaande opdrachtgebied, Living-knoppen naar hun eigen paneel en
wereldkeuzes naar de feed. Alleen ontbrekende ids en toegankelijkheidsrelaties
zijn toegevoegd; domeincontrollers, bevoegdheden en effecten blijven gelijk.

Vijf volledige browserbestanden falen eerst op de bedoelde ontbrekende relatie.
Na herstel slagen zes volledige bestanden met twee werkers 17/17, zonder skips.
Een eerdere ronde met zes gelijktijdige bestanden faalde bij Nieuws op een
kortstondig afwezige uitvoerknop en bij Werk OS op Escape/focus. Zowel oude als
nieuwe bron slagen afzonderlijk 2/2; dit timinggedrag blijft apart te onderzoeken.
Geen timeout of dekkingsnorm gewijzigd. Volledige apphermeting blijft nodig.

CURE: schuldreductie maakt bestaande gebiedsrelaties expliciet; consolidatie
behoudt de bestaande controllers en meter; retirement verwijdert geen functie.
Preflight blijft INSUFFICIENT_CONTEXT, geen onafhankelijk oordeel. Originele
ronden en vergelijking: `../bronnen/gebiedsopeners-herstel/manifest.json`.

De oorspronkelijke mutatiemotor kwalificeert op `c12986cff` alle vijf
gebiedsrelaties: per browserbestand groen, de bedoelde rode attribuutassertie
na verwijdering, daarna weer groen na bronherstel; geen skips. Alle originele
producentlogs en hashes staan in hetzelfde archief onder `gerichte-mutatie/`.


### Vervolgopeners: bestaande gebieden toegankelijk koppelen — 31 december 2026

De tien-schermenmeting liet Niet opzeggen in Mecenaat en zeven dialoogacties
in RTG ONE achter. Broninspectie bevestigt ontbrekende openersemantiek:
het opzegvoorbeeld noemt zijn gevolggebied niet, Opdracht kiezen kondigt zijn
dialoog niet aan. De bestaande knoppen krijgen aria-controls; de bestaande
RTG ONE-dialoog krijgt een id en de opener aria-haspopup=dialog. Geen nieuwe
bediening, alternatieve route of wijziging aan opzeggen, rechten of opslag.

De twee bestaande browserproeven falen op de basis op de bedoelde ontbrekende
attributen. Na herstel slagen vijf volledige bestanden 24/24, nul skips,
inclusief werkelijk opzeggen, annuleren, opslag, herladen en de RTG ONE-registers.
De oorspronkelijke appmeter moet de resterende klikpaden nog herkwalificeren.
CURE: schuldreductie herstelt ontbrekende toegankelijkheidsrelaties;
consolidatie houdt bestaande bediening en algemene meter aan; retirement
verwijdert geen zakelijke functie. Preflight blijft INSUFFICIENT_CONTEXT,
geen onafhankelijk oordeel. Bronnen: `../bronnen/vervolgopeners-herstel/manifest.json`.

De oorspronkelijke mutatiemotor kwalificeert beide browserproeven op
`282f045d4`: elk groen op de bron, rood op precies het verwijderde openerattribuut
en weer groen na herstel, zonder skips. De originele logs en bronhashes zijn
onder `gerichte-mutatie/` in hetzelfde archief bewaard.


### Omzetdag: opgeslagen tijdstip eenmaal omzetten — 31 december 2026

Basis `c6f5e4ad9`. Het bestaande CPU-profiel toont veel kalenderomzettingen
via `datumVan -> omzetdagVan -> supplier/backoffice`. De bron gebruikte de
huisdatum alleen als geldigheidscontrole en rekende vervolgens opnieuw in de
zaakzone. Een gedeelde interne datumvalidatie verwijdert die eerste omzetting.
ICU, exacte milliseconden, de zaakzone en de grens van 05:00 blijven behouden;
lege of ongeldige opgeslagen tijdstippen blijven null, nooit vandaag.

De nieuwe proef faalt eerst uitsluitend op de tweede kalenderomzetting:
5 groen, 1 bedoeld rood. Na herstel slagen acht volledige tijdzone-, omzetdag-,
leverancierslogboek-, factuurdag-, horecacadans- en klokbestanden 70/70, nul
skips. De lokale microbenchmark vergelijkt 1024 verschillende tijdstippen en
40.960 aanroepen per ronde in zes afwisselende ronden: mediaan 252.07 naar
129.91 ms (48.5% korter). Dit is geen platform-, request-p99- of stormbewijs.

CURE: schuldreductie verwijdert de gemeten dubbele kalenderomzetting;
consolidatie deelt uitsluitend bestaande datumvalidatie binnen dezelfde kern;
retirement vervangt de overbodige huiszoneconversie. Preflight blijft
INSUFFICIENT_CONTEXT, geen onafhankelijk oordeel. Originele bronnen en logs:
`../bronnen/omzetdag-validatie/manifest.json`.

De oorspronkelijke mutatiemotor kwalificeert de nieuwe proef op `5c6b7dd75`: zes
groen, precies de bedoelde rode assertie bij herstel van de dubbele omzetting,
en opnieuw zes groen na bronherstel; nul skips. Originele producentlogs en
bronhashes staan in dezelfde archiefmap onder `gerichte-mutatie/`.

### Vervolgbediening: tien aanvullende schermen gemeten — 31 december 2026

De oorspronkelijke meter draaide op `c6f5e4ad9` over tien eerder onvolledige
schermen. Balans en Bank zijn elk 12/12 bedienbaar; Office is 106/106.
Mecenaat gaat naar 15/16: Spaardoel bewaren is hersteld, Niet opzeggen resteert.
Wereldlaag 21/25, Nieuws 13/14, Ontdek 19/22, Veilig 40/42, RTG ONE 31/38 en
Werk OS 16/17 blijven onvolledig. De zeven resterende RTG ONE-acties zijn
opdrachten achter dezelfde dialoogopener. Geen volledig register overschreven.
Originele uitvoer: `../bronnen/vervolgbediening-overige-apps/manifest.json`.

De CI op oudere kandidaat `bcc42e2b1` heeft een infrastructurele fout bij het
uploaden van schermjournaal-deel-4 (ECONNRESET). De 455 tests van die job
slaagden zonder skips; de job zelf is mislukt. Log en oorzaak zijn bewaard in
`../bronnen/kandidaat-bcc42e2b1/ci-scherm4/manifest.json`.


### Schermmeter: eerst het zichtbare vervolg afwerken — 31 december 2026

Basis `a0298753a`, na de landherkenningreparatie. De echte Wallet-meting
reproduceerde 11/12 bediende knoppen: na Nieuw doel koos de meter Meer en
liet Spaardoel bewaren achter. Een afzonderlijke browserfixture faalde op
precies deze klikvolgorde. Alleen de stand openhouden was onvoldoende; de
algemene navigatie won opnieuw de selectie.

De bestaande meter geeft nieuw zichtbaar vervolg nu voorrang totdat het is
bediend of uit beeld verdwijnt. Hij behoudt dezelfde zichtbaarheidseisen,
volledige noemer, echte klikken, risicobegrenzing en herstelgrenzen. Er is geen
Geld-uitzondering en geen wijziging aan productiebediening of timeouts.
De echte Wallet-hermeting gaat naar 12/12 met Spaardoel bewaren vóór Meer;
heropeningen dalen van 35 naar één. De oorspronkelijke volledige registers
zijn niet overschreven met deze deelmeting.

Vijf volledige testbestanden slagen 36/36 zonder skips: de nieuwe browserfixture,
de bestaande brede meterproef, onderschepping, navigatielinks en de echte
Geld-opslagproef met herladen. De brede proef omvat dialogen, heropenen,
Schoolpas, Gezin, accountwisseling, intrekking, Zorg en het lokale kaartpakket.
Dit is geen volledige app-, platform- of releasekwalificatie.
Bronnen en oorspronkelijke meetuitvoer: `../bronnen/vervolgbediening-herstel/manifest.json`.

De gerichte mutatiemotor kwalificeert de nieuwe selectie op `614491027`: één
groene browserproef, de bedoelde rode volgordeassertie zonder vervolgvoorrang,
en opnieuw groen na bronherstel; nul skips. Oorspronkelijke bewijsbytes en
bronhashes staan in `../bronnen/vervolgbediening-herstel/gerichte-mutatie/`.

CURE: schuldreductie herstelt de selectievolgorde en onnodige heropeningen;
consolidatie gebruikt de bestaande meter en zichtbare bedieningsmerken;
retirement vervangt alleen de onjuiste selectievoorrang. De preflight meldt
onvoldoende algemene context (exit 2), geen onafhankelijke goedkeuring.


### Landherkenning: actuele volgorde en een enkele doorloop — 31 december 2026

Basis `bcc42e2b10ae299ebe76ce5f44252ce9937e4a83`. Het CPU-profiel wees
`landenLaag` aan als kostenpost. De nulmeting vond daarnaast een werkelijk
cachedefect: een verwijderd en opnieuw ingevoegd land behield de oude
voorrang, ondanks de gewijzigde volgorde van de gedeelde LANDEN-tabel.
De bestaande Reiswijzer valideert en zoekt nu in dezelfde doorloop; de huidige
sleutels, objecten en namen blijven bij iedere vraag bepalend. Codeherkenning
en terugval op bekende plaatsen blijven in dezelfde volgorde staan.

De nieuwe regressie zakt op de basis op de bedoelde volgordeassertie (7 groen,
1 rood); na herstel slagen zes volledige reis-, tijdzone-, Mall- en
diensttariefbestanden samen 50/50, zonder skips. De toets omvat hernoemen,
objectvervanging, toevoegen, verwijderen, opnieuw invoegen en vervanging bij
een gelijk aantal sleutels. De lokale microbenchmark vergelijkt 208 vragen,
52.000 aanroepen per ronde, in zes afwisselende voor/na-rondes: mediaan
278,94 naar 249,77 ms (10,5% korter). Dit kwalificeert geen request-p99,
eventloop, volledige storm of release. Normen blijven ongewijzigd.

CURE: schuldreductie is het cachedefect en de dubbele tabeldoorloop;
consolidatie houdt de bestaande Reiswijzer en gedeelde landbron aan;
retirement vervangt alleen de afzonderlijke cachevalidatie. De preflight
meldt onvoldoende algemene context (exit 2), geen onafhankelijke goedkeuring.
Bronnen, rode nulmeting, groene proeven en benchmark staan in
`../bronnen/landherkenning-herstel/manifest.json`.

De gerichte mutatiemotor kwalificeert de naamcontrole op `6288a927c`: acht
groene tests, precies de bedoelde rode assertie wanneer de controle op een
gewijzigde naam ontbreekt, daarna weer acht groen na bronherstel. Geen skips.
De originele logs en bronhashes staan in `../bronnen/landherkenning-herstel/gerichte-mutatie/`;
dit is toetsijking en geen onafhankelijke kwalificatie.


## Gezamenlijke afbouw — 30 december 2026, in uitvoering


### Mall: syntactisch geldige IDOR-tegenpoging — 31 december 2026

De oude appmeting op `3ba07bb5c` blokkeerde Mall op
`POST /api/appstore/eigen-inhoud`: 200 met een bestaande kleine-letter-appnaam,
400 met de generieke nepnaam `ZZ-...`. De daadwerkelijke export leest
`req.session.key`; de hoofdletters stranden al op appnaamvalidatie.

De bestaande kruisproef maakt uitsluitend het `sleutel`-veld van deze route
kleine letters bij de onbekende tegenpoging. Andere velden/routes blijven
ongewijzigd. Geen NAGEKEKEN-uitzondering toegevoegd, geen autorisatie gewijzigd;
inhoudelijke detectie van A's gegevens in B's antwoord blijft actief.

Een proef via de echte routehandler en App Store-kern toont: A ziet A,
B ziet B ondanks vervalste eigenaarvelden, een derde ziet geen gegevens van A,
en een geldige onbekende app geeft hetzelfde lege eigen exportbeeld. De oude
ongeldige nepnaam geeft 400. De nieuwe helperproef faalde eerst op de nog
ontbrekende helper (17/18 groen); dat is geen productregressie. Alle vijf
volledige bestanden slagen daarna 28/28 zonder overslagen, inclusief de echte
Chromium-proef voor privé-appdistributie, intrekking en eigen export.

CURE: schuldreductie is de ongeldige tegeninvoer; consolidatie hergebruikt de
bestaande IDOR-kruisproef; retirement verwijdert geen productcode of lekcontrole.
Preflight exit 2 wegens onvoldoende algemene context, geen onafhankelijk oordeel.
Bewijs: `../bronnen/appstore-idor-ijking/manifest.json`. De volledige
IDOR- en apphermeting moet nog bevestigen hoe dit de platformuitslag beïnvloedt.

De gerichte bronmutatie op `035002976` zet de nep-appnaam terug naar hoofdletters:
10 groene tests, één bedoelde rode assertie, daarna 10 groen na bronherstel,
zonder overslagen of timeouts. Oorspronkelijke logs en bron-/toetshashes staan
in `../bronnen/appstore-idor-ijking/gerichte-mutatie/`; dit is geen volledige
IDOR-run of onafhankelijk veiligheidsoordeel.

De lokale norm op `df4b725cd` blokkeerde terecht op drie nieuwe lege-lijstclaims
zonder positieve vulcontrole (60 tegenover norm 57). De exportfixture maakt nu
via de bestaande installatie- en feedbackroute eigen feedback en eigen berichten;
voor iedere vreemde export bewijst zij eerst dat de eigenaar beide terugziet.
Daarna blijven die gegevens bij de vreemde sessie afwezig. Beide volledige
betrokken testbestanden slagen 18/18 zonder skips; tandeloos telt weer 57.
De norm is niet gewijzigd. De rode normronde is bewaard onder
`../bronnen/kandidaat-df4b725cd/norm.log`; de nieuwe testuitvoer onder
`../bronnen/appstore-idor-ijking/appstore-idor-vulcontrole.log`.

### Huis, Move en Zorg: echte voorwaarden in de voltooiproef — 31 december 2026

Basis `a31ed1690ab343e52e4615d08365bf345ce5a5f9`. Drie mislukte lokale
nulmetingen zijn bewaard; productiecode, normen en timeouts zijn niet gewijzigd.

- Huis gebruikt de bestaande huiszone en kalender voor een verblijf vanaf
  vandaag. Een afzonderlijk bevestigd verblijf over dertig dagen weigert
  check-in en geeft geen deurcode. De bestaande betalingsmelding wordt gelezen.
  Hoofdworkflow 10/10, persistentie 3/3, herstel 4/4; bevoegdheid 4/4.
- Move laat de demo-manager in de geïsoleerde wereld de vereiste uren aanbieden,
  leest de gewone booking/slots-route en boekt pas als die aansluiting bestaat.
  De oorspronkelijke 10:00/13:00/16:00-keten, 90 minuten vertraging en alle
  lees-/herstelgrenzen blijven gelijk. Hoofdworkflow 7/7, persistentie 3/3,
  herstel 4/4; bevoegdheid 2/2. Dit bewijst geen externe beschikbaarheid.
- Zorg leest de opgeslagen pakketverdeling en bindt beide zichtbare geldregels
  via hun id aan de grootboekregels, pakketreferentie, betaler, ontvangers en
  exacte bedragen. Een omschrijving is geen bewijs van een behandelsoort.
  Hoofdworkflow 8/8, persistentie 3/3, herstel 4/4; bevoegdheid 4/4.

Alle drie de antwoordproeven sluiten 3/3. De zes volledige gerichte testbestanden
slagen samen 66/66, zonder overslagen. Veertien fixtures voeren de echte
Zorg-scenariostap uit, waaronder verkeerde ontvangers/betaler, verwisselde
bedragen met gelijk totaal, ontbrekend/dubbel geld en foutieve leeskoppelingen.
Deze geïsoleerde HTTP-scenario's vervangen geen browser- of platformkwalificatie.
Het volledige VOLTOOIPROEF-register is niet met een gedeeltelijke meting vervangen.
Bronnen, nulmetingen en herproeven: `../bronnen/appketens-herstel/manifest.json`.

CURE: schuldreductie is het verwijderen van drie onjuiste meetaannamen;
consolidatie is hergebruik van kalender, managerbediening, slots en grootboek;
retirement betreft uitsluitend vervangen scenario-aannamen, geen productcode.
De brongebonden preflight meldt onvoldoende algemene context (exit 2), geen
onafhankelijke goedkeuring. Alle brede eindpoorten blijven open.

De gerichte mutatiemotor kwalificeert de ontvangerscontrole op `f624e9afd`:
14 groene fixtures, één bedoelde rode assertie wanneer de grootboekontvanger
niet wordt gecontroleerd, daarna opnieuw 14 groen na bronherstel. Geen skips
of timeouts. Oorspronkelijke bewijsbytes en hashes staan in
`../bronnen/appketens-herstel/gerichte-mutatie/`; `MUTATIES.json` is door de
bestaande producent bijgewerkt. Dit is instrumentijking, geen onafhankelijk examen.

### Uitvoeringsvolgorde van de gezamenlijke afronding

De eigenaar heeft het zesfasenplan laten uitvoeren. Dit is de werkvolgorde
binnen dit bestaande register, geen tweede voltooiingslijst of scopevermindering.

1. Oorspronkelijke eisen en implementatie/bewijs herleiden; vijf bronnen,
   vijftien hervormingen, garanties, tien mechanismen en alle productwerelden
   behouden. Een onbekende of externe blokkade blijft expliciet open.
2. Bekende app- en CI-fouten oorzakelijk herstellen; gerichte proeven vóór
   de kostbare volledige metingen. Huis/Move/Zorg hierboven lokaal gesloten.
3. Ontbrekende gezamenlijke gebruikersketens en overige schermen/widgets,
   Rahul, EAP en CURE per bestaande eigenaar afbouwen en afzonderlijk bewijzen.
4. Performance verbeteren vanuit de bestaande profielen, zonder normverlaging.
5. Eén stabiele eindkandidaat: volledige CI met PostgreSQL, appmeting,
   performance, beveiliging, toegankelijkheid, staging en herstelkwalificatie.
6. Onafhankelijke beoordeling, actuele PR en eindrapport. Een mergegereed PR
   sluit de oorspronkelijke opdracht niet automatisch af; geen automatische
   productie-uitrol. Langetermijnbewijs vraagt werkelijk verstreken meettijd.

Bestaande runs op `a31ed1690` blijven bij die kandidaat; geen resultaten van
verschillende versies optellen. Afgeleide registers volgen hun oorspronkelijke
producenten. Nog open: volledige scopeherleiding/implementatie, actuele brede
appmeting, performance, brongebonden eindkwalificatie en onafhankelijk oordeel.

### Ter plaatse: herhaalde betaling meten aan het grootboek

De rode volledige appmeting is lokaal herhaald: de afgebroken huurboeking
wordt correct hervat en beide betaalverzoeken geven 200, maar de oude proef
verwachtte precies één succesvol antwoord. De bestaande betaalroute geeft
bewust ook bij een veilige herhaling 200. De scenariostap controleert nu de
opgeslagen betaalde huur en precies één grootboekregel voor dezelfde referentie,
met huurder, verhuurzaak, soort en exact bedrag. Ook terugboekingen blijven rood.
Productroutes, bevoegdheden en betaalverwerking zijn niet gewijzigd.

De drie volledige toetsbestanden slagen 23/23 zonder skips. Elf fixturegevallen
omvatten dubbele en ontbrekende betaling, verkeerd bedrag, actor, ontvanger,
referentie, terugboeking, onbetaalde huur en mislukte antwoorden. De oorspronkelijke
bron laat twee relevante verwachtingen zakken; de gerepareerde bron slaagt.
De echte Ter plaatse-proef sluit 9/9 kernschakels, 3/3 persistentie en 4/4 herstel,
inclusief herstart en crash. Dit is een deelproef, geen nieuw volledig appregister.
Rode en groene logs: `.release/gezamenlijk/vervolg/terplaatse-*`.

CURE: schuldreductie herstelt de verkeerde economische meetaanname;
consolidatie houdt dezelfde scenario- en Pay-eigenaren; codeverwijdering is niet
van toepassing. De algemene Code Architect-context blijft onvoldoende (exit 2),
zonder onafhankelijke goedkeuring. De automatische bronmutatie raakt de opstelling;
de gerichte ijking op kandidaat `dbe02f00c` laat precies de dubbele-afschrijving-
en terugboekingsgevallen zakken (2/11), met 11/11 groen vóór en na exact
bronherstel. De eerste ijkdeclaratie verwees naar de testnaam in plaats van de
assertiemelding en bleef onvolledig; die originele ronde is bewaard. De juiste
assertiegebonden ronde staat in `../bronnen/terplaatse-betaalbewijs/gerichte-mutatie-assertie/`.
Na verplaatsing van de toetskop is dezelfde gerichte ijking herhaald op
`505d909d2`, eveneens groen/rood/groen, onder `gerichte-mutatie-assertie-slot/`. Huis, Move, Zorg,
de overige appbewijzen en performance blijven open.

De eerste voorbereiding op `e1ff82600` strandt na achttien groene stappen
op twee verouderde documentregisters (ARCHITECTUUR en FUNCTIES) door het nieuwe
toetsbestand. De oorspronkelijke producenten worden opnieuw uitgevoerd;
de rode ronde blijft bewaard in `../bronnen/kandidaat-e1ff82600/voorbereiding/`.

### Beide PostgreSQL-producenten blijven runnergebonden

CI `52955102641` op `230db8476` sluit drie van de vier testscherfen; de vierde
faalt uitsluitend op de oude singletonverwachting in `ci-lokaal.test.js`.
De planner herkent de nieuwe `ronde.yml:dekking` al correct als niet-lokaal,
naast `release-image.yml:image`. De toets eist nu exact beide producenten en
controleert voor allebei `GITHUB_SHA`, de runnerreden en de blokkade. De eerste
lokale correctie vond een platformafhankelijke volgorde (224/225); alleen de
vergelijkingsvolgorde is gesorteerd. Daarna slagen de vijf volledige bestanden
ci-lokaal, bewijsladder, CI-keten, suite-PG en rondePR 225/225 zonder skips.
Er verandert geen plannerregel, workflow, norm, timeout of productiecode.

De volledige suite `52955102158` is na die bekende fout geannuleerd; zij levert
geen volledig PostgreSQL-bewijs. De oorspronkelijke CI-log staat onder
`../bronnen/kandidaat-230db8476/ci-scherf3/`. De algemene CURE-context blijft
onvoldoende (exit 2). Schuldreductie herstelt de verouderde producentverwachting;
consolidatie bewaart de bestaande planner; codeverwijdering is niet van toepassing.
De huurbetalingskandidaat `823f2f211` slaagt vóór deze laatste toetscorrectie
voor norm, 20/20 voorbereiding, nieuwe routes en build. Dat is geen volledige
kwalificatie van de volgende head; de actuele brede CI blijft nodig.

### Leveranciersessie: wacht op de bedoelde sectorpagina

De afgeronde CI op `230db8476` sluit vier van vijf browserdelen. Deel 4
faalt 454/455 op `apps-ui.e2e.js`: de leverancier-app mist de 5000ms-wacht
op een zichtbare app. De sessiehersteller navigeert eerst naar de eigen sector
(`?sector=restaurant` voor KIKUNOI). De oude `state:hidden`-poortwacht kan
ook slagen bij een ontbrekende poort tijdens die navigatie. De proef eist nu
binnen dezelfde 15000 ms de bedoelde sectorpagina én haar bestaande verborgen
poort. Daarna geldt ongewijzigd 5000 ms voor de zichtbare app. Geen productiecode,
DOM-toestand, norm, skip of wachttijd is aangepast.

De ongewijzigde lokale nulmeting slaagt 17/17; dat ontkracht de remote timingfout
niet. Het volledige bestand slaagt na herstel eveneens 17/17, zonder skips.
Oorspronkelijke CI-log: `../bronnen/kandidaat-230db8476/browser4/`; lokale ronden:
`.release/gezamenlijk/vervolg/leverancier-sector-*`. Nieuwe remote bevestiging
blijft vereist. CURE: schuldreductie scherpt de gereedvoorwaarde aan; consolidatie
behoudt het bestaande bootstramien; codeverwijdering is niet van toepassing.
Algemene contextcontrole blijft onvoldoende (exit 2), geen onafhankelijke review.

De gehele eerdere CI eindigt rood op precies testscherf 3 en browserdeel 4;
de overige testscherfen en browserdelen slagen. Beide concrete toetsproblemen
zijn hierboven aangepakt. De uitslag staat in
`../bronnen/kandidaat-230db8476/ci-eindstand.json`; deze bron krijgt geen groene
kwalificatie achteraf. Een volgende kandidaat moet zijn eigen CI doorlopen.

### Volledige suite met bewaard PostgreSQL-bewijs

De bestaande `ronde.yml`-job `dekking` krijgt de afzonderlijke scope `suite`.
Hij draait dezelfde volledige suite met PostgreSQL, Redis en routejournaal,
controleert de oorspronkelijke PG-bytes met `ci-pg-bewijs.js` en bewaart
`SUITE.json` en `.release/pg-bewijs.json` samen, ook bij rood. Een andere
kandidaat dan de uitgecheckte bron wordt geweigerd. De extra meetronden en de
schrijvende registervoorsteljob draaien niet voor deze scope; de normale
volledige ronde behoudt alle bestaande poorten. Er worden geen images
gepubliceerd. Het suite-artifact is invoerbewijs, geen releasegoedkeuring.

De eerste kandidaat `16ef63308` haalde 19/20 lokale voorbereidingsstappen.
De bewijsladder vond een onopgeloste kandidaatvariabele bij samenhang.
Die variabele was onnodig op de gehele job gezet; nu staat zij uitsluitend
op de broncontrolestap die haar gebruikt. De oorspronkelijke producentketen
blijft herkenbaar en de bewijsladder wordt niet versoepeld. De eerste
reparatie aan alleen stapvoorwaarden hielp niet (104/105); ook die rode
ronde blijft bewaard. Na beperking tot de stap slagen de vier volledige
bestanden (bewijsladder, CI-keten, suite-PG en rondePR) 105/105 zonder skips.
De volledige suite-run `52952346295` is na die bevinding
geannuleerd om rekentijd op de bekende foute kandidaat te vermijden.

De bestaande CI-scopebinding blokkeerde de wijziging eerst; na inspectie zijn
uitsluitend de veranderde scopegraaf en de beperkter gemaakte voorsteljob
opnieuw gebonden. De performanceproducent en zijn doel blijven ongewijzigd.
De drie volledige bestanden `ci-keten`, `suite-pg` en `rondepr` slagen 34/34
zonder skips, inclusief verkeerde kandidaat en vervangen bewijsbytes.
De algemene Code Architect-context blijft onvoldoende (exit 2); geen
onafhankelijke goedkeuring. Logs staan onder `.release/gezamenlijk/vervolg/suite-pg-*`.

De voorbereiding op `8a136e0f1` slaagt 19/20 en vindt alleen een oude
Experience-bronbinding door de aangepaste Maison-toets. Die volledige rode
ronde staat in `../bronnen/kandidaat-8a136e0f1/voorbereiding/`. De bestaande
Experience-, widget-, premium- en NEXT-producenten worden in volgorde opnieuw
uitgevoerd. De uiteindelijke suite-uitkomst en overige releasepoorten blijven open.

### Afgeronde kandidaatmetingen en Maison-herstel — 31 december 2026

Kandidaat `3ba07bb5c` haalde lokaal 20/20 voorbereiding, staging en de remote
CodeQL-, desktop/mobiel- en lokale-kwalificatieworkflows. Volledige CI
`52925063447` faalt op Maison (389/390 in browserdeel 2); de totale mergepoort
blijft dicht. Het deelmenu bewaart Logboek of Taken bij herladen, terwijl de
proef direct op een zichtbare personeelslijst wachtte. De proef opent nu
Personeel via de echte navigatie en controleert dezelfde opgeslagen contactnaam.
Maison en de twee volledige DS-deelmenubestanden slagen 6/6 zonder skips.
De ongewijzigde lokale nulmeting slaagde door timing; dat ontkracht de remote
fout niet. Broninspectie is vastgelegd, maar algemene Code Architect-context
blijft onvoldoende (exit 2), zonder onafhankelijke goedkeuring. Bewijs:
`../bronnen/kandidaat-3ba07bb5c/maison-herstel/manifest.json`.

Performance-run `52928129404` is BLOCKED: p99 233 ms tegenover 144 ms,
eventloop-p99 119,4 ms tegenover de bestaande norm 61 ms, doorvoer 426
tegenover 491/s. Diagnostische run `52950184708` gebruikt CPU-profielen op
precies dezelfde kandidaat; dit is geen herkwalificatie van latere wijzigingen.
App-run `52928132612` meet 114/114 apps: 85 BEWEZEN, 23 NIET_GETEST,
5 GEBLOKKEERD_DOOR_DEFECT en 1 GEBLOKKEERD_DOOR_CONFIG. De voltooiproef
heeft zeven open bewijzen bij Huis, Move, Zorg en Ter plaatse; oorzaakonderzoek
moet productfouten van verouderde scenario-aannamen onderscheiden. De originele
artifacts staan onder `../bronnen/kandidaat-3ba07bb5c/remote-appbewijs/` en
`remote-performance/`. De volledige, aan dezelfde bron gebonden PostgreSQL-suite
ontbreekt nog. Geen volledige afronding, merge of productie-vrijgave.

### Afgeleide bewijsinvoer na doelgroepreparatie

De nieuwe doelgroepregressie vraagt een nieuwe BEWIJS-telling; die is door de
bestaande producent bijgewerkt. De volgende registerronde op `28d5321f6`
slaagt 888/889: uitsluitend de Experience-bronhash is nog oud na de gewijzigde
handelingindex. Experience, widgetinventaris, premiuminventaris en NEXT-werkboek
zijn in afhankelijkheidsvolgorde herleid. Drie volledige regressiebestanden
slagen 74/74 zonder skips. Dit actualiseert invoerbindingen; de bestaande
NOT_TESTED-kwalificatie blijft staan. Rode ronde, herleiding en proeven:
`../bronnen/main-1cc7-integratie/doelgroep-afleidingen/manifest.json`.

### Registervolgorde en doelgroep van losse schermscripts

Kandidaat `081b4f1b1` haalt de volledige norm, maar stopt bij de twintigste
voorbereidingsstap: de twee Loop Fabric-projecties en de handelingindex waren
vóór hun invoerregisters herleid. De bestaande producenten draaien nu na de
actuele schermroutes, schermfuncties en mutatiecontracten. De drie volledige
registerbestanden slagen eerst 11/11 zonder skips.

De diffinspectie vond vervolgens een echte doelgroepregressie: routes in het
eigen losse RTG Kantoor-script werden niet meegeteld, waardoor zes handelingen
hun kantoorlabel zouden verliezen. De bestaande schermbronlezer deelt nu zijn
selectie van eigen scripts met de doelgroepbepaling. Gedeelde en vreemde
scripts blijven uitgesloten; gemengde domeinen blijven gemengd. Een nieuwe
regressie faalt eerst en slaagt na herstel. Vijf volledige bestanden slagen
25/25, nul skips. Het kantoorlabel blijft behouden; 24 bestaande handelingen
van vijf andere schermen krijgen hun brongebonden kantoor- of zaaklabel terug.
Serverautorisatie blijft bij de bestaande officeAuth-/zaakgrenzen.

Schuldreductie: verouderde afleidingen en verloren doelgroepkoppeling;
consolidatie: dezelfde schermbronselectie voor lezer en doelgroep;
retirement: geen handeling, norm of autorisatie vervalt. Rode voorbereiding,
rode regressie, groene deelproeven en diffs zijn bewaard onder
`../bronnen/main-1cc7-integratie/registervolgorde/manifest.json`.
De volledige lokale en remote kwalificatie volgen op de nieuwe kandidaat.

### Verse mutatieproeven na PR854 — 31 december 2026

De volledige norm op `6f65acc6b` stopte uitsluitend op 287 ongemeten toetsen
bij een ongewijzigde grens van 282. De zes nieuwe toetsen zijn vervolgens
op die bron gemeten: kantooractor, prijscredit en verkoopcredit herkennen
bronmutaties; Stad en Werkleren herkennen ook verkeerde domeininhoud met de
toegangsdeuren open. De automatische motor kon de telefoon-CSS niet muteren.
Daarom doorliep dezelfde producent een expliciete bronmutatie: groen voor de
wijziging, de verwachte labeloverloopassertie op 320 pixels bij de oude CSS,
en groen na herstel. Nul skips; de oorspronkelijke bronhash is teruggezet.
Dit is gevoeligheidsbewijs voor deze zes toetsen, geen volledige appmeting.

Schuldreductie: zes ontbrekende meetrecords; consolidatie: de bestaande
mutatiemotor en bewijsschrijver; retirement: geen norm, toets of grens vervalt.
Rode norm, volledige logs en registerverschil staan onder
`../bronnen/main-1cc7-integratie/mutaties/manifest.json`; de expliciete CSS-proef
bewaart de drie TAP-uitslagen met hashes onder `telefoontegels-mutatie/`.
De volledige lokale en remote kwalificatie blijven vereist.

### Main PR854 en aanvullende CI-bevindingen — 31 december 2026

Main `1cc7e063b` is met behoud van beide geschiedenissen geïntegreerd in
`398da05f6`. Alle 47 conflictpaden hebben een archief van basis, eigen bron en
main onder `../bronnen/main-1cc7-integratie/mergeconflicten/`. 45 paden zijn
afgeleide uitvoer en worden opnieuw herleid. De twee overige conflicten
betreffen de expliciete adaptief-hostlijst en de controle op alle cookiehosts.
De bestaande kantoordeurreparatie blijft behouden. Main voegt creditnota's,
sessiegebonden kantooractoren, Stad-bediening en Werkleren toe.

De volledige 28 geraakte testbestanden leveren eerst **748/750, nul skips**.
Beide fouten horen bij de onbedoeld teruggekomen oude `sociaal-prive`-hostnaam;
de actuele hostlijst behoudt het nieuwe Stad-scherm. Na correctie slagen het
volledige hostbestand en de twee aanvullende CI-herstelbestanden samen
**111/111, nul skips**. Dit is geen tweede volledige groene 750-proevenronde.

De oude remote kandidaat fbac680b7 vond daarnaast twee concrete fouten:
Code Architect verwachtte een niet langer rechtstreeks gekoppelde historische
browserproef; de controle eist nu beide werkelijk direct gekoppelde bron- en
browserproeven. De Wereld-proef las soms de laadmelding als lege einduitslag;
zij wacht nu binnen dezelfde 15 seconden op de vereiste eindtekst. Inhoud,
taalwisseling, context en brede bewijsvereisten blijven behouden. Volledige
rode en groene logs: `../bronnen/main-1cc7-integratie/ketens/manifest.json`.

De oorspronkelijke integratievoorcontrole vermeldde ontbrekende bestanden
voor 22 nieuwe main-paden; dit is bewaard en niet als geslaagde voorcontrole
gepresenteerd. De gerichte herstelvoorcontrole valideert het schema met
contextwaarschuwingen en geeft geen onafhankelijke goedkeuring. Canonieke
projecties, volledige lokale voorbereiding en remote CI blijven vereist voor
de uiteindelijke combinatie. Geen merge naar main of uitrol.

### Releasepoort en NEXT-werkboek — 31 december 2026

Kandidaat `fbac680b742e7d497e964c755b2d222a6ede16d3` slaagt voor de
geïsoleerde stagingrepetitie: 300 verzoeken zonder fouten, failover binnen
62 ms zonder mislukte probes, Sentinel restrict/isolate/restore en audit groen.
Tijdelijke gegevens zijn verwijderd. Dit is geen productie- of prestatievrijgave.
De aanvullende releasepoort stopt na groene Rust-, Sentinel- en huisregelproeven
bij een verouderd RTG NEXT-werkboek. Archief van beide ronden:
`../bronnen/kandidaat-fbac680b7-vervolg/manifest.json`.

De bestaande generator herleidt het werkboek naar de actuele bron: 114 ingangen,
318 declaratieve schermsignatures en de werkelijk opgeslagen APPWERKT-stand
`NIET_GETEST`, in plaats van de achtergebleven historische `BEWEZEN`-tekst.
De planningcontrole en beide volledige planning-/bewakerbestanden slagen
**57/57, nul skips**. Geen productbewijs, norm of onafhankelijk oordeel aangepast.
De volledige releasepoort moet op de nieuwe kandidaat opnieuw slagen; remote
metingen op fbac680b7 blijven uitsluitend bewijs voor die eerdere kandidaat.


### Instroom uit main 0b95af0ea — integratie, nog niet gekwalificeerd

Main is via PR #836 en #849 doorgegaan. De bestaande integratiebron
`a5dabc06c` is veilig vastgelegd als lokale checkpointtak; deze samenvoeging
behoudt beide geschiedenissen en de vijf oorspronkelijke werklijnen.
119 conflictpaden zijn inhoudelijk beoordeeld. De gedeelde duelzaal,
bibliotheekkast, raadstafel en blokeditor zijn gecombineerd met DS-bediening,
focus, native dialogen, timeropruiming en bescherming tegen oude zoekantwoorden.
De expliciete accountdeur, actuele onderlinge marktafrekening, EAP-bronkoppeling
en beperkte kerneltoegang blijven behouden.

De eerste gerichte ronde vond drie fouten (19/22); na herstel slaagt dezelfde
volledige reeks **22/22, zonder skips**: bouwdoek, dagkamer, bibliotheek,
spelwereld en sitemaker-context. Bewijs en bronhashes worden bewaard in
`../bronnen/main-0b95-integratie/`. Dit zijn gerichte proeven op de combinatie,
geen volledige repository-, platform- of releasekwalificatie.

Het ongebruikte `werk/actieregister.js` is verwijderd: alle 28 oude
module-routeparen staan in de 44 handelingen van de bestaande nieuwe eigenaar
`werk/handelingen.js`; de referentiecontrole vindt geen achtergebleven lezer.

De aanvullende domeinronde bevat 27 proeven: eerst 25 groen en twee fouten.
De twee volledige geraakte bestanden zijn na herstel opnieuw gedraaid:
**11/11 zonder skips**. De overige 16 proeven waren groen. De accountdeur wordt
nu expliciet gecontroleerd op nul anonieme raadaanvragen én een rechtstreekse
HTTP401; Sociëteit behoudt de toegankelijke verwijderactie en zichtbare foutmelding.
Koopje/Werk, beide overheidsloketten, websitebewaring/export en WerkOS-context
slagen in de overige domeinproeven. Dit vervangt geen brede kwalificatie.

Build, handelingenindex en de drie appbeelden zijn op bron `5eaab811a` opnieuw
aangemaakt (vastgelegd als `67156de73`). De eerste bronkaarten en catalogi zijn
herleid in `4d175d65b`. De transportinventaris had nog twee oude rechtstreekse
EAP-clients geregistreerd; deze consumenten staan nu bij de bestaande centrale
client. De inventarisgenerator en alle **30** bestaande inventaris- en
clientfunctionaliteitsproeven slagen. Geen protocol- of algoritmewijziging en
geen nieuwe productiekwalificatie. Overige registerherleiding loopt nog.

De aanvullende browsermeting van alle blokactieknoppen bevestigt in de drie
editors het bestaande DS-doel van 48 × 48 pixels (**3/3**). De vermoede verkleining
door gecombineerde CSS trad niet op; geen CSS gewijzigd. De bestaande
browserproef bewaakt nu de werkelijk gemeten bedieningsvlakken.

**Open:** overige geraakte domeinproeven, volledige controle en remote CI.
47 conflicterende registers/beeldartefacten dragen voorlopig de oude lokale
momentopname; `.release/gezamenlijk/vervolg/main-0b95-projecties-open.json`
bewaart beide inhoudshashes en de nog uit te voeren herleiding door de bestaande
eigenaar. Die oude snapshots zijn nadrukkelijk geen bewijs voor deze combinatie.
De volledige oorspronkelijke opdracht en alle eerder genoemde open punten
blijven gelden. Geen main-merge of deployment uitgevoerd.




### CI-herstel op de gezamenlijke bron — 30 december, vervolg

De remote uitgangsmeting van deze herstelreeks betreft `1c0dbf39c` in concept-PR #848.
De volledige remote ronde daarop is **niet geslaagd**: alle vier unitdelen en
vijf schermdelen zijn rood, evenals containerherstel, de toegankelijkheids-
samenvoeging, Desktop/Mobiel en CodeQL. De lokale kwalificatieworkflow slaagde.
De bewaarde logs bevatten 66 unieke unitfouten en 177 unieke schermfouten;
dit zijn bevindingen op die oude kandidaat, geen nieuwe telling na herstel.
Archief: `../bronnen/remote-1c0-unit-scherm-fouten-volledig.tar.gz` met manifest;
de eerdere overige CI-logs staan in `../bronnen/remote-1c0dbf39c-fouten`.

De laatste volledige lokale voorbereiding vóór deze vervolgwijzigingen was
`6964e7e26`: alle twintig stappen VOORBEREID, normcontrole, route-instroom en
idempotente build geslaagd. Archief: `../bronnen/kwalificatie-6964e7e26.tar.gz`.
Ook dat kwalificeert de nieuwe onderstaande bron niet. De bronbinding en alle
canonieke projecties moeten na de samenhangende herstelronde opnieuw worden
afgeleid; vervolgens zijn volledige lokale én remote kwalificatie vereist.

| Bron / bewijsarchief onder `../bronnen/` | Herstel en werkelijk gemeten deelresultaat |
|---|---|
| `remote-presentatie-602319f0b`, `mobiele-contracten-4ce1582e2` | Canonieke AI-scriptinhoud vervangt HTML-tagfilter; persoonlijke hoofdbeelden gebruiken hun bestaande eigenaar en uitsnede. Gerichte presentatieproeven groen; mobiele contracten Chromium 7/7 en WebKit 13/13. |
| `herstelquarantaine-14188d64f` | Containerverwachting volgt de bestaande herstelquarantaine; twaalf functionele herstelproeven slagen. Geen nieuwe lokale containerkwalificatie geclaimd. |
| `toegankelijkheid-69b18c2f5` | Springlinkcascade, Foundation-linkcontrast, canvasbediening en Ateliersprong hersteld. Acht beginproeven rood, acht na herstel groen; 24 bestaande regressieproeven groen. |
| `ci-contracten-bc595e81e` | Zes dubbele DS-imports verwijderd met behoud van winnende volgorde; twee echte PG-proeven in verplichte lijst; actuele VM- en expliciete duurzaamheidsfixtures. 77/78 aanvankelijk groen, resterende modulebudgetproef daarna 1/1; geen budget verhoogd. |
| `agenda-host-c2d60fb8c` | Echte mislukte SQLite-COMMIT bij agenda schrijft geen RAM- of schijfrij en geeft 503; retry en herhaling blijven eenmaal. Actuele hostfixtures aangesloten. 40/40 groen, inclusief rode beginproef. |
| `edge-transport-af44b5c74` | Bestaande Edge-clients gebruiken het centrale transportbeleid. Drie echte TLS-handshakegevallen plus bestaande regressies: 33/33. Uitsluitend defensieve functionaliteit en interoperabiliteit. |
| `toestandswachten-f1a24c2eb` | Vijf vaste browserwachttijden vervangen door werkelijke bewerkings- of schermtoestand. Zes klokcontroles en zes browserscenario's groen. |
| `presentatiecontracten-2255330c9` | Zes oudere presentatiesuites toetsen de actuele DS-root, native dialogen en daadwerkelijke eigenaar; alle fysieke cookiehosts blijven getoetst. 24/24 groen. |
| `ci-schermmotor-99b716849` | De volledige schermjob bouwt nu dezelfde locked Rust-release als de incrementele job. Zes workflowcontroles en één echte reisaanvraagbrowserproef groen. |
| `werkos-browser-8ee540653` | Bestaande werktransacties via zichtbare DS-bediening; rechten, weigering, regelherstel en A-B-A-sessiewissel behouden. Vier volledige browserscenario's groen. |
| `aanraakdoelen-8a0dbeb43` | Elf zelfstandige navigatielinks op negen schermen hebben het bestaande 48px-aanraakdoel. Negen nieuwe beginproeven rood; 17 toegankelijkheidsproeven en 32 ontwerpcontroles groen. |
| `uitvoeringsprivacy-9a40f198c` | Andermans goedkeuringsvoorstel geeft exact hetzelfde antwoord als een onbekend voorstel. Vijf legacy- en acht EAP-HTTP-proeven groen. |
| `eap-idembesluit-5298e05b8`, toelichting ingekort op `d78c9fde3` | Zes EAP-routes blijven bij hun eigen duurzame herhaalbesluit, buiten de generieke antwoordcache. Zes idempotentieschuldcontroles en acht HTTP-proeven groen; schuld terug binnen bestaande grens, module 10212 bytes. |
| `schermregistratie-0dcdca777` | Bestaand reisatelier en lab-afdruksjabloon expliciet in het bestaande eigenaarsregister. Elf volledige controles tegen verse scherminventaris groen. |
| `vroege-overgang-a01addf09` | Bestaande generator herstelt uitsluitend de vroege overgangsobserver op 212 schermen. Vier eerste-paint-, zes controller- en drie echte navigatieproeven groen; generator daarna idempotent. |

Vervolgreeksen, eveneens brongebonden in `../bronnen/`:

| Archief / commit | Herstel en begrensd bewijs |
|---|---|
| `contextcontracten-701d37057` | 24 native schermen dragen geen onjuiste legacy-layoutverklaring meer; echte Edge-producent en canvasdelenregister aangesloten. 53/53 bron- en browsercontroles groen, inclusief negen echte reisbureauproeven met Rust-motor. |
| `appkamerthema-752bf8557` | Acht volledige appkamerproeven gebruiken de actuele thema-eigenaar en lezen ook gebundelde CSS-herkomst. Bewaren en heropenen van lokale mailconcepten behouden; geen externe bezorging. |
| `randencontrast-668c9c25d` | Werkelijk fout accentcontrast in de instellingen hersteld met het bestaande tokenpaar. 19 toegankelijkheids- en acht contrastcontroles groen. De twee nieuwe springlinkproeven waren al groen; daarvoor is geen productreparatie geclaimd. |
| `wereldcontracten-c63da6f28` | Actuele wereldbeelden, daglink, expliciete adaptieve consumenten en één DS-Edge bewaakt. 95 broncontroles en twee bestaande volledige browserscenario's groen. |
| `stuurrailbeleid-92b39274f` | Reisroute blijft expliciet voorstel; werkelijk verboden bestel- en kantoorroute blijven uit de resolver. 37/37 rail-, beleids- en corpuscontroles groen. Historische reisprojecties in het proefcorpus zijn hiermee niet volledig bijgewerkt. |
| `exporttaal-557537fa2`, `exportlaadgraaf-dec93f886` | Atelier en werkelijk gevuld onderzoeksdossier laden de bestaande taalrail. Projectwaarden en lokale conceptinhoud blijven buiten UI-vertaalverzoeken. Inerte native afdruktemplate maakt de laadgraaf herleidbaar, zonder uitzondering in de bewaker. 16 taal-, twee onderzoeks-, acht atelier- en 32 ontwerpcontroles groen op hun vastgelegde reeksen; geen claim van volledige vertaling van alle talen. |
| `life-dagbron-1e20fc065` | Synthetische lange bronlabels door de echte Life-renderer: 320/390/768px, 200 procent tekst en RTL, met raakbaarheid en zonder overloop. Bestaande opslag-/toegangsproeven behouden. Twee bron- en drie browserproeven groen; geen CSS-reparatie nodig. |
| `antwoordinventaris-d6dfc9967` | Bestaande generator hermeet alle 409 waarneembare profielen; vier eerder onwaarneembare blijven apart geregistreerd. Zes inhoudelijke profielverschillen gecontroleerd. Volledige premiumbroninventaris opnieuw gegenereerd: 368 HTML-bronnen, waarvan 334 publieke. Acht eerder falende suites samen 542/542 groen. |
| `wereldbrowser-0992e9f8c` | Vier wereldhomes op zes breedtes met eigen inhoud en echte acties. Correcte bestaande lagenmeting legt 1:1-chipcontrast op donkere cover bloot; bestaand coverkleurpaar herstelt gewone, hover- en geselecteerde toestand. 59/59 wereld-, component- en ontwerpcontroles groen; aanvullende semantische chipcontrole 2/2. |
| `edge-ruststand-a9a86a919` | Memo, Saloon en Werkstatus gebruiken de bestaande zichtbare opening vanuit de lippen. Saloon-menu op dekkend vlak, schaduw en minstens 4.5:1 tekstcontrast getoetst. Vier volledige browserscenario's groen, met echte opslag, intrekking/toegang, lezen/bewaren/teruggaan en bronuitval. |
| `25a8a317b` — `../bronnen/rtmail-bediening-25a8a317b` | Twee volledige RTMail-ketens groen: archiveren/ongedaan maken/weigering en team oprichten/toewijzen/afhandelen. Bestaande zichtbare Edge-bediening gebruikt; echte lokale servercontrole behouden. |
| `0c9d079e3` — `../bronnen/deelbediening-0c9d079e3` | Vier deelmenu-/toestemmingsproeven groen. Dezelfde paneelwissels en deep-links; intrekken verwijdert de zorgdeling bij de bron, terwijl de andere toestemming blijft bestaan. |
| `189c3d922` — `../bronnen/kosten-werkmerk-189c3d922` | Echte regressie hersteld: tenantaccent ontbrak in de DS-werktafel. Bestaand accent blijft uitsluitend aan de eigen merkbalk, ook RTL; herkomst en lege tenant blijven eerlijk. Kostencontrole leest actief gebundelde DS. Rode baseline 1/3; daarna 38/38 kosten-, merk-, werktafel- en ontwerpcontractproeven groen. |
| `6aaae9729` — `../bronnen/schileigenaren-6aaae9729` | Bestaande paneeleigenaar kopieert geen aria-hidden decorpijlen meer in knopnamen. Unieke vier backoffice-panelen en reisacties blijven echt bereikbaar. Uurwerk getest op resterende erfenishost, met positieve uitsluiting op DS. Acht volledige browser-/bronproeven groen; eerdere foutdiagnoses bewaard. |
| `c5777aa74` — `../bronnen/verhindering-c5777aa74` | Twee volledige browserketens groen: zichtbaar verklaarde blokkeringen en vertaler. Leeg resultaat blokkeert kopiëren; echte woordenboekvertaling ontgrendelt, leegmaken blokkeert opnieuw. Bestaande verouderd-antwoord-, bronuitval- en lokale-opslagcontroles behouden. |

**Gerichte eenheidshermeting op `0992e9f8c`: 737/737 groen, nul skips.**
Dit zijn de 35 volledige testbestanden waarin de oude remote kandidaat zijn
66 eenheidsfouten had. Archief: `../bronnen/eenheidsherstel-0992e9f8c`.
De eerdere ronde op `d6dfc9967` had 736/737: de nieuwe dynamische dossierloader
was niet herleidbaar. Die fout is door de inerte, statische template gerepareerd;
de bewaker is niet versoepeld. Dit is geen volledige unit-suite of nieuwe remote
CI-ronde. De volledige bronbinding, afgeleide projecties, premiuminventaris en
releasevoorbereiding moeten op de volgende kandidaat opnieuw worden vastgelegd.

Deze reeksen overlappen en worden niet opgeteld tot platformdekking. Geen norm,
minimumdekking of onafhankelijkheidsvereiste is verlaagd. CURE-preflights met
contextonbekenden zijn geen geslaagde onafhankelijke beoordeling. De volgende lokale voorbereiding wordt uitsluitend op een schone, opnieuw gebonden
kandidaat uitgevoerd; het bijbehorende rapport blijft commitgebonden. Alle vijf
bronwerklijnen, vijftien hervormingen, vijf garanties en tien permanente
mechanismen behouden hun volledige scope. De resterende scherm-/unitfouten,
hoofdacties binnen duimbereik, export- en taalcontracten, zeven centrale hosts,
volledige widget-/domeinmatrix, indirecte bevoegdheidsgrenzen en onafhankelijke
releasekwalificatie blijven OPEN. Er is niets naar main samengevoegd of naar
productie uitgerold.

### Permanente mechanismen: gezamenlijke uitvoering en bewijs

De tien definitieve aanvullingen van de eigenaar staan in MODULAIR. De volledige
bronberichten en openbare uitwerking zijn bewaard in
`../bronnen/rtg-one-permanente-mechanismen.json`; de hoofdopdracht is aangevuld.
Deze tabel voegt werk toe en sluit geen eerdere hervorming of garantie af.
De actuele app-/scherminventaris blijft de noemer, niet het historische getal 114.

| Mechanisme | Bestaande eigenaar / bron | Huidige implementatie en ontbrekend werk | Concrete acceptatie en kandidaatbewijs |
|---|---|---|---|
| 1. Automatische regels | Code Architect; `scripts/lib/experience/subjects.js`, `scripts/veranderbereik.js`, CURE/NORM | Scherm- en appinventaris en conservatieve impact bestaan. Automatische toepasselijkheid over API, widget, agent en achtergrondtaak is niet volledig bewezen. | Een onbekende nieuwe functie met ontbrekende aansluiting moet worden ontdekt en afgekeurd. Bestaande impactproeven zijn referenties; volledige toekomstfixture OPEN. |
| 2. Verbeteringen doorgeven | `scripts/lib/evidence-dag.js`, `scripts/impactbereik.js`, bestaande releaseketen | Omgekeerde bewijsafhankelijkheden en volle CI bij onbekende impact bestaan. Compatibiliteit, begrensde uitrol en herstel per techniek/afnemer blijven OPEN. | Gedeelde bronwijziging invalideert relevante afnemers; een niet-geraakte bron mag alleen met aantoonbare equivalentie bewijs behouden. Geen uitrol verricht. |
| 3. Widgets | Domeinbron, Authority/EAP; `server/kern/reisbureau-eap.js`, `public/shared/edge/reis-uitvoering.js` | Reiswidget en reisboek delen brongebonden uitvoering; niet alle widgetfamilies en werelden zijn gekwalificeerd. | Bestaande widget/EAP- en browserscenario's omvatten herstel, actorwisseling en intrekking. Historische gezamenlijke 125/125 EAP-ronde is deelbewijs; alle widgets OPEN. |
| 4. Kwaliteitsregels beschermen | CURE/NORM; `.github/workflows/ci.yml`, `scripts/lib/proof-envelope-cure.js` | Normen zijn niet versoepeld. GitHub dwingt vier checks en actuele branch af; verplichte onafhankelijke goedkeuring ontbreekt. | Bewuste verlaging van norm, test of bewijs mag geen eigen groen opleveren. Onafhankelijke handhaving blijft OPEN; een test uit dezelfde wijziging is geen onafhankelijk oordeel. |
| 5. Nieuwe-app-proef | Bestaande inventaris, eigenaar, impact en kwalificatie | Bestaande tijdelijke Git-fixtures toetsen bewijsbinding. De samengestelde fictieve app met alle acht gevraagde ingangen/effecten ontbreekt nog. | Scherm, widget, API, domein, synthetische gevoelige stroom, taak, Rahul-capability en neptransactie ontdekken en overtredingen afkeuren. Geen productieresten. OPEN. |
| 6. Reizen over domeinen | Domeineigenaren, Authority, EAP, Experience | Reisaanvraag/EAP/agenda/herstel hebben gerichte ketenproeven; volledige oorspronkelijke domein- en scenariomatrix is niet gekwalificeerd. | Onderbreking, intrekking, dubbelen, gelijktijdigheid en uitval toetsen met echte canonieke handelingen en gecontroleerde externe fixtures. Volledige kandidaatkwalificatie OPEN. |
| 7. Asymmetrische overerving | `server/opzet/domeingrens.js`, `GRENZEN.json`, bronautorisatie | 244 expliciete contexten, geen globale interface. Zestien opslagrechten verwijderd; 34 brede opslag- en 35 accountcontexten blijven. Indirecte ingangen en achtergrondwerk niet platformbreed bewezen. | Negatieve reflectie-/schrijfproeven en 42/42 zaak-/grensproeven plus 51/51 HTTP-proeven op de gezamenlijke bron. Geen automatisch recht door registratie. Verdere afbouw OPEN. |
| 8. Herkwalificatie | `scripts/lib/stempel.js`, `scripts/lib/bewijsraakvlak.js`, `scripts/lib/experience/evidence.js` | Aantoonbaar gat gerepareerd: GRENZEN is nu gedeelde runtimebron in de bestaande bronclassificatie. Omgevingsconfiguratie en alle overige externe/persistente beleidsbronnen blijven te onderzoeken. | Oude bewaker: 3/4 nieuwe proeven faalden, positieve equivalentiecontrole slaagde. Na reparatie 14/14 kandidaatbindingsproeven groen, nul skips: gewijzigd, toegevoegd, verwijderd en ongecommit beleid worden geweigerd; identieke bron en documentatie blijven geldig. Brede regressiecontrole 120/120 groen op 61b5163bb; onafhankelijke kwalificatie nog OPEN. |
| 9. Vervangbaarheid | Domeincontracten, `server/db/index.js`, `server/kern/ai.js`, EAP-protocol | Bestaande infrastructuur- en providergrenzen blijven eigenaar. Geen nieuwe adapter of live wissel. Compleet compatibiliteits-/migratiebewijs voor alle technische vervangingen ontbreekt. | Gecontroleerde implementatiewissel bewaart semantiek, migratie, foutuitkomsten en herstel. Gevestigde cryptografische interoperabiliteit uitsluitend defensief. OPEN. |
| 10. Bewakers verbeteren | CURE/NORM/Code Architect; bestaande CI/review en bewaarde referentiegevallen | Concrete blinde vlek in bewijsbinding gevonden en gerepareerd. Geen onafhankelijke menselijke goedkeuring verplicht op main; aanpassing van de controle is dus nog niet onafhankelijk gekwalificeerd. | Positieve en negatieve oude/nieuwe referentiegevallen, brongebonden volledige CI en onafhankelijk oordeel. GitHub-bron: `main-bescherming-mechanismen.json`; reviewervereiste 0, code-owner- en last-push-goedkeuring niet verplicht. OPEN. |

Herkwalificatielogs: `herkwalificatie-tegenproef.log` (oude bron, 1 groen/3 rood),
`herkwalificatie-binding.log` (nieuwe bron, 14/14) en preflight (exit 2,
contextonbekenden). Dit versterkt een bewaker, maar vervangt onafhankelijke
beoordeling niet. Er zijn geen branchrechten of productie-instellingen gewijzigd.

De eerste mutatieronden op de gezamenlijke bron hebben 36 eerder ongemeten
bestanden daadwerkelijk gemeten; de werkvormproef is daarnaast opnieuw gericht
beproefd. De drie bron-signaalproeven en twaalf eerste themafiles hebben ieder
een groene baseline, bedoelde assertiefout en groen herstel. De algemene
linkinspectiemutatie is als onderbroken ronde bewaard; zijn resterende eigen
kindprocessen zijn gestopt en de bron is via de bestaande herstelroute hersteld.
De opvolgende gerichte kaartproef is geldig. Alle bronkopieën en bewijs blijven
bewaard. Twee geïsoleerde werkbomen hebben elk 42 overige themafiles gemeten op
`c9bc43f94`: 78 bestanden hebben een groene baseline, bedoelde assertiefout en
groen herstel, zes waren al rood en zijn niet als gemeten geteld. Alle 84 records
zijn na controle van bronherstel, test-/bronhash en bewijs-/TAP-hashes opgenomen;
per record blijft de werkelijk gemeten commit staan. De hoofdwerkboomstempel
is hiermee niet als nieuwe meting voorgesteld. Manifest:
`../bronnen/mutatie-thema-samenvoeging.json`; volledige brongebonden uitvoer in
`../bronnen/mutatie-thema-{a,b}-c9bc43f94`. De voorraad ongemeten bestanden daalt
van 426 naar 348, boven de ongewijzigde norm van 282. Deze parallelle metingen
zijn geen prestatiemeting of volledige platformkwalificatie.


De zes al-rode browserbestanden uit de themameting zijn hersteld bij hun bestaande
eigenaren. Beroepen en Schoolbieb gebruiken de actuele bewaarbediening, benoemen
specifieke lessen en melden fouten inline. Klas gebruikt de werkelijk beschikbare
les breuken. Het Rijksloket leest steminformatie via de bestaande medewerkersregie
(in plaats van een ledenroute met een medewerkerssessie); de voorbereidingsactie
is teruggezet. Privékantoor hergebruikt de gedeelde paneelversie/foutafhandeling
naast zijn bestaande actor-/beurtgrens en heeft zijn focusactie terug. Daardoor
kan een oud antwoord niet over het nieuwe zakenpaneel schrijven.

Payroll wordt afzonderlijk gemeten in demo en een nieuwe lokale installatie met
demo uit en een via bootstrap geregistreerde eigenaar. Vier echte werktafels
blijven bereikbaar zonder voorbeeldrun; zonder medewerkers is er geen exportbron.
De vijfde voorbeeldwerktafel en echte export worden in demo getoetst. De eerdere
poging een demo-eigenaar na uitschakelen van demo te hergebruiken werd terecht
geweigerd; deze beveiliging is niet veranderd.

Bewijs op Node 26.15.1: Foundation 10/10 en Privékantoor 1/1 in
`browser-herstel-derde.log`; de daarna gewijzigde Loket/Payroll-proeven 6/6 in
`browser-herstel.log`, nul skips. Dit zijn 17 afzonderlijke scenario's, geen
platformkwalificatie. Eerdere mislukte herstelronden blijven bewaard. Preflights
melden contextonbekenden (exit 2), geen architectuurgoedkeuring. Nieuwe gerichte
mutatieproeven op deze herstelde bron volgen; de historische rode records blijven
vooralsnog eerlijk rood.


De bredere regressiecontrole van stempels, raakvlakken en Experience-poorten
slaagt 120/120 op `61b5163bb`, Node 26.15.1, nul skips (`binding-regressie.log`).
Aanvullende nulproeven vonden incomplete VM-fixtures na de extracties. Vier
werkfixtures laden nu de echte navigatie-owner; de notitieproef laadt de echte
bron-/URL-koppeling en de bureauproef leest de geëxtraheerde eigenaar. Alle
race-, sessie-, opslag- en herstelasserties blijven behouden. De Social-proef
toetst nu zowel uitsluiting van legacy CSS op DS als de bestaande legacyfallback.
Camera heeft zijn ontbrekende render-blocking overgangsobserver terug. Deze
acht gerichte bestanden slagen 129/129 zonder skips (`bronfixtures.log`);
Camera-browsercontrole is daarna geslaagd in de hieronder genoemde 9/9 ronde. Geen algemene vrijgaveclaim.


Op `61b5163bb` zijn negen aanvullende gerichte themaproeven groen vóór en na
herstel en rood op de bedoelde fout. De tweede algemene unitronde heeft 78
bestanden onderzocht: 29 detecteren een fout, drie overleven de aangeboden
operatoren, 26 hebben geen gevonden module, vier geen bruikbare mutatie, één
muteert zichzelf en vijftien zijn al rood. De laatste groepen tellen niet als
gemeten. Geen generieke ronde krijgt achteraf een verzonnen TAP-drieluik.
Gecontroleerde registers, uitvoer, selectie en bronbinding staan onder
`../bronnen/mutatie-vm-extra-61b5163bb` en `../bronnen/mutatie-herstel-61b5163bb`;
het samenvoegmanifest heet `mutatie-vervolg-samenvoeging.json`. De voorraad
ongemeten bestanden is nu 307; de norm 282 blijft staan. Nieuwe bronreparaties
maken deze historische metingen niet automatisch bewijs voor de nieuwe kandidaat.

De bestaande presentatiecontracten volgen nu de werkelijk gemigreerde DS-eigenaar
voor Work, Mall en Foundation. Alleen de canoniek aangewezen hulpruimten hebben
hun strikte neutrale contract zonder persoonlijke shell; een ontbrekende uitgang
of toegevoegde persoonlijke shell faalt. Twee ontbrekende lettertypelinks zijn
hersteld. Het Foundation-homeblad is zonder wijziging van regelinhoud of volgorde
gesplitst in 8360 en 3993 bytes, beide onder 10 KiB. De foto blijft afkomstig van
de bestaande gedeelde world-home-owner. De 18 bronproeven en negen browserscenario's
(Camera, Beroepen, Schoolbieb en Foundation-home) slagen op Node 26.15.1 zonder
skips: `presentatiecontracten.log`, `presentatie-browser.log` en
`foundation-blad-splitsing.json`. Dit is gericht integratiebewijs, geen algemene
kwalificatie. Oude mislukte ronden zijn bewaard.


De Work OS-broncontrole volgt ook voor Office de bestaande centrale embedded-
bovenbalk en containerafhankelijke presentatieregie. De volledige gerichte proef
slaagt; `werkruimte-contract.log` bevat de uitkomst. Functielijst en Magnaat-
capabilities slagen op de hoofdwerkboom in `registers-basis.log`; hun historische
rode workerrecords zijn daarmee niet als nieuwe mutatiemeting opgewaardeerd.


Op `40f8d4c25` zijn 25 aanvullende gerichte bronmutaties daadwerkelijk ontdekt.
Iedere proef heeft een groene beginrun, de bedoelde assertiefout en een groene
herstelrun op Node 26.15.1, zonder skips. Bron-/testhashes en alle stdout-/stderr-
hashes zijn gecontroleerd. De voorraad ongemeten bestanden daalt van 307 naar
282, precies de bestaande normgrens. Dit is nog geen volledige normuitslag.
De proeven bewaken onder meer late antwoorden, bevestiging, intentieopruiming,
werkelijke dialoogopening, bronroutes, offline-inhoud en de centrale presentatie.
Volledig bewijs: `../bronnen/mutatie-contracten-40f8d4c25`; de bestaande proeven
en norm zijn niet versoepeld. De tijdelijk gewijzigde bronnen zijn hersteld.


De volledige normronde op `52b669503` had nog één rode meter: drie overlevers
uit de generieke operatorronde (0,1%, norm 0). De tests betreffen inhoudelijke
register-/grenscontracten; gewone booleaanse operatoren raken hun foutklasse niet.
Drie gerichte mutaties op dezelfde schone kandidaat zijn ieder ontdekt met groen
begin en herstel: gewijzigde runtime-toolnaam, ontbrekend toestemmingsdoel en een
afwijkende clientbelofte. Volledige gecontroleerde TAP-/bronbinding staat in
`../bronnen/mutatie-grenscontracten-52b669503`. De algemene overleefde ronde blijft
bewaard; de tests en norm zijn niet aangepast. Volledige hercontrole volgt.


De eerdere WebKit-fouten zijn hersteld in de proeven voor de actuele eigenaren.
De Travel-proef gebruikt de echte Rust/EAP-keten, wacht op de asynchrone
voorbereiding en verliest het antwoord bij confirm; mislukte reconcile blijft
onzeker en leidt niet tot een tweede aanvraag. De bestaande gegevens-,
privacy-, ontvangst-, status- en overflowasserties blijven behouden. De
WebKit-CI-job bouwt daarvoor dezelfde vastgepinde Rust-motor.

Alle acht huidige routes worden rechtstreeks vanaf de server als DS-scherm
getoetst, inclusief echte iframes zonder tweede Edge. Foundation-wereldnavigatie
en Work-bediening zijn expliciet als lokale inhoud behouden en getoetst op
enkelvoudige aanwezigheid, handelingen en afwezigheid van een tweede vaste rand.
De drie oorspronkelijke Edge 2-voorkeurregressies blijven ongewijzigd draaien
tegen de echte command-entry en legacy-eigenaren in een expliciete geïsoleerde
presentatiefixture; ze worden niet als huidige DS-productbediening voorgesteld.
De bestaande V4-negatieve controle blijft staan. Chromium en WebKit slagen
ieder 33/33 op Node 26.15.1, nul skips (`browser-contracten-{chromium,webkit}.log`).
Eerdere rode ronden zijn bewaard. CI-contractcontrole slaagt; CURE-preflight
blijft contextonbekenden melden, geen onafhankelijke goedkeuring.


Vracht, Journalistiek en Reispolis vragen hun actuele werkvorm nu via de
bestaande domeineigenaar (`magZaak`); hun routers ontvangen geen `db` meer.
De oorspronkelijke drie negatieve beginproeven falen op aanwezig opslagrecht.
Na herstel slagen 80/80 grens- en domeinproeven op Node 26.15.1 zonder skips,
inclusief de bestaande HTTP-scenario's. Alle 24 zaakhandelingen weigeren een
andere werkvorm en intrekking, voeren de toegestane handeling eenmaal uit en
behouden hun authenticatie. Lezen, schrijven en reflectie geven geen opslag
prijs; ook een gewijzigde bevoegdheidsregel wordt opnieuw gelezen. Geen cache,
nieuwe rechten of nieuwe opslaglaag. De overige 41 opslagcontexten en indirecte
bereiken blijven open. Logs: `drie-zaakgrenzen-{baseline,gericht,regressie}.log`.

Zorgwallet sluit als vierde router aan op de bestaande eigen werkvormvraag;
ook hier verdwijnt `db` uit de routercontext. De matrix raakt alle 30
zaakhandelingen in de vier domeinen. Bovendien bleek muntkoop bij een
ontbrekende paspoortpoort door te gaan (tegenproef: 200 in plaats van 503).
Afwezige, defecte en ongeldige controles stoppen nu met een herstelbare 503;
een echte afwijzing blijft 403 en alleen expliciete toestemming laat door.
Na herstel betaalt dezelfde herhaalde koop eenmaal via de echte walletkern
met een synthetische betaalnaad. Er is geen externe betaling uitgevoerd.
Op `22491f518` slagen 55/55 proeven zonder skips, inclusief HTTP, gratis account,
verplicht toestelbewijs en idempotentie. De eerdere 41 unit-/grensproeven
zitten deels in deze ronde en worden niet opgeteld. Volledig brongebonden
bewijs: `../bronnen/zorgwallet-22491f518`. Er blijven 40 brede opslagcontexten.
De volledige normcontrole op `2129bb248` slaagde; diens voorbereiding vond
alleen een verouderde handlerprojectie, die nu opnieuw wordt afgeleid.


De volledige normcontrole slaagt ook op `ac45fb5d8`, inclusief de walletfix.
Een aanvullende bronhashcontrole vond vervolgens de afgeleide widgetinventaris
achter op Experience. De voorbereiding is gecontroleerd onderbroken; dit is
geen geslaagde kwalificatie. De canonieke widgetgenerator vernieuwt uitsluitend
de invoerbinding: historische inventaris, actuele rijen en tellingen zijn
identiek gebleven. Daarna volgt één nieuwe schone voorbereidingsronde.


De vijf postrouters delen nu de bestaande `rtmail-wie`-eigenaar, eenmaal
samengesteld in `routetoegang`. De gepubliceerde interface is onveranderlijk;
`db` en de algemene codenaamopzoeker verdwijnen uit alle vijf routecontexten.
De teamroute gebruikt dezelfde adresafleiding in plaats van een kopie. De
sessie bepaalt de identiteit, nooit de body; rolintrekking, een vervangen
opslagobject en gewijzigde codenaam blijven direct zichtbaar. Lezen, schrijven
en enumereren geven geen opslag of rollenlijst prijs. Alle bestaande
route-authenticatie blijft bij de werkelijke routers en hun submodules.
Op `1386da685` slagen 116/116 bron-, domein- en HTTP-proeven zonder skips,
inclusief ledenpost, zaakpost, postvak, schrijven, teams en bewaarbeheer.
De zeven nieuwe beginproeven faalden aantoonbaar op de oude bron.
Bewijs: `../bronnen/postidentiteit-1386da685`. Dit brengt brede opslagcontexten
van 40 naar 35; 35 accountcontexten en verdere indirecte begrenzing blijven open.
De lopende remote CI hoort nog bij de eerdere, lokaal voorbereide en gepushte
kandidaat `1c0dbf39c`, niet bij deze vervolgwijziging.


De volledige norm op `fa1264497` wees de extra centrale postdienst en vier
ongebruikte imports af. De identiteit staat nu onder de bestaande `rtmail`-
eigenaar; de teamroute gebruikt diezelfde projectie. Geen norm is verlaagd.
Op `dbcff8d6f` slagen dezelfde 116 proeven opnieuw zonder skips. De drie
betrokken meters zijn 1317 breedte, 193 gedeeld en 0 ongebruikt; volledige
herkwalificatie volgt. Bewijs: `../bronnen/post-eigenaar-dbcff8d6f`.

Het Atelier ontvangt de bestaande Salonfoto-projectie via zijn eigen beperkte
webinterface, zonder databasebevoegdheid. De canonieke toestemming, selectie,
naamsvermelding en limiet blijven bij `salonpromo`. Intrekking en vervangen
opslag worden opnieuw gelezen; de uitkomst bevat geen bronrijen of privévelden.
Ontwerpers krijgen deze Atelierhandeling niet door registratie. Drie nieuwe
beginproeven waren rood; 57/57 grens-, Atelier- en Salonfotobankproeven slagen
zonder skips op `2e4eb8dac`. Bewijs: `../bronnen/atelier-brongrens-2e4eb8dac`.
Brede opslagcontexten dalen van 35 naar 34; 35 accountcontexten blijven open.
Deze deelproeven zijn geen volledige platform- of releasekwalificatie.


De registercontrole op `2e5a6c49a` vond een verschoven hardgecodeerd WebKit-
regelnummer en een verouderde Experience-bronhash. De test bindt nu exact aan
workflow, job en testdoel; de ontbrekende-voorzieningseisen blijven ongewijzigd.
Het bestaande Experience-register is opnieuw afgeleid. Beide volledige
registerproeven slagen samen 88/88 zonder skips (`registerverwijzing-toets.log`).
De mislukte voorbereidingsronde blijft bewaard; volledige hercontrole volgt.


De volledige normcontrole slaagt op `f95ababa5`: geen ratel overschreden, 25
meters ruimer dan hun grens. Dit bewijst de normvoorraad, geen gedrags- of
productievrijgave. De daaropvolgende lokale voorbereiding vond vier verouderde
projecties (bewijsindex, bundelindex, taalbewijs en organisatiebeeldherkomst).
De bestaande generatoren hebben ze vernieuwd. De taalproef draait daadwerkelijk
27/27 zonder skips; de drie taalrapporten blijven expliciet géén volledige
productierijpheid voor 114 talen claimen. Eén organisatiebeeld is opnieuw
opgenomen en twee ongewijzigde beelden zijn brongebonden hergebruikt; de
beeldbytes veranderen niet. De Foundation-serviceworkercache is door de
bestaande build bijgewerkt. Uitvoer: `laatste-{bewijs,deelindex,language-proof,
websitebeelden,websitewaarheid}.log`. De nieuwe kandidaat krijgt opnieuw de
volledige lokale voorbereiding, route-instroomcontrole en idempotente build.


Zes zaakrouters (Alpine, Marina, Gebouw, Clubs, Planners en Verzorging) ontvangen
geen db meer. Hun bestaande inrichtingseigenaar beantwoordt uitsluitend de
werkvormvraag via de actuele canonieke capregel. Kinderopvang deelt alleen
deze boolean-handeling via zijn bestaande beperkte interface, geen inrichting
of schrijfrechten. De contextmeters dalen naar 2867 naamtoekenningen en 44 brede
opslagcontexten; 35 accountcontexten blijven. De 42 kern-/grensproeven en 51
bestaande HTTP-domeinproeven slagen op Node 26.15.1, nul skips, inclusief alle
betrokken zaakroutes en directe intrekking. Logs: `zaakrechten-kern.log` en
`zaakrechten-http.log`. Dit bewijst deze verkleining, niet alle indirecte
referenties of representatieve platformprestaties. CURE-preflight hield vier
contextonbekenden (exit 2); dit is geen groen architectuurexamen.

De volledige norm op `71db334ea` heeft na bronherstel nog precies één
overschrijding: 462 ongemeten mutatieproeven tegenover maximaal 282. Geen norm
is versoepeld. De 416 bewaarde mergebronkopieën zijn hashgecontroleerd buiten
de productboom geplaatst in `../bronnen/samenvoeg-bronkopieen`; hun manifest
bewaart de oude en nieuwe paden. Daardoor telt de scanner geen archiefbron meer
als product. Log: `norm-na-rtgone.log`; de eerdere vervuilde metingen blijven
als archief bewaard. Mutatiekwalificatie en volledige CI blijven open.


RTG ONE is inhoudelijk geïntegreerd met behoud van beide Code Architect-ingangen
(`dossier` en `verify-candidate`) en de expliciete toegangsproxy. De gezamenlijke
bron heeft 244 contexten, 2873 naamtoekenningen, 50 brede opslagcontexten en
35 accountcontexten. In stuur vervangen één bevestigingsinterface en beperkte
Edge-handelingen de oude losse bevestig/intrek/EAP-kernnamen; app/auth blijven
expliciet. Geen nieuw globaal recht en geen nieuwe Edge-context.
Na samenvoeging slagen 82/82 grens-, referentie- en hostslotproeven en opnieuw
125/125 volledige bestaande EAP-proeven onder Node 26.15.1, nul skips.
Logs: `rtgone-integratie-grenzen.log` en `rtgone-integratie-eap.log`.
De twee inkomende mutatierecords zijn historische, brongebonden uitslagen;
beide ouderregisters zijn bewaard. Canonieke projecties worden hierna opnieuw
afgeleid. De nieuwe NORM-tanden uit #847 blijven ongewijzigd: 2874/50/35.
Platformbrede verdere afbouw, mutatieachterstand, volledige CI en de vijf
platformgaranties blijven open; de referentiemethode wordt niet blind verspreid.


CI op bron `7c99e3fef` / tree `c960d61ec220c1a20217e1dc5d14c4f39acbc8d2`
haalde alle twintig voorbereidingsstappen, CodeQL en de lokale kwalificatieroute,
maar faalde op acht NORM-tanden en de desktopaudit. De volledige CI-suite werd
niet uitgevoerd. PR #848 blijft draft; geen merge of uitrol.

Herstel op de gezamenlijke werkbron: de bestaande reisopslagdeur vervangt één
directe db.data-lezing. Bevestigen, intrekken en EAP delen de bestaande
bevestigingseigenaar; Edge-subroutes ontvangen alleen app/auth en hun benodigde
handeling. Member-, staff- en supplierinterfaces blijven ongewijzigd. De
bronmeters zijn 493 db-deuren, 1317 kernnamen, 193 gedeelde namen en 136
functienaampatronen, binnen de bestaande grenzen. Twaalf bundeldelen hebben hun
feitelijke onderwerp; drie widgetartefacten hebben een expliciete bron- of
fragmenteigenaar. De widgetinventaris heeft een negatieve structurele ratel:
verdwenen schermen/eigenaren/hoofdtaken en nieuwe ononderzochte deelapps falen.
De oorspronkelijke historische deelappvragen blijven open.

De desktopaudit toetst neutrale hulppagina's, openbare projectie, lokaal
ontwerpatelier en exportsjabloon tegen hun bestaande eigen contracten. Ze zijn
niet overgeslagen. Tegenproeven weigeren een onbereikbare nooduitstap, persoonlijke
widgets op de projectie, ontbrekende ontwerpuitleg en een kapot exportsjabloon.
Lazy beelden buiten het viewport blokkeren de audit niet; kapotte zichtbare
beelden blijven rood. De Bordeaux-alias en donkere detailcontrasten zijn
centraal hersteld. Build en beeldherkomst zijn via hun bestaande producenten
ververst. Op Node 26.15.1: 13/13 browserproeven, 79/79 domeinproeven en afzonderlijk
11/11 eigenaar/widgetproeven; afzonderlijk 20/20 registerratelproeven op
Node 24.18.0. Alle genoemde ronden zonder overslagen.
De zes eerder falende auditroutes slagen op zowel 390 als 1440 pixels.
Logs: `.release/gezamenlijk/vervolg/ci-herstel-*`. Dit is gerichte reparatie,
geen volledige platformkwalificatie. Ongemeten mutatieproeven en herleiding van
de overige registers blijven open voordat een nieuwe CI-kandidaat wordt gepusht.

De eigenaar heeft vervolgens RTG ONE #847 voor integratie én platformbrede
architectuurafbouw overgedragen. Bron `87b002ec3567b5e5be152207df02e2ad25397d77`
wordt in dezelfde tak verwerkt. De vijftien hervormingen en vijf garanties uit
MODULAIR blijven volledig onderdeel van de hoofdopdracht, naast Schermen,
Widgets, Agents en CURE. De 244 contexten, 2874 naamtoekenningen, 50 brede
opslagcontexten en 35 accountcontexten zijn bronmetingen; ze moeten na integratie
opnieuw worden vastgesteld. Geen globale interface terugzetten, geen normen
versoepelen en geen registermerge als nieuwe meting opvoeren.


De volledige bestaande EAP-suite op Node 26.15.1 slaagt nu voor 125/125, nul
skips (`eap-node26-herstel.log`, bron `151b556ec`). De eerste ronde had 124/125:
de Trust Anchor-browserproef probeerde de ingeklapte actiebalk rechtstreeks te
bedienen. Hij opent nu de lippen via de bestaande helper; alle intrekkings-,
onzekerheids- en heruitvoeringsasserties blijven behouden. De echte nieuwe
routewaarnemingen zijn met de historisch geverifieerde invoer verenigd via de
canonieke producent: 5862/5862 aanroepdekking, kwalificatie NIET_VASTGESTELD.
Deze unie is uitdrukkelijk geen actuele volledige geslaagde CI-suite.

Kandidaat `faa930f752` haalde op Node 26.15.1 alle negentien broncontroles.
De registerstap faalde: 878/885 geslaagd, nul skips. DOORBELASTING, EDGEKAART,
GROEPVORM, HANDELINGSKLASSE en sprongindex waren verouderd; daarnaast misten
zeven EAP/planroutes in de historische waarnemingsunie (twee falende toetsen).
De vijf projecties zijn via hun canonieke generator op schone bron bijgewerkt.
De nieuwe volledige EAP-ronde gebruikt de voorgeschreven Node-versie en echte
routejournalen. Oude waarnemingen zijn aan hun bestaande hashes getoetst; hun
herkomst blijft historisch en wordt geen actuele volledige kwalificatie.
De eerdere gerichte gedragproeven draaiden op Node 24.18.0.

De volledige lokale voorbereiding op `ae93dbd7c` eindigde met 18/19 bronstappen
groen; alleen de deltapoort faalde, de registerstap is daardoor niet uitgevoerd.
De acht meldingen betroffen drie onschone registerstempels, inline exportstijl,
twee nog niet verklaarde bestaande stuur-routerverbindingen, groei van de server
en browseroverslag in een API-test. Geen norm is versoepeld. De export gebruikt
zijn bestaande stylesheet; Agenda en Notities delen hun afhankelijkheidsobject.
De loonstrook behoudt de volledige API-keten en browsercontroles via één fixture,
met een afzonderlijke browserproef en overeenkomstige DS-contractverwijzing.
Gerichte herstelronde: 20/20 geslaagd, nul skips (`deltaherstel-tests.log`).
De registers worden opnieuw op schone bron afgeleid; de vorige voorbereiding
is geen kwalificatie van deze herstelde kandidaat.

Reis-hervatten is aanvullend gebonden aan de gekozen Reisboek-bron en de
actuele contextgeneratie. Een oud antwoord kan het nieuwe werkstuk niet
overschrijven; een ontbrekende of misvormde lijst telt niet als nul uitvoeringen.
Drie regressies falen op de oude bron (7/10); na herstel 13/13 gerichte
EAP-/bronbindingtests, nul skips. Sluiten en heropenen bewaakt ook late
presentatie-antwoorden zonder de nieuwe bediening te blokkeren.

De bestaande Rahul/widgetbrowserproef loopt nu door met de echte Rust-motor
en SQLite: concept bewaren, twee onafhankelijke werkstukken, invoer in scherm,
Edge-voorbereiding, expliciet EAP-akkoord, verloren antwoord, readback en
bronstatus na herladen. Intrekking bij de tweede voorbereiding voorkomt een
extra aanvraag; sessiewisseling kan de eerste bron niet openen. De voormalige
widgetaanvraagproef onderschept nu EAP-confirm in plaats van de oude directe
boekroute, met behoud van alle bestaande herstelinvarianten. De gecombineerde
reisbrowserronde slaagt voor 11/11, nul skips (`reisketen-eap-browser.log`).
Dit is een lokale functionele keten, geen externe getuige of volledige
productie-/herstelkwalificatie. De voorbereiding op `cdef985c0` is bewust
onderbroken voor dit herstel en telt niet als groen.

Aanvullende gezamenlijke controle: build en statische huisregels geslaagd
(`huisregels-herstel.log`). De echte websitebeelden zijn bijgewerkt en bekeken.
De brede browserronde had 26/28 groen; Aandacht bevatte twee gelijknamige
navigatie-/bewaaracties, en de partnerproef verwachtte de achterhaalde zakelijke
pas. Giftgegevens en Gift noteren zijn nu onderscheiden; de gratis-accountgrens
blijft behouden. De herstelronde heeft 25/26 groen; alleen de drukproef van het
leerpaspoort faalde door een nog lopende automatische scroll vóór indrukken.
De proef wacht nu op een stabiele knoppositie en verifieert de echte drukfocus;
naladen tussen indrukken en loslaten blijft de getoetste storing. De volledige
leerpaspoortronde slaagt daarna voor 8/8, nul skips. Deze rondes overlappen.
Dynamische school- en backofficehelpers gebruiken nu de bestaande DS-eigenaar.

De geïnstalleerde PostgreSQL 16.16 is afzonderlijk gestart op loopback met een
nieuwe tijdelijke cluster en eigen inlog. Alle 16 EAP-/reisketenproeven slagen,
nul skips: echte commits, SIGKILL, gelijktijdige workers, intrekking en
herstelquarantaine (`eap-postgres.log`). Cluster en processen zijn opgeruimd.
Dit vervangt geen HTTP-, container-, externe getuige- of productiekwalificatie.
BEWIJSSCHULD legt de groei van 762 naar 763 met reden vast: het bereikbare
ledenvoorstel `/api/reisbureau/boek` mist nog een afzonderlijke gevolgmeting.
Definitieve ontwerpcontrole: 323 gemigreerde schermen, geen schendingen.
Build en taalbewijs slagen; de taalproducent meldt uitdrukkelijk nog geen
volledige productiegereedheid voor 114 talen. Nieuwe kandidaatbinding en
volledige lokale voorbereiding volgen op schone bron.

Schermen `d518a77d2` is nu inhoudelijk samengevoegd (118 oorspronkelijke
conflictbestanden, alle drie bronstages bewaard). De eerdere afgebroken proef
hieronder blijft historische verantwoording. Nieuwere bank-, partner-, school-,
service-, widget- en herstelwerking blijft behouden. Twee overlappende
Schermen-implementaties voor weergave en inklappen zijn vervallen ten gunste
van de bestaande centrale Edge; beide gebruikscontracten blijven getest.

Reisactiecontract 3 verbindt optionele Reisboek-bron, live aanbod, EAP-claim en
ontvangst onder één collectiegrendel. De extra combinatieproeven toetsen
bronverwijzing zonder privé-inhoud, bronverlies, pasverlies en intrekking.
`eap-combinatie-tests.log`: 30/30; `aanvullende-combinatie.log`: 60/60.
De browserronde voor dagelijkse kamers en school heeft 18/20 groen; twee
reisproeven vroegen de oude altijd zichtbare balk. Met de actuele lippenopening
slaagt `browsers-reis-edge.log` voor 17/17 inclusief reisaanvraag,
antwoordverlies/heropenen, Reisboek-invoer en beide Edge-contracten. Nul skips.
Deze groepen overlappen en worden niet opgeteld. De mislukte rondes blijven
bewaard. De ontwerpmeter mat 323 gemigreerde schermen zonder schendingen
vóór de laatste Edge-consolidatie; definitieve hermeting volgt.

De nieuwe herstelquarantaine staat vóór de eerste wissel van een levende
database, ook bij hervatting na een onderbreking. Validatie van uitgepakte
archieven blijft ervoor; proefherstel verandert de levende grens niet.
Vier Linux-specifieke back-upketenproeven zijn op deze Mac nog rood door
ontbrekende GNU-commandosemantiek. Docker-daemon is niet beschikbaar.
Alle registers en de kandidaatbinding moeten opnieuw worden afgeleid;
volledige CI, containerkwalificatie en de overige mastervereisten zijn open.


De eigenaar vraagt zelfstandig door te bouwen tot de volledige opdracht is
uitgevoerd; de oorspronkelijke scope en bewijsgrenzen blijven gelden. De vorige
kandidaat `228b171d1` haalde alle twintig lokale voorbereidingsstappen;
`CI_FULL_REQUIRED` bleef terecht open. Die uitslag geldt alleen voor die bron.
Actuele main `d9e6f5fad` brengt nieuwere payroll-jaargang en twee bestaande toetsen.
Deze zijn behouden; 23 gerichte payrolltests groen, nul skips. Twaalf conflicten
betroffen afgeleide registers. De gewijzigde payroll-mutatieregel is naast de
bestaande regels behouden; bewijsstempels worden geen nieuwe kwalificatie.
Bronstages staan onder `.release/gezamenlijk/vervolg/main-stages`; gezamenlijke
hergeneratie volgt na de inhoudelijke Schermen-integratie.

De eigenaar bundelt Schermen (#821), Widgets (#830), Agents (#831) en Cure
(#827) in één opdracht. Volledige bronopdrachten en de hoofdopdracht staan in
de bovenliggende werkmap. Deze sectie is de bestaande afbouwregistratie voor
het vervolg; de volledige scopes blijven behouden.

Basis main `6a8b2f54a`. Geïsoleerde integratietak
`codex/rtg-gezamenlijke-afbouw`; bronbranches en hun werkmappen blijven intact.
Rahul op `4eadbabc6` en CURE op `f1238cb0b` zijn samengebracht. Zeven conflicten
betroffen afgeleide projecties en MUTATIES: achttien CURE-toetsregels zijn
zonder inhoudelijk overlappende regelwijzigingen aan de Rahul-stand toegevoegd;
beide ouderregisters en basis zijn bewaard onder `.release/gezamenlijk`.
315 gerichte combinatieproeven geslaagd, nul skips, Node v24.18.0 op macOS
arm64 (`cure-agents-tests.log`). Geen volledige CI- of releasekwalificatie.

Widgets op `e485da60f` is toegevoegd. De bronconflicten betreffen bouwstempels;
alle niet-conflicterende widgetwijzigingen blijven aanwezig. Registerconflicten
worden via de canonieke generatoren herleid. De combinatieproef vond 152/154
groen: een achterlopende widgetinventaris en een permissietoets die op een
module-submap crashte. De toets leest nu recursief alle JS-modulebestanden.
Een tijdelijk onbekende permissie in de bestaande submap travel wordt correct
afgewezen; na verwijderen van die injectie 4/4 groen. De gehele gerichte ronde
is daarna 154/154 groen, nul skips (`widgets-tests-herstel.log`). De historische
widgetnulmeting blijft behouden. Drie echte websitebeelden opnieuw gegenereerd;
build geslaagd. Plaatsvorm is daarna op schone bron opnieuw gemeten en vastgelegd in
`726051c16`; geen override gebruikt.

CURE-beoordelingen: schuldreductie herstelt de gebroken permissie-inventarisatie;
consolidatie gebruikt de bestaande toets en bronregistergeneratoren; retirement
verwijdert alleen de vlakke directory-aanname. Geen productrechten, normen,
timeouts of bewijsgrenzen versoepeld. De tegenproef en mislukte eerste ronde
blijven bewaard. Geen nieuw algemeen scannerframework.

Schermen is niet in zijn geheel overgenomen. De werkelijke proefmerge op de
gecombineerde kandidaat had 117 conflictbestanden en is afgebroken zonder verlies
van de drie geïntegreerde lijnen. Oudere bank- en partnerteksten, verschillen
in schoolfuncties en EAP versus reisboekopslag vragen inhoudelijke integratie.
Bronbranch `d518a77d2` blijft intact; conflictinventaris onder `.release/gezamenlijk`.

Eerste begrensde Schermen-stap: RTG One uit `2286ee724`, met behoud van de drie
nieuwere terugwegen in main (frictie afsluiten, intentie herzien, automatisering
laten vervallen). Alleen One toegevoegd aan het actuele DS-contract; gedeelde
legacybladen niet verwijderd. 38 unit-/brongerichte tests en twee browserproeven
groen, nul skips. Browser controleert echte opslag, reload, huisisolatie,
voorbereiden zonder schrijven, modal/Edge, drie breedten, drie thema's en RTL.
Mobiel en desktop visueel bekeken. Een verwijderde frictieterugweg laat de
bestaande toets terecht zakken; bron hersteld. Ontwerpnorm vijfmaal aangescherpt,
build groen. Voorafinspectie schema-geldig maar algemene architectuur- en
HTTP-toetscontext onvoldoende; geen volledige dekkingsclaim.

De eerste volledige voorbereiding op `726051c16` vond een overgeërfde,
verouderde CURE-kandidaatbinding, vuile herkomst van AFGELEID/STILLEZING en een
achterlopende BUNDELS-index. De oorspronkelijke foutlogs blijven behouden.
Bronbinding is een inspectieverantwoording, nooit onafhankelijke goedkeuring.
De bundelindex is herleid en AFGELEID/STILLEZING opnieuw op afzonderlijke
schone commits gemeten. De combinatiebrowserronde (dagelijkse werkplekken,
reisconcept, reisboekinvoer, RTG One en terugwegen) slaagt voor 33 tests, nul
skips; dit overlapt de eerdere groepen en wordt niet opgeteld.
De registerronde onderzocht 902 tests: 898 groen, vier achterlopende projecties
(EXPERIENCEWERKT, beide Loop Fabric-projecties en handelingindex), nul skips.
Deze zijn met hun bestaande generatoren bijgewerkt; geen norm of toets verlaagd.
De definitieve voorbereidingsuitkomst staat kandidaatgebonden in
`.release/pr-voorbereiding/rapport.json`; een bijgewerkt register alleen bewijst
niet dat die voorbereiding of volledige CI slaagt. Alle uitvoer blijft lokaal;
er is nog geen nieuwe cloudronde gestart.

Open: resterende Schermen/EAP-integratie en alle open bouwvereisten uit de vier
bronopdrachten. Volledige actuele CI, performance en productieachtige kwalificatie
blijven vereist. Onafhankelijke CURE-examenbeheerder, externe vertrouwensvoorzieningen
en langetermijnbewijs zijn nog geen bevestigde oplevering. Geen merge naar main
of uitrol.

## RTG Social: uitvoeringscontract en gedeelde groepsleesgrens - 29 december 2026

Basis `152d98cbaf051a372a3237a26946bea315f765fb`, branch
`codex/rtg-social-context`. Beide eigenaarsopdrachten staan als bindend contract
in `docs/rtg-social.md`. Het volledige programma en de capability-behoudsmatrix
zijn nog niet gekwalificeerd. Eerlijke distributie, Attention Policy,
contextinstellingen en integratie van de sociale ervaring blijven open.

De communicatiekern gebruikt nu de bestaande actuele blokkaderegel voor
inbox, directe groepslezing, zoeken, AI-draad, online/typen en realtime seinen.
Een extra leesfilter kan de bronpoort alleen beperken. De sorteertijd van een
groep volgt het zichtbare bericht. Persoonlijke historie en organisatieactoren
blijven behouden. Er is geen nieuwe collectie, gegevensmigratie of route.

Op de oorspronkelijke code falen de vier nieuwe HTTP-proeven voor zoeken,
samenvatten, concept en afspraken. Na herstel slagen 91 gerichte tests zonder
skips op Node 24.18.0. Drie afzonderlijke verwijderingen van het zoekfilter,
AI-filter en realtimefilter worden door de regressies gevangen. Bewijs staat
lokaal in `.release/rtg-social/`: `http-reproductie.log`,
`regressie-definitief.log` en `mutatie-{zoek,ai,realtime}.log`.
De brede broncontrole meldt drie achterlopende afgeleide documenten
(ARCHITECTUUR, BEWIJS, FUNCTIES); dit is geen groene repositorykwalificatie.
De voorgeschreven Node 26.15.1, volledige CI, PostgreSQL, browsers en
releasepoorten zijn met deze deelreeks niet gekwalificeerd.

CURE: schuldreductie sluit de gereproduceerde groepslekken; consolidatie
verbindt bestaande lees- en seinpaden aan hetzelfde bronbeleid; retirement
verwijdert twee rechtstreekse berichtlezingen, geen API of historische data.
Bredere retentie, privacy-instellingen en alle overige productcriteria blijven
open. PR #839 en verzameltak #836 bevatten verwante bronblokkades, maar de
gecontroleerde open PR's bevatten deze gewijzigde comm-bestanden niet.
Geen push, merge of deployment uitgevoerd. Volgende stap: levenscontext
los van gesprekstype en bevoegdheid door de bestaande communicatiekern voeren.


### Vervolg: levenscontext in de bestaande communicatiekern

Op basis van bovenstaande commit en het lokale vervolg `f3a2a3af1` zijn
levenscontext, gesprekstype en deelname afzonderlijk gehouden. Het gedeelde
woordenboek woont bij Wereld; Comm leidt de organisatie uitsluitend uit de
bestaande bedrijfsactoren af. Oude privé- en collegasleutels blijven gelijk.
Familie en beste vrienden krijgen een eigen idempotente gesprekssleutel tussen
dezelfde personen. Er is geen tweede berichtenvoorraad of datamigratie.

Inbox, zoeken, directe lezing en Rahul gebruiken dezelfde selectie. Een
verkeerde context weigert ook sturen, bewerken, wissen, reacties, leesstand,
concepten, typen en porren vóór de handeling. Alles is geen gespreksdoel en
sluit dating uit; de gewone ledeningang kan geen dating- of werkgesprek maken.
De bestaande bronrechten blijven altijd vereist.

Het bestaande communicatiescherm heeft een contextkeuze en een expliciete
keuze bij een nieuw gesprek. Wisselen bewaart eerst het concept en verwijdert
de oude gespreksweergave. Een laat zoek- of AI-antwoord wordt niet in een
andere context getoond. Deeplinks lezen het gesprek rechtstreeks vóór de
inbox, ook wanneer het gesprek uit die lijst is gehaald.

Verificatie: 143 tests geslaagd op Node 24.18.0 én Node 26.15.1, nul skips,
inclusief echte HTTP-routes,
Chromium, zakelijke/gast-/sollicitatiegesprekken en bestaande dienstgrenzen
(`.release/rtg-social/context-definitief.log` en `context-node26.log`).
De volledige statische broncontrole slaagt op Node 26.15.1
(`check-context-node26.log`), na regeneratie van de afgeleide documenten en
OBJECTMODEL/COMMERCE. Volledige CI, PostgreSQL, routedekking en de gecombineerde
PR-kandidaat zijn hiermee niet gekwalificeerd. Het plan op de schone kandidaat
selecteert 317 unit- en 15 browserbestanden: boven de incrementele grens van
80, dus de volledige CI blijft vereist (`pr-ready-plan-context.log`).
Afzonderlijke mutaties van de
paarsleutel, selectiefilter, bedrijfsgrens, AI-doorgifte, schrijfpoort en het
browserzoekfilter zijn gevangen. De eerste HTTP-ronde ontdekte een ontbrekende
doorgifte in de dienstinterface; die is hersteld. Een browserproef gebruikte
aanvankelijk een onjuiste exacte tekstselector inclusief tijd; de selector is
op de echte berichtbel gericht, zonder de gedragsnorm te versoepelen.

CURE: één contextwoordenboek en één Comm-adapter vervangen verspreide
contextinterpretatie; de zoek-/AI-/schrijfgrenzen zijn controleerbaar.
Retirement verwijdert de inboxafhankelijkheid van een deeplink. Geen oude
route, collectie of historie is verwijderd. De capability-inventarisatie is
nog geen volledig bewezen behoudsmatrix. Eigen kringen, contextinstellingen,
de globale sociale schil, aandachtbeleid, vertraagde media, eerlijke
verspreiding, retentie en paginering blijven open.

Integratie: PR #836 op `05847a3372f155144b7093a14a770fc46614fca4`
bevat #830 en heeft twee tekstuele samenvoegpunten in `comm.html`: de
API-helper moet zowel levenscontext als sessiecontrole behouden; de fouttak
moet ook de widgetcontext wissen. PR #821 op
`2286ee7247e4e211817fb74d9e6c87ee2c87c8a0` heeft één samenvoegpunt:
behoud de nieuwe zoektekst én de centrale ontwerpknop. De browsertoets voegt
zonder tekstconflict samen met #821. De vergelijkingen staan lokaal in
`.release/rtg-social/integratie/rapport.json`; lokale `.resolved`-bestanden
behouden beide kanten en zijn op JavaScript-syntaxis gecontroleerd. De Code
Architect-poort blijft open wegens overlap en onvolledige impactcontext.
Dit is geen kwalificatie van de
samengestelde PR's. Er is niets gepusht of aan een andere agenttak gewijzigd.

Volgende integratiestap: deze afgebakende bronwijzigingen samenbrengen met de
bestaande widget- en scherm-PR's en de gecombineerde kandidaat toetsen. De
volledige productopdracht blijft het contract in `docs/rtg-social.md`.


## Rahul Universal Intelligence — in uitvoering, 29 december 2026

**Opdracht:** volledige masterdirective plus twaalf aanvullende vermogens uit
`INTELLIGENTIE.md`. Geen nieuwe agentcatalogus als surrogaat voor werking.
**Nulbron:** `64d5f345cf5815278ad502669db0e8c2b6a7d77b` (origin/main), geïsoleerde
branch `codex/rahul-universal-intelligence`. Naburige werkboom
`codex/widgets-werkplekken` is niet gewijzigd of geïntegreerd. Meetomgeving:
Node v24.18.0, macOS arm64. Op verzoek voortgezet in draft-PR #831;
geen merge naar main of productieactie.

### Integratie na PR #838 — actuele main 6a8b2f54a

Kandidaat d9fcb971281f8ea03b3891739247f0d46e26a0e8 is volledig lokaal
VOORBEREID, ronde 205f72ec-daaf-4129-ab4e-a478a5b73585: achttien
broncontroles en alle geselecteerde registertests groen. Impact 1086 unit- en
19 browserbestanden; CI_FULL_REQUIRED. Na push bleek PR #831 CONFLICTING:
main was verder gegaan naar 6a8b2f54a met onder meer de verkoopcommissie- en
onderwijswijzigingen. Daarom wordt die hoofdlijn in de werkbranch geïntegreerd,
zonder merge naar main of productieactie.

23 conflicten in afgeleide projecties, tellingen, meetregisters en beeldherkomst;
geen tekstconflict in de Rahul-bron. Bestaande canonieke scripts herbouwen de
projecties uit de gecombineerde bron. MUTATIES behoudt alle twintig gewijzigde
toetsregels van deze branch en twaalf uit main; geen overlappende wijzigingen
van dezelfde regel. Groei-historie van bewijsschuld blijft behouden. Achterstand
762, inclusief de eerder gedocumenteerde drie open gevolgmetingen; geen nieuwe
aflossingsclaim. De snapshots van beide ouders staan onder
.release/rahul-universal/commissie-{basis,branch,main}-*.json.

De nieuwe DEKKING-projectie bevat 5855 historisch waargenomen routes, afgeleid
uit de 5854 aangeraakt-regels van main plus het bestaande PR-routejournaal.
Export: main-6a8b2f54a-historische-waarnemingen.txt onder dezelfde logmap.
Dit is expliciet een geïmporteerde waarnemingsunie, geen nieuwe volledige
suite, actueel uitvoeringsbewijs of releasekwalificatie.

333/333 integratietests groen, nul skips: de 21 gewijzigde unit-/HTTP-toetsbestanden
uit main plus tien gerichte Rahul-toetsbestanden; selectie, log en echt
routejournaal staan in commissie-testselectie.json, commissie-tests.log en
commissie-integratie-routes.log. Node v24.18.0, macOS arm64, concurrency 2.
De 116 eerder genoemde tests zitten hierin en worden niet opgeteld.
Twee echte appbeelden opnieuw vastgelegd met het bestaande websitebeelden-script,
één ongewijzigd beeld hergebruikt; het gewijzigde partnerbeeld is visueel
gecontroleerd. Geen browser-/dependencywijziging. De volledige browser-suite,
remote CI, actuele performance en productieachtige kwalificatie blijven open.
Mergecommit 4701fd041 behoudt beide ouders. Daarna zijn de schone projecties
opnieuw gegenereerd. De eerste normcontrole wees één inventaris uit de vuile
mergetoestand af; canonieke hergeneratie van MUTATIEINVENTARIS herstelde die
herkomst. Herhaalde normcontrole groen zonder normwijziging, nul registers
uit vuile bron (commissie-norm-herstel.log). De volgende bewijscommit bevat
alleen dit verslag en projecties; volledige voorbereiding en remote CI op die
gecombineerde kandidaat blijven vereist.

### Vervolgdeeltaken stoppen bij open werk — vervolg op 5df77af22

De eerdere slotblokkade is opgeheven. Kandidaat
5df77af22ed0932d06c041cb5e8cbff9fd4bdd57 is volledig lokaal VOORBEREID,
ronde b64ddcc4-a007-47b6-9177-c1ae8d957ae3: achttien broncontroles en alle
geselecteerde registertests groen. Impact 1086 unit- en 19 browserbestanden;
CI_FULL_REQUIRED. Log compactplan-ready-vervolg.log. CodeQL is remote groen;
de overige CI is bij deze doorsnede nog niet volledig afgerond. Geen merge.

De zware stuurlus ging na een onvoltooide deeltaak of wachtend voorstel door
naar een volgende deeltaak zolang nog budget over was. De planner levert
alleen namen, geen contract dat onafhankelijkheid van dat vervolg aantoont.
De bestaande orkestratie stopt nu na een ontbrekend/onvoltooid eindantwoord
of open route-uitkomst. Uitkomsten worden per afzonderlijke aanroep via de
bestaande taakbeeld/bon-projectie beoordeeld: een latere 200 op hetzelfde pad
wist een eerdere weigering, fout of bevestigingsvraag niet. Een normale
leesuitkomst blijft vervolgwerk toelaten. Niet gestarte deeltaken en hun reden
blijven zichtbaar, ook wanneer de vaste eindtekst een modelclaim vervangt.
Er volgt geen synthese van deze onvoltooide keten.

Nulmeting 8/11 groen: drie nieuwe regressies falen. Na herstel 116/116 gerichte
en aansluitende tests groen, nul skips (inclusief de 51 gerichte tests, niet
optellen). Logs deelpoort-{voor,na,volledig}.log onder .release/rahul-universal.
De lokale HTTP-proef gebruikt de echte voorstel- en bevestigingspoort: nul
vervolgaanroepen, voorstelinhoud intact, vervolgens precies één aanroep na
expliciete menselijke bevestiging en afwijzing van een herhaalde bevestiging.
Provider, sessie en domeinantwoord zijn fixtures. Geen live-modelkwaliteit,
productieauthenticatie of onafhankelijke domeinpostconditie bewezen.

CURE: het impliciete vervolgpad ondanks open werk is verwijderd. Consolidatie:
hergebruik van de bestaande uitkomstsemantiek, geen tweede statusregister,
taakopslag of orkestrator. Dit is stoppen tussen deeltaken, geen duurzame
pauze/hervatting, algemene annulering of afhankelijkheidsbewaking tussen alle
tools binnen één deeltaak. Een routeantwoord blijft onderscheiden van bewezen
domeinuitvoering. Die bredere masteronderdelen blijven open.

Gerichte bronmutatie op 6e1e3dd86d9f5799be482fd8e4f502169fcccbaa gevangen:
weglaten van de stop laat de drie nieuwe regressies falen. Begin en herstel
11/11 groen, nul skips; bronbinding in MUTATIES.json en
../rahul-mutation-evidence-deelpoort. Alleen de betreffende toetsregel is
inhoudelijk vernieuwd. Canonieke projecties bijgewerkt en normcontrole groen
zonder normwijziging (deelpoort-norm.log). De volgende bewijscommit verandert
alleen projecties en verslag en krijgt een nieuwe volledige voorbereiding.
Remote CI en onafhankelijke releasekwalificatie blijven vereist.

### Compact plantransport met behoud van betekenis — vervolg op 862a74de8

Basis 862a74de8aa7dda5b61112429b57a334aceaf92f is lokaal VOORBEREID,
ronde 90cc85bb-6fc6-4859-bfe8-7aca4c206077: achttien broncontroles en
alle geselecteerde registertests groen. De remote bewijs-preflight en drie
broncontroles zijn inmiddels groen; overige CI loopt of wacht nog.

De bestaande plantool levert voortaan alleen voor te grote modelantwoorden een
compacte transportprojectie. Gelijke reden/getoetst-velden gelden expliciet voor
iedere rij; een exact gelijk scenario-gevolg verwijst naar de oorspronkelijke
gevolgstap. Afwijkende waarden worden niet samengevoegd. Het volledige plan
blijft ongewijzigd in acties, staving en de bestaande menselijke taakweergave.
De 6000-tekenlimiet blijft gelden, ook wanneer de compacte vorm niet past.
Geen nieuwe capability, register, opslag, autorisatie of uitvoeringsroute.

Correctie op de eerdere onderzoeksnotitie: /api/pay/saldo is POST voor een
factuurbetaling, geen leesactie (server/routes/pay.js, factuurSaldo). Het
contract en de bevestiging waren terecht; de omschrijving was verkeerd.
Het concrete plan agenda/mijn + pay/saldo met doel 'Bereid voor' meet 7171
tekens volledig en 5728 compact. Dit is uitsluitend een payloadmeting, geen
provider-, latency-, kosten- of productiekwalificatie.

Regressieproef met de oude lusaanroep: 43/44 groen, de nieuwe integratieproef
faalt doordat geen volgende modelbeurt wordt bereikt. Met compact transport
100/100 gerichte en aansluitende tests groen, nul skips. De verliesloze
reconstructie controleert alle voorwaarden, onbekenden, afhankelijkheden en
bronvelden; afwijkende metingen/waarborgwaarden blijven afzonderlijk.
De echte lus bereikt de volgende modelbeurt met nul domeinaanroepen en behoudt
de betaalbevestiging. Provider en sessie zijn fixtures; geen oordeel over de
begripskwaliteit van een live model. Logs: compactplan-{voor,na,volledig}.log
onder .release/rahul-universal, Node v24.18.0, macOS arm64.

CURE: onnodige onderbreking door herhaalde contracttekst weggenomen zonder
waarden te verwijderen. Consolidatie blijft in de bestaande plantool; alleen
het modeltransport deelt tekst, de domeinbronnen blijven eigenaar. Geen
component retirement of generieke compressie-infrastructuur. Zeer grote
plannen blijven expliciet onderbroken; live-modelevaluatie en volledige
kwalificatie blijven open. Twee gerichte bronmutaties op
401e0defc416385fdb2addb4eff24200733f928a zijn gevangen: weglaten van de
compacte lusaanroep en beschadigen van gedeelde waarden. Baseline en herstelde
bron 26/26 respectievelijk 18/18 groen, nul skips; bronbinding in MUTATIES.json
en ../rahul-mutation-evidence-compactplan. Alleen die twee toetsregels zijn
inhoudelijk vernieuwd; eerdere uitslagen blijven via hun broncommits vindbaar.
Canonieke projecties bijgewerkt en normcontrole groen zonder normwijziging
(compactplan-norm.log). De bewijscommit verandert alleen projecties en verslag.
Volledige voorbereiding van die kandidaat en remote CI blijven vereist;
de masteropdracht is niet voltooid.

De eerste voorbereiding op ae27d7f5d is bewust ONDERBROKEN, ronde
84dc5ec6-fc50-463f-a5d8-cf0aa6c2d86e, nadat een bestaande HTTP-acceptatie
nog het oude transportprobleem bleek te verwachten. Geen geslaagde kwalificatie
voor die kandidaat. De fixture met drie stappen meet 6071 volledig en 5600
compact en kan nu het correcte modelantwoord over het gewogen plan ontvangen.
Alle bestaande controles op blokkades, taakbeeld, geen uitvoering en geen
alternatieve gespreksrail blijven staan; alleen de oude onderbrekingsverwachting
is vervangen. Met de gewone antwoordgrenstests eerst 11/12, daarna 12/12 groen,
nul skips (compactplan-http-{voor,na}.log). Dit gebruikt de echte lokale
app-, sessie- en HTTP-keten met een synthetische modelserver; geen live-provider.
Deze twaalf tests overlappen niet met de eerder genoemde honderd.
Gerichte HTTP-bronmutatie op 7adf3a1e720feabe9ab7785abbe0374508b9424d
gevangen: zonder compact transport faalt de acceptatie. Begin en herstel
7/7 groen, nul skips; ../rahul-mutation-evidence-compactplan-http en
MUTATIES.json. Canonieke projecties opnieuw bijgewerkt; ook de herhaalde
normcontrole is groen zonder normwijziging (compactplan-http-norm.log).
Volledige voorbereiding van bewijscommit 74b4d8388799a3e4a367bd46f2c8be189a850ef6
kon niet starten: het gedeelde hostslot was eigendom van een actieve andere
werkboom. Na een begrensde wachttijd van zes minuten bleef het bezet; geen
slot verwijderd, lease overgenomen of proces van de andere werkboom gestopt.
Log compactplan-ready-herhaling.log. Deze kandidaat is dus NIET volledig
VOORBEREID. De concept-PR wordt met dit expliciete open punt bijgewerkt.
Eerstvolgende stap: volledige voorbereiding op de uiteindelijke PR-kop zodra
het slot vrij is, daarna remote CI en resterende masterdoorsneden. Geen merge
naar main, deployment of productie-readinessclaim.

### Tegenstrijdige modelstatus stopt de opdracht — vervolg op f847da6e8

Basis f847da6e814f02c1663ee924f41c2b38eb32ba69 is volledig lokaal
VOORBEREID, ronde dbf29caf-f375-4f7c-9234-1120c8629b8a: achttien
broncontroles en alle geselecteerde registertests groen. Impact 1086 unit- en
19 browserbestanden; CI_FULL_REQUIRED. PR #831 is MERGEABLE, remote checks
staan bij aanvang van deze doorsnede nog in de wachtrij. Geen main-merge.

De bestaande modelantwoordpoort accepteerde een tool_use-status zonder tools,
of een expliciete eindstatus naast tools. Daardoor kon de lus een beurt stil
als afgerond teruggeven; de planner kon doorgaan en de synthese kon een geldig
deelantwoord vervangen door onbevestigde succeswoorden. De gedeelde controle
in luspakket.js toetst nu ook de samenhang tussen expliciete eindstatus en
werkelijke toolblokken. Dezelfde MODELANTWOORD_ONVOLLEDIG-onderbreking geldt;
geen nieuwe validator, fallback of autorisatie. Oudere interne rails zonder
expliciete status behouden hun bestaande contract. Provideradapters zijn niet
gewijzigd: deze proef kwalificeert de genormaliseerde rail, geen volledige
providerprotocolvalidatie.

Nulmeting: vier nieuwe regressies rood, 21/25 groen. Na herstel 98/98 gerichte
en aansluitende toetsen groen, nul skips. De echte lokale HTTP-route controleert
nul nieuwe aanroepen bij de tegenstrijdigheid, behoud van eerdere uitkomsten,
geen plannerfallback of vervolgende deeltaak en behoud van het oorspronkelijke
deelantwoord bij een ongeldige synthese. Provider, sessie en domeinantwoord
zijn fixtures; geen live-provider- of productieauthenticatiebewijs. Logs
modelconsistentie-voor.log en modelconsistentie-volledig.log onder
.release/rahul-universal; Node v24.18.0, macOS arm64.

CURE-schuldreductie: stilzwijgende acceptatie van tegenstrijdige modelstatus
verwijderd en met negatieve regressies bewaakt. Consolidatie: dezelfde
antwoordpoort wordt door lus, planner en synthese gebruikt. Retirement:
het impliciete succespad bij deze combinatie vervalt; geen andere component,
handmatige bediening, opslag of provider verwijderd. Volledige taakannulering,
duurzame opdrachten en onafhankelijke uitvoeringsverificatie blijven open.

Onderzoek naar compacte plannen bevestigt een afzonderlijke lacune: een leesstap
en een factuurbetaling (/api/agenda/mijn en /api/pay/saldo, doel 'Bereid voor') leveren
7171 JSON-tekens via de echte plantool op deze baseline, boven de bestaande
6000-tekenlimiet. Gevolg en Plan Twin bevatten deels dubbele maar ook unieke
voorwaarden en onzekerheden. Geen velden stil verwijderd of limiet verhoogd;
een expliciet compact antwoordcontract met behoud van die grenzen blijft open.
Dit is een payloadmeting, geen latency- of kostenkwalificatie.

Gerichte bronmutatie op 2a60735982e181454458575ac9f7c03adc3ffbec gevangen:
weglaten van de samenhangcontrole laat de vier nieuwe regressies falen.
Baseline en herstelde bron beide 25/25 groen, nul skips; bronbinding in
MUTATIES.json en ../rahul-mutation-evidence-modelconsistentie. Geen andere
mutatietoetsregel inhoudelijk gewijzigd of verwijderd. Canonieke projecties
bijgewerkt; normcontrole groen zonder normwijziging (modelconsistentie-norm.log).
De hierop volgende bewijscommit verandert alleen die projecties en dit verslag.
Volledige voorbereiding van deze nieuwe kandidaat en remote CI blijven vereist.

### Integratie met actuele main — 30 december 2026

De volledige lokale voorbereiding op 35f10bc7519842172d09cfa7342e6dae167703ba
is geslaagd: VOORBEREID, ronde bcbf74f4-1d8e-47e9-9317-7e2190c3823e,
achttien broncontroles en alle geselecteerde registertests. De eerder genoemde
hostslotblokkade is voor die kandidaat opgeheven. Impact 1097 unit- en 19
browserbestanden; CI_FULL_REQUIRED, geen releasekwalificatie. Log:
.release/rahul-universal/voortgang-ready-herhaling.log.

PR #831 had geen checks op de huidige kop en was CONFLICTING. Daarom wordt
main 73f3a52c07e2925eea91f218c0077201563f9a19 in deze featurebranch
geïntegreerd; geen merge naar main of productieactie. De 24 conflicten betroffen
registers, gegenereerde documentatie en schermbewijs. De achttien gewijzigde
mutatietoetsen uit onze branch en de 27 uit main overlappen niet; beide sets
brongebonden bewijs blijven behouden. Canonieke generators herleiden de
registers opnieuw uit de samengevoegde bron; normen blijven gelijk.

DEKKING bevat 5847 historisch waargenomen routes. De 5846 aangeraakt-regels
uit de main-projectie zijn samengevoegd met het bestaande echte routejournaal
pr831-integratie-routes.log. De geïmporteerde main-projectie levert geen
originele volledige suite of actuele bronkwalificatie: dit is expliciet een
historische union, geen nieuwe volledige routedekkingsmeting. Snapshots en
invoer staan onder .release/rahul-universal/dekking-*-voor-merge.json en
main-73f3a52c-historische-waarnemingen.txt.

Gerichte integratiereeks: eerst 163/164 groen. Main gebruikt een dynamisch
ongemeten pad in de systeemwettenproef; de bestaande proefcontext liet alleen
het oude agendapad toe. De toegestane-padenfixture gebruikt nu hetzelfde
ongemeten pad, zodat effectonzekerheid wordt getoetst in plaats van een
contextweigering. Daarna 164/164 groen, nul skips, inclusief payroll, crash-
fixtures, service, conciërge, modelgrenzen, taakbeeld en persoonlijke realtime-
isolatie. Main levert inmiddels het payrollpakket voor 2027; de eerder falende
kalendergebonden test slaagt nu. Dit is functionele integratievalidatie, geen
onafhankelijke fiscale beoordeling. Logs integratie-tests*.log.

Het bestaande websitebeelden-script heeft één echt ledenappbeeld vernieuwd;
twee ongewijzigde beelden zijn hergebruikt. Lokale wegwerpomgeving, gebundelde
Playwright 1.62.1 en aanwezige Chromium 161 via expliciete runtimepaden; geen
pakketwijziging. Eerste poging vond geen browser; tweede poging slaagde.
Het nieuwe beeld is visueel bekeken. Log integratie-websitebeelden-runtime.log.

CURE: de drie reeds verantwoorde open gevolgmetingen voor bureau/lus/zaak,
bureau/lus/zaken en service/zaak blijven bovenop main zichtbaar: gevolg-onbekend
68 naar 71; totale meetachterstand 759 naar 762. Historische groeiverantwoording
behouden, geen nieuwe effectkwalificatie. De normcontrole wijst alleen vier
registers uit de nog ongecommitte merge af. Eerst bron vastleggen, daarna
canoniek opnieuw genereren vanaf de schone commit en volledig voorbereiden.
De huidige integratie is dus nog niet gekwalificeerd; remote CI, performance,
productieachtige configuratie en de resterende masterfasen blijven open.

Integratiebron vastgelegd als 50113bad45aa211707849827a7df440a2b37130a.
Daarna zijn de betrokken registers canoniek opnieuw gegenereerd: nul registers
uit een vuile bron. Aanvullende register-, execution-, Experience- en kaarttests
100/100 groen, nul skips (integratie-registertests.log). De herhaalde normcontrole
slaagt zonder normwijziging (integratie-norm-schoon.log). Historische performance
is niet vergelijkbaar met deze lokale omgeving; geen actuele SLO-claim. De
volgende bewijscommit verandert alleen projecties en dit voortgangsverslag.

### Persoonlijke voortgang blijft bij het eigen lid — vervolg op 169d016b6

Basis: 169d016b6c65cf588fbda3f69dbffed0408d452e. Volledige lokale
voorbereiding op deze basis geslaagd: achttien broncontroles en registertests,
ronde 7db7e960-ce1e-40dd-a47b-3247c85cf657, VOORBEREID. Daarmee is de eerdere
hostslotblokkade voor deze kandidaat opgeheven. Impact 1097 unit- en 19
browserbestanden; CI_FULL_REQUIRED, geen releasebewijs. Log
.release/rahul-universal/modelenvelop-ready-herhaling.log.

Onderzoek naar taakstop vond eerst een concrete privacyfout: de Rahul-
voortgangsafzender publiceerde aan de hele pasgroep. De SSE-laag selecteert op
doel/match; actor en classificatie in de envelop zijn geen ontvangersfilter.
Voortgang kan de persoonlijke opdracht of een deeltaak bevatten. De echte
lokale afzender/bus/SSE-proef toont aflevering aan een ander lid met dezelfde pas.

De bestaande afzender in routes/member/persoonlijk-rahul-stuur.js gebruikt nu
de persoonlijke key-adressering, gebonden aan de sessiesleutel bij aanvang.
Geen ontvanger uit body of modeltekst; een ontbrekende of ongeldige sleutel
publiceert niets. Twee geldige toestellen van hetzelfde lid blijven bereikbaar.
De bestaande realtime-poort hercontroleert sessie-intrekking vóór aflevering.
Geen nieuwe bus, eventsoort, opslag, replay-ID of autorisatieprojectie.

Nulmeting: twee nieuwe regressies rood, 19/21 groen. Na herstel 55/55 toetsen
groen, nul skips, inclusief drie nieuwe proeven. Toetsen gebruiken de echte
afzender, lokale bus en SSE-afleverlaag met synthetische sessies en schrijvers;
geen volledige HTTP-login, browser- of multi-proces-Rediskwalificatie. De
intrekkingsproef gebruikt de bestaande realtimepoort en sessieoplosser.
Logs voortgang-voor.log en voortgang-na.log onder .release/rahul-universal;
Node v24.18.0, macOS arm64.

CURE: bewezen te brede adressering van persoonlijke voortgang gesloten.
Consolidatie: persoonlijke key-routing en bestaande intrekkingspoort hergebruikt.
Retirement: pasgroepbroadcast van deze persoonlijke eventsoort vervangen;
geen andere broadcasts, handmatige paden of capability verwijderd.
Volledige taakannulering blijft open: een verbinding sluiten is geen bewezen
intrekking van een opdracht. Geen nieuwe annulering of duurzame taak geclaimd.

Gerichte bronmutatie op 84b7f8ebf766445589b512af65418e159eb41653 gevangen:
terugzetten van pasgroepadressering laat de echte ontvangersproef falen.
Baseline en herstelde bron beide 15/15 groen, nul skips; bronbinding in
MUTATIES.json en ../rahul-mutation-evidence-voortgang. Normcontrole groen zonder
normwijziging (voortgang-norm.log). Historische performancegegevens blijven
niet vergelijkbaar; geen actuele performancekwalificatie. Canonieke generators
vernieuwen testtellingen, bronhash en een kandidaatverwijzing in de bestaande
coverageprojectie; geen nieuwe operationele capability of bewijsstatus.

Volledige voorbereiding op 2ecea47c648573cc7914a87150c10304d47a2d47 kon
niet starten: het gedeelde slot hoort bij de actieve checkout
2026-12-29/github-nieuwe-rtg-website/repo, PID 88517, gestart
2026-12-30T05:40:19.871Z. Eigenaar en proces gecontroleerd; niet omzeild.
Log voortgang-ready.log. Impact 1097 unit- en 19 browserbestanden; volledige
CI blijft vereist. De nieuwe voortgangsreparatie is nog niet volledig lokaal
VOORBEREID. De volgende commit registreert uitsluitend deze blokkade.

### Modelenvelop vóór plannerfallback en uitvoering — vervolg op 51caee10e

Basis: 51caee10e1b6c4d18ad8325ee5a6a6276c95a666. De gedeelde
modelantwoordpoort liet ontbrekende of verkeerd gevormde content en niet-tekstuele
text-velden door. Filter/map kon daarna falen; de planner behandelde die fout
als een mislukte splitsing en begon alsnog een fallbackdeeltaak. Een object als
text kon bovendien stil naar [object Object] worden omgezet. Een geldige tool
naast zo'n tekstblok kon al worden uitgevoerd.

De bestaande modelantwoordpoort controleert nu de objectvorm, content-array,
objectblokken met een niet-lege type-string en stringvorm van text. Een ongeldige
envelop krijgt dezelfde MODELANTWOORD_ONVOLLEDIG-onderbreking als onvolledige
modelantwoorden; geen tweede validator of andere fallbackmotor. De hele batch
wordt vóór uitvoering bekeken. Eerdere uitkomsten blijven bewaard. Geldige
nevenblokken worden niet herschreven; hun inhoud wordt hiermee niet gevalideerd.
Een expliciet lege content-array en lege tekst behouden hun bestaande gedrag;
geen claim van volledig provider-schema of inhoudelijke juistheid.

Nulmeting: vier nieuwe proeven rood, 16/20 groen op de oude bron. Na herstel
117/117 gerichte en aansluitende tests groen, nul skips, inclusief vijf nieuwe
proeven. Ongeldige enveloppen worden bij gewone opdrachten en planner gebruikt;
HTTP-proeven controleren nul uitvoering en behoud van eerdere uitkomsten.
Sessie en domeinantwoord zijn fixtures, geen productieauthenticatie, werkelijk
domeineffect of live modelkwaliteit. Node v24.18.0, macOS arm64; logs
.release/rahul-universal/modelenvelop-voor.log en modelenvelop-na.log.

CURE: concreet aangetoonde foutafhandeling en stilzwijgende tekstcoercie gesloten.
Consolidatie: de bestaande gedeelde poort en onderbrekingsroute hergebruikt.
Retirement: geen capability of handmatig pad verwijderd; normale nevenblokken
blijven compatibel. Volledige schema-audit, duurzame taken, werelddekking en
releasekwalificatie blijven open.

Gerichte bronmutatie op 2c3bab2572a72c20a048ec7c5c722d398fb96226 gevangen:
zonder tekstveldcontrole falen vier proeven. Baseline en herstelde bron beide
21/21 groen, nul skips; brongebonden bewijs in MUTATIES.json en
../rahul-mutation-evidence-modelenvelop. Normcontrole groen zonder normwijziging
(modelenvelop-norm.log). De historische performancegegevens zijn niet
vergelijkbaar met de normomgeving; geen actuele latency- of kostenclaim.
Canonieke generators vernieuwen uitsluitend testtellingen en de Experience-
bronhash; geen capability of bewijsstatus is hiermee operationeel verklaard.

Voorbereiding op a3c471f7ba029cc222c35fece6c7c7a2577c7b00 kon niet starten:
het gedeelde hostslot hoort nog bij de actieve andere werkboom
kan-je-de-repo-van-nieuwe/repo, PID 67326, ronde
375f0bff-a4a7-4bfb-afd7-83305e8b3cab, rapport BEZIG. Eigenaar, proces en rapport
gecontroleerd; geen slot omzeild. Log modelenvelop-ready.log. Impactplan:
1097 unit- en 19 browserbestanden, CONSTITUTION / incrementieel-te-breed.
Nog niet volledig lokaal VOORBEREID; volledige actuele CI blijft vereist.
De volgende commit registreert uitsluitend deze blokkade.

### Eenduidige toolidentiteit vóór uitvoering — vervolg op bcaf05214

Basis: bcaf052149b673859ec07e6619ba52d01809a8cc. De stuurlus koppelt een
uitkomst met tool_use_id aan de ID van de modelaanvraag. De bestaande
modelantwoordpoort controleerde argumenten en eindstatus, maar niet deze
identiteit. Een batch met een ontbrekende, ongeldige of herhaalde ID kon daardoor
al een voorafgaande geldige schrijfpoging uitvoeren en daarna doorgaan.

De bestaande poort in server/kern/stuur/luspakket.js weigert nu de volledige
batch als een tool-ID geen niet-lege string is of al binnen dezelfde batch
voorkomt. Geen ID herschreven of bedacht. De lokale verzameling bestaat alleen
voor deze antwoordcontrole; geen nieuw register, opslag of tweede validator.
Bestaande onderbreking stopt ook latere deeltaken en synthese. Eerder uitgevoerde
HTTP-uitkomsten blijven bewaard. Geldige verschillende ID's houden hun eigen
resultaatkoppeling. Dit verleent geen bevoegdheid en is geen domein-idempotentie
of deduplicatie tussen verzoeken/sessies; die grenzen blijven afzonderlijk.

Nulmeting: drie nieuwe proeven rood; 13/16 groen. Na herstel 44/44 gerichte
model-, antwoordgrens-, plan- en kaartpaginatests en 68/68 aansluitende stuur-,
rail-, context- en echte taakbeeld-HTTP-tests groen, nul skips. Zestien ongeldige
ID-varianten via OpenAI-normalisatie en interne railvorm: ontbrekend, null, leeg,
witte ruimte, getal, object, array en dubbel. De echte lokale HTTP-server bewijst
nul schrijfpogingen uit een geweigerde batch; domeinantwoord en sessie zijn
fixtures, geen productiedomeineffect of live providerkwaliteit. Logs
.release/rahul-universal/toolidentiteit-voor.log, toolidentiteit-na.log en
toolidentiteit-aansluiting.log. Node v24.18.0, macOS arm64.

CURE: een concrete onvolledigheid in het bestaande toolcontract gesloten.
Consolidatie: dezelfde centrale modelantwoordpoort en foutafhandeling gebruikt;
geen aparte providerregel of uitvoeringsroute. Retirement: geen capability,
compatibiliteitsroute of veiligheidscontrole verwijderd. De rest van het
modelenvelopcontract, duurzame hervatting en volledige masterdekking blijven open.
De eerdere volledige lokale kwalificatie na Living Lab moet nog worden herhaald.

Gerichte bronmutatie op 02a68e5d900fb4e024cd2655b13c1cc8add3334d:
het uitschakelen van ids.has(c.id) wordt door drie proeven gevangen;
baseline en herstelde bron beide 16/16 groen, nul skips. MUTATIES.json verwijst
naar het bron- en testgebonden bewijs in ../rahul-mutation-evidence-toolidentiteit.
Normcontrole groen zonder normwijziging (toolidentiteit-norm.log). De historische
prestatiemeting is niet vergelijkbaar met de huidige normomgeving en levert
geen actuele performancekwalificatie. Canonieke bewijsregeneratie geeft geen
verdere wijziging na de mutatieproef.

Volledige voorbereiding op 523b5af5e398e98139029fadf50f3827c377078c kon
niet starten: het gedeelde hostslot is bezet door de andere werkboom
kan-je-de-repo-van-nieuwe/repo, PID 67326, gestart 2026-12-30T05:21:44.536Z.
Proces en eigenaar zijn gecontroleerd; geen slot omzeild of ander werk gestopt.
Log toolidentiteit-ready.log. Impactplan: 1097 unit- en 19 browserbestanden,
CONSTITUTION / incrementieel-te-breed; volledige CI blijft vereist.
Deze kandidaat is nog niet volledig lokaal VOORBEREID. De volgende commit
registreert uitsluitend deze blokkade.

### Living Lab: wachten op werkelijk vernieuwde dossierinhoud — vervolg op 2a197a564

Basis: 2a197a564e2af0818f6710ae8425ef21aff172de. De browserproef wachtte
na een handeling op een HTTP-antwoord en schermrust. Fetch kan al bij headers
klaar zijn terwijl de JSON-body nog niet is verwerkt; een tijdelijk leeg of oud
blad is dan geen gereed dossier. De lokale actiehelper wacht nu op een blad dat
niet vóór de actie bestond. De eenmalige labpas blijft volgens de domeineigenaar
in hetzelfde blad: daarvoor wordt gewijzigde inhoud afgewacht. Geweigerde
handelingen blijven op het bestaande blad. Geen productcode, bevoegdheid,
herhaalbeleid of timeout aangepast.

De bewijscontrole leest nu de conclusie zonder select-, input- en knopelementen
en controleert zowel het toegenomen aantal dragers als de gekoppelde soort.
Een interviewoptie in de keuzelijst kan daardoor niet langer als gekoppeld
interviewbewijs tellen.

Gerichte tegenproef: de echte `/api/lab2/studie`-body wordt na ontvangst
tegengehouden tot de toets hem vrijgeeft. Het oude blad is dan verwijderd en
het scherm stil, maar de actie moet nog wachten. Met de oorspronkelijke helper
faalt precies die assertie (1/2 groen); met het herstel slagen beide volledige
browserproeven (2/2, nul skips). De bestaande 400/403/404/409-weigeringsscenario's
blijven uitgevoerd. Logs: .release/rahul-universal/livinglab-studie-voor.log en
livinglab-studie-na.log. Node v24.18.0, macOS arm64, Playwright 1.62.1 en lokaal
Chromium 161; geen kwalificatie van de CI-browserversie of productie.

Onderzoeksrondes blijven in livinglab-race-*.log bewaard. De eerste injectie op
app/lijst hield ook een achtergrondpaneel tegen en was geen geldig bewijs voor
de dossierhertekening. Een tussentijdse helper miste de inline-labpasuitzondering.
Twee gelijktijdige rustmetingen deelden bovendien meetstaat; de negatieve proef
heeft daarom eigen meetstaat. Alleen de genoemde studie-voor/na-vergelijking
telt als het uiteindelijke gerichte herstelbewijs. Dit sluit een reproduceerbare
wachtrace; nieuwe remote CI blijft nodig voor de eerder waargenomen schermfout.

CURE: twee blinde vlekken in dezelfde bestaande schermtoets gerepareerd
(te vroege gereedmelding en keuzelijst als schijnbewijs). Consolidatie: dezelfde
actiehelper en domeinschermen blijven eigenaar, geen nieuwe testinfrastructuur.
Retirement: de zwakke bewijsasserties vervangen, geen capability verwijderd.
De kalendergebonden loonregelopvolging en de overige masteropdracht blijven open.

Voorbereiding op 9d99bce81: alle 18 broncontroles groen, registerbatch
843/844 met uitsluitend een achterlopende Experience-bronhash na de testwijziging.
Ronde 96de69a7-cb38-45bd-b904-c89fc41381ba; log livinglab-studie-ready.log.
De bestaande generator vernieuwt uitsluitend sourceHash in EXPERIENCEWERKT.json;
geen dekkings- of kwalificatiestatus wijzigt. Daarna 17/17 gerichte Experience-tests
groen, nul skips (livinglab-experience-test.log). Nieuwe volledige voorbereiding
vereist; impactplan 1097 unit- en 19 browserbestanden, CI_FULL_REQUIRED.

Herhaling op `6c502fdc74b0743d2725bb0d861b135e50b8c21f` kon niet starten:
het gedeelde voorbereidingsslot behoort aan een actieve andere werkboom
(PID 87906, ronde 278b3380-2682-49b8-b57c-b03310febd10, rapport BEZIG).
Proces en rapport gecontroleerd; geen slot omzeild of ander werk gestopt.
Log livinglab-studie-ready-herstel.log. Deze kandidaat is nog niet volledig
lokaal VOORBEREID. Eerstvolgende kwalificatiestap: volledige voorbereiding
herhalen zodra het bestaande hostslot vrij is, daarna actuele remote CI beoordelen.

### Remote regressies na capabilitypaginering — vervolg op 4a249a273

CI-run 52633925606 op 4a249a273 faalde in drie unitscherven en schermschijf 1.
De drie bronvoorbereidingen, lokale kwalificatie, CodeQL, adversarial toets,
PostgreSQL/wettenbewijs, desktop en mobiel waren groen. Dit is geen geslaagde
volledige CI. Ruwe foutlog: .release/rahul-universal/ci-4a249-failed.log.

Vijf lokaal gereproduceerde fouten hersteld zonder productrechten of normen
te wijzigen: de context-, resolver- en planmutaties grijpen de huidige eigenaren
en bronaanroepen weer aan; de crashfixture levert het vereiste bevestigde eigen
servicedossier; de documentproef verwacht dezelfde 404 en antwoordinhoud voor
een vreemd en een onbekend voorstel; de planproef verwacht expliciete onderbreking
bij te grote uitvoer, precies één modelbeurt en geen gespreksfallback, met behoud
van alle bestaande plan-, taakbeeld- en niet-uitvoeringasserties; getallen in
CODE.md zijn via de bestaande generator gelijkgetrokken met het routeregister.

Nulmeting: 58/63 groen, vijf fouten. Na herstel 63/63 groen, nul skips, met echte
lokale servers voor de document- en taakbeeldproeven. De crashvorm blijft een
synthetische contractfixture, geen crash-/herstartbewijs. Mutatieankers passen
weer; dat op zichzelf is geen nieuwe uitvoering van de gehele semantische
mutatiemotor. Logs ci-herstel-voor.log en ci-herstel-na.log.

Twee remote bevindingen blijven afzonderlijk open: de kalendergebonden
payroll-proef vereist een geverifieerde opvolger van de NL-jaargang die tot
2026-12-31 geldt; geen fictieve jaargang of andere datum ingebouwd. De Living
Lab-browserproef vond in CI tijdelijk geen interviewoptie. De ongewijzigde
browserreeks slaagt lokaal 2/2, nul skips, met Playwright 1.62.1 en lokaal
Chromium 161; dit is geen reproductie of herstelbewijs voor de CI-browserversie.
Log ci-livinglab-voor.log. Geen timeout verhoogd, test overgeslagen of poort
versoepeld. De oorzaak van de remote schermfout blijft te onderzoeken.

CURE: achterlopende controleankers en testcontracten hersteld. Consolidatie:
bestaande mutatiemotor, domeinfixtures en getallengenerator hergebruikt.
Retirement: geen capability of veiligheidscontrole verwijderd. De grote
planuitvoer wordt nog bewust onderbroken; een compacte volledige planprojectie
is aanvullend functioneel werk. Volledige CI en de masteropdracht blijven open.

Gerichte bronmutatie op e8d52214a gevangen: terugzetten van het contextanker
naar de oude module laat de ankercontracttoets falen. Baseline en herstel
groen, bewijs in MUTATIES.json en ../rahul-mutation-evidence-ci-ankers.
Normcontrole groen zonder normwijziging (ci-herstel-norm.log); historische
prestatiecijfers niet vergelijkbaar. Volledige voorbereiding op
`e7d91902a999708e1485681ada177df5167496e0`: VOORBEREID, alle 18 broncontroles
en geselecteerde registertests groen. Ronde 0865841b-03d8-4c7e-882a-372b77f9552f,
log ci-herstel-ready.log. Impactplan 1097 unit- en 18 browserbestanden; volledige
CI blijft vereist. De twee genoemde remote bevindingen blijven open. De volgende
commit registreert uitsluitend deze uitslag.

### Grote capabilitykaarten in pagina's lezen — vervolg op fa8421b76

De eerdere gerichte zoekvraag hielp bij herkenbare intenties, maar een grote
volledige kaart of onbekende zoekterm kon nog op de contextgrens stoppen.
De bestaande kaarttool heeft nu optionele limiet (1 tot 25), vanaf en versie.
Elke pagina leest opnieuw het actuele werkveld. Een versie verwijst uitsluitend
naar dezelfde selectie en beveiligingsstand; na wijziging moet de lezer opnieuw
beginnen. Geen cursordatabase, nieuw capabilityregister of autorisatie. De
bestaande resolver, routepoorten, vierstappenlimiet en contextgrens blijven gelden.
Zonder paginering blijft het bestaande gedrag behouden. Volgende=null betekent
uitsluitend dat deze selectie volledig is gelezen, niet dat alle RTG-capabilities
beschikbaar zijn of dat een gebruiker iets mag uitvoeren.

De kaartselectie heeft een eigen helper binnen dezelfde stuurlus gekregen:
`server/kern/stuur/lusstap-kaart.js`. Deze bezit selectie, zoekvalidatie,
beveiligingsstandprojectie en paginering; de stap behoudt trace, herkomst en
uitvoering. De bestaande logica is verplaatst, niet gekopieerd. Zo hoeft de
uitvoeringsmodule geen lijstversies en pagina-invoer te beheren.

Nulmeting fa8421b76: vier nieuwe contractproeven rood. Na implementatie en
herstel van een bij de extractie gemiste isolatieverwijzing: 51/51 gerichte
stuur-, resolver-, isolatie- en modelgrenstests groen, nul skips. Zes nieuwe
proeven: 401 paden over 17 afzonderlijke aanvragen zonder verlies/dubbelen;
intrekking, gewijzigde volgorde/selectie, ongeldige invoer, zoekselectie en lege
catalogus. Echte stuurlus en HTTP bereiken de agendaleesroute via pagina twee
in drie toolstappen en vier modelbeurten. Model, sessie en domeinantwoord zijn
fixtures; dit bewijst geen productieauthenticatie of modelkwaliteit. Logs
kaartpagina-voor.log, kaartpagina-na.log (mislukte extractie),
kaartpagina-finaal.log onder .release/rahul-universal/.

CURE: grote kaarten kunnen gericht in begrensde delen worden opgevraagd.
Consolidatie: één bestaande kaartselectie, verplaatst naar de passende helper.
Retirement: geen capability verwijderd. Niet alle 17 pagina's passen in één
normale Rahul-beurt; het bestaande stappenbudget is bewust niet verhoogd.
Uitzonderlijk lange paden/metadata kunnen nog de contextgrens raken. Algemene
bronpaginering, duurzame taken, volledige coverage en de overige masteropdracht
blijven open. Gerichte bronmutatie op b3a578718 gevangen: weglaten van de
paginabegrenzing laat de nieuwe regressie falen. Baseline en herstel 6/6 groen.
Bewijs: MUTATIES.json en ../rahul-mutation-evidence-kaartpagina. Normcontrole
groen zonder normwijziging (kaartpagina-norm.log). Historische prestatiecijfers
zijn niet vergelijkbaar. Volledige voorbereiding op bf5a4752b: 17 broncontroles
groen, huisregels rood op twee achterlopende bestandsaantallen in OBJECTMODEL
en COMMERCE (3758 naar 3759). Ronde 07e8a019-2450-44cc-8013-e4662d3dd685,
log kaartpagina-ready.log. Beide registers opnieuw gegenereerd via hun bestaande
eigenaars; geen normwijziging. Herhaling ef8ebdfbf: alle 18 broncontroles groen,
registerbatch 843/844 met MAGNAATLAB-kernmoduletelling achterlopend; aparte
capabilities-reeks 8/9 met CAPABILITEIT-bestandstelling achterlopend. De andere
aparte reeks 8/8 groen. Ronde 4ed2f3b5-7e16-44bb-ab7f-72b997cad1a9. Beide
registers via bestaande generators bijgewerkt, daarna 19/19 gerichte registertests
groen, nul skips (kaartpagina-registerherstel.log). Volledige herhaling op
`ccf49028d0262bbd8f78923ca515fdfa66fa24a9`: VOORBEREID, alle 18 broncontroles
en geselecteerde registertests groen. Ronde aa2dd1cf-6049-497d-8cdb-71c92a5d19d4,
log kaartpagina-ready-herstel2.log. Dit omvat ook de eerdere toolinvoerwijziging.
Impactplan 1095 unit- en 18 browserbestanden; volledige CI blijft vereist.
Geen volledige suite of productiegereedheid. De volgende commit registreert
uitsluitend deze uitslag.

### Toolinvoer controleren vóór de batch — vervolg op cc5b0861c

Ongeldige JSON werd in de OpenAI-adapter stil een leeg object; Gemini deed
hetzelfde bij expliciete null- en false-invoer. De adapters behouden zulke
ongeldige invoer nu herkenbaar. Alleen ontbrekende Gemini-args blijven een
leeg object: dit veld is optioneel volgens de officiële FunctionCall-specificatie
(https://aistudio.google.com/api-reference/caching). De bestaande
modelantwoordcontrole controleert alle toolinputs op objectvorm vóór dispatch.
Een ongeldige latere opdracht blokkeert dus ook de eerste opdracht van die batch.
Veldinhoud en bevoegdheid blijven verantwoordelijkheid van bestaande domeinpoorten.

Nulmeting op cc5b0861c: twee nieuwe regressies rood, tien tests groen.
Na herstel 52/52 gerichte tests en 22/22 aanvullende streaming-, spraak- en
registertests groen, nul skips. De nieuwe HTTP-proef controleert 26 ongeldige
invoervormen over twee adapters en de genormaliseerde rail. Eerdere echte
HTTP-uitkomsten blijven behouden bij een latere ongeldige batch. Expliciete
lege objecten en ontbrekende optionele Gemini-args blijven bruikbaar.
Logs toolinvoer-voor.log, toolinvoer-na.log en toolinvoer-stroom.log onder
.release/rahul-universal/. Modeluitvoer en sessies zijn fixtures; geen live
provider-, productie-login- of algemene domeinmutatieproef.

CURE: stille reparatie naar een andere opdracht verwijderd. Consolidatie:
bestaande adapters en gedeelde modelantwoordcontrole hergebruikt. Retirement:
geen module verwijderd. Dit controleert inputvorm, niet het volledige model-
contract; andere modelclients, namen/IDs en inhoudsschema's vragen verdere audit.
Gerichte bronmutatie op 2ac4d5a73 gevangen: uitschakelen van de batchcontrole
laat de nieuwe HTTP-regressie falen. Baseline en herstel 12/12 groen, bewijs
in MUTATIES.json en ../rahul-mutation-evidence-toolinvoer. Normcontrole groen
zonder normwijziging (toolinvoer-norm.log); historische prestaties niet
vergelijkbaar. Volledige voorbereiding op
`d53326134abdf94f75c320bf9c1f567e20fbc436` kon niet starten: actief gedeeld
voorbereidingsslot van de andere werkboom, PID 42579, ronde
`f118983e-f9f2-47b9-88ef-3d8a7dc7647f`, status BEZIG. Proces en rapport
alleen gelezen; geen slot omzeild of werk gestopt. Log toolinvoer-ready.log.
Deze kandidaat is dus niet volledig voorbereid. Volledige voorbereiding en
remote CI blijven open; de gehele masteropdracht blijft in uitvoering.

### Providerstop blijft een stop — vervolg op ab73291e6

De vorige doorsnede bewaakte tokenlimieten. De twee adapters classificeerden
andere stopredenen echter nog als normaal einde of toolaanroep. OpenAI accepteert
nu alleen de bestaande normale eindredenen `stop` en `tool_calls`; Gemini alleen
`STOP`. De lengtecodes blijven apart behouden. Iedere andere of ontbrekende
eindstatus wordt `incomplete`, zonder een providerreden als succes te vertalen.
De bestaande modelantwoordcontrole weigert expliciete afwijkende railstatussen
vóór planner, stuurlus en synthese. Geen extra retry of providerwisseling.

Nulmeting: twee nieuwe regressies rood; de zeven eerdere tests groen. Na herstel
49/49 gerichte tests groen, nul skips. De nieuwe HTTP-proef controleert elf
providerstatusvarianten en vijf expliciete railstatussen: nul domeinaanroepen
en één modelbeurt per geval. Modelantwoorden en sessie blijven fixtures, geen
live provider- of volledige loginproef. Contractbronnen zijn dezelfde officiële
providerdocumenten als in de vorige doorsnede. Logs `modelstop-voor.log` en
`modelstop-na.log` onder `.release/rahul-universal/`.

CURE: het stil promoveren van onvolledige provideruitvoer verwijderd.
Consolidatie: bestaande adapters en één modelantwoordcontrole hergebruikt.
Retirement: geen module verwijderd. Compatibiliteitsgrens: interne rails zonder
`stop_reason` behouden hun bestaande gedrag; de twee adapters maken een ontbrekende
providerstatus wel expliciet onvolledig. Ongeldige toolargumenten en overige
modelclients vragen verdere contractaudit. Dit is geen volledige modelcontract-
of veiligheidskwalificatie. Aanvullend 31/31 integratietests groen, nul skips.
Gerichte bronmutatie op `66b21d4b4` gevangen: terugzetten naar alleen de
max_tokens-controle laat de nieuwe regressie falen. Baseline en herstel 9/9
groen; bewijs in MUTATIES.json en `../rahul-mutation-evidence-modelstop`.
Normcontrole groen zonder normwijziging (`modelstop-norm.log`). Historische
prestatiecijfers zijn niet vergelijkbaar. Aanvullend 15/15 streaming- en
spraaktests groen, nul skips (`modelstop-stroom.log`). Volledige lokale
voorbereiding op `25e917f281b4b80050d96d5a4d3c861a0bd1981b`: VOORBEREID,
alle 18 broncontroles en geselecteerde registertests groen, ronde
`7958d373-e6e2-4426-9331-056e1ccdcccc`. Log `modelstop-ready.log`.
Impactplan 1079 unit- en 18 browserbestanden; volledige CI blijft vereist.
Geen volledige suite of productiegereedheid. De volgende commit registreert
uitsluitend deze uitslag.

### Afgebroken modelantwoorden niet uitvoeren — vervolg op f9499c89c

Een modelantwoord met `max_tokens` werd als afgerond antwoord behandeld.
De OpenAI- en Gemini-adapters verborgen bovendien hun bestaande tokenlimietstatus
wanneer dezelfde uitvoer een tool bevatte. De bestaande adapters behouden nu
die status vóór toolclassificatie. De contextsamensteller controleert de status
vóór interpretatie door de stuurlus, planner of synthese. Een afgebroken planner
start ook geen fallbackdeeltaak. Een afgebroken deeltaak stopt latere stappen;
eerdere route-uitkomsten blijven staan. Een afgebroken synthese wordt niet
getoond: de volledige deeluitkomsten blijven beschikbaar. Geen automatische
retry, providerwissel, extra modelbudget of verruiming van uitvoering.

Nulmeting: zes regressies rood en één compatibiliteitsproef groen. Daarna
47/47 gerichte tests groen, nul skips. De echte stuurlus en HTTP zijn beproefd
met synthetische sessie, gecontroleerde modelantwoorden en domeinfixture;
geen live providerkwaliteit of productiedomeineffect bewezen. Broncontracten:
[OpenAI Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create)
en [Gemini GenerateContent](https://aistudio.google.com/api-reference/generate-content),
geraadpleegd 29 december 2026. De bestaande lengtecodes blijven behouden;
ontbrekende of andere providerstopredenen zijn hiermee niet volledig geaudit.
Logs `modelgrens-voor.log` en `modelgrens-na.log` onder
`.release/rahul-universal/`.

CURE: twee statusmaskeringen en het accepteren van afgebroken modeluitvoer
hersteld. Consolidatie: dezelfde controle in de bestaande contextsamensteller
voor de drie modelaanroepen; geen nieuw model-, agent- of uitvoeringssysteem.
Retirement: geen module verwijderd. Algemene taakcontinuïteit en de overige
masteropdracht blijven open. Mutatiebewijs, norm en volledige voorbereiding
worden apart geregistreerd.
Gerichte bronmutatie op `f93125991` gevangen: verwijderen van de gedeelde
modelantwoordcontrole laat de onderbrekingsregressie falen. Baseline en herstel
7/7 groen, nul skips; bronbinding in MUTATIES.json en
`../rahul-mutation-evidence-modelgrens`. Normcontrole groen zonder normwijziging
(`modelgrens-norm.log`); historische prestatiecijfers niet vergelijkbaar.

CI van vorige kandidaat `f9499c89c` (run 52538050835, samengestelde kandidaat
`bfa3e17fc5f3b44920e1848817961a7b18985afa`) vond één huisstijlfout: het brede
streepje in de nieuwe zoekmelding. De tekst is veranderd naar `1 tot 200`,
zonder wijziging van de invoergrens. Alle andere 17 broncontroles waren groen;
deze bronronde blijft historisch GEZAKT. Rapport en log lokaal bewaard onder
`modelgrens-vorige-ci/`. De volledige lokale herhaling op
`ba805d2e353216fbd1a99db8b012cd429464cc07` is VOORBEREID: alle 18 broncontroles
en geselecteerde registertests groen, ronde
`6832b2f3-4a2d-429f-8780-57e70ee890fe`. Deze ronde omvat ook de eerder door
hostbezetting geblokkeerde zoek- en toolantwoordgrens. Log `modelgrens-ready.log`.
Impactselectie: 1079 unit- en 18 browserbestanden; volledige CI blijft vereist.
Dit is geen uitgevoerde volledige suite, live providerkwalificatie of release.
De daaropvolgende documentatiecommit registreert uitsluitend deze uitslag.


### Gericht capabilities ontdekken — vervolg op 1dc7b645f

De bestaande kaarttool accepteert nu een begrensde zoekvraag. De bestaande
resolver selecteert uit de op dat moment toegestane paden; geen extra register,
route, autorisatie of bedrijfsregel. Daarmee kan Rahul een passende capability
vinden zonder eerst een te grote volledige kaart te laden. Ontbrekende zoekvraag,
alles=true en onbekende woorden behouden het bestaande gedrag. Ongeldige invoer
of zoek gecombineerd met alles wordt vóór raadpleging afgewezen.

Nulmeting: drie van vier nieuwe regressies rood. Na implementatie 94/94 gerichte
tests groen, nul skips. Echte stuurlus en HTTP bewijzen de koppeling zoeken →
lezen; model, sessie en domeinantwoord zijn fixtures. Geen bewijs voor echte
modelselectiekwaliteit of productieauthenticatie. Getest: actuele intrekking,
verzonnen routes, modelrollen, invoergrenzen en compatibiliteit. Logs in
`.release/rahul-universal/kaartzoeken-voor.log` en `kaartzoeken-na.log`.

CURE: ontbrekende gerichte selectie hersteld met de bestaande resolver.
Consolidatie: geen duplicaat van routing of beleid. Retirement: geen module
verwijderd. Geen algemene paginering: onbekende zoekwoorden kunnen nog steeds
een te grote kaart opleveren en stoppen dan expliciet. Grote domeinantwoorden,
duurzame taken en de overige masteropdracht blijven open. Mutatiebewijs,
normcontrole, kandidaatvoorbereiding en brede CI worden afzonderlijk vastgelegd.
Gerichte bronmutatie op `7312d5183` gevangen: vervangen van de zoekvraag door
de oorspronkelijke opdracht laat de HTTP-regressie falen. Baseline en herstel
4/4 groen, nul skips; bronbinding in MUTATIES.json en
`../rahul-mutation-evidence-kaartzoeken`. Normcontrole groen, zonder normwijziging
(`kaartzoeken-norm.log`); historische prestatiecijfers zijn niet vergelijkbaar.
Volledige voorbereiding op `78458c526` geblokkeerd door de gedeelde hostlease:
actieve PID 11209, werkboom `2026-12-28/kan-je-de-repo-van-nieuwe/repo`,
BEZIG-rapport gecontroleerd. Slot niet omzeild. Log `kaartzoeken-ready.log`.
Impactplan: 451 unit- en 14 browserbestanden; dit is uitsluitend selectie,
geen uitgevoerde brede test. Deze kandidaat is nog niet lokaal VOORBEREID.


### Volledige toolantwoorden of expliciete onderbreking — vervolg op da2bd1596

De stuurlus kapte nieuwe toolantwoorden stil op 6.000 tekens af. Daardoor kon
een fout of voorwaarde achteraan ontbreken en kon dezelfde modelbatch daarna
nog een handeling uitvoeren. De bestaande contextsamensteller bezit nu de
serialisatiegrens: een nieuw antwoord past geheel of de hele taak stopt.
Geen gedeeltelijk JSON-antwoord naar het model, geen volgende tool, deeltaak
of synthese op basis daarvan. Ook een te grote kaart zonder domeinactie geeft
een expliciete onderbreking, geen null die een tweede interpretatiepad opent.
De oorspronkelijke route-uitkomst en eventuele exacte menselijke voorstellen
blijven behouden. Grootte is geen bewijs dat een al aangeroepen domein faalde.

Drie nieuwe regressies rood vóór herstel (waaronder twee HTTP-aanroepen waar
er één hoorde te blijven); de bestaande werking voor kleine antwoorden groen.
Daarna 43/43 gerichte tests groen, nul skips. Getoetst: exacte grens, JSON-escaping,
kleine antwoorden bytegelijk, fout achteraan, lezen en kleine mutatie via echte
HTTP, lichte en zware taak, kaart zonder domeinactie, groot voorstel met exacte
menselijke bevestiging en geweigerde replay. Modeluitvoer en HTTP-domeinantwoorden
zijn gecontroleerde fixtures; geen modelkwaliteits- of productie-effectbewijs.
Logs `.release/rahul-universal/antwoordgrens-voor.log` en `antwoordgrens-na.log`.

CURE: de stille afkapoperatie is verwijderd. Consolidatie: de bestaande
contextpakket- en onderbrekingspaden hergebruikt; geen nieuw register of runtime.
Retirement: geen module verwijderd. Grens blijft 6.000 geserialiseerde tekens;
grotere antwoorden vragen een kleinere bronselectie of de bronapp. Automatische
paginering en volledige verwerking van grote documenten blijven open. Oudere
contextparen behouden hun bestaande expliciet gemarkeerde inkorting.
Dit begrenst modelcontext, niet de omvang van het ontvangen HTTP-antwoord in
geheugen. Brede CI, normcontrole en kandidaatvoorbereiding blijven afzonderlijk.
Aanvullend 71/71 integratietoetsen groen, nul skips (stuur, aanval, spoor,
plafond, Experience en Loop Fabric-registers). Gerichte bronmutatie op
`38ee2a338` gevangen: verwijderen van de groottecontrole laat de echte
HTTP-regressie falen. Baseline en herstel 5/5 groen, nul skips; bronbinding in
MUTATIES.json en `../rahul-mutation-evidence-antwoordgrens`.
Eerste normmeting wees uitsluitend het nieuwe, nog niet gemuteerde testbestand
aan (283 bij norm 282). Na de gerichte mutatie is de volledige normcontrole
groen zonder normwijziging. Logs `antwoordgrens-integratie.log`,
`antwoordgrens-mutatie.log` en `antwoordgrens-norm-herhaling.log`.
Volledige kandidaatvoorbereiding op `28f3d6d95` kon niet starten: de gedeelde
hostlease is in gebruik door de andere werkboom `github-nieuwe-rtg-website`
(actieve PID 66441 en BEZIG-rapport gecontroleerd). Niet omzeild. Log
`antwoordgrens-ready.log`; deze wijziging is nog niet lokaal VOORBEREID.
Impactselectie: 449 unit- en 14 browserbestanden, volledige CI vereist.
De vorige gepushte kandidaat `da2bd1596` is inmiddels door de remote
bewijsvoorcontrole, CodeQL en adversarial-controle; de brede CI draait nog.
Dat bewijs kwalificeert de nieuwe antwoordgrens niet.

### Bestaande werkbonnen via Rahul teruglezen — vervolg op 255755475

Rahul kan `/api/experience/evidence` nu gebruiken als member-lezing. De resolver
herkent actiebon en actiebonnen. De bestaande Experience-eigenaar scheidt
persoonlijk bewijs van zakelijke ontvangsten; WorkOS herbindt account,
werkruimte, lidmaatschap en actuele rechten. De broker blijft eigenaar van
preview, uitvoering en bewijs. Zijn preview-, execute- en resume-routes zijn
niet via Rahul geopend. Geen tweede opdracht- of bewijsopslag.

Vier nieuwe HTTP-regressies faalden vóór aansluiting. Daarna 38/38 tests groen,
nul skips: actuele rolgrenzen, twee werkruimtes met dezelfde lid-ID, een andere
actor, privécontext, ontbrekende sessiehercontrole, gratis persoonlijk account
met zakelijk lidmaatschap en ongewijzigde taak/bon/bewijsbron. De bestaande
JSON- en SQLite-proeven zijn uitgebreid: na SIGKILL en verse opslaginstantie
leest Rahul via HTTP dezelfde werkbon terug; rolintrekking blokkeert ook die
inzage. Dit is lezen van bestaande bewezen uitvoering, geen algemene hervatting
van Rahul-plannen. De sessie-uitgifte is een expliciete testopstelling; geen
volledige login-/passkey-, PostgreSQL- of productiekwalificatie. Logs:
`.release/rahul-universal/werkbewijs-voor.log` en `werkbewijs-na.log`.

CURE: één bestaande bewijslezing was onbereikbaar voor Rahul en is aangesloten.
Consolidatie: bestaande domain policy, persoonlijke/zakelijke bewijsselectie,
SQLite/JSON-opslag en HTTP-fixture hergebruikt. Retirement: geen module verwijderd.
De zakelijke leespoort behoudt de bestaande quotumboekhouding; de toets claimt
uitsluitend dat taak, actiebon en bewijsbron niet wijzigen. Brede autonome
uitvoering, duurzame algemene Rahul-opdrachten en releasekwalificatie blijven open.
Gerichte bronmutatie op `475b4cdea` gevangen: verwijderen van de aansluiting
laat de expliciete regressie falen. Baseline en herstelrun 4/4 groen, nul skips;
bronbinding in MUTATIES.json en `../rahul-mutation-evidence-werkbewijs`.
Normcontrole groen zonder normwijziging. Canonieke bewijsschuld opnieuw gemeten
op `7ebadbe58`: 762, gevolg-onbekend 79, beide ongewijzigd. Geen open
bewijsstand met de gerichte proeven afgelost. De volledige kandidaatvoorbereiding
en onafhankelijke CI blijven afzonderlijke poorten.
Eerste voorbereiding op `a3d96a88f`: zeventien broncontroles groen; huisregel
47 meldt de nog niet geregistreerde duurzame testopbouw. De bestaande expliciete
aanroeperslijst vermeldt nu uitsluitend deze SQLite-fixture met haar reden.
Geen productaanroeper, normverruiming of omzeiling. Herhaling van de HTTP- en
harde-herstartproeven 6/6 groen, nul skips. De nieuwe bronhash van de bestaande
Experience-projectie gesynchroniseerd. Eindcontrole op `e97ad3bac`: 36/36 groen,
nul skips (Experience-coverage, handelingsklasse, Rahul-inzage en harde herstart).
Volledige herhaling kan niet starten: de bestaande hostlease wordt gehouden door
een actieve pr-ready van de werkboom van 28 december (PID 36812 gecontroleerd).
Niet omzeild. Log `.release/rahul-universal/werkbewijs-ready-herstel.log`;
deze kandidaat is nog niet volledig lokaal VOORBEREID. Impact: 447 unit- en
14 browserbestanden; volledige CI blijft vereist. De broncheck van een remote
ronde op de vorige PR-kandidaat is geannuleerd, niet groen; geen releaseclaim.

Vervolg op `b4d333705`: het hostslot was vrij. Voorbereidingsronde
`d3b13a81-d714-481d-a87a-1f9cdeac7975` doorliep alle achttien broncontroles
groen. Registerbatch 843/844 groen, nul skips; aparte reeksen 9/9 en 8/8 groen.
De ene afwijking was een verschoven catch-regel in `scripts/check.js` na de
fixture-registratie. `STILLEZING.json` canoniek opnieuw gegenereerd: zes
regelverwijzingen verschuiven één regel, geen schuldstand of norm gewijzigd.
Gerichte registertoets daarna 7/7 groen, nul skips. Logs:
`.release/rahul-universal/werkbewijs-ready-vervolg.log` en
`werkbewijs-stillezing-test.log`. Volledige herhaling volgt op de vastgelegde
registerreparatie; deze gefaalde ronde blijft bewaard.
Herhaling op `4a2b2221f`, ronde `dede39d7-2d07-4f15-89e3-db237357ea82`:
**VOORBEREID**, alle achttien broncontroles en geselecteerde registertests groen.
Log `.release/rahul-universal/werkbewijs-ready-registerherstel.log`.
CI-run `52527617023` van push `b4d333705` bevestigde dezelfde enige registerfout
op zijn samengestelde kandidaat `829a213cd`; het gedownloade voorbereidingsbewijs
staat onder `.release/rahul-universal/werkbewijs-ci-voorbereiding/`.
De reparatie is daarmee gericht op zowel de lokale als de remote bevinding.
Volledige CI blijft vereist (447 unit- en 14 browserbestanden); deze lokale
voorbereiding vervangt geen productiekwalificatie of onafhankelijke review.

Vervolgonderzoek: `experience/resume.js` bewaart navigatie, geen uitvoerbare
Rahul-opdracht. Voor verdere taakcontinuïteit blijft de bestaande WorkOS-broker
de uitvoerings- en bewijseigenaar. Geen algemene hervatclaim toegevoegd.
De kaarttool levert paden; de bestaande plantool levert beleid en gevolgen
per gekozen stap. Een volledige kopie van routebeleid naast de ledenpaden zou
in de huidige registerprojectie 14.715 tekens vragen tegenover 2.907 nu,
terwijl `stuur/lus.js` toolantwoorden op 6.000 tekens afkapt. Uitbreiding van
capabilitymetadata vraagt daarom eerst begrensde, expliciet volledige of
onvolledige antwoorden; geen extra register of blind toegevoegd contextvolume.

### Bevestigd pad blijft de enige ontvanger — vervolg op ce33f3106

Bij onderzoek naar veilige voortzetting bleek de bestaande interne HTTP-aanroep
redirects automatisch te volgen. Een mens bevestigt een exact pad en body; een
Location-antwoord mag die opdracht niet naar een andere ontvanger verplaatsen.
De bestaande stuurtransportlaag volgt nu geen redirects. Een 3xx, ook zonder
Location, levert een onzekere uitkomst: de eerste ontvanger kan al hebben
gehandeld. De redirect-body en bestemming gaan niet naar het model. De bestaande
bon, eenmalige goedkeuring en lusstop behandelen deze onzekerheid; geen nieuwe
orkestratie of toestemmingslaag.

Twee echte HTTP-regressies faalden vóór de reparatie: een tweede ontvanger werd
bereikt en een redirectlus veroorzaakte 21 aanroepen. Daarna 38/38 tests groen,
nul skips: vijf redirectstatussen, dezelfde en andere lokale origin, ontbrekende
Location, lezen en bevestigde mutatie, replay, lusstop en bestaande uitvoering.
Een normaal 200-antwoord blijft werken. Logs: `.release/rahul-universal/omleiding-voor.log`
en `omleiding-na.log`. Alleen synthetische gegevens en lokale proefontvangers;
dit bewijst de transportgrens, geen productie-uitvoering of duurzame opslag.

CURE: impliciete vervolgverzoeken buiten het getoetste pad verwijderd.
Consolidatie: transportgrens in de bestaande eigenaar, status en stop gebruiken
de bestaande uitvoeringsketen. Retirement: automatisch redirectgedrag vervallen;
geen module verwijderd. De open fase-5-opdracht blijft staan: proceslokale
voorstellen zijn nog geen duurzame opdrachten. Brede CI en releasekwalificatie
blijven open.
Gerichte bronmutatie op `7fb8a77f4` gevangen: automatisch volgen opnieuw
inschakelen bereikt de tweede ontvanger en laat de expliciete regressie falen.
Baseline en herstelrun 2/2 groen, nul skips. Bronbinding in MUTATIES.json en
`../rahul-mutation-evidence-omleiding`.
Normcontrole op `b849bdc8a` groen zonder normwijziging. Volledige voorbereiding:
achttien broncontroles groen; registerbatch 843/844 met uitsluitend achterlopende
LOOP-FABRIC-COVERAGE, aparte reeksen 9/9 en 8/8 groen. De canonieke generator
voegt uitsluitend de gewijzigde stuurbron aan de bestaande bronlijst toe.
Na regeneratie 8/8 gerichte coverage-, execution- en redirecttests groen,
nul skips. Volledige herhaling op `59478862a`: VOORBEREID, alle achttien
broncontroles en geselecteerde registertests geslaagd. Log:
`.release/rahul-universal/omleiding-ready-herstel.log`, ronde
`141cd31c-c353-46eb-9f77-c8209454cf64`. De brede PR vereist volledige CI
(444 unit- en 14 browserbestanden); geen merge- of releasekwalificatie.

Vervolgbron voor duurzame uitvoering: `server/bedrijf/handeling-voorstel.js`
bewaart een plan bij zijn werkruimte, `handeling-bevestiging.js` toetst actuele
rechten en `handeling-commit.js` bundelt synchroon plan, mutatie en bon vóór
antwoord met `{ duurzaam: true }`. Dit is een bestaand werkruimtecontract,
geen algemene opslag voor willekeurige Rahul-tools. Hergebruik vereist behoud
van die eigenaar, actorbinding en synchroniteit; een HTTP-effect buiten die
bundel vraagt afzonderlijk bewijs. Deze verkenning is geen nieuwe herstartproef.


### Servicelezing werkelijk voorbereiden voor de herhaalproef — vervolg op ce4d4e24b

De vorige PR-kandidaat heeft inmiddels een groene remote bewijs-preflight,
broncontroles, CodeQL, norm/build en WebKit-kernroutes. De brede CI was bij
start van deze doorsnede nog bezig; dit is geen releasekwalificatie.

De algemene idempotentieproef stuurde een niet-bestaand servicezaaknummer en
mat alleen een 404. De bestaande voorzieningentabel bereidt nu voor deze route
een werkelijk eigen dossier voor via `/api/service/open`, met de sessie van de
gemeten pas. Alleen een succesvol domeinantwoord met bevestigd dossier-ID wordt
gebruikt. Een ontbrekende sessie, foutstatus, domeinfout of ongeldig ID levert een
zichtbare voorzieningsfout. Geen directe database-invoer of gewijzigde poort.
De bestaande meetmotor herijkt de opbouw vóór hij de leesroute meet.

Twee nieuwe regressies rood vóór aansluiting. Daarna 24 tests groen, nul skips:
voorziening, toerekening van voorwerk, bestaande serviceaansluiting en de echte
HTTP-herhaalproef. Het opslagmeetpunt ziet eerst de dossieropbouw; de volgende
lezingen met en zonder sleutel veranderen de servicecollectie niet. Het dossier
is daadwerkelijk teruggelezen en voor een tweede account ontoegankelijk. Deze
uitkomst betreft de servicecollectie, niet alle platformeffecten. Logs:
`.release/rahul-universal/servicefixture-voor.log` en `servicefixture-na.log`.

CURE: de oorzaak van het ontbreken van een bruikbaar proefobject hersteld.
Consolidatie: voorziening en herijking in de bestaande meetketen; geen tweede
meetinstrument of register. Retirement: geen module verwijderd. IDEMPROEF.json
en de daaruit afgeleide open bewijsstand blijven ongewijzigd: pas een volledige
canonieke meetronde mag dat register vervangen. Geen gedeeltelijke overschrijving
of onterechte schuldaflossing. Gerichte bronmutatie op `bea940903` gevangen:
foutstatus en domeinfout accepteren laat de expliciete regressie falen. Baseline
en herstelrun 2/2 groen, nul skips; bronbinding in MUTATIES.json en
`../rahul-mutation-evidence-servicefixture`. Normcontrole en volledige lokale
voorbereiding op `3d2b00e02` groen: achttien broncontroles en alle geselecteerde
registertests geslaagd. Geen normwijziging. De totale PR vereist volledige CI
(443 unit- en 14 browserbestanden); onafhankelijke releasekwalificatie blijft open.

Vervolgonderzoek voor fase 5: `server/db/blijvend.js:werkStaat` markeert bestaand
verzoekwerk voor vastlegging ondanks een foutantwoord; het is geen duurzame
opdrachtopslag. `server/kern/stuur/goedkeuring.js` gebruikt nog een proceslokale
Map. De transactie- en operatiepatronen in `server/kern/loop-fabric/index.js`
hebben een eigen recallcontract en mogen niet als algemene voorstelopslag
worden hernoemd. Hervatten vereist een passende bestaande eigenaar, duurzame
consumptie vóór effect, hercontrole van mandaat en herstart-/concurrentieproeven.
Er is in deze doorsnede geen algemene taakcontinuïteit geïmplementeerd.

### Eigen serviceopvolging via Rahul — vervolg op cd049758f

Rahul kan nu de bestaande eigen servicezaken vinden en hun klanttijdlijn lezen
via `/api/service/mijn` en `/api/service/zaak`. De domeinroute blijft eigenaar
van de sessiecontrole, klantprojectie en werkelijke stand. De resolver herkent
klantenservice en hulpvragen. Geen tweede dossier, opslag of wachtrij toegevoegd.
De twee routes zijn uitsluitend voor de member-rol geopend; aanvragen, berichten,
menselijke overdracht en supportmachtigingen blijven bij de bestaande bediening.
De aansluiting vereist geen betaalde pas. Leveranciersprojecties zijn in deze
doorsnede niet geopend: die hebben een ander dossiercontract.

42 gerichte tests groen, nul skips: de nieuwe echte HTTP-keten, bestaande
conciërge-aansluiting, resolver, servicebasis en menselijke hulp per pas. Een eigen
zaak met werkelijk kantoorantwoord blijft na nette serverherstart en opnieuw
inloggen via Rahul leesbaar; een ander account wordt nog steeds geweigerd. Geen
bewijs van stroomuitvalherstel of een duurzame Rahul-opdracht: het bestaande
servicedossier overleeft hier de herstart. Interne triagevelden blijven buiten de
klantprojectie; lezen verandert de tijdlijn niet. Onbekend en andermans dossier
geven dezelfde afwijzing. Logs: `.release/rahul-universal/service-voor.log` en
`service-na.log`. De eerste proef legde drie ontbrekende aansluitingen bloot;
een vierde mislukking was een foutieve testveldnaam, hersteld naar `tekst`.

CURE: twee bestaande maar voor Rahul onbereikbare lezingen aangesloten.
Consolidatie: service houdt dossier, tijdlijn, toegang en menselijke SLA in eigen
beheer. Retirement: geen module verwijderd; geen duplicatie geïntroduceerd.
De bredere stuursuite: 212/214 groen, uitsluitend twee ontbrekende verklaringen
voor de bewuste bereikuitbreiding. Beide toegevoegd aan de bestaande historische
bevoegdhedentoets; herhaling daarvan en de serviceketen 14/14 groen, nul skips.
Gerichte bronmutatie op `800e4fea7` gevangen: verwijderen van de aansluiting
laat de expliciete regressie falen. Baseline en herstelrun groen, nul skips;
bronbinding in MUTATIES.json en `../rahul-mutation-evidence-service`.
Normcontrole op `64d0fd0b1` groen zonder normwijziging. Eerste voorbereiding:
zeventien broncontroles groen; huisregels melden twee achterlopende registers.
Canoniek hersteld: functielijst en bewijsschuld. De achterstand groeit 761→762,
gevolg-onbekend 78→79: de algemene IDEMPROEF van `/api/service/zaak` bevat alleen
een 404 zonder dossier. Reden bij de registergroei vastgelegd; deze meetlacune
blijft open en wordt niet door de gerichte HTTP-proef groen verklaard.
Herhaling op `721a44885`: alle achttien broncontroles groen; registerbatch
824/825 met uitsluitend achterlopende HANDELINGSKLASSE-telling. Aparte reeksen
9/9 en 8/8 groen. Canonieke regeneratie verwerkt de twee extra leesroutes;
13 gerichte handelingsklassetests groen, nul skips. CI op `721a44885` bevestigt
uitsluitend dezelfde registerfout (843/844, aparte reeksen 9/9 en 8/8 groen);
artifact 18139642918 van run 52510231899 geïnspecteerd. De broncontroles en
CodeQL van die versie zijn groen. Volledige herhaling op `dd8609d47` kon niet
starten: een andere actieve werkboom bezet het gedeelde hostslot (proces 93425).
Slot niet omzeild. Laatste kandidaat nog niet volledig lokaal VOORBEREID;
onafhankelijke CI en releasekwalificatie blijven open.
De gehele masteropdracht blijft in uitvoering volgens de open fasematrix.

### Planning binnen het actuele werkveld — vervolg op 0b122be82

De plantool woog alleen het rolbeleid; kaart en uitvoering gebruikten daarnaast
het actuele werkveld (vraagplafond, isolatie en herkomst). Daardoor kon het model
een plan als uitvoerbaar ontvangen terwijl de uitvoeringspoort het weigerde.
Twee regressies faalden vóór herstel. De plantool vraagt nu bij ieder plan
dezelfde padenfunctie op en geeft uitsluitend die servercontext aan de bestaande
compiler door. Die grens kan rolbeleid alleen versmallen. Modelinvoer verleent
geen werkveld; een ontbrekende of ongeldige lijst blokkeert het plan. Zelfstandig
compilergebruik zonder opdrachtcontext behoudt het bestaande rolbeleidsoordeel.

227 gerichte tests groen, nul skips, inclusief de echte stuurlus en HTTP-keten,
Plan Twin en de systeemwettenproeven. Intrekking tussen twee plannen, ontbrekend
werkveld, modelspoofing, verboden rolpad en nul domeinaanroepen afzonderlijk
getoetst. Het scherm behoudt de specifieke plafondreden. Twee directe Plan Twin-
fixtures leveren nu hun bedoelde werkveld expliciet. Logs: planwerkveld-voor.log
en planwerkveld-na.log onder `.release/rahul-universal`.

CURE: planning en uitvoering spreken elkaar binnen deze opdrachtgrens niet meer
tegen. Consolidatie: dezelfde actuele padenfunctie voor kaart, plan en doe;
beleidsniveaus blijven bij de bestaande owner. Retirement: geen module verwijderd;
de onbegrensde runtime-aanroep naar de compiler vervangen. Geen nieuwe registers,
rechten of uitvoeringsmotor. Planning is nog steeds geen toestemming; de controle
vóór iedere daadwerkelijke uitvoering blijft bestaan. Gerichte bronmutatie op
`0e270f984` gevangen: overslaan van de werkveldcontrole laat de regressies falen.
Baseline en herstelrun groen, nul skips; bronbinding via MUTATIES.json en
`../rahul-mutation-evidence-planwerkveld`. Normcontrole op `1b3e4afd8` groen,
zonder normwijziging. Eerste volledige voorbereiding: zeventien broncontroles
groen, huisregels rood op het achterlopende appbeeld van de gebruiker. Dezelfde
enige fout bevestigd in het CI-artifact van de vorige PR-versie `0b122be82`.

Herstel via bestaande `websitebeelden`- en `websitewaarheid`-generators: één
werkelijk appbeeld vernieuwd en visueel bekeken, twee ongewijzigde beelden
hergebruikt. Geen bronhash handmatig aangepast. De meegeleverde Playwright 1.62.1
via NODE_PATH en reeds geïnstalleerde Chromium 161.0.8219.4 via RTG_CHROMIUM
gebruikt; herkomst vastgelegd in het beeldenregister. Deze lokale combinatie
vervangt de gepinde CI-browser niet. De eerder overgeslagen taakbeeld-browserproef
nu met dezelfde browser via RTG_BROWSER_PATH: 1/1 groen, nul skips. Logs:
planwerkveld-websitebeelden-runtime.log en planwerkveld-browser.log. Herhaling
op `800b3e31b`: alle achttien broncontroles groen; registerbatch 843/844 met één
achterlopende Experience-bronhash door het vernieuwde appbeeld. De twee aparte
registerreeksen 9/9 en 8/8 groen. Na canonieke regeneratie verandert uitsluitend
de bronhash; 17 gerichte Experience-tests groen, nul skips. Volledige voorbereiding
kon op `00939945e` niet starten: het gedeelde hostslot is opnieuw bezet door
een andere actieve werkboom. Slot niet omzeild. De bekende registerafwijking is
gericht hersteld, maar de laatste kandidaat is nog niet volledig VOORBEREID.
Remote CI en onafhankelijke releasekwalificatie blijven open.

### Planstappen en aanroepen eerlijk onderscheiden — vervolg op d4ae09976

Het taakbeeld leidde uitvoering van een planstap af uit uitsluitend hetzelfde
routepad. Eén aanroep kon daardoor twee stappen voltooid laten lijken, ook
wanneer de aanroep vóór het plan lag. Een latere aanroep wiste bovendien een
eerdere fout uit het taakbeeld. Nieuwe regressies legden beide fouten bloot.
Planstappen tonen nu uitsluitend het actuele beleidsoordeel; aanroepen blijven
afzonderlijk zichtbaar, inclusief weigering, wachtende bevestiging en onbekend
effect. Een vertrouwde binding tussen uitvoering en specifieke planstap ontbreekt
nog en wordt niet gesimuleerd. Domeinpostcondities blijven afzonderlijk te bewijzen.

211 gerichte tests groen, nul skips, inclusief de bestaande HTTP- en modelroute-
proeven. De aparte browserproef is overgeslagen: Playwright ontbreekt. Twee oude
verwachtingen bijgewerkt: de inmiddels uitgebreidere onzekerheidsmelding en het
bewaren van een eerdere geslaagde lezing naast een latere weigering. Logs onder
`.release/rahul-universal/planbinding-*`. CURE: onterechte voltooiingsprojectie
hersteld. Consolidatie: eindtekst en taakbeeld gebruiken dezelfde classificatie
per aanroep. Retirement: koppeling en verbergen op routegelijkheid verwijderd.
Geen nieuwe statusgrammatica, register of uitvoeringsmacht. Gerichte bronmutatie op `f3d8f111c` gevangen: opnieuw samenvoegen per route
laat de regressie falen. Baseline en herstelrun groen, nul skips; bronbinding
via MUTATIES.json en `../rahul-mutation-evidence-planbinding`. Volledige
voorbereiding kon op `360d7fc5d` niet starten: een andere actieve RTG-werkboom
bezet het gedeelde hostslot. Geen slot omzeild. Normcontrole op dezelfde kandidaat
groen, zonder normwijziging. De scope vraagt 431 unit- en 13 browserbestanden
in volledige CI. Deze kandidaat is nog niet lokaal VOORBEREID; remote CI,
browsercontrole en releasekwalificatie blijven open.

### Planinvoer en afhankelijkheden blijven expliciet — vervolg op 2b1d9b4e7

De vorige kandidaat `2b1d9b4e7` is volledig lokaal VOORBEREID: achttien
broncontroles en de geselecteerde registertests groen. De volgende doorsnede
herstelt de bestaande plancompiler, zonder een uitvoeringsmotor toe te voegen.
Niet-serialiseerbare stapinvoer werd stilzwijgend een leeg object; losse waarden
werden geaccepteerd. Een afhankelijkheid als tekst verdween uit de keten.
Het stappenmaximum werd pas na het lezen en filteren van de invoer getoetst.
Vier nieuwe regressies faalden vóór herstel, inclusief de echte plantool.

De compiler weigert nu ongeldige JSON-objectinvoer en verkeerd gevormde
lijsten van afhankelijkheden met een bezwaar bij het stapkenmerk. Ontbrekende
of null-invoer blijft compatibel met een leeg object. Het bestaande maximum
van 24 stappen wordt vóór inhoudelijke verwerking gehandhaafd. De tool bewaart
de afwijzing in het taakresultaat; de proef telt nul domeinaanroepen. Dit is
bewijs van planning en veilige afwijzing, niet van uitvoering of herstel.
Zakelijke veldvalidatie en autorisatie blijven eigendom van de domeinen.

Na herstel 199 gerichte tests groen, nul skips. Geldige geneste objecten en de
juiste volgorde bij een geldige afhankelijkheid blijven werken. Logs:
planinvoer-voor.log en planinvoer-na.log onder `.release/rahul-universal`.
CURE: stilzwijgende wijziging van gebruikersbedoeling en late budgetcontrole
hersteld. Consolidatie: de bestaande compiler blijft eigenaar van deze
plancontroles. Retirement: de verliesgevende fallback, typecoercie van
stapreferenties, late budgetcheck en ongebruikte optiesvariabele verwijderd.
Geen nieuwe laag, register of bevoegdheid. Gerichte bronmutatie op `47766a5a8`
gevangen: een verdwenen afhankelijkheid laat compiler én plantool falen.
Baseline en herstelrun groen, nul skips; bewijs via MUTATIES.json in
`../rahul-mutation-evidence-planinvoer`. Normcontrole op `2687d0ce3` groen,
zonder normwijziging. Volledige lokale voorbereiding kon niet starten: het
gedeelde hostslot is in gebruik door een andere actieve RTG-werkboom. Het slot
is niet omzeild. Deze kandidaat is dus nog niet volledig lokaal VOORBEREID;
remote CI en releasekwalificatie blijven open. Log: planinvoer-ready.log.

### Geen bestaansinformatie over andermans voorstel — vervolg op f61690195

De vorige kandidaat `f61690195` is volledig lokaal VOORBEREID, met achttien
broncontroles en de geselecteerde registertests groen. De nieuwe doorsnede
herstelt een afzonderlijke informatiegrens: bevestigen van een vreemd bestaand
voorstel gaf 403, terwijl een onbekend voorstel 404 gaf. Zowel de unitproef als
de echte HTTP-proef met twee ingelogde accounts faalden vóór herstel op dit
verschil. De bestaande goedkeuringsowner geeft nu dezelfde status en uitleg
voor onbekende, verlopen en niet-toegankelijke voorstellen. De HTTP-authenticatie
en personeelsrolpoort blijven ongewijzigd; zij hoeven geen voorstel te lezen.

Na herstel 195 gerichte tests groen, nul skips. De vreemde poging levert geen
bon en verbruikt het voorstel niet. De eigenaar bevestigt vervolgens met succes;
het echte Office-document wordt teruggelezen en replay blijft geweigerd. De
unitproef omvat ook de verkeerde wereld en ontbrekende sessie. Dit bewijst
gelijke applicatieantwoorden, geen constante responstijd of volledige audit
van alle identificatielekken. Logs: voorstelbestaan-voor.log en
voorstelbestaan-na.log onder `.release/rahul-universal`.

CURE: aantoonbare informatieonthulling gesloten. Consolidatie: één bestaande
afwijzingspoort voor de verschillende niet-toegankelijke toestanden. Retirement:
de afzonderlijke fouttak die het bestaan onthulde is verwijderd. Geen nieuwe
infrastructuur, normwijziging of uitbreiding van bevoegdheden. Beide gerichte
bronmutaties op `4d8a61289` gevangen: een onderscheidende foutstatus laat zowel
de unit- als de echte serverassertie falen. Baseline en herstelruns groen, nul
skips; bewijs via MUTATIES.json in `../rahul-mutation-evidence-voorstelbestaan`.
Voorbereiding van deze kandidaat volgt.

### Getypeerde actie-invoer — vervolg op a7ed41db2

De vorige geïntegreerde kandidaat `a7ed41db2` is volledig lokaal VOORBEREID:
achttien broncontroles en alle geselecteerde registercontroles groen. Remote
CI en onafhankelijke releasekwalificatie blijven afzonderlijke vereisten.

Het bestaande doe-contract schrijft een object voor, maar de centrale
stuurtoets liet lijsten en losse JSON-waarden door. De nieuwe echte HTTP-proef
faalde vóór herstel (200 in plaats van 400). De bestaande vormpoort controleert
nu zowel het aangeleverde object als de geserialiseerde JSON-vorm, vóór
voorstelopslag en transport. Niet-serialiseerbare waarden geven gecontroleerd
400, geen exception of onzeker effect. Null en ontbrekende body blijven voor
compatibiliteit het bestaande lege object; geneste lijsten blijven toegestaan.
Veldschema's en zakelijke validatie blijven bij de domeineigenaar.

Na herstel: 194 gerichte tests groen, nul skips. De nieuwe proef controleert
lezing, kleine mutatie en voorstel; ongeldige invoer bereikt de HTTP-ontvanger
nul keer en levert geen goedkeuring op. Het is transportbewijs met een lokale
ontvanger, geen bewijs van alle domeincontracten. Logs: invoervorm-voor.log en
invoervorm-na.log onder `.release/rahul-universal`.
CURE: bewezen contractgat gesloten. Consolidatie: de bestaande gedeelde poort
bedient alle aanroepers; geen tweede validator of registratie toegevoegd.
Retirement: geen afzonderlijk oud pad aanwezig om verantwoord te verwijderen.
Gerichte bronmutatie op `1f0963949` gevangen: weglaten van de controle op
de geserialiseerde objectvorm laat dezelfde HTTP-assertie falen. Baseline en
herstelde bron groen, nul skips; bestaande MUTATIES-eigenaar schrijft het
bewijs naar `../rahul-mutation-evidence-invoervorm`. Voorbereiding volgt.

### Aanvaarding is geen voltooiing — vervolg op efa674493

Voorbereiding op `70a2ee47e` volledig VOORBEREID: achttien broncontroles en
alle geselecteerde registercontroles groen. Brede scope vereist CI_FULL_REQUIRED;
dit is geen mergebewijs. Main `152d98cba` (PR #834) wordt geïntegreerd.
Geen overlap in de gewijzigde stuurcode; registerconflicten herleid tot hun
eigenaars. De vier branchmutatiemetingen blijven naast die van main behouden.
De normen komen ongewijzigd uit main. Routedekking is expliciet een unie van
historische waarnemingen uit beide branches, geen nieuwe volledige suite.
Andere asynchrone domeincontracten dan HTTP 202 blijven buiten deze reparatie.
Na integratie: 237 gerichte tests groen, nul skips, inclusief Office en
contextoverdracht. Volledige voorbereiding van de mergekandidaat volgt. De canonieke schuldmeting
telt 761 (main: 759): de twee al benoemde conciërgeroutes zonder gevolgmeting
blijven expliciet open. De generator legt de reden vast; geen normverruiming.
Bronregisters zijn na de mergecommit opnieuw op een schone bronboom gemeten.

HTTP 202 werd als verwerkte handeling geteld. De echte HTTP-regressie faalt
vóór herstel op de bon (gelukt=true). RouteUitkomst onderscheidt nu aanvaarde
verwerking van voltooiing. Lusstap bewaart dit en stopt de opdracht bij een
nog lopende mutatie, zonder retry, vervolgmutatie of hergebruik van akkoord.
Bon, staving en taakbeeld gebruiken dezelfde betekenis; de bestaande stand
ONBEVESTIGD blijft leidend. Lezingen mogen andere lezingen laten doorgaan.
Een expliciete domeinfout blijft een fout, ook bij status 202.

CURE: onterechte succesclaim en onveilig vervolg na ontvangstbevestiging
hersteld. Consolidatie: taakbeeldclassificatie hergebruikt routeUitkomst in
plaats van een tweede 2xx-succesregel. Retirement: die dubbele regel verwijderd;
geen routes of domeinfuncties verwijderd. Geen nieuwe worker of statusmachine.
Duurzame opvolging van externe taken en onafhankelijke voltooiingscontrole
blijven open; een taak-ID of modelclaim promoveert niets tot effectbewijs.
Logs: `.release/rahul-universal/aanvaard-*`. Eindproef: 193 tests groen,
nul skips, inclusief de echte HTTP-keten en aanvullende grensgevallen.
Gerichte bronmutatie op `cbb00eb9b` gevangen: de oorspronkelijke 202-fout
laat dezelfde HTTP-assertie falen; baseline en herstelrun groen, nul skips.
MUTATIES.json is door de bestaande motor bijgewerkt. Bewijsmap:
`../rahul-mutation-evidence-aanvaard`. Volledige voorbereiding volgt.

### Formulieruitslagen en de CI-blokkade

Voorbereiding op `feb2697b8`: alle achttien broncontroles geslaagd. De
registerronde is gezakt: 823 tests in de batch, 802 geslaagd, 21 gefaald;
twee afzonderlijke reeksen 9/9 en 8/8. Expliciete ENOSPC, SQLite I/O-fouten
en een afgebroken testproces maken dit geen volledige validatie. Daarnaast
was LOOP-FABRIC-COVERAGE.json achterhaald door verplaatste bronverwijzingen
en de formulierpoort. Via de eigenaar geregenereerd; 27 gerichte registertests
daarna groen, nul skips. Geen herclassificatie van de mislukte volledige ronde.
Volledige herhaling vereist voldoende opslagruimte; geen bestanden van anderen
verwijderd. Logs: formulier-pr-ready.log en formulier-registerherstel.log.

Na consolidatie: 235 gerichte tests groen, nul skips, inclusief bestaande
contextbrug- en menscontextproeven. Volledige normmeting groen: omvang 211
(norm 211), ongemeten toetsen 467 (norm 467). Lus.js is 8703 bytes;
luscontext.js 3433 bytes. Performance is niet vergeleken wegens afwijkende
meetomgeving; dit is geen releasekwalificatie. Logs: contextconsolidatie-*.log.

De hermeting bevestigt 467 ongemeten toetsen (norm 467). De omvangmelding
bleek uit lus.js te komen (9280 naar 10137 bytes), niet uit taakbeeld.
Gesprekscontextvoorbereiding is daarom ondergebracht in de bestaande
luscontextmodule, gescheiden van sessiegezag. Geen nieuwe module of policy.

Basis `d50fd7db5`. De Office-uitslagroute gaf vragen en ingezonden antwoorden
van een strikt formulier nog door aan Rahul. De nieuwe serverregressie faalt
vóór herstel (200 in plaats van 403). Uitslagen dragen nu de classificatie uit
de bestaande Office-poort; de stuurtransportlaag toetst open én uitslag met
dezelfde modelprojectietoets. Geen tweede beleidsregel of extra bevoegdheid.

De echte proef doorloopt intern, vertrouwelijk, strikt en terug naar intern,
controleert anonimiteit van inzendingen en vergelijkt de handmatige uitslag
vóór en na iedere lezing. Handmatige eigenaarstoegang blijft behouden. Na
herstel 191 tests groen, nul skips; na onderstaande consolidatie 208 tests
groen, nul skips, inclusief bon en taakbeeld. Reeksen overlappen.

Remote CI op `d50fd7db5` blokkeerde op omvangnabijheid (212 bij norm 211) en
vier nieuwe toetsen zonder mutatiemeting (471 bij norm 467). De volledige
suite werd daardoor overgeslagen en is niet als mislukt gedrag geïnterpreteerd.
De actieuitkomstclassificatie is naar de bestaande bonmodule verplaatst:
routeuitkomst en actieuitkomst horen bij dezelfde bewijsverantwoordelijkheid;
taakbeeld houdt de gebruikersprojectie. De bestaande export blijft compatibel.
Taakbeeld daalt van 9248 naar 8570 bytes; bon groeit van 4388 naar 5160 bytes.
Geen nieuwe module en geen normwijziging. De vier nieuwe toetsbestanden krijgen
gerichte bronmutaties via de bestaande mutatiemotor, met baseline en herstel.

CURE: bestaande privacyomweg gesloten en omvangdruk in het gewijzigde gebied
verminderd. Consolidatie: hergebruik van Office-poort en bon; geen eigen
classificatieregister. Retirement: de classificatiefunctie is uit taakbeeld
verwijderd en blijft één keer bestaan, met behoud van de publieke interface.
Logs: `.release/rahul-universal/formulierpoort-*` en `ci-d50-*`.
Volledige kandidaat-CI, performance en onafhankelijke releasekwalificatie open.

Mutatievervolg op `9a567ed97`: vier gerichte mutanten gevangen, vier baselines
en vier herstelruns groen, nul skips. Getroffen grenzen: conciërgebereik,
strikte formulieruitslag, domeinfout als succes en onbekende tooluitvoering.
De bestaande mutatiemotor heeft de vier nieuwe testbestanden vastgelegd in
MUTATIES.json, met kandidaat-, bron-, test- en bewijsbinding. Geen handmatig
succesvinkje. De eerste ronde werd terecht niet aanvaard omdat expectedFailure
naar de testnaam verwees in plaats van naar de assertiediagnose; de herhaling
gebruikt concrete assertieberichten. Beide rondes blijven lokaal beschikbaar.
Bewijsmap van de geaccepteerde ronde: `../rahul-mutation-evidence-formulier-asserties`.
Dit toont gevoeligheid voor deze vier fouten, geen volledige mutatiedekking
of onafhankelijk beheerd security-examen.

### Office-documentinhoud passeert de bestaande modeluitgang

Basis `1a9807299`. Onderzoek naar aanvullende zakelijke documentkoppelingen
vond eerst een bestaande privacyfout: de eigenaar mocht een strikt document
handmatig openen, waarna dezelfde open-route via Rahul de inhoud doorgaf.
De echte serverproef gaf vóór herstel HTTP 200 met documentinhoud terug.

De stuurtransportlaag toetst geopende Office-documenten nu vóór teruggave aan
de modellus met de bestaande domeineigen modelpoort. De poorteigenaar vertaalt
de autoritatieve open-projectie; de classificatieregel wordt niet gekopieerd.
Ontbrekende of onbekende markering valt dicht. Modelinvoer kan de markering
niet vervangen. Geen nieuw register, nieuwe modelcall of uitbreiding van
lees- of schrijfrechten. De overwogen extra supplier-documentroutes blijven
vooralsnog gesloten.

Bewijs: 188 tests groen, nul skips, inclusief de bestaande kantoorpakketketen,
stuursuites en codegrenzen. De echte serverproef doorloopt intern, vertrouwelijk,
strikt en terug naar intern. Alleen strikt wordt geweigerd aan het stuur;
de eigenaar behoudt handmatige toegang en de documenttoestand blijft gelijk.
De unitproef controleert ontbrekende en onbekende classificaties. Een eerste
hertest wees een verkeerde verwachting in de nieuwe test aan: de bestaande
stuur-HTTP-route retourneert fouten als buitenste HTTP-status, niet als
binnenste statusveld. Die verwachting is gecorrigeerd zonder routewijziging.
Logs: `.release/rahul-universal/documentpoort-*`.

CURE: één aangetoonde ontbrekende privacycontrole hersteld. Consolidatie:
bestaande Office-uitgangspoort bepaalt het beleid, stuur bewaakt zijn eigen
modeluitgang. Retirement: geen module verwijderd; onvoorwaardelijke teruggave
van deze documentinhoud vervangen. De scope is de Office-openroute, niet een
volledige audit van alle metadata-, zoek- en documentuitgangen. Geen claim van
productiegereedheid, providerkwaliteit of duurzame artifactcontinuïteit.

Kwalificatievervolg: op `581165d0a` slagen zeventien broncontroles. Huisregels
vindt drie achterlopende afgeleide bestanden, die via de bestaande generators
zijn bijgewerkt. Op `6afd5c9a9` slagen de huisregels en de gerichte registertests.
De commerce-generator classificeerde de nieuwe naam `modelpoortVoorOpen`
abusievelijk als beschikbaarheidsfunctie. De adapter heet daarom nauwkeuriger
`toetsModelprojectie`: hij opent niets en levert geen beschikbaarheid. Het
gegenereerde bewijs verwijst daardoor weer naar de bestaande `open`-functie.
De naamheuristiek van dit register blijft een beperking, geen onafhankelijk
bewijs van werking. Volledige CI, registerkwalificatie, performance en
onafhankelijke releasebeoordeling blijven open op de uiteindelijke kandidaat.

### Vastgelegde voorstellen blijven gelijk aan de aangeboden actie

Basis `5cab1b2fe`. De goedkeuringspoort deelde haar interne body-object met de
teruggegeven voorstelweergave en gaf via `mijne()` interne rijen terug.
Een interne aanroeper kon daardoor na klaarzetten de vastgelegde actie wijzigen.
De bestaande poort retourneert nu onafhankelijke kopieën, ook van geneste
gegevens. `neem()` blijft de enige vrijgave en verbruikt het voorstel vóór
transport. Geen nieuwe goedkeuringsroute, register of bevoegdheid.

Daarnaast valideert dezelfde poort JSON vóór verdringing bij de bestaande
limiet van acht voorstellen per identiteit. Een ongeldig negende voorstel
verwijdert zo geen nog geldige menselijke keuze. De limieten blijven gelijk.

Drie regressies faalden vóór herstel. Na herstel slagen 244 gecombineerde
functionele tests, nul skips. De echte HTTP-ontvanger krijgt de oorspronkelijke
body, ondanks wijzigingen aan invoer en teruggegeven weergave; klaarzetten
geeft nul aanroepen en herbevestigen geen tweede aanroep. De unitproef bewaakt
ook wijzigingen aan pad, vervaltijd en geneste body via de overzichtsfunctie.
Ook de bestaande serverproeven voor intrekken, meerdere voorstellen en
actorisolatie slagen: 26 gerichte tests, nul skips (overlap met de 244).
Logs: `.release/rahul-universal/voorstel-vast-*`.

CURE: twee bestaande oorzaken hersteld: gedeelde veranderbare referenties en
verdringing vóór invoervalidatie. Consolidatie: de bestaande eigenaar en
JSON-kopieerfunctie blijven leidend. Retirement: geen aparte module verwijderd;
de onveilige referentieteruggave is vervangen. Geen extra modelaanroep of
infrastructuur. De poort blijft proceslokaal: duurzame hervatting en gedeelde
opslag zijn hiermee niet gebouwd. Deze proef bewijst transport en eenmalige
vrijgave, geen werkelijke documentopslag of volledige releasekwalificatie.

Kwalificatie op `8ed62f73c`: twintig experience-coverage- en codegrenstoetsen
slagen, nul skips; deltapoort tegen `cf8fc2ef9` groen. De poortmodule groeit van
7505 naar 7729 bytes, onder 10240; geen normwijziging. BEWIJS.md is gegenereerd
en EXPERIENCEWERKT.json wijzigt uitsluitend zijn bronhash. De volledige lokale
voorbereiding kon niet starten: het gedeelde slot behoort aan de nog actieve
voorbereiding van de werkboom van 28 december (PID 7545). Dat slot is niet
verwijderd. Het plan vraagt de volledige CI wegens het brede bestaande
PR-bereik. Remote CI op de nieuwe kandidaat, performance en onafhankelijke
releasekwalificatie blijven open.

### Eindmelding volgt bekende actieuitkomsten

Basis `da0c74691`. `taakbeeld.eindtekst` gaf vrije modeltekst onvoorwaardelijk
terug. Een weigering, een domeinfout binnen HTTP 200 of een voorstel dat op
menselijke bevestiging wacht, kon daardoor als afgerond worden samengevat.
De bestaande eindtekstfunctie toetst nu eerst iedere aanroep met de bestaande
uitkomstclassificatie. Open uitkomsten vervangen vrije afsluittekst door een
concrete melding van onzekerheid, vereiste bevestiging en/of mislukking.
Eerdere geslaagde acties blijven in de actielijst beschikbaar.

Iedere aanroep telt afzonderlijk: hetzelfde endpoint kan verschillende
objecten bedienen en een latere 200 bewijst geen herstel van een eerdere fout.
Er is geen nieuwe statusadministratie. Een gewone verduidelijkingsvraag zonder
domeinaanroep behoudt haar concrete vraag; een herkomstweigering blijft een
blokkade. Zonder bekende open uitkomst blijft bruikbare modeltekst behouden.
Dit is geen algemene factchecker of bewijs van iedere vrije modeluitspraak.
Bij gemengde resultaten vervangt de veilige melding de vrije samenvatting;
verdere inhoud staat nog niet als afzonderlijk geverifieerd resultaat klaar.

Bewijs: twee oorspronkelijke regressies faalden vóór herstel; een aanvullende
proef vond het wegvallen van een eerdere fout bij herhaald gebruik van hetzelfde
pad. Na herstel 241 gecombineerde functionele tests groen, nul skips. Getest:
lichte en zware lus, domeinfout in 200, onzekerheid, gedeeltelijke uitvoering,
herkomstweigering, verduidelijking en de echte servervoorstelpoort. Die laatste
maakt een voorstel met id; de eindmelding beweert geen opgeslagen document.
Twee bestaande tests zijn explicieter gemaakt: de leesfixture draagt haar echte
beleidsniveau en een leeg modelantwoord bij een voorstel meldt nu de wachtstand.
Logs: `.release/rahul-universal/eindmelding-*`.

CURE: twee aangetoonde oorzaken van misleidende afronding aangepakt (blind
vertrouwen in afsluittekst en verlies van eerdere uitkomsten per endpoint).
Consolidatie: dezelfde taakbeeldclassificatie voor korte en samengestelde lussen,
geen nieuw register of model. Retirement: de onvoorwaardelijke vroege terugkeer
van modeltekst is vervangen; geen andere code zonder bewijs verwijderd.
De module groeit van 8503 naar 9248 bytes, onder de norm van 10240. Geen extra
modelaanroep; maximaal het bestaande begrensde aantal toolpogingen wordt gewogen.
Volledige CI, performance en onafhankelijke releasekwalificatie blijven open.
De vorige lokale voorpoort eindigde op ENOSPC bij het opslaan van het rapport;
losse groene controles kwalificeren deze nieuwe kandidaat niet.

**Kwalificatievervolg eindmelding:** op `903b78ec1` slagen alle achttien
broncontroles. De registerronde rapporteert 842/843 geslaagd, nul skips; alleen
de bronhash van EXPERIENCEWERKT.json loopt achter. De bestaande generator
vernieuwt exact die ene hash, zonder dekking of bewijsstatus te wijzigen.
Daarna slagen alle zeventien experience-coverage-tests. De volledige voorpoort
is daarmee niet alsnog als groen geboekt; CI op de herstelkandidaat blijft
leidend. Logs: `eindmelding-preparation.log`, `eindmelding-experience.log` en
`eindmelding-experience-test.log` onder `.release/rahul-universal/`.

### Onzeker effect onderbreekt de volledige modellus

Basis `0283d16c1`. De HTTP-laag meldde een verloren of onleesbaar antwoord
terecht als onzeker, maar `lusstap` liet de modellus doorgaan. Daardoor kon
het model dezelfde muterende route opnieuw aanroepen binnen dezelfde batch,
of vervolgstappen uitvoeren zonder betrouwbare uitkomst van de vorige stap.
Een echte HTTP-foutproef ontving vóór herstel vier effectpogingen in plaats
van één. Ook de batch- en deeltakentoets faalden vóór herstel.

De bestaande lusstap onderbreekt nu na het vastleggen van een onzekere uitkomst
als het serverbeleid de route niet als lezen classificeert. De bestaande
lusvangst bewaart eerdere uitkomsten en toont dat broncontrole nodig is.
Ook volgende tools in dezelfde batch, latere deeltaken en synthese stoppen.
Modelinvoer en routeantwoord kunnen de route niet als lezen herclassificeren.
Onzekere lezingen blijven beschikbaar voor verdere analyse. Er is geen nieuwe
opslag, nieuwe bevoegdheid, automatische compensatie of claim van rollback.
Dit is een stop binnen één opdracht, geen duurzame deduplicatie tussen losse
opdrachten; hervatten na onafhankelijke bronverificatie blijft open werk.

Bewijs: 234 gecombineerde functionele tests groen, nul skips, daarna 13
gerichte varianten groen met een extra toets voor behoud van eerdere successen
bij een misleidende leesclaim. Deze reeksen overlappen en worden niet opgeteld.
De echte HTTP-proef gebruikt de daadwerkelijke stuurtransportlaag en een
gecontroleerde ontvanger die eerst het effect telt en daarna zijn antwoord
verliest of corrupt maakt; dit kwalificeert geen productieprovider of database.
Deltapoort tegen main groen. De voorpoort vond daarna een losse gezagsterm
en verouderde testdocumentatie; de stop gebruikt daarom de bestaande
NIVEAUS.lezen-constante en BEWIJS.md wordt door zijn generator bijgewerkt. Logs: `.release/rahul-universal/onzeker-*`.

CURE: één aangetoonde oorzaak van herhaalde effectpogingen weggenomen; bestaande
beleidseigenaar en foutopvang hergebruikt; codeverwijdering niet van toepassing.
De lusstap groeit van 8012 naar 8499 bytes en blijft onder de bestaande grens
van 10240; geen normwijziging. Volledige CI, duurzame effectdeduplicatie en
onafhankelijke releasekwalificatie blijven open.

### PR #831 en aansluiting op actuele main

Concept-PR: https://github.com/RahulRTG/nieuwe-rtg-website/pull/831.
De eigenaar vroeg om de PR en voortzetting. De bestaande branch is gepusht;
er is geen main-merge of productieactie uitgevoerd. Main `04c8dae86` wordt
via een mergecommit geïntegreerd, zonder rebase of force-push. De broncode
mergeert zonder tekstconflict; afgeleide registerconflicten zijn opgelost met
actuele main als basis en regeneratie op de gecombineerde bron. Normwaarden
uit main blijven behouden. De eerdere voorpoort op `03e626dba` kwalificeert
deze nieuwe kandidaat niet.

Na integratie: 229 gerichte tests groen, plus acht echte HTTP-conciërgeproeven
met een nieuw routejournaal. De aanroepunie van 5800 routes behoudt expliciet
historische main-waarnemingen; geen volledige nieuwe CI-meting. Herkomst en
logs: `.release/rahul-universal/pr831-*`.

CURE-beoordelingen voor deze integratie:
- Schuldreductie: geen extra reductie geclaimd; main-metingen en hun afbouw
  behouden. Extra gevolg-onbekend bij Rahul-lezen blijft expliciet meetwerk.
- Consolidatie: dezelfde bureau-eigenaar, leesprojecties, stuurbeleid en
  generators; geen tweede bron of nieuw uitvoeringssysteem.
- Codeverwijdering: niet van toepassing; geen veilig bewezen redundante
  runtimecode gevonden die voor deze integratie verwijderd moet worden.

**Kwalificatie na integratie:** de lokale voorpoort op `9f2453027` kon niet
starten doordat een aantoonbaar actieve andere RTG-voorbereiding het gedeelde
hostslot bezet hield. Oude groene voorpoorten blijven historisch. De PR heeft
geen mergeconflict en de GitHub-controles zijn gestart/in de wachtrij, nog niet
groen. Bij de diffcontrole bleek dat rechtstreeks gestarte generators bestaande
invoersporen weglieten. ROUTEBRON, MUTATIECONTRACT, MUTATIEINVENTARIS en
STILLEZING zijn daarom opnieuw met de bestaande invoerspoor-preload gegenereerd;
EXECUTION_MAP volgt die bron opnieuw. Daarna 69 gerichte registertests groen,
nul skips (`pr831-registertoets.log`). Geen bewijsmetadata opzettelijk verwijderd.
Eerstvolgende kwalificatiestap: officiële voorpoort op de nieuwe schone kandidaat
zodra het hostslot vrij is, plus volledige PR-CI. Geen merge of deployment.

### Herstel CI-voorpoort op schone bron

Op `d08ae5ff8` stopten CI, CodeQL en de desktopworkflow op dezelfde
Deltapoort: BEWIJSSCHULD.json droeg nog een vuile-bronstempel. In de remote
CI-voorbereiding slaagden de overige zeventien controles; vervolgtests waren
overgeslagen en leveren dus geen bewijs. De lokale herhaling bevestigde deze
fout en kreeg daarnaast ENOSPC bij de contracttelling in huisregels.

De bestaande bewijsschuldgenerator is opnieuw uitgevoerd op de schone commit
`d08ae5ff8`. Alleen tijd, commit en werkboomstempel veranderden; aantallen,
classificaties, historie en groeiverklaring bleven gelijk. Negen schuldtests
slagen zonder skips en de deltapoort tegen `origin/main` is groen. Geen norm
verruimd, geen schuldpost gesloten en geen runtimecode gewijzigd. CURE:
herkomstfout hersteld, bestaande generator hergebruikt, codeverwijdering niet
van toepassing. Logs: `.release/rahul-universal/pr831-d08-*`,
`pr831-schuld-hermeting.log`, `pr831-schuld-tests.log` en
`pr831-delta-herstel.log`. Volledige kwalificatie blijft open tot de
voorbereiding en vervolgchecks op de herstelkandidaat werkelijk slagen.

### Aansluiting op main na PR #829

Na push van `84378ca83` startte GitHub geen nieuwe PR-run wegens een
mergeconflict met main `cf8fc2ef9`. De update bevat negen register-/normbestanden,
geen runtime- of testcode. De aflossingsdocumentatie uit main is overgenomen.
De vijf conflicten betroffen uitsluitend vernieuwde meetstempels en de daarvan
afgeleide routebronhash. Daar zijn de bestaande Rahul-registers behouden:
zij bevatten de extra leesroute en hun invoersporen horen bij de ongewijzigde
broncode. Geen historische meting als nieuwe run aangeduid. De lokale
herstelvoorbereiding kon niet starten door het opnieuw bezette hostslot;
regressie- en registercontroles op deze integratie blijven vereist.

### Vervolg na PR: intrekking boven oude bevestigingen

Op geïntegreerde basis `bbae69aaf` bleven gastberichten na intrekking soms
zeggen dat alles geregeld was, of dat er nog werd gewerkt. Oorzaak:
`bureau/lus-regels.js: gastBericht` keek alleen naar onderdelen en niet naar
de actuele opdrachtstatus. De bestaande domeineigenaar geeft nu eerst aan dat
de opdracht is ingetrokken, zonder externe annulering te claimen. Geen wijziging
van reserveringen, mandaten of onderdeelhistorie.

Twee nieuwe regressies faalden vóór herstel (pure regel en echte Rahul-HTTP).
Daarna 230 gerichte tests groen, nul skips. De regelproef bestrijkt lege,
geplande, bevestigde en geleverde onderdelen en controleert ongewijzigde data.
Logs: `.release/rahul-universal/pr831-intrekking-voor.log` en `-na.log`.
CURE: één aangetoonde verkeerde statusclaim hersteld; dezelfde bron voor native
UI en Rahul, geen parallelle regel; geen runtimecode verwijderd omdat dat hier
geen bewezen verbetering oplevert. Overige bewijs- en kwalificatiepunten blijven
open. Externe annulering is nadrukkelijk geen gevolg van deze statusreparatie.

### Vervolg: eigen conciërgezaken vinden zonder bekend zaaknummer

Op basis van `0d0062adb` is de ontbrekende ontdekstap aangesloten. De bestaande
algemene zakenlijst geeft volledige dossiers terug en is daarom niet aan Rahul
blootgesteld. In de bestaande bureau-eigenaar projecteert `lusZaken` uitsluitend
conciërgezaken naar id, titel en actuele status. De nieuwe native leesroute
`/api/member/bureau/lus/zaken` gebruikt dezelfde sessie- en paspoort als de
andere bureauroutes en staat expliciet in het bestaande Rahul-leesbeleid.
Geen nieuwe agent, opslag of tweede register. Vijftig resultaten per pagina;
alleen een niet-negatieve veilige gehele offset is geldig. Details blijven bij
`lusLid`; mutaties en menselijke besluiten zijn niet toegevoegd.

**Bewijs:** nieuwe ontdekproeven faalden vóór de wijziging. Daarna 229 tests
in de gecombineerde reeks groen, nul skips. Een echte HTTP-proef vindt een zaak
zonder id, opent vervolgens de bestaande detailroute, controleert de exacte drie
velden, native equivalentie, lege lijst voor een ander lid, weigering zonder pas
of sessie, andere rol en ingetrokken sessie. Een kernproef met 53 conciërgezaken
en een regulier dossier controleert paginering, uitsluiting, ongeldige offsets en
ongewijzigde bron. Log: `.release/rahul-universal/concierge-ontdekking-suite.log`.
Dezelfde testcommando's hieronder blijven bruikbaar. Geen modelkwaliteit,
menselijke overdracht, productiegeschiktheid of platformbrede dekking geclaimd.

**Kwalificatievervolg:** de voorpoort kon op `4fdce1f86` starten zodra het
hostslot vrij was. Vier controles slaagden; huisregels en registers zakten op
verouderde afleidingen door de nieuwe route. Het bestaande conciërgecontract
verklaart de nieuwe route als lezen, met testherkomst en expliciet zonder
onafhankelijke menselijke review. Mutatiecontract, inventaris, semantiek,
handelingsklasse en Loop Fabric worden met hun eigen generators bijgewerkt.
Normwaarden blijven ongewijzigd.

De nieuwe HTTP-proef schrijft een echt routejournaal
(`concierge-ontdekking-routes.log`). `DEKKING.json` combineert die nieuwe
waarnemingen met een expliciet historische export van de bestaande unie
(SHA-256 van het oorspronkelijke register:
`2591026e9b61`, prefix; volledige hash en oorspronkelijke herkomst in
`.release/rahul-universal/dekking-historische-herkomst.json`). De unie telt
5707 routeparen; **geen volledige actuele suite of releasekwalificatie**.
De executionmap telt 5596 POST-routes en 188 toegestane rol-routeparen.

De bewijsschuldmeter stijgt van 763 naar 765, volledig in gevolg-onbekend
(76 naar 78). De reden staat in het bestaande register: de extra leesbereikbaarheid
heeft lokale leesproeven, maar de historische effectmeting is niet vernieuwd.
Dit is open meetwerk bij de bureau-/stuur-eigenaar, geen schulddaling en geen
reden om de norm te verlagen. De gewijzigde domeinmodules blijven onder 5 kB;
geen nieuwe infrastructuur of gekopieerde domeinregels.

### Tweede verticale doorsnede: bestaande conciërgestatus via Rahul

Opvolging op kandidaat `d3e3a5c05`: twee bestaande leesroutes zijn aangesloten
op het canonieke leesbeleid. Een bevoegd lid kan zijn eigen conciërgezaak lezen;
een uitvoerder ziet uitsluitend zijn eigen toegewezen onderdelen. De oorspronkelijke
bureau- en conciërge-eigenaars blijven verantwoordelijk voor toestand, pascontrole
en gegevensprojectie. Er is geen nieuwe opslag, agent, workflow of autorisatiebron.

De resolver herkent ook “conciërge” en “rechterhand”. De executionmap neemt nu
ook de werkelijk gebruikte beleidslijsten en leesregels in zijn bronvingerafdruk
op. Actueel bereik: 187 toegestane rol-routeparen (member 126, supplier 41,
staff 16, office 4), tegenover 185 in de eerste meting. De 5595 POST-routes zijn
ongewijzigd. Dit bewijst twee leesverbindingen, geen volledige menselijke overdracht.

**Bewijs:** 227 tests groen, nul skips, in de gecombineerde stuur-, conciërge-,
bon-, taakbeeld-, staving-, menscontext-, codegrens- en resolverreeks; daarnaast
18 executionmap-contracttests groen. De nieuwe integratietests gebruiken echte
lokale HTTP, twee leden, twee uitvoerders, een account zonder passend pasrecht
en intrekking van een sessie. Zij bewijzen dezelfde beperkte projectie als de
native route, ongewijzigde zaak na herhaald lezen, geen inzage in andere leden
of uitvoerders, herstelstatus na menselijke wijziging en verdwijnen uit de
uitvoerderslijst na native intrekking. Onbevoegde mutaties blijven geweigerd.
De nieuwe lees- en resolverproeven faalden vóór aansluiting. Geen modelprovider,
productieconfiguratie, verzending of bindende boeking is hiermee gekwalificeerd.

Reproduceerbaar:

```sh
node --test --test-concurrency=2 test/stuur*.test.js test/conciergelus*.test.js test/bon.test.js test/taakbeeld.test.js test/staving.test.js test/menscontext.test.js test/codegrens.test.js test/resolverbereik.test.js
node scripts/executionmap.js
node --test test/executionmap.test.js
```

Logs: `.release/rahul-universal/concierge-suite.log`,
`concierge-executionmap-test.log` en `concierge-resolverbereik.json`.
De officiële lokale voorpoort is geprobeerd op de schone kandidaat
`229cd0fe9885378edf0e053736781f18dd9679b2`, maar startte niet: het gedeelde
hostslot was bezet door een aantoonbaar actieve voorbereiding in een andere
werkboom. Het slot en het andere proces zijn ongemoeid gelaten. Het bestaande
`.release/pr-voorbereiding/rapport.json` hoort dus bij de vorige kandidaat en
kwalificeert deze aansluiting niet. Zie `concierge-pr-ready.log`. Het testplan
selecteert 311 unit- en 13 browserbestanden en vereist volledige CI. Na vrijgave
van het slot moet `npm run pr:ready` op de dan actuele schone commit opnieuw
worden uitgevoerd. Volledige CI, performance en productie-achtige kwalificatie
blijven vereist.
Menselijke overdracht voorbereiden, goedkeuren, verzenden en duurzaam opvolgen
blijft open werk binnen de bestaande conciërgecontracten.

### Eerste verticale doorsnede: grenzen en eerlijke uitvoeringsstatus

- Onbekende modeltools voeren niets uit. Iedere `doe` hercontroleert het actuele
  werkveld van de opdracht; een eerdere kaart blijft geen bevoegdheid.
- Het stappenbudget telt iedere toolpoging, ook in een batch en bij weigering.
  Provideruitval na eerdere stappen bewaart die uitkomsten en voorstellen;
  de aanroeper krijgt geen `null` om ongemerkt een tweede uitvoeringspad te starten.
- De bestaande bon, spoor, staving en routes delen één beoordeling van het
  routeantwoord. Een domeinfout binnen HTTP 200 is geen succes. Bij verloren,
  onleesbare of ongeldige ontvangst is het effect onzeker, niet afwezig.
  De bon bereikt nu ook de client van de bevestigingsroute.
- Resolverbereik leest de huidige router in plaats van de historische
  idempotentieproef. Resolver en executionmap leiden rollen af uit het bestaande
  beleid, inclusief office; lege/mislukte inventaris is geen groene dekking.

**Lokaal bewijs:** vóór wijziging 48 bestaande gerichte tests en 11 echte
serverproeven groen; alle vijf nieuwe grensproeven faalden op de nulbron. Na
herstel: 201 tests in de stuur-/bon-/taakbeeld-/staving-/menscontext-/codegrens-/
resolverreeks groen, nul skips. Daarin echte lokale HTTP met effect vóór een
verloren/corrupt antwoord en eenmalige bevestiging; modelgedrag wordt gestubd en
bewijst geen productiemodelkwaliteit. Executionmap: 18 contracttests groen.
Overlappende reeksen worden niet tot een platformtotaal opgeteld.

**Bereikmeting:** actuele router 5706 method-routeparen, waarvan 5595 POST;
185 volgens beleid toegestane rol-routeparen (member 125, supplier 40, staff 16,
office 4). Het huidige intentregister bevat 31 definities. Dit zijn verschillende
projecties, geen optelbare unieke capabilities of bewezen eindgebruikertaken.
`WERELDLIJST.md` komt overeen met zijn generator. Historische coverage-, herstel-
en idempotentieregisters blijven historische bewijsbronnen totdat opnieuw gemeten.
Lokale logs staan onder `.release/rahul-universal/`; zij zijn niet gepubliceerd
of remote release-evidence. Herhaalbare toetscommando's:

```sh
node --test --test-concurrency=2 test/stuur*.test.js test/bon.test.js test/taakbeeld.test.js test/staving.test.js test/menscontext.test.js test/codegrens.test.js test/resolverbereik.test.js
node scripts/executionmap.js
node --test test/executionmap.test.js
node scripts/wereldlijst.js --controle
```

### Kwalificatie en technische schuld van deze doorsnede

De eerste officiële lokale voorpoort op `8a0659df4` is **gezakt** op afgeleide
registerdrift: vier huisregelmeldingen en drie van 668 registertests. De bestaande
generators voor ARCHITECTUUR, BEWIJS, COMMERCE, STILLEZING, EXPERIENCEWERKT en
FUNCTIES zijn daarna opnieuw uitgevoerd. De uitkomst voor de daaropvolgende
exacte kandidaat staat in `.release/pr-voorbereiding/rapport.json`; een bijgewerkt
register is zelf geen vrijgavebewijs. Het plan selecteert 273 unit- en 13
browsertestbestanden en vereist volledige CI buiten de lokale voorpoort.

De keuring op de nulbron en de gewijzigde code telt in beide gevallen 118
groepen gelijknamige functies en één harde omvangoverschrijding (server.js).
Omvangwaarschuwingen nemen toe van 169 naar 170: `stuur/lus.js` meet 10137 bytes,
onder de bestaande grens van 10240. Dit is een open onderhoudspunt bij de
eigenaar van de stuurlus, geen gemeten schulddaling. De nieuwe budget- en
onderbrekingsafhandeling zijn getest; een eventuele afsplitsing van de bestaande
lus vraagt eigen equivalentiebewijs en mag geen tweede orkestratiemotor worden.
De gedeelde route-uitkomst vervangt verschillende succescriteria; er is geen
nieuwe service, database, modelprovider of bevoegdheidslijst toegevoegd.
Volledige taaklatency, kosten, providerkwaliteit en productieherstel zijn nog
niet gemeten. De schijfruimtebeperking tijdens registergeneratie is verholpen door
uitsluitend de eigen tijdelijke baseline-worktree te verwijderen; nulmeting,
code en testlogs zijn behouden.

### Resterende scope en noodzakelijke bewijsstappen

| Fase | Stand en eerstvolgende concrete stap |
|---|---|
| 0 Discovery | Gedeeltelijk: kerninstructies, world-registers, stuur, Experience en bronprojecties onderzocht. Volledige app-/branche-/rolinventaris met afzonderlijke ontdek/lezen/voorbereiden/uitvoeren/verifiëren/herstellen-assen ontbreekt nog. |
| 1–2 Integratie en cognitie | Eerste P0-doorsnede hierboven getest. Bestaande specialisten nog niet allemaal via Rahul geïntegreerd; typed contractdekking, selectie-evaluatie en onafhankelijke postcondities per capability staan open. |
| 3–4 Vier werelden en branches | Alle scenario's uit de directive blijven vereist. Geen nieuwe naam of bestaande route wordt daarmee automatisch als operationele expertise geteld. |
| 5 Durable, memory, observer | Open: stuurgoedkeuring gebruikt nu een proceslokale Map. Geen bewezen herstart-/apparaatcontinuïteit, duurzaam checkpoint of volledige intrekkings-/verwijderingsketen voor Rahul. Eerst aansluiting op bestaande opslageigenaars onderzoeken. |
| 6 Cross-world en human handoff | Open: doelgebonden projecties, toestemming per gegevensoverdracht, bevoegde menselijke acceptatie, gedeeltelijke voltooiing en geverifieerde recovery end-to-end bewijzen. |
| 7 Evaluatie, consolidatie, prestaties | Bestaande meetinstrumenten hergebruiken. Geen volledig actueel latency-/kosten-/taakvoltooiingsbaseline of onafhankelijke vergelijking. Gaps en consolidatiekandidaten in bestaande kwaliteitsketen opnemen. |
| 8 Hardening en release | Open: volledige CI, PostgreSQL/Redis, passkey-/auth-keten, browser/PWA, adversarial matrix en hardwarevergelijkbare performancegate nog niet voor deze kandidaat bewezen. Geen productiegereedheid. |

De twaalf aanvullingen blijven onderdeel van deze scope. Prioriteit na de
veiligheidsdoorsnede: Universal Reach, bestaande menselijke conciërgeoverdracht,
metacognitieve selectie/controle, multimodale continuïteit en taakbenchmarks.
`routes/webbrowser.js` is een RTG-sitebrowser, geen universele externe browser.
Spraakondertiteling en providerroutering zijn bouwstenen, geen bewijs dat al deze
vermogens aangesloten zijn. Geen live externe boekingen, berichten of
providerwijzigingen om een demonstratie groen te maken.


## RTG ONE: codebrede domeingrens — 30 december 2026

Vervolgopdracht van de eigenaar: "Maar doe het nu de gehele code breed".
De 35 impliciete infrastructurele/doorgeefnamen zijn voor alle 244 geregistreerde
routecontexten vervangen door expliciete toekenningen in hetzelfde `GRENZEN.json`.
Effectief bereik: 10.485 naar 2.874 naamtoekenningen; 7.612 verdwenen en één
bestaande publicatie (`techniek.isolatie`) expliciet toegevoegd. De bestaande
statische scanner leverde 825 infrastructuurtoekenningen; de echte opstart vond
43 aanvullende bestaande afhankelijkheden. De bredere HTTP-proef vond daarnaast
SSO-db-toegang bij de logincontrole op Werk OS-lidmaatschappen; die is expliciet
behouden. Geen tweede register of nieuwe engine.

De gezamenlijke proxy verhindert automatische rechtentoename door schrijven en
ontsnapping via wortelreflectie, prototype of symbolen; een onbekende context
stopt bij opbouw. Late binding blijft. De algemene grens verspreidt de duurdere
resultaatkopie van de drie referenties niet. Een toegewezen service kan nog breed
zijn: 50 contexten hebben algemene opslagtoegang en 35 accountstoegang.
Die resterende bereiken krijgen eigen NORM-ratels, naast totale toekenningen.
Geen bestaande norm is versoepeld. De volledige vijftien hervormingen blijven open
voor zover niet afzonderlijk uitgevoerd en gekwalificeerd; dit is geen releaseclaim.

CURE: debtReduction is het kleinere expliciete bereik; consolidation is één
bestaande runtimegrens en één contractregister; retirement is verwijdering van
de globale INTERFACE/DOORGEEF-lijsten en zelftoegekende schrijfrechten.
Elke dimensie blijft afzonderlijk beoordeeld. De eerste HTTP-/grensronde telt
47 geslaagde toetsen, nul overgeslagen (`.release/rtg-one/breed-http-2.log`).
De eerdere kandidaat e3f7f8d31 was lokaal VOORBEREID, maar dat bewijs geldt niet
voor deze uitbreiding. Bredere regressie, nieuwe tegenproeven en voorbereiding
moeten op de uitgebreide kandidaat opnieuw worden uitgevoerd.

Validatie van de verbreding: de eerste selectie van 304 bestanden gaf 2.350
geslaagde toetsen, 13 fouten en 2 overslagen. Twee fouten kwamen door de toen nog
ontbrekende SSO-db-toekenning; vijf door ontbrekende PG/Redis en zes door ontbrekend
Rust-buildbewijs. De SSO-toekenning is hersteld, de Rust-motor is met `--locked`
gebouwd en aan ongewijzigde bron plus binary gebonden, en tijdelijke eigen
PG/Redis-instances zijn gestart met de vereiste SCRAM-login. Daarna slagen:

- 138 gerichte herproeven voor SSO, domeingrens, NORM-basis en echte Rust-motor
  (`.release/rtg-one/breed-herstelproef.log`), zonder overslagen.
- Alle zeven geselecteerde PG-bestanden: 15 toetsen zonder overslagen tegen echte
  infrastructuur (`.release/rtg-one/breed-pg-scram.log`).
- 44 aansluitende grens-, contextspoor- en referentieproeven, inclusief blokkade
  van inventarisatiemeldstand in productie (`.release/rtg-one/breed-grens-final.log`).
- Acht echte Chromium-proeven (`.release/rtg-one/breed-browser.log`), zonder overslagen.
- De drie nieuwe meterijkingen herkennen hun eigen fout; opnieuw impliciete db-
  en accountstoegang toevoegen laat de grensproef aantoonbaar zakken
  (`breed-meterijk.log`, `breed-mutatie.log`).

Deze aantallen overlappen en worden niet opgeteld tot een platformscore. De
lokale voorbereiding wordt opnieuw aan de uiteindelijke commit gebonden; alleen
haar actuele rapport en volledige CI mogen over die kandidaat oordelen. De
brede vijf garanties en alle 114 apps zijn hiermee niet volledig gekwalificeerd.
Nieuwe grens-/NORM-registerwijzigingen overlappen met onder meer PR #840, #839,
#836, #835 en #821. Samenvoegen moet hun expliciete rechten behouden én opnieuw
kwalificeren; nooit de oude globale interface terugzetten om een conflict te lossen.

Kandidaat 35afbb3be passeerde alle 18 bronpoorten. De registerronde vond vier
bevindingen in drie afleidingen: CAPABILITEIT en SEMANTIEK telden de twee verwijderde
globale lijsten nog mee; STILLEZING had oud bronbereik en een verschoven catch-adres.
De bestaande producenten hebben uitsluitend die afleidingen opnieuw berekend;
ratels en toleranties zijn niet versoepeld. De 27 gerichte registertoetsen slagen
zonder overslagen (`.release/rtg-one/breed-register-herstel.log`). De opvolgende
kandidaat moet de volledige lokale voorbereiding opnieuw doorlopen.

Vervolgopdracht: volledige integratie. Kandidaat b49ffb1e4 passeerde alle 19
lokale voorbereidingsstappen. Remote CI 52760174241 stopte vervolgens op
`toetsenNietGemeten`: 284 tegenover de ongewijzigde norm 282. De twee nieuwe
testbestanden ontbraken in het bestaande mutatieregister. De bestaande motor
heeft beide nu daadwerkelijk beproefd: routecontract zakt op een omgekeerde
voorwaarde in zijn bron, codearchitect-dossier op een gewijzigde conjunctie in
de bestaande Code Architect. De oorspronkelijke bron is hersteld; alle 14
gedragstoetsen slagen zonder skips en de volledige `scripts/norm.js` slaagt.
Logs: `.release/rtg-one/integratie-{mutatie,tests,norm}.log`. MUTATIES en BEWIJS
zijn via hun bestaande producenten bijgewerkt; geen norm of uitzondering is
veranderd. Deze foutproeven bewijzen gevoeligheid, geen volledige isolatie.

De gezamenlijke Schermen/Widgets/Agents/CURE-tak bevat deze architectuurbranch
nog niet. Haar bestaande productinterface RTG One is een ander onderwerp.
Bij de aansluiting moeten de nieuwe `stuur.edgeEap`-toekenning en CURE
`verify-candidate` behouden blijven naast de expliciete domeingrens en
`dossier`. De gewijzigde registers moeten uit de gezamenlijke bron worden
afgeleid; geldige rechten mogen niet verdwijnen om een ratel groen te maken.
Samenvoeging, volledige CI, prestaties en de vijf domeingaranties blijven open
tot bewijs op die gezamenlijke kandidaat beschikbaar is.

De voorbereiding op ca8ddcff5 passeerde alle 18 broncontroles en 842 van 843
registertoetsen. De Slotsuite-onderbrekingsproef vond een race in de bestaande
procesbewaking: een groepsleider kan tussen de proceslijst en zijn starttijdlezing
verdwijnen. Een losse herproef slaagde, maar een deterministische tegenproef
reproduceerde de fout op ongewijzigde procescode. De gezamenlijke hoofdopdracht
had hiervoor al een strengere reparatie in commit 5197d2a5ab9a19411908bd89f5b7fd1acc0e7f91.
Die bestaande bron en tegenproeven zijn ongewijzigd overgenomen; de afzonderlijk
gemaakte variant is vervangen. `voorbereidingsproces` herleest bij ontbrekende
starttijd de groep; uitsluitend bevestigde afwezigheid van ALLE levende leden
mag die onzekerheid opheffen. Een overlevend kind, afwijkende starttijd,
ontbrekende geregistreerde identiteit, onleesbare lijst en nog aanwezige
onleesbare leider blijven blokkeren zonder signaal en met behoud van registratie.
Alle 29 proces-/hostslottoetsen en de oorspronkelijke Slotsuite-onderbrekingsproef
slagen op deze overgenomen bron (`integratie-procesrace-canoniek.log` en
`integratie-onderbreking-canoniek.log`). De eigen tussenronde op 885fc14b6 is
bewust onderbroken vóór vervanging; zij geldt niet als geslaagd. De rode ronde
blijft bewaard; volledige voorbereiding en CI moeten de geconsolideerde reparatie
opnieuw beoordelen. CURE: schuldreductie is deze gereproduceerde race;
consolidatie gebruikt de bestaande reparatie van de hoofdopdracht; retirement
vervangt uitsluitend de dubbele reparatie, geen functionaliteit of bewijseis.

De volledige voorbereiding op 46fb21e22 bevestigde alle 18 broncontroles en
842 van 843 registertoetsen, inclusief de herstelde Slotsuite-onderbreking.
De enige resterende afwijking was de bronhash in EXPERIENCEWERKT na de wijziging
aan de procescode. Het bestaande Experience-script leidt die opnieuw af;
status, dekking en appkwalificatie worden daardoor niet opgewaardeerd. De
opvolgende kandidaat vereist opnieuw volledige voorbereiding en CI.

## RTG ONE: architectuurdossier en expliciete routerhandelingen — 30 december 2026

Eigenaarsopdracht: bouw de volledige RTG ONE-schets met alle vijftien hervormingen
en de verdieping voor gegevensgezag, beschikbaarheid, uitvoering, herstel en
bewijs. De bindende scope en eindcriteria staan bij de bestaande architectuur
in `MODULAIR.md`; niets uit de opdracht vervalt door deze eerste migratie.
Basis: `d9e6f5fad582528487fcd3cd3886b9fb62059756`, branch `codex/rtg-one`.

Code Architect heeft een alleen-lezend dossier over bestaande context, impact,
mutatiecontracten, schermrelaties en verklaard schermeigenaarschap. Graad,
versheid, tegenspraken en onbekenden blijven afzonderlijk. De bronprojectie
verleent geen uitvoeringsrechten, toetsreductie of vrijgave.

Klok, Vertaler en Boeken ontvangen bij de bestaande routebedrading uitsluitend
hun benoemde functies. De algemene interface en interne extra functies gaan
niet meer mee. Late binding, eigenaarbinding, fouten, beloften, auth en de
bewakernaam/arity voor de bestaande routermetingen blijven behouden. De
routecontractprojectie kopieert gewone resultaten en sluit service/getter/buffer-
uitgangen en de app-chain af. Zij is geen sandbox en bewijst geen volledig
gegevensgezag of startupgereedheid. Bedrijfslogica en opslag blijven
bij de bestaande domeinbronnen; handeling- en resultaatcontracten voor overige
routers blijven open migratiewerk. De latere codebrede wortelgrens staat hierboven.

De eerste voorcontrole meldt CONFLICT en onvoldoende impactcontext. Dat blijft
zichtbaar: #827 raakt de CLI, #841 MODULAIR, en meerdere PR's raken deze
afbouwregistratie en DOCUMENTENKAART. De CLI-toevoeging `verify-candidate` van
#827 moet bij integratie behouden blijven naast `dossier`. De runtimebestanden
van deze stap overlappen niet met de opgehaalde open-PR-bestandslijsten. De
snapshot is tijdgebonden; vóór integratie opnieuw vergelijken. Geen bron-PR
overnemen of sluiten en geen gevolgtrekking dat een ontbrekend routejournaal
volledige impactdekking oplevert.

CURE afzonderlijk: **schuldreductie** begrenst de ontvangen handelingen bij
drie routers; **consolidatie** gebruikt bestaande domeindoorkijken, bronnen en
Code Architect zonder nieuw register; **retirement** verwijdert uitsluitend
de brede contextdoorgifte op deze drie plekken, geen gegevens, herstelroute of
productfunctionaliteit. Betekenisbrede consolidatie en algemene codeverwijdering
zijn nog niet bewezen. De platformbrede nulmeting, verdere runtime-/datagrenzen,
geijkte aanvullende ratels en alle app-/ketenkwalificaties blijven open.

De vijf aanvullende acceptatiecriteria van de eigenaar staan met hun grenzen
in MODULAIR. De gepaarde referentieproef dekt negen routes, foutgevallen,
save-effecten, twee gebruikers en wijziging van teruggegeven opslagobjecten.
De lokale routermeting (Node 26.15.1, 60 x 100 aanroepen) geeft p50 voor/na
0,02375/0,04708 ms en p95 van de batchgemiddelden 0,02568/0,05304 ms.
Dit is meetbare overhead, dus **geen prestatieregressie is niet bewezen**.
CURE krijgt de herhaalbare proeven; platformbrede migratie blijft geblokkeerd
op ontbrekende garanties, volledige impact en kandidaatkwalificatie.

Gerichte validatie op de werkboom: **93 tests geslaagd, 0 gefaald, 0
overgeslagen**, Node 26.15.1, tien testbestanden. De twee geïsoleerde sabotages
(brede kern teruggeven; resultaatkopie weglaten) veroorzaken elk twee verwachte
assertiefouten. De eerdere introspectiesabotage ving verlies van de auth-naam.
Ook acht bestaande Chromium-proeven slagen zonder skips: Boeken lezen en
heropenen, Design System op 390/820/1440 en RTL, Klok met wekker/timer/SSE en Vertaler met invoer, reiszinnen en lokaal bewaren.
De 79 broncontroles van `scripts/check.js` slagen; de melding van verlopen
APPWERKT-bewijzen blijft staan. Browserbewijs: `browser.log` en `vertaler-browser.log`.
Logs staan lokaal onder `.release/rtg-one/`: `regression-final.log`,
`reference.log`, `mutation-copy.log`, `mutation-broad.log` en `guard-red.log`.
Documentenkaart, referentietoetsen en de afgeleide documentafdrukken breiden de
oorspronkelijke lokale preflightscope uit; de eerste voorcontrole geldt niet
als toestemming of groen bewijs voor die uitbreiding. De scope wordt opnieuw
in de bestaande voorcontrole opgenomen. De eerste kandidaatvoorbereiding op `b5c939fa9` ving een zichzelf overslaande
prestatieproef. Die proef draait nu standaard; er is geen norm verruimd. De
voorbereiding is vóór verdere bronwijziging gecontroleerd onderbroken; dit
onderbroken resultaat telt niet als kwalificatie. De nieuwe kandidaat moet
de volledige voorbereiding opnieuw doorlopen; ontbrekende garanties blijven open.
De herhaling op `4ec8f8c15` haalde alle achttien bronstappen. De registerronde
vond drie concrete afwijkingen: CAPABILITEIT telde de nieuwe module nog niet,
EXPERIENCEWERKT droeg de oude bronhash, en de losse Node-binary miste een eigen
npm. De bestaande producenten hebben alleen twee moduleaantallen en de
bronhash bijgewerkt; Experience blijft NOT_TESTED met nul bewezen onderdelen.
De lokale runtime is vervangen door de officiële Node 26.15.1-distributie
met npm 11.21.3, gecontroleerd tegen de gepubliceerde checksum. De volgende
voorbereiding moet deze correcties op de nieuwe kandidaat bevestigen.
Concept-PR: https://github.com/RahulRTG/nieuwe-rtg-website/pull/847. Lokale proeven zijn geen remote CI, onafhankelijke review of
releasekwalificatie. Er is geen merge- of productie-uitrol uitgevoerd.


## Oude architectuurafspraken inhoudelijk afgebouwd — 11 december 2026

De officiële keuring op `b11bba585` meet **169** omvangwaarschuwingen,
**één** harde overschrijding en **118** groepen gelijknamige functies.
De route-interface telt **1317** namen, waarvan **193** gedeeld, maximaal
44 per bestand en nul ongebruikte imports. Daarmee zijn de scherpste
meetdoelen uit de achttien oude architectuurafspraken gehaald: omvang 169,
dubbeling 121, breedte 1418 en gedeelde namen 194. Alle **272** oorspronkelijke
vervaldata blijven staan; er is geen uitstel of normverruiming toegepast.

Codebewijzen, communicatie, Salon en reisdossiers bieden per afnemer alleen
de benodigde handelingen. Lezen, menselijke besluitvorming, codeonderhoud,
prijs-/invoerbeleid en uitvoerende mutaties hebben afzonderlijke eigenaren.
De projecties lezen via gerichte functies van de bestaande opslageigenaar.
Het aantal opslagtoegangen blijft **474**, waarvan **198** schrijvend;
de require-graaf telt nul onverklaarde randen. De 21 bronregisters zijn
op deze schone commit opnieuw opgebouwd.

De volledige officiële PostgreSQL/Redis-lijst slaagt op `cf322483b`:
**229/229** tests in alle **70** bestanden, zonder skips. De daaropvolgende
begrenzing van leesfuncties slaagt voor **118** gerichte tests en **12**
vergelijkingen van onderzoeksuitkomsten, inclusief vervanging van de actuele
brondata en controle op onbedoelde mutatie. De eerdere gerichte reeksen zijn
in hun afzonderlijke bewijslogs vastgelegd; overlappende reeksen worden niet
opgeteld tot een platformtotaal.

Dit sluit de meetdoelen van de oude afspraken. De bestaande omvangsband,
hoofdmodule-overschrijding en overige geregistreerde verbeterpunten blijven
zichtbaar. Verplichte remote controles, onafhankelijk productiebeleid en
beoordeelde rollback blijven afzonderlijke voorwaarden voor main/live.



## Projecties, machtigingen, documentinhoud en code-uitgifte — 11 december 2026

Bron `a4cccff5d` meet **250** omvangwaarschuwingen en één harde overschrijding.
De route-interface blijft 1319 namen, 204 gedeeld. Fiscale projectie,
manifestmachtigingen, concernhistorie, Office-inhoud, SMTP-protocol,
terugvalbeleid, waardeposities en code-uitgifte hebben eigen verantwoordelijkheden.
De machtigingslezer geeft voor 271 vergelijkingsgevallen dezelfde uitkomst.
De invoer-/historie-/fiscaliteitsreeks slaagt met 80 tests; de waarde- en
credentialreeks met 85. De document-/mail-/stadreeks slaagt voor 96 van 97;
de enige fout was het oude bronpad in de SNI-controle. Die controle volgt nu
de daadwerkelijke TLS-eigenaar en slaagt voor alle vijf SNI-proeven.

Alle 21 registergeneratoren en 152 registercontroles slagen. De gerichte
mutatiemeting bewijst dat de nieuwe Magnaat-hersteltest een ontbrekende
opslagbevestiging vangt; het bronbestand is na de tegenproef hersteld.
De volledige officiële PostgreSQL/Redis-ronde op de eerdere gepubliceerde
bron `4c10dd43e` slaagt op Node 26: 229/229 tests in alle 70 bestanden, zonder
skips. Dat bewijs gaat vooraf aan deze laatste acht afsplitsingen.
De vier verlopen omvang-/koppelingsafspraken blijven open; de oorspronkelijke
272 vervaldata en productievoorwaarden zijn ongewijzigd.

## Beperkte zorg- en reislezers, geldinstellingen en duurzaam herstel — 11 december 2026

Bron `9a6545667` meet **258** omvangwaarschuwingen en één harde overschrijding.
De route-interface telt **1319** namen, waarvan **204** gedeeld, maximaal 44
per bestand en geen ongebruikte imports. Zorg en thuis zijn per rol begrensd;
reisoverzichten krijgen alleen lezers en geldinstellingen hebben één eigenaar.
De gerichte reeksen slagen: 126 zorg-/thuisproeven, 65 reisproeven en 52 proeven
voor geldinstellingen. Festivaltijd, concernvrijgave en verkeersbeelden hebben
eigen modules; alle 121 bijbehorende proeven slagen.

De volledige databaseronde op `cdf68460c` faalde in twee van 70 bestanden.
Deze run draaide op Node 24, maar beide fouten zijn daarna ook op Node 26
vastgesteld. Accountwissing gebruikte indirect nog de oude orderingang;
de beperkte ledeningang herstelt dit, met 11/11 controles op positie en echte
PostgreSQL-accountwissing. Magnaat-replay bevestigt nu ook projectieherstel.
De gerichte tegenproef faalt vóór die wijziging en slaagt erna zonder tweede
lening; 26 economiecontroles en acht opeenvolgende workerproeven zijn groen.
Een nieuwe volledige PostgreSQL/Redis-kwalificatie blijft nodig.

Alle 21 registergeneratoren slagen op `9a6545667`. De vier verlopen afspraken
voor omvang 237/220/169 en gedeelde namen 194 blijven open. Geen vervaldatum,
vrijgavevoorwaarde of norm is verruimd.


## Transactieinterfaces, opslaglezers en ondertiteltransport — 11 december 2026

Bron `964e92199` houdt de omvangmeting op **261** waarschuwingen en één harde
overschrijding. De route-interface daalt naar **1320** namen, waarvan **211**
gedeeld. Leden- en zaakroutes krijgen eigen bevroren opslaginterfaces: de zaak
kan geen ledenhistorie ophalen en het lid geen algemene orderlijst van een
zaak. Ook doorgegeven voertuig- en PDA-contexten dragen deze beperkte poort.
Het partnerwerkblad ontvangt expliciet zijn orderlezer, niet de hele kern.
Alle **116** gerichte transactie-, boekings-, bezorg-, keuken- en grensproeven
slagen na herstel van die indirecte verbinding.

Onderhoudstoegang en fiscale shiftprojecties ontvangen alleen de benodigde
lezers. De databasegrens blijft **474** lezende en **198** schrijvende modules;
de eerdere tussenmeting van 476 is hersteld zonder normverruiming.
Het ondertitelanker verwijst naar de daadwerkelijke mediaprojectie. Een extra
HTTP-proef toont dat echte cue-lijsten vanuit zowel Theater als Clips in de
Media OS aankomen. De gecombineerde media-, onderhouds- en fiscale reeks
slaagt met **65/65** tests. Alle 21 registergeneratoren slagen op `964e92199`.
Dit is geen volledige productiekwalificatie; de vier verlopen afspraken voor
omvang 237/220/169 en gedeelde namen 194 blijven open.


## Beperkte lezers en eigenaren van beleid en projecties — 11 december 2026

Bron `a81d84ad6` meet officieel **261 omvangwaarschuwingen**, één harde
omvangoverschrijding en 118 naamgroepen. De omvangafspraak van 261 is gehaald.
De route-interface telt **1329** namen en **216** gedeelde namen, maximaal 44
per bestand, zonder ongebruikte kernimports. De ratels volgen die verbeterde
metingen. Alle 272 oorspronkelijke vervaldata blijven ongewijzigd.

Web, service en werelduitleg ontvangen uitsluitend hun benoemde mogelijkheden.
De AI-controlelezing van service krijgt alleen handelingen, geen opslagrijen.
Geld- en sociale uitleg kunnen lezen zonder beleid of relaties te bevestigen.
De Life-check-in gebruikt de beperkte veiligheidslezer; een oude bewaakte
verwijzing die deze bron stil oversloeg is hersteld en met een echte wacht en
check-in beproefd. De modulevolgorde blijft behouden, ook bij later opgebouwde
diensten en bibliotheken.

Beleids- en machtigingscatalogi, privacyvragen, invoervalidatie, fiscale
shiftbeelden, onderhoudstoegang, incidentbeelden, arcadevalidatie,
kantooroverzichten, mediastukken en kalenderindeling hebben eigen modules.
Geen vrijgavevoorwaarde, vraag, belastingregel of autorisatie is verwijderd.
De spellenscanner benoemt de nieuwe arcadevalidator expliciet als helper.
Het incidentbeeld wordt opgebouwd voordat de beschermstand het gebruikt.
De compressiecontrole volgt de nieuwe eigenaar van de bestaande JSON-wrapper.

De volledige officiële PostgreSQL/Redis-ronde slaagt op `66d85f369`:
**229/229 tests in alle 70 bestanden**, zonder skips, op tijdelijke databases
en Redis. Dit kwalificeert de bron tot en met de werelduitleginterfaces en gaat
vooraf aan de laatste beleid- en projectieafsplitsingen. De latere reeksen
slagen afzonderlijk: 121 beleidstoetsen, 30 Life-/grensproeven, 99 operationele
proeven, 67 kantoor-/media-/webproeven en twaalf kalenderproeven. De eerdere
invoerreeks had één Life-fout, die met de genoemde hercontrole is opgelost;
de reeksen overlappen en zijn geen opgetelde platformkwalificatie.

Alle 21 bronregistergeneratoren slagen op `a81d84ad6`. De volledige latere
kandidaat vraagt nog haar eigen eindkwalificatie. De resterende omvangdoelen
237, 220 en 169 en de gedeelde-kernnorm 194 zijn nog niet gehaald. Deze stand
is voortgang in een open PR, geen gereedmelding voor main of productie.

## Atomische accountsynchronisatie en kleinere domeineigenaren — 11 december 2026

Bron `5cd164f01` sluit een crashvenster in de legacy-accountspiegel: de
accountwijziging en PostgreSQL-notificatie worden samen gecommit. Een worker
kan daardoor niet meer tussen opslag en melding verdwijnen terwijl een andere
worker de oude sessie blijft toelaten. Drie echte PostgreSQL-tegenproeven falen
op de eerdere bron en slagen na herstel. De volledige officiële ronde op deze
bron slaagt: **229/229 tests in alle 70 bestanden**, zonder skips, met eigen
tijdelijke PostgreSQL-databases en Redis. Dit bewijs is aan die bron gebonden.

De volgende drie bronstappen (`cde464224`, `464856d85`, `4dd7eddd2`) geven
planning, inhoudelijke catalogi, meetbeelden, kalenderparsing en mediatransport
eigen modules. De complete verplaatste functiebronnen en catalogusexports
blijven gelijk. De gerichte reeksen slagen: 57 planning-/domeintoetsen, tien
PostgreSQL-accounttoetsen, 83 beleidscontroles en 99 meet-/transporttoetsen.
De eerste planningreeks vond een ontbrekende tijdzone-import; die is hersteld
en de vier betrokken agenttoetsen slagen opnieuw. Deze reeksen overlappen en
zijn geen opgetelde platformkwalificatie.

Bron `6216df346` beperkt sociale toegang per afnemer; 159 gerichte en 129
consumenttoetsen slagen. Bron `b3a871298` beperkt onderwijs- en bibliotheekroutes
tot hun eigen handelingen. Een lesmaker kan catalogi lezen maar geen app
installeren; bijles kan het leerpaspoort lezen maar geen onderwijsbewijs
schrijven. De latere opbouw van bibliotheken blijft ondersteund. Alle 74
onderwijs-/grensproeven en twaalf aanvullende bibliotheekproeven slagen.

De officiële keuring op `b3a871298` meet **287 omvangwaarschuwingen**, één harde
overschrijding en 118 naamgroepen. De omvanggrens van 287 is gehaald. De
route-interface meet **1331** namen, **232** gedeelde namen, maximaal 44 per
bestand en nul ongebruikte kernimports. Alle 272 oorspronkelijke vervaldata
blijven ongewijzigd. Vier verlopen omvangafspraken en twee koppelingsafspraken
blijven open. Deze voortgang is geen productievrijgave. De latere bronstappen
vragen nog een volledige kwalificatie van de afgeronde kandidaat.




## Werktoegang, opslaggrens en cataloguseigenaren — 11 december 2026

Bron `093390c11` geeft sollicitanten, werkgevers, kantoor en vier vacaturelezers
ieder een begrensde, bevroren werkinterface. De privacyprojectie voor
sollicitaties blijft een interne verbinding. De gedeelde kernnamen dalen naar
**247**; breedte blijft **1360**, breedste bestand 44, ongebruikte kernimports
nul. De werkproeven slagen met **72/72** en de aanvullende toegangsproeven
met **19/19**. Deze reeksen worden niet als onafhankelijke platformscores opgeteld.

Bron `be49a5bdf` scheidt sessiecontext van sessieverificatie, de atomische
personeels-lidkoppeling van credentialuitgifte, het dossierbeleid van
bestands-/handtekeningcontrole en providerkeuze van betaaltransport.
Veertien volledige functiebronnen blijven bytegelijk. De eerste ronde vond
een ontbrekende simulatievlag in de terugbetaalverbinding; na herstel slagen
**105/105** security-, personeels- en betaalcontroles. De releasecontrole
vraagt voortaan de echte geëxporteerde lijst met verplichte controles op;
`deploymentRollback` blijft verplicht. Geen productievoorwaarde vervalt.

Bron `46075f0d9` herstelt de opslaggrens van zes eerder verplaatste
opstartdiensten: de datalaag geeft iedere afnemer uitsluitend zijn eigen
collectiehandeling of toestand. De actuele verzoekstaat wordt laat gelezen,
en de bestaande commitweg blijft behouden. Rechtstreekse opslagtoegangen
blijven **474**, waarvan **198** schrijvend. De opstart-, aanwezigheid-, push-,
web-, seed- en clustercontroles slagen met **104/104**. De controle op een
vervangen verzoekstaat bewijst dat de toegang geen oude collectie vasthoudt.
De dependencyverklaringen volgen de nieuwe provider- en parser-eigenaren;
onverklaarde relaties blijven nul.

Bron `c06586de6` verdeelt acht omvangrijke catalogi over hun inhoudelijke
onderwerpen: schoolvakken en leerjaren, landgebonden oprichtingsdata en
app-gidsonderwerpen. Alle **23 volledige exports**, inclusief sleutel- en
arrayvolgorde, blijven exact gelijk. Negentien app-gidsconstructors delen één
gegevensvorm. De onderwijs- en rechtsvormcontroles slagen met **30/30**.
De verse officiële keuring op de daaropvolgende bron meet **307**
omvangwaarschuwingen, één harde overschrijding en 118 naamgroepen; routedekking
blijft **5550/5550**. De omvang- en koppelingsratels worden alleen aangescherpt.

De volledige databaseronde op `601be4e18` had **69 van 70** bestanden groen;
één fixture strandde op een gelijktijdige demo-eigenaarswijziging. Bron
`3660cace3` gebruikt uitsluitend voor die demo-login het bestaande begrensde
herhaalpad. De gerichte PostgreSQL-contractproef plus de negatieve
inlogherhaalcontroles slagen met **8/8**. Die gerichte proef vervangt geen
volledige databasekwalificatie. Het mislukte volledige bewijs blijft bewaard.
Alle 272 oorspronkelijke vervalvermeldingen blijven staan. Er zijn nog zeven
verlopen omvang- en koppelingsafspraken; main en productie zijn niet vrijgegeven.


## Begrensde veiligheid en mobiliteit, expliciete opstarteigenaren — 11 december 2026

Bronnen `ffb495fd7` en `4b6642b0f` geven veiligheid en mobiliteit bevroren
interfaces per afnemer. Opslag, klok, id-generatie en interne mobiliteitshulp
blijven bij de eigenaar. De algemene serveropslag kan niet meer worden
overschreven door het mobiliteitscontextobject. De privacy-, alarm-,
bewaartermijn- en late meldingsverbindingen blijven expliciet aangesloten.
De officiële grensmeting daalt van **1451 naar 1360** namen en van **255 naar
251** gedeelde namen; het breedste routebestand blijft 44 en ongebruikte
kernimports blijven nul. De verlopen breedtegrens van 1418 is daarmee gehaald.

De volledige officiële PostgreSQL/Redis-ronde slaagt op `4b6642b0f`:
**225/225 tests in alle 70 testbestanden**, zonder skips, in eigen tijdelijke
testdatabases. Veiligheidsproeven slagen met **78/78**. De eerste
mobiliteitsronde had twaalf verouderde fixtures naast 143 geslaagde toetsen;
na aansluiting op de begrensde interfaces slagen alle twaalf afzonderlijk.
De oorspronkelijke mislukte ronde blijft bewaard als negatieve waarneming.

Bron `82b6b5dcb` geeft operationele endpoints en webcompositie tien eigen
opstartmodules met expliciete invoer. De late backupverbinding blijft een
functie; de clustersleutel blijft beschikbaar voor de kern. De hoofdmodule
daalt van 124598 naar 102769 bytes en blijft dus een harde overschrijding.
**78/78** gerichte regressietoetsen slagen na herstel van de ontbrekende
clustersleutel. Bron `c1d364d72` scheidt providerkeuze, gebeurtenisenveloppen,
bezorgtijdberekening en boardingpassinterpretatie; **79/79** toetsen slagen,
inclusief clusterpromotie, demotie, races en autorisatie. De seed-toestemming
verhuist in `7b7809baf` naar de demopersoneeleigenaar en verdwijnt voor de
hoofdmodule; **5/5** demo-/productiehashcontroles slagen.

Bron `210ab9150` scheidt installatieclassificatie, de bedrijfstoelatingscatalogus
en privacycontrole op gebeurtenisidentiteiten. **57/57** toetsen slagen.
De verse officiële keuring meet **319** omvangwaarschuwingen, **één** harde
overschrijding, **118** naamgroepen, nul ongebruikte kernmodules, nul stuk en
één scheef. De waargenomen routedekking blijft **5550/5550**. De ratels worden
uitsluitend aangescherpt naar de gemeten waarden. De volledige databaseproef
van `4b6642b0f` kwalificeert de latere wijzigingen niet automatisch.

Alle 272 oorspronkelijke vervalvermeldingen blijven ongewijzigd. De vijf
omvangafspraken en twee koppelingsafspraken blijven open. Dit is voortgang,
geen volledige architectuuraflossing of productievrijgave. De afzonderlijke,
deels overlappende testreeksen worden niet tot één platformscore opgeteld.


## Betekenisafbouw en bronkwalificatie — 11 december 2026

Bronnen `6e9af2239` en `bca389faa` verduidelijken veertig domeinoperaties in
39 modules. De publieke API-sleutels blijven gelijk; alleen de interne
binding noemt voortaan de concrete handeling. Alle veertig volledige
syntaxvergelijkingen slagen. **471/471** gedragstoetsen over veertig
bestanden slagen op `6e9af2239`. De beknoptere naam `inspecteerHerstel` en de
schoolconsolidatie zijn daarna met **59/59** bestaande toetsen gecontroleerd.
De officiële keuring op `bca389faa` meet **118** naamgroepen (was 158),
**326** omvangwaarschuwingen en **één** harde overschrijding. De ratel voor
naamgroepen is aangescherpt naar 118; de andere normen blijven gelijk.

De zes schoolreeksen gebruiken één eigenaar voor cryptografisch trekken,
kiezen en schudden op een kopie. Hun opgavegeneratoren zijn verder bytegelijk.
Dit verwijdert zes kopieën van hetzelfde algoritme zonder vragen, antwoord-
controles of lesdoelen te schrappen. Het basisbestand daalt van 9300 naar
9109 bytes; dit verlaagt de officiële omvangtelling niet.

De volledige PostgreSQL/Redis-ronde slaagt op broncommit `70a6b08d8`:
**alle 70 testbestanden**, in eigen tijdelijke testdatabases. De eerste ronde
vond een ontbrekende verbinding tussen accountwissing en de nieuwe
bezorginterface; `vergeten/positie` gebruikt nu `modebezorgLid.mbVergeet`.
De gerichte privacycontroles (14 en 7) bevestigen wissing en behoud van
andermans gegevens. De genoemde volledige databaseproef gaat vooraf aan de
bovenstaande naamwijzigingen en schoolconsolidatie en kwalificeert die latere
broncommit dus niet automatisch. De app-menucontrole slaagt op `70a6b08d8`
met elf proeven, waaronder de census van alle app-pagina's.

De bronregisters volgen hun werkelijke eigenaren. Het soevereiniteitsinstrument
leest de ledenpoort nu in `opzet/lid-auth.js`; de isolatienorm blijft één.
Het nieuwe demo-inloghulpmiddel is door de bestaande mutatiemotor beproefd:
een veranderde retry-uitkomst laat zijn toets zakken. Alleen de specifieke
401 wegens een gelijktijdige demo-bootstrap mag opnieuw worden geprobeerd.
Verkeerde credentials, intrekking en andere fouten worden direct doorgegeven.

Geen deadline is verlengd. De resterende omvang- en koppelingsafspraken
blijven open; deze tussenstand is geen volledige architectuuraflossing of
productievrijgave. De afzonderlijke testreeksen overlappen en worden niet
opgeteld tot een platformscore.

| Module | Oude binding | Eigen betekenis |
|---|---|---|
| `server/kern/aanmeldingen/abonnementscontext.js` | `prijsVoor` | `abonnementsPrijsVoor` — Berekent een pasaanbod met het btw-profiel van het eigen account. |
| `server/kern/aanmeldingen/abonnementsherstel.js` | `inspecteer` | `inspecteerHerstel` — Beoordeelt de nieuwe automatische 31-dagenafspraak en haar herstelvoorwaarden. |
| `server/kern/aanmeldingen/abonnementssettlement.js` | `factuur` | `gekoppeldeTermijnfactuur` — Verifieert de unieke factuur tegen account, contract, termijn, valuta en ontvangen bedrag. |
| `server/kern/afdelingen/boardroom/index.js` | `kamers` | `boardroomKamers` — Leest de afdelingskamers met hun missie, KPI en open taken. |
| `server/kern/antivirus/index.js` | `verwerk` | `scanEnRegistreer` — Scant bijlagebytes op bedreigingen en legt het scanresultaat vast. |
| `server/kern/atelierweb.js` | `etalage` | `ontwerpEtalage` — Toont de gepubliceerde Atelier-ontwerpen met thema en bloktelling. |
| `server/kern/beveiliging.js` | `functieLijst` | `beveiligingsFuncties` — Leest de ingestelde beveiligingsfuncties van een zaak. |
| `server/kern/boerderij.js` | `ensure` | `verzekerBoerderijstaat` — Initialiseert en herstelt de collecties van een boerderij. |
| `server/kern/borden.js` | `zichtbaar` | `bordenVoorMedewerker` — Filtert werkborden volgens medewerkerlidmaatschap en managerbevoegdheid. |
| `server/kern/borden.js` | `kaartZet` | `verplaatsBordkaart` — Verplaatst een bestaande werkkaart naar een lijst en bewaart de nieuwe volgorde. |
| `server/kern/clips-kantoor.js` | `officeLijst` | `clipMeldingenVoorKantoor` — Leest de recente clipmeldingen en de totale clipvoorraad. |
| `server/kern/comm/collega.js` | `ongelezen` | `ongelezenCollegaberichten` — Leest de ongelezen berichten van een collega binnen dezelfde zaak. |
| `server/kern/comm/wie.js` | `vanZaak` | `zaakGespreksidentiteit` — Leidt zaak- en medewerkeridentiteiten af uit een bevoegd verzoek. |
| `server/kern/command/journaal.js` | `maakJournaal` | `maakCommandJournaal` — Bouwt het Command-auditjournaal met opslag, ketenhash en teller. |
| `server/kern/command/object.js` | `feiten` | `objectFeiten` — Maakt een compact feitenbeeld van een object zonder kluisvelden te onthullen. |
| `server/kern/command/toegang.js` | `maakToegang` | `maakCommandToegang` — Bouwt de tijdelijke Command-rechten met vierogencontrole. |
| `server/kern/commercie/voornemen/plan.js` | `totaal` | `planBedragCenten` — Telt de centbedragen van de stappen in een commercieel voornemen. |
| `server/kern/directpay/bevestigd.js` | `vastleggen` | `boekDirectpayOntvangst` — Registreert een bevestigde Directpay-ontvangst en de bijbehorende melding. |
| `server/kern/doelen.js` | `doelMaak` | `maakPersoonlijkDoel` — Maakt een persoonlijk doel met reden, nulmeting, streefwaarde en deadline. |
| `server/kern/flits.js` | `opschonen` | `schoonFlitsmeldingen` — Verwijdert verlopen flitsmeldingen en begrenst de actieve voorraad. |
| `server/kern/frictie/index.js` | `routeer` | `routeerFrictiegevallen` — Verdeelt frictiegevallen volgens autonomieklasse, vierogenregel en rondebudget. |
| `server/kern/gast/plekcode.js` | `geefUit` | `geefPlekcodeUit` — Geeft een zaakgebonden tafel- of kamercode uit met de bestaande vernieuwingsregels. |
| `server/kern/gemeente/burgerzaken.js` | `afspraakMaak` | `maakBurgerzakenAfspraak` — Reserveert een gemeentelijk balieproduct binnen datum-, slot- en capaciteitsgrenzen. |
| `server/kern/horeca/correctie.js` | `corrigeer` | `corrigeerRekeningregel` — Corrigeert een horecarekeningregel met de vereiste grond en reden. |
| `server/kern/horeca/rahul-register.js` | `register` | `horecaHandelingen` — Leest het vaste register van uitvoerbare Rahul-horecahandelingen. |
| `server/kern/horeca/werklijst.js` | `werklijst` | `horecaWerklijst` — Bouwt de horecawerklijst op basis van modus, klok en actuele taken. |
| `server/kern/horeca/wijk.js` | `vanMij` | `draagtTafel` — Bepaalt welke medewerker een tafel draagt, met voorrang voor uitleen. |
| `server/kern/isolatie/ontsluiting.js` | `openbaar` | `ontsluitingsBeeld` — Voegt ontbrekende voorwaarden en wachttijd toe aan een ontsluitingsverzoek. |
| `server/kern/journaalbestand.js` | `standaard` | `openStandaardJournaal` — Opent het journaal in de standaard datamap en registreert de geopende bron. |
| `server/kern/ledenbalie-pseudoniem.js` | `stadVan` | `onboardingWoonplaats` — Leest de woonplaats uit het eigen onboardingprofiel. |
| `server/kern/lesmaker.js` | `doeMee` | `neemDeelAanLes` — Meldt een leerling met een unieke naam aan bij een bestaande klascode. |
| `server/kern/livinglab/apparatuurgebruik.js` | `uitgifte` | `verwerkApparaatuitgifte` — Registreert uitlenen en terugbrengen van labapparatuur met audit. |
| `server/kern/livinglab/mensen.js` | `rolZet` | `zetOnderzoeksrol` — Wijzigt een deelnemersrol binnen een onderzoek zonder tekenbevoegdheid te verlenen. |
| `server/kern/livinglab/meting.js` | `venster` | `meetvensterVoorDeelnemer` — Leest het toegestane meetvenster en eigen metingen binnen een onderzoeksprotocol. |
| `server/kern/mall/lijsten.js` | `voegToe` | `voegAanbodAanLijstToe` — Voegt bestaand Mall-aanbod eenmalig toe aan een eigen begrensde lijst. |
| `server/kern/markt.js` | `zetStatus` | `zetAdvertentiestatus` — Wijzigt de verkoopstatus van een eigen marktplaatsadvertentie. |
| `server/kern/mediaos/zaakwereld.js` | `merkVan` | `zaakMerkenVoorMaker` — Koppelt de toegestane zaken van een mediamaker aan hun huisstijl. |
| `server/kern/pay/tegoed-uitgifte.js` | `metCode` | `metEenmaligeTegoedcode` — Toont de uitgegeven tegoedcode uitsluitend bij de eerste succesvolle uitgifte. |
| `server/kern/podium/kanaal.js` | `kanaalMaak` | `maakPodiumkanaal` — Opent een uniek podiumkanaal binnen de zendbevoegdheid van de gekozen zone. |
| `server/kern/reisgezelschap-groep.js` | `wisVoorLid` | `wisReisgezelschapVoorLid` — Laat instemmings- en opgavedomeinen het reisgezelschap van een lid wissen. |



## Onderscheid tussen domeinbetekenissen — 11 december 2026

Broncommit `a4c0ff58a` geeft 27 functies in 26 modules een naam die hun eigen
betekenis draagt. Dit zijn verschillende operaties met toevallig dezelfde
naam, geen aanleiding om hun verschillende bevoegdheden of opslag te delen.
Bijvoorbeeld merkmanifestcontrole is geen auditcontrole, en een fiscale bron
is geen communicatiebron. Publieke propertynamen blijven via expliciete
aliassen gelijk; bestaande aanroepers houden hetzelfde contract.

De volledige syntaxboom is voor en na elke wijziging vergeleken, met alleen
de genoemde binding en de equivalente shorthand/aliasvorm uitgezonderd.
Alle 27 vergelijkingen slagen; **306/306** gedragstoetsen over 27 bestanden
slagen eveneens. De verse officiële meting daalt van **181 naar 158** groepen
met een conflicterende functienaam: vier van de hernoemingen halen hun grotere
groep nog niet onder de meldgrens. Dit is geen bewijs dat alle resterende
namen of logische dubbelingen zijn afgebouwd. Omvang blijft 326 plus een harde
overschrijding. De ratel is alleen aangescherpt; geen vervaldatum is veranderd.

| Module | Oude binding | Eigen betekenis |
|---|---|---|
| `server/kern/aanmeldingen/abonnementsdiensten.js` | `organisatie` | `organisatieMagDienst` — Toets of een organisatiecontract deze dienst toelaat; geen organisatieobject of vlootbeeld. |
| `server/kern/afdelingen/kameradvies.js` | `regelAdvies` | `kamerKnelpuntAdvies` — Advies uit open kamertaken en KPI-signalen; geen vakadvies of rampenbesluit. |
| `server/kern/tenant/merkkern.js` | `verifieer` | `verifieerMerkmanifest` — HMAC-controle van een tenantmerkmanifest; geen auditketen of transactiepoort. |
| `server/kern/koppelvlak.js` | `staatVan` | `koppelvlakBevestiging` — Stand van gelezen bronvelden en bevestigde specificatie; geen levenslijn of avondplan. |
| `server/kern/klok.js` | `seintje` | `meldKloksignaal` — SSE- en pushmelding van een wekker; geen bank- of betaalmelding. |
| `server/kern/bank/rekeningen.js` | `detail` | `rekeningDetail` — Geautoriseerd rekeningbeeld op IBAN en codenaam; geen product- of boekingsdetail. |
| `server/kern/comm/deelnemer.js` | `concept` | `bewaarGespreksconcept` — Bewaart een gesprekconcept na deelnemerstoets; geen generatief bericht of OV-plan. |
| `server/kern/isolatie/herkomst.js` | `keurIn` | `keurHerkomstwoorden` — Controleert herkomstklassen en effectnamen; geen activering van een beschermstand. |
| `server/kern/samen-toegang.js` | `gebruik` | `verbruikSamencode` — Verhoogt gebruik van een Samen-bearer; geen bestandquotum of pin-intentie. |
| `server/kern/bewijsvlak/v3-transaction.js` | `snapshot` | `transactieGezondheidsbeeld` — Bevroren leesbeeld van schrijfgezondheid en open incidenten; geen fabric- of bronkopie. |
| `server/kern/festival/toegang.js` | `aanwezig` | `telFestivalAanwezigen` — Telt de laatste in/uit-scan per pas, dag en telplek; geen clipstatus of plaatswaarneming. |
| `server/kern/webdomein-html.js` | `pagina` | `paginaBlokken` — Kiest gepubliceerde siteblokken op slug; geen code-inventaris of objectpagina. |
| `server/kern/fiscaal/bronnen/index.js` | `maakBronnen` | `maakFiscaleBronnen` — Bouwt de fiscale regelbronadapters en hun signalen; geen communicatiemiddelen of gezondheidsbronnen. |
| `server/kern/command/beleid.js` | `geschiedenis` | `beleidsregelGeschiedenis` — Versies van een Command-beleidsregel; geen contracttijdlijn of fiscale jaargang. |
| `server/kern/tenant/merkkern.js` | `grondslag` | `merkOndertekenbasis` — Canonieke velden voor de merkhandtekening; geen simulatiegrondslag of bestuursbevoegdheid. |
| `server/kern/command/toezicht.js` | `claims` | `toezichtClaims` — Collectie van toezichtclaims; geen commerciele claim of horecapasbewijs. |
| `server/kern/magnaat-leven/contract.js` | `termijn` | `openVolgendeContracttermijn` — Opent de volgende synthetische klantopdracht en meldt haar deadline; geen termijnberekening. |
| `server/kern/commercie/contract/verplichting.js` | `verlooptBinnen` | `verplichtingenBinnenTermijn` — Actieve verplichtingen die binnen de periode eindigen; geen payroll-dekking of Concern-contracten. |
| `server/kern/mall/aanvraag-acties.js` | `controle` | `controleerAanvraagHandeling` — Toetst aanvraagversie en beschikbare actorhandeling; geen abonnementstoets of voorkeurvraag. |
| `server/kern/payroll/contracten.js` | `opDatum` | `arbeidscontractOpDatum` — Zoekt de geldige versie van een personeelscontract; geen regelpakket of Concern-tijdlijn. |
| `server/kern/fiscaal/regelbron.js` | `tariefOp` | `brontariefOpDatum` — Tarief uit de geldende fiscale bron op datum; geen kostprijs- of jaargangbedrag. |
| `server/kern/fiscaal/tarief.js` | `tariefVan` | `zaakBtwTarief` — Btw-tabelwaarde voor het land en de categorie van een zaak; geen mobiliteitsprijs of regelsom. |
| `server/kern/loop-fabric/constitution.js` | `manifest` | `constitutionManifest` — Geeft de constitutionele fabricregels en verboden capabilities; geen merk- of toestelpakket. |
| `server/kern/stadsweefsel/tijdreeksen.js` | `zoneVan` | `stadszoneVanGebied` — Zoekt de bestuurlijke zone in het gebiedspad; geen tijdzone of bewegingszone. |
| `server/kern/rtgone-idem.js` | `vingerafdruk` | `oneAanvraagVingerafdruk` — Canonieke verzoekinhoud zonder idem-sleutel; geen betaal- of pintombstone-hash. |
| `server/kern/vonk/selectie.js` | `pastBij` | `voldoetAanMatchwensen` — Toetst geslacht, leeftijd en afstand aan persoonlijke matchwensen; geen handelsbod of reisoptie. |
| `server/kern/tijdzone.js` | `moment` | `lokaalTijdstip` — Zet kalenderdatum en lokale minuten om naar een exact tijdstip; geen sociaal moment of subsidiefase. |


## Eventdiensten en het coachgeheugen — 11 december 2026

Broncommit `3e437cf01` maakt het keukencoachgeheugen prive per eventdienst.
De zaakrouter ontvangt een gebonden beurt in plaats van een procesbrede Map.
Lezen en bewaren horen bij dezelfde zaak en broninhoud; een afnemer krijgt een
kopie van het advies, geen muteerbare cachewaarde. Hoogstens 256 zaakvakken
blijven bewaard. Interne planningshelpers staan niet meer op de gedeelde kern;
de allergenenalternatieven zijn alleen-lezen brondata.

De eerste rode regressie toonde een concreet defect: na het verhogen van een
bestelregel van 1 naar 3 bleef de coach twee porties adviseren waar vier nodig
waren. De sleutel woog de inhoud van de bon niet mee. De eigenaar betrekt nu
ook boninhoud, kaart, spoed, stations, bezetting, overschot, taal, modelstand en
wachttijd. Dat houdt gewijzigd werk uit een oud antwoord. Modelvrij werken en
provideruitval blijven de bestaande regeluitkomst gebruiken.

De definitieve selectie slaagt **68/68** (negen bestanden), inclusief echte
serverroutes, oude en nieuwe cachegevallen, instantiescheiding, begrenzing,
kopiegedrag, AI-uit en cateringherkomst. Twee fixtures met de oude vlakke
injectie zijn naar de nieuwe interface omgezet; hun eisen zijn behouden.
De kernbreedte daalt **1459 -> 1451**, gedeeld blijft 255, breedste bestand 44
en ongebruikte kernimports nul. Omvang blijft 326 plus een harde overschrijding,
naamdubbelingen blijven 181. De twaalf verlopen afspraken blijven open.


## Gastdiensten per afnemer — 11 december 2026

Broncommit `3def30018` haalt reserveringen/ledenbeleving, modebezorging,
directe betalingen en paspoorttoegang uit de vlakke gedeelde kern. Elke
routeafnemer krijgt een eigen bevroren interface met uitsluitend zijn bestaande
handelingen. Toestemmen als lid, uitvoeren als zaak en incidentbeoordeling door
kantoor zijn afzonderlijke ingangen. De levensloop krijgt alleen datum/jaar;
de puntenplafondkoppeling kan geen punten besteden. De paspoortniveaus worden
als bevroren kopie gelezen, zodat een afnemer de bronklassen niet kan wijzigen.
De bestaande autorisatie in routes en domeinfuncties blijft verplicht.

De selector voor eigen, aanwezige bronvelden is gedeeld met de eerder gebouwde
handelsinterfaces. Ontbrekende of geerfde bevoegdheden weigeren de opbouw.
De bestaande late reserveringskoppeling blijft optioneel waar de aanroeper dat
al toestond. Er zijn geen routes verwijderd of rechten toegevoegd.

Validatie: **134/134** integratietoetsen (18 bestanden) en **24/24** gerichte
grens-/levenslijntoetsen slagen. Daarbij horen paspoorttoestemming en intrekken,
incidenten, koerierscodes, reserveringen, punten, directe betalingen en hun
saveherstel. De verse grensmeting daalt van **1504 naar 1459** namen en van
**258 naar 255** gedeelde namen; breedste bestand blijft 44 en ongebruikte
kernimports blijven nul. Beide ratels zijn aangescherpt. De omvangmeting blijft
326 bandmodules en een harde overschrijding; naamdubbelingen blijven 181.
De twaalf verlopen architectuurafspraken blijven open en geen termijn is
verlengd. Dit is geen main- of productievrijgave.

## Toegangsmigraties en pogingenteller — 11 december 2026

De gereedheid van Salon-, Samen-, boarding-, WerkOS- en partnermigraties heeft
één eigenaar in opzet/toegangsmigraties.js. Een tegenproef op de vorige bron
liet zien dat een falende WerkOS-migratie de gezamenlijke opslagKlaar-lezer
nog true kon laten teruggeven: de drie eerdere vlaggen waren al gezet.
De poort opent nu pas na alle vijf commits, en PostgreSQL ook pas na de
voorGereed-callback en de afgeronde opslagstart. Een nieuwe lokale migratie
sluit de poort eerst opnieuw; elke asynchrone lokale commit wordt geweigerd.
De 33 migratieproeven slagen, inclusief fouten in elk van de vijf stappen,
thenables, een vertraagde laatste commit en mislukte PostgreSQL-start.
Dit is een bewijs van de gereedheidslezer, geen aangetoonde publieke omzeiling.

De inlogpogingenteller bezit zijn telling, vijfminutenslot en waarschuwing
voor een ontbrekende bron. Alarmbezorging blijft bij de beveiligingslaag.
De weerbaarheidsproeven gebruiken nu die echte teller in plaats van een
nabootsing met een afwijkende slotduur. Teller en onderhoud slagen 18/18;
de echte serverronde met opstarten, credentialmigraties, noodrem, werkdeur,
tweede factor en exportcontract slaagt 36/36. Het taalbewijs slaagt 27/27.
Deze afzonderlijke, deels overlappende ronden zijn geen platformkwalificatie.

server/server.js daalt van 131,102 naar 124,755 bytes, maar blijft boven de
harde grens. De officiële telling blijft 326 bandmodules, 181 dubbelingen,
één harde overschrijding en één scheve bevinding; er zijn nul onaangeroepen
kernmodules. Er wordt dus geen aflossingspunt geclaimd voor alleen deze snede.
Alle twaalf verlopen afspraken blijven open. GitHub bevestigt dat de taak
met statische controles en PostgreSQL bij normverval stopt voordat PostgreSQL
draait; de vervaldata en productiepoorten worden niet aangepast.

## Magnaat en handelsgrenzen — 11 december 2026

Magnaat Wereld is van 56.716 naar 9.296 bytes teruggebracht op inhoudelijke
grenzen: catalogus en broninventaris, dagelijkse dossiers, taaktoelating,
uitvoering, leesbeelden, partnertraining, vaste actorcontexten en menselijk
voorstelbeheer. De 18+-poort blijft centraal. Alle 66 gerichte wereld-, route-,
partner- en lobbyproeven slagen. De grondwetmeter telt dezelfde drie bestaande
budgetafwijkingen; de testhalmeter volgt ook submappen en heeft een tegenproef.
De 18 meetinstrumentproeven slagen. Presentielast en taaldekking zijn naar de
meetlaag verplaatst, met behoud van hun exports en 17 geslaagde school/taalproeven.

Retail, autoverkoop en beveiligingsteams krijgen een bevroren interface per
afnemer. Een lid krijgt geen leveranciersbeheer, een dealer geen ondertekening
namens een lid en geen route krijgt de interne plaats- of leveringskoppeling.
De bestaande rechten en bedrijfstoetsen blijven leidend. De echte serverproeven
slagen 93/93; de domeingrens-, charter-, isolatie- en productiepoortproeven 35/35.
Vijf gelijknamige functies zijn inhoudelijk onderscheiden zonder hun publieke
API of logica te wijzigen; de syntaxis is daarvoor volledig vergeleken en de
betrokken gedragsronde slaagt 63/63. Contracturen en tariefbewaking staan apart
van personeelsplanning; die vervolgmeting slaagt 35/35.

De nieuwe bronmeting telt 326 modules in de waarschuwingsband, 181
naamdubbelingen, één harde omvangoverschrijding (`server/server.js`) en één
scheve bevinding. Er zijn geen onaangeroepen kernmodules. De routezichtbare
kernbreedte is 1.504; 258 namen worden nog gedeeld en de breedste router raakt
44 namen. Dit is voortgang, geen volledige architectuurafbouw of vrijgave.
Geen vervaldatum of norm is verruimd. De meetronden overlappen en worden niet
opgeteld tot een platformbrede testclaim.

## Concern en toegangscontrole — 11 december 2026

Concern houdt zijn interne opslagcontext binnen het domein. De concernroutes,
werkruimte en het leerhuis krijgen afzonderlijke bevroren interfaces met exact
hun bestaande bevoegdheden. Planning leest twee bronfuncties; de bestaande
enkelvoudige dienstverbandbruggen houden hun eigen toelating. De twee nieuwe
grensproeven waren rood vóór deze wijziging. Alle 96 betrokken proeven slagen.

Identiteitsregistratie en de ledenpoort zijn gescheiden van platformdiensten;
de onderneming, onboardinghaken en rechtsvormregister hebben een eigen opbouw.
De eerste identiteitsronde slaagt 114/114. Aanvullende tegenproeven bewezen dat
een verzoek tijdens het wachten op een bezitsbewijs zijn sessie, pas of
boardroomtoegang kon verliezen en toch doorgaan. De poort hercontroleert nu
vóór bijwerkingen en uitvoering, ook wanneer dezelfde sessie in-place wijzigt.
De vervolgmeting met de ondernemingsopbouw slaagt 94/94.

Magnaat Codecontrole heeft aparte leesbeelden, beheer en statische proeven.
De bestaande rechtenpoort en trainingsgrens blijven leidend. Een afgewezen
samengestelde wijziging veranderde soms toch de bestaande override; twee
eerst rode proeven bewijzen dat validatie nu vóór de daadwerkelijke mutatie
afloopt. De dekkingsmeter controleert zowel de aangesloten deelmodule als de
uitgegeven zelftest. Ontbrekende aansluiting, export of functie levert geen
spelbrugbewijs op. Met de lokaal uit bron gebouwde Rust-motor slagen 47/47
Magnaat- en scannerproeven, inclusief native/JavaScript-pariteit.

De officiële keuring op e6b4dd236 meet omvang 327 en duplicatie 186
ongewijzigd, te groot 5 -> 2 en scheef 7 -> 4. Kernbreedte daalt
1627 -> 1562 en gedeelde namen 260 -> 258. Daarmee is ook de verlopen
scheefstandafspraak met doel 5 gehaald. Deze 65 breedtepunten en twee gedeelde
punten zijn nog niet aan afzonderlijke historische tranches toegewezen.
Geen vervaldatum is veranderd. De volledige normvervalcontrole en alle
releasepoorten blijven verplicht; deze voortgang is geen productievrijgave.

## Domeingrenzen en accountveiligheid — 11 december 2026

De Rechterhand bezit zijn zeventig dossierfuncties achter één bevroren
interface. Ze overschrijven geen losse kernnamen meer; de verzoeklogger
blijft aantoonbaar intact. De ledenroutes krijgen de dossierinterface,
andere routegroepen krijgen haar niet. Huis, Reiswacht, levenslijn en
geldprojecties lezen hun bestaande bronnen via de expliciete domeinnaam.

Accountaanmaak, herstelkanalen en wachtwoordonderhoud zijn gescheiden.
Een hash-upgrade vervangt alleen de exact gelezen oude hash. De login leest
na cryptografie de actuele accountstand: een tussentijdse wachtwoordwijziging
of deactivering kan geen nieuwe sessie meer opleveren. Encryptiefalen bij
nalatenschap schrijft nooit klaartekst; ook de titel van een bestaande wens
blijft bij zo'n fout intact. Deze foutpaden zijn vóór de reparatie rood gezien.

De fiscale omzetprojectie is los van personeelskosten en rapportpresentatie.
Salon/wereld en Métier hebben eigen opbouwmodules; de Mecenaat-bron krijgt
uitsluitend een leesfunctie. Rekenregels, toestemming en mountvolgorde zijn
behouden. De officiële meting: omvang 328 -> 327, te groot 8 -> 5, scheef
10 -> 7, kernbreedte 1695 -> 1627 en breedste routebestand 71 -> 44.
Duplicatie 186 en gedeelde kernnamen 260 zijn ongewijzigd.

Toetsbewijs: 115 accountgevallen zijn afgedekt na herstel van één verouderde
documentverwijzing (herkansing 27/27). De loginregressieronde slaagt 36/36,
de fiscale ronde 91/91, de Rechterhand- en sociale ronde 119/119, de
dossiergrens 3/3 en de aanvullende domeinaansluitingen 65/65. Een geïsoleerde
checkout levert via de officiële mutatiemotor een groene nulproef, de juiste
rode dossierassertie en een groene herproef. Gerichte geheugenmutaties laten
ook de telefoonpoort- en dubbele-omzetproeven zakken.

De 68 breedtepunten en dit ene omvangpunt zijn nog niet als historische
aflossing toegewezen. De vijf eerdere HDI-omvangpunten blijven eveneens
onverdeeld. Geen vervaldatum is veranderd. Zeventien verlopen afspraken
blijven open; main en productie wachten op de volledige afbouw en kwalificatie.


## HDI-omvangtranche inhoudelijk afgelost — 11 december 2026

De zeven omvangdragers uit PR #173 zijn teruggevonden op de oorspronkelijke
merge-basis. Vijf hadden nog geen eigen grens en zijn nu verdeeld: de
Foundation-schakelaars, zichtrechten van de levensgraaf, meldcode-opening,
geldbeleidkoppeling en linkcapabilitykoppeling. Consent-register en RTG iD
hadden hun inhoudelijke scheidingen al. Alle zeven staan onder 9400 bytes;
geen commentaar of productfunctie is geschrapt om het getal te halen.

De catalogus behoudt alle velden en volgorde. Van 166 betrokken proeven
slaagden er meteen 165; één brontoets las nog de oude locatie. Die volgt nu
de aangesloten linkmodule en eist dat haar aanroep aanwezig is. De gerichte
herkansing slaagt 26/26. De aanvullende consent- en RTG iD-ronde slaagt 52/52.
De graafbouwer behoudt de knoopfabriek; alleen de kringprojectie woont in
zicht.js. Daardoor blijft de bron van GRAAFAS ongewijzigd. De 49 graafas- en
bureauproeven slagen. De bestaande bureauproef zakt met een geheugenmutatie
die de bescherming van besloten knopen verwijdert. De werkboom is daarbij niet gemuteerd.

De officiële keuring meet omvang 333 -> 328, duplicatie 186 en acht te grote
bestanden. Kernbreedte 1695 en gedeelde namen 260 blijven ongewijzigd.
De oude tranche 261 -> 268 krijgt uitsluitend de zeven nog onverdeelde
punten 340 -> 333: twee eerdere commerciële/tokenpunten en vijf App Store-
punten. Het vaste eindanker is de nieuwe overgang 333 -> 328; die vijf
nieuwe punten blijven ongebruikt. Eerder toegekende punten tellen niet mee.
Geen vervaldatum of norm is verruimd. De zeventien overige verlopen
architectuurafspraken blijven open, net als de integrale releasekwalificatie.


## App Store-domeingrenzen — 11 december 2026

De openbare versieprojectie, persoonsgebonden uitgeversidentiteit, leesbeelden
voor kantoor en uitgever, het gesloten contextveldcontract en de rangorde
hebben elk hun eigen module. De publicatiepoort, functiescheiding, eenmalige
contextoverdracht, persoonlijke toestemming en 18+-poort blijven bij hun
bestaande eigenaar. Drie gelijke codenaamzoekers delen één implementatie;
rechten en toelating blijven bij Genootschap en Métier.

Twee tegenproeven zakten vóór hun reparatie. De contextbrug nam de geërfde
veldnaam constructor aan en maakte een overdracht; zij weigert nu ook
constructor, toString en __proto__. De Arena maakte bij een leeg scorebord
opslag aan; rangorde en mijn stand lezen nu zonder een scorepot te maken.
Een echte toegestane score wordt nog steeds bewaard.

De bestaande brede ronde slaagt 197/197. Na de twee reparaties slagen alle
twintig context- en Arenaproeven op Node 26.15.0. De officiële keuring meet
omvang 338 -> 333, acht te grote modules en duplicatie 186 ongewijzigd.
De asynchrone codenaamkopieën vallen buiten die duplicatiemeter; daarvoor
wordt geen numeriek krediet geclaimd. Geen meetregel of termijn is verruimd.
De vijf omvangpunten blijven voorlopig ongebruikt voor historische tranches.
De achttien verlopen afspraken en de integrale releasekwalificatie staan open.
Automatische merge van PR #747 is uitgeschakeld conform het eigenaarsbesluit:
eerst alle architectuurschuld afbouwen, daarna main.


## Historische aflossingsbewijzen blijven geldig na verdere verbetering — 11 december 2026

Twee bestaande aflossingen verwezen naar `huidige meter`: omvang 343 -> 340 en
dubbeling 190 -> 187. De afzonderlijke vervolgdaling naar 338 en 186 maakte
die exacte verwijzingen ongeldig. Beide bewijzen wijzen nu naar het vaste
meetanker van die vervolgdaling. Hun oorspronkelijke datum blijft bewaard;
de herbevestiging verandert geen afgeloste omvang en kent geen nieuw krediet toe.

Alle 32 normbasis- en normvervaltests slagen. Geen normwaarde of vervaldatum
is gewijzigd. De achttien overige verlopen architectuurafspraken blijven open;
deze reparatie verklaart de volledige CI of productie niet gereed.

## Contractlijst over meerdere workers — 11 december 2026

De contractlijst kon na een geslaagde opslag op worker A op worker B nog de
oude stand tonen. Zij ververst nu de werkruimtebron vóór de werkpoort en bindt
de lezing aan dezelfde requestcommit. Bij opslaguitval volgt 503 vóór inzage.
De nieuwe regressie faalt op de oude route omdat die autoriseert voordat de
verse stand is gelezen; op de reparatie slaagt zij.

Op Node 26.15.0 slagen zestien contract-/sleutelproeven en zes echte
PostgreSQL-HTTP-proeven zonder skips. De laatste bewaken ook beëindiging
tussen controle en commit, een echte SQL-schrijffout, precies één handtekening
na retry en herstart. De test wacht via de bestaande conditiehelpers op de
commitbarrière en op herstel, zonder ruimere tijdslimieten.

De sleutelproef toetst de uitgehaalde verzoekbron via haar echte bedrading,
verversingsvolgorde en foutdoorgifte. De afgeleide capability-, Magnaat- en
Experience-registers zijn opnieuw gegenereerd. Achtenveertig bijbehorende
register- en normproeven slagen. De eerdere APPWERKT-meting op `2fc8e4b39`
blijft 114/114 met nul defecten; zij bewijst deze nieuwe bronstand nog niet.
De volledige releasekwalificatie en achttien verlopen architectuurafspraken
blijven open. Deze reparatie is geen productievrijgave.

## Geplande Edge-verversing bewaart begonnen invoer — 11 december 2026

Een contextwijziging kon een frame inplannen vóór het typen en dat frame kon
het Rahul-formulier daarna vervangen. Zowel de unitproef als de echte
Chromium-proef verloren op de oude code de opdracht `open videobellen`.
De verversing controleert nu de actuele bladstand en invoerfocus wanneer
het frame wordt uitgevoerd. Na verlaten van het veld kan de context weer
verversen; een inmiddels gesloten blad wordt niet opnieuw opgebouwd.

De bestaande servicemodule bezit nu ook de bouw en verzending van het
Rahul-formulier. Beide modules blijven onder de bestaande productlimiet;
het taalbewijs volgt beide bronbestanden. Alle 21 Edge-unitproeven en de
browsertegenproef slagen zonder skips. Enter bereikt het bestaande formulier
precies eenmaal. Dit bewijst de invoerreparatie, nog niet de oorzaak van de
videobel-timeout in de volledige kandidaatmeting of een nieuwe livegang.

De bredere browserreeks vond daarnaast een te vroege scrollmeting: de eerste
native scrollgebeurtenis viel vóór de vereiste verplaatsing, terwijl de
JavaScript-nepklok al verstreken was. De proef wacht nu op dezelfde bestaande
eis van meer dan 100 pixels. De vier scrollproeven slagen op Node 26.14.0;
de productcode, afstandseis en controle van de gesloten Edge zijn gelijk.

## Scherminventaris bewaart apppakketten als product — 11 december 2026

De 364 HTML-bronnen zijn verklaard: 330 publieke bronnen, 28 ontwerpbestanden,
twee historische foutopnamen en vier geïsoleerde apppakketten. De 330 publieke
bronnen omvatten 316 appdocumenten (296 interfaces en twintig redirects),
twee rootpagina's, elf overige publieke pagina's en één DS-voorbeeld.

De premium-inventaris noemde alle 34 overige bronnen hulpmiddelen of fixtures
en gaf ook de apppakketten het advies om naar de gewone DS-compositie te
migreren. De tegenproef viel daarop. De afgeleide inventaris onderscheidt nu
de bronsoorten en behoudt voor apppakketten de eigen sandbox, versie,
machtigingen en toelatingspoort uit APPSTORE.md. Onbekende bronnen blijven
expliciet ongeclassificeerd; zij krijgen geen automatische migratieopdracht.

Alle 26 inventaris-, bronlezer-, eerste-app- en celproeven slagen zonder skips.
De vier bestaande consumenten houden dezelfde publieke bronlezer. Dit sluit
de fysieke aantallen, niet de dynamische toestanden, pakketacceptatie of
volledige taak-, rechten- en visuele kwalificatie. De 114 APPWERKT-onderdelen
zijn een ander meetbereik en worden niet gelijkgesteld aan 296 interfaces.

## Netwerkselectie vóór de shortlist — 9 december 2026

De samensteller beperkte ieder onderdeel tot de drie alfabetisch eerste
opties. Een later goedkoper aanbod met dezelfde prijsgrondslag en een later
bronbeschikbaar aanbod konden daardoor beide verdwijnen. Twee nieuwe
tegenproeven tonen dat op de oude code. Twee aanvullende controles leggen
ook vast wanneer kosten niet vergelijkbaar zijn.

De bestaande netwerkprojectie kiest nu eerst bronbeschikbaar aanbod en daarna
onbekende beschikbaarheid. Binnen elke groep tellen kosten alleen wanneer
alle passende kandidaten een prijs zonder vanaf-/niveauaanduiding, dezelfde
expliciete valuta en exact dezelfde eenheid hebben. Dan gaat de lagere prijs
voor; anders blijft de stabiele titel/id-volgorde. Iedere bronregel wordt
bekeken vóór de definitieve begrenzing. Twee kleine selecties per groep
bewaren een correcte terugval als pas de laatste kandidaat onvergelijkbaar
blijkt. Er ontstaat geen volledige aanbodcache of combinatorische zoeklus.

De vier wereldprojecties, privacy, schorsing, gewijzigde prijs, herhaling,
HTTP en 100.000 synthetische aanbieders slagen samen in 30 proeven. De echte
modelvrije browserflow slaagt op 390 en 1440 pixels, inclusief opslaan en
netwerkherstel; beide beelden zijn bekeken. Bronbeschikbaarheid blijft een
bronmelding, onbekend blijft onbekend, `NOT_BOOKED` en `totalPrice: null`
blijven staan. Hercontrole bij openen en bewaren blijft verplicht.

Dit is een begrensd eerste deel van Rahul P4. Geen totaalbudget, reistijd,
datumcapaciteit, persoonlijke voorkeuren of verlopen reserveringshold is
hiermee bewezen. De bron bepaalt nog steeds de prijs; deze rangorde geeft
geen betalingsrecht en beweert geen boekings- of leveringsuitkomst.

De afzonderlijk onderzochte abonnementsketen slaagt daarnaast in 48 gerichte
proeven en vijf echte PostgreSQL-proeven met synthetische provider. Het
statische MACHINEDEKKING-gat blijft open: een geneste domeinmodule valt buiten
de expliciete één-modulegrens van die meter. Geen meetnorm is verruimd en
geen extra dekking geclaimd op grond van alleen die verklaring.

## Executiekaart omvat ook onbeproefde routes — 9 december 2026

De bestaande compiler gebruikte de historische idempotentieproef als
routelijst. De verse routerbron op `7d2e0f8dc` vindt 5476 POST-routes;
329 ontbraken daardoor in de kaart. De compiler gebruikt nu die routerbron,
behoudt ongemeten routes en toont hun bronregistratie. Een verdwenen proefroute
blijft apart vindbaar. Ontbrekende routerinvoer weigert, tegenstrijdige
bronplekken blijven onbepaald. De noemercontrole volgt hetzelfde bereik.

Vier nieuwe tegenproeven waren eerst rood. De brede ronde sluit 110 van 112
proeven groen; de twee bevindingen zijn apart behandeld. Het afgeleide
handelingsklasseregister is opnieuw gemeten: 5476 paden, 283 al bestaande
risicomarkeringen en 56 bewezen terugwegen. De stijging van 266 naar 283
markeringen komt door het grotere bereik, niet door nieuwe risicoregels.
De gerichte kaart-, noemer- en classificatieronde slaagt daarna 37/37 zonder
skips. Live beleid blijft gelijk: 181 bereikbare rol/route-paren.

De andere bevinding blijft open: MACHINEDEKKING meet 2621 mutaties zonder
enige as tegenover de bestaande grens 2617. Op dezelfde bron meet zowel de
oude als de nieuwe executiekaart exact 2621, zonder verschil in de routelijst
van ongedekte mutaties. Sinds het vastgelegde register zijn vijf automatische
abonnementsroutes erbij gekomen en is bedrijf/lid/koppel wel gedekt. De norm
is niet verruimd. De daadwerkelijke aansluiting van die abonnementsketen en
de beperkingen van deze statische projectie vragen afzonderlijk onderzoek.

Dit sluit alleen de actuele POST-inventaris van Rahul P0. Modelvrije bediening,
domeinuitkomsten en de vier volledige demonstratieketens blijven open.

## WorkOS beschrijft zijn eigen context — 9 december 2026

Het startscherm laadde de Experience-contextmodule voor een beschrijving van
zijn eigen werkruimte. De omgekeerde afhankelijkheid is verwijderd:
`bedrijf/context-beschrijving.js` bezit nu die beschrijving en rolrevisie.
De zuivere contextidentiteit en het bestaande hashformaat wonen in `server/lib`.
De oude Experience-ingangen verwijzen naar deze ene implementatie. Geen
duplicaat, nieuwe autoriteit of verandering van serialisatie: undefined
objectvelden blijven weggelaten, arraywaarden houden hun bestaande JSON-vorm.

De laadproef zonder Experience was eerst rood en slaagt nu. Vaste context-ids
en rechtenrevisies, privé-/zakelijke scheiding en read-only blijven behouden.
48 gerichte proeven en 60 aanvullende duurzaamheids-/HTTP-/browserproeven
slagen zonder skips, inclusief harde herstarts, commituitval en echte bediening
van tien snelle acties. De PostgreSQL-ronden slagen 5/5 en 6/6, met ingetrokken
sessies, twee processen, SIGKILL en geautoriseerde replay. Dit zijn gerichte
kwalificaties, geen volledige productieacceptatie.

De verse afhankelijkheidsmeting daalt van **1 onverklaarde rand naar 0** door
het verwijderen van de import; er is geen uitzondering of verklaring
toegevoegd. De 18 verlopen afbouwafspraken blijven open.

## KYC-bewaarbeleid en pushbezorging scheiden — 9 december 2026

De nieuwe commit- en herstelgrenzen hadden bewaarveger en meldingen in de
omvangwaarschuwing gebracht. De KYC-termijnregel staat nu zelfstandig in
`verificatie-bewaartermijn.js`: accountbesluit, verwachte rij en bevestigde
commit blijven samen; exact wissen blijft van `verificatie-wiswerk`. De
uurveger bezit de volgorde, herstel vooraf en bescherming tegen overlap.
De betaalde relatie en bestaande instelbare termijnen zijn ongewijzigd.

Pushbezorging gebruikt een aparte adapter, zonder database of meldingenbeleid.
De bestaande meldingenlaag blijft de opslagdeur en beslist over ontvangers,
voorkeuren en expliciete broadcasts. Beide pushingangen delen dezelfde
bezorging en verwijderen uitsluitend 404/410-endpoints van de ontvanger.
Een 500 bewaart het abonnement; push blijft een best-effort projectie na commit.

De behoudsronde voor de scheiding slaagt 38/38; de bredere ronde met echte
herstarts, RTMail en meldingen 93/93. Na begrenzing van de opslagdeur slagen
84/84 push-, isolatie-, audit- en afhankelijkheidsproeven. Deze groepen
overlappen en zijn geen optelbare dekkingsclaim. De echte PostgreSQL-ronden
slagen 11/11 en 3/3, inclusief commituitval, bytebehoud, passkeybesluiten en
versleutelde push met herstart en retry. Geen skips. Een eerste opslagronde
kon door de sandbox geen testserver openen; dezelfde bron slaagt buiten die
beperking op loopback.

De verse omvangmeter gaat van **342 naar 340**; te groot blijft 8, dubbeling
190 en directe opslagdeuren 475. De al bestaande onverklaarde afhankelijkheid
bedrijf -> experience blijft zichtbaar. Dit herstelt twee recente
omvangregressies; geen van de **18 verlopen afspraken** wordt hiermee als
afgelost geboekt. Geen norm of deadline verruimd en geen releasekwalificatie.

## Werk OS lezen zonder scheppen — 8 december 2026

Broncommit `2260c077e` scheidt projectvoortgang, uitgavestand en releasehistorie
van de schrijfhandlers. Zeven regressies waren eerst rood: lege overzichten,
ontbrekende objecten, de takenlezing en de echte regelberekening maakten lege
opslag aan. De leesroutes en afwijzingen laten ontbrekende opslag nu ontbreken.
Regels worden eveneens zonder aanmaak gelezen. Bevoegdheid, bedragen,
goedkeuringsvoorwaarden, functiescheiding en gebeurtenisregistratie blijven bij
de bestaande uitvoerders. Releasehistorie bewaart teruggedraaide versies,
sortering en de grens van 200 getoonde rijen; totalen blijven volledig.

De gezamenlijke Werk OS-ronde slaagt 69/69. De toegangsronde slaagt 31/31,
inclusief herstelquorum/wachttijd, echte passkey-registratie en login, en de
browserproef zonder kantoorcode-terugval. De gerichte bronmutatie op het nieuwe
projectbeeld herintroduceert precies de opslagbijwerking: baseline groen,
mutant rood, herstelde bron groen. Dit bewijs hoort bij de schone broncommit.

De verse omvangmeting daalt **343 -> 340**, dubbeling blijft **187**. De drie
oorspronkelijke dragers van afspraak 284 -> 287 zijn inhoudelijk nagekeken en
staan onder de waarschuwingsband: de passkeykern gebruikt aparte ceremonie-,
registratie- en beheermodules, eigenaarsherstel aparte leesbeelden en meldingen,
en het kantoorgesprek de gedeelde accountgebonden kantoordeur. Alleen de drie
verse Werk OS-punten worden aan die afspraak toegewezen. Eerdere aflossingen
zijn vast verankerd en worden niet opnieuw geteld. De vervalpoort bevestigt
nu **18** verlopen afspraken; zij blijft dus rood.

Alle geraakte registers zijn opnieuw gemeten, inclusief handlerlocaties en
de eerdere contractverplaatsing in Loop Fabric. Financiele herkomsttellingen
blijven gelijk: geen geldbewijs erbij geclaimd. Geen norm of deadline verruimd,
geen main-merge en geen productie-uitrol.
De 136 register- en metertests slagen eveneens: samen 236 unieke gerichte
tests zonder fail/skip/todo. De volledige statische controle, norm en deltapoort
vanaf `eb004445e` slagen.

Voorbereidende inventariscontrole (geen afgesloten poort): 330 tegenover 316
is herleid tot een verschillend bereik. Experience inventariseert de 316
HTML-documenten onder public/apps; het Design System ook 12 overige publieke
HTML-documenten plus index.html en explore/index.html. Die 14 omvatten het
DS-voorbeeld, het foutdocument, de pas-, techniek- en wereldpagina's en beide
rootingangen. De canonieke inventaris moet die soorten expliciet classificeren
en alle consumenten hetzelfde bereik laten verantwoorden. Deze constatering
lost het verschil met de journeygraph nog niet op en bewijst geen migratie.

## Contractregistratie op domeingrenzen — 8 december 2026

Broncommit `bbcbd6dd9` maakt de rijksregistratie zelfstandig: uitsluitend
25 overheidsroutes, zonder bij het importeren een globale contractlijst te
wijzigen. Het horeca-clubdeurcontract staat nu bij de leveranciers in de
samensteller. School heeft al een zelfstandige registratie met schoolcode-grens.
De centrale bewijsbouwers en de enige bron voor duplicaatbeleid blijven intact.
De vier oorspronkelijk genoemde bestanden staan elk onder de waarschuwingsband.

De behoudsproef vergelijkt alle velden van de 140 contractverklaringen met de
oorspronkelijke hash. Toegang, bewijssterkte, aftekening en runtimebeleid zijn
ongewijzigd. De nieuwe registratieproef was eerst rood. Op de schone broncommit
bewijst een gerichte mutatie op overheid/bekendmaking dat een verwisseling van
eigen bescherming en platformsleutelbescherming wordt afgewezen: baseline groen,
mutant rood, herstelde bron groen. Dit is behoudsbewijs, geen nieuwe aftekening
of gedragskwalificatie van de historische routes.

28 school/rijks/idempotentieproeven, 30 contractpoorttests, 25 vervaltests en
41 registertests slagen: 124 unieke tests zonder fail/skip/todo. De verse
omvangmeting blijft 343 en dubbeling 187. De vier nog niet toegewezen punten
347 -> 343 lossen uitsluitend de afspraak 233 -> 237 af; de eerder toegewezen
zeven punten worden niet hergebruikt. De vervalpoort bevestigt de aflossing en
meldt nu **19** verlopen afspraken in plaats van 20. De vervalpoort is daarmee
nog rood. Geen deadline of norm verruimd; geen main-merge of productie-uitrol.
De volledige statische controle, norm en deltapoort vanaf `ddc27ff52` slagen.

## Contracten lezen zonder opslagbijwerking — 8 december 2026

Broncommit `a98bb93e0` scheidt de Werk OS-contractweergave van schrijven.
Een lege contractlijst openen of een ontbrekend contract tekenen/opzeggen
maakte onbedoeld lege opslag aan; beide regressies waren eerst rood en zijn
hersteld. Het leesbeeld gebruikt de bestaande gedeelde klok en benoemde
uitvoervelden. Bevoegdheid, statuswijzigingen en journaling blijven bij de
bestaande handlers; private contracttekst en handtekeningen lekken niet naar
het overzicht. Geen nieuw contract-, prijs- of toegangsbeleid.

De seriele contract- en HTTP-ronde slaagt 57/57, idempotentie/school 26/26,
contractclassificatie 30/30, register/metertests 124/124 en handlerwacht 12/12:
249 unieke tests
zonder fail, skip of todo. Een eerste parallelle HTTP-ronde faalde bij
serveropstart onder hoge belasting; de seriele ronde gebruikt ongewijzigde
tests en tijdslimieten. De mutatiemotor vindt op de schone broncommit een
rode route-doel-mutant. Dit is gevoeligheidsbewijs, geen integrale vrijgave.
De afgeleide registers zijn opnieuw gemeten, inclusief de vier verschoven
regelnummers van HANDLERWACHT; alle vier behouden dezelfde werkPoort.
De volledige statische controle, norm en deltapoort vanaf `e5f980095` slagen.

Omvang daalt **344 -> 343**, dubbeling blijft **187**. Vier verse omvangpunten
vanaf 347 zijn nog niet toegewezen; een lagere som alleen sluit geen
inhoudelijke afspraak. Alle 20 verlopen afspraken blijven vooralsnog open.
CI op `e5f980095` slaagt voor de statische controle en deltapoort, maar stopt
op normverval voordat de PostgreSQL-proeven worden uitgevoerd. Geen main-merge,
integrale Deep Green-claim of productie-uitrol.

## Eerlijke abonnementsstand en begrensde ondernemersintake — 8 december 2026

Vanaf `66a5ba031` staat contractpresentatie in lidabonnement-beeld.js, los van
eigen-accountselectie en toegangsbeoordeling. Twee regressies waren eerst rood:
concept, aanbod, acceptatie, verlengverwerking en onbekende status werden als
Actief getoond; een ontbrekende opzegeinddatum verscheen als null. De weergave
benoemt deze toestanden nu afzonderlijk. Contractprijs, gratis versus onbekend,
huisdatum, opzegbediening en persoonlijke/zakelijke grenzen blijven behouden.
Geen contractstatus, betaalbewijs of recht wordt door de presentatie gewijzigd.

bedrijf-intake.js normaliseert uitsluitend benoemde invoervelden en gebruikt
dezelfde genrepoort. Die grens heeft geen opslag of accountrechten nodig.
Provisioning, gereguleerd bewijs en de automatische betaalgrens blijven bij
hun bestaande uitvoerders. Tests bewaken begrenzing, bronbehoud en dat een
geweigerde branche een bestaande aanvraag niet wijzigt of een zaak aanmaakt.

De abonnementsronde slaagt 38/38; intake/genres/bedrijfsgrenzen 31/31 (vier
tests overlappen). Daarnaast slagen 116 register- en metertests: samen 181
unieke gerichte tests, zonder fail/skip/todo. De mutatiemotor bewijst beide
nieuwe toetsbestanden gevoelig op broncommit `abfd0a1bd`. De volledige
statische controle, norm en deltapoort vanaf `66a5ba031` slagen.

Omvang is gemeten op **346 -> 344**, dubbeling blijft **187**. Er zijn nu
drie verse, nog niet toegewezen omvangpunten; de 20 verlopen afspraken blijven
open. De remote scherf 3 op `66a5ba031` is groen. Scherf 4 faalde uitsluitend
op het verouderde capability-bestandenaantal; dat register is hier opnieuw
gemeten en getest. De statische/PostgreSQL-job blijft rood; geen integrale
remote-groenclaim, geen main-merge en geen productie-uitrol.

## Schoolcontracten op hun domeingrens — 8 december 2026

Vanaf `f47812d1f` staan de 29 schoolcontracten bij elkaar, met de bestaande
schoolcode-grens en centrale bewijsbouwers. Een zelfstandige registratieproef
bewaakt 8 keyloos gemerkte en 21 alleen met platformsleutel gemeten routes.
Een behoudsproef vergelijkt alle velden van alle 140 oorspronkelijke contracten:
geen toegang, aftekening, verklaring of bewijssterkte is gewijzigd.

De 32 contracttests slagen. Een gerichte bronmutatie op commit `0c614a8fc`
die eigen bescherming verwisselt met platformsleutelbescherming geeft een
groene baseline, rode mutant en groene herstelproef. Dit is behoudsbewijs,
geen nieuwe productieproef van die 140 routes. De omvangmeter daalt van
**347 naar 346**, dubbeling blijft **187**. Dit ene verse punt is nog niet
toegewezen; de vierpuntsafspraak 233 -> 237 en de 20 verlopen afspraken
blijven open. Het eerdere zevenpuntsbewijs heeft nu een vast eindanker.

CI-run `48041356536` op `f47812d1f` faalde op documentgetallen en het Loop
Fabric-register, niet opnieuw op de doorbelastingstest. De twee document-
getallen en het afgeleide register zijn uit hun eigen generator bijgewerkt.
De 62 register-, verval-, getallen- en Loop Fabric-tests slagen. De volledige
statische controle, norm en deltapoort vanaf `f47812d1f` slagen eveneens.
Geen normen verruimd; geen main-merge, productieclaim of uitrol.

## Herkomst bij horecaverdelingen — 8 december 2026

De foutlogs van CI-run `48016437199` op `c55ef7685` wijzen twee concrete
fouten in toetsscherf 3 aan: een verouderd DOORBELASTING-register en twee
nieuwe geldvormen zonder bron. De verplaatsing naar de kern maakte de
deelregels en kortingsaandelen zichtbaar voor de bestaande objectmeter.

Vanaf `979a49612` bewaren die regels de bronrekening en hun exacte
verdeelberekening; vastgezette samenvoegkortingen bewaren ook hun bronkorting
en resterende plafond. De bron komt uit de rekening, niet uit de aanvraag.
Het bewijs blijft narekenbaar nadat de route de oorspronkelijke bon leegmaakt.
Dit is rekenherkomst, geen economisch eigendom: de classificatie blijft
onbekend zonder bewijs wie de waarde leverde. Geen norm of parser verruimd.

Drie nieuwe regressieproeven waren eerst rood. Nu slagen 61 horeca- en
doorbelastingstests, inclusief echte HTTP-teruglezing van de deelrekening.
De vormmeting telt 227 geldvormen, 45 met bron en 182 zonder bron. De grens
blijft 182. De 20 andere verlopen afbouwafspraken blijven open; geen merge,
remote-groenclaim of productie-uitrol.

De 45 register-/doorbelastingstests slagen eveneens (18 doorbelastingstests
overlappen de ronde van 61). Statische controle, norm en deltapoort vanaf
`979a49612` slagen. De mutatiemotor en doorbelastingmeter zijn opnieuw op de
gecommitteerde bron `e7de4ac91` gedraaid. PR #725 is bij GitHub herbevestigd
als samengevoegd op `fdb376b90`; PR #727 blijft open en beschermd geblokkeerd.

## Abonnementstoelating en betaalbewijs — 8 december 2026

Vanaf `c55ef7685`: de bestaande dossier- en menselijke toelatingscontrole staat
in abonnementstoelating.js. Het exacte eerste betaalbewijs wordt zonder opslag
of activering gevalideerd in abonnementsbetaalbewijs.js. De uitvoerders houden
hun transacties, hercontrole na wachten en herstelgedrag. Geen prijs, termijn,
toestemming of Business-/Lifestyle-beleid is gewijzigd.

De gerichte abonnementsronde slaagt 68/68, inclusief HTTP-routes en opslagfalen.
Vier nieuwe tests bewaken onder meer zestien afzonderlijke vervalsingen van
het betaalbewijs. Gerichte geheugenmutaties op betaal-eigendom en menselijke
toelating zijn terecht rood; de mutatiemotor bewijst de nieuwe toets gevoelig.
De verse omvangmeting daalt van **349 naar 347**, dubbeling blijft **187**.

De zeven verse punten sinds 354 lossen uitsluitend de afspraak 237 -> 244 af.
Alle zeven oorspronkelijk genoemde modules hebben inhoudelijke grenzen en
staan onder de waarschuwingsband; oude log-/productiepunten worden niet opnieuw
uitgegeven. De eerdere vijf punten waren nog niet toegewezen. Dit is geen
integrale kwalificatie: remote CI, main-integratie en de overige releasepoorten
blijven afzonderlijk te bewijzen. Geen merge of productie-uitrol.

Afsluiting: opnieuw 68/68 abonnementsproeven en 65/65 gerichte register- en
grensproeven groen (vier grensproeven overlappen). Statische controle, norm en
deltapoort vanaf `c55ef7685` slagen. De mutatiemotor is daadwerkelijk opnieuw
gedraaid op broncommit `797490c26`, niet alleen uit zijn cache overgenomen.
De vervalcontrole telt nu **20** open afspraken in plaats van 21; die poort
blijft terecht rood. De remote CI op `c55ef7685` is eveneens nog rood op
toetsscherf 3 en de statische/PostgreSQL-job. Dit is geen vrijgave van main.

## Geldvoorstellen en gezinsgezag — 8 december 2026

Vanaf `9758ec074`: horeca-schuiven rekent eerst in schuifvoorstel.js, zonder
opslag of autorisatie. De route bewaart de bestaande bevoegdheid, open-status,
somcontrole en uitvoering. Ongeldige splitsdelen worden geweigerd zonder
schrijven; gecorrigeerde regels dragen geen kortingsaandeel. Cumulatieve
afronding bewaart iedere cent, ook met nulregels. Bij samenvoegen blijft het
kortingsplafond van elke oorspronkelijke bon gelden. Deze fouten zijn eerst
rood gezien; de HTTP-weigerproef bewaakt ook de ongewijzigde rekening.

Foundation-montage gebruikt gezinsgezag.js voor de bestaande sessie- en
familiegrens en het opnieuw opzoeken na de passkeyceremonie. schoolbrug.js
houdt onderwijs, leerstof en mail levend bij late aansluiting. Geen rol,
toestemming of productiesluiting is verruimd. De gastgrens en onderwijsgetter
zijn met afzonderlijke geheugenmutaties rood gezien. De 29 gerichte
Foundation-tests slagen, inclusief echte gezins- en schoolbewijsketens.
De eerdere log- en productiescheidingen zijn opnieuw nagekeken; 49 tests
voor aggregatie, redactie, productieconfiguratie en installatie slagen.
Daarnaast slagen 42 horecatests en 81 register-/vervaltests. De volledige
statische controle is groen. MAGNAATLAB.json is opnieuw gemeten na de echte
CI-fout op de module-noemer; zijn negen tests slagen zonder overslaan.
De object-/commerce-meting ziet nu ook de verplaatste rekeningregelvorm in
de kern: de extra overlap met gast/buitenshuis is hetzelfde rekeningcontract,
geen tweede uitvoering van de splitsing. De meting blijft zichtbaar.
Afsluiting: 210 gerichte tests slagen zonder fail/skip/todo. De mutatiemotor
bewijst alle drie nieuwe toetsbestanden gevoelig; schoolbrug heeft daarvoor
een gerichte bronmutatie op commit `60ebfc692`, met groene baseline en
herstelproef. Norm, deltapoort vanaf `9758ec074` en volledige statische
controle slagen. De actuele remote CI op `9758ec074` faalde op het inmiddels
ververste MagnaatLab-register en de 21 open vervalafspraken. Geen remote
groenclaim over de nieuwe commits; geen merge of uitrol.

Omvang is gemeten op **351 -> 349**, dubbeling blijft **187**. Er zijn nu
vijf verse, nog niet toegewezen omvangpunten; historische verlagingen worden
niet opnieuw uitgegeven. De zeven genoemde modules staan alle onder de
waarschuwingsband, maar de volledige numerieke aflossing is nog niet bewezen.
De overkoepelende afspraak blijft daarom open. Registers en integrale
kwalificatie worden afzonderlijk gecontroleerd; dit is geen main- of
productievrijgave. De uitvoering loopt door onder het gehele afbouwplan.

## Gezinsbeelden: gezondheid en verjaardagen lezen zonder schrijven — 8 december 2026

Vanaf `2db721b1a`: twee verdere modules van de zeven-module-afspraak
`keuringOmvang 237 -> 244` hebben een inhoudelijke grens gekregen. Registreren
en wijzigen blijven bij gezondheid.js en verjaardagen.js; de afzonderlijke
leesbeelden krijgen geen opslagaanmaak of save. De bestaande gezinsdeur,
toestemming en Foundation-productiesluiting zijn niet gewijzigd.

Beide nieuwe opslagregressies waren eerst rood: alleen het overzicht openen
maakte lege gezondheidskaarten of een verjaardagenla. De routes lezen nu via
kijk(). Het verjaardagsbeeld gebruikt één huiskalender voor het hele overzicht
en bewaart de afscherming van reserveringen en cadeaupotje voor de jarige.
Een vaste jaarwisselingsproef bewaakt datum, leeftijd, potbedragen,
rollen en ongewijzigde bron. Die proef is met een geheugenmutatie die de jarige
niet meer herkent daadwerkelijk rood gezien op de gelekte reservering.

111 gerichte tests slagen zonder skip/todo: 30 gezondheids-, toestemmings-,
verjaardags- en productiepoorttests, plus 69 register-/vervaltests en 12
handlerwachttests. De volledige statische controle en normcontrole slagen. De echte
serverroutes zijn beproefd; versleuteling van medische tekst en de bestaande
toestemmingsgrenzen blijven in die proeven groen. Dit is geen herkwalificatie
van de volledige Foundation of vrijgave van minderjarigenfuncties.

Keuring meet omvang **353 -> 351**, dubbeling blijft **187**. Deze twee punten
zijn nog niet als aflossing toegewezen; samen met het eerdere mediapunt zijn
er drie niet-hergebruikte omvangpunten. De vervalpoort meldt nog **21** open
afspraken. Voor dezelfde zeven-module-afspraak volgen foundation.js en de
horeca-schuifmodule, plus verificatie van de eerdere grenzen bij productie
en log. Geen deadline of norm verruimd. Registers zijn opnieuw afgeleid;
Experience blijft NOT_TESTED. Geen merge of productie-uitrol.

## Media-afspeellijsten: lezen zonder opslagmutatie of extra inzage — 8 december 2026

Vanaf `c479fc202`: de leesweg van `mediaos/lijsten.js` staat in
`lijstlezen.js`, zonder opslagaanmaak of save. Dit is een inhoudelijke deelstap
van de zeven-module-afspraak `keuringOmvang 237 -> 244`, geen volledige
aflossing van die afspraak.

Twee nieuwe regressies waren eerst rood: opvragen of weigeren maakte een lege
collectie/lidrij aan, en een ontbrekende codenaam presenteerde de ontvanger van
een gedeelde lijst als eigenaar. Daarnaast gaf het detailantwoord de overige
ontvangers door, terwijl het overzicht die terecht verborg. Lezen gebruikt nu
uitsluitend kijk(); eigendom volgt uit de gevonden eigen lijst en niet uit een
weergavenaam; alleen de eigenaar krijgt gedeeldMet. De bestaande servercontrole
blijft gedeelde wijzigingen weigeren. De catalogus leest nog steeds met de
sessie van de ontvanger: geen toegang via de eigenaar tot afgesloten media.

103 gerichte tests slagen zonder skip/todo: 34 afspeellijst-/Media OS-tests,
inclusief echte lokale serverroutes, en 69 register-/vervaltests. De volledige
statische controle, normcontrole en deltapoort slagen. De privacytest
is met een geheugenmutatie die de afscherming verwijdert daadwerkelijk rood
gezien. De bestaande maak-idempotentie, verwijderen, ordenen en intrekken van
delen blijven bewezen in deze suites.

Keuring meet omvang **354 -> 353**, dubbeling blijft **187**. Dit omvangpunt is
nog niet als aflossing toegewezen. Eerdere aflossingsbewijzen behouden hun eigen
eindanker en worden niet opnieuw gebruikt. De vervalpoort meldt nog steeds
**21** open afspraken; de overige modules van de zeven-module-afspraak moeten
nog inhoudelijk worden afgerond. Registers zijn opnieuw afgeleid, maar
Experience blijft NOT_TESTED. Geen claim op integrale kwalificatie, main of
productie; die poorten blijven afzonderlijk open.

## Leesgrenzen: teller en herstelceremonie los van hun beeld — 8 december 2026

Vanaf `08caa1c4c`: de expliciet gevraagde scheiding tussen mensdeur-teller en
uitslag is uitgevoerd. `mensdeur-beeld.js` rekent uitsluitend met een projectie;
opslag, buffer, spoelen en autorisatie blijven erbuiten. De drie categorieën,
sortering, lijstgrens van 50 en zichtbare overloop blijven behouden. De uitleg
over tellen zonder gedragsjournaal blijft bij de bijbehorende code.

Ook eigenaarsherstel heeft een afzonderlijk leesbeeld en afzonderlijke
meldkanalen. De ceremonie behoudt quorum, zeven dagen wachten, afbreken en het
eenmalige registratievenster. Een nieuwe, eerst rode regressie vond dat de
status levende logobjecten inclusief eventuele interne velden doorgaf. De
projectie geeft nu uitsluitend benoemde velden in nieuwe objecten terug.
Een mailfout verandert de wachttijd niet; bordmelding en begrensd journaal
blijven behouden. Er is geen nieuwe bevoegdheid of herstelweg toegevoegd.

115 gerichte tests slagen zonder skip/todo: 35 teller-/herstel-/quorumtests,
11 tests tegen echte lokale serverroutes en 69 register-/vervaltests. De
volledige statische controle, normcontrole en deltapoort slagen. De
projectietest is ook met een geheugenmutatie van de lijstgrens rood gezien.
De PostgreSQL-schrijfweg is niet veranderd en in deze tranche niet opnieuw
integraal gekwalificeerd. Registers zijn opnieuw afgeleid; Experience blijft
NOT_TESTED en APPWERKT-bewijzen blijven afzonderlijk te vernieuwen.

Keuring meet omvang **355 -> 354**, dubbeling blijft **187**. Het ongebruikte
omvangpunt **356 -> 355** uit de vorige tranche plus dit nieuwe punt betalen
uitsluitend **320 -> 322**. De eerdere vier punten **360 -> 356** blijven
uitsluitend aan de auditgrenzen-tranche toegewezen. Geen dubbeltelling,
meetwijziging, normverruiming of uitgestelde deadline.

De vervalpoort meldt nu **21** open afspraken: 9 omvang, 4 dubbeling,
6 kernbreedte en 2 gedeelde kern. Dit is geen vrijgave voor main of productie;
de overige integrale en externe releasevoorwaarden blijven open.

## Persoonscodes: gedeelde uitvoering, aparte domeindeuren — 7 december 2026

Vanaf `15db86296`: deelnemers en vrijwilligers gebruiken nu dezelfde uitvoering
voor code uitgeven, intrekken en roteren. De eigen domeindeur, scope, auditnaam
en melding blijven behouden. Autorisatie wordt binnen de transactie opnieuw
getoetst; code, dossierbinding en audit wijzigen samen. Donateurs blijven apart
omdat een identiteit daar meerdere giften omvat. Foundation blijft gesloten.

132 gerichte tests slagen zonder skip/todo: 31 portaaltests, 1 echte
PostgreSQL-proef, 56 productiepoort-/credential-/vervaltests en 44 registertests.
De PG-proef bewijst via de domeinmodules dat twee instances precies een code
uitgeven en dat rotatie en intrekking over instances doorwerken. Alle zes
autorisatieraces en rollback per handeling zijn getest. Een geheugenmutatie die
bij uitgifte de transactiecontrole vervangt door de oude precheck laat beide
uitgiftetests daadwerkelijk zakken; de bronbestanden zijn niet gemuteerd.

Keuring meet dubbeling **190 -> 187** en omvang **356 -> 355**. De drie
duplicatiepunten betalen uitsluitend de historische tranche **142 -> 145**;
het omvangpunt is niet als aflossing gebruikt. Eerdere aflossingen worden niet
hergebruikt. Geen meetregel, norm of deadline verruimd. Norm, deltapoort en de
volledige statische controle slagen. Registers zijn opnieuw afgeleid;
Experience blijft NOT_TESTED.

De vervalpoort blijft rood op **22** afspraken: 10 omvang, 4 dubbeling,
6 kernbreedte en 2 gedeelde kern. Dit is geen volledige releasekwalificatie:
de integrale PG-/browserproeven, APPWERKT, Experience en externe voorwaarden
blijven open. Geen merge of productie-uitrol in deze tranche.

## Auditgrenzen en eerste historische omvangafspraak gesloten — 7 december 2026

Vanaf `9ebe2ec54`: de afspraak `keuringOmvang 318 -> 320` noemt twee
concrete naden. De ledger-veegronde staat al los van de geordende rijschrijver;
nu hebben ook handelingLog en apiSpoor eigen mergemodules. De bestaande
verzoeksporen-ingang blijft compatibel. Nieuwste-eerst met staartretentie blijft
onderscheiden van oudste-eerst met teller en gecontroleerde AVG-wissing.
Beide gebruiken dezelfde conflict- en ketenbreukfouten, met behoud van alarm.

Daarbij bleek een echte fout: een gedeeld command-ID met verschillende inhoud
werd stil ontdubbeld. Een eerst rode regressie bewijst dat nu uitsluitend gelijk
bewijs wordt ontdubbeld; botsende inhoud weigert het verzoek. Herbaseren mag
alleen de ketenpositie veranderen. De nieuwe routerregressie bewaakt volgorde,
teller, ketenintegriteit en ongewijzigde invoer; een geheugenmutatie die de
remote toevoeging weglaat laat haar daadwerkelijk zakken.

89 gerichte tests slagen zonder skip/todo: 29 audit/request/SQLite-ledger,
8 echte PostgreSQL-audit, 1 echte PostgreSQL-ledger en 51 register-/vervaltests.
De PG-herproef op een hergebruikte database faalde terecht op een bestaand
testaccount; de afsluitende run gebruikte een nieuwe lege database en slaagde.
Geen testretry ingebouwd. Volledige statische controle, norm en deltapoort
slagen. Registers zijn opnieuw afgeleid; Experience blijft NOT_TESTED.

De eerdere daling van omvang 360 naar 356 was nog niet als aflossing gebruikt.
Alle vier punten zijn nu uitsluitend aan deze ene tranche toegewezen; geen
hergebruik voor andere afspraken. De huidige splitsing zelf verlaagt die meter
niet verder: verzoeksporen was al onder de waarschuwingsband, maar de gevraagde
inhoudelijke scheiding ontbrak. Geen datum verlengd of norm verruimd.

De vervalpoort blijft terecht rood op **23** afspraken: 10 omvang, 5 dubbeling,
6 kernbreedte en 2 gedeelde kern. NORM.json blijft de bron per afspraak.
Ook de integrale PG-/browserkwalificatie, de 912 vervallen APPWERKT-bewijzen,
Experience en externe productievoorwaarden zijn hiermee niet gesloten.
PR 727 was bij de actuele controle open en geblokkeerd; geen merge of uitrol.

## Intrekkingstermijnen behouden — 7 december 2026

Vanaf `0dec7b8a3`: een opnieuw ontvangen intrekking met een kortere termijn
kon de bestaande langere blokkade vervangen. De nieuwe regressies zagen dit
rood in echte PostgreSQL, lokale SQLite en de geheugencache. Alle drie bewaren
nu de langste termijn. Redis bewaart bij zo'n herhaling atomisch de bestaande
payload én TTL en publiceert die langere intrekking; andere buskanalen behouden
hun vervangsemantiek. Ook deze Redis-regressie is met een geheugenmutatie rood
gezien. Verlenging blijft mogelijk; intrekkingen blijven vervallen.

De lokale intrekkingsopslag en de duurzame Redis-publicatie zijn eigen
opslagonderdelen geworden; tokencontrole en busroutering blijven gescheiden.
De bestaande lokale transactie, rollback en accountrequestgrens blijven intact.
55 gerichte tests slagen met Node 26.14.0 zonder skip/todo: 41 account-/bus- en
intrekkingsregressies, 6 echte PG-accounttests, 4 echte Redis-tests en de
multi-worker/crash/uitlogproef (4). De nieuwe Redis-test weigert uitvoering
zonder de vereiste dienst in plaats van zichzelf groen over te slaan.
Ook 17 registertests, de norm en de deltapoort slagen. Na het verversen van
de afgeleide registers slaagt de volledige statische controle. Geen norm is
verruimd en geen vervaldatum is verlengd.

De eerdere incidentele 503 bij uitloggen is vóór en na deze wijziging niet
gereproduceerd en dus niet verklaard. De uitlogassertie toont voortaan de
foutrespons. Geen retry toegevoegd. Deze reparatie lost een afzonderlijk
bewezen termijnprobleem op; zij sluit de 24 historische architectuurafspraken
of de integrale PG-/browser-/Experience-kwalificatie niet. Geen merge of uitrol.

## Mail- en loggrenzen afgebouwd — 7 december 2026

Vanaf `084614e68`: één SMTP-antwoordlezer voor smarthost en directe MX-bezorging.
Vroege antwoorden blijven bewaard; sluiting, socketfout en timeout wijzen alle
wachtenden af zonder een volgend antwoord aan een oud commando te geven.
De bestaande tekstformaten blijven intact. Directe STARTTLS wacht nu op
`secureConnect`, na certificaatcontrole, in plaats van het eerdere `secure`.
De bestaande certificaatproef ving dat verkeerde moment daadwerkelijk.

De begrensde foutaggregatie staat los van loguitvoer en HTTP-middleware;
redactie blijft vóór de aggregatie plaatsvinden. Nieuwe regressies bewaken
de capaciteitsgrens, recency bij gelijke klok en niet-schrijfbare projecties.

55 gerichte tests slagen met Node 26.14.0, zonder skip/todo, inclusief lokale
SMTP/TLS, DKIM, logredactie en mail-uitgang. Drie gecontroleerde geheugenmutaties
falen zoals bedoeld: een verruimde foutgroepgrens, verloren vroege antwoorden
en het verkeerde TLS-signaal. Ook 42 Experience-register- en vervalbewakertests
slagen zonder skip/todo; dit bewijst de bewakers, niet de schermervaring.
De bestaande normmeting is groen en meet
`keuringOmvang` 358 → 356; alleen die norm is aangescherpt. De directe SMTP-module
blijft terecht in de waarschuwingsband. Geen proza weggeknipt om de meter te halen.
De volledige statische controle en deltapoort slagen. De statische controle
meldt tegelijk 912 vervallen APPWERKT-bewijzen; dat is geen releasegroen.

Dit is inhoudelijke deelafbouw, niet de aflossing van een volledige historische
afspraak: **24 verlopen afspraken blijven open**. Geen integrale releaseproef,
merge of uitrol; de eerder genoemde PG-, browser- en Experience-gaten blijven open.

## Vervolg op de 25 verlopen afspraken — 7 december 2026

Vanaf `41358ca93` zijn twee echte dubbelingen samengevoegd: de collectiehandeling
van vier ontwerpbureaus en de identieke serialisatie voor tenant-checksums en
fiscale zegels. Domeinopslag, fouttaal en ID's blijven gescheiden. De andere
serialisatievormen (Revenue Catalog en bewijstokens) zijn bewust niet gelijkgetrokken.

De bestaande keuring meet `keuringDubbeling` 192 → 190. Die twee punten lossen
uitsluitend de verlopen tranche `163 -> 165` af via het bestaande aflossingsbewijs.
Geen datum of meetbereik is veranderd: **24 verlopen afspraken blijven open**
(11 moduleomvang, 5 dubbeling, 6 kernbreedte, 2 gedeelde kern).

De grootboek-veegronde heeft nu een eigen module, los van rijschrijvers en
leesbediening. Zij blijft dezelfde geordende schrijfbaan gebruiken. De omvangmeting
daalt deze ronde van 359 naar 358; de bestaande norm van 360 is aangescherpt naar
358. Deze afname is niet als aflossing van een tweede afspraak geboekt.

Lokale verificatie met Node 26.14.0: 69 gerichte unit-/regressietests, 43 tests in
zes integratiesuites en de echte PostgreSQL-grootboekproef slagen zonder skip/todo.
Drie gecontroleerde mutaties worden door de nieuwe regressies gevangen: ontbreken
van recursieve sleutelvolgorde, overlappende veegrondes en een verruimde veldlengte.
De archiveringstest bewijst ook wachten op opslag en behoud van de staart bij falen.
Dit is tranchebewijs, geen volledige PostgreSQL/Redis- of releasekwalificatie.
De eerder onverklaarde multi-instance-uitlogfout en CI-serviceworker-timeout blijven
open; Experience blijft NOT_TESTED. Geen merge of productie-uitrol uitgevoerd.

## Poort 0: inhoudelijke schuldafbouw — 7 december 2026

Deze tranche volgt op `974296e42`; dit is lokale verificatie van de werkboom,
geen immutable releasekwalificatie en geen toestemming voor een merge of uitrol.

- 32 bestanden uit de bestaande verplichte PostgreSQL-lijst gebruiken nu
  `verplicht`/`verplichtAlle` in `test/infra.js`. Ontbrekende diensten leveren
  ook buiten CI een fout op, geen succesvolle skip. De gewone CI-scherven
  blijven de ongewijzigde lijst aan de afzonderlijke databasejob overdragen.
- De bestaande meter `zelfpoortendeToetsen` daalt van 48 naar 15; alleen die
  norm is aangescherpt. Alle 32 bestanden zijn zonder diensten gestart en
  weigerden met een infrastructuurfout. `normverval` bevestigt aflossing van
  de twee verlopen afspraken op deze meter: 25 andere verlopen afspraken
  blijven open. Geen datum, uitzondering of meetbereik is verruimd.
- De echte databaseproef vond een afsluitrace in `server/pgwire/pool.js`:
  een late socketfout van een reeds afgestoten verbinding kon de pool alsnog
  fataal laten falen. De pool verwijdert nu eerst de verbinding en meldt
  alleen fouten van verbindingen die hij nog bezat. De regressietoets is
  eerst rood gezien; fouten van levende idle-verbindingen blijven zichtbaar.
- Node 26.14.0: infra/pgwire 17/17, suiteplanner/deltapoort 28/28,
  PostgreSQL-transport/Experience-register/normverval 50/50 en stillezing 7/7
  groen, zonder skips of todo. Norm, deltapoort en de volledige statische
  controle groen binnen hun eigen bereik. De verouderde testindex `BEWIJS.md`
  is opnieuw afgeleid en gecontroleerd.
- De volledige lokale PostgreSQL/Redis-run eindigde op 59/60 bestanden;
  alle 32 aangepaste bestanden slaagden. `werkplek-taak-workers.pg.test.js`
  kreeg bij uitloggen 503 in plaats van 200. De afzonderlijke diagnostische
  herhaling slaagde 4/4, maar verklaart de eerdere fout niet en vervangt
  geen schone integrale run. Daarom geen nieuw geslaagd PG-releasebewijs.
- De lokale browserinstallatie is gelijkgetrokken met het bestaande lockbestand:
  Playwright 1.65.0 en Chromium 158.0.8127.18. De offline-reisketen slaagt
  daarmee lokaal, zowel rechtstreeks als via de gedeelde browserrunner;
  de eerdere CI-timeout is daarmee nog niet verklaard.

Open onder verantwoordelijkheid van de integrator: de overige 25 verlopen
afspraken (moduleomvang, dubbele functies en kernafhankelijkheden), de
multi-instance-uitlogfout en de CI-serviceworker-timeout in de offline-reisketen.
Het Experience-register blijft NOT_TESTED; alleen zijn bronafdruk is ververst.

## Actuele uitvoeringsvolgorde — 14 november 2026

### Productrichting: minder schermen mag, minder overzicht of veiligheid niet

Aanvullend eigenaarsbesluit: 316 (of 330) schermen is geen bouwdoel. Bestaande
overlap mag worden samengevoegd tot minder, heldere plekken met een rustige,
clean, natuurlijke en high-end magazinebeleving. Cover en Collectie dragen
de redactionele ervaring; taken, contracten, geld en herstel gebruiken dezelfde
vormtaal met een compacte, ondubbelzinnige bediening.

De canonieke inventaris blijft alle bestaande routes en verschijningsvormen
verantwoorden. Per item volgt expliciet: behouden, samenvoegen naar een
genoemde screenId, redirect/alias, fragment of server-side gesloten. Een
samengevoegde ingang houdt een veilige bestemming, passende rol-/tenantgrens,
hervatting en bewijs; functies of gebruikersrechten verdwijnen niet door een
kleiner schermgetal. Het aantal bereikbare schermen, route-ingangen en
toestanden wordt apart benoemd en overal uit dezelfde inventaris afgeleid.

De eerdere schatting op basis van 243 losse schermmigraties is geen
uitvoeringsprognose meer. Eerst consolideren en de informatiearchitectuur
vaststellen, daarna het werk meten per herbruikbare schermfamilie en journey.
Geen routes verwijderen of schermen herontwerpen vóór Poort 0 en Poort 1.

### Uitvoering

Het definitieve eigenaarsplan van 14 november vervangt de losse
vervolgopdrachten. De eigenaar staat een efficiëntere volgorde toe, zonder
de Definition of Done te verlagen. Oudere voortgangsmetingen hieronder zijn
historie en geen bewijs voor de huidige kandidaat.

1. **Eerst Poort 0:** PR #725 en #727 beschermd afhandelen, mergeboom en
   uitrolstatus verifiëren. Daarna één finale integratielijn vanaf die main.
   Geen schermmigratie in #727 en geen productie-uitrol door deze integratie.
2. **Daarna Poort 1:** één canonieke inventaris met stabiele screenIds,
   eigenaars, launchstatus en migratiematrix. Alle bestaande meetlagen
   consumeren diezelfde inventaris. Geen tweede voortgangsregister en geen
   ontwerp/migratie zolang noemerdrift of eigenaarconflicten bestaan.
3. **Na die basis: verticale tranches per schermfamilie.** Eerst het gedeelde
   component- en contextcontract vastleggen en op een representatieve
   kritieke journey beproeven. Daarna binnen iedere tranche UX-contract,
   DS-migratie, Edge, functionele proeven, toegankelijkheid en Experience
   samen afronden. Poorten 2 t/m 6 behouden hun volledige eindvoorwaarden;
   een groene tranche betekent niet dat een hele poort gereed is. Geen
   afzonderlijke herontwerpronde langs alle schermen, gevolgd door meerdere
   nieuwe rondes voor styling, Edge en herstel. Tijdelijke werkverdeling
   heeft exclusieve bestanden en één integrator; geen autonome varianten.
4. **Externe doorlooptijd vroeg zichtbaar maken.** Eigenaars, benodigde
   besluiten, configuratie en acceptatieproeven uit Poort 7 voorbereiden
   naast de technische tranches. Dit autoriseert geen externe opdracht,
   betaling of livegang. Kandidaatgebonden eindbewijs ontstaat pas op de
   uiteindelijke configuratie en artefactbytes.
5. **Bron bevriezen vóór eindkwalificatie.** Pas bij stabiele bron de
   afgeleide bewijsbestanden verversen, vervolgens alle verplichte checks
   en twee onafhankelijke integrale runs op dezelfde immutable kandidaat.
   Een latere codewijziging maakt nieuw toepasselijk bewijs noodzakelijk.
   Beschermde main en een afzonderlijk getekend GO/NO-GO blijven verplicht.

### Minder dubbel werk tijdens Poort 0

- Eén volledige foutinventaris per gekozen testselectie; reparaties bundelen
  per aangetoonde oorzaak in plaats van telkens stoppen bij de eerste fout.
- Tijdens reparaties de getroffen tests en hun grenzen gericht uitvoeren.
  De bestaande eindselectie, skips/todos-verboden en normen blijven intact.
- Testpersona's hergebruiken. Openbare registratie geeft geen betaalde pas;
  een fixture voor een al betalend lid is geen bewijs van contractsluiting,
  betaling of menselijke Business/Lifestyle-goedkeuring.
- Kleine verklaarde commits behouden; remote CI en afgeleide rapporten niet
  na iedere losse fixture opnieuw starten. Push per gecontroleerde tranche.
- Een diagnostische run waarin de werkboom veranderde geldt uitsluitend als
  foutinventaris, nooit als commitgebonden kwalificatiebewijs.

### Goedgekeurde contractbediening — 14 november 2026

De eigenaar heeft expliciet ingestemd met de grens 155 → 159, uitsluitend
voor `/api/mijn/abonnement/automatisch/betalen`, `/herstel`, `/intrekken` en
`/stand` onder diezelfde automatische abonnementprefix. Dit zijn vier
bestaande-contractrechten, geen vier nieuwe schermen. Nieuwe aanbiedingen en
ondertekening blijven instroom en afzonderlijk uitschakelbaar. Identiteit,
eigen-contractbinding, veilige betaalconfiguratie en opslagpoorten blijven
onverkort gelden; een leesactie mag niets innen of rechten toekennen.

De regressiecontrole bewaakt de zes routes uitputtend en houdt voor alle
andere bedieningsroutes de oude grens 155 aan. Een toekomstige route erft
de uitzondering niet. Deze expliciete keuze is geen algemene toestemming
om normen of meetgrenzen te verruimen. De lokale implementatie is gericht
beproefd: 30 route-/registerproeven, 10 component-/browserproeven en 15
HTTP-/activeringsproeven slagen zonder skip of todo. Ook na een echte
serverherstart met gesloten instroom blijven eigen betalen, herstel en
intrekken werken, zonder dubbele inning; een vreemd account wordt geweigerd.
Daarnaast slagen 86 bredere abonnementsregressies voor onder meer menselijke
toelating, organisatie-/zaakgrenzen, jaarvervolg, verrekening en herstel.
Dit gebruikt een lokale providerfixture en is geen bewijs van een live
betaalrail. De volledige consolidatie en remote checks blijven afzonderlijk.

**Actuele open poort: 0; integrator is eigenaar.** De lokale reparatie van
het contractleespad voorkomt dat `/api/state` lege aanmeldings-/betaallijsten
aanmaakt zonder opslagbevestiging. De gerichte contractgroep slaagt 24/24;
de echte PostgreSQL-ledengidsproef slaagt op een schone testdatabase.
Negen verdere fixturebestanden slagen gericht met 57/57, nul skips/todos.
De volledige diagnostische selectie `test:deel -- --deel=4/4
--zonder-ijkingen --zonder-zware` is afgelopen: 38 bestanden met fouten;
37 daarvan zijn inmiddels gericht groen, inclusief de hierboven benoemde
schakelaarcontrole. De 27 volgende bestanden gaven eerst 223/228 groen;
na herstel van de expliciete historische factuurfixture slaagt die volledige
betrokken factuursaldogroep 6/6. Dit zijn deelruns, geen nieuwe volledige
scherfrun. De resterende mutatiesemantiekcontrole vraagt een verse afleiding
na bronintegratie. Dit is uitsluitend scherf 4, niet de totale
platformachterstand.
De machineleesbare foutinventaris staat in `.release/unit-test-fouten.json`
(14 november, 09:34:46 UTC); de werkboom veranderde tijdens deze diagnose.
De twee gerichte PostgreSQL-opslagbestanden slagen 3/3. De tweeserverproef
GRAND met echte lokale PostgreSQL en Redis slaagt 11/11 na expliciete
testpersona-/clustersleutelvoorbereiding en herstel van gelijktijdige
schaduwmetingen. De meetmerge, requestcommitgrenzen en flushpublicatie slagen
samen 56/56; beheerwijzigingen blijven conflictgevoelig en het meetvenster
verschijnt pas na geslaagde opslag. De alternatieve flushbaan publiceert ook
pas na COMMIT, bewaart later lokaal werk en blokkeert herschrijven bij een
onopgelost publicatieconflict. De echte PostgreSQL-adapterproef slaagt 6/6;
GRAND is na deze verharding opnieuw 11/11 groen. Dit is deelbewijs, geen
groene volledige scherf, APPWERKT of Deep Green.
De resterende testfouten, verplichte PostgreSQL/Redis-runs, beschermde remote
checks en samenvoeging zijn nog open. De inventaris/migratiematrix volgt pas
na de geverifieerde consolidatie; er wordt nog geen schermmigratie gestart.

**Integratietranche 14 november, na PR #725.** De main-commit
`fdb376b90fe7b9e6ffe2f9579d9f532ee3a6e151` is lokaal in de werkbranch
geïntegreerd, met behoud van de Direct-/Service-overdracht en de eigen
chatmodus. Dit is geen samenvoeging van #727 naar main. De bestaande
generatoren hebben conflicterende bundels, route-/functieafleidingen en echte
website-schermafbeeldingen opnieuw opgebouwd. De taalproeven slagen 27/27;
Experience blijft eerlijk `NOT_TESTED` en de inventarisverschillen blijven
voor Poort 1 open.

De eerste CI-scherf is per oorzaak hersteld: expliciete betaalpersona's voor
betaalde functies (29 bestanden), echte identiteitskeuring waar vereist en
een gratis account dat eigen leeftijd en veilige hersteluitleg behoudt. De
gerichte fixture-/accountgroep slaagt 224/224; de aanvullende
identiteits-/reisherkomstgroep 32/32 en de profiel-/communicatiegroep 29/29.
De contactreparatie is nadrukkelijk productiegedrag, geen verborgen testfix:
gratis accounts kunnen over hun eigen aankoop communiceren, geschiedenis
opvragen schept geen klantrelatie, herhaalde orders gebruiken de oorspronkelijke
zaak en oude archieven herstellen geen ingetrokken deelnemers. Onderbroken
historie-import hervat zonder dubbele berichten of veranderde tijdstempels;
een gebleven lid behoudt zijn eigen historische gegevensuitvoer. De gerichte
contact-/identiteitsgroep slaagt 61/61; de twee nieuwe migratieregressies
zijn ook tegen hun foutvariant gezien. De afleidings-/communicatiekernproeven
slagen 75/75. Al deze aantallen zijn lokale deelruns op Node 26, zonder skips
of todos, geen opgeteld platformtotaal of kandidaatkwalificatie.

De tweede gerichte fixturegroep slaagt in deelruns 123/123 en 122/122; de
derde groep (38 bestanden) 220/220. Identiteitskeuring blijft los van betalen,
gratis werknemers en negatieve account-/tenantproeven zijn niet opgewaardeerd.
Historische factuurcorrectie gebruikt een expliciete bestaande factuur en de
echte HTTP-betaalroute (17/17 met factuursaldo); de gezelschapsproeven slagen
3/3. PIN-herstel en beoordelingen bij de eigen afgeronde bestelling zijn als
aparte productreparatie vastgelegd (`d097dafcb`), met 46/46 gerichte
regressies en 2/2 echte PIN-browserproeven. Eigen privacy-inzage is eveneens
een accountrecht, geen betaalrecht (`8270f145f`): de oude fout is eerst
gereproduceerd, een gevulde vreemde kaart blijft ondanks gespoofte IDs dicht.
De aanvullende inzage-, Leerhuis-, kantoor-, refundmeter- en Experience-groep
slaagt 45/45. De refundmeter trekt alleen werkelijk gevonden uitzonderingen
af, met een positieve en negatieve tegenproef; norm en scanner blijven gelijk.
Dit zijn lokale ontwikkelproeven op de gewijzigde boom, niet de vier volledige
CI-scherven en niet samen een platformtotaal.

De oude browserfouten zijn op oorzaak gegroepeerd: betaalpersona's, gratis
identiteitskeuring, inmiddels herstelde eigen accountrechten en afzonderlijke
werk-/privacy-/UI-fouten. Gedeelde fixtures mogen geen betaalrecht aan gratis
medewerkers, kijkers of negatieve persona's geven. Schermproeven draaien pas
na bevriezing van hun tranche, centraal en met begrensde paralleliteit.

De daaropvolgende browsertranche corrigeert 66 browserbestanden en de bestaande
reisketenhelper met expliciete persona's; de helper geeft standaard niemand
een betaalde pas. De leden-/KYC-/Experience-groep slaagt 88/88. De media- en
Office-groep gaf eerst 21/25; de vier herstelde bestanden slagen vervolgens
6/6. Negen bestanden wachten nu op serverexit vóór het opruimen van hun eigen
datamap; de volledige betrokken herproef slaagt 26/26. De aanvraagjourney is
ook met een echte browser op haar eigen PostgreSQL-database geslaagd, inclusief
de server-side uitschakeling en het behoud van resultaatbewijs. Dit is geen
externe betaalrail: het historische factuur-/settlementscenario gebruikt de
lokale Magnaat-testprovider en zaait geen betaald bewijs.

De productreparaties zijn afzonderlijk vastgelegd. Eigen werkbewijzen en
locatietoestemming blijven voor gratis werknemers bereikbaar (`0d27d17e9`):
46/46 gerichte proeven en 8/8 browserproeven. Een werkelijk aanvaarde
gezinsbinding blijft zichtbaar voor het eigen gratis account (`d7157aeb1`),
zonder nieuwe bevoegdheid of Foundation-vrijgave: 26/26 inclusief de
productiepoort. Rahul blijft een globale laag, buiten beide classifiers voor
scherminhoud (`59fac4ea5`); 35/35 met werkelijk openen/sluiten/heropenen op
desktop en mobiel. Werkgeversritten volgen dezelfde actuele account-,
personeels- en centrale contractpoort in route én kern (`4d4313c53`); privéritten,
menselijke goedkeuring en objectgebonden nazorg behouden hun grenzen. De
reisbrowsergroep gaf eerst 83/85; beide gratis werkgeversscenario's slagen
na deze oorzaakreparatie in de gezamenlijke mobiliteitsgroep van 64/64.
Iedere oorzaak is eerst rood gereproduceerd. Deze deelruns zijn niet op te
tellen tot een actuele integrale kwalificatie of Deep Green.

De volledige lokale PostgreSQL/Redis-groep is daarna geslaagd: 60 bestanden,
180 tests, nul fail/skip/todo. Ook de volledige statische controle en build
sloten groen. Deze lokale ontwikkelronde liep tijdens het afronden van
metadata-/buildcommits en is geen immutable eindkwalificatie.

**CI-vervolg op `dc85cfc48`.** De gepushte consolidatie startte een volledige
remote ronde. De statische huisregels slagen, maar de deltapoort weigert vier
registers die vóór de broncommit waren gemeten. Daardoor draaide de remote
PostgreSQL-stap nog niet. De norm meldt bovendien een omvangsbandoverschrijding,
één extra globale kernnaam, zeven te veel ongemeten toetsbestanden en twaalf
nieuwe vermoedens van lege-verzamelingbewijs (twee pasten nog onder de oude
norm). De adversarial-groep meldt geen rollek, maar drie onbekende
503-antwoorden voor bestaande abonnementsbediening. Deze uitslagen blijven
rood totdat de oorzaak en de bijbehorende volledige controle zijn hersteld.

De rolwereld is nu expliciet geïsoleerd op SQLite, met een test-terugkeer-URL,
gesloten nieuwe instroom en zonder geërfde provider-, mail- of databaseverbinding.
De nieuwe regressie is eerst rood gezien; de gerichte rolproeven slagen 21/21.
Dit bewijst de actuele account-/rolpoort en gecontroleerde domeinweigeringen,
niet een echte betaling. Positieve controles versterken de nieuwe lege-lijst-
asserties zonder de meter of norm te veranderen: de zes HTTP-/browserbestanden
slagen 38/38. De pure contact-/mobiliteits-/domeingrensgroep slaagt 32/32.
Contactlijnresolutie heeft een eigen samenhangende module; gedeelde
accountcontrole hoeft geen globale kernexport meer te zijn. Bron wordt eerst
vastgelegd, daarna pas opnieuw gemeten.

**Lokale herproef op bron `8380a6852`.** Alle negen nieuw gemeten
mutatieproeven herkennen een ingebrachte fout; daarna is de bron hersteld.
De vier vuile bewijsregisters zijn opnieuw uit de vastgelegde bron gegenereerd.
De canonieke rolronde, inclusief invoerspoor, bewijst nu 2.055 ledenroutes:
nul rolscheidingsgaten en geen onbekende antwoorden. Negen vooraf benoemde
routes blijven niet meetbaar met deze generieke fixture en tellen niet als
bewijs. Norm, alle 78 statische huisregels en deltapoort slagen lokaal.

Testscherf 2 van de remote ronde faalde op drie achtergelopen registers.
Na regeneratie slagen de betrokken registerproeven lokaal 44/44.
`EXPERIENCEWERKT.json` kreeg uitsluitend een actuele bronhash; 114 apps,
316 schermen, nul bewezen dimensies en `NOT_TESTED` blijven ongewijzigd.
De andere drie remote unit-scherven en schermdeel 1 zijn nog rood;
schermdeel 2 werd geannuleerd. Schermdelen 3/4/5 en alle vier
toegankelijkheidsdelen zijn groen. De resterende fouten krijgen per
oorzaak een begrensde herstelgroep, geen bredere vrijstelling.

**Volledige foutinventaris en tweede hersteltranche.** De remote ronde op
`dc85cfc48` is voltooid, niet groen. CodeQL, WebKit, 1440px en alle vier
toegankelijkheidsdelen slagen. De mislukte 390px-job bevat wel 309 geslaagde
schermcontroles, 17 mobiele inhoudsproeven en 1.542 toegankelijkheidsproeven;
zijn achterliggende `living-world-http`-proef gebruikte nog een gratis
registratie waar een expliciet betaald lid nodig is. Dat onderscheid is
hersteld, niet de productpoort versoepeld. Schermdeel 1 had één mislukte
Gezin-proef bij 286 geslaagde proeven. In het geannuleerde schermdeel 2 staan
ook echte testfouten; annulering geldt niet als verklaring of vrijstelling.

De acht geld-/accountbestanden slagen samen 54/54, nul skip/todo. Een latere
opruimverharding in de bankproef slaagt opnieuw 2/2. De volgende gecombineerde
groep van 27 bestanden slaagt 629/631; uitsluitend twee oude vormprofielen
verwachten nog de weigering van een accountloze sessie. Met een echt gratis
account bereiken zij nu de bedoelde ongeldige uitnodiging (404) en ontbrekend
bevestigingsdoel (400). Die profielen moeten via een echte hermeting worden
bijgewerkt, niet door hun verwachte status met de hand groen te maken.
Geld, navigatie, Travel, Office en media gebruiken bestaande geïsoleerde
betaalfixtures uitsluitend voor de betreffende persoon. Gratis ontvangers,
kantooridentiteiten, gezinsrechten en negatieve account-/tenantcontroles
blijven gratis. Passkey-login verleent geen betaalrechten. Dit zijn lokale
ontwikkelruns, geen opgeteld platformtotaal en geen immutable eindbewijs.

De dertien beschikbare echte routejournalen uit CI-run `43593395245` raken
alle 5.582 huidige methode-/patroonparen: nul onbekende routes en nul gaten.
Deze hermeting bewijst aanroepdekking, niet dat alle genoemde CI-tests slagen;
de bron van de journalen blijft `dc85cfc48`. De opgeslagen routekaart en
overige afgeleide registers worden pas na de bronfreeze vernieuwd.

De gratis Gezin-bediening vraagt een afzonderlijke productreparatie: een
servergebonden gratis account werd in het scherm ten onrechte verborgen.
Ook het wissen van ingetrokken context en het afwijzen van late antwoorden
wordt gericht beproefd. Dit opent geen server-side gesloten Foundation- of
minderjarigenpropositie en telt niet als volledige gezinskwalificatie.

**Vervolgcontrole zonder lokale beheerdersbevestiging.** Alle ontwikkelproeven
lopen expliciet op de aparte Node 26.13.1-runtime; de vervanging van de
systeeminstallatie van Node 24 wacht nog op de eigenaar. De instrumenttranche
heeft 44/44 geslaagde pure regressies. De vier bestaande gezinsbeveiligingssuites
slagen samen 14/14, nul fail/skip/todo. De lokale normvoormeting slaagt zonder
verlaagde grens; dit is geen gedrags- of releasekwalificatie. De zeven
browserfixturebestanden gaven 30/32; één navigatietimeout op `appcel.html`
liet ook de bovenliggende test zakken. Er wordt geen timeout verruimd of
automatische retry toegevoegd: een volledige herproef legt bij herhaling
alleen begrensde, persoonsgegevensvrije navigatiediagnostiek vast. De review
van de Gezin-reparatie omvat ook late volledige accountprojecties,
accountwisseling, intrekken en tokenverversing tijdens een lopend gesprek;
deze begrenzingen zijn afzonderlijk beoordeeld. De volledige app-schilgroep
gaf 9/10: de nieuwe gezinsproef wachtte ten onrechte op een zichtbare maar
lege berichtenlijst zonder hoogte. De proef verstuurt nu eerst via de echte
route een privébericht, bewijst zichtbaarheid en controleert dat ook dit
bericht na intrekken en vertraagde antwoorden niet terugkomt. De gerichte
herproef slaagt 3/3, nul skip/todo. De volledige app-menuherproef slaagt
11/11, nul skip/todo; de navigatietimeout reproduceert niet. De begrensde
diagnostiek blijft behouden en de oude mislukte run blijft verklaard. Dit
vervangt geen verse volledige CI-run. De daaropvolgende volledige
app-schilherproef slaagt 10/10, nul fail/skip/todo, inclusief Gezin,
accountwisseling/intrekking, School, Zorg en Navigatie.

De definitieve frontendbundels komen bytegelijk overeen met hun brondelen.
De buildvolgorde is rood-groen gerepareerd: eerst de definitieve bouwstempel,
dan minify en service-worker, daarna de onverminderd harde beeldbewijscontrole.
Drie pure regressies bewaken stale bewijs en bytegelijke herbuilds. Eén echt
websitebeeld is opnieuw gemeten, twee ongewijzigde beelden zijn hergebruikt.
Een echte herbuild slaagt en verandert nul van 3.098 frontendbestanden.
De taal-/aanmeldgroep slaagt op deze bron 27/27; niet-gemeten talenkwaliteit en
productiegereedheid blijven expliciet onbewezen. De volledige lokale
PostgreSQL-/Redis-groep slaagt opnieuw: 60 bestanden, 180 tests, nul
fail/skip/todo. Tijdens die ontwikkelrun werden nog bouw-/bewijswijzigingen
vastgelegd; het rapport meldt daarom terecht `boomVuil: true` en is geen
immutable eindkwalificatie.

De definitieve antwoordvormhermeting op broncommit `49eb24cfb` is schoon:
409/409 meetbare profielen, geen onbereikbare route of ontbrekende meetrol.
Vier onwaarneembare historische profielen blijven als zodanig gemarkeerd.
Generator en wacht delen nu expliciet de synthetische, ongebonden
toestelsleutelopstelling; de verplichte productiepoort blijft ongewijzigd.
Dit herstelt een meetverschil dat anders werkende antwoorden door weigeringen
zou hebben vervangen. Geen bestaande 200, sleutel of dragend veld verdwijnt.
De twee balieprofielen bereiken met een medewerker-op-naam de invoercontrole;
de gratis accountprofielen bereiken de bestaande uitnodigings-/ceremoniegrens.
De volledige instrumentgroep slaagt daarna 448/448, nul fail/skip/todo.
De geïmporteerde routeunie vermeldt nu haar dertien bronbestanden en hashes,
broncommit `dc85cfc48` en `kwalificatie: NIET_VASTGESTELD`: aanroepdekking
maakt een oude rode CI-ronde niet alsnog tot een groene kandidaatkwalificatie.

Automatisch samenvoegen op #727 is uitgezet: de vier beschermde checks alleen
wachten niet op alle aanvullende scherm- en dekkingsuitslagen. De integrator
controleert de volledige ronde en kandidaatboom vóór een normale beschermde
merge. Geen productie-uitrol is gestart.

Nog open: een verse volledige vierdelige suite, remote PostgreSQL/Redis,
schermproeven en beschermde remote checks. De uit #725 overgenomen Direct-/Service-start is
nog niet bewezen tegen een verloren antwoord met herhaling; dat herstelpunt
blijft zichtbaar en wordt niet als idempotent afgevinkt. De systeemvervanging
van Node 24 wacht apart op macOS-beheerdersgoedkeuring; dit blokkeert de
repo-proeven met de geverifieerde tijdelijke Node 26 niet.

*Eigenaarsbesluit van 11 oktober 2026. Dit document legt het besluit vast, de
grenzen die eruit volgen, de vier werkstromen die het uitvoeren, en de
inventaris die zegt wat er binnen de scope valt. Het is LEIDEND voor de verdere
ontwikkeling van RTG.*

Let op de naam. `afbouw` is in dit huis al bezet door de releaseketen
(`npm run afbouw:software`, `scripts/afbouwoordeel.js`: *is deze commit
bewezen?*). Dit document gaat over iets anders, namelijk over de SCOPE van wat
er nog gebouwd en bewezen wordt, en heet daarom het afbouwPROGRAMMA. Het woord
`toezegging` is ook bezet (een financiële belofte van het mecenaat in de
geldgraaf, `POLITIEK.md` par. 0), dus in code heet de inventaris
`toezegklassen`.

## 0. Het besluit

> **Het doel: alles wat RTG daadwerkelijk heeft toegezegd volledig ontwikkelen,
> integreren en bewijzen. Niet alles wat ooit in een document is genoemd.**

De eigenaar koos optie D: het volledige ontwikkelprogramma, met meerdere agents
en parallelle werkstromen waar dat technisch verantwoord is, en met een
gecontroleerde uitvoering van A, B en C naast elkaar. Na het vastleggen begint
de uitvoering. Dit is geen nieuwe audit- of documentatiefase; elke ronde levert
een meetbare softwareverbetering op.

## 1. De drie grenzen, definitief

Dit zijn harde architectuur- en productgrenzen. Ze gaan voor elke functie: waar
een functie botst met een grens, vervalt de functie (de regel van `LEVEN.md`
par. 2, hier huisbreed).

1. **Scope.** Alleen toegezegde functionaliteit wordt gebouwd. Wat afgewezen is
   blijft afgewezen, met de grens die het afwees (het `Asset`-, `Moment`- en
   `Career`-object, de `humans`-tabel, een score of ranglijst op een mens, de
   fanladder, `EXECUTE_LOW_RISK`, de overtuigings-API, een token op een publieke
   chain). Wat een besluit of een externe voorwaarde vraagt, blijft geblokkeerd
   tot die voorwaarde AANTOONBAAR vervuld is. `LEVEN.md` en de huisregels uit
   `CLAUDE.md` blijven leidend.
2. **Integratie.** De vier werelden (LivingOS, WorkOS, TravelOS, FoundationOS)
   houden hun eigen domeingrenzen en gegevensverantwoordelijkheid. Integratie
   gebeurt via projecties (de vorm van `kern/levensgraaf/graaf.js`) en via
   platformvermogen (identiteit, bevoegdheid, envelop, uitvoering, bewijs), nooit
   via één gedeeld datamodel. Privacy, toestemming, bevoegdheid en bewijs blijven
   verplicht.
3. **Menselijke regie.** Geen stilzwijgende overdracht van werkgegevens,
   privébudgetten of andere gevoelige informatie. Wat een tweede persoon bereikt
   (uitnodiging, bericht, boeking, betaling) wordt klaargezet en een mens
   bevestigt. Geld verlaat het huis nooit automatisch.

## 2. De bewijsregel, en wat er niet mag

**Geen enkele agent markeert een product als voltooid op basis van alleen eigen
toetsen of documentatie.** Het bewijs moet reproduceerbaar zijn via de bestaande
meetinfrastructuur: `APPWERKT.json` (`scripts/appwerkt.js`, de acht bewijzen uit
`BETROUWBAARHEID.md`) en de ketenproeven (`tafelproef`, `ritproef`,
`toelatingsproef`, `adamproef`, `lusproef`, `momentproef` en wat erbij komt).
Een bewijs dat je weglaat leest als een bewijs dat je haalt; daarom staat wat
niet gemeten is er met de reden (`GEEN_FIXTURE`, `NIET_GETEST`, `openBekend`,
`nietGebouwd`).

Er komt geen schijnfunctionaliteit: geen knop die niets doet, geen mockresultaat
op een echt scherm, geen backend die niet is aangesloten, en geen AI die beweert
iets gedaan te hebben. En er wordt niets herbouwd wat er al is: aansluiten, niet
uitvinden — en een nieuwe naam wordt eerst tegen de code gehouden.

## 3. Wat dit besluit sluit: de testwereld wordt gebouwd

`BETROUWBAARHEID.md` par. 4 en par. 7 stap 4 zeiden dat de gecontroleerde
testwereld *een besluit vraagt*. **Dat besluit is hiermee genomen: bouwen.**
De vorm ligt al vast en verandert niet: een simulatie-adapter vervangt de rail,
nooit de poort (`MAGNAATLAB.md`); elke adapter heeft een grendel die fail-closed
is; geen vlag in de productieweg; en een simulatie mag nooit een handeling laten
slagen die in het echt niet zou slagen. Daarmee gaan bewijs 3, 5 en 7
(voltooibaar, persistent, herstelbaar) open. Werkstroom B voert het uit.

In de inventaris staat dat als correctie in `TOEZEGKLASSEN.json`: de regel van
par. 7 stap 4 is daar `toegezegd`, met dit besluit als reden. Andere open punten
in `BETROUWBAARHEID.md` (bellen/video in een headless browser, de acht bewijzen
per belofte) blijven wat ze waren.

## 4. De vier werkstromen

| werkstroom | wat | werkterrein |
|---|---|---|
| A — besluit en inventaris | dit document, en de klassering van de toezeggingen in het bestaande completion-register | `AFBOUWPROGRAMMA.md`, `TOEZEGKLASSEN.json`, `scripts/lib/toezegklassen.js`, het blok `toezegklassen` in `APPWERKT.json` |
| B — testwereld | de ontbrekende testinfrastructuur uit `BETROUWBAARHEID.md` par. 4, zodat alle acht bewijzen meetbaar worden; eerst een kleine representatieve keten, dan breder; alleen geïsoleerde testdata en veilige simulaties voor externe effecten | adapters naast de echte rails, `scripts/` |
| C — integratieproef | de Rome-keten als echte ketenproef over FoundationOS, WorkOS, TravelOS en LivingOS; elke open schakel met oorzaak, eigenaar en benodigde oplossing; schakels sluiten zodra de voorziening er is | een ketenproef in de vorm van `scripts/tafelproef.js` |
| D — productafbouw | bestaande, onafhankelijke producten afmaken waarvoor geen nieuw architectuurbesluit en geen ontbrekende testvoorziening nodig is; voorrang voor werk dat bestaande gebruikersketens werkelijk sluit | per product |

## 5. Coördinatie

- Eén bestaande architectuur en één completion-register: `APPWERKT.json`. De
  inventaris staat daarin als blok, niet ernaast.
- Geen conflicterende wijzigingen tussen agents: elke werkstroom blijft binnen
  zijn werkterrein en hergenereert geen registers die niet van hem zijn.
- Geen omzeiling van veiligheidsgrenzen, en geen automatische merges zonder de
  vereiste controles. Mergen blijft mensenwerk (`ONDERHOUD.md`).
- Elke ronde rapporteert bewezen voortgang (een meting die bewoog), niet alleen
  ontwikkelactiviteit, en registreert de resterende afhankelijkheden en
  blokkades.
- Een poort bewijst alleen zijn eigen bereik (`LAT.md` regel 17): zeg welke poort
  groen staat en wat niet bevestigd is.

## 6. De inventaris: vier klassen

| klasse | wat het betekent |
|---|---|
| `toegezegd` | het huis heeft het beloofd; het wordt gebouwd, geïntegreerd en bewezen met de acht bewijzen |
| `afgewezen-met-grens` | het komt er niet, en de grens die dat zegt staat erbij |
| `vraagt-besluit` | geblokkeerd tot een besluit van de eigenaar aantoonbaar genomen is |
| `extern` | geblokkeerd tot een voorwaarde buiten de code aantoonbaar vervuld is (juridisch, vergunning, certificering, leverancier, netwerk, sleutel) |

De klassen zijn gesloten; `scripts/lib/toezegklassen.js` weigert elke andere.

**Hoe hij gelezen wordt.** Deterministisch waar het kan. De richtingsdocumenten
dragen per onderdeel al een stand (staat, een stap weg, vraagt een besluit,
jaren weg), in een tabel met een stand-kolom, als vetgedrukte cel in een
tabelrij, of achter een kop. Die worden gelezen met de letterlijke regel als
citaat, plus bestand en regelnummer. De stand bepaalt de klasse: staat, een stap
weg en jaren weg zijn `toegezegd` (de stand blijft erbij als tweede as, want
"jaren weg" is toegezegd maar afhankelijk), vraagt een besluit is
`vraagt-besluit`. Een markering in lopende tekst wordt NIET gelezen, omdat daar
niet af te lezen is over welk onderdeel hij gaat; die worden geteld en niet
geraden.

**Wat een oordeel vraagt, staat in `TOEZEGKLASSEN.json`.** Afgewezen en extern
zijn geen markering maar een oordeel. Dat bestand is met de hand en met opzet
klein, en elk item draagt een citaat dat LETTERLIJK op een regel van zijn
document moet staan. Staat het er niet meer, dan is het item rot: het telt niet
stil mee, het staat in `rot`, en `test/toezegklassen.test.js` zakt. Een
geblokkeerd item zegt welke voorwaarde aantoonbaar vervuld moet zijn. Valt een
item op dezelfde regel als een gelezen markering, dan wint het besluitbestand.

**De stand bij lezing** (levende getallen uit `APPWERKT.json`, bijgehouden door
`npm run getallen`): over <!--getal:toezeg.documenten-->188<!--/getal-->
documenten zijn er <!--getal:toezeg.toegezegd-->938<!--/getal--> onderdelen
`toegezegd`, <!--getal:toezeg.afgewezen-->20<!--/getal-->
`afgewezen-met-grens`, <!--getal:toezeg.besluit-->94<!--/getal-->
`vraagt-besluit` en <!--getal:toezeg.extern-->10<!--/getal--> `extern`.
Daarnaast liggen er <!--getal:toezeg.proza-->238<!--/getal--> markeringen in
lopende tekst die bewust niet zijn gelezen.

**Wat hij niet is.** Geen tweede belofteregister: `BELOFTE.json` zegt of de
BESTANDEN achter een belofte bestaan, deze inventaris in welke KLASSE een
onderdeel valt. En geen bewijs: `toegezegd` met stand "staat" is wat het
document beweert. Bewezen is het pas via de acht bewijzen of een ketenproef.

Draaien: `npm run appwerkt:inventaris` werkt alleen het blok bij, zonder
browser, en laat elk ander veld van `APPWERKT.json` byte voor byte staan;
`npm run appwerkt:inventaris:controle` zakt als het blok achterloopt op de
documenten, een citaat rot is of een klasse buiten de vier valt. Een volle
meting (`npm run appwerkt`) schrijft het blok gewoon mee.

## 7. Wat geblokkeerd is

De volledige lijst staat in `APPWERKT.json` onder
`toezegklassen.geblokkeerd`, per item met citaat, reden en voorwaarde. De
geblokkeerde items uit het besluitbestand:

| onderdeel | klasse | voorwaarde |
|---|---|---|
| doneerknop en incasso (`GIFT.md`) | vraagt-besluit | besluit 2 van GIFT.md genomen en de giftstand open met wallet en vorm |
| verborgen dwangmodus met tweede pincode (`HDI.md` par. 5.7) | vraagt-besluit | threat model, en het besluit om hem heel te bouwen |
| B7, vergeten tegenover collectieve kennis (`VERDER.md`) | vraagt-besluit | de eigenaar kiest een van de twee opties |
| uitbetalen aan een mens, CAR-01 (`MENSNETWERK.md`) | vraagt-besluit | het juridische besluit, na GIFT.md |
| de acht bewijzen per belofte (`BETROUWBAARHEID.md` par. 7 stap 6) | vraagt-besluit | welke ingangen samen een belofte vormen |
| ANBI-status van de RTFoundation (`GIFT.md`) | extern | beschikking van de Belastingdienst |
| juridische toets machtigingstekst (`GIFT.md`) | extern | een jurist |
| eigen betaaltoken buiten het gesloten circuit (`TOKEN.md`) | extern | EMI-vergunning bij DNB of een vergunninghoudende EMI |
| externe security-audit en pentest (`PRODUCTION.md`) | extern | rapport van een externe auditor |
| echte betaalcertificering (`PRODUCTION.md`) | extern | betaalprovider en PCI-scope |
| juridische validatie van het tijdbeleid (`VRIJHEID.md`) | extern | een arbeidsjurist |
| rechtspersoon en statuten DemocratieOS (`POLITIEK.md`) | extern | notaris en jurist; een echte partij pas na groene fase B en C, en niet die van de oprichter |
| OSM-bouwer buiten Nederland (`KAARTEN.md`) | extern | een bouwomgeving die de bron mag ophalen |
| vertrouwde sleutellijst op het toestel (`TOESTEL.md`) | extern | een ondertekeningssleutel bij een mens |
| ondertekende modelbytes uit de bron (`TOESTEL.md`) | extern | toegang tot de oorspronkelijke bron |

Daarnaast draagt de inventaris de onderdelen die een document zelf als "vraagt
een besluit" markeert. Een deel daarvan is inmiddels besloten in een ander
document, en dat is een eerlijke beperking van deze meting: het document dat de
markering draagt, is de bron. Een correctie hoort in dat document of als item in
`TOEZEGKLASSEN.json`, nooit stil in de telling. Een voorbeeld dat al bekend is:
`CLAUDE.md` zei dat het genre voor een extern reisbureau niet bestond, terwijl
`TRAVELCOMMERCE.md` par. 9b het op 10 september 2026 bouwde. Daarom staat het
niet bij de geblokkeerde items.

## 8. De eindtoestand

**<!--getal:toezeg.onderdelen-->114<!--/getal--> onderdelen in `APPWERKT.json`
is de huidige registerbasis, niet het definitieve aantal.** Het register meet per
onderdeel uit `MAPPEN`, en die lijst groeit wanneer er een toegezegd onderdeel
bij komt. Het programma is af wanneer:

1. elk onderdeel in de klasse `toegezegd` gebouwd en geïntegreerd is;
2. elk onderdeel uit `MAPPEN` alle acht bewijzen haalt op BEWEZEN, gemeten door
   de bestaande infrastructuur en niet door een eigen toets;
3. elke relevante keten gesloten is in een ketenproef, of een open schakel
   draagt met oorzaak, eigenaar en voorwaarde;
4. elk `vraagt-besluit`- en `extern`-onderdeel er nog staat met zijn voorwaarde,
   tot die aantoonbaar vervuld is, en elk `afgewezen-met-grens`-onderdeel
   afgewezen blijft.

## 9. Wat deze inventaris (nog) niet kan

- Een onderdeel uit een document is nog niet gekoppeld aan een rij van
  `MAPPEN`. Welke documentonderdelen samen één functie vormen, staat nergens in
  de code; dat verzinnen zou een lijst opleveren die stelliger is dan wat het
  huis weet (dezelfde reden als `BETROUWBAARHEID.md` par. 7 stap 6).
- Markeringen in lopende tekst en standwaarden buiten de vier (gedekt, proven,
  half) worden geteld en niet gelezen.
- "toegezegd" komt uit het document. Of het onderdeel er werkelijk is, zeggen de
  acht bewijzen en `BELOFTE.json`, niet deze inventaris.

## 10. Het integrale V1-concept (18 oktober 2026)

De eigenaar legde op 18 oktober 2026 een integraal bedrijfs- en technologieconcept
voor ("RTG · Het soevereine digitale bedrijf"). Het is een ontwerp, geen nieuw
register: wat eruit vastligt staat hier, de werkwijze staat in `CONSOLIDATIE.md`
(één integratiebranch, geen merges naar main tot V1), en wat het voor later
noemt staat in `TOEZEGKLASSEN.json`. Er komt geen apart document naast dit
programma.

**Einddefinitie van V1.** RTG V1 is niet af wanneer alle code aanwezig is, maar
wanneer een onafhankelijke beoordelaar aan de hand van reproduceerbaar bewijs kan
vaststellen dat de afgesproken taken veilig, bevoegd, betrouwbaar, herstelbaar en
operationeel beheersbaar zijn, en de onderneming de verantwoordelijkheid
daadwerkelijk kan dragen. In de code betekent dat: `npm run productie:status`
geeft `READY` (of, na besluit B2, het afzonderlijke `READY_ZONDER_RAIL`) op één
ondertekende kandidaat, met een geslaagde staging-repetitie en rollbackproef.

**Stopcriteria.** Geen go-live bij ontbrekende kritieke bewijzen, onbeheerde
secrets, een ongeteste rollback, een onduidelijke geldstroom of een onrechtmatige
gegevensverwerking.

**Productgrens.** De 114 onderdelen in `APPWERKT.json` zijn de toetsbare baseline
van V1. Er komen geen nieuwe domeinen bij tot de V1-gaten gesloten zijn.

**Wat het concept voor na V1 noemt.** Het Zaakdoos-netwerk met nodeklassen en federatie (fase B), multi-regio (fase C) en het ecosysteem voor derden (fase D) zijn geen V1-werk.
Ze staan als `vraagt-besluit` in `TOEZEGKLASSEN.json` en blijven dicht tot de
eigenaar ze na een bewezen V1 openzet.

**Open besluiten voor V1** (de bron per punt is `RELEASEKANDIDAAT.md` par. 1):
V1 met of zonder geld (B2/B3), SMS of bewust uit (B5), de image-scanner (B6), het
IBAN van de RTFoundation (B7), het e-mailadres van de eigenaar, de oude
kaartcodes (cadeaukaart 24 bits, opwaardeerkaart 96 bits), PR #661, en de scope
van de overlappende productwerk-PR's #672 tot en met #677.

## 11. Premium Ready (eigenaarsbesluit 20 oktober 2026)

De afbouw richt zich op professioneel bruikbare taken, niet op een grotere
catalogus. De nulmeting op `48623e2020015aa6cfaa93b4b41f365c6decc5aa`
beoordeelt de integratiewerkstand als **ORANJE, niet vrijgaveklaar**. Binnen de
onderzochte scenario's hebben 9 van 114 onderdelen acht bewijzen; 12 hebben
geldig gekoppeld bevoegdheidsbewijs. Dit is een historische meting en geen
automatische status van latere commits. De auditbestanden blijven behouden.

Zes verplichte poorten, in afhankelijkheidsvolgorde:

| poort | sluitvoorwaarde | bestaande bewijsbron / voorziening |
|---|---|---|
| Architectuur | nul verboden koppelingen, geen nieuwe schendingen, aantoonbare reductie van geprioriteerde schuld | architectuurgraaf, normcontrole, CONSOLIDATIE |
| Functionaliteit | alle onderdelen met realistische complete taakscenario's en acht geldige bewijzen | APPWERKT, voltooiproef, AFBOUWPROGRAMMA |
| Veiligheid | object-, rol-, organisatie- en accountisolatie, privacy-overdracht, geld onder retries/crashes/meerdere workers bewezen | IDOR, ROLPROEF, BEVOEGD, financiële contract- en herstelproeven |
| Premium UX | inhoudelijke taakdiepte, Heritage, mobiel/PWA, toegankelijkheid en menselijke taakbeoordeling | bestaande ontwerpcontroles, browser/a11y-proeven en gebruikersbewijs |
| Betrouwbaarheid | herhaalbare fixtures en tijdgrenzen, volledige groene regressie op dezelfde kandidaat | bestaande testrunner, CI en herstelproeven |
| Productiekwalificatie | exacte kandidaat, staging/rollback, operationele repetitie en eigenaar-go/no-go | bestaande releaseketen en productie:status |

**Gebouwd, bewezen en vrijgaveklaar zijn verschillende uitspraken.** Aanwezige
code is geen bewijs. Een scenario met een synthetische provider is geen bewijs
voor de echte externe rail. Acht appbewijzen vervangen geen premium UX-review
of platformkwalificatie. Niet-toepasselijk vereist een gemotiveerde scope;
ontbrekend bewijs is nooit niet-toepasselijk of geslaagd.

Uitvoering: eerst meetfouten en niet-determinisme, daarna kritieke
veiligheidsgrenzen, architectuurschuld, appkwaliteit, wereldketens en volledige
kwalificatie. Onafhankelijke werkzaamheden mogen naast elkaar; onveilige
financiële of autorisatieafhankelijkheden worden niet doorgeschoven.

De permanente kwaliteitsweergave wordt een projectie op de bestaande
platformregister-/bewijsvoorzieningen. APPWERKT blijft de appbewijsbron;
er komt geen tweede appinventaris of handmatig groen register. Toon de
onderzochte commit, versheid, scope, geslaagd/gefaald/ontbrekend/niet-toepasselijk
en afzonderlijk de lanceerbare kern en het volledige platform. Premium UX en
operationele proeven zonder bron staan expliciet als ontbrekend bewijs.

### Eerste herstelronde — in uitvoering

- Menselijke foutbeoordeling: verklaarde configuratie-503 onderscheiden van
  kale serveruitval; netwerkuitval niet verbergen achter ontbrekende weigeringen.
- Vluchten: zichtbare gegevensdialoog aan de geweigerde handeling koppelen;
  geen algemene uitzondering voor 428.
- Vonk: identiteiten in de fixture deterministisch kiezen en bewijzen dat
  blokkeren werkelijk slaagt vóór het crashherstel wordt beoordeeld.
- Verblijf: bestaande klokvoorziening en bedrijfstijdzone gebruiken, met
  middernacht- en zomertijdtegenproeven.

Deze ronde is niet de volledige determinismekwalificatie. Testuitslagen worden
pas geldig verklaard met hun exacte codeversie en uitvoer; de historische
9/114 wordt niet handmatig verhoogd. Geen normverlaging, merge naar main of
productie-uitrol volgt automatisch uit dit besluit.

### Gemeten voortgang en resterende grenzen

De lokale volledige Node-ronde op
`498c5f8fdc29de7c8af80c170f2da330e3a58402` is voltooid: **19.946 tests,
19.810 geslaagd, 85 mislukt, 51 overgeslagen**, geen annuleringen.
`SUITE.json` bewaart de exacte commit en uitslag. Dit is geen CI-equivalente
kwalificatie: de omgeving gebruikte Node 24.18 op Darwin arm64 terwijl
`.nvmrc` Node 26 voorschrijft; benodigde Rust-, PostgreSQL-, Redis- en
loopbackvoorzieningen waren niet volledig aanwezig. Geen skip telt als bewijs.

De vervolgreparatie maakt bevoegdheidsbewijs methodegebonden: een GET kan
geen POST op hetzelfde pad bewijzen. Iedere bekende niet-GET-methode vraagt
eigen IDOR- en rolbewijs. Methoden die in beide bronregisters ontbreken blijven
een expliciete inventarisatiegrens. De suiteplanner laat zijn volledige
JSON-uitvoer uitlezen voordat hij afsluit; afgebroken uitvoer op 64 KiB was
een gereproduceerde meetmotorfout. De gecombineerde gerichte contractproeven
slagen lokaal (27 tests, geen skips); een andere agent heeft deze diff beoordeeld.

De padaliasfout in de versheidsmeter is vervolgens hersteld: dezelfde fysieke
wortel wordt consequent herkend, ontbrekende paden blijven invoer, en een
onoplosbaar pad of een externe/directorysymlink kan geen vals actueel bewijs
geven. De gecombineerde onafhankelijke herhaling van meter-, planner- en
versheidsproeven slaagt lokaal: **63 tests, geen fouten of skips**. Dit is
gericht herstelbewijs op de werkstand na bovenstaande volledige ronde,
geen nieuwe volledige suiteuitslag.

Vervolgvolgorde binnen deze fase: de voorgeschreven testomgeving reproduceren;
overige failures inhoudelijk
classificeren en reproduceren; daarna dezelfde volledige kandidaat herhalen.
Vervallen registers worden niet blind herstempeld. De 102 historische
bevoegdheidsbewijsgaten, premium UX, complete ketens en operationele
kwalificatie zijn hiermee nog niet gesloten. Productievrijgave blijft apart.

### Vervolgmeting met voorgeschreven runtime

De geïsoleerde lokale testomgeving gebruikt nu Node 26.12.0, de bestaande
gepinde Rust 1.97.1-toolchain, PostgreSQL 16.14 en Redis 7.4.11. Downloads zijn
tegen de officiële hashes gecontroleerd; de projectdependencies en de
systeeminstallatie zijn niet gewijzigd. De native motor is uit de bestaande
bron gebouwd. PostgreSQL en Redis draaien uitsluitend op lokale testpoorten,
met een afzonderlijke wegwerpdatabase per PostgreSQL-testbestand.

Op de schone kopie van `4961acbcc9618f0385b8c2230875d0333b882736`:

- PostgreSQL: alle 46 bestanden, **119 tests geslaagd, nul skips**; bewijs via
  de bestaande `scripts/pgtoetsen.js` en zijn `pg-bewijs.json`.
- Native geld-, Capability Graph-, Sentinel- en Redis-kanarieproeven:
  **28 tests geslaagd, nul skips**.
- De bestaande 63 meterregressies slagen ook onder Node 26.

De volgende gerichte reparaties zijn op de integratiewerkstand uitgevoerd:

- De V8-meter vergelijkt fysieke bronpaden; een padalias mag geen echte
  takken laten verdwijnen. Een lege takkenmeting levert nooit 100% op.
  Bestaande drempels blijven intact; referentie-uitkomsten 5/6 en 15/18 zijn
  opnieuw bewezen.
- Sport-, Media- en Vluchten-tests volgen de bestaande absolute API-paden.
  Echte helpers bewijzen methode, actor, body, gegevenspoort en hervatten;
  prefix- en autorisatiemutaties worden afgewezen. Dit is geen browserbewijs.
- Consent-bronverwijzingen volgen de bestaande modulesplitsing. Arrival
  vermeldt zichtbaar dat statusdeling én opgegeven reserveringswensen nog
  buiten centrale intrekking vallen. Stop delen is geen passintrekking;
  ontbrekende centrale consentintegratie blijft open werk.
- Het registervoorstel behoudt bestandsvalidatie, draft-PR en menselijke
  mergecontrole, maar werkt ook met lege arrays op de lokale Bash. De
  lowercase-tegenproef botst niet meer met een uppercase-bestand op macOS.

Deze reparaties slagen gezamenlijk in **93 Node 26-tests, nul skips**.
De consent-/Arrival-serverregressie slaagt met 20 tests. Een afzonderlijke
routeproef slaagt met 37 tests en observeert alle 14 eerder ontbrekende
routeverwijzingen. Het oude DEKKING-register was achterhaald; het wordt niet
vervangen door een als volledig gepresenteerde deelmeting. De routeproef bevat
nu ook succesvolle menselijke terugbetalingsafhandeling, 401/403, gelijktijdige
herhaling en herstart zonder dubbele financiële verwerking. Die laatste proef
gebruikt één server en synthetische JSON-opslag, en bewijst dus niet de nog
vereiste volledige Directpay-providerketen over meerdere workers.

Open omgevingsgrens: de bestaande auditankerproeven vereisen 127.0.0.2; die
loopbackalias ontbreekt lokaal en toevoegen vereist macOS-beheerdersrechten.
Er is geen alternatief in productcode gezet en geen proef overgeslagen om dit
groen te maken. De complete Node-suite is nog niet opnieuw op deze nieuwste
werkstand gekwalificeerd; de oudere rode SUITE.json blijft zichtbaar. De
overige registerafwijkingen, appbewijzen, UX en releasepoorten blijven open.

### Deep Green — uitvoering vanaf 20 oktober 2026

Het eigenaarsbesluit is uitvoeren: eerst de volledige herhaalmeting, daarna
gedeelde oorzaken in risicovolgorde herstellen. De bestaande registers blijven
leidend; er komt geen tweede afbouwadministratie. Veiligheid en transacties,
appketens, meetbetrouwbaarheid/architectuur en premium UX kunnen onafhankelijk
voortgaan. Publieke uitrol en merges vallen niet onder deze uitvoering.

De volledige Node 26-ronde draait op de afzonderlijke, vastgelegde werkboom
`c10c930cb801cd84b7e13ce6d7c0382ffdf509d3`, met de bestaande runner en
geïsoleerde PostgreSQL-databases. Reparaties tijdens die ronde veranderen zijn
meetbasis niet. Een lopende ronde is geen groene uitslag.

De eerste onafhankelijke controle vond twee fouten in de gezinsbevoegdheidsmeter:
een serverfout kon als afscherming tellen en één gescheiden paar kon een
onbeslist of anoniem toegankelijk paar laten meeliften. De meter eist nu voor
ieder paar een succesvolle eigenaar en expliciete 401/403 voor beide andere
actoren; redirects worden niet gevolgd. Anonieme toegang is een defectkandidaat
voor inhoudelijke beoordeling, niet automatisch bewijs van een privacylek.
Een verhullende 404 zonder eigen contract blijft onbewezen. B's toegang tot
zijn eigen object wordt nog niet afzonderlijk gecontroleerd; die beperking
staat expliciet in de bron en het register.

De browserhermeting op de gewijzigde werkstand levert 8 BEWEZEN en 106
NIET_GETEST op. Herhaling op een schone kopie van commit `3452188104` geeft
dezelfde telling, nu met `boomVuil: false`. Dit is deelbewijs, geen
releasekwalificatie. Vier eerdere gezinsbewijzen vallen terecht terug;
IDOR.json en ROLPROEF.json zijn bovendien vervallen en moeten op een schone
codeversie opnieuw worden gemeten. De auditwaarde 12/114, het oude opgeslagen
register (15/114) en deze werkstandmeting zijn verschillende meetbronnen.
APPWERKT wordt niet met deze telling handmatig bijgewerkt.

De volledige ronde ontdekte ook een regressie van de vorige herstelset:
de lokale CI-ontleder herkende Bash-arrayaanvulling (`+=`) niet. De bestaande
toewijzingsherkenning ondersteunt die syntax nu; volgende testopdrachten en
onbekende opdrachten blijven afzonderlijk zichtbaar. De gerichte CI-/Bash-proef
slaagt met 23 tests. De aangescherpte bevoegdheidsproef slaagt met 8 tests.

De 17 eerdere registerfailures betreffen 15 bronfamilies. Herdruk is niet
automatisch herstel: EDGEKAART mist indirecte fetchpaden en DOORBELASTING toont
een extra niet-volgbare geldvorm. Eerst de inhoudelijke oorzaak beoordelen,
dan alleen betrokken afdrukken hernieuwen. Websitebeelden vragen echte nieuwe
browserbeelden. Documentgetallen volgen als laatste hun bronregisters.

Volgende afhankelijkheden: de volledige suite afmaken en classificeren,
Directpay met twee echte processen en crashvensters bewijzen, de rol- en
objectproeven vernieuwen, daarna APPWERKT en kritieke ketens opnieuw meten.
Premium UX, architectuurreductie en operationele kwalificatie blijven
afzonderlijke vereisten. Geen totaalscore of groene platformstatus zonder
volledige, reproduceerbare bewijzen op de releasekandidaat.

#### Uitkomst van de volledige herhaalmeting

De ronde op `c10c930cb8` is afgerond: **20.036 tests, 19.987 geslaagd,
43 mislukt, 6 overgeslagen, 0 geannuleerd**. De 46 PostgreSQL-bestanden
slagen volledig. SUITE.json bewaart deze rode uitslag met schone bronstempel.
De eerdere Node 24-ronde had 85 failures en 51 skips; verschillen in omgeving
en testset maken dit geen bewijs dat precies 42 productfouten zijn opgelost.
Van de 43 failures betreffen 13 de ontbrekende loopbackalias, twee de inmiddels
herstelde CI-ontleder en drie vaste wachttijden in browsertests. De overige
bevindingen omvatten registeractualiteit, broncitaten en schermeigenaarschap;
hun inhoudelijke beoordeling blijft nodig.

De bestaande rolproef is op schone code `3452188104` opnieuw uitgevoerd:
4.514 routes, 9.369 pogingen, geen verkeerde rol binnengelaten en geen gevonden
gegevenslek in de weigeringen. Mechanismen die deze proef niet kan toetsen
(zoals objecteigenaarschap en lichaamssleutels) blijven expliciet buiten het
bewijs. De objectproef heeft afzonderlijk 2.630 ledenroutes, 1.273 zaakroutes,
84 werkplekroutes en 130 werkruimteroutes gemeten, met onbereikbare routes
zichtbaar in IDOR.json.

Eén walletbevinding uit die objectproef is met twee echte HTTP-testaccounts
onderzocht. De 409 bij de tegenpoging was een gewijzigde body onder dezelfde
herhaalsleutel. Met een verse sleutel werken verzonnen objectvelden eveneens:
B koopt voor zijn eigen wallet, A blijft ongewijzigd, en een echte
inwisselhandeling op A's munt-id geeft B 404. De bestaande idempotentiepoort
weigert ook dezelfde betaling voor een andere zaak. Dit specifieke oordeel
is onafhankelijk gecontroleerd en in de bestaande NAGEKEKEN-lijst gekoppeld
aan `test/zorgwallet.test.js`. De oorspronkelijke verdachte meting blijft
bewaard; zij wordt niet handmatig groen geschreven.

De Edge-scanner herkent nu ook eenduidige directe fetch-helpers. De vijf
nieuwe tegenproeven bewaken onder meer shadowing, generatorbindings,
scriptgrenzen en inerte scriptblokken. Het is een begrensde statische
meting, geen algemene callgraph of bewijs van succesvolle netwerkuitvoering.
Na herijking van uitsluitend EDGEKAART.json op schone code `0c6b2fd787`
slagen alle 12 Edge-kaarttests. De vijf tegenproeven zijn daarin inbegrepen.

De Directpay-proef met twee processen is nog een niet-gekwalificeerde
testuitwerking: de aanvraag voor lokale uitvoering is geannuleerd, zodat
geen PG-run heeft plaatsgevonden. Zij telt niet als gesloten financieel
bewijs en is nog niet aangesloten op de bestaande PG-testlijst. Geen
productdefect of geslaagde crashproef claimen op grond van alleen deze code.
De uitwerking is bewaard buiten de reguliere testselectie in het lokale
uitvoerbewijs (`output/premium-ready-20261020/drafts/test/`), zodat een
onuitgevoerde nieuwe PG-proef geen ongemarkeerde suite-afhankelijkheid wordt.

Vier browsertestbestanden hebben een nog ongecommitteerde vervanging van
vaste wachttijden door observeerbare toestanden. Hun browserkwalificatie is
niet uitgevoerd: de lokale sandboxrun strandde op EPERM vóór serverstart
en de aanvraag om buiten de sandbox te draaien is geannuleerd. Syntax en
bronreview zijn geen vervanging voor deze ontbrekende browserproef. De
betrokken klokfailures blijven daarom open.

### Deep Green — ronde 2: herstel naar kwalificatie (20 oktober 2026)

Eigenaarsopdracht: werk door op `d14f1ae752cdb7d175569be41ff208e17e988c2d`,
zonder merge of productie-uitrol. Volledige kwalificatie vereist één vastgelegde
kandidaat, twee volledige suite-runs en afzonderlijke browser-, financiële,
autorisatie- en ketenbewijzen. Een hersteld register is geen hersteld product.

De nulmeting gebruikt een schone, detached kopie van die commit, Node 26.12.0,
PostgreSQL 16.14 op localhost:55439, Redis 7.4.11 op localhost:56389 en de
bestaande gepinde browser. Er ontstaat geen nieuwe ontwikkeltak. De eerste
sandboxstart is afgebroken omdat localhost-verzoeken op EPERM strandden;
die log blijft infrastructuurbewijs en is geen productnulmeting. De vervangende
run heeft localhost-toegang en eist PostgreSQL en Redis expliciet.

Open punten blijven met verantwoordelijkheid en vervolg zichtbaar:

| Punt | Eigenaar | Vervolg en sluitbewijs |
|---|---|---|
| Loopback 127.0.0.2 ontbreekt | Lokale machinebeheerder | Alias met beheerdersrechten activeren; dertien ankerproeven ongewijzigd uitvoeren. De toegestane `sudo -n`-poging vereist een wachtwoord. |
| Vier browserwijzigingen | Browserwerkstroom en onafhankelijke reviewer | Echte browsers plus negatieve scenario's; pas daarna accepteren. |
| Directpay met twee processen | Financiële bewijswerkstroom | Geïsoleerde PostgreSQL, synthetische rail, crash/retry/conflict en opslagcontrole. Geen bewijs voor echte provideruitvoering claimen. |
| Zorgschermen delen betaal- en annuleerbediening | Integrator en architectuurreviewer | Bronvergelijking van app-main-13 en foundation/zorg-hulp; een inhoudelijk eigenaarsbesluit of consolidatie, geen verhoging van de ratel. |
| Financiële herkomst | Integrator | De verse meting telt 181 niet-volgbare vormen tegenover 180 in het oude register; 39 blijven volgbaar. Verschil onderzoeken, niet als verbetering rapporteren. |
| APPWERKT en autorisatie | Integrator | Alle apps hermeten; verlopen of onbeslist bewijs blijft ongeldig. Historische 9/114 is geen actuele uitkomst. |

De statische architectuurmeting op de rondebasis telt 63 opwaartse koppelingen,
105 primitief-naar-domeinkoppelingen en 31 wederkerige paren. De eerste twee
zijn gelijk aan de aangeleverde nulmeting: nog geen aantoonbare schuldreductie.
Nul onverklaarde randen betekent alleen dat de randen geclassificeerd zijn,
niet dat alle koppelingen gewenst zijn.

Ronde-2-tussenstand (geen vrijgavebewijs): de normale Node-batches op de
rondebasis tellen 19.879 geslaagd, 41 gefaald en 6 overgeslagen. PostgreSQL
is daarin niet meegeteld: Redis bleek niet beschikbaar na een door de sandbox
geblokkeerde herstart. De infrastructuurcontrole vóór die run was dus
onvoldoende. De PostgreSQL-campagne wordt afzonderlijk herhaald met werkende
Redis; deze nulmeting mag niet als complete groene suite worden opgevoerd.
Coturn is tijdens deze diagnostische ronde lokaal geïnstalleerd. Een volgende
integrale kwalificatie moet daarom opnieuw in de vastgelegde omgeving draaien.

Aanvullende proeven sluiten eerdere uitvoeringsblokkades gedeeltelijk:

- Vier browserbestanden: zes echte browsertests geslaagd, nul skips.
- Coturn: dertien tests geslaagd, nul skips; de zes eerdere skips zijn daar
  uitgevoerd, niet achteraf uit de nulmeting verwijderd.
- Directpay: vier subproeven plus hoofdtest geslaagd, nul skips, met twee echte
  processen en synthetische betalingen. De proef is opgenomen in de bestaande
  PG-testlijst. Dit bewijst retries, conflicten en lokale opslaginvarianten bij
  de geteste procescrashes; geen externe charge-count, SQL-crash midden in een
  commit of isolatie tussen verschillende organisaties.
- Care-overlap: onafhankelijk beoordeeld als gedeeltelijke presentatie;
  de ledenapp bezit het gedeelde afspraakbeheer. Foundation behoudt zijn
  gezinsgezondheid en hulpwijzer. Elf eigenaarschapstests slagen zonder
  normwijziging.
- De inkomende paginaovergang van Berichten/Camera veroorzaakte bij expliciete
  annulering tien onbehandelde fouten in tien bezoeken. De gedeelde afhandeling
  plus vroeg laden op deze twee routes levert nul fouten in tien tegenproeven.
  Onverwachte fouten blijven zichtbaar.
- De bevoegdheidsmeter vereist nu ook een geslaagde eigen aanvraag van actor B.
  Oude groene gezinsrijen zonder die controle gelden niet als nieuw bewijs.

De schone APPWERKT-nulmeting op d14f1ae752 geeft nul volledig bewezen apps:
verlopen ketenbewijzen blijven ongeldig en twee browserdefecten zijn gevonden.
Dat is geen bewijs dat alle apps stuk zijn. Het is wel een kwalificatieblokkade.
Herstelproeven op de gewijzigde werkboom vervangen de vereiste volledige
hermeting op een exacte kandidaatcommit niet.

Herhaling en aangescherpte bewijsgrenzen:

- De PostgreSQL-herhaling op d14f1ae752 met herstelde Redis slaagt:
  46 bestanden, 119 tests, nul failures/skips. De nieuwe Directpay-proef
  staat afzonderlijk en is nog niet in deze oude toetslijst inbegrepen.
- Tussencommit 350743bfae bevat de geteste eerste reparaties. Dit is geen
  releasecommit. Op die bron sluiten de 110 aanwezige voltooiingsscenario's;
  de afgeleide menselijkheid is 107 gesloten en 3 niet beproefd.
- LIEGRONDE op dezelfde bron: 94 bewezen, 20 niet getest. Vier daarvan tonen
  fouten bij lege antwoorden (Magnaat, OV-routes, Rendez-vous, Verblijven),
  drie zitten achter een gesloten toegangsscherm en dertien hebben geen eigen
  adres in deze browsermeter. Eigenaar Experience/Test: echte bereikbare
  scenario's en foutafhandeling toevoegen, vervolgens opnieuw meten.
- DEKKING is opnieuw getoetst aan de actuele router: 5545 routes aangeraakt.
  Dit bewijst bereik van de route, niet succesvolle of bevoegde uitvoering.
- Zes aanvullende klokwachttests: 39 serverproeven geslaagd; de klokratel
  blijft ongewijzigd. Tijdafhankelijke Flits-semantiek blijft apart beproefd.

De onafhankelijke veiligheidsreview vond meetfouten, geen bewezen nieuwe
productdoorbraken. ROLPROEF telde onbesliste antwoorden en onvolledige
rolpogingen als gesloten; een afnemer kon oude of onvolledige bewijzen groen
houden. ROLRONDE miste positieve sessiecontroles van de vreemde rollen.
IDOR verstuurde ook niet-POST-routes als POST en mist bij veel routes positieve
eigenaar- en B-eigen-objectcontroles. Daarom geldt 1124 geobserveerde weigeringen
nadrukkelijk niet als 1124 bewezen objectgrenzen.

Eigenaar Security/Test: meters en afnemers eerst fail-closed corrigeren,
HTTP-methoden en ruwe controles behouden, fouten/lekken niet wegwerpen,
en vervolgens hermeten op een vaste bron. Ontbrekende positieve fixtures
blijven ontbrekend bewijs. Geen norm verlagen om de verwachte daling van
gekwalificeerde dekking te compenseren.


#### Ronde 2 — tweede meetstand op 21 oktober 2026

Broncommit: `87234eeb2871c725c572c23eab21b9369a5d1e65`, Node 26.12.0.
De volledige diagnostische Node-run telt 19.970 tests: 19.954 geslaagd,
16 gefaald, nul skips en nul annuleringen. Alle 47 PostgreSQL-testbestanden
slagen afzonderlijk binnen dezelfde campagne, inclusief de synthetische
Directpay-proef met twee processen. Deze run is geen schone eindkwalificatie:
de afgeleide bewijsregisters werden tijdens de campagne opnieuw gemeten.

Dertien failures horen bij de ontbrekende loopbackalias. De overige drie zijn
achterhaalde afgeleide verwijzingen na onze bronwijzigingen: BUNDELS-regeltelling,
STILLEZING-catchlocatie en de offline shell-inhoudsafdruk. Bestaande generators
herstellen deze; achttien betrokken tests slagen, zonder normverlaging.
Dat sluit die drie gerichte regressies, niet de nog te herhalen volledige suite.

Verse autorisatiemeting en onafhankelijke tegenlezing:

- ROLPROEF: 4.514 routes beproefd, vijf onbeslist; 92 niet te kruisen en
  836 zonder geclassificeerde rol blijven afzonderlijke dekkingsgrenzen.
- De vijf onbeslisten zijn Leerhuis doen/lezen/openen en de twee eigen-domeinroutes.
  Elf kruisverzoeken geven 503 met 22 levende voor/na-sessiecontroles.
  Uitgeschakelde functies zijn een bronverklaring, geen bewezen antwoordreden:
  de ruwe rolproef bewaart die antwoordtekst niet.
- ROLRONDE: 577 bewezen tegenover norm 1.444; 4.583 onbekende antwoorden en
  zes expliciet gedeelde routes. De norm blijft ongewijzigd rood.
- BEVOEGD: acht BEWEZEN en 106 NIET_GETEST. De acht zijn beperkte
  gezinslaadscenario's: vijftien kruisparen over acht unieke routes, met
  A/B-eigen 200 en vreemde/anonieme 401 of 403. Geen volledige appautorisatie,
  foutinhoudprivacy of afwezigheid van servermutaties bewezen. De registertests
  slagen alle veertien. Oude ruimere claims worden niet overgenomen.
- LIEGRONDE: 98 BEWEZEN, zestien NIET_GETEST, tegenover 94/20 vóór de vier
  UI-herstelstappen. De meting bewijst uitsluitend de beschreven browserstoringen.

Open vervolg blijft van eigenaar voorzien:

| Blokkade | Eigenaar | Vereist sluitbewijs |
|---|---|---|
| Loopbackalias | Lokale machinebeheerder | 127.0.0.2 activeren met beheerdersrechten; dertien ongewijzigde tests herhalen. |
| Academy en eigen domeinen | Security/test | Bestaande lokaal ingeschakelde fixtures, positieve eigen handelingen en negatieve rollen; geen productieschakelaars wijzigen. |
| Positieve object- en rolfixtures | Security/test | Geldige invoer en A/B-eigen objecten voor de ontbrekende routes; logout/delete in eigen geïsoleerde sessies. |
| Volledige appkwalificatie | Integrator | APPWERKT opnieuw op actuele bewijsbronnen; geen oude groene velden hergebruiken. |
| Integrale eindkwalificatie | Integrator | Definitieve bron en registers bevriezen; tweemaal volledige suite plus verplichte browser-, financiële en operationele controles. |

De 63 opwaartse en 105 primitief-naar-domeinkoppelingen zijn nog niet
verminderd. Financiële proeven blijven lokale synthetische scenario's;
externe providerduurzaamheid en alle SQL-crashvensters zijn niet bewezen.
Status ORANJE voor voortgang, releasepoort niet groen. Geen merge of uitrol.

#### Ronde 2 — herkwalificatie op c7accbc59b

De bewijsproducenten zijn opnieuw uitgevoerd nadat de offline-shellafdrukken
vastlagen. Op `c7accbc59bd2729a21a660e7a007c4cd32907ef4` telt APPWERKT
7 BEWEZEN, 102 NIET_GETEST, 1 GEBLOKKEERD_DOOR_DEFECT en 4 GEEN_FIXTURE.
Bereikbaar 99, bedienbaar 92, menselijk 106, voltooibaar 110,
waarheidsgetrouw 98, persistent 110, bevoegd 8 en herstelbaar 110.
Dit zijn aantallen binnen de scenario's van de meters, geen volledige
appveiligheids- of Premium Ready-verklaring. De historische 9/114 is niet
rechtstreeks vergelijkbaar met de aangescherpte autorisatiemeter.

Ontdekken heeft een native paginaovergangsfout. De browser berekent de
inkomende opt-in vóór de controller een overgangsobject ontvangt. De centrale
Heritage-uitrol wordt daarom beproefd met de bestaande controller na de
stijlen, renderblokkerend vóór de eerste weergave. Geen globale foutfilter,
geen tweede controller en geen uitschakeling van overgangsfunctionaliteit.
Iedere bronwijziging hierna maakt de betrokken c7acc-bewijzen historisch;
ze mogen niet als geldige eindkwalificatie van de gewijzigde boom tellen.

Een volledige run in de vaste c7acc-kopie is afgebroken toen bleek dat het
meegecommitteerde ROLPROEF-register nog van vóór de SW-wijziging stamde.
De versheidscontrole hield terecht alle ACL-rijen open. Na verse productie
slagen de 21 betrokken routedossier-/bevoegdheidstests zonder filterwijziging.
Deze afgebroken run heeft geen volledige suitescore.

Sluitvolgorde voor de resterende kwalificatie:

1. Browserreparatie laten slagen op normale navigatie, echte annuleringen en
   reduced motion; onafhankelijke review van bron én proef.
2. Alle afgeleide bronafdrukken verversen vóór de volgende bevriezing.
3. Bewijsproducenten afronden vóór APPWERKT start; een lopende VOLTOOIPROEF
   mag niet onderweg worden ingewisseld onder dezelfde samengestelde meting.
4. Lokale beheerder voltooit de reeds gevraagde loopbackconfiguratie; zonder
   127.0.0.2 blijven dertien infrastructuurproeven geblokkeerd.
5. Security/test sluit de positieve rol- en objectfixtures; 106 onbewezen
   apps en de onbesliste routes blijven zichtbaar, geen generiek groenlabel.
6. Integrator bevriest bron én bewijsinputs, draait tweemaal dezelfde volledige
   suite en de verplichte browser/financiële/operationele controles.

De VOLTOOIPROEF meldde bovendien een overschrijding van exit-cleanup-listeners.
Eigenaar testinfrastructuur: lifecycle onderzoeken en opruimen; waarschuwing
niet onderdrukken. Niet aangetoond als productfout. De financiële PG-proeven
bewijzen geen externe PSP/webhookvolgorde, tenantoverstijgende betalingen of
productiefailover. Die blijven afzonderlijke veiligheidsbewijzen.

De overgangsreparatie is daarna gericht geverifieerd: 27 bron-/afdruktests en
3 echte browsertests slagen op Node 26.12.0, zonder skips. De browserproef
bevat tien normale overgangen, tien werkelijk geannuleerde overgangen en tien
reduced-motion-navigaties zonder overgang. Alle paginafouten worden verzameld;
geen foutfilter. Een andere agent controleerde alle 300 HTML-diffs en herhaalde
negen centrale tests. De bestaande e2e-loper ontdekt de nieuwe proef via zijn
bestaande bestandsselectie. Afgeleide websitebeelden en beide SW-afdrukken zijn
ververst; de 114-appmeting blijft als historische c7acc-meting herkenbaar.

#### Ronde 2 — gesloten bronoorzaken op 21 oktober 2026

Werkstand vanaf `9d37f223caa110ae377133f3cc85c6c91772f2a4`; onderstaande
gerichte resultaten zijn geen integrale releasekwalificatie.

- De beheerder heeft de loopbackalias hersteld. Dertien eerder geblokkeerde
  tests slagen ongewijzigd op 9d37, zonder skips.
- De scenario-opruiming verwijdert nu haar eigen exit-listener. De tegenproef
  faalde eerst tweemaal; twaalf gerelateerde tests slagen na herstel. Een andere
  agent herhaalde de twee lifecycleproeven en controleerde de opruimgrens.
- De bestaande browserfoutcollector respecteert `eigenZeef` nu ook voor zijn
  vaste ruislijst. Acht echte overgangs-/UI-herstelproeven en 27 taal-/accounttests
  slagen zonder skips; paginafouten worden niet weggefilterd. De twee grote
  browserscripts zijn via de bestaande bundelaar gesplitst; beide uitvoerbestanden
  zijn byte-identiek. Onafhankelijke review bevestigt beide eigenschappen.
- Vijf standaard-uit rolroutes hebben echte lokale eigenaarbesluiten en positieve
  eigen handelingen als fixture. De afzonderlijke HTTP-proef slaagt: vijf eigen
  200-antwoorden, elf geweigerde kruisverzoeken en 22 levende sessiecontroles.
  De meter weigert deze vijf groen te noemen zonder de positieve routecontrole.
  Dit vervangt niet de nog benodigde volledige ROLPROEF-/APPWERKT-hermeting.
- Een echte assetfee-fout is gereproduceerd: twee rondes met dezelfde betaalidentiteit
  boekten de poolkas tweemaal. De ticketjaarcontrole gebeurt nu opnieuw binnen de
  bestaande vastlegging. Een afzonderlijke lege-toestandproef reproduceerde HTTP
  500 door initialisatie zonder save; ook dat is hersteld via de bestaande opslag.
  Vier pure proeven, de bestaande assettests en een echte PostgreSQL-proef met
  twee workers slagen. Die laatste controleert één huisbetaling, één poolbijschrijving,
  saldi, herhaling en herstart; hij bewijst geen willekeurig crashvenster of externe PSP.
- Directpay: zeven proeven slagen met twee echte workers en PostgreSQL, inclusief
  synthetische betaling, conflicterende retry, procescrash, accountafscherming en
  sessie-intrekking over workers. Dit is geen volledige organisatie-/mandaatmatrix.
- Een onafhankelijke commitbarriereproef vond vroeg succes in de gedeelde
  idem-kern: een tweede aanroeper las het geheugenantwoord voordat de eerste
  commit vaststond en hield succes na rollback. De bestaande in-vluchtcontrole
  staat nu voor de antwoordcache. Beide tegenproeven slagen na de reparatie,
  inclusief payloadconflict, beide aanroepers 503 bij rollback en precies een
  boeking bij een gezonde retry. Een andere agent beoordeelde de fix. Dit is
  bewijs van de gedeelde kern/bundel, niet van iedere buitenste requestcommit.
- Drie bestaande browserproeven voor video en clips slagen, waaronder werkelijk
  beeldtransport in beide richtingen en geweigerde oproepen. De vier ontbrekende
  APPWERKT-fixtures krijgen daardoor niet automatisch acht groene bewijzen.

De bestaande idem-/bank-/Pay-regressies slagen 536/536 zonder skips in hun
eigen lokale wegwerpdatabases. De eerste brede run erfde ten onrechte de
PostgreSQL-configuratie en gaf 53 failures; die ongeldige opstelling is bewaard
als diagnose, niet als productkwalificatie. PostgreSQL wordt afzonderlijk getoetst.
De broncontrole is na de laatste reparaties en documentafleiding groen.
De nieuwe PostgreSQL-proef staat in de bestaande verplichte PG-testlijst;
de commitbarriereproef is met reden geregistreerd als testaanroeper van de
bestaande duurzame bundel. Geen productaanroeper of kwaliteitsdrempel is toegevoegd
of versoepeld. Dit broncheckpoint is nog geen releasekandidaat met eindkwalificatie.
De 25 onverklaarde mutatiecontracten, onvoldoende objectautorisatiebewijzen en
ontbrekende integrale kwalificatie blijven releaseblokkades. De historische
appmeting blijft herkenbaar verlopen. Geen merge, productie-uitrol of echte betaling.

### Deep Green: hermeting en gedeelde intrekking (21 oktober 2026)

De zeven meters zijn opnieuw uitgevoerd op broncommit `521fdbdac2`, Node
26.12.0. APPWERKT meet 114 apps, nul browserdefecten en acht volledig bewezen
apps binnen de bestaande scenario's; 102 blijven niet volledig getest en vier
missen fixtures. Er zijn 718 van 945 gevonden knoppen aangetikt; zes schermen
blijven grotendeels ongemeten. ROLPROEF heeft nul onbesliste kruisproeven na de
vijf positieve eigenaarfixtures. ROLRONDE blijft 577 bewezen tegenover norm
1444. LIEGRONDE blijft 98/114. Geen van deze cijfers kwalificeert het platform.

De volledige PG-run op die commit vond alsnog een intrekkingsfout: een tweede
worker las na logout tijdelijk zijn oude sessiecache (200 in plaats van 401).
Dit vervangt de eerdere losse groene intrekkingsclaim hierboven. Zonder Redis
wordt nu voor bearer-verzoeken de bestaande gedeelde intrekkingsoutbox gericht
op tokenhash en geverifieerde sid gelezen. Bij opslagonzekerheid stopt het
verzoek met 503. Logout gebruikt de bestaande tokenhash in plaats van
objectidentiteit, zodat externe sessieherbouw de intrekking niet overslaat.

Bewijs op de gewijzigde werkboom: 16 gerichte unitproeven, 32 bestaande
sessie-/documentproeven en de volledige 48 PG-bestanden (128 tests) slagen,
zonder skips. De twee-workerproef houdt automatische sessiecache-invalidatie
expliciet tegen en eist direct 401. Een onafhankelijke agent beoordeelde de
reparatie. Een eerste nieuwe query bleek niet compatibel met de eigen
pgwire-arraycodering; de query gebruikt nu gewone gebonden scalairen. De
mislukte tussenmeting blijft als diagnose bewaard. Geen driverwijziging.

Reikwijdte: homogene PG-installatie zonder Redis, bearer-verzoeken die na
bevestigde intrekking beginnen. Dit bewijst geen intrekking tijdens een al
lopende mutatie, bestaande SSE-stroom, andere credentialdragers of gemengd
geconfigureerde clusters. Het bestaande Redis-pad is ongewijzigd en zijn
verplichte PG-proeven zijn opnieuw geslaagd. Een schone integrale herhaling
op een exacte nieuwe commit blijft nodig; de 521f-appbewijzen zijn historisch
en mogen niet automatisch naar de gewijzigde code worden overgenomen.

Zeven semantische productbesluiten zijn door de eigenaar goedgekeurd en vastgelegd in MUTATIECONTRACT.md:
vier creaties met een opdrachtidentiteit, twee telkens actuele analyses en
versiegebonden ondertekening met behoud van de eerste ontvangst. Er zijn nog
geen publieke contracten of bijbehorende clients gewijzigd. De overige
ontbrekende bevoegdheids-, keten- en operationele bewijzen blijven open.
Geen merge, publieke uitrol of echte financiële transactie uitgevoerd.

### Deep Green — mutatiecontracten, vervolgmeting 21 oktober 2026

Werkbasis: `8eb1101897`, met nog niet gecommitteerde wijzigingen. Dit vervolg
vervangt de voorgaande momentopname dat clients en routes nog ongewijzigd zijn;
het vervangt geen historische testuitslagen en kwalificeert geen release.

- Bankrekeningopening vereist een opdrachtidentiteit en serverbepaalde actor.
  Zaakhouder wordt gecontroleerd via de bestaande leveranciersbron. Conflicten
  binden de volledige inhoud; nieuwe opdrachten blijven mogelijk.
- Bureauzaken en werkplektaken bewaren ontvangstmetadata binnen hun bestaande
  collectietransactie. Archivering van het werkobject maakt dezelfde opdracht
  niet opnieuw uitvoerbaar. Oudere clients zonder sleutel worden geweigerd.
- Ondertekening vereist de gelezen contractversie. Ontvangstgeschiedenis en
  eerste tijdstip blijven bewaard. Nieuwe hashes binden ook titel, scope en
  profiel; ontbrekende historische gegevens worden niet achteraf verzonnen.
- Labfonds-advies en Magnaat-scan rekenen opnieuw. Een Labfonds-advies wacht
  nu via de bestaande duurzame bundel op opslagbevestiging. Tegenproef eerst
  rood, daarna groen; geen nieuwe financiële uitvoering.
- Lezen van onboardingstatus en het lege bankbord initialiseert niet langer
  stil collecties zonder opslagbevestiging. Beide fouten zijn eerst met rode
  tegenproeven gereproduceerd.

Gerichte lokale resultaten onder Node 26: 83 bestaande HTTP-regressies groen;
39 gerichte contract-/client-/leesproeven groen; 35 analyse- en bestaande
Magnaat/Labfonds-proeven groen. Deze verzamelingen overlappen gedeeltelijk en
worden niet opgeteld tot een platformtotaal. Echte geïsoleerde PG-workers:
ondertekening met rollbacktrigger en SIGKILL vóór/na commit, bankreplay en
herstart, bureauzaak en werkplektaak slagen in hun benoemde scenario's.
De nieuwe PG-bestanden zijn opgenomen in de bestaande verplichte toetslijst.
Dit bewijst geen hostuitval, alle autorisatie-intrekkingen of volledige ketens.

Onafhankelijke review vond daarna een clientrace: een laat antwoord kon de
opdrachtsleutel van een nieuwere opdracht wissen. Tegenproeven reproduceerden
dit in bureau, werkplek en bank. Wissen vergelijkt nu de verzonden sleutel met
de actuele sleutel; verlate successen overschrijven geen nieuwere opdracht.
Bij browseropslagfalen versturen bureau en bank niets. De centrale herhaling
van deze gerichte client- en contractproeven slaagt: 26/26, nul skips.
De aanvraagroute blijft open werk: gezamenlijke aanvraag/ontvangstopslag en
retentie vereisen het besluitvoorstel in MUTATIECONTRACT.md; geen nieuwe
opslagarchitectuur is goedgekeurd of ingevoerd.

De volledige suite op de schone `8eb1101897`-werkstand is geen kwalificatie:
bewijsmatrix liep vast en is afzonderlijk gestopt; native proefbinaries
ontbraken aanvankelijk in die werkstand en zijn daarna uit dezelfde bron
gebouwd. Beide omstandigheden blijven zichtbaar. De suite vervolgt overige
bestanden; een integrale herhaling in een complete omgeving blijft verplicht.
De zeven contracten blijven conservatief ongekwalificeerd in het register.
Geen productie-uitrol, merge of echte betaling uitgevoerd.

De geïsoleerde bewijsmatrixherhaling op dezelfde `8eb1101897` bron slaagt
31/31 binnen een externe deadline van 120 seconden. Dit verklaart de eerdere
hang niet en maakt de gestopte volledige run niet alsnog groen. Gerichte logs
en bronstatus staan in het bestaande externe evidencepad `round2`, met hashes
in `mutation-contract-progress.json`; geen tweede kwaliteitsregister.

**Vervolg na het eigenaarsbesluit voor de integrale afbouwronde.** De eigenaar
heeft de beperkte uitbreiding van de bestaande transactiepoort goedgekeurd en
de keuze van ontvangstbewaring en antwoordvorm gedelegeerd. De eerdere tekst
hierboven over een nog ontbrekend architectuurbesluit is daarmee historisch.
Het actuele productbesluit staat in MUTATIECONTRACT.md §9.3. Aanvraaginhoud
krijgt geen langere bewaartermijn door dit besluit; minimale ontvangstmetadata
blijft nodig zolang oude opdrachtkeys geldig blijven. Geen wettelijke
complianceclaim of onbeperkte bewaring van aanvraaginhoud.

De meervoudige PostgreSQL-poort is gericht beproefd: 8/8 geslaagd zonder skips,
inclusief gezamenlijk auditspoor en rollback bij de tweede write. De lokale
opslagregressies slagen 72/72; die telling omvat overlappende gerichte proeven
en mag niet bij eerdere tellingen worden opgeteld. Een gevonden verlies van
lokaal voorbereide inhoud bij een nog ontbrekende KV-rij is met een rode
tegenproef gerepareerd. Verdere bronwijzigingen vereisen nieuwe verificatie.

De historische volledige run op `8eb1101897` is afgerond met exitcode 1.
Alle 48 PostgreSQL-bestanden slaagden, maar de overige failures en de eerder
onderbroken bewijsmatrix blijven open bewijs. Na bouwen van de ontbrekende
motor slagen de 15 betreffende native tests op dezelfde bron. Dit is geen
retroactieve groenverklaring van de volledige run. De taal-/browserproef
slaagde 27/27 en vernieuwde uitsluitend haar bestaande, afgebakende rapporten.

De aanvraagmigratie is nog in uitvoering. De eerste integratieproef ontdekte
een nieuwe grensschending in de privacybedrading waardoor serverstart faalde.
Deze is hersteld met twee beperkte callbacks, zonder brede toegang tot de
aanmeldmodule; één echte intakeproef en 30 bestaande HTTP-proeven slagen.
De PostgreSQL-aanvraagproef heeft nog failures, waaronder accountwissing die
botst op het onveranderlijke auditspoor. Deze geldt niet als gesloten bewijs.
De aanvullende bankproef slaagt 3/3, inclusief echte procesuitval vóór en ná
COMMIT. Opruiming van oude bank-idempotentiesleutels blijft afzonderlijk te
onderzoeken. Status blijft ORANJE: geen exacte gekwalificeerde kandidaat, geen
twee groene runs en geen actuele volledige APPWERKT-kwalificatie.

**Vervolgmeting aanvraag en audit.** De hiervoor genoemde aanvraagfailures zijn
gericht hersteld. De echte PostgreSQL-aanvraagproef slaagt 7/7, inclusief
accountwissing en herhaling na opruiming. Procesuitval met SIGKILL vóór COMMIT
en na COMMIT maar vóór antwoord slaagt 3/3: geen tweede aanvraag. Dit zijn
proeven op de gewijzigde werkboom, geen exacte releasecommitkwalificatie.

De auditpoort accepteert nu een geldige actorwissing gevolgd door normale
nieuwe auditregels binnen dezelfde transactie. De keten, volledige wissing,
unieke log-identiteiten en teller blijven gecontroleerd. Een onafhankelijke
review ontdekte hergebruik van oude log-ID’s; de tegenproef is toegevoegd en
het probleem hersteld. De gerichte audit/requestregressies slagen 21/21 en de
onafhankelijke herbeoordeling is akkoord. De gecombineerde transportcontrole
houdt nog één open specialist-routing-failure; die wordt niet genegeerd.

Ontvangstbewaring en het compacte antwoord volgen MUTATIECONTRACT.md §9.3.
Na verwijdering van inhoud/vingerafdruk antwoordt een oude intentie met 410,
niet met een schijnbaar geslaagde herhaling. De broninventaris vindt geen
ongemigreerde productcaller van de externe aanvraagroute; dit vervangt geen
volledige gebruikersketenproef. Platformstatus blijft ORANJE.

De onafhankelijke bankreview heeft de crashproef aangescherpt: alle drie
bankcollecties moeten vóór de COMMIT-barrière geschreven zijn; ontvangst,
inhoudsafdruk en eerste openingstijdstip worden direct na de crash en na beide
worker-retries exact gecontroleerd. Na correctie van een verwachte
kantooridentiteit in de fixture slaagt de herhaling 3/3; review akkoord.
De aanvullende verificatie-isolatieproeven met echte HTTP-accounts slagen
2/2. Deze bewijzen sluiten uitsluitend hun benoemde scenario’s, niet alle
114 apps. De statische controle meldt nog verouderde afgeleide registers en
taalbewijs. Die worden pas na bronstabilisatie opnieuw gemeten.

### Deep Green — afsluiting gerichte mutatie- en regressiebronnen (22 oktober 2026)

Nog steeds werkbasis `8eb1101897` met niet-gecommitteerde integratiewijzigingen;
dit is geen releasecommit. De bestaande transactiepoort en idem-kern zijn verder
afgebakend, zonder tweede opslagvoorziening of nieuwe dependency.

- Kantoor-bankontvangsten blijven in de bestaande `bankIdem`-store maar vallen
  buiten de gewone 20.000-sleutelring. Migratie van een oude ringvermelding deelt
  dezelfde duurzame bundel en rollback. Een beschermde ontvangst zonder afdruk,
  geldig antwoord of IBAN stopt met 503. Onafhankelijke herhaling: 40/40 groen;
  extra opslagprobes bevestigen gesloten falen en identieke replay.
- De taakopdracht is nu actor + opdrachtsleutel; bedrijf en taakvelden zitten in
  de inhoudsafdruk. De eerder groene maar onjuiste verwachting dat dezelfde key
  in een ander bedrijf een nieuwe taak mocht maken is vervangen door het
  goedgekeurde conflictcontract. De echte PG-workerproef slaagt 4/4, inclusief
  twee SIGKILL-vensters en sessie-intrekking.
- De transportcache herkent de zeven mutatieroutes exact, zodat een generieke
  cache geen oud succes vóór autorisatie of domeincontrole teruggeeft. De
  gecombineerde aanvraagtransport-, bank- en ticketcontrole slaagt 33/33.
- De ticketdag gebruikt nu het einde van de lokale Amsterdamse dag. Wintertijd,
  zomertijdbegin en zomertijdeinde zijn afzonderlijk bewezen. Een gisteren
  uitgegeven ticket na lokale middernacht wordt geweigerd.
- De browserovergangsproef eist in de normale stand 10/10 overgangen, in reduced
  motion nul, en bij expliciete annulering ten minste één echte overgang plus
  `skipTransition()` voor iedere aangeboden overgang. Chromium slaagt 3/3; een
  onafhankelijke agent herhaalde dit tweemaal zonder skip of waargenomen
  instabiliteit. Browsers mogen na annulering volgende overgangen overslaan.
- De brede idem-/dubbeltik-/ontvangstselectie gaf 312/313 groen. De enige failure
  was een verouderd gegenereerd registernummer na bronverschuiving, geen
  productgedrag. De historische failureset gaf daarna 118/121: twee afgeleide
  registers en één meetadres. De echte meetvorm in `scripts/check.js` is
  leesbaar gemaakt en de gerichte stillezingcontrole slaagt 7/7.

De zes gerichte PostgreSQL-contractbestanden gaven vóór de taakcorrectie 22/23;
na de correctie slaagt de afzonderlijke ontbrekende werkplekset 4/4. Een nieuwe
gezamenlijke platformrun en registerverversing blijven verplicht. Status blijft
**ORANJE**: nog geen schone kandidaatcommit, geen actuele 114/114-APPWERKT-meting,
geen twee integrale groene runs en geen operationele vrijgaveproef. Geen merge,
publieke uitrol of echte betaling uitgevoerd.

### Deep Green — Ronde 3 actuele integrale nulmeting (22 oktober 2026)

De hiervoor openstaande registerverversing is uitgevoerd op opeenvolgende,
schone bronstanden. Dit is een nieuwe nulmeting voor Ronde 3 en geen
vrijgavekwalificatie.

- `VOLTOOIPROEF.json` is op commit `877e0459b6` volledig opnieuw gemeten met
  Node `v26.12.0`: 110 apps, 330/330 bewijsgroepen gesloten, 110/110 afgeleide
  menselijke bewijzen gesloten, nul open en nul niet beproefd. De proef gebruikt
  per scenario wegwerpopslag, een read-only opslaglezer, nette herstart en
  SIGKILL-crash; de vier niet gemodelleerde APPWERKT-ingangen vallen buiten dit
  register.
- `IDOR.json` en `ROLPROEF.json` zijn op de actuele bron opnieuw gemeten. IDOR
  vond over 2.630 schrijfroutevermeldingen 1.124 aantoonbaar gescheiden routes,
  nul nieuwe doorbraken en nul persoonslekken. De volledige rolproef vond 5.442
  schrijfroutes, voerde 4.514 routes uit in 9.369 pogingen en vond nul
  verkeerde-roltoegang, privacylek of blijvend ongeoorloofd zijeffect.
- `BEVOEGD.json` combineert die registers conservatief: 10/114 apps zijn
  volledig bewezen en 104/114 blijven `NIET_GETEST`. Een enkele geweigerde
  route, een publiek pad of een handmatig nagekeken niet-lek telt uitdrukkelijk
  niet als volledig autorisatiebewijs.
- `LIEGRONDE.json` bewijst 106/114 ingangen waarheidsgetrouw; drie
  RTFoundation-deuren en vijf interne OS-kiezers hebben nog geen uitvoerbaar
  declaratief contract.
- `APPWERKT.json` is op commit `b0a84886bc` volledig opnieuw gemeten: 114/114
  onderdelen bezocht en nul browserdefecten. De samengestelde stand is 10
  `BEWEZEN`, 100 `NIET_GETEST` en 4 `GEEN_FIXTURE`. Per dimensie: bereikbaar
  107, bedienbaar 96, menselijk 110, voltooibaar/persistent/herstelbaar elk 110,
  waarheidsgetrouw 106 en bevoegd 10. De vier fixturegaten zijn Juridisch,
  Camera, RTFoundation en Videobellen.
- `appwerkt-vers --controle` meldt 900 verse bewijzen, 10 rijen die als 8/8
  gelden en nul daarvan met vervallen bewijs.

De actuele status blijft **ORANJE**. De grootste blokkade is aantoonbaar
autorisatiebewijs voor 104 apps, gevolgd door 18 bedienbaarheidsgaten, acht
waarheidsgetrouwheidsgaten, zeven bereikbaarheidsgaten en vier toepasselijke
voltooiingsfixtures. Er zijn nog geen twee volledige groene kwalificatieruns,
geen geclassificeerde afbouw van de 63 opwaartse en 105
primitief-naar-domeinkoppelingen en geen afgeronde staging-, back-up-, rollback-
of incidentproef. Geen merge, productie-uitrol of echte financiële transactie
uitgevoerd.

### Deep Green — eerste afgesloten gedeelde oorzaak in Ronde 3 (22 oktober 2026)

De waarheidsgetrouwheidsproef verving ook de centrale Foundation-toegangspoort
door een leeg antwoord. Daardoor bleef de juiste gezinssessie kunstmatig voor
drie beschermde schermen staan en werd de deur gemeten in plaats van het
scherm. `/api/rtf/toegang` blijft nu, net als de andere sessiepoorten, echt;
alle functionele Foundation-antwoorden achter die deur blijven door de
liegpoort vervangen. De gerichte regressies slagen 10/10.

De volledige `LIEGRONDE.json` op commit `330b7921e7` ging hierdoor van 106 naar
107 bewezen ingangen, zonder nieuw defect. `Vrienden` opent nu en verzint bij
lege functionele antwoorden geen zekerheid. Bord en Schrift bereiken de
algemene deur maar blijven terecht achter hun afzonderlijke tijdelijke
Schoolpas; vijf interne OS-kiezers hebben nog geen functie-specifieke
meetadapter. Geen van deze zeven gaten is administratief groen gemaakt.

Omdat de bron wijzigde, zijn de bevoegdheidsronde en APPWERKT opnieuw uitgevoerd
in plaats van de oude bewijsstempels geldig te verklaren. `BEVOEGD.json` op
commit `bdbfa07329` blijft conservatief 10 `BEWEZEN` en 104 `NIET_GETEST`.
`APPWERKT.json` is daarna op dezelfde schone bronstand volledig samengesteld:
114/114 onderdelen bezocht, nul browserdefecten, 10 volledig bewezen apps,
waarheidsgetrouw 107/114 en bevoegd 10/114. `appwerkt-vers --controle` meldt 900
verse bewijzen en nul vervallen bewijs onder de tien 8/8-rijen.

Dit sluit één gedeelde meetfout en één aanvullend appbewijs. De platformstatus
blijft **ORANJE**: 104 autorisatiegaten, zeven waarheidsgetrouwheidsgaten, vier
voltooiingsfixtures, de architectuurclassificatie, twee integrale groene runs en
de operationele kwalificatie staan nog open. Geen merge, productie-uitrol of
echte betaling uitgevoerd.

### Deep Green — Foundation-klaslokalen eerlijk gemeten (22 oktober 2026)

De twee resterende Foundation-deuren voor Bord en Schrift zijn niet omzeild.
De liegronde maakt nu via de bestaande profiel- en lesroutes een echt gekozen
kinderprofiel, een echte les en een echte leerlingdeelname. De docent- en
leerlingensleutel zijn verschillend, blijven uitsluitend in `sessionStorage`,
verlopen volgens het bestaande Schoolpas-contract en worden bij elk verzoek
servermatig gecontroleerd. Een gerichte tegenproef bewijst dit 9/9.

De fixture staat bewust in `scripts/lib/schoolproefsessies.js` en niet in de
algemene sessiehelper. Daarmee verandert een waarheidsfixture niet langer het
raakvlak van de bevoegdheidsproef. De volledige `LIEGRONDE.json` op commit
`4ea4825c71` bewijst nu 109/114 ingangen: Bord kreeg negen lege functionele
antwoorden en Schrift tien, zonder verzonnen zekerheid, rommel, JS-fout of
toegangsdeur. De vijf resterende gaten zijn uitsluitend de interne OS-kiezers
Bellen, RTFoundation, Snaps, Videobellen en Werk; voor hen bestaat nog geen
uitvoerbaar functiecontract en er is geen URL geraden.

Na de verplichte herhaling van `BEVOEGD.json` op commit `db7391d693` bleef de
autorisatiestand 10 `BEWEZEN` en 104 `NIET_GETEST`. De daaropvolgende volledige
APPWERKT-meting op commit `6779d098f3` bezocht
114/114 onderdelen met nul browserdefecten. De actuele dimensies zijn:
bereikbaar 107, bedienbaar 96, voltooibaar 110, persistent 110, herstelbaar
110, menselijk 110, waarheidsgetrouw 109 en bevoegd 10. De samengestelde stand
blijft 10 `BEWEZEN`, 100 `NIET_GETEST` en 4 `GEEN_FIXTURE`; de nieuwe
waarheidsbewijzen maskeren de nog ontbrekende bereikbaarheid, bediening en
bevoegdheid van Bord en Schrift niet.

De platformstatus blijft **ORANJE**. Open blijven: 104 volledige
autorisatiebewijzen, vijf uitvoerbare OS-contracten, vier voltooifixtures, de
architectuurclassificatie, twee integrale groene kwalificatieruns en staging-,
back-up-, rollback- en incidentbewijs. Geen merge, productie-uitrol of echte
financiële transactie uitgevoerd.

### Deep Green — afsluiten op bronoorzaak (22 oktober 2026)

PR #697 blijft afbouwbasis. CI-run `39798849793` op `e54ef1cce1`
stopt bij negen preflightbevindingen; de overgeslagen afhankelijke jobs zijn
geen afzonderlijk bewezen productdefect. De negen bevindingen zijn twee
modulegroottegrenzen (`handlerpoorten/buiten-routes-b.js`,
`lidboard/werkbeleid.js`), een ontbrekende PostgreSQL-testregistratie en zes
verouderde afleidingen/bewijzen (ARCHITECTUUR, BEWIJS, BEWIJSSCHULD, FUNCTIES,
taalbewijs en websitebeelden). Eigenaar van deze afbouw: de integratiewerkstroom.
Afgeleide bestanden worden pas na hun bronreparaties in samenhang vernieuwd.

De vergeten `test/magnaat-besluit-workers.pg.test.js` is aangesloten op de
bestaande `scripts/lib/pg-toetslijst.js`. Daarmee nemen de suiteplanner,
geïsoleerde PostgreSQL-runner en releasecontrole dezelfde test mee. De echte
twee-workerproef plus `test/suite-pg.test.js` slagen met Node v26.12.0:
8/8, nul skips, exitcode 0. Command:
`DATABASE_URL=<lokale-testdatabase> node --test test/magnaat-besluit-workers.pg.test.js test/suite-pg.test.js`.
De proef maakt zelf een wegwerpdatabase en toetst herhaling, herstart,
inhoudsconflict en actorisolatie. De eerste sandboxpoging faalde op EPERM;
de toegestane loopbackrun is de geldige uitvoering. De nieuwe volledige
PostgreSQL-kwalificatie blijft vereist: een oudere telling kan deze uitbreiding
van de testlijst niet bewijzen.

De bestaande BEVOEGD-rijen groeperen de 104 open apps voorlopig als volgt:

| Bewijsgat | Apps | Volgende afsluitactie |
|---|---:|---|
| Routebewijs onvolledig | 89 | Gedeelde routes en werkelijke beveiligingspatronen bepalen; eigen positieve en negatieve controles behouden |
| Persona-adapter ontbreekt | 7 | Bestaande zaak-/kantoorsessies koppelen aan object- en rolproeven |
| Gezinskruisproef onvolledig | 5 | Eigen toegang van beide gezinnen aantonen vóór afscherming wordt beoordeeld |
| Interne ingang ontbreekt | 2 | Bestaande UI werkelijk openen; geen fictieve URL als bewijs |
| Statisch juridisch scherm | 1 | Toepasselijkheid onderbouwen; niet automatisch bevoegd verklaren |

Dit zijn groepen van ontbrekend bewijs, geen reeds bewezen beveiligingsfamilies.
De bestaande Evidence DAG (`plan.js`) en `bewijsraakvlak.js` bieden al gerichte
selectie en bewijsverval met conservatieve terugval. Eerst hun dekking toetsen;
geen nieuwe bewijsengine. APPWERKT is voor deze CI-aansluiting niet opnieuw
gemeten en geen appstatus is verhoogd. Status blijft ORANJE. Geen merge of uitrol.

### Deep Green — preflightpakket gesloten (22 oktober 2026)

De negen oorspronkelijke preflightbevindingen van CI-run 39798849793 zijn
hersteld. De Lab-routepoortgegevens zijn binnen hetzelfde register gesplitst;
alle 49 waarden uit de oorspronkelijke tweede routelijst zijn exact behouden.
Samenvoegen weigert dubbele routes in alle delen. Werkbeleidgedrag bleef gelijk;
alleen de herhalende historische toelichting is ingekort. Gerichte poort- en
werkbeleidproeven: 15/15. Taalbewijs opnieuw werkelijk gemeten: 27/27.
De bestaande bewijsraakvlak-proeven: 24/24. Geen skips in deze drie selecties.

ARCHITECTUUR, BEWIJS, BEWIJSSCHULD, FUNCTIES en de door het nieuwe bronbestand
getroffen OBJECTMODEL- en COMMERCE-tellingen zijn opnieuw afgeleid. De echte
websitebeelden en hun websitewaarheid zijn vernieuwd. De volledige
`node scripts/check.js` eindigt met "Alles in orde" (lokale log:
`/tmp/rtg-r3-check-final.log`). De sandboxrun kon de routekaart niet openen;
alleen de vervolgens toegestane loopbackrun telt als geldige preflight.

Aanvullend gevonden: `test/objectveld.test.js` mist bij acht Lab-routes de
handgelezen objectvelden. De waarden zijn aantoonbaar gelijk gebleven; dit is
een bestaande onvolledige bewijsafleiding, nog geen gesloten werkpakket.
De huidige routekoppelingen prioriteren stroomticket (20 appverwijzingen),
ledenstream (18) en Rechterhand-routes (17 per route). Dit zijn overlappende
verwijzingen en geen optelbare, reeds gekwalificeerde apps.

Het preflightpakket sluit geen APPWERKT- of autorisatiebewijs. Door de
bronwijzigingen moet bewijsverval volgens de bestaande regels blijven gelden.
Volgende stap: volledige Node-suite en de objectveldafleiding. Geen merge,
productie-uitrol of Deep Green-verklaring.

### Deep Green R3 — gedeelde meetoorzaken en actuele rode nulmeting (22 oktober 2026)

Volledige lokale Node-run op `816906a89bfe024e638e1b6f8f4c28f86924e982`,
Node v26.12.0, schone bron: 20.187 tests, 20.111 geslaagd, 21 mislukt,
55 overgeslagen. `SUITE.json` bewaart deze rode uitkomst. De run eindigde
zelfstandig; het latere stopverzoek vond geen actieve runner. PostgreSQL en
Redis waren niet meegegeven: de PG-proeven zijn daarom niet gekwalificeerd.
De Redis-geheimkanarie miste bovendien redis-server in PATH. Dit is geen
vergelijkbare verbetering/verslechtering tegenover een run mét infrastructuur.
Ruwe uitvoer: `/tmp/rtg-r3-full-suite.log`; foutselectie via de bestaande
`.release/unit-test-fouten.json`.

Gesloten gerichte oorzaken, nog geen integrale vrijgave:

- Objectveldafleiding: de generator en controle lezen nu dezelfde bestaande
  handpoorten op exacte HTTP-methode+route. Acht Lab-velden werden gemist;
  ook alle 17 historische veldloze uitzonderingen hadden al expliciete
  handvelden. 18/18 gerichte proeven en een negatieve handpoorttegenproef.
  Dit bewijst de veldafleiding, niet de runtime-isolatie van al die routes.
- Workercheckpoints: bureauzaak, office-bank en werkplektaak gebruiken de
  bestaande voorwaardewachter. 11/11 echte PostgreSQL-workerproeven groen,
  inclusief SIGKILL vóór/na commit en ingetrokken sessies; nul skips.
  De aparte klokwachtcontrole slaagt 6/6, zonder hogere schuldgrens.
- Magnaat: idem/idempotentieSleutel is in CODECREDENTIALS onderbouwd als
  opdrachtidentiteit, geen toegangscredential. Een werkelijk HTTP-verzoek
  bewijst dat dezelfde bekende sleutel zonder sessie 401 en als gast 403 geeft,
  terwijl de bevoegde herhaling geen extra lening oplevert. Samen met de
  credentialregister- en geheimkanarieproeven: 30/30 groen, nul skips, met de
  bestaande Redis-binary in PATH. Geen productiegeheimen of echte betalingen.
- Streambewijs: twee verse leden ontvangen elk hun eigen marker en barrière.
  De adapter wacht op events, controleert kruisinhoud en weigert anonieme en
  herhaalde tickets uitsluitend met 401/403. Raw bewijs bevat exacte methoden;
  500, ontbrekende positieve controle of alleen een groen label blijven open.
  Gerichte echte HTTP/SSE-proef plus tegenproeven: 7/7 groen. De aanvullende
  rolproef voor ticketuitgifte blijft vereist. APPWERKT is nog niet hergemeten.

Onafhankelijke architectuurlezing: 63 omhoog en 105 lekmarkeringen zijn
reproduceerbaar, maar 105 betekent niet 105 verboden primitief-domeinkoppelingen.
63 lekmarkeringen zijn bestaande EIGEN_DATA-familieknippen; de overige 42 hebben
verklaringen die nog inhoudelijk moeten worden beoordeeld. Opwaartse paren:
36 motor→domein, 16 ingang→opzet, 6 domein→opzet, 5 motor→opzet. Geen categorie
is stilzwijgend vrijgesteld; nul onbekend is niet hetzelfde als nul verboden.

De preflight op 816906 meldde 867 vervallen bewijzen, ook bij alle tien eerder
8/8-apps. 10/114 is dus historische stand. CI op dezelfde commit bevestigde
preflight, CodeQL en WebKit, maar norm, deltapoort en rolronde zijn rood.
De rolronde bewijst 577 endpoints tegenover de bestaande vloer 1444; 4583
antwoorden missen voldoende bewijs. Deze drempel blijft intact. Vuile
registermetingen worden na broncommit opnieuw uitgevoerd, niet omgestempeld.
Status blijft ORANJE. Geen merge of productie-uitrol.

Vervolgmeting 22 oktober op bronstand `cebe17ca76`:

- De volledige bestaande PostgreSQL-selectie haalt 55/56 bestanden. De
  ondertekenproef faalt: de tweede worker weigert een bij de eerste worker
  aangemaakte gezinssessie. Herhaling reproduceert dit. Het ontbrekende
  integrale PG-bewijs blijft open; de volgende subtestfouten zijn cascades.
- De volledige IDOR-ronde levert voor de twee streamroutes beide eigen
  markers en barrières, zonder kruismarkers in het geteste eventvenster.
  Anoniem en ticketreplay geven 401. Dit is geen volledige objectkwalificatie:
  de overige onbereikbare routes blijven als zodanig in IDOR.json staan.
- Een bestaande Lifestyle-aanvraag met werkelijk eigenaarsakkoord ontsluit
  23 Bureau/Rechterhand-leesroutes. Een afzonderlijk geldig RTG-account,
  anoniem, leverancier en kantoor blijven geweigerd. Het gerichte pakket
  haalt 16/16; de volledige rolronde moet dit nog integraal herhalen.
- De twee ontbrekende Move-regieroutes hebben nu HTTP-proeven voor vervalste
  pasrechten, eigen voorkeuren, herhaling en een tweede lid. Samen met de
  bestaande kern- en operatieproeven 7/7 groen, nul skips.
- APPWERKT-RAAKVLAK is gekoppeld aan de bestaande integriteitscontrole.
  Die vergelijkt ook de werkelijk vastgelegde registers en weigert een
  verwijderde hash of een andere meetcommit. 25/25 groen. Deze controle
  bewijst registerbinding; zij verklaart geen verlopen appbewijs opnieuw geldig.

Bewijslogs: `/tmp/rtg-r3-pg-full.log`, `/tmp/rtg-r3-onboarding-repro.log`,
`/tmp/rtg-r3-idor.log`, `/tmp/rtg-r3-ov-regie.log`,
`/tmp/rtg-r3-raakvlak-integrity.log`. De nieuwe bronwijzigingen zijn nog geen
bevroren releasekandidaat. Normgrenzen blijven ongewijzigd; twee integrale groene
runs, actuele appbewijzen en operationele kwalificatie ontbreken nog.

Onafhankelijke read-only review vond één beperking in de streammeter:
de kruismarkerstand werd vóór de laatste replay/anon-controles vastgezet.
De meter sluit nu eerst beide readers af en beoordeelt daarna alle ontvangen
events. Een tegenproef injecteert tijdens het afsluiten een kruismarker en
vereist `gebroken`. Gerichte herhaling inclusief echte HTTP/SSE: 8/8 groen,
nul skips (`/tmp/rtg-r3-stream-close.log`). De correctie is onafhankelijk
herbeoordeeld; de reviewer heeft geen eigen testrun uitgevoerd. Het eerder
vastgelegde IDOR-register is nog geen hermeting met deze strengere afsluitcontrole.

Vervolgafsluiting: de drie RTF-onboardingroutes verversen vóór de bestaande
sessiecontrole de gedeelde Foundation-stand. De echte PostgreSQL-proef haalt
6/6, inclusief twee workers, commitfouten, procesuitval en sessie-intrekking
vóór het volgende verzoek (`/tmp/rtg-r3-onboarding-current.log`). Gelijktijdige
intrekking tijdens de ondertekentransactie blijft een afzonderlijke open
bewijsgrens; dit pakket claimt daarvoor geen atomair autorisatiebewijs.
De bestaande verversvoorziening ververst de volledige projectie.

Aanvraagontvangsten en werkplekbezetting gebruiken nu hun bestaande
eigencollectiecontract. Aanwezigheid lezen maakt geen collectie aan; alleen
expliciet eigen namen worden toegelaten, ook bij JavaScript-prototypenamen.
De gerichte SQLite/HTTP-regressie haalt 49/49 zonder skips
(`/tmp/rtg-r3-ownership-sqlite.log`). Een voorafgaande gemengde run gaf
41/60 doordat gewone SQLite-fixtures een PostgreSQL-omgeving erfden;
die onjuiste proefopzet is geen productkwalificatie. De volledige geïsoleerde
PostgreSQL-selectie moet opnieuw worden uitgevoerd op de vastgelegde bronstand.
Status blijft ORANJE; geen merge of uitrol.

Hermeting op `4c0948c98a`: PostgreSQL opnieuw 55/56 bestanden. Onboarding
is nu groen; GRAND faalt bij leverancierslogin met 409. Dit is een nieuwe
waarneming, geen afgesloten volledige PG-kwalificatie
(`/tmp/rtg-r3-pg-repeat.log`). De rolronde bewijst 581 endpoints bij de
ongewijzigde vloer 1444. Alle 23 Lifestyle-fixtures slagen; 19 eerder getelde
routes missen nu toestelbewijs in de strengere testomgeving. De rolmeter
bindt daarom via de bestaande toestelprocedure een eigen sleutel aan ieder
nieuw testlid en tekent ieder verzoek afzonderlijk. Beveiliging blijft
verplicht. Gerichte HTTP- en tegenproeven: 21/21, nul skips
(`/tmp/rtg-r3-role-device.log`); brede hermeting volgt.

De afzonderlijke gluurronde (`/tmp/rtg-r3-idor-repeat.log`, instrument
`scripts/gluurronde.js`) ziet geen toegang van A tot B's herkenbare stukken:
5853 controles, 15582 verzoeken, 31 aangelegde stukken en 26 terugvindbaar.
Dit beperkte GLUURRONDE-bewijs is geen volledige IDOR- of streamkwalificatie.

Vervolg 23 oktober, vanaf `8b4e5c1429`: de rolmeter met echte toestelbinding
meet 600 endpoints (vloer ongewijzigd 1444), 4560 onbekend en geen waargenomen
gaten. Dit is een beperkte rolmeting, geen volledige autorisatiekwalificatie
(`/tmp/rtg-r3-role-device-full.log`, ROLRONDE.json).

RTF-ondertekening verifieert de gezinssessie opnieuw binnen dezelfde bestaande
transactie als Foundation en onboarding. De bronkopie publiceert alleen bij
geslaagde ondertekening; geweigerde invoer publiceert ook geen profielmigratie.
Gerichte HTTP/client-regressies 45/45 en ontvangstproeven 12/12; echte PG-proef
7/7 met identieke retries, inhoudsconflict, rollback, SIGKILL vóór/na commit en
intrekking na routecontrole maar vóór slotverkrijging. Een positieve tegenproef
gebruikt hetzelfde onderbrekingscheckpoint. Logs:
`/tmp/rtg-r3-signature-regression.log`, `/tmp/rtg-r3-signature-snapshot.log`,
`/tmp/rtg-r3-onboarding-race-qualified.log`. De twee voorafgaande mislukte
PG-runs blijven geregistreerd: de demo-bootstrap reset bewust het
eigenaarswachtwoord en verhoogt sessies_vanaf bij nieuwe workers. De fixture
vernieuwt de beheercredential nu uitsluitend na aantoonbare gedeelde
intrekking en eist dat de oude credential 401 geeft. De geteste gezinssessie
wordt niet vervangen. Externe volwassenaccount-intrekking en de omgekeerde
slotvolgorde zijn hiermee niet nieuw bewezen.

De bestaande requestcommit kan afzonderlijke toevoegingen aan securityLog en
supplierActivity nu conflictveilig samenvoegen. Sessie en beide logs blijven
één transactie. Ambigue gelijke inhoud, gewijzigde historie en gelijktijdige
cleanup/toevoegingen blijven conflicten; geen stille deduplicatie. Bestaand
retentiebeleid is één gedeelde policy met compatibele domeinexports, zonder
PG-naar-domeinimport. Gerichte pure regressies en echte PG-proeven bewijzen
disjuncte stale snapshots, ketenbehoud, medewerkersprivacy en rollback na de
sessieschrijfactie. PG 4/4, nul skips (`/tmp/rtg-r3-loginmerge-pg.log`). De
nieuwe proef staat in de bestaande verplichte PG-selectie. Dit bewijst het
onderliggende conflictpatroon, niet de oorspronkelijke collectieoorzaak van
de incidentele GRAND-409. Beide bronpatches zijn onafhankelijk read-only
beoordeeld; reviewers voerden geen eigen runtimeproeven uit.

Aanvullende regressie: 43/43 pure proeven en 21/21 HTTP-login/logboekproeven
(`/tmp/rtg-r3-atomic-regression.log`, `/tmp/rtg-r3-login-regression-fixed.log`).
De eerste HTTP-run had 20/21: de roosterfixture koos de UTC-datum terwijl de
PDA de zaakdatum gebruikt. De test gebruikt nu de serverbevestigde plandatum
en vereist exact die dienst; de terugval naar een willekeurige dienst is
verwijderd. Geen productrecht of retentiegrens veranderd.

Status blijft ORANJE. De volledige PG-selectie, actuele IDOR- en APPWERKT-
bewijzen, twee integrale groene runs en operationele kwalificatie blijven
verplicht. Geen merge of uitrol.

### Deep Green ronde 3 — gerichte afsluiting na meetstand f3e630f421

Op de vaste bronstand f3e630f421 is de volledige PG-selectie uitgevoerd:
56/57 bestanden geslaagd, ticketcodes.pg.test.js faalde (409 in plaats van
200). Geen volledig PG-bewijs afgegeven. Log: /tmp/rtg-r3-pg-qualified.log.
De eerder falende onboarding- en GRAND-proeven slagen in deze run (7 en 11).

De rollenhermeting is expliciet volledig uitgevoerd met --max=20000:
4514 routes, 9369 pogingen, nul verkeerde-roltoegang, privacylekken,
onbevoegde persistente wijzigingen of onbesliste uitkomsten. De eerdere
standaardrun met budget 600 is geen volledige kwalificatie. Bewijs:
ROLPROEF.json en /tmp/rtg-r3-roleproof-qualified.log. IDOR.json bevat de
actuele objectproeven, inclusief onbereikbare en publieke routes; geen
waargenomen lek is geen bewijs voor de onbereikbare routes. BEVOEGD.json
blijft 10 BEWEZEN / 104 NIET_GETEST. Dit zijn bevoegdheidsbewijzen, niet
114 volledig gekwalificeerde apps. Logs: /tmp/rtg-r3-idor-qualified.log en
/tmp/rtg-r3-authority-qualified.log. De geheimcanary slaagde met de juiste
Redis-binary in PATH: 5/5, /tmp/rtg-r3-secret-canary.log.

De ticketfixture gebruikte de UTC-dag terwijl de productcode de huiszone
Amsterdam controleert. Hersteld met één vaste geïnjecteerde klok voor beide
instances, expliciete lokale ticketdag en een negatieve gisterenproef.
De PG-proef krijgt via de bestaande helper een eigen wegwerpdatabase.
Geen productcode of toegangsgrens gewijzigd. Gerichte ticketproeven: 11/11,
nul skips, /tmp/rtg-r3-ticket-clock.log. Dit vervangt geen volledige PG-run.

Een gerichte selectie van elf eerder falende testbestanden leverde met
lokale servertoegang 90/94 op. De sandboxrun had daarnaast vijftien
listen-EPERM-hookfailures: infrastructuurfouten, geen productbevindingen.
Vier resterende fouten kwamen uit twee verouderde afgeleide registers en
één ontbrekende credentialclassificatie met twee bewakingstests. De bestaande
onboarding/teken-consumer is na broninspectie gekoppeld aan de bestaande
gezinstoken-deur, met verwijzing naar de PG-intrekkingsproef. Geen control
versoepeld en geen nieuwe credentialfamilie gemaakt. CAPABILITEIT en
LOOP-FABRIC-COVERAGE zijn opnieuw uit hun bestaande generators afgeleid;
de laatste blijft statische vindbaarheid, geen operationeel ketenbewijs.
Herhaling van dezelfde selectie: 94/94, nul skips of failures, log
/tmp/rtg-r3-remaining-regressions-fixed.log (Node 26.12.0).

Status ORANJE. Open blijven onder meer 104 ontbrekende bevoegdheidsbewijzen,
architectuurnormen, actuele integrale APPWERKT-kwalificatie, twee volledige
kwalificatieruns en operationeel herstel/staging. Geen merge of uitrol.

Vervolg op kandidaat e1544ee50f: volledige verplichte PostgreSQL-selectie
GESLAAGD, 57/57 bestanden, nul failures/skips, met eigen databases en lokale
Redis. Log /tmp/rtg-r3-pg-e1544ee.log; machinebewijs .release/pg-bewijs.json.
Dit is één databasekwalificatie, niet twee integrale platformruns. Onafhankelijke
read-only review van ticketfixture en credentialregistratie vond geen blocker;
de reviewer heeft geen eigen runtimekwalificatie uitgevoerd.

De volledige normmeting op dezelfde stand blijft ROOD: keuringScheef 11/10,
keuringOmvang 357/350, keuringTeGroot 9/8, keuringDubbeling 186/184,
dbDeuren 467/464, kernGedeeld 262/260 en toetsenNietGemeten 197/142.
Log /tmp/rtg-r3-norm-e1544ee-local.log. De eerste sandboxpoging kon geen
routekaart meten en telt niet als normuitkomst. De extra serveromvang zit
in foundation/gezinshulp.js (10360 bytes); geen commentaarstrip of normverlaging
om deze bevinding weg te rekenen. Platformstatus blijft ORANJE.

### Deep Green — eigenaarsgrenzen en Snaps-bewijs (23 oktober)

Drie directe opslagtoegangen in Clips/festival lopen via de bestaande
collectie-eigenaar: deurenmeting 467 naar 464, norm 464. Bestaande
collectietransacties blijven intact. De nieuwe interne festivallezer wordt
expliciet buiten de publieke kern-API gehouden. Media/festivalregressies
88/88; extra publieke-grenscontrole en festivalreeks 59/59. Corruptieweigering
van de losse Clips-lezer is geen nieuwe claim over de initialiserende fabriek.
PIN-hulpfuncties zijn inhoudelijk ongewijzigd uit gezinshulp naar gezinspin
verplaatst (10360 naar 9782 bytes), met dezelfde publieke exports en bestaande
hashcompatibiliteit. Pure compatibiliteitsproeven 23/23; gezins- en
bevoegdheidsregressies 25/25. Onafhankelijke review vond na API-correctie geen
blocker. Logs: /tmp/rtg-r3-owner-regression-local.log,
/tmp/rtg-r3-festival-boundary.log, /tmp/rtg-gezinspin-extract.log,
/tmp/rtg-r3-family-snaps-regression.log.

Snaps heeft een echte geïsoleerde HTTP/SQLite-proef met twee bevriende
accounts, een derde account en anonieme verzoeken. Positieve eigen controles,
verschillende foto-inhoud, volledige antwoordvorm, persistent snap/media-
verloop, sessie-identiteit en eenmalig openen worden gecontroleerd. Bestaand
negatief IDOR-bewijs wordt niet overschreven. Review vond aanvankelijk gaten
in payloadcontrole, verschillende fotofixtures en samenvoegen; die zijn
hersteld met tegenproeven. Herbeoordeling akkoord binnen deze beperkte scope;
18/18 gerichte proeven slagen (/tmp/rtg-r3-snaps-reviewed.log). Dit is geen
PostgreSQL-, crash- of productievrijgavebewijs. Appstatus volgt pas uit een
actuele geïntegreerde hermeting; geen handmatige groenverklaring.

De drie nieuwe tests zijn via de bestaande mutatiemotor op ingebouwde fouten
gezakt en dus aantoonbaar gevoelig. Bron is daarna hersteld, motor exit 0.
Log /tmp/rtg-r3-new-mutations.log. Dit bewijst niet dat iedere mogelijke fout
wordt ontdekt. Taalhermeting 27/27 geslaagd, expliciete beperkingen voor 114
talen behouden. CI op f79f081b56 faalde in preflight op verouderde afgeleide
artefacten; de betreffende generators zijn opnieuw uitgevoerd, niet de
kwaliteitsdrempels aangepast. Logs /tmp/rtg-r3-ci-f79-failed.log,
/tmp/rtg-r3-refresh-local.log en /tmp/rtg-r3-language-refresh.log.

Hermeting op b0733baac0: IDOR bevat nu voor alle drie Snaps-routes de
gekwalificeerde HTTP/SQLite-proef. De volledige rollenronde herhaalt
4514 routes / 9369 pogingen, nul verkeerde-roltoegang, lekken, persistente
onbevoegde wijzigingen of onbeslist bewijs. De bevoegdronde stijgt aantoonbaar
van 10 naar 11 BEWEZEN; 103 blijven NIET_GETEST. Dit is uitsluitend de dimensie
bevoegd, niet 11 apps met alle acht actuele bewijzen. Logs:
/tmp/rtg-r3-idor-b073.log, /tmp/rtg-r3-role-b073.log en
/tmp/rtg-r3-authority-b073.log. De bestaande harde preflight is lokaal groen
(/tmp/rtg-r3-check-b073.log); hij meldt tegelijk 900 verlopen APPWERKT-bewijzen.
Die melding is niet opgelost of genegeerd. Geen integrale vrijgaveclaim.

Volgende gedeelde oorzaken: de Foundation-desktop vraagt voor ouderprofielen
standaard een uitsluitend voor kinderen bevoegde leerlingwidget op (correcte
server-403). Bord/Schrift vereisen bovendien hun eigen schoolpersona's; een
widgetcorrectie kwalificeert die niet. Gegevens-start/zeg ontbreekt als
sessiegebonden isolatiebewijs bij 13 apps; die apps hebben ook andere open
routes. Beide pakketten worden binnen bestaande infrastructuur voorbereid.

23 oktober 2026 — Gedeelde widgetoorzaak hersteld: automatische leerlingpreview
alleen voor het passende bevestigde kindprofiel. Catalogus en handmatig gekozen
apps blijven bestaan; de serverpoort blijft ongewijzigd. De bestaande runtime-
sessiecontrole beschermt nu ook member-cacheantwoorden. Profielwissel en destroy
maken oude callbacks ongeldig; een oude finally kan geen nieuw verzoek wissen.
Gerichte Node 26-kwalificatie: 21/21, nul skips, inclusief echte browserwissel
ouder → kind → ouder, ouder-HTTP403, kind-HTTP200 en oorspronkelijke identity/
state-regressies. Log /tmp/rtg-r3-widget-complete.log. Onafhankelijke review van
het familiepad vond geen blocker; root beoordeelde de aanvullende memberguard.
Mutatieproef detecteert verwijderd browserexport (1/1); dit is beperkte
gevoeligheidsmeting, geen bewijs voor iedere mogelijke race. Log
/tmp/rtg-r3-widget-mutation.log. Geen APPWERKT-herkwalificatie geclaimd.

Diagnostische normmeting tijdens deze ongecommitteerde werkstand:
/tmp/rtg-r3-norm-current.log. Directe opslagdeuren vallen weer binnen 464 en
de te-grote-bestandengrens is hersteld. Nog rood: omvang 358/350, dubbeling
186/184, gedeelde kern 262/260, ongemeten mutatietoetsen 198/142 en drie
registers uit een vuile bronboom. Dit is geen kandidaatkwalificatie; registers
moeten na bronbevriezing opnieuw worden gemeten, niet handmatig groen gezet.

23 oktober — Gegevens-start/zeg krijgt een concrete telefoonflow-proef via de
bestaande IDOR- en bevoegdronde. Twee echt geregistreerde toestelgebonden
accounts: eigen gesprek, vervalste body-identiteit, wederzijdse overname vóór
afronding geweigerd, anoniem geweigerd, uitsluitend eigen kluisrij veranderd,
eigen identiteit en telefoon na herstart bevestigd. Alle users-kolommen worden
gehasht gecontroleerd; afwijkende antwoordstructuren en bestaande negatieve
bevindingen blijven blokkerend. Geen algemene adres/document/concurrencyclaim.
De eerste fixture miste het verplichte toestelbewijs; gecorrigeerd via de
bestaande binding en ondertekening, zonder serveruitzondering.

Onafhankelijke review vond geërfde opslagconfiguratie in de wegwerpwereld.
Gegevens- en Snaps-proeven kiezen nu expliciet lokale SQLite/disk en wissen
externe opslagconfiguratie. Tegenproeven erven opzettelijk onbereikbare
PG/Redis/S3-loopbackadressen en moeten nog steeds alle controles voltooien.
Gerichte eindrun: 24/24, nul skips, inclusief bestaande gegevenspoort en
bevoegd-consument. Log /tmp/rtg-r3-isolation-final.log. Geen echte betalingen,
productiegebruik, merge of uitrol. Nieuwe appaantallen vereisen hermeting.

Bounded normreview: de twee extra gedeelde namen projectieKoppel/projectieStand
komen uit expliciete doorgifte van spellen.js naar child-router spelprojectie.js;
de meter ziet aparte bestandsdomeinen. De extra namen grootboek (read-only
banklezer) en bereidVoor (contractvoorbereiding) hebben andere semantiek dan
hun naamgenoten. Geen veilige consolidatie aangetoond. Niet hernoemd of
verplaatst om aantallen te verlagen; deze normblokkades blijven open voor een
inhoudelijk onderbouwde oplossing, met ongewijzigde drempels.

Hermeting d8e1a45c21: de volledige rolproef herhaalt 4514 routes/9369 pogingen
zonder waargenomen verkeerde-roltoegang, lek, persistente onbevoegde wijziging
of onbesliste uitkomst. Gegevensroutes en Snaps staan nu in IDOR met hun ruwe
beperkte bewijs. Preflight groen na genereren van FUNCTIES.md; taalproeven
27/27. De drie vuile registerstempels zijn met echte hermetingen op de schone
bronstand hersteld. Norm blijft rood op vier grenzen: omvang 358/350,
dubbeling 186/184, gedeelde kern 262/260, ongemeten mutatietoetsen 197/142.
Logs /tmp/rtg-r3-role-d8e1.log, /tmp/rtg-r3-idor-d8e1.log,
/tmp/rtg-r3-check-d8e1-final.log, /tmp/rtg-r3-language-d8e1.log en
/tmp/rtg-r3-norm-d8e1.log. Nieuwe gegevensmutatie gedetecteerd; ongewijzigde
eerdere mutatieresultaten door bestaande motor hergebruikt.

De bevoegdronde meldde aanvankelijk 14 BEWEZEN. Deze uitkomst is inhoudelijk
afgekeurd: Bord/Schrift hadden alleen vier Foundation-schilroutes geraakt,
geen schoolobjecten of lessleutels. De bestaande appcontracten benoemen nu
expliciet de aanvullende docent-/leerlingcontext; gezinsbewijs kan die niet
meer als volledig kwalificeren. Concrete lekken blijven vóór dit ontbrekende
bewijs defect. 16/16 gerichte metertests slagen. Nieuwe runtimehermeting vereist;
de 14 mag niet als voortgang worden gebruikt. Zorg heeft wel vier geldige
gezinskruisparen; ook dat is uitsluitend bevoegdheid binnen de meetgrens.

De echte gecorrigeerde bevoegdronde op 0c4b12e4d7 levert 12 BEWEZEN en 102
NIET_GETEST. Bord/Schrift blijven open wegens de aanvullende schoolcontext;
Zorg is nieuw bevoegd binnen vier bestaande laad-kruisparen. IDOR/ROLPROEF
blijven volgens de bestaande bronafhankelijkheidscontrole geldig; geen nieuw
stempel zonder meting. Log /tmp/rtg-r3-authority-0c4b.log. De schoolguard is
onafhankelijk gelezen en zonder nieuwe blocker beoordeeld.

Volledige APPWERKT-browserhermeting gestart maar onderbroken vóór vastlegging:
een controle van de afhankelijkheden toont dat VOLTOOIPROEF (877e0459b6) en
LIEGRONDE (4ea4825c71) door gedeelde serverwijzigingen vervallen zijn. Eerst
die bestaande volledige bronmetingen vernieuwen, daarna APPWERKT samenstellen.
De onderbroken ronde /tmp/rtg-r3-appwerkt-0c4b.log is GEEN kwalificatieresultaat.
Lopende bronmetingen: /tmp/rtg-r3-completion-0c4b.log en
/tmp/rtg-r3-truth-0c4b.log; resultaat blijft open totdat deze werkelijk eindigen.

23 oktober — CI op 1053f97f3f blokkeerde op de achtergelopen BEWIJS-generator
(schoolguard kreeg een extra test) en vier gebouwde shellbestanden die
kwalificatie --uit-image niet terughaalde. De bestaande overdracht neemt nu
uitsluitend die vier expliciete buildoutputs mee; vóór vervanging moet lokale
inhoud HEAD of exact het image zijn. Serverdrift, ontbrekende imagebytes,
afwijzende commitcontrole en wijzigingen na de voorcontrole blijven rood.
29/29 gerichte kwalificatie-/ketentests, nul skips; onafhankelijke codereview
zonder blocker. Log /tmp/rtg-r3-image-transfer-final.log. Docker/Git zijn in de
nieuwe overdrachtfixture gesimuleerd, files en bytekwalificatie echt. Echte
Dockerkwalificatie moet CI nog bevestigen (lokaal geen Docker). Geen merge of
uitrol. De lopende voltooiproef leest dit kwalificatiescript niet; productbron
blijft ongewijzigd. LIEGRONDE wordt na deze scriptcommit opnieuw vernieuwd,
omdat haar afhankelijkheidssluiting niet volledig kan worden vastgesteld.

Hermeting na overdrachtsfix f17f3bc530: de echte GitHub Dockerkwalificatie
(bouw en byte-voorcontrole) slaagt, run 39877119961. Lokale preflight slaagt
na de bestaande FUNCTIES-/ARCHITECTUUR-generatie. De oorspronkelijke
shelloverdrachtsfout is als expliciete bronmutatie teruggebracht en door de
nieuwe regressieproef gedetecteerd; baseline en herstel groen, bewijs in
/tmp/rtg-r3-image-mutant-proof. Geen vrijstelling in de bytecontrole.
LIEGRONDE blijft 109 BEWEZEN/5 NIET_GETEST en BEVOEGD blijft 12/102, beide
op f17f3bc530 herhaald; geen stijging geclaimd door alleen registervernieuwing.
Logs /tmp/rtg-r3-check-f17-final.log, /tmp/rtg-r3-truth-f17.log en
/tmp/rtg-r3-authority-f17.log. De integrale apphermeting volgt nog na afloop
van VOLTOOIPROEF. Platform blijft ORANJE.

### Deep Green — actuele appmeting en gerichte CI-afsluiting (23 oktober)

De volledige VOLTOOIPROEF is zonder open scenario's afgerond: 110 apps met
330 gesloten bewijsschakels en nul open of onbewezen schakels. De vier
overige catalogusregels hebben geen voltooifixture en blijven daarom zichtbaar
als `GEEN_FIXTURE`; ze worden niet administratief groen gemaakt. De volledige
PostgreSQL-runner slaagt op dezelfde afbouwstand met **57/57 bestanden en 169
proeven**, zonder failures of skips. Logbestanden:
`/tmp/rtg-r3-completion-0c4b.log` en `/tmp/rtg-r3-pg-28bc.log`.

APPWERKT is daarna volledig herbouwd op `28bc8ef749`: **11/114 BEWEZEN,
99 NIET_GETEST en 4 GEEN_FIXTURE**, met nul gemeten browserdefecten. Zorg is de
nieuwe volledig bewezen app. Per bewijsdimensie: bereikbaar 107/114,
bedienbaar 95/114, menselijk 110/114, voltooibaar 110/114,
waarheidsgetrouw 109/114, persistent 110/114, bevoegd 12/114 en herstelbaar
110/114. Dit is een bronmeting, geen releaseoordeel. De vijf open
waarheidsgetrouwheidsregels zijn ingebedde OS-standen zonder zelfstandige
meetbare contractingang; de grootste kwalificatieachterstand blijft bevoegd
met 102 open apps. Log: `/tmp/rtg-r3-appwerkt-28bc.log`.

CI op `28bc8ef749` bevestigde preflight, lokale imagekwalificatie, CodeQL,
WebKit en de brede schermweergave, maar bracht ook concrete downstream-
regressies aan het licht. Die zijn bij de contractbron hersteld:

- `bevoegdContext` is begrensde appcontractmetadata en kan geen negende bewijs
  of uitslag worden; onbekende waarden sluiten.
- `actueleOnboarding` ververst alleen Foundation-opslag en geldt niet als
  identiteits- of autorisatiebewaker; de echte handlerpoort blijft leidend.
- Move houdt de chronologische eerstvolgende bestemming vast en beproeft een
  charter-luchthaven in een afzonderlijke reis, zonder een eerdere afspraak
  over te slaan.
- De horeca-PDA-proef schuift aan via het bestaande verplichte gratis account;
  anoniem aanschuiven blijft 401. De desktop-widgetproef herkent de retry via
  dezelfde locale-copybron die de knop tekent.
- De Foundation-melder op het lichte redactionele vlak gebruikt de bestaande
  leesbare Heritage-inktkleur; service-workerafdrukken zijn opnieuw opgebouwd.

Gerichte verificatie op Node 26.12.0: **95/95** contract-, register- en
generatorproeven, **15/15** gecombineerde horeca-PDA/wereld-desktop-
browserproeven, en **7/7** Move Design System-browserproeven. De volledige
statische preflight is groen; zij meldt terecht dat APPWERKT-bewijs door de
latere bronwijzigingen opnieuw vervalt en dus vóór kandidaatkwalificatie moet
worden herhaald. Geen kwaliteitsdrempel of autorisatiepoort is verlaagd.

De laatste drie schermscherfoorzaken zijn daarna bij hun contract gesloten.
De zelfstandige appdeur neemt een reeds aanwezige RTG- of gezinssessie mee
naar de beveiligde app-gids; zonder sessie blijft alleen de lokale titel en
toegangsweg zichtbaar. Acht kantoorapps lekken daardoor geen gidsinhoud en
houden hun terugkeerroute. De Foundation-livelesproef maakt een les via het
verplichte gratis account en houdt de gezins- en accountsleutels gescheiden.
Het handlerpoortregister benoemt `/api/foundation/les/maak` weer waarheidsgetrouw
als `AUTHENTICATED`. De gerichte deur-/lesstroomrun slaagt 4/4 en de relevante
contract- en autorisatieproeven slagen 53/53. Toegankelijkheidsmeting deel 3
meet 79 schermen met nul structurele en nul kwalificerende contrastfouten; de
afzonderlijke blinde-assenronde meldt vier notch-contrastsituaties als
werkvoorraad en telt die niet stilzwijgend als gekwalificeerd bewijs.
De volledige gewijzigde browserset is aansluitend samen herhaald: **28/28**
geslaagd, zonder skips (deur, kantoor, lesstroom, horeca-PDA, wereld-desktop en
beide Move-ronden).

Status blijft **ORANJE**. Open blijven de 102 appbevoegdheidsbewijzen, vier
voltooifixtures, vijf zelfstandige waarheidsgetrouwheidsingangen, vier rode
architectuurnormen, de adversarial rolvloer, twee volledige kandidaat-runs en
operationele staging-, herstel- en vrijgavekwalificatie. Geen merge of uitrol.

### Definitieve afbouw — vier browsercontracten en broncoherentie (30 oktober)

De eigenaarsopdracht omvat het volledige Deep Green- en Experience-plan:
APPWERKT, Experience Signatures en schermen, consolidatie van de bestaande
Design System-/Heritage-/Cinematic-uitvoering, Edge/Rahul/Spotlight, eigen
wereld- en appidentiteit, gecontroleerde verwijdering van legacy-stijlen,
toegankelijkheid, prestaties, veiligheid, menselijke en operationele proeven
en twee onafhankelijke eindruns op één kandidaat. Geen nieuw parallel register
of platform; productie blijft ongewijzigd zonder afzonderlijke vrijgave.

**Nulmeting, niet herhaald bewijs:** het opgeslagen APPWERKT-resultaat van
30 oktober 07:06 UTC op `336d8b60f5`, Node 26.12.1, meldde 110/114 volledig
bewezen apps en vier ontbrekende fixtures. De huidige reparaties vertrekken
van `2fa713559727e15b4743f8e837a9580050290140`. Wijzigingen aan meetinstrument
en gedeelde browserbron maken betrokken oud bewijs ongeldig. Daarom wordt
114/114 niet uit vier losse groene tests afgeleid.

De vier ontbrekende taken gebruiken nu het browserkanaal van de BESTAANDE
VOLTOOIPROEF en dezelfde APPWERKT-bronbinding:

- Juridisch: documenten openen, inhoud lezen en terugkeren, ook na herladen,
  nette serverherstart en crash. Geen kunstmatige mutatie van openbare tekst.
- Camera: echte browserframes met synthetische camerabron, lokale JPEG-export
  en decodevergelijking, export na nieuw browsercontext en serverherstel,
  annulering, geweigerde toestemming en een herstelbare camerafout. Geen claim
  over fysieke camera's of onbeproefde externe overdrachtsvormen.
- RTFoundation-keuze: vijf leeftijdscontexten via de canonieke RTG-ingang,
  zichtbare bediening, terug/vooruit, bewaarde keuze, herstart en crash.
- Videobellen: twee afzonderlijke leden via Rahul en Edge, voortlopende
  gedecodeerde video EN ontvangen audio in beide richtingen, dezelfde peer na
  signalingherstart/-crash, gesloten verbindingen en tracks na ophangen,
  geen herleving na herladen en een bewust nieuw gesprek. Synthetische media
  bewijzen geen fysieke microfoon, luidspreker, TURN of echt mobiel apparaat.

De browserbinding weigert verkeerde ingangen, ontbrekende bestemmingen of
zichtbare toestanden, paginafouten, te weinig schakels, tegenstrijdige tellingen
en niet-uitgevoerde herstelproeven. De runner stopt de afhankelijke keten bij
de eerste mislukte stap en bewaart die oorspronkelijke fout. Browserversie,
Node-versie en platform worden vastgelegd. Door onvolledig aantoonbare
dynamische afhankelijkheden blijft de bronafdruk voorlopig conservatief breed;
dit is geen claim van voltooide fijnmazige bewijsvernieuwing.

De RTFoundation-proef ontdekte een productfout in de bestaande Heritage-
overgang: `pageswap` probeerde een ontbrekend of ongeldig doeladres te lezen.
De animatie wordt nu alleen in die situatie overgeslagen; echte navigatie
blijft functioneren. Gerichte historie-, normale, geannuleerde en reduced-
motion-proeven bewaken dit. De Experience-inventaris koppelt een query-ingang
aan het fysieke document en behoudt query en fragment in de eigen appcontext.

**Gericht uitgevoerd op de werkstand, geen kandidaatkwalificatie:**
129/129 contract-/bewijs-/lifecycle-/Heritage-unittests, RTFoundation 1/1,
Heritage-browser 3/3, Videobellen met audio 1/1 en bundelbrowserregressies
13/13, zonder skips. Camera- en Juridisch-taken en de negatieve bel-/Clips-
proeven slaagden eveneens gericht. Bewijslogboeken:
`/tmp/rtg-completion-contract-final.log`, `/tmp/rtg-rtf-repaired.log`,
`/tmp/rtg-heritage-history-browser.log`, `/tmp/rtg-video-audio-final.log`,
`/tmp/rtg-bundle-browser-final.log` en `/tmp/rtg-four-completion.log`.
Het laatste log bevat ook de oorspronkelijke twee failures; de gerichte
herstelruns vervangen die niet stilzwijgend in de auditgeschiedenis.

De preflight vond vier reeds in HEAD aanwezige bundelproblemen. De bestaande
generator herstelt de verouderde app-main-uitvoer uit de nieuwere Zorg-bron;
drie te grote bronstukken zijn langs bestaande verantwoordelijkheden gesplitst.
Zakelijk- en Uitvoer-browserbundels bleven byte-identiek. Geen nieuwe dependency,
controller, stijlarchitectuur of normuitzondering. De vervangen monolithische
bronstukken zijn opgedeeld, niet als parallelle implementatie behouden.

**Restlijst blijft blokkerend:** volledige actuele VOLTOOIPROEF/APPWERKT-
samenstelling; Experience-contracten en 286 gerapporteerde schermmigraties
(nog actueel te bevestigen); echte Experience-artefactvalidatie en complete
bronafdruk; menselijke beoordelingen; kritieke financiële/autoriteitsketens;
PWA, echte apparaten, staging, monitoring, back-upherstel, rollback en twee
onafhankelijke eindruns. De Experience-nulstand blijft 0/114 apps, 0/316
schermen en 0/3.368 dimensiecellen. Die 3.368 zijn GEEN individuele
proefvoorwaarden: het bestaande register bevat 53.206 vereiste combinaties
vóór app-specifieke interacties. De oude vergelijking met 3.368 uitgevoerde
tests mag dus geen voltooiingsclaim worden.

Onafhankelijke bronreview vond dat de Experience-coveragelezer nog losse
artefactnamen accepteert en DS-stijlen/beeldassets niet volledig hasht.
Die gaten worden binnen de bestaande motor gesloten vóór bewijzen worden
gevuld. Ontbrekende menselijke en externe controles blijven expliciet open;
een AI-beoordeling sluit die niet. Status: **ORANJE, geen vrijgave**.

Afsluitcontrole van hetzelfde werkpakket: de vier browsercontracten sluiten nu
ook via `scripts/voltooiproef.js --alleen=...`, met herstartepoch per stap. De
onafhankelijke review vond dat RTF de na-herstartcontroles ten onrechte onder
herstelbaar boekte. Dat is gecorrigeerd én de gedeelde browserpoort vereist nu
een werkelijk geslaagde controle ná de relevante herstart/crash. De logs
`/tmp/rtg-browser-contract-{juridisch,camera,rtfoundation-keuze,videobellen}.log`
zijn gerichte werkstandmetingen; ze schrijven geen gedeeltelijk register.

De Experience-bewijslezer controleert nu echte artefactbytes, hashes,
configuratie, kandidaat, proeflog en exact gebonden waarnemingsdiagnostic.
Afbeeldingen, fonts, SVG, DS-CSS en gedeelde scripts vallen onder dezelfde
conservatieve bronhash. Tegenstrijdige dubbele bewijsrecords worden geweigerd.
De kandidaatpoort weigert ongecommitte Experience-invoer. Een integer lokaal
artefact betekent echter uitsluitend `VALID` voor inhoudscontrole: het krijgt
nog steeds `BLOCKED` voor kwalificatie zolang de koppeling aan de bestaande
vertrouwde bewijsuitvoering en getypepte apparaat-/methodevoorwaarden ontbreekt.
Menselijke zelfdeclaraties blijven eveneens geblokkeerd. Dit pakket bouwt
geen tweede bewijsmotor en claimt geen ervaringskwalificatie.

PR #702 is afzonderlijk alleen gelezen: nog open op
`8da28119e7bad72ed43dc93362d41468349d3809`, alle teruggegeven controles afgerond
met succes of expliciet overgeslagen. Dit is de bestaande Experience-branch,
niet de huidige `codex/deep-green-unified`-werkstand. Geen merge, push of
productie-uitrol uitgevoerd als onderdeel van deze controle.

De gezamenlijke afsluitset op Node 26.12.1 slaagt **191/191**, zonder failures
of skips (`/tmp/rtg-afbouw-source-final.log`). De bestaande preflight sluit
zonder fouten na herleiding van de bestaande kaarten, taalbewijzen en echte
websitebeelden (`/tmp/rtg-fixture-preflight-closed.log`). Haar waarschuwing over
318 vervallen APPWERKT-bewijzen blijft zichtbaar; dat is reden voor actuele
samenstelling op de vastgelegde bron, geen reden om de waarschuwing uit te zetten.

De aansluitende read-only DS-inventaris bevestigt **30/316** DS-routes. De
286 overige routes zijn **268 interfaces plus 18 redirects**; redirects worden
gekwalificeerd op overdracht, niet kunstmatig opnieuw vormgegeven. Er zijn
zeven bestaande schermpatronen en 21 gedeelde DS-componenten. Hotels is al een
gemigreerde referentie. RTDocs en Magnaat laden nog eigen stijlbronnen en
voorzijdes die de oude app verbergen en extra vaste navigatie tekenen. De
volgende echte consolidatie moet zo'n volledige route omvatten en vervangen
stijlcode verwijderen; alleen de voorzijde mooier maken voldoet niet. Er zijn
nog geen Experience Signatures of menselijke kwalificaties ingevuld.

#### Actuele deelkwalificatie op `39f5705b6e` (30 oktober)

De broncode blijft gedurende de voltooiingsmeting vast. De bestaande registers
worden opnieuw door hun eigen instrumenten geschreven; oude uitslagen worden
niet administratief opgewaardeerd. Node: **26.12.1**, lokale wegwerpservers,
synthetische accounts. Dit is nog geen bevroren vrijgavekandidaat.

- `ROLPROEF.json`: **4.514 routes, 9.369 pogingen**, nul open ACL's,
  privacylekken, onbesliste resultaten of blijvende wijzigingen. De 92 niet te
  kruisen en 836 niet beproefbare routes vallen niet onder dit bewijs.
- `IDOR.json`: geen nieuwe doorbraak of lek en geen verlies van eerder bewezen
  routestatus. De hoofdgang houdt **898 onbereikbare gevallen** en twee bekende
  fixture-409's zichtbaar. Gangtellingen mogen niet als volledige objectdekking
  worden gepresenteerd; financiële routes vragen hun eigen bereikbare proeven.
- Een andere agent vergeleek beide nieuwe registers onafhankelijk met de
  HEAD-versies, rekende alle rolrijen opnieuw na en controleerde bronversheid.
  Geen nieuwe regressie in die vergelijking; geen platformbrede groenverklaring.
- De bestaande `directpay-workers.pg.test.js` en
  `office-bank-open-workers.pg.test.js` slagen samen **10/10**, nul skips.
  Twee werkelijke workers, een eigen tijdelijke PostgreSQL 16-cluster op
  loopback, synthetisch geld, retries, conflicterende inhoud en procescrashes
  rond de commit. De cluster is na afloop gestopt. Geen productiegegevens,
  echte betaling, externe betaalrail of productiecapaciteit beproefd.

Logs: `/tmp/rtg-role-39f5705.log`, `/tmp/rtg-idor-39f5705.log` en
`/tmp/rtg-financial-workers-39f5705.log`. Tijdelijke logs zijn lokale
bewijsbronnen en vervangen geen overdraagbaar einddossier op de definitieve
kandidaat. De operationele vrijgavepoort meldt op deze commit **ONBEWEZEN**:
de volledige suite, schermsuite, releasepoort en stagingrepetitie zijn hier
nog niet integraal gekwalificeerd.

De read-only Hotels-contractvoorbereiding vond een belangrijke inventarisgrens:
`/apps/hotels.html` is een zelfstandig Travel-scherm met eigenaar
`verblijf.hotel`, maar de logische MAPPEN-functie Verblijven verwijst naar
`/apps/residentie.html`. De 67 Residence-interacties zijn geen Hotels-bewijs.
Een Hotels-schermsignature mag worden gedeclareerd; een appsignature mag geen
app-ID verzinnen, Residence overschrijven of diens bewijs lenen. Dit is geen
aanleiding om de afgesproken appcatalogus stilzwijgend uit te breiden.

De volledige `VOLTOOIPROEF` is vervolgens ononderbroken afgerond op dezelfde
broncommit: **114 scenario's, 342/342 taak-/opslag-/herstelbewijzen gesloten,
114/114 antwoord- of schermstapbewijzen menselijk**, nul open. De expliciete
vreemde-actorproeven sluiten voor 107 scenario's; zeven hebben die niet en
vragen de afzonderlijke bevoegdheidsbron. Dit is geen menselijke Experience-
beoordeling en nog geen APPWERKT-8/8-totaal. Het volledige log staat in
`/tmp/rtg-completion-39f5705.log`; het bestaande `VOLTOOIPROEF.json` bevat de
stappen en meetstempel.

De aansluitende waarheidsronde vond 112 bewezen ingangen en twee niet gemeten
querycontracten. Eén meetoorzaak: de observer verwijderde `?pas=rtg` uit de
landing terwijl het verwachte contract deze query behield. De kleine correctie
bewaart een expliciet gecontracteerde query, laat fysieke document-/tabcontracten
intact en weigert een vreemde origin. Verkeerde, ontbrekende, extra of dubbele
pasparameters krijgen geen passend bewijs. De bestaande beslisregel is niet
versoepeld. **27/27** liegronde- en appcontracttests slagen zonder skips
(`/tmp/rtg-truth-query-contract.log`). Het oude waarheidsresultaat wordt niet
handmatig opgewaardeerd: het geraakte instrument moet opnieuw meten. Deze
wijziging raakt de eerder gemeten voltooiings-, rol- en objectproeven niet.

#### APPWERKT-samenstelling op `0afc8afa15` (30 oktober)

De ononderbroken lokale browserronde is afgerond: **112/114** rijen met alle
acht bewijzen, **1.960/1.960** geïnventariseerde knoppen aangeraakt, nul niet
klikbare knoppen. De twee resterende defectoordelen zijn van de meter: voor
RTFoundation en Videobellen wordt `/apps/app.html?pas=rtg` ten onrechte als
letterlijke bestandsnaam gecontroleerd. Hun daadwerkelijke query-ingang en
bronbinding moeten behouden blijven; alleen de fysieke bestandscontrole moet
het documentpad gebruiken. De volledige uitslag blijft bewaard, zonder de twee
rijen handmatig groen te maken. Log: `/tmp/rtg-appwerkt-0afc8afa.log`.

De nieuwe LIEGRONDE sluit **114/114** binnen de lege-antwoordproef. BEVOEGD
sluit **114/114** binnen de eigen appcontracten. Onafhankelijke herafleiding
bevestigt de bronhashes en scenarioaansluiting. De verdeling is 99 expliciete
workflow-/tegenactorscenario's, drie routeprojecties, negen gezinsapps met
19 gescheiden ruwe paren, één cameraproef en twee statische/lokale contracten.
De open brede routeprojecties van die 99 scenario's worden daarmee niet
volledig gekwalificeerd. Lege-backendgedrag is evenmin bewijs van semantisch
juiste antwoorden gedurende alle bedrijfsprocessen.

Een reparatie aan de gedeelde APPWERKT-meter laat bestaande browserbewijzen
volgens hun huidige bronhashes vervallen. Eerst worden de twee geraakte
ingangen gericht getoetst. De oude 112 resultaten krijgen geen nieuwe
meetcommit. Een nieuwe integrale browserafleiding wordt pas op een volgende
stabiele meetstand uitgevoerd; de overige platform- en Experience-poorten
blijven afzonderlijk open. De twee onafhankelijke volledige eindruns zijn nog
niet gestart.

#### Gerichte Experience-uitvoering — Hotels (30 oktober)

De bestaande Experience-subprocessuitvoering is hergebruikt voor één getypeerd
bestemmingsbewijs: Hotels, aangemeld RTG-lid, normale toestand, Chromium op
390 × 844. De runner controleert de werkelijke bestemming, zichtbare en niet
bedekte kop, collectie, ingelogde eigenaar, documentantwoorden en browserfouten.
Een geldige uitvoering kan uitsluitend `PROVEN_IN_SCOPE` opleveren; de volledige
bestemmingsvoorwaarde blijft geblokkeerd zolang andere verplichte configuraties
ontbreken. Import van lokale artefacten levert geen nieuw uitvoeringsgezag op.
Menselijke kwaliteit blijft expliciet onbewezen.

De Hotels-signatuur benoemt bestaande handelingen en aanvullende toestanden;
die declaratie is geen kwalificatie. Hotels en de logische app Verblijven
(`/apps/residentie.html`) krijgen geen bewijs van elkaar. De uitgebreide
Edge-inhoud en volledigheid van dynamische bediening blijven te controleren.
De eerste 63 gerichte artefact-, dekkings- en uitvoeringscontroles slagen lokaal;
de oorspronkelijke registeractualiteitsfout is door herafleiding opgelost,
zonder een bewijsstatus op te waarderen. De echte browseruitvoering volgt pas
op een schone vastgelegde codeversie.

Scopeprecisering APPWERKT: 1.960 aangeraakte knoppen zijn de aangetroffen
bediening van de 112 bezochte apps. De twee query-ingangen vielen vóór
browserontdekking uit; hun bediening zit niet in die noemer.

#### Resultaten gerichte afsluiting (30 oktober)

- Hotels: **6/6** echte Chromium-browsertests op schone broncommit
  `af9ae5f8efceafb41d406824faf4720fa399535d`, nul skips. De bestaande
  Experience-runner produceert één getypeerd bestemmingsbewijs
  `PROVEN_IN_SCOPE`; het geheel blijft `INCOMPLETE`. Artefacten:
  `artifacts/experience/hotels-destination.{json,log,coverage.json}` en
  `artifacts/experience/report.json`. Dit is geen volledige schermkwalificatie.
- APPWERKT query-ingangen: op `4dcfe71fdc` bereikt de echte geselecteerde runner
  RTFoundation en Videobellen en raakt **5/5** respectievelijk **1/1** eigen
  knoppen. Het testcontract bewaakt dat APPWERKT en RAAKVLAK bytegelijk blijven.
  Log `/tmp/rtg-appwerkt-query-browser.log`. Deze proef kwalificeert de twee
  gemeten bereikbaarheid-/bedienbaarheidscontracten, geen nieuwe 114/114-afleiding.
- **18/18** gerichte query-/bestemmingscontroles en **30/30** bestaande
  bronafhankelijkheidscontroles slagen. Een aanvullende regressie verbindt de
  werkelijke virtuele query-ingang met `versheidVoor → controleer` in een
  afzonderlijke testrepository: vers bij de oorspronkelijke bron, vervallen
  bij gewijzigd document of meterhelper. Die gerichte proef slaagt ook.
- Drie bestaande Experience-integratieproeven slagen tegen de lokale server.
  De eerste sandboxpoging kon loopback niet openen (`EPERM`); na uitvoering
  met lokale loopbacktoestemming slagen 3/3, zonder code- of normwijziging.
- Onafhankelijke technische lezing vindt geen bewijsversoepeling. Metingen
  voor eindkwalificatie blijven afzonderlijke processen; `meet()` heeft nog
  gedeelde procescache en mag niet als twee onafhankelijke runs worden gebruikt.

De oudere 112/114-uitslag en het Hotels-deelbewijs blijven historische,
commitgebonden resultaten. Nieuwe bronwijzigingen krijgen geen terugwerkend
groen. Actuele integrale samenstelling, alle Experience-dimensies, menselijke
beoordeling, staging/herstel en twee schone eindruns blijven open. Geen merge
of productie-uitrol uitgevoerd.

#### Consolidatie documentfamilie — 30 oktober

Juridisch en de drie gepubliceerde documenten gebruiken nu de bestaande
DS-shell, lijst en lezer. Vier eigen stijlblokken (13.924 tekens) zijn verwijderd;
de gedeelde lezer krijgt uitsluitend een paginavariant voor documentritme.
Documenttekst en de twee scripts voor actuele prijzen/tarieven zijn behouden.
Geen nieuwe dependency, controller, opslag of autorisatiepad is toegevoegd.
De statische DS-inventaris telt nu 34 gemigreerde routes, tegenover 30 vóór dit
pakket. De 330 bestanden in die inventaris zijn niet dezelfde noemer als de
316 Experience-schermen; migratie is geen schermkwalificatie.

De gerichte browser- en inhoudscontroles slagen 11/11, zonder skips, op de
werkstand gebaseerd op `2bfbe1b2a1`. Log: `/tmp/rtg-legal-ds-final.log`.
Ze toetsen 390/820/1440 px, geladen DS, één titel/Edge, automatische
toegankelijkheid, 200% tekst, natuurlijke Tabvolgorde, documentterugkeer,
herladen, actuele prijsgegevens en de cookiemelding bij het eerste bezoek.
De bestaande VOLTOOIPROEF voor Juridisch sluit daarnaast de documenttaak,
publicatie na herladen/herstart en herstel na een echte servercrash.
Log: `/tmp/rtg-legal-completion-current.log`. Dit scenario levert geen
vreemde-actorbewijs of menselijke Experience-beoordeling.

Onafhankelijke codecontrole bevestigt behouden documentinhoud en prijsscripts.
De aanvullende controles uit die review zijn uitgevoerd. Eén fout in de nieuwe
test verwees naar `business` in plaats van het bestaande `business-lite`; de
test is gecorrigeerd naar de werkelijke API en veldbinding, zonder productprijs
of kwaliteitsgrens te wijzigen. De eerste mislukte run blijft bewaard in
`/tmp/rtg-legal-ds-browser-expanded.log`.

Open afsluitpunten: APPWERKT telt eigen knoppen; deze documentinterface werkt
via links. De gerichte hermeting bevestigt bereikbaarheid, maar geeft bij nul
eigen knoppen terecht `NIET_GETEST` voor bedienbaarheid. De drie documentlinks
zijn wel werkelijk getoetst door de taakproef. Een expliciete, afzonderlijk
geteste aansluiting voor linkbediening ontbreekt nog; het taakbewijs wordt
niet automatisch opgewaardeerd. Log: `/tmp/rtg-legal-appwerkt-scoped.log`.
Geen historisch register is door de gerichte runner overschreven.
De nieuwe Experience-signaturen zijn
contractdeclaraties, geen groene kwalificaties. Er zijn nog gedeelde
stijlinjecties; alleen de route-eigen CSS en legacy-stijlbladkoppelingen zijn
hier geconsolideerd. De globale DS-poort blijft geblokkeerd door de bestaande
31-byte groei in `public/apps/browser.html` (`scroll-margin-block-start:8rem`).
Die norm is niet verruimd en de focusverbetering niet verwijderd. De ratel kan
pas na een inhoudelijke oplossing opnieuw worden vastgelegd.

#### Uitvoeringsbesluit — bouwen vóór eindkwalificatie (30 oktober)

De eigenaar wil eerst de afgesproken functionaliteit en consolidatie bouwen
en integreren. De afzonderlijke menselijke pakketproeven worden uitgesteld;
de eigenaar test daarna samen met de integrator tijdens de gezamenlijke
eindkwalificatie. Ook de twee volledige onafhankelijke eindruns komen pas na
een gesloten bouwrestlijst op één schone kandidaat. Een gedeeltelijk pakket
of een historische registeruitslag wordt niet gebruikt als releasegroen.

Tijdens de bouw blijven gerichte ontwikkelcontroles nodig voor het gewijzigde
gedrag, broncontracten en veiligheidsgrenzen. Zij zijn geen volledige
kwalificatiecampagne en blokkeren onafhankelijke bouwwerkzaamheden niet.
Tests en scenario's worden met de implementatie meegebouwd; de volledige
browser-, menselijke, operationele en platformkwalificatie volgt gezamenlijk.
Geen productie-uitrol, merge of wijzigingen aan bewijsdrempels zijn hiermee
goedgekeurd. APPWERKT en EXPERIENCEWERKT blijven de bestaande bewijsbronnen;
deze afbouwadministratie beschrijft gebouwd/geïntegreerd en nog te kwalificeren.

De volgende bouwbatch combineert drie niet-overlappende wijzigingen: expliciete
documentlinkbediening in de bestaande APPWERKT-meter, de twee bestaande
leverancierswerkbladen op public/ds en concrete Experience-signaturen voor vijf
reeds gemigreerde schermen. Daarnaast gebruikt de terugvaltekst van vijftien
oude doorverwijsadressen het bestaande DS-statuspatroon. De omleidingsscripts,
query-overdracht en oorspronkelijke bestemmingen blijven behouden. Een
gemigreerde redirect is geen nieuwe app en kwalificeert zijn bestemming niet.

#### Bouwbatch — centrale patronen en herstelgedrag (30 oktober)

- Vijftien aliasdocumenten gebruiken het bestaande DS-statuspatroon. De
  bestemmingen, meta-refresh en omleidingsscripts zijn behouden. Vijftien
  route-eigen stijlblokken (10.200 tekens) zijn verwijderd. De snelle
  bron-/navigatiecontrole sluit 15/15; de voorbereide browserproef wacht op de
  latere kwalificatie. Dit zegt niets over de doelapps zelf.
- De leveranciersbladen Aanvragen en Service zijn op bestaande DS-elementen
  aangesloten, met dezelfde IDs, tokens, API's en bestaande actiehandlers.
  De aanvraagrenderer ondersteunt optioneel de bestaande DS-klassen; oudere
  callers behouden hun gedrag. Nog niet gesloten: de bestaande `metgezel.js`
  biedt leveranciers-Rahul via `/api/supplier/ai`, handenvrij en Samen, terwijl
  de DS-shell niet al die functies vervangt. Het script is daarom behouden.
  De twee routes zijn **in bouw**, niet volledig DS-gemigreerd of gekwalificeerd.
  Hun resterende stijlinjectie is geen uitzondering op de norm. De gerichte
  browserproef is voorbereid; loopbackstart gaf EPERM en de escalatie is
  afgebroken. Er is voor deze proef geen geslaagde browseruitslag.
- Ghost onderscheidt ontbrekende inlog, geweigerde toegang, netwerkfalen en
  onvolledige voorspellingen; de gebruiker krijgt waar passend een herprobeeractie.
  Voertuig bewaart de gekozen wagen tijdens verversen en meldt bij een mislukte
  laadactie geen succes. De bijbehorende browserscenario's zijn meegebouwd,
  niet als uitgevoerde kwalificatie geregistreerd.
- Routedekking bewaart de nieuwste zoek-/paginakeuze wanneer oudere antwoorden
  later binnenkomen. Drie gerichte controllerproeven sluiten; daadwerkelijke
  browser-/Experience-kwalificatie blijft een afzonderlijke verplichting.
- Vijf bestaande DS-schermen krijgen concrete Experience-signaturen: Boeken,
  Ghost, Voertuig, Hangar en Routedekking. Dit zijn ontwerp- en taakcontracten,
  geen menselijke beoordelingen of uitgevoerde ervaringsbewijzen.
- APPWERKT krijgt expliciete linkbediening naast knopbediening. EXPERIENCEWERKT
  neemt beide soorten bediening in zijn inventaris op, zonder een succesvolle
  klik als volledig ervaringsbewijs te behandelen. Ontbrekende of ongeldige
  navigatiegegevens blijven open. Historische APPWERKT-uitslagen worden hierdoor
  niet opnieuw groen verklaard; de geselecteerde browserproeven zijn voorbereid
  voor de kwalificatiefase.

De bouwstand is geen releasekandidaat. De bestaande DS-ratelbevinding in
`browser.html`, de leveranciersbegeleidingslaag, overige schermmigraties,
actuele APPWERKT-afleiding, volledige Experience-bewijzen, menselijke taken en
operationele kwalificatie blijven zichtbaar open. Geen merge of deployment.

Bouwcontrole van deze werkstand: 19 gewijzigde/nieuwe JavaScript-bestanden
parsen zonder syntaxfout; de bron-diff bevat geen whitespacefouten. De
DS-controle meldt drie open punten: de bestaande groei in `browser.html` en
de behouden metgezel-injectie op elk van de twee leveranciersroutes. Een
ontbrekende letterlijke routemontage in de voorbereide browsertoets is
gecorrigeerd naar expliciete routeconstanten; de toets is daarmee niet als
uitgevoerd aangemerkt. De onafhankelijke bronreview van de redirects en
zoekvolgordereparatie vindt geen nieuwe blocker binnen die beperkte scope.
Een verlopen kantoorsessie blijft bij HTTP 401 naar de bestaande inlogdeur
gaan; de zoekvolgorderegel vervangt die autorisatieafhandeling niet.


#### Bouwbatch — één eigenaar per verantwoordelijkheid (30 oktober)

De eigenaar vraagt de volledige code onderhoudbaar en uitbreidbaar te
consolideren. Dat betekent één actieve implementatie per gedeelde
verantwoordelijkheid, niet blind alle gelijknamige functies samenvoegen.
Gegenereerde bundels blijven afgeleide distributieartefacten; bronparts zijn
hun enige bewerkbron. Verschillende productcontracten houden hun verschillen.
Geen nieuwe apps, registratiesysteem, dependency of uitvoeringscontroller is
voor deze batch toegevoegd.

Gebouwd en geïntegreerd in de werkboom vanaf `3b07587407ff9123dd8678dba0c63611d649d64b`:

- **CSV-celveiligheid:** `server/lib/csvcel.js` vervangt dubbele
  prefixneutralisatie en quote-escaping in facturen en Office. De publieke
  factuurexports blijven behouden. Facturen houden numerieke waarden/selectieve
  quotes; Office houdt tekstbehandeling/altijd quotes. Drie pure regressies
  controleren 23 letterlijke gevallen, echte Office-export en afwijzing zonder
  opslag of auditmutatie. De onafhankelijke review vergelijkt bovendien 5.000
  deterministische invoerwaarden met beide oude uitvoercontracten.
- **Metgezel:** de oude Rahul-controller stond achter de constante
  `eigenRahul=true`. Die onbereikbare request-, render-, polling- en
  observercode is verwijderd uit de bronparts. Exclusief bijbehorende
  balk-/seintjesstijlen zijn na consumentencontrole verwijderd. Het geleverde
  metgezelbestand is 28.747 bytes kleiner; dit is niet nogmaals opgeteld bij
  de bronparts. Actieve Samen, Rahul-tab en handenvrij blijven behouden.
  De eerdere formulering over leveranciers-Rahul in metgezel is hiermee
  verfijnd: de actieve requestweg zit in Rahul-tab/handenvrij, de verwijderde
  leveranciersaanroep in metgezel was al onbereikbaar.
- **Edge → bestaande Rahul:** waar de bestaande publieke hook aanwezig is,
  kiest de DS Edge geen tweede actor of transport. De hook meldt nu awaitbaar
  of een vraag is overgenomen. Niet-gereedheid, bezetting en openfouten laten
  de Edge-invoer behouden. De bestaande vraagfunctie reserveert de lopende
  vraag vóór haar eerste await; een externe vraag overschrijft geen lokale
  werkbladdraft. Negen gerichte controles draaien ook de werkelijke Rahul-tab
  met de bestaande sessieopslag, inclusief leverancier/lid, gelijktijdige
  ingangen, herstel en onderdrukking van een laat antwoord van de vorige actor.
  De onafhankelijke P2-bevinding over een niet-waarneembare overdracht is
  hiermee hersteld en opnieuw beoordeeld. Dit is geen complete autorisatie-
  of browserkwalificatie.
- **Wonen-familie:** Mijn thuis, Onderhoud en Woningdossier hergebruiken
  bestaande DS-kaarten, velden, lijsten en dialoog. De exclusieve
  `rtg-wonen-2026.css` is verwijderd: 7.520 bytes en vier `!important`.
  IDs, API's, authenticatie, opslag en acties blijven behouden. Alle benodigde
  gedeelde scripts blijven beschikbaar. De review vond dat `ios.js` de
  header nog naar `ios-*` ombouwt; daarom blijft het bestaande `ios.css`
  tijdelijk geladen. Die afhankelijkheid krijgt geen uitzondering of
  groenstatus. Vier browserproeven staan klaar en zijn niet uitgevoerd.

De drie Wonen-routes en twee leveranciersroutes blijven **in bouw**. De
statische DS-poort noemt 21 bevindingen: de bestaande 31-byte browserratel,
twee leveranciersafhankelijkheden en zes gedeelde presentatieafhankelijkheden
op elk van de drie Wonen-routes. Dit zijn geen 21 onafhankelijke productbugs;
ze sluiten grotendeels op dezelfde gedeelde presentaties aan. Geen norm is
verruimd. De volgende gedeelde bouwsnede moet Rahul-tab/Samen/handenvrij en
bestaande scherm-/desktopbediening onder het DS brengen met behoud van hun
hooks, context en acties, voordat meer families op diezelfde blokkade landen.
De eerdere voorraad van 49/316 statisch gemigreerde Experience-routes blijft
49/316: vijftien redirects en 34 overige schermen. Dat is geen bewijs voor
49 gekwalificeerde gebruikerservaringen.

Gerichte ontwikkelbewijzen staan in `/tmp/rtg-consolidatie-bouwcontrole.log`,
`/tmp/rtg-consolidation-independent.log`, `/tmp/rtg-rahul-rereview.log` en
`/tmp/rtg-metgezel-css-cleanup.log`. Twee historische randen-bronasserties
wezen naar de onbereikbare controller; hun vervanging toetst actieve
open/sluit-/aansluitpaden. Overlap, focus, safe areas, tekstvergroting en
compacte-standpersistentie zijn daardoor niet ineens bewezen en blijven
expliciete eindproeven. De volledige suite, browserkwalificatie, menselijke
beoordeling en operationele proeven zijn in deze bouwbatch niet uitgevoerd.

De afhankelijkheidsmeting vóór deze consolidatie telde 63 opwaartse en 107
primitief-naar-domeinkoppelingen (de oudere 105 is geen actuele stand), nul
onverklaarde randen en 260 gedeelde kernnamen. Verklaard is niet hetzelfde
als wenselijk; autorisatie- en auditverbindingen worden niet losgemaakt om
alleen een teller te verlagen. De CSV-verplaatsing verlaagt onderhoudsduplicatie,
maar er wordt geen daling van de koppelingsteller geclaimd.

Nog te sluiten: de gedeelde presentatieafhankelijkheden, resterende
scherm-/Experience-signaturen en migraties, actuele APPWERKT-afleiding,
alle toepasselijke Experience-dimensies, volledige veiligheidsketens,
menselijke/operationele kwalificatie en twee onafhankelijke eindruns op één
schone kandidaat. De werkboom is geen releasekandidaat. Geen merge of uitrol.

#### Doorlopende afbouw — gedeelde bediening en bewijsgrenzen (30 oktober, vervolg)

Werkstand blijft de integratiewerkboom boven
`3b07587407ff9123dd8678dba0c63611d649d64b`, Node `26.12.1` op macOS arm64.
Dit zijn gerichte ontwikkelresultaten, geen kwalificatie van een schone
kandidaat. De historische APPWERKT-afleiding noemt **112/114** op
`0afc8afa15`; de laatste twee queryroute-meterreparaties bestaan al in de
latere bron. Er wordt geen actuele 114/114-afleiding uit oudere resultaten
geconstrueerd. EXPERIENCEWERKT blijft **0/114 apps, 0/316 routes en
0/3.368 voorwaarden** met geldig integraal bewijs. De huidige wijzigingen
vragen vernieuwing van de daadwerkelijk getroffen bewijzen.

Afgebakende oorzaken afgesloten met gerichte regressies:

- **Eén presentatie per host:** volledige DS-hosts gebruiken de canonieke
  componenten voor Rahul, Samen, handenvrij, conceptwerk, de inlogdeur,
  export en iOS-gebaren. De bestaande owners, API's en autorisatie blijven
  leidend. Legacy-hosts behouden hun oorspronkelijke presentatie totdat hun
  eigen migratie klaar is; die bron is niet globaal verdwenen. Rahul gebruikt
  op DS een expliciete eigenaarstaat en geen geïnjecteerde verbergstijl.
  De drie PDA's behouden na review hun bestaande Workspace Runtime en iOS-
  gedrag. Hun oude lokale opmaak is vervangen, niet hun functionaliteit.
- **Rahul-resultaat en akkoord blijven bij actor én selectie:** de request-
  context is een onafhankelijke kopie. Een laat resultaat voor een ander
  object krijgt geen concept, uitvoeringsclaim of goedkeuring. Actorwisseling
  wist ook zichtbare oude concepten en invoer. Een nieuwe vraag trekt het oude
  voorstel in vóór transport. HTTP-fouten en negatieve productantwoorden
  worden niet als uitvoering gepubliceerd. De bestaande approval-owner
  controleert dezelfde context vóór verzending en na het antwoord; een oude
  bevestigingsronde mag een nieuw voorstel niet verwijderen. Onafhankelijke
  review vond en hielp deze twee laatste gaten sluiten. Geen tweede agent,
  uitvoeringsketen of serverautorisatiemodel toegevoegd.
- **Werkelijke bediening:** leveranciersflows zijn in Chromium uitgevoerd
  met echte geïsoleerde testserverdata: melding, antwoord, herladen, reactie,
  status en accountdeur. Zes proeven slagen, inclusief Rahul op DS en twee
  legacy-hosts. Een gevonden legacy-headerregel kneep de Rahul-ingang tot
  40 px; de bestaande regel is hersteld naar 44 px. De drie PDA's doorlopen
  aanmaak, conceptgeneratie, filtering, CSV/JSON-download, focus, Tab en
  Escape op 390/820/1440 px. Dat bewijst deze taken, niet menselijke premium-
  kwaliteit. De verdere canonieke wereldwerkruimtepresentatie wordt daarna
  afzonderlijk gecontroleerd.
- **APPWERKT-navigatieguard:** de onafhankelijke tegenproef vond dat een
  ongeoorloofde redirect wel werd afgekeurd maar toch bezocht. Alleen de
  daadwerkelijk aangeklikte documentrespons wordt nu zonder automatische
  redirects opgehaald. Iedere 30x blijft expliciet onbewezen in dit directe
  navigatiecontract; aliasgedrag heeft zijn eigen proef. De 15 browserproeven
  slagen, inclusief externe bestemming, lus en meerstapsredirect, zonder
  verboden bezoek. De aparte aliasdocumentproeven slagen 16/16 en
  Ghost/Voertuig-herstel 5/5. Aliasproeven zijn geen domeinketenkwalificatie.

De stijlscanner maakt nu onderscheid tussen bewezen DOM-laadpaden,
mogelijk geladen bronnen en worker/precachevermeldingen. De bestaande
AST-infrastructuur wordt gebruikt, zonder nieuwe parser of interpreter.
Onzekerheid blokkeert migratiegroen. Onafhankelijke review vond ontbrekende
tegenproeven voor gewijzigde DS-aliases, relatieve adressen en overschaduwde
workerbindings; die zijn hersteld, inclusief overschreven DS-testmethoden.
De bronratels blijven intact. De tussenmeting in
`/tmp/rtg-ds-bronmeting-20261030.json` telt 330 HTML-bestanden over het hele
publieke oppervlak, **niet** een nieuwe Experience-noemer. Met de aangescherpte
laadgraaf kwalificeert zij voorlopig nul statisch schone routes: gedeelde
laadfuncties zijn nog niet volledig herleid. Dit is geen vergelijkbare
terugval van de oude 49/316 en ook geen groenverklaring. De 316 Experience-
routes, hun redirects en menselijke bewijsverplichtingen blijven ongewijzigd.

Meetbare bronopruiming tegenover deze HEAD, vóór de volgende browsermigratie:
23 lokale stijlblokken verwijderd, samen 26.579 bytes. Daarnaast is de eerder
genoemde exclusieve Wonen-CSS van 7.520 bytes verwijderd. Afgeleide bundels
worden niet nogmaals als verwijderde broncode geteld. De gedeelde legacy-
fallbacks hebben nog consumenten en blijven dus zichtbaar in de restlijst.

`/tmp/rtg-gedeelde-consolidatie-20261030.log` bevat de gecombineerde gerichte
ontwikkelcontrole: **120 geslaagd, 0 gefaald, 0 overgeslagen**. Dat resultaat
dekt de genoemde geselecteerde tests; het is geen platformbrede run.
De actuele PR #702-status is apart gelezen: head
`8da28119e7bad72ed43dc93362d41468349d3809`, open en niet gemerged, 37
succesvolle en vijf overgeslagen checks. Die CI hoort niet bij deze gewijzigde
lokale werkstand; de overgeslagen controles zijn geen lokaal eindbewijs.

Directe voortzetting: bestaande appmenu-owner toegankelijk onder DS afbouwen;
canonieke presentatie van de bestaande zelfstandige wereldwerkruimte inclusief
beeldeditor en widgets afronden; browserchrome met behoud van de gedeelde
ledenwebsite-renderer consolideren; daarna de bronafhankelijke inventarissen
eenmaal bijwerken. Geen oude werkruimte of besturing verwijderen om een
stijlpoort te passeren. De onbesliste laadpaden, overige schermfamilies,
menselijke taken, financiële/operationele poorten en twee onafhankelijke
eindruns blijven open. Er is niets gemerged of uitgerold.

#### Doorlopende afbouw — gedeelde eigenaren en werkelijke opslag (30 oktober, avond)

Vervolg op dezelfde gewijzigde werkboom boven `3b07587407ff9123dd8678dba0c63611d649d64b`,
Node `26.12.1`. Geen nieuwe kandidaat, merge of uitrol. Onderstaande controles
zijn ontwikkelbewijs; APPWERKT en EXPERIENCEWERKT zijn hiermee niet opnieuw
integraal gekwalificeerd. De historische APPWERKT-stand blijft 112/114;
Experience blijft 0/114 apps, 0/316 routes en 0/3.368 voorwaarden.

Gedeelde oorzaken die nu technisch zijn aangepakt:

- **Instellingen en basis:** dezelfde RTGBediening-/RTGGids-eigenaren gebruiken
  op DS native dialogen en centrale componenten. Oude basis-, springlink- en
  instellingenstijlen worden op DS niet meer geïnjecteerd. Focus, tekstvergroting,
  verbindingsmeldingen en bestaande toegankelijkheidsvoorkeuren blijven werken.
  Heropening leest de actuele voorkeuren bij hun bestaande eigenaren; de oude
  lege Widgets-helper is verwijderd. Twee instellingenbrowserproeven slagen,
  inclusief legacy-CSS die bytegelijk blijft, 390/820/1440 px en 200% tekst.
  Twee echte Wonen-basisproeven slagen, inclusief vertraagde en negatieve
  gidsantwoorden. De mobiele werkruimte-springlink focust nu de werkelijke
  inhoud; een `display:contents`-container kan zelf geen focus ontvangen.
- **Waarheidsgetrouwe hulplaag:** HTTP-fouten, negatieve productantwoorden en
  antwoorden voor een andere sessie geven geen onterechte bevestiging. De
  oorspronkelijke sheet en actor blijven aan het verzoek gekoppeld. Drie
  gerichte helperproeven slagen; actieklikken via de echte hulplaag worden
  aanvullend gecontroleerd. Geen autorisatie- of servercontract gewijzigd.
- **Taal en beweging:** de bestaande i18n-owner gebruikt `taalkeuze.css` en
  een native DS-dialoog. Alle 114 registercodes blijven bij dezelfde matcher.
  De oude globale reduced-motion-regel creëerde ongewenste overgangen op
  flex-afmetingen en veroorzaakte tijdelijk ingeklapte werkruimteframes.
  Die legacy-stijl wordt op DS niet meer geladen. Drie browserproeven slagen
  voor DS, RTL, grote tekst, zoeken, snelle keuzes, een expliciete spraakfixture
  en legacy. Dit is geen kwalificatie van een externe vertaal- of spraakdienst.
- **Universele zoekingang:** Sprong behoudt zijn index, appmenu-handelingen en
  API. Op DS komt de vorm uit `sprong.css`; native modaliteit sluit de
  achtergrond af. Een laat catalogusantwoord na sluiten steelt geen focus.
  Vier gerichte DS/bodyproeven en de tien bestaande legacy-browserproeven
  slagen. Geen tweede zoekmotor of aparte bestemmingenlijst toegevoegd.
- **Werkruimteopslag:** A → B → A zijn drie bewuste wijzigingen, geen retry
  van de eerste A. Cards gebruikt de bestaande RTGIdem-sleutelgenerator;
  People geeft die door via het bestaande contract. Een retry na verloren
  antwoord behoudt sleutel en inhoud. Een gewijzigde sessie blokkeert vóór
  verzending en vóór de succesweergave; `ok:false` en ongeldige antwoorden
  leveren geen opslagclaim. Zes gerichte ownerproeven en de echte
  opslag/teruglees-/antwoordverliesproef slagen. De mobiele beeldeditor is
  via de bestaande Edge-actie weer vanuit gesloten toestand bereikbaar.
- **Browserapp:** twee eigen stijlblokken vervangen door de centrale
  browsercomponent. Zes gerichte proeven slagen; een oud gidsantwoord schrijft
  niet meer naar een losgeraakt rooster. De gedeelde `webblok.css`-renderer
  blijft een expliciet volgend pakket en is niet stil verwijderd.

De centrale sequentiële browsercontrole op de geïntegreerde taalbron is
vastgelegd in `/tmp/rtg-gedeelde-browser-vervolg.log`: 6 geslaagd, 1 gefaald,
0 overgeslagen. Basis 2/2, taal 3/3 en de werkruimteproef over de zes betrokken
routes slagen. De aparte appmenu-headercontrole faalt nog bij Studio en grote
tekst; deze concrete geometriefout wordt gericht gesloten. Een geslaagde
deelproef verandert dit samengestelde resultaat niet in groen.

De bestaande DS-compiler controleert nu ook verplichte tokennamen. Een
daadwerkelijk gevonden fout `--ds-radius-veld` is vervangen door het bestaande
inhoudstoken. De tegenproeven controleren ontbrekende namen, commentaar,
tekenreeksen en deels overeenkomende namen. Een expliciete fallback mag.
Dit bewijst naamgeldigheid, geen cascadebereik of contrast. Samen met de
begrensde laadgraafproeven: 21 geslaagd, 0 gefaald, 0 overgeslagen in
`/tmp/rtg-ds-broncontract.log`. Onopgeloste laadpaden blijven fail-closed.

Meetbare opruiming tegenover HEAD: **25 lokale stijlblokken, 34.474 bronbytes**
verwijderd, over 21 gewijzigde HTML-bestanden. Daarnaast blijft de exclusieve
Wonen-stijlbron van 7.520 bytes verwijderd. Bundeluitvoer wordt niet dubbel
geteld. Gedeelde legacy-fallbacks met resterende consumenten zijn niet globaal
verwijderd; minder DS-injecties is dus niet hetzelfde als nul legacy in RTG.

Direct verder: appmenu-geometrie afronden; negatieve serviceactieproeven
afronden; renders inspecteren; bronafhankelijke kaarten en cacheafdrukken
eenmaal coherent bijwerken. Daarna de volgende gedeelde legacy-presentatie
en onbesliste laadpaden sluiten. Alle overige schermfamilies, actuele
APPWERKT-afleiding, menselijke Experience-proeven, financiële/operationele
kwalificatie en twee onafhankelijke eindruns blijven zichtbaar open.

#### Doorlopende afbouw — bereikbare bediening en behoud van werk (31 oktober)

Vervolg op de gewijzigde werkboom boven
`3b07587407ff9123dd8678dba0c63611d649d64b`, met Node `26.12.1` op Darwin arm64.
Dit is nog geen bevroren kandidaat. De onderstaande gerichte browserproeven
gebruiken eigen loopbackservers, geïsoleerde testgegevens en Chromium; zij zijn
geen bewijs van staging, echte betalingen, menselijke beoordeling of alle apps.

- **Juridisch:** de echte APPWERKT-meter opent de drie juridische documenten
  en keert terug naar de werkelijk zichtbare Command-inhoud. De oude titel- en
  shellverwachting beschreef het huidige product niet. Titel, toegestane URL,
  succesvolle documentrespons en niet-afgedekte inhoud blijven verplicht;
  foutieve redirects en overlays blijven rood. De echte navigatieproef sluit
  4/4 links, één geslaagde test in `/tmp/rtg-juridisch-echte-route.log`.
  Onafhankelijke review bevestigt deze beperkte navigatiescope.
- **Hulp en overdracht:** de eerder open appmenu-geometrie is hersteld. De
  bestaande eigenaren behouden hun diensten en acties, met gecontroleerde
  negatieve HTTP-/productantwoorden en actorwisseling. De serviceproeven
  slagen 16/16 (`/tmp/rtg-basis-service-browser.log`), overdracht 3/3
  (`/tmp/rtg-overdracht-browser.log`). De eerste samengestelde 6/7-run blijft
  historische rode informatie; een latere afzonderlijke proef heeft het
  appmenu gecontroleerd, niet dat oude resultaat herschreven.
- **Rahul-kop:** een volledige DS-host met zichtbare Edge gebruikt diens
  bestaande Rahul-ingang. De headerfallback blijft voor hosts zonder Edge en
  de berichtmodus; de actie heropent het bestaande werk en bewaart concepten.
  Zeven browserproeven slagen (`/tmp/rtg-rahul-header-browser.log`), inclusief
  echte leveranciersacties en twee legacy-hosts. Geen tweede Rahul-owner.
- **Glyf, knoppen en focus:** de bestaande glyf krijgt centrale afmetingen,
  kleine knoppen en chips behouden het DS-aanraakdoel. De coverfocus gebruikt
  een contrasterende ring met donkere onderrand; een lichte dialoog boven een
  cover behoudt zijn eigen contrast. De eerste contrastproef vond een echte
  tekortkoming, waarna deze gericht is hersteld. Acht gecombineerde
  bediening-/leveranciersproeven slagen zonder skips in
  `/tmp/rtg-bediening-geometrie-browser.log`; de drie PDA-taken inclusief echte
  downloads slagen in `/tmp/rtg-pda-icoon-browser.log`. Dit omvat
  390/820/1440 px en waar aangegeven 200% tekst, geen claim over alle apparaten.
- **Gepubliceerde webinhoud:** de bestaande renderer gebruikt nu
  `componenten/webblok.css`; de dertien bloktypen, ontsmette makerskleuren,
  beeldinhoud en bestaande berichtenroute blijven behouden. Formulieren
  behouden dezelfde DOM, selectie, invoer en herhaalsleutel bij formaatwisseling.
  Onafhankelijke tegenproeven vonden twee oude racecondities: overlappende
  submits konden een nieuwe sleutel wissen, en een oud pagina-antwoord kon
  nieuwere navigatie overschrijven. Beide zijn centraal hersteld met één
  lopend verzoek per formulier en een navigatiegeneratie. Geen tweede
  formulieropslag of router. Achttien gerichte pure browser-/webblokproeven
  slagen; de onafhankelijke herreview herhaalde de zestien webblokproeven.
  De browserherproef blijft vereist voor sluiting van dit pakket.
- **Werkelijke canvas-owner:** de bestaande Heritage-canvasregistratie en
  Workspace Runtime blijven actief. DS geeft hun bestaande werkvlak een
  passende flex- en scrollpresentatie; de browser is niet uit het register
  verwijderd om een controle te laten slagen. De eerste echte herproef vond
  mobiele menu-overlap en een verzenddoel van 39,375 px. De menu-owner herkent
  nu ook de verplaatste werkbalk en het formulier gebruikt het bestaande
  DS-doel van 48 px. De rode 4/6-run staat in
  `/tmp/rtg-webblok-canvas-browser-voor-herstel.log`; sluiting volgt uitsluitend
  uit de gerichte herproef.

De laadgraafscanner bewijst nu ook de echte serverkopvolgorde en begrensde
native-documentaliases/ankerdownloads. Onbekende setters, prototypewijzigingen,
bindingmutaties en niet-herleide loaders blijven blokkerend. De laatste
scanner-/webblokselectie slaagt 35/35 in `/tmp/rtg-scanner-webblok-pure.log`;
dat is geen vrijbrief om alle mogelijke legacybronnen als inactief te behandelen.
De onafhankelijke bronreview vond juist nog echte oude stijlinjecties in
cookie, sneltoets en volscherm. Deze worden als gedeelde productpakketten
opgepakt, zonder verdere parseruitbreiding als vervanging voor consolidatie.

De actuele integrale tellers worden hiermee niet verhoogd: APPWERKT blijft
historisch 112/114 op zijn eigen bron; EXPERIENCEWERKT heeft nog 0/114 apps,
0/316 routes en 0/3.368 dimensieverplichtingen volledig geldig. Een signature,
verwijderd stijlblok of geslaagde ontwikkelproef is geen volledige kwalificatie.
Menselijke taken, overige schermfamilies, operationele en financiële poorten,
bewijsactualiteit en de twee onafhankelijke eindruns blijven open. Geen merge
of uitrol uitgevoerd.

#### Gesloten gedeelde ontwikkelpakketten — vervolg 31 oktober

Nog steeds de gewijzigde werkboom boven `3b07587407ff9123dd8678dba0c63611d649d64b`;
geen releasekandidaat. De eerder genoemde browserherproeven zijn nu uitgevoerd:

- **Webblok en browsercanvas:** echte makersinhoud met dertien bloktypen,
  navigatie/tabs, behouden formulierinvoer bij formaatwisseling en precies één
  opgeslagen aanvraag bij antwoordverlies/herhaling zijn gericht bewezen.
  Een HTTP 200 alleen betekent geen ontvangen aanvraag: de formulierowner
  verlangt nu de bestaande positieve bevestiging met de juiste soort en
  bestemming. Ongeldig JSON, `ok:false` en een onbekende bestemming houden
  invoer en herhaalsleutel vast. De daadwerkelijke herhaalproef slaagt 1/1
  in `/tmp/rtg-webblok-ontvangst-browser.log`. De eerdere samengestelde
  7/10-run bevatte daarnaast twee inmiddels afzonderlijk herstelde
  testfixturefouten en blijft als rood historisch resultaat geregistreerd.
- **Opslagmelding:** de bestaande cookie-owner gebruikt op DS de centrale
  component in de normale documentstroom. De melding blijft daardoor boven
  het canvas bereikbaar zonder tweede hoogteberekening of oude stijlinjectie.
  Twee browserproeven slagen voor de echte Browser-host en een expliciet als
  zodanig gemarkeerde Wonen-componentfixture, bij 390/820/1440 px en 100/200%
  tekst. De eerste fout was een Engelse browserlocale bij een Nederlandstalige
  verwachting; de fixture kiest nu expliciet Nederlands. De samengestelde log
  `/tmp/rtg-cookie-sneltoets-browser.log` is niet geheel groen: de toen nog
  falende sneltoetsproef heeft een afzonderlijke geslaagde herproef.
- **Sneltoetsen:** DS gebruikt een native dialoog met sluiten en focusherstel;
  de bestaande toetsen pauzeren ook onder native dialogen zonder overbodige
  ARIA-rollen. Een oud `close`-event verbergt geen inmiddels heropende dialoog.
  De gerichte DS-browserproef slaagt 1/1 in `/tmp/rtg-sneltoets-browser.log`.
  De twee geselecteerde bestaande legacy-browserproeven slagen 2/2 in
  `/tmp/rtg-sneltoets-legacy-browser.log`; de overige premiumtests waren niet
  geselecteerd en zijn hiermee niet opnieuw gekwalificeerd.
- **Rand tot rand:** dezelfde `RTGVol`-owner, API en toestelvoorkeur bedienen
  nu de bestaande DS-werkruimte. Het hoofdwerkvlak kan verbreden; ondersteuning
  blijft bereikbaar. Er is geen remount bij schakelen, geen tweede controller
  en geen verwarring met native browserfullscreen. De initiële DS-DOM-volgorde
  zet hoofdinhoud/focus vóór ondersteuning, terwijl legacy zijn volgorde houdt.
  Vier centrale browserproeven slagen in
  `/tmp/rtg-volscherm-werkruimte-browser.log`: Wonen, Studio, een expliciete
  standalone-componentfixture en de bestaande proef over zes domeinroutes.
  Hetzelfde iframe, dezelfde hoofdinhoud en onbewaarde invoer blijven behouden,
  ook na formaatwisseling. De eerste rode proef verwachtte zoeken in een lege
  Notities-app; de correcte fixture maakt nu vooraf via de echte API een
  notitie. Geen productcode aangepast om die fixture kunstmatig te laten slagen.
- **Randen-loader:** actuele lokale DS-grenzen verhinderen dat vertraagde
  legacy-callbacks alsnog een tweede visuele Edge laden. Legacy laden en
  bestaande DS-randbediening blijven werken. De 34 gerichte bron-/scannerproeven
  slagen in `/tmp/rtg-randen-broncontract.log`. Uitvoer en Sprong krijgen
  dezelfde lokale actuele grens; hun oorspronkelijke CSS blijft bytegelijk.

Opruiming blijft aantoonbaar: 25 verwijderde lokale stijlblokken, 34.474 bytes
stijl-inhoud over 21 HTML-bestanden tegenover HEAD, plus de verwijderde
exclusieve Wonen-stijlbron. Stijlen verplaatst naar centrale DS-componenten
zijn consolidatie, geen claim dat alle CSS verdwenen is. Legacy-fallbacks voor
werkelijke resterende consumenten blijven zichtbaar werk.

De onafhankelijke bronreview en echte browserproeven vervangen geen menselijke
schermlezertaak, beoordeling van filmische kwaliteit of integrale
EXPERIENCEWERKT-kwalificatie. De integrale tellers blijven daarom ongewijzigd.
Het gegevensgesprek is vervolgens gericht afgerond; zie de aanvullende
bewijsafbakening hieronder.

#### Gegevensgesprek en strengere laadgraafproef — 31 oktober

- **Gegevensgesprek:** dezelfde `RTGGegevensPoort` gebruikt op DS een native
  dialoog in de bestaande gesprekseigenaar. De negen DS-ingangen laden de
  DS-markering vóór deze owner. Een geldige gegevensvraag staat boven het
  bestaande Hotels-boekingsvenster; annuleren behoudt het boekingsconcept.
  Antwoorden zijn gebonden aan hun gesprek. Dubbele invoer, oude antwoorden,
  `ok:false`, verkeerde antwoordvormen en een losgekoppelde dialoog kunnen
  geen verlate zakelijke herhaling veroorzaken. Legacy-CSS, bestaande API en
  serverbevoegdheden blijven behouden. De laatste bron is 10.217 bytes.
  De 21 gerichte pure proeven slagen in `/tmp/rtg-poortgesprek-pure.log`.
- **Echte browserroute:** de laatste twee proeven slagen in
  `/tmp/rtg-poort-definitieve-browser.log`. Hotels doorloopt zeven echte
  428-gegevensvragen en daarna precies één aanvraag; zes annuleringen leveren
  geen aanvraag op. Ongeldige telefooninvoer en de uitlegactie behouden invoer.
  Foodcourt controleert de bestaande legacy-consument. De DS-beelden op
  390/820/1440 px met 100/200% tekst zijn opgeslagen onder
  `../output/wereldwerkruimte-review-20261030/gegevenspoort-*.png`.
  Dit is lokale browser- en bronverificatie, geen menselijke UX-goedkeuring.
- **Geen verborgen laadgraaf:** de bestaande DS-browserhelper leest nu ook
  echte `/scriptbundel.js`-inhoud via de bestaande serverdecoder. Een geladen
  bundelnaam telt niet langer als bewijs dat Basis aanwezig is, en verborgen
  legacy-scripts worden daadwerkelijk beoordeeld. Zeven negatieve/positieve
  helperproeven bewaken dit. De eerdere gerichte browserselectie slaagt 4/4
  in `/tmp/rtg-poort-en-bundel-browser.log`, inclusief Webblok en de bestaande
  werkruimteproef over zes domeinroutes.
- **Vijf uitzonderingen verwijderd:** I18n, Cookie, Uitvoer, Sprong en
  Poortgesprek staan niet meer in `contract.json.overgangsscripts`. Hun
  DS-stijlinjectiepad is gesloten en wordt expliciet bewaakt. Plek, Basis,
  Magnaat-sandbox en Plaatsnadering blijven open overgangseigenaren. Deze
  reductie betreft actieve uitzonderingen; niet alle legacy-consumenten zijn
  daarmee gemigreerd.

De onafhankelijke bronreview controleerde ook losgekoppelde dialoog-DOM en
verlate antwoorden. Actorwisseling zonder nieuw gesprek is hiermee niet als
volledig scenario gekwalificeerd. De actuele PR #702 is nog open op
`8da28119e7bad72ed43dc93362d41468349d3809`: 37 succesvolle en vijf overgeslagen
checks volgens `/tmp/rtg-pr702-status-20261031.json`. Die andere bronstand
kwalificeert deze gewijzigde werkboom niet. Geen merge of uitrol uitgevoerd.

APPWERKT- en EXPERIENCEWERKT-integrale tellers blijven ongewijzigd. Na het
bijwerken van afgeleide registers volgt de volgende gedeelde overgangseigenaar;
de overige schermfamilies, menselijke beoordelingen, veiligheids-/operationele
poorten en twee onafhankelijke eindruns blijven open.

#### Locatie-intrekking, centrale bediening en bronherkomst — 31 oktober

Werkstand: `codex/deep-green-unified`, HEAD
`3b07587407ff9123dd8678dba0c63611d649d64b` plus de expliciet nog niet
gecommitteerde consolidatiewijzigingen. Runtime van de onderstaande lokale
proeven: Node 26.12.1. Dit is ontwikkelbewijs, geen bevroren releasebewijs.

- **Toestemming sluit de hele bestaande locatieketen.** `RTGPlek` stopt
  alle eigen vragen, get-verzoeken en watchers bij intrekking. Late callbacks,
  watch-id nul, uit→aan en een opslagwijziging uit een andere tab kunnen oud
  werk niet hervatten. Een lokale stop blijft lokaal. De bestaande Plaats- en
  Nadering-eigenaren vergelijken dezelfde read-only toestemmingsversie vóór
  en na hun awaits; geen tweede controller of opslag toegevoegd. De Stop
  delen-knop annuleert de automatische poging voordat de handmatige puls
  wordt verzonden. Oude pass-, venster- en hekkenantwoorden blijven inert.
  De drie clientbestanden moeten samen worden geleverd: ontbrekende actuele
  Plek-versie blokkeert veilig en start geen GPS.
- **Onafhankelijke controle ontdekte en sloot twee aanvullende races.**
  Eerst intrekking tijdens een passantwoord, daarna intrekking vóór de
  watcher bestond. Positieve tegenproeven tonen dat een nieuwe bewuste start
  en de normale aankomstpuls blijven werken. De centrale selectie slaagt
  75/75 in `/tmp/rtg-gedeelde-eigenaars-pure.log` en omvat ook bundelherkomst,
  de shell, Basis en de scriptbundel-browserhelper.
- **Browserbewijs met echte lokale API-antwoorden.**
  `/tmp/rtg-locatie-intrekking-browser-lokaal.log` bevat twaalf geslaagde
  proeven en één foutieve testverwachting: de bestaande server noemt de
  verwerkte stop `delen-gestopt`, niet `stop`. Alleen die verwachting is na
  controle van het servercontract gecorrigeerd; de gerichte herhaling slaagt
  1/1 in `/tmp/rtg-arrival-stop-herproef.log`. Hiermee zijn vier intrekkings-
  scenario's, twee bestaande aankomstscenario's en zeven Plek-schermstanden
  gericht bewezen. GPS is in de Arrival-races een bestuurbare toestelgrens;
  de HTTP-antwoorden komen ongewijzigd van de echte testserver. Een unieke
  antwoordmarkering en JSON-verwerkingsbarrière voorkomen dat een willekeurig
  ander antwoord het negatieve bewijs kan laten slagen.
- **Plek-presentatie hergebruikt centrale CSS.** Ook Plaatsnadering gebruikt
  `componenten/plek.css`. De niet-modale vraag laat zoeken bereikbaar;
  390/820/1440 px, 100/200% tekst en 390×480 px met 200% zijn gericht getest.
  De korte schermhoogte veroorzaakte aanvankelijk overlap; een begrensde
  scrollbare kaart herstelt de bediening. Magnaat-sandbox krijgt zijn
  bestaande keurmerk via `componenten/magnaatproef.css`; de vroege
  netwerkonderschepping en legacy-vorm blijven behouden.
- **Negen overgangsuitzonderingen zijn nul geworden.** Plek, Basis,
  Plaatsnadering en Magnaat-sandbox sluiten aan op de eerder gesloten vijf
  eigenaren. `overgangsscripts` is leeg. Dit bewijst hun bewaakte DS-pad,
  niet dat alle legacy-consumenten of schermen verdwenen zijn.
- **Bronbestanden en browserowners blijven één implementatie.** Voertuig,
  Randen en Rahul's bestaande basisstijl zijn via de bestaande bundelaar
  bytegelijk gesplitst om de modulegrens te behouden. De drie nieuwe
  deelbestandmeldingen worden uitsluitend aan het bestaande ownerbudget
  toegerekend wanneer actuele bytes, metingen en unieke herkomst overeenkomen.
  Ruwe tellingen blijven zichtbaar; extra injectie, mismatch of rechtstreeks
  geladen parts blijven fout. Een berekend laadpad blijft daarnaast rood
  in de afzonderlijke laadgraafcontrole. Geen norm is verhoogd.
- **Geen dubbele herstelbouw voor APPWERKT.** De querypadcorrectie voor
  RTFoundation/Videobellen bestond al. De bestaande runner controleert nu
  uitsluitend deze twee ingangen: respectievelijk 5/5 en 1/1 eigen knoppen,
  bereikbaar en bedienbaar, in `/tmp/rtg-appwerkt-os-query-browser.log`.
  APPWERKT en zijn raakvlakregister blijven bytegelijk. Dit vervangt niet
  de acht-dimensiekwalificatie, de volledige videoverbinding of de
  kwalificatie van bestemmingsschermen.

De strengere bronmeting rapporteerde na de herkomstcorrectie nog 163
DS-contractfouten, waaronder 59 onbesliste laadgrafen. De negen verwijderde
uitzonderingen en de gerichte browserresultaten mogen die restlijst niet
verbergen. De statische teller is daarmee nog niet volledig gekwalificeerd.
De daaropvolgende shell- en identiteitsloaderreparaties verminderen concrete
berekende laadpaden; de volgende bronmeting moet de actuele rest bepalen.

De historische APPWERKT-stand is 112/114 op `0afc8afa15`. De broncontrole
markeert 912 bijbehorende bewijsdimensies als verlopen voor deze gewijzigde
werkboom; 112/114 wordt dus **niet** als actuele kwalificatie gepresenteerd.
EXPERIENCEWERKT blijft 0/114 apps, 0/316 volledig gekwalificeerde routes en
0/3.368 volledig bewezen voorwaarden. De inventaris wordt niet verkleind.
Menselijke taakproeven, resterende schermfamilies, financiële/operationele
kwalificatie en twee onafhankelijke eindruns blijven open. Geen merge of
productie-uitrol uitgevoerd.

#### Redirects, werkdocumenten, Partner Network en Library — 31 oktober

Deze aanvullende snede gebruikt dezelfde HEAD `3b07587407ff9123dd8678dba0c63611d649d64b`
plus de gewijzigde werkboom en Node 26.12.1. Het is lokaal ontwikkelbewijs;
er is nog geen schone, bevroren kandidaat of menselijke Experience-goedkeuring.

- **Alle twintig bestaande redirects zijn afzonderlijk gecontroleerd.** De
  laatste vijf ingangen behouden hun oorspronkelijke bestemming, query- en
  fragmentregels, meta-refresh en vervangende geschiedenis. Bron- en echte
  browsercontrole slagen 22/22 in `/tmp/rtg-redirect-volledig-browser.log`.
  De bestemmingspagina's in die proef zijn expliciete read-only fixtures;
  de proef bewijst niet hun bedrijfsprocessen. Kantoorpda en Zorgbalie waren
  al aliases in SCHERMEIGENAAR; de bestaande wereldclassificatie is daarop
  aangesloten. De inventaris blijft **316 routes: 296 interfaces en 20
  redirects**, zonder routes weg te laten. Daardoor leidt dezelfde compiler
  nu 3.360 toepasselijke voorwaarden af in plaats van 3.368; de acht vervallen
  voorwaarden horen uitsluitend bij de twee correct geclassificeerde aliases.
  Dit levert geen enkel nieuw geslaagd bewijs op.
- **Project Room en Decision Room delen één DS-presentatiecomponent.** De
  bestaande controllers, RTG/RTF-huizen, API's en rollen blijven leidend.
  Native dialogen behouden invoer bij serverfouten en tonen de fout binnen de
  modal. De review vond die aanvankelijk onbereikbare foutmelding; die is
  hersteld. Grote tekst liep in het besluitregister aanvankelijk over; tekst
  mag nu binnen de beschikbare ruimte afbreken. Echte lokale API-fixtures
  gebruiken een persoonlijke kantooruitnodiging en RTMail naar project en
  voorstel, zonder besluit of betaling. De browserproeven slagen 2/2 in
  `/tmp/rtg-werkdocument-herstel-browser.log`: zeven panelen op 390/820/1440 px
  bij 100/200% tekst, huiswisseling, native modaliteit, toetsenbord, focusherstel,
  echte 400-antwoorden en behoud van invoer. De latere menuregessie behoudt
  beide groene Room-proeven in `/tmp/rtg-room-partner-menu-browser.log`.
- **Gedeelde menuplaatsing is expliciet gemaakt.** De bestaande Appmenu-owner
  gebruikt op DS een zichtbaar `header[data-rtg-menu-host]`; Room, Partner en
  Library verklaren hun eigen host. Het menu zweeft daardoor niet over het
  Room-merk. Onzichtbare hosts houden hun fallback; geen nieuwe controller.
  De bestaande PDA-menuproef slaagt in de laatste genoemde browserselectie.
  Native browserchrome mag focus krijgen; achterliggende appbediening niet.
  De gedeelde testhelper controleert ook terugkeer naar hetzelfde dialoogveld
  en hervatting van de Tab-cyclus, zonder productfocus te simuleren.
- **Partner Network behoudt echte cijferbronnen en de bestaande reactie-API.**
  Reacties vereisen het werkelijke `ok:true`-contract en dezelfde aanvraag-ID.
  Fouten blijven in de dialoog, en een verlaat antwoord kan na actorwisseling
  of een nieuwe opening geen ander concept sluiten. Layout op viewportbreedte
  faalde in een smalle werkruimte met 200% tekst; intrinsieke flex-wrap maakt
  de indeling nu ook zonder bruikbare containerquery veilig. De laatste
  browserselectie slaagt 4/4 in `/tmp/rtg-partner-intrinsiek-browser.log`.
  Login en overzicht zijn echt lokaal; de aanvullende vraag en negatieve
  submitantwoorden zijn expliciete UI-fixtures. Dit is geen verzend- of
  volledige partnerautorisatiekwalificatie.
- **Library blijft FoundationOS en behoudt de volledige bestaande keten.**
  Eén DS-component vervangt de exclusieve stylesheet. Alle drie panelen blijven
  bereikbaar op mobiel en tablet; het eerdere tussenformaat kon Publicatie
  verbergen. De bestaande controller is uitsluitend voor DS-klassen en
  statuspresentatie aangepast en via de bestaande bundelaar gesplitst; de API
  is behouden. `/tmp/rtg-library-ds-browser.log` slaagt 1/1 met zes formaat/
  tekststanden, conceptbehoud, springlink, Foundation-identiteit en echte
  Work → Edition 1 → lezen/notitie/feedback → correctie → Edition 2. De
  HTTP-nacontrole bewijst behoud van de oorspronkelijke editie. Geen menselijke
  beoordeling of productie-isolatie wordt hiermee geclaimd.
- **Vervangen code is daadwerkelijk verwijderd.** De twee Room-stijlbladen
  (28.177 bytes), Partner Network (18.027 bytes) en Library (4.396 bytes)
  hebben geen actieve consument meer en zijn verwijderd: samen **50.600 bytes
  exclusieve legacy-CSS**. Gedeelde legacy-bladen met overige consumenten blijven
  staan en blijven open migratiewerk. De gerichte pure selectie slaagt 56/56
  in `/tmp/rtg-schermfamilies-pure.log`.

Beelden voor technische review staan onder
`../output/werkdocument-review-20261031/` en `../output/library-review-20261031/`.
Dit is geen menselijke vrijgave. De bronherkomstcontrole slaagde onafhankelijk
87/87 in `/tmp/rtg-herkomst-onafhankelijk-herproef.log`; gecodeerde of niet
herleidbare scriptpaden blijven fail-closed. De DS-laadgraaf bevat nog open
gedeelde bewijsgrenzen. Nieuwe statische migratietellingen worden pas na een
actuele bronmeting gerapporteerd. APPWERKT blijft opnieuw te kwalificeren;
EXPERIENCEWERKT blijft 0/114 apps, 0/316 routes en 0/3.360 actuele voorwaarden.
Geen merge, productie-uitrol of volledige eindrun uitgevoerd.

#### Gedeelde presentatieowners en Horeca — 31 oktober, vervolg

De bron blijft HEAD `3b07587407ff9123dd8678dba0c63611d649d64b` plus de
gewijzigde integratiewerkboom, lokaal onder Node 26.12.1. De volgende
resultaten zijn gerichte ontwikkelproeven, geen nieuwe kandidaatkwalificatie.

- **Appmenu, Randen en Bediening lezen de actuele DS-context.** Appmenu neemt
  de oorspronkelijke context direct bij uitvoering vast; onzekere laadpaden
  blijven door de bronanalyse geblokkeerd. De bronownerproeven slagen 105/105
  (`/tmp/rtg-bronowners-definitief-pure.log`) en de gerichte browserselectie
  7/7 (`/tmp/rtg-sharedowners-final-browser.log`). Randen is in zijn canonieke
  bundelpart hersteld, niet uitsluitend in de gegenereerde bundel. De late
  DS-regressie faalde eerst en slaagt daarna in de 26/26 selectie
  (`/tmp/rtg-randen-bronparts-na.log`). Bediening behoudt een geopend venster
  en gebruikt na sluiten/heropenen de actuele native DS-dialoog. De vier
  Instellingen-browserproeven bewijzen behoud van invoer, focus en bestaande
  instellingen; oude presentatie wordt bij de overgang verwijderd.
- **Lettertypen en broncontrole zijn behouden.** Room en Partner laden de
  bestaande eigen fonts. De browser controleert werkelijk geladen FontFaces;
  alleen een geslaagde CSS-fontnaamcontrole zou onvoldoende zijn. De twee
  Room-proeven en vier Instellingen-proeven slagen samen 6/6 in
  `/tmp/rtg-instellingen-room-browser.log`. De actieve stylesheetgraaf mag
  uitsluitend DS en eigen fonts bevatten, ook wanneer de server ze bundelt.
  Basis is op de bestaande themagrens in bronparts verdeeld; de uitvoerbytes
  zijn identiek (`/tmp/rtg-basis-modulegrens-bewijs.json`).
- **Negen bestaande horecaschermen delen DS-presentatie.** HACCP, Club,
  Events, Hotel, Expeditie, Bezorg en Beheer behouden hun enterpriseowner;
  Bar en Vloer behouden hun operationele controllers. De profielcontrole
  volgt het echte antwoordcontract en aanvaardt een managerrol alleen als
  boolean. Het bestaande Appmenu wordt expliciet geladen waar de
  iOS-uitschakeling anders ook het menu tegenhield. De familieproef slaagde
  10/10 (`/tmp/rtg-horeca9-browser.log`), met echte lokale actor- en
  werkstromen en formaat/tekstcontroles. De exclusieve, niet meer geladen
  `horeca-enterprise-modules.css` is verwijderd: 4.316 bytes, bovenop de
  eerder gemelde 50.600 bytes exclusieve legacy-CSS.
- **Strengere Vloer-controle blijft zichtbaar.** De aanvullende proef klikt
  werkelijk op het gekoppelde 44px-label buiten het kleine checkboxvakje en
  herstelt de oorspronkelijke keuze. Zij vond een bedekkende toast. Alle
  negen horecameldingen gebruiken nu de bestaande `ds-melding`; de dubbele
  vormgeving is verwijderd, tekst en levensduur blijven bij dezelfde owner.
  Gerichte meldingsproeven slagen 11/11. De daaropvolgende kleine-viewportproef
  vond nog een raakvlak met de vaste Edge; bereikbaarheid via normaal scrollen
  en toetsenbord is nog te sluiten. De oude 10/10 vervangt dit strengere
  open bewijs niet.

Notities, Agenda, Bestanden en Pulse zijn het volgende gedeelde bouwpakket;
hun bronmigratie is in uitvoering en nog niet afgesloten. De Experience-
pipeline ondersteunt nog geen volledige getypeerde configuratiematrix met
onafhankelijke bewijsaggregatie. Een normale viewportproef mag daardoor niet
alle voorgeschreven toestanden of apparaten groen verklaren. Dit blijft
werk binnen de bestaande compiler en Observatory, zonder tweede register.

APPWERKT moet op de gewijzigde bron opnieuw worden gekwalificeerd; de
historische 112/114 is geen actuele uitslag. EXPERIENCEWERKT blijft 0/114
apps, 0/316 routes en 0/3.360 volledig gekwalificeerde dimensieverplichtingen.
De onderliggende toestand- en apparaatcontroles zijn uitgebreider dan deze
dimensieteller. Menselijke proeven, veiligheids- en operationele kwalificatie
en twee onafhankelijke volledige eindruns blijven open.

#### Daily, invoercontinuïteit en configuratiematrix — 31 oktober, vervolg

Bron: dezelfde HEAD `3b07587407ff9123dd8678dba0c63611d649d64b` plus de
gewijzigde integratiewerkboom; Node 26.12.1. Geen kandidaat-, merge- of
productievrijgave. Onderstaande resultaten zijn ontwikkelbewijs.

- **Daily-presentatie geconsolideerd.** Notities, Agenda, Bestanden en Pulse
  gebruiken bestaande domeinowners met drie centrale DS-componenten.
  Beide uitsluitend door deze familie gebruikte oude stijlbestanden zijn na
  consumentencontrole verwijderd: **12.460 bytes**. Met de eerder beschreven
  vijf verwijderde bladen is dat 67.376 bytes exclusieve legacy-CSS in deze
  afbouwreeks; dit is geen claim over netto platformomvang.
  Bestanden is op de bestaande grens tussen overzicht en uploadbediening
  in canonieke bronparts verdeeld, met één bestaande browserbundel.
- **Gevulde toestanden en fouten zijn werkelijk beproefd.** De lokale
  browser gebruikt een echt account en echte notities, upload, map,
  afspraak, bericht en uitvoerfunctie. De selectie slaagt 9/9 inclusief
  drie echte Notities-ownerproeven. Een vertraagde verwijderfout van A mag
  niet verschijnen in editor B; een late succesvolle verwijdering ververst
  wel het bord. Onafhankelijke review bevestigt deze begrenzing.
  Weekacties blijven minimaal 44px en horizontaal bereikbaar binnen de
  kalender, ook bij grote tekst. De gevulde mappennavigatie is eveneens
  44px. Schermafbeeldingen staan in `../output/daily-review-20261031/`;
  technische beeldcontrole is geen menselijke Experience-vrijgave.
- **Vloer en Edge-vervolg gesloten binnen de geteste bediening.** De
  strengere Vloer-labelproef slaagt 1/1 na gewoon gebruikersscrollen, zonder
  forceclick, verborgen overlay of rechtstreekse statuswijziging
  (`/tmp/rtg-vloer-label-eindresultaat.log`). De vaste Edge reserveert via
  bestaande DS-CSS documentruimte voor toetsenbordscrollen; de drie Basis-
  browserproeven slagen. Dit bewijst deze pointer- en focusgevallen, niet
  ieder platformscherm.
- **Meetmatrix kan niet meer door één normale weergave groen worden.**
  De bestaande Experience-compiler leidt voor destination toestanden,
  apparaten en netwerken af, met vier expliciete Chromium-profielen.
  Ontbrekende configuraties blokkeren zowel requirement als dimensie.
  Exacte configuratiehashes, afzonderlijke runbestanden en levende
  procesreceipts verhinderen samenvoegen van losse runs of import als
  uitvoeringsgezag. Pure integratie: 141/141 in
  `/tmp/rtg-experience-multi-config-pure.log`. Hotels-browser: 10/10 in
  `/tmp/rtg-hotels-multi-config-browser.log`, inclusief bestaande aanvraag.
  Vier normale matrixcellen zijn maximaal 4/180; andere toestanden en
  netwerken blijven open. Deze vuile ontwikkelwerkboom produceert daarmee
  geen nieuwe kandidaatgebonden PROVEN-claim.

Foundation Studie/Hulpwijzer/Steun en de gedeelde Connection-/Deelmenu-
presentatie worden aansluitend afgewerkt. Bronreviews sloten twee echte
coachproblemen: expliciete foutantwoorden worden niet als antwoord getoond,
en late antwoorden van een vorig gezinsprofiel worden niet gepubliceerd.
De browsercontrole vond daarnaast gedeelde sectiebediening en layoutgrenzen;
die blijven open tot de gerichte tegenproeven slagen.

APPWERKT blijft op deze bron opnieuw te kwalificeren; 112/114 is historisch.
EXPERIENCEWERKT blijft 0/114 apps, 0/316 routes en 0/3.360 volledig bewezen
dimensieverplichtingen. Broninventaris, menselijke beoordeling, operationele
proeven en twee schone onafhankelijke eindruns blijven afzonderlijke poorten.

#### Foundation-kindroutes, Uitstap en Sprong — 4 november

Bron: HEAD `3b07587407ff9123dd8678dba0c63611d649d64b` plus de
gewijzigde integratiewerkboom; Node 26.12.1. Dit is gericht ontwikkelbewijs,
geen kandidaat-, merge- of productievrijgave.

- **Vier Foundation-routes gebruiken de centrale presentatie.** Gevoel,
  Pesten, Opvoeden en Mediawijs gebruiken de bestaande Foundation-, coach-,
  sessie-, Samen- en wereldnavigatie-eigenaren. Acht eigen stijlblokken,
  vierentwintig verwijzingen naar vervangen erfenisbladen en vier
  Levendekleur-loaders zijn uit deze routes verwijderd. Gevoel en Mediawijs
  hebben alleen hun bestaande routebediening in canonieke bronbestanden
  gekregen; Mediawijs blijft één gegenereerde browserbundel.
- **Bestaande profielraces zijn gesloten.** Gevoel bindt dagboek-, toestemmings-
  en opslagantwoorden aan code, token en profiel. Alleen de nieuwste dagboekread
  mag publiceren; opslag van keuze A kan keuze B niet als opgeslagen tonen.
  Pesten serialiseert de gezinsmelding, controleert het werkelijke
  serverontvangstbewijs en laat een nieuw of geweigerd concept staan. Gerichte
  bronproeven slagen 15/15 voor deze twee eigenaars binnen de gecombineerde
  Foundation-selectie.
- **Echte Foundation-browserstroom slaagt 6/6.** De proef gebruikt echte
  ouder- en kindsessies, oudertoestemming onder 16, eigen toestemming vanaf 16,
  dagboekopslag en wissen, een werkelijk bericht in de ouderinbox, alle zes
  opvoedonderwerpen, Mediawijs-keuzes en een echte leeftijdsweigering.
  De vier routes zijn tevens gecontroleerd op 390/820/1440 px en 100/200%
  tekst. Een eventwacht die onder zware parallelle broncontrole kon missen is
  vervangen door observatie van het werkelijk herladen document.
- **Uitstap blijft onmiddellijk bereikbaar.** Dezelfde bestaande vluchtknop
  volgt de werkelijke bovenste native dialoog of Foundation-toegangsdeur,
  zonder home-inertheid, sessie, opslag of navigatiecontract te wijzigen.
  Zes gerichte proeven, waaronder een echte Chromium-proef met omgekeerde
  dialoogvolgorde en 200% tekst, slagen.
- **Sprong is veiliger en statisch bewijsbaar.** De bestaande DS-stijlgrens is
  vóór eigen documentaliassen vastgelegd en blijft ook een later gezette
  marker controleren. Beide gegenereerde indexen mogen uitsluitend interne
  `/apps/`-routes openen; externe, script- en padtraversaladressen worden
  geweigerd. De laadgraaf houdt onbekende routes fail-closed. De gerichte
  Sprong- en indexselectie slaagt 12/12; de handelingindex is opnieuw uit de
  actuele schermbediening gegenereerd.
- **Statische waarheid blijft rood waar bewijs ontbreekt.** De actuele
  broninventaris `/tmp/rtg-ds-actuele-consolidatie-20261104.json` bevat 88
  DS-gemarkeerde documenten, 159 legacy-stijlbladen, 218 eigen stijlblokeigenaren
  en 125 stijlinjecterende scripts. Nul documenten zijn volledig statisch
  gekwalificeerd doordat de transitieve laadgraaf nog open paden bevat. De
  productnoemer blijft 316 routes; de broninventaris telt daarnaast overige
  HTML-documenten en verlaagt die noemer niet.

APPWERKT-bewijs is door deze bronwijzigingen opnieuw te kwalificeren.
EXPERIENCEWERKT blijft 0/114 apps, 0/316 routes en 0/3.360 volledig bewezen
dimensieverplichtingen. Menselijke beoordeling, operationele proeven en twee
schone onafhankelijke eindruns blijven open.

#### Gedeelde laadowners en begrensde navigatie — 4 november, vervolg

Bron: dezelfde HEAD `3b07587407ff9123dd8678dba0c63611d649d64b` plus de
gewijzigde integratiewerkboom; Node 26.12.1. Dit zijn gerichte bouwproeven,
geen volledige herkwalificatie. De laadgraafmeting telt gepropageerde
onzekerheden per document; de eigenaarstelling telt unieke actieve of mogelijke
injectiebronnen die die documenten werkelijk bereiken.

- **De bestaande iOS-laag heeft één presentatiegrens.** De vier canonieke
  bronparts en hun ene browserbundel gebruiken een begrensde CSS-loader voor
  de legacyfallback; runtime-stijlinjecties en berekende navigatie zijn
  verwijderd. De gedeelde fallback staat in `public/ds/componenten/ios.css`.
  Gerichte bronproeven slagen 61/61 en de iOS-browserproef 3/3. Hierdoor daalde
  het aantal actieve of mogelijke injectie-eigenaren in de laadgraaf van 123
  naar 72; dit verwijdert een gedeelde oorzaak in plaats van routes uit de
  productnoemer te halen.
- **World Desktop gebruikt begrensde productroutes en beelden.** De bestaande
  presentatieowner verklaart lokale appbestemmingen en bestaande lokale
  fotografie via twee expliciete helpers. Zes echte wereldroutes blijven in
  één werkruimte bruikbaar. Bronselectie 43/43 en browserselectie 1/1 slagen.
- **Metgezel en Gebaar delen controleerbare laadcontracten.** Metgezel gebruikt
  één begrensde loader voor Wauw, Stroom, Rahul-tab en Handenvrij; zijn
  waarheidsproef onderscheidt bronvermeldingen van uitgevoerde acties.
  Gebaar gebruikt twee begrensde loaders en native documentnavigatie. De
  gerichte Metgezel-selectie slaagt 28/28; Gebaar 57/57 en zijn vijf
  muis-, touch-, toetsenbord-, herstel- en gebaarbrowserproeven 5/5. De
  bestaande service-worker-vingerafdrukken zijn na bronwijzigingen via de
  eigen generator vernieuwd.
- **Editorial V4 bouwt geen willekeurige fragmentadressen meer.** Alle drie
  springlinkpaden lopen door één helper die uitsluitend een bestaand DOM-doel
  accepteert en zo nodig de vaste inhouds-ID zet. De actuele basis-tests zijn
  aangepast aan de reeds aanwezige begrensde stylesheet- en controllerloaders;
  de bewijsnorm bleef gelijk. Broncontracten slagen 63/63, de gerichte
  browsertoegankelijkheidsproef 1/1 en de offline-vingerafdrukcontrole 6/6.
- **Adaptive Edge gebruikt één begrensde routepoort.** Home- en contextacties
  accepteren uitsluitend lokale `/apps/`-bestemmingen en lopen door dezelfde
  corehelper. Externe protocollen, padtraversal en ongeldige adressen falen
  dicht. De bronselectie slaagt 62/62 en de werkelijke LivingOS-browserselectie
  10/10. De verouderde Notities-fixture is vervangen omdat Notities aantoonbaar
  al de centrale DS-Edge gebruikt; het product is niet teruggezet naar de
  oude Adaptive Edge om de toets passend te maken. De laadgraaf daalde hierdoor
  van 10.366 naar 9.578 onzekerheden.
- **Palet is geen tweede Spotlight meer.** `RTGPalet` is nu uitsluitend een
  bevroren compatibiliteitsingang naar de bestaande Sprong-owner. De historische
  Ctrl/Cmd+Spatie-sneltoets blijft werken, maar de tweede dialoog, eigen recents,
  losse catalogus en eigen route-uitvoering zijn verwijderd. Bron- en
  laadgraafselectie slagen 42/42. Een echte DS-browserproef bewijst 2/2 dat de
  sneltoets dezelfde toegankelijke Sprong-dialoog opent, zonder `rosPalet` of
  tweede owner. De offline-ID-controle blijft 6/6 groen.
- **Beeldbronnen worden bewezen als beeld, niet als documentloader.** De
  laadgraaf herkent uitsluitend een native, niet-ontsnapte `img`-bron; aliassen,
  setters, gewijzigde DOM-bindings en onbekende ontvangers blijven door nieuwe
  tegenproeven geblokkeerd. Handenvrij Oog, de persoonlijke beeldeditor en de
  People-widget gebruiken aantoonbare elementidentiteiten. People kiest zijn
  gevalideerde gespreksroute vóór het bouwen van de link en heeft niet langer
  twee routeowners. Bronselectie 61/61 en de relevante Handenvrij-, beelden-
  en World Desktop-browserstromen 5/5 slagen. De laadgraaf daalde via 8.529
  naar 7.485 onzekerheden.
- **Heritage-volgorde en Uurwerk hebben vaste eigenaren.** Heritage-order zoekt
  uitsluitend de IDs die de bestaande basisloader en statische Heritage-routes
  al vastleggen; twee URL-heuristieken zijn verwijderd. Uurwerk bewaart alleen
  tijd en toestand in JavaScript en laadt één statisch presentatieblad; de twee
  runtime-stijlinjecties zijn verwijderd. De bronselectie slaagt 41/41 en een
  echte reduced-motion-browserproef 1/1. De offline schillen zijn met hun eigen
  generator vernieuwd en de ID-controle blijft 6/6 groen. Dit bracht de
  laadgraaf naar 6.565 onzekerheden en de actieve of mogelijke injectieowners
  van 72 naar 71.
- **De laadgraaf is meetbaar kleiner.** Vanaf de actuele meting van 29.187
  gepropageerde onzekerheden daalde de reeks na iOS naar 13.312, na World
  Desktop naar 12.529, na Metgezel naar 11.746, na Gebaar naar 11.056 en na
  Editorial V4 naar 10.366, na Adaptive Edge naar 9.578 en na de
  Palet-consolidatie naar 9.054, na Handenvrij Oog naar 8.529, na de gedeelde
  beeld- en linkcontracten naar 7.485 en na Heritage/Uurwerk naar **6.565**.
  De snapshots staan onder `/tmp/` met prefix
  `rtg-ds-na-*-20261104.json`. Tussentijdse blootlegging van voorheen niet
  bereikbare owners bleef zichtbaar; de reeks is dus geen cosmetische
  noemerverlaging.

De laadgraaf bevat nog 71 actieve of mogelijke injectie-eigenaren en 6.565
gepropageerde onzekerheden. De volgende pakketten worden op gedeelde impact
gekozen. APPWERKT moet op deze gewijzigde bron opnieuw worden gekwalificeerd;
EXPERIENCEWERKT blijft 0/114 apps, 0/316 routes en 0/3.360 volledig bewezen
dimensieverplichtingen. Geen volledige eindrun, menselijke Experience-vrijgave,
merge of productie-uitrol is uitgevoerd.

#### RTG Geld — een presentatieowner en gesloten laadgraaf — 5 november

Bron: HEAD `3b07587407ff9123dd8678dba0c63611d649d64b` plus de
gewijzigde integratiewerkboom; Node 26.12.1. Dit is gericht ontwikkelbewijs,
geen kandidaat-, merge- of productievrijgave.

- **Veertien Geld-standen delen één presentatiecontract.** De bestaande
  standidentiteiten en productlogica zijn behouden, maar hun veertien runtime-
  stijleigenaren zijn verwijderd. `public/ds/componenten/geld.css` is nu het
  ene, onder `.ds-geld` begrensde componentblad dat `geld.html` vóór de
  standen laadt. De overbodige tweede overzichtseigenaar
  Het voormalige script `overzicht-a.js` is verwijderd. Het component is bewust
  alleen op Geld geladen en vergroot dus niet de globale DS-payload.
- **De echte laadpaden zijn statisch bewijsbaar.** Balans laadt de bestaande
  toestelkluis via één begrensde native scriptloader; RTG Code verklaart zijn
  vier letterlijke bestaande scriptbestemmingen; de CSV-export gebruikt een
  aantoonbaar lokaal downloadanker. De laadgraaf accepteert zo'n anker nu ook
  binnen hetzelfde lexicale `try`-blok, maar aliassen, setters, gewijzigde
  DOM-bindings en escapes blijven fail-closed.
- **Gerichte bron- en browserproeven zijn groen.** De Geld- en laadgraafselectie
  slaagt 83/83. De echte Geld-browserproef opent vier hoofdingangen en twaalf
  vertrouwde standen: 1/1. `git diff --check` is voor dit pakket schoon.
- **Meetbare schuldreductie, zonder groenverklaring.** De gepropageerde
  laadgraaf daalde in dit sluitstuk van 147 naar 139 onzekerheden. Geld zelf
  daalde van zeven naar nul; de lexicale ankerverbetering sloot tevens één
  bewezen downloadpad in Werk. Snapshot:
  `/tmp/rtg-ds-na-geld-compleet-20261105.json`. De afzonderlijke
  ontwerpsysteemcontrole blijft terecht rood met 159 bestaande
  platformschendingen; Geld voegt daar geen nieuwe schending aan toe.

APPWERKT blijft op deze gewijzigde bron opnieuw te kwalificeren.
EXPERIENCEWERKT blijft 0/114 apps, 0/316 routes en 0/3.360 volledig bewezen
dimensieverplichtingen. Menselijke Experience-beoordeling, operationele
proeven en twee schone onafhankelijke eindruns blijven open.

#### WorkOS-communicatie, Zaakregie, Ondernemerpoort en Uurwerk — 5 november

Bron: dezelfde HEAD `3b07587407ff9123dd8678dba0c63611d649d64b` plus de
gewijzigde integratiewerkboom; Node 26.12.1. Dit zijn gerichte bouwproeven,
geen kandidaat-, merge- of productievrijgave.

- **CollegaChat heeft één presentatie-eigenaar.** Dialoog, berichten en
  ongelezenstatus blijven in de bestaande gedeelde gedragsmodule; beide
  werkhosts gebruiken nu `ds-collegachat`. Het losse stylesheet is verwijderd.
  Focus bij openen en sluiten, Escape, safe areas, reduced motion en 44px-
  bediening slagen in de echte Chromiumproef. De functionele bericht- en
  ongelezenproeven blijven groen.
- **Zaak Command deelt één DS-contract voor manager en PDA.** De bestaande
  serverautorisatie en vijf werkplekken zijn behouden. Het losse stylesheet en
  zes inline-presentatieuitzonderingen zijn verwijderd; velden en linkknoppen
  gebruiken expliciete componentklassen. De mobiele duimstand slaagt in een
  echte browser en de gedeelde bron-/laadgraafselectie blijft groen.
- **De Ondernemerpoort blijft dezelfde onboarding uitvoeren.** Band, modal en
  toast gebruiken nu `ds-ondernemerpoort`; het losse stylesheet is verwijderd.
  De servergestuurde stappen, grandfathered online-status en rondleidingen zijn
  ongewijzigd. Focusherstel, Escape, modaliteit en 44px-bediening zijn in de
  mobiele browser tegenbeproefd.
- **Uurwerk behoort aan het Design System zonder een tweede runtime.** De
  bestaande controller bewaart tijd, gangreserve en lokale toestand. Alleen
  het statische presentatiestijlblad verhuisde naar `public/ds/uurwerk.css` en
  gebruikt nu semantische tokens. Reduced motion en de decoratieve,
  niet-interactieve ganglijn zijn in een echte browser bewezen.
- **De actieve visuele schuld is kleiner.** De afdwingbare restlijst daalde in
  dit pakket van 16 naar **12** expliciete legacy-stijlowners. Alle betrokken
  gerichte bron-, architectuur-, functionele en browserselecties zijn groen;
  `git diff --check` is schoon.

Het commitgebonden Experience-register is opnieuw exact afgeleid uit 114 apps
en 316 schermen. EXPERIENCEWERKT blijft terecht 0/114 apps, 0/316 schermen en
0/3.360 dimensieverplichtingen omdat de volledige geautomatiseerde en
menselijke kwalificatie nog niet is uitgevoerd. APPWERKT moet op de uiteindelijke
kandidaat opnieuw worden gekwalificeerd; dit pakket is geen Deep Green-claim.

#### Deep Green-vrijgavecontract, Spraak en Borden — 5 november

Bron: dezelfde HEAD `3b07587407ff9123dd8678dba0c63611d649d64b` plus de
gewijzigde integratiewerkboom; Node 26.12.1. Dit is gericht ontwikkelbewijs,
geen kandidaat-, merge-, bèta- of productievrijgave.

- **Acht aanvullende vrijgavepoorten staan fail-closed in de bestaande
  Experience-afleiding.** `coverage-contract.json` en `EXPERIENCEWERKT.json`
  dragen nu bewijsafhankelijkheden, negatieve contracten, data- en
  clientmigratie, productieachtige concurrency en belasting, externe
  afhankelijkheden, meetbare Experience-budgetten, operationeel
  incidentherstel en twee onafhankelijk opgebouwde bewijsruns. Zij beginnen
  alle acht op `NOT_TESTED`. Daardoor kunnen volledige app- en schermtellers
  de integrale status niet zelfstandig op groen zetten.
- **De bestaande bewijsgrens blijft gezaghebbend.** Commit, volledige
  bronvingerafdruk, testconfiguratie, artefacthash, proceslog, geldigheidsduur
  en nul skips waren al verplicht en zijn niet vervangen. De globale
  bronvingerafdruk blijft voorlopig bewust de veilige bovengrens: iedere
  relevante bronwijziging laat oud bewijs verlopen. Selectieve vernieuwing
  mag die reikwijdte pas verkleinen wanneer de afhankelijkheidsgraaf zelf is
  bewezen; onzekerheid blijft breder meten.
- **Experience-budgetten zijn machineleesbaar.** LCP p75 maximaal 2.500 ms,
  INP p75 maximaal 200 ms, CLS p75 maximaal 0,1, minimaal 44 px interactieve
  bediening, nul onverklaarde visuele regressies en nul kritieke menselijke
  bevindingen zijn onderdeel van hetzelfde contract. Menselijke kwaliteit
  blijft door de bestaande artefactpoort geblokkeerd totdat een
  gezaghebbende menselijke beoordeling bestaat.
- **Spraak gebruikt één centrale presentatie.** De vier bestaande hosts
  houden hun ene gedragsowner; legacy-hosts laden begrensd de bestaande
  DS-root en de knop krijgt `.ds-spraakknop`. Het verwijderde
  `shared/spraak.css` is vervangen door `ds/componenten/spraak.css`, met
  centrale focus- en doelmaten. De echte browserproef bewijst rusticoon,
  luistertoestand, resultaat, herstel, toetsenbordfocus en minimaal 44 px op
  zowel DS als legacy.
- **Borden gebruikt eveneens één centrale presentatie.** Leden,
  leveranciers en medewerkers houden dezelfde `BordenUI`-logica en API-
  acties. `shared/borden.css` is verwijderd; het bestaande Design System
  draagt nu werkbord, lijsten, kaarten, deadlines, teamleden en bediening.
  De browserproef bewijst dezelfde DS-root, focus, 44 px-bediening en
  foutvrije actie-uitvoering op beide hosttypen. De bestaande domeinproeven
  voor maken, verplaatsen, groepen, rollen en Business Pass blijven groen.
- **TeamCall consolideert zonder de verbinding opnieuw te bouwen.** Camera,
  microfoon, WebRTC-peers, signaling, TURN/STUN-verkrijging, meelezen en de
  gesprekslevenscyclus blijven bij de bestaande owner. Alleen
  `shared/teamcall.css` is vervangen door `ds/componenten/teamcall.css`.
  Overlay en wachtruimte krijgen centraal contrast, safe areas, focus en
  48 px-bediening; een echte browserproef bewijst starten, microfoon uit,
  ophangen, mediastop en foutvrije afbouw.
- **Kostenbeeld houdt financiële waarheid en presentatie gescheiden.** De
  centrale kostenkern, herkomstketen, autorisatie en centenafronding zijn
  ongewijzigd. Drie lezers gebruiken nu `ds/componenten/kostenbeeld.css`; het
  oude `shared/kostenbeeld.css` is verwijderd. De bestaande echte
  klantproeven bewijzen voor lid en zaak nog steeds: geen verzonnen nul zonder
  tarief, wel een herleidbaar bedrag met tarief, een openende herkomstketen,
  de juiste aanspreekvorm en server-side bewaarde verbruiksgrenzen. Daarbij
  bewijzen zij nu ook centrale DS-eigendom en minimaal 44 px bediening.
- **Gerichte verificatie is groen.** Experience-integriteit, afleiding,
  laadgraaf en Spraak slagen 126/126. Bordenpresentatie, domeincontract en
  laadgraaf slagen 88/88. Spraak en Borden slagen in de browser elk 1/1;
  TeamCallpresentatie en meelezen slagen 13/13 plus 1/1 in de browser.
  Kostenbeeld en laadgraaf slagen 84/84; de twee echte kostenketens slagen
  2/2 in de browser.
  `EXPERIENCEWERKT.json` is opnieuw exact uit 114 apps, 316 schermen en het
  actuele contract afgeleid. `git diff --check` is schoon.
- **De actieve visuele restlijst daalde van 20 naar 16 owners.** De
  ontwerpsysteemcontrole noemt uitsluitend die zestien bestaande owners;
  de poort blijft daarom terecht open. Er is geen vrijstelling, lagere norm
  of administratieve groenverklaring toegevoegd.

APPWERKT is op deze gewijzigde bron verlopen en moet na de bouwfase opnieuw
worden gekwalificeerd. EXPERIENCEWERKT blijft 0/114 apps, 0/316 routes en
0/3.360 volledig bewezen dimensieverplichtingen; ook de acht nieuwe
vrijgavepoorten zijn `NOT_TESTED`. Externe providers, migratie, belasting,
menselijke beoordeling, incidentrepetitie en twee schone onafhankelijke
eindruns blijven echte open voorwaarden.

#### Focus-, Inlogkleur- en Ondertitelbandconsolidatie — 5 november

Bron: dezelfde HEAD `3b07587407ff9123dd8678dba0c63611d649d64b` plus de
gewijzigde integratiewerkboom; Node 26.12.1. Dit is gericht ontwikkelbewijs,
geen kandidaat-, merge- of productievrijgave.

- **FocusUI houdt één gedragsowner en één presentatieowner.** De bestaande
  leergeschiedenis, privacyarme tellers en dynamische kaartherschikking zijn
  behouden. Vier grote hosts gebruiken nu `ds-focus`; het losse
  `shared/focus.css` met prioriteitsescalatie is verwijderd. De owner bewaart
  en herstelt uitsluitend tijdens sluiten de oorspronkelijke displaywaarde.
  Daardoor blijven oude ongelegerde kaartregels onder controle, later
  toegevoegde inhoud gesloten en domein-`hidden` fail-closed.
- **De levende inlogkleur blijft een rekenmotor.** Tijd, seizoen en dag
  bepalen nog steeds uitsluitend de vier levende variabelen en het bestaande
  onyx-vlak. De presentatie staat nu in `ds-inlogkleur`; vier hosts laden geen
  afzonderlijk `inlogkleur.css` meer en er is geen nieuwe thema- of
  stijllaag ontstaan.
- **Media delen één ondertitelcontract.** Clips, Media, Salon, Theater en
  Wereld gebruiken nu `ds-ondertitelband`. Tijdsprongen, einde, lege regels,
  tekstveiligheid en paginaspecifieke positievarianten blijven intact; het
  vervangen `shared/ondertitelband.css` is verwijderd.
- **Gerichte bewijzen zijn groen.** FocusUI slaagt 88/88 statische owner- en
  laadgraaftests plus 1/1 echte Chromiumproef op DS en bestaande hosts, met
  toetsenbord, dynamische inhoud, 200% tekst en domeingrens. Inlogkleur
  slaagt 85/85 inclusief 1/1 echte browserproef. Ondertitelband slaagt zijn
  drie gedragsproeven, de gerichte laadgraafproef en 1/1 echte browserproef.
- **De visuele erfenis is verder gekrompen.** De afdwingbare restlijst daalde
  over deze drie pakketten van 24 naar **21** actieve legacy-stylesheetowners.
  De controle blijft terecht rood zolang deze expliciete restlijst bestaat;
  de norm of noemer is niet verlaagd.

APPWERKT moet op deze gewijzigde bron opnieuw worden gekwalificeerd.
EXPERIENCEWERKT blijft 0/114 apps, 0/316 routes en 0/3.360 volledig bewezen
dimensieverplichtingen. Menselijke Experience-beoordeling, operationele
proeven en twee schone onafhankelijke eindruns blijven open.

#### Scannerpresentatieconsolidatie — 5 november

De bestaande `RTGScanknop` blijft eigenaar van camera, BarcodeDetector,
eigen-QR-terugval en handmatige invoer. Alleen de presentatie is naar het
bestaande `ds-scanknop`-component verplaatst. Vier echte hosts gebruiken de
DS-root via de begrensde runtime-ingang; het losse `shared/scanknop.css` is
verwijderd. De overlay verklaart modaliteit, bewaakt veilige schermranden en
houdt iedere essentiële bediening minimaal 44 bij 44 pixels. Zonder camera of
scannermodule blijft de handmatige route direct bruikbaar.

De statische presentatie- en laadgraafselectie slaagt 84/84. De echte
Chromiumproef slaagt 1/1 en bewijst de handmatige uitweg, toegankelijk
dialoogcontract, minimale doelen, resultaat en gecontroleerd sluiten. De
ontwerpsysteemrestlijst daalde daarmee van 21 naar **20** actieve
legacy-stylesheetowners; de poort blijft terecht rood totdat ook die owners
zijn geconsolideerd.

#### Plek-, Gegevenspoort-, Overdracht- en Appmenuconsolidatie — 5 november

Bron: dezelfde HEAD `3b07587407ff9123dd8678dba0c63611d649d64b` plus de
gewijzigde integratiewerkboom; Node 26.12.1. Dit is gericht ontwikkelbewijs,
geen kandidaat-, merge- of productievrijgave.

- **Drie gedeelde overlays gebruiken één presentatiecontract.** Plek,
  Poortgesprek en Commerce Overdracht blijven hun bestaande toestemming,
  opslag, lifecycle, autorisatie en uitvoeringscontract bezitten. Zij tekenen
  op beide hosttypen dezelfde DS-componenten; de vervangen
  `plek-legacy.css`, `poortgesprek-legacy.css` en `overdracht-legacy.css` zijn
  verwijderd. De gerichte statische selecties slagen respectievelijk 127/127,
  103/103 en 88/88. De echte browserproeven slagen 7/7, 1/1 en 3/3, inclusief
  200% tekst, lage viewport, toestemming, HTTP 428/503, hervatten en
  actorwisseling.
- **Appmenu blijft de functie-owner; DS Edge is de ene zichtbare systeemdeur.**
  De oude hamburger blijft alleen als bestaande controllerhook gemonteerd en
  wordt verborgen zodra de canonieke DS Edge werkelijk aanwezig is. De Edge
  leest de actuele `RTGAppMenu.functies()` en capability-gebonden
  `systeemfuncties()` uit, dedupliceert labels en voert exact dezelfde knop-,
  spring- of functiehandler uit. Daardoor blijven appfilters, Instellingen,
  Rahul, delen, rand-tot-rand en uitloggen via de bestaande owners bereikbaar,
  zonder tweede actieregister of controller.
- **De integratie is op echte schermen en de volledige appinventaris
  tegenbeproefd.** De contractselectie slaagt 32/32. De PDA-browserproef is
  groen op Studio, Hardware en Architect bij 390, 820 en 1440 px en bij 100%
  en 200% tekst. De brede appcensus slaagt 2/2 na 209 seconden en bevestigt dat
  iedere app-pagina een veilige systeemdeur houdt en geen dubbele Appmenu/Edge
  meer toont.
- **De actieve visuele erfenis daalde verder.** De afdwingbare
  ontwerpsysteemrestlijst ging door deze vier owners van 31 naar **27**. De
  volledige ontwerpsysteemcontrole blijft terecht rood op die expliciete
  resterende owners; er is geen drempel verlaagd en geen schending verborgen.

APPWERKT moet op deze gewijzigde bron opnieuw worden gekwalificeerd.
EXPERIENCEWERKT blijft 0/114 apps, 0/316 routes en 0/3.360 volledig bewezen
dimensieverplichtingen. Menselijke Experience-beoordeling, operationele
proeven en twee schone onafhankelijke eindruns blijven open.

#### Kaartuitwijkconsolidatie — 5 november

Bron: dezelfde HEAD `3b07587407ff9123dd8678dba0c63611d649d64b` plus de
gewijzigde integratiewerkboom; Node 26.12.1. Dit is gericht ontwikkelbewijs,
geen kandidaat-, merge- of productievrijgave.

- **De privacyvriendelijke geo-uitwijk houdt één presentatie.** De bestaande
  `geo:`-parser, Android-systeemoverdracht, lokale kopieeractie en focusweg zijn
  ongewijzigd. Volledige DS- en oudere hosts gebruiken dezelfde
  `ds-kaartuitwijk` binnen het bestaande kaartcomponent. Een oudere host laadt
  alleen de bestaande DS-root; `kaart-legacy.css` is verwijderd.
- **De component gebruikt uitsluitend semantische DS-tokens.** Overlay,
  dialoog, waarde, uitleg en beide 44px-acties hebben een begrensd contract in
  `public/ds/componenten/kaart.css`; er is geen kaartprovider, tracker of
  tweede modaliteitscontroller toegevoegd.
- **Gerichte bewijzen zijn groen.** De negen parser-, laadgraaf- en
  presentatieproeven slagen 9/9. De nieuwe echte Chromiumproef slaagt 1/1 op
  zowel volledige DS als een oudere host bij 100% en 200% tekst, inclusief
  focusherstel, viewportgrenzen, achterliggend concept en afwezigheid van
  clientfouten. De afdwingbare visuele restlijst daalde van 25 naar **24**.

APPWERKT moet op deze gewijzigde bron opnieuw worden gekwalificeerd.
EXPERIENCEWERKT blijft 0/114 apps, 0/316 routes en 0/3.360 volledig bewezen
dimensieverplichtingen. Menselijke Experience-beoordeling, operationele
proeven en twee schone onafhankelijke eindruns blijven open.

#### Deelmenuconsolidatie — 5 november

Bron: dezelfde HEAD `3b07587407ff9123dd8678dba0c63611d649d64b` plus de
gewijzigde integratiewerkboom; Node 26.12.1. Dit is gericht ontwikkelbewijs,
geen kandidaat-, merge- of productievrijgave.

- **Eén sectieowner gebruikt op iedere host hetzelfde DS-component.** De
  bestaande `RTGDeel`-API, deep links, lokale stand, herscan en dynamische
  appdetectie zijn behouden. Alle hosts gebruiken nu `ds-tabs` en
  `ds-deelmenu`; oudere hosts laden alleen de bestaande DS-root. Het vervangen
  `deelmenu-legacy.css` is verwijderd.
- **Menuzichtbaarheid en domeinbevoegdheid blijven gescheiden.** Deelmenu
  beheert alleen zijn tijdelijke eigen weergave en herstelt per bestaande node
  exact de vorige inlinewaarde. Het verwijdert of verleent nooit het
  domein-`hidden`-attribuut. Daardoor kunnen bestaande ongelegeerde
  grid/flex-regels gesloten secties niet heropenen en blijven onbevoegde delen
  fail-closed, zonder verboden prioriteitsregel of cascadelaaguitzondering.
- **Gerichte bewijzen zijn groen.** De owner- en laadgraafselectie slaagt
  86/86 en `shared/deelmenu.js` is bytegelijk aan zijn bronmodules. De echte
  Chromiumproef is groen bij 390, 820 en 1440 px en 100%/200% tekst, en bevat
  nu ook een oudere host met conflicterende `.kaart { display:grid }`-CSS.
  Concept, node-identiteit, hash, domein-hidden en één menubalk blijven intact.
- **De guardian bepaalde de geldige oplossing.** Een eerste ongelegerde
  compatibiliteitsselector werd expliciet afgewezen en verwijderd; er is geen
  uitzondering of lagere drempel toegevoegd. De afdwingbare restlijst daalde
  van 26 naar **25** echte legacy-stijlowners.

APPWERKT moet op deze gewijzigde bron opnieuw worden gekwalificeerd.
EXPERIENCEWERKT blijft 0/114 apps, 0/316 routes en 0/3.360 volledig bewezen
dimensieverplichtingen. Menselijke Experience-beoordeling, operationele
proeven en twee schone onafhankelijke eindruns blijven open.

#### Bedieningconsolidatie — 5 november

Bron: dezelfde HEAD `3b07587407ff9123dd8678dba0c63611d649d64b` plus de
gewijzigde integratiewerkboom; Node 26.12.1. Dit is gericht ontwikkelbewijs,
geen kandidaat-, merge- of productievrijgave.

- **Alle hosts gebruiken dezelfde instellingenowner en -presentatie.** De
  bestaande `RTGBediening`-API, instellingseigenaren en focusherstel zijn
  behouden. Zowel een volledige DS-host als een oudere host opent nu dezelfde
  native dialoog met het bestaande `ds-instellingen`-component. Een oudere
  host laadt uitsluitend de bestaande DS-root; het vervangen
  `bediening-legacy.css` is verwijderd.
- **De native lifecycle behoudt actuele toestand.** Een herhaalde openactie
  bouwt alleen de gesloten weergave opnieuw op, zodat externe thema- en
  bewegingskeuzes actueel zijn. Een reeds geopende dialoog behoudt identiteit,
  focus en onopgeslagen achterliggende invoer. Taal, thema, beweging, draaien,
  volledig scherm, rand-tot-rand en gids blijven bij hun bestaande eigenaar.
- **Gerichte bewijzen zijn groen.** De owner-, bundel- en laadgraafselectie
  slaagt 93/93; de vier echte Chromiumproeven slagen 4/4 bij mobiel, desktop,
  100% en 200% tekst, inclusief native modaliteit, 44px-doelen, late
  hostmarkering en conceptbehoud. `shared/bediening.js` is bytegelijk aan zijn
  bronmodules en `git diff --check` is voor het pakket schoon.
- **De architectuurmeter bepaalde de grens.** Een eerste dubbele
  stylesheetdetectie werd als gegroeid injectiepad afgewezen en daarna bij de
  bron vereenvoudigd. Er is geen uitzondering toegevoegd. De afdwingbare
  restlijst daalde daardoor van 27 naar **26** echte legacy-stijlowners.

APPWERKT moet op deze gewijzigde bron opnieuw worden gekwalificeerd.
EXPERIENCEWERKT blijft 0/114 apps, 0/316 routes en 0/3.360 volledig bewezen
dimensieverplichtingen. Menselijke Experience-beoordeling, operationele
proeven en twee schone onafhankelijke eindruns blijven open.

#### Redirectgrens, Conceptwerk en Foundation-presentatie — 5 november

Bron: dezelfde HEAD `3b07587407ff9123dd8678dba0c63611d649d64b` plus de
gewijzigde integratiewerkboom; Node 26.12.1. Dit zijn gerichte bouwproeven,
geen kandidaat-, merge- of productievrijgave.

- **Twintig historische aliassen verklaren hun DS-grens.** De bestaande
  redirectdocumenten dragen nu expliciet `data-ds=1`. Daardoor laadt de
  gedeelde Sprong-owner op deze documenten geen legacy-presentatie meer. Hun
  bestemmingen, redirects en terugvalgedrag zijn niet gewijzigd. De gerichte
  bron- en echte browserselectie slaagt 107/107. De contractschendingen daalden
  van 159 naar 139 en de statisch schone inventaris van 26 naar 46. Die twintig
  documenten zijn redirects en tellen daarom niet als twintig nieuw
  gekwalificeerde productschermen.
- **Conceptwerk heeft een aantoonbare DS-grens.** De bestaande owner leest de
  native documentmarkering rechtstreeks. DS-hosts sluiten daarmee
  `conceptwerk-legacy.css` uit; oudere hosts behouden dezelfde fallback.
  De gerichte selectie slaagt 85/85. De contractschendingen daalden van 139
  naar 137, de gepropageerde erfenis van 11.526 naar 11.493 en de twee
  leverancierflows werden statisch schoon. Snapshot:
  `/tmp/rtg-ds-na-conceptwerk-grens-20261105.json`.
- **Foundation houdt gedrag en verwijdert twee vervangen presentatielagen.**
  `palet.js` blijft groep en seizoen verzorgen maar sluit `dagkleur.css` uit op
  DS. Zowel de gezinsbundel als de professionele OS-schil blijven dezelfde
  `wereldschil.js`, handvoorkeur, iconen en split view gebruiken, terwijl DS
  het bestaande `wereldnavigatie.css` bezit en `wereldschil.css` uitsluit. De
  bronbundel `foundation/sessie.js` is aantoonbaar gelijk aan zijn losse delen.
  De gerichte bronselectie slaagt 103/103; de echte Studie-browserstroom
  slaagt. De gepropageerde erfenis daalde van 11.493 naar 11.479 en de
  laadgraaf bleef op 139 expliciete onzekerheden. Snapshot:
  `/tmp/rtg-ds-na-foundation-presentatiegrens-20261105.json`.
- **De blootgelegde browseroorzaken zijn gesloten.** De Samen- en Rahulvensters
  reserveren op steunroutes nu het volledige 44px-raakvlak van de onmiddellijke
  Uitstap; de veiligheidsactie kan de verzendknop niet meer bedekken. De
  browserproef behandelt de afzonderlijk bewezen dubbele-Escape-uitstap niet
  langer als twee toevallige venstersluitingen. Antwoordbodies worden vóór een
  bewuste herlaadnavigatie gelezen. De gerichte statische selectie slaagt 24/24
  en tien echte Foundation-, profiel-, Rahul-, Samen- en Uitstap-browserflows
  slagen 10/10. De algemene bundelcontrole meldt nog de reeds bestaande
  afwijking in `shared/zaakcommand.js`; de gewijzigde Foundation-bundel zelf is
  coherent.

De ontwerpsysteemcontrole blijft terecht rood met 137 bestaande schendingen.
APPWERKT moet op deze gewijzigde bron opnieuw worden gekwalificeerd.
EXPERIENCEWERKT blijft 0/114 apps, 0/316 routes en 0/3.360 volledig bewezen
dimensieverplichtingen. Menselijke beoordeling, operationele proeven en twee
schone onafhankelijke eindruns blijven open.

#### World Desktop-projectiegrens — 5 november

Bron: dezelfde HEAD `3b07587407ff9123dd8678dba0c63611d649d64b` plus de
gewijzigde integratiewerkboom; Node 26.12.1. Dit is een gericht bouwbewijs,
geen kandidaat-, merge- of productievrijgave.

- **De legacy-projectie blijft legacy; DS-routes erven haar Edge-presentatie
  niet meer.** `rtg-world-desktop.js` legt bij scriptstart één onveranderlijke
  DS-grens vast. Alleen de bestaande niet-DS-projectie laadt daardoor nog
  `rtg-edge-system.css` en `rtg-adaptive-edge.css`; de gewone DS-werkruimte
  behoudt dezelfde scripts en bestaande canonieke Edge-presentatie uit
  `public/ds`.
- **Het gedeelde effect is gemeten.** De gepropageerde erfenis daalde van
  11.479 naar 11.417, het aantal statisch schone pagina's van 56 naar 87 en de
  als gemigreerd herkende documenten van 48 naar 77. De laadgraaf bleef op
  139 expliciete onzekerheden. Snapshot:
  `/tmp/rtg-ds-na-world-desktop-projectiegrens-20261105.json`.
- **Gedrag en terugval zijn bewezen.** De gerichte laadgraaf-, DS-,
  projectie- en serverselectie slaagt 108/108. De echte Chromiumproef voor het
  gedeelde 30-Seconden-scherm slaagt 1/1 en bewijst dat de bestaande
  projectiepresentatie, schermcredential en privacygrens intact blijven.

De ontwerpsysteemcontrole blijft terecht rood, maar daalde van 137 naar 106
bestaande schendingen. APPWERKT en EXPERIENCEWERKT zijn op deze gewijzigde
bron nog niet integraal opnieuw gekwalificeerd; menselijke beoordeling,
operationele proeven en twee schone onafhankelijke eindruns blijven open.

#### Basis-, iOS-, Randen-, Kantoorgesprek- en URL-consolidatie — 5 november

Bron: dezelfde HEAD `3b07587407ff9123dd8678dba0c63611d649d64b` plus de
gewijzigde integratiewerkboom; Node 26.12.1. Dit is gericht ontwikkelbewijs,
geen kandidaat-, merge- of productievrijgave.

- **De centrale componenten hebben opnieuw één presentatieowner.** De dubbele
  Sprongregels zijn uit Basis verwijderd. iOS gebruikt op legacy-hosts het
  bestaande canonieke `shared/ios.css` en op DS-hosts uitsluitend het
  DS-component. Randen genereert voortaan zowel de compatibiliteitsklasse als
  de canonieke DS-klasse en heeft zijn dubbele `.rnd-*`-presentatie uit het
  DS-blad verwijderd. Kantoorgesprek is onder `.ds-kantoorgesprek` begrensd en
  gebruikt semantische tokens; het kreeg geen tweede token- of stijllader.
  De losse bronbundels van iOS en Randen zijn na de wijziging aantoonbaar exact
  opnieuw samengesteld.
- **Browserbewijs is aan de echte testowners gebonden.** De Foundation-kind-
  en Horecaroutes staan nu letterlijk in hun daadwerkelijke browserrunners in
  plaats van in een helper die zelf geen browser opent. Het DS-voorbeeld draagt
  zijn expliciete documentgrens. Hierdoor wordt ontbrekend bewijs niet langer
  administratief aan een verkeerd bestand toegeschreven.
- **Alle berekende adressen hebben een betekeniscontract.** Downloads gebruiken
  een aantoonbaar eigen anker; appnavigatie is tot dezelfde origin en `/apps/`
  begrensd; TravelOS-frames accepteren uitsluitend lokale appdocumenten;
  telefoon en e-mail hebben hun eigen schema; beelden komen uit vaste lokale
  collecties of uit de reeds gevalideerde persoonlijke beeldkluis. Living
  World begrenst alle servergeleverde stappen en bronlinks opnieuw in de
  client. De statische laadgraaf bevat daardoor voor geen enkele actieve
  DS-route nog een onbesliste laadbron. De schonere graaf legde eerst drie
  onderliggende bronnen bloot; ook die zijn via dezelfde productcontracten
  gesloten, niet met een whitelist of een lagere bewijsnorm.
- **De testbediening volgt de geconsolideerde Edge.** Volledige DS-schermen
  gebruiken de centrale `.ds-edge__balk`; legacy-hosts houden Adaptive Edge.
  De gedeelde browserhelper bedient nu beide bestaande presentaties via
  dezelfde zichtbare actie, zonder een oude Edge op DS-schermen terug te
  brengen. Agenda declareert haar twee contextacties expliciet als `Nieuwe
  afspraak` en `Agenda exporteren`.
- **Gerichte regressies zijn groen.** De statische bron-, laadgraaf-, agenda-,
  sandbox-, Living World-, Reisprogramma- en registerselectie slaagt 118/118.
  Veertig unieke echte browserflows slagen 40/40: Agenda, Hotels, Reisbureau,
  Living World, Reisprogramma, Reizen en Reizen & Veilig, inclusief mobiel,
  desktop, RTL, aanvragen, contextacties, eigen beeld, delen en ICS-export.
  `git diff --check` is voor dit pakket schoon.
- **De resterende schuld is exact.** De afdwingbare ontwerpsysteemcontrole is
  over deze consolidatiereeks van 106 naar **37** schendingen gedaald. Die 37
  bestaan uit 33 nog actieve legacy-stijlowners, drie gegroeide historische
  stijlinjectieowners en de ene nog niet geconsolideerde `!important`-regel in
  Levendekleur. Geen onbesliste DS-laadgraaf is meer onderdeel van die restlijst.
  Snapshot: `/tmp/rtg-ds-na-urlcontracten-20261105.json`.

APPWERKT moet op deze gewijzigde bron opnieuw worden gekwalificeerd.
EXPERIENCEWERKT blijft 0/114 apps, 0/316 routes en 0/3.360 volledig bewezen
dimensieverplichtingen. De menselijke beoordeling, operationele proeven en
twee schone onafhankelijke eindruns blijven open; daarom is dit geen Deep
Green-verklaring.

#### Edge-, School-, Levendekleur- en Sneltoetsconsolidatie — 5 november

Bron: dezelfde HEAD `3b07587407ff9123dd8678dba0c63611d649d64b` plus de
gewijzigde integratiewerkboom; Node 26.12.1. Dit is gericht ontwikkelbewijs,
geen kandidaat-, merge- of productievrijgave.

- **World Desktop en Adaptive Edge bezitten hun presentatie statisch.** Het
  gedeelde 30-Seconden-scherm verklaart de twee bestaande projectiebladen in
  het document. De runtime laadt alleen gedrag en de Adaptive Edge-loader
  gebruikt vaste stylesheetidentiteiten. Daardoor bestaan er geen gegroeide
  stijlinjectieowners meer in dit pakket en blijft de projectiepresentatie
  statisch herleidbaar.
- **De schoolsessie gebruikt het bestaande accountdeurcontract.** Vijf
  Foundation- en partnerschermen laden dezelfde tokens en accountdeur. De
  schoolsessie gebruikt native `dialog`, `inert`, `aria-hidden`, focusherstel
  en een begrensde MutationObserver voor laat toegevoegde documentdelen. Het
  vervangen `shared/rtg-school-session.css` is verwijderd; de Foundation-
  serviceworker bewaart de canonieke DS-bronnen en geen dubbele CSS-literals.
- **De levende kleurlaag en DS-root zijn coherent.** `rtg-ds.css` importeert
  nu elk DS-component exact eenmaal, inclusief Geld en Levendekleur. De enige
  verboden `!important` is verwijderd. De levende achtergrond gebruikt een
  geïsoleerde pseudo-laag, zodat wereldkleur onder de inhoud blijft zonder
  de toegankelijkheids- of cascadegrens te omzeilen.
- **Sneltoets heeft één presentatie voor DS en legacy.** Beide hosttypen
  gebruiken het bestaande `ds-sneltoets`-component; oudere hosts krijgen
  alleen de begrensde overlayvariant via de bestaande DS-root. Het vervangen
  `shared/sneltoets-legacy.css` is verwijderd. De acties, focus, grote tekst,
  modaliteit en onderdrukking tijdens een open venster zijn behouden.
- **Gerichte bewijzen zijn groen.** De laadgraafselectie slaagt 82/82. De
  schoolsessie- en Foundationselectie, inclusief echte browserflows, is groen;
  de gerepareerde late-DOM-toestand is afzonderlijk tegenbeproefd. De
  World Desktop-browserproef slaagt 1/1. Sneltoets slaagt 1/1 op de volledige
  DS-host en 2/2 op bestaande premium legacy-appflows. `git diff --check` is
  voor de betrokken bestanden schoon.
- **De actieve visuele erfenis krimpt aantoonbaar.** De afdwingbare
  ontwerpsysteemrestlijst daalde in deze reeks van 37 naar **31** bestaande
  stylesheetowners. Er zijn geen resterende stijlinjectieratels en geen
  verboden `!important`-regels in `public/ds`. De ene ontwerpsysteemtest die
  de volledige werkboom bewaakt blijft daarom terecht rood totdat ook deze
  31 expliciete owners geconsolideerd zijn; de interne contracttests zijn
  groen.

APPWERKT moet op deze gewijzigde bron opnieuw worden gekwalificeerd.
EXPERIENCEWERKT blijft 0/114 apps, 0/316 routes en 0/3.360 volledig bewezen
dimensieverplichtingen. Menselijke Experience-beoordeling, operationele
proeven en twee schone onafhankelijke eindruns blijven open.

#### Laatste actieve presentatieowners en APPWERKT-ingang — 5 november

Bron: dezelfde HEAD `3b07587407ff9123dd8678dba0c63611d649d64b` plus de
gewijzigde integratiewerkboom; Node 26.12.1. Dit is gericht ontwikkelbewijs,
geen kandidaat-, merge- of productievrijgave.

- **De resterende gedeelde presentatieowners zijn geconsolideerd.** Split,
  taalkeuze, Rahul-mond, Rahulpoort, Uitvoer, Sprong, Conceptwerk,
  Foundation-sessie, Deur, Leverancier-overlays, WerkOS en Volscherm gebruiken
  op DS-hosts hun bestaande centrale component onder `public/ds/`. De
  vervangen losse legacybladen zijn verwijderd. WerkOS plaatst zijn vaste
  contextbalk buiten de getransformeerde topbalk, zodat zijn
  viewportgeometrie ook werkelijk vast blijft.
- **Volscherm behoudt gedrag zonder een nieuwe legacyowner.** Een DS-scherm
  gebruikt uitsluitend `public/ds/componenten/volscherm.css`. Nog niet
  gemigreerde hosts behouden tijdelijk hun reeds bestaande lokale
  compatibiliteitsregel; die regel kan pas verdwijnen wanneer de betreffende
  hosts zelf hun ongelayerde shell-CSS hebben verlaten. Er is geen nieuw
  stylesheet of tweede controller toegevoegd.
- **De afdwingbare architectuurpoort is nu schoon.** De controle meldt
  `geen schendingen`, **87 formeel gemigreerde schermen** en 71 nog vast te
  leggen verbeteringen. Dit betekent dat de actuele werkboom geen nieuwe of
  actieve contractschending in de Design-System-laadgraaf bevat; het betekent
  niet dat alle 316 schermen al gemigreerd of gekwalificeerd zijn.
- **Gerichte regressies zijn groen.** De Volscherm-owner- en laadgraafselectie
  slaagt 90/90. De echte browserproef slaagt 3/3 voor Wonen, Studio PDA en een
  losse DS-main, inclusief mobiel, focus, onbewaarde invoer, appvensters,
  herladen en toestelvoorkeur. WerkOS slaagt 2/2 in zijn echte desktop- en
  mobiele shellproef; de Foundation-toegangsproef slaagt 2/2; Deur slaagt 2/2;
  de Leverancier-ketens slagen 3/3. De bronbundels zijn coherent.
- **De APPWERKT-rest deelt één bronoorzaak.** Het bewaarde register staat op
  112/114. RTFoundation en Videobellen waren beide geblokkeerd doordat de
  preflight `/apps/app.html?pas=rtg` als letterlijke bestandsnaam behandelde.
  De actuele meter normaliseert querycontext naar het fysieke document en
  behoudt de query voor de browser. De gerichte contract- en meterproeven
  slagen 24/24, inclusief de negatieve proef voor een werkelijk ontbrekend
  querydocument. De volledige 114-app-browsermeting is bewust nog niet opnieuw
  gestart tijdens deze bouwfase; 114/114 wordt pas na die run geclaimd.

EXPERIENCEWERKT is opnieuw deterministisch afgeleid en klopt met 100% van de
inventaris: 114 apps en 316 schermen. De vrijgavestatus blijft terecht
0/114 apps, 0/316 schermen en 0/3.360 volledig bewezen
dimensieverplichtingen. De volgende gedeelde bouwoorzaak is het ontbreken van
onderhoudsarme Experience Signatures: de motor mag APPWERKT-interacties en het
bestaande appcontract hergebruiken, maar moet unieke wereld- en appidentiteit
blijven afdwingen zonder 114 kopieen van dezelfde metadata te onderhouden.


#### Experience-broncontract en Foundation Samen-owner — 5 november

Bron: HEAD `3b07587407ff9123dd8678dba0c63611d649d64b` plus de
gewijzigde integratiewerkboom; Node 26.12.1. Dit is gericht ontwikkelbewijs,
geen kandidaat-, merge- of productievrijgave.

- **Experience kan canonieke productbronnen hergebruiken zonder groen te
  erven.** Een app-signature kan haar bestaande productbelofte uit
  `appcontract` en haar volledige bedieningsnoemer uit APPWERKT projecteren.
  Identiteit, compositie, beweging, dichtheid en menselijke taken blijven
  expliciet. Een ontbrekende, incomplete, onaangeraakte of ongeldige bron
  blokkeert de signature; een scherm mag deze appbronnen niet lenen. De
  gerichte Experience-contractsuite slaagt 54/54.
- **Foundation Samen en gezins-Rahul hebben nog maar één presentatieowner.**
  Alle 56 bestaande Foundation-hosts laden de centrale tokens en
  `public/ds/componenten/samen.css` of de volledige DS-root. De bestaande
  browsercontroller bezit geen CSS-literals of runtime-stijlinjectie meer.
  Focusherstel, Escape, minimaal 44 x 44 px, conceptbehoud, profielcontinuiteit
  en dubbele-verzendbescherming gelden nu ook op de oudere Foundation-hosts.
- **De reductie is meetbaar en vastgerateld.** Het aantal door de
  ontwerpinventaris gevonden injecterende bronbestanden daalde van 101 naar
  **98**; de twee injecties van `foundation/samen.js` en het bereik over 49
  legacy-schermen daalden naar **0**. De 71 reeds gerealiseerde
  ontwerpnormverbeteringen zijn vastgelegd; de controle is daarna opnieuw
  schoon. Dit verandert de formele schermmigratiestand nog niet: die blijft
  87, omdat de overige presentatie van deze legacy-hosts nog niet volledig op
  de centrale DS-laag staat.
- **Gerichte regressies zijn groen.** De Foundation-, laadgraaf-, credential-,
  offline- en componentselectie slaagt 120/120. De echte browserproef slaagt
  4/4: drie volledige DS-routes plus de oudere Beheer-host, inclusief sessie,
  Samen, Rahul, focusherstel, 44px-doelen, fout-/concepthestel en horizontale
  stabiliteit. De Foundation-serviceworker bewaart de centrale Samen-component
  voor offline herstel. Bundels zijn coherent en de betrokken diff is schoon.

EXPERIENCEWERKT is opnieuw afgeleid en blijft eerlijk 0/114 apps, 0/316
schermen en 0/3.360 bewezen dimensieverplichtingen. APPWERKT blijft op het
bewaarde register 112/114 tot de volledige kandidaatmeting wordt uitgevoerd.


#### Centrale Cookie-, Samen- en Handenvrijowners — 5 november

Bron: HEAD `3b07587407ff9123dd8678dba0c63611d649d64b` plus de
gewijzigde integratiewerkboom; Node 26.12.1. Dit is gericht ontwikkelbewijs,
geen kandidaat-, merge- of productievrijgave.

- **Cookie heeft een centrale owner op alle 255 hosts.** 60 hosts gebruiken de
  volledige DS-root; 195 oudere hosts laden expliciet alleen tokens plus de
  bestaande cookiecomponent. De controller injecteert geen CSS meer. De
  tijdelijke legacyvariant bewaakt uitsluitend de centrale 48px-geometrie
  inline omdat ongelayerde host-CSS anders boven een DS-cascadelaag wint; deze
  overgangswaarborg blijft open tot de laatste legacyhost volledig is
  gemigreerd. De werkelijke browserproef slaagt 3/3, inclusief 320 px, 200%
  tekst, veilige ruimte, focus, opslag en herstel. De gerichte statische en
  architectuurselectie slaagt 134/134.
- **Samen en Handenvrij hebben eveneens een centrale owner.** Alle 261 directe
  Metgezel-hosts laden de volledige DS-root of expliciet tokens, Samen en
  Handenvrij. Zes Handenvrij-payloads en de Metgezel-payload zijn verwijderd;
  de controllers, geldpoort, sessies en API-contracten zijn behouden. Een oude
  Command-positieoverride die de balk op desktop buiten beeld zette, is bij de
  bron verwijderd. De gerichte contract- en gedragsselectie slaagt 73/73; de
  bestaande volledige Handenvrij-browserketen slaagt 1/1, inclusief typen,
  navigatie, scrollen, gesprek, geldbevestiging en herstel.
- **De reductie is gemeten en vastgerateld.** Het aantal injecterende
  bronbestanden daalde binnen deze twee pakketten van 98 naar **85**. Cookie
  ging van twee injecties en 195 geraakte hosts naar nul. De zeven actieve
  Samen-/Handenvrijowners hebben ieder nul injecties en nul resterend
  injectiebereik. De ontwerppoort meldt geen schendingen; formeel volledig
  gemigreerde schermen blijven 87 omdat centrale componenten op een legacyhost
  die host niet administratief tot volledig DS-scherm maken.
- **De minimale DS-ingangen zijn nu expliciet.** `rtg-ds.css`,
  `taalkeuze-standalone.css` en `uurwerk.css` zijn in het bestaande DS-contract
  benoemd. De hoofdroot moet nog steeds ieder niet-zelfstandig DS-bestand exact
  eenmaal laden; een vergeten of dubbel bestand blijft blokkerend.

EXPERIENCEWERKT is na de bronwijzigingen opnieuw afgeleid en blijft eerlijk
`INCOMPLETE`: 114 apps en 316 schermen zijn geinventariseerd, maar geen
volledige Experience-kwalificatie wordt geclaimd. APPWERKT blijft op het
bewaarde register 112/114 tot de volledige kandidaatmeting wordt uitgevoerd.

#### Integrale CI-foutanalyse — 7 november

Bron: commit `db3323e84e808a9eb2f5088f71ad727861017aef`, PR #706,
Node volgens `.nvmrc`. Dit is de centrale blokkadelijst voor deze afbouwronde;
er wordt geen tweede register naast dit afbouwprogramma gemaakt.

**Verplichte GitHub-poorten.** `main` is strict beschermd door vier
eindcontroles: `Tests, checks en build`, `Kwetsbare dependencies (npm audit)`,
`CodeQL (JavaScript)` en `Toegankelijkheid - het oordeel over alle delen`.
Op de genoemde commit waren CodeQL en npm-audit groen. De twee samengestelde
oordelen waren nog niet uitgevoerd: de brede CI draaide nog en de statische
keuring was al gezakt. De overige PR-workflows blijven verplicht onderdeel van
de kwalificatie, ook wanneer hun naam niet rechtstreeks in branch protection
staat.

| workflow / job | stand op de broncommit | foutklasse | gevolg |
|---|---|---|---|
| Bewijs-preflight | groen | geen fout | volledige bewijsroute gekozen |
| Toetsscherven 1–4 | bezig | nog niet beoordeeld | volledig toetsoordeel wacht |
| Ijkingen boot-smoke, grens-sweep, keuring, klok en zaakdoos | groen | geen fout | gesloten voor deze commit |
| IJking meterijk | bezig | nog niet beoordeeld | volledig toetsoordeel wacht |
| Zware toets ast-grens | groen | geen fout | gesloten voor deze commit |
| Keuringen (statisch) en PostgreSQL | rood | architectuurschending | 166 Design System-schendingen; PostgreSQL zelf is niet de foutbron |
| Norm, instroom en build | groen | geen fout | build en normratels gesloten voor deze commit |
| npm audit | groen | geen fout | beschermde poort gesloten |
| Nieuwe dependencies | groen | geen fout | geen nieuwe dependencyblokkade |
| Adversarial rollen en isolatie | groen | geen fout | gerichte beveiligingspoort gesloten |
| Containerproef | groen | geen fout | containerstart gesloten |
| Toegankelijkheid delen 1–4 | bezig | nog niet beoordeeld | toegankelijkheidsoordeel wacht |
| Toegankelijkheidsoordeel | nog niet uitgevoerd | afhankelijk geblokkeerd | wacht op alle vier delen |
| Schermtoetsen delen 1–4 | bezig | nog niet beoordeeld | schermdekkingsoordeel wacht |
| Schermdekkingsoordeel | nog niet uitgevoerd | afhankelijk geblokkeerd | wacht op alle vier delen |
| Volledige tests, checks en build | nog niet uitgevoerd | afhankelijk geblokkeerd | kan door de rode statische keuring niet groen worden |
| Tests, checks en build | nog niet uitgevoerd | afhankelijk geblokkeerd | beschermde eindpoort wacht op alle risicopoorten |
| Incrementeel bewijs unit/browser/oordeel | overgeslagen | verklaarde routekeuze | correct: preflight koos de volledige route |
| Endpointdekking en bewijspublicatie | nog niet uitgevoerd / niet van toepassing op PR | afhankelijk / trigger | endpointdekking wacht op volledige route; publiceren gebeurt niet vanuit deze PR |
| Alle schermen 1440 px | groen, 309/309 | eerdere functionele regressie hersteld | definitieve rerun blijft nodig na de structurele reparatie |
| Alle schermen 390 px | bezig | nog niet beoordeeld | mobiele kwalificatie wacht |
| WebKit-kernroutes | groen | geen fout | Safari-motor gesloten voor deze commit |
| Lokale kwalificatie | groen | geen fout | bouw en voorcontrole gesloten |
| CodeQL | groen | geen fout | beschermde poort gesloten |

**De 166 Design System-meldingen zijn vijf gedeelde oorzaken.** De aantallen
hieronder zijn meldingen van de poort, niet aantallen onafhankelijke bugs.

| bronoorzaak | meldingen | eigenaar | herstelstatus |
|---|---:|---|---|
| Commit `78238509e0` voegde schermcorrecties toe aan vijftien legacy-CSS/HTML-owners en liet 28 bytes/`!important`/hex-ratels groeien | 28 | Experience / Design System-consolidatie | open; correcties naar de juiste centrale owner brengen of de legacyowner aantoonbaar laten krimpen, nooit de norm verruimen |
| `gebaar.js` laadt op DS-schermen het legacyblad `shared/gebaar.css`; daardoor erven 67 schermen een tweede presentatieowner | 67 | Gebaarcontract + Design System | open; gedrag hergebruiken, DS-presentatie centraal bezitten en legacy-CSS uitsluitend op legacyhosts laden |
| Dezelfde 67 schermen hebben een onbesliste scriptlaadweg voor `gebaar.js`; `public/ds/voorbeeld.html` deelt daarnaast de i18n-onzekerheid | onderdeel van 68 laadgraafmeldingen | Design System-laadgraaf | open; de DS-poort en letterlijke laadbeslissing lokaal bewijsbaar maken |
| `i18n.js` maakt de reeds centrale `taalkeuze-standalone.css` via een niet statisch bewijsbare URL; dit raakt alle 68 laadgraafmeldingen | onderdeel van 68 laadgraafmeldingen | I18n + Design System-laadgraaf | open; bestaande centrale asset behouden en de conditionele DOM-load rechtstreeks bewijsbaar maken |
| `randen.css` bevat één ruwe kleur buiten tokens; `uitvoer.css` bevat acht `!important`s en één selector die niet bij de eigen `.ds-`-klasse begint | 3 | Design System-componentowners | open; tokens en cascade-eigenaarschap herstellen zonder uitzonderingen |

De telling sluit exact: 28 ratelmeldingen + 3 directe DS-contractmeldingen +
67 geladen legacybladen + 68 onbesliste laadgraven = 166.

**Bewijsverval.** EXPERIENCEWERKT bindt bewijs aan de volledige relevante
bronvingerafdruk, configuratie en kandidaatcommit. De scherm-, Edge- en
runtimewijzigingen maakten de vorige `sourceHash` daarom terecht ongeldig. De
registervernieuwing in `db3323e84e` veranderde uitsluitend die hash; zij heeft
geen bewijs als geslaagd gemarkeerd. De stand blijft eerlijk `NOT_TESTED`:
0/114 apps, 0/316 schermen en 0/3.360 toepasselijke dimensievoorwaarden. De
912 door de statische controle gemelde verlopen APPWERKT-bewijzen blijven
eveneens open tot de bron stabiel is en de vereiste producenten opnieuw zijn
uitgevoerd. Verlopen bewijs wordt niet gekopieerd, geaccepteerd of administratief
groen gemaakt.

**Foutklassen en afsluitvolgorde.** De eerder gevonden ene-DS-schilregressie
was een functionele regressie en is gericht hersteld; desktop 309/309 en de
Edge-/taalregressies zijn daarop groen. De open harde fout is architecturaal:
de vijf oorzaken hierboven. Er is op deze commit geen bewezen
infrastructuurfout en geen bewezen flake; PostgreSQL, Redis, container en de
reeds afgeronde browserpoorten functioneren. Na structureel herstel draaien
eerst de Design System-, laadgraaf-, gebaar-, i18n-, Edge- en betrokken
schermregressies. Pas daarna worden alle verplichte CI-controles op één nieuwe,
schone commit uitgevoerd. APPWERKT- en Experience-bewijzen worden pas op die
stabiele bron opnieuw geproduceerd.

**Actuele herstelstand — 8 november.** De tabel hierboven bewaart de feitelijke
uitgangssituatie van run `42421188441`; de herstelstand hieronder vervangt die
niet en voorkomt daardoor dat een oude rode run administratief groen wordt.

| gedeelde bronoorzaak | klasse | eigenaar | structureel herstel | lokale tegenproef | status |
|---|---|---|---|---|---|
| legacy presentatieowners groeiden terwijl de centrale DS-owner dezelfde verantwoordelijkheid al droeg | architectuur | Experience / Design System | vervangen regels naar de bestaande componentowners verplaatst en de actieve legacyregels verwijderd | `ontwerpsysteem.js --controle`: 0 schendingen | gesloten, definitieve CI-rerun vereist |
| `gebaar.js` kon op 67 DS-hosts een tweede stylesheetowner laden | architectuur / laadgraaf | Gebaar + Design System | presentatie naar `public/ds/componenten/gebaar.css`; de bestaande loader kiest nu expliciet DS of legacy | gebaar-, laadgraaf- en DS-contracttoetsen groen | gesloten, definitieve CI-rerun vereist |
| berekende i18n-, randen- en uitvoerloads waren niet statisch bewijsbaar | architectuur / laadgraaf | I18n + componentowners | letterlijke centrale assets en begrensde loaders; tokens en cascade-eigendom hersteld | volledige laadgraaf- en tokentoetsen groen | gesloten, definitieve CI-rerun vereist |
| de generieke World Desktop-projectie werd ten onrechte als vereiste Spatial-runtime op alle DS-hosts geactiveerd | functionele regressie / architectuurgrens | Workspace Runtime / World Desktop | DS-schermen houden hun eigen centrale schil; Workspace Runtime blijft beschikbaar via expliciete modulecontracten en wordt niet als globale legacy `wd-shell` geprojecteerd | permanente toets bewijst dat een DS-host geen legacy-runtime of tweede Edge laadt; 1440px-inventaris 309/309 groen | gesloten, definitieve CI-rerun vereist |
| browsertoetsen bedienden verborgen legacy-menu's in plaats van de centrale DS Edge | verlopen toetsverwachting | schermtoetsen | selectors gemigreerd naar de werkelijke centrale eigenaar; productgedrag niet nagebouwd | horeca- en Edge-browserregressies groen | gesloten, definitieve CI-rerun vereist |
| uitgeschakelde `Verder`-knoppen erfden op twee hosts een lichte achtergrond uit een globale `button`-owner | toegankelijkheidsregressie | Kantoorgesprek + Merken + Platformregister | hostselectors begrensd en disabled-presentatie volledig door het centrale component bezeten | permanente contrastasserties in de reeds mutatiegemeten kantoorgesprekcontracttoets plus a11y-deel 4: 0 structuur, 0 contrast, 0 touch | gesloten, alle vier delen op definitieve commit vereist |
| Foundation-deurtest mat tussen het toevoegen van de Workspace-schil en de MutationObserver die haar fail-closed maakt | instabiele toets | Foundation-toegangstoets | de toets wacht nu op het bestaande waarneembare inert- en `aria-hidden`-contract en meldt elke overtredende node | dezelfde volledige Foundation-browsertoets tweemaal op dezelfde bron | gesloten, definitieve CI-rerun vereist |
| afgeleide architectuur-, bewijs-, bundel-, functie-, taal- en websitevingerafdrukken liepen achter na bronwijzigingen | verlopen afleiding | registereigenaren | uitsluitend de bestaande generators opnieuw uitgevoerd; geen uitkomst handmatig aangepast | `scripts/check.js`: alles in orde | gesloten, definitieve CI-rerun vereist |

De Design System-telling is daarmee **166 naar 0** gegaan. De poort rapporteert
87 gemigreerde schermen en zeven niet-blokkerende verbeterkandidaten. Er is geen
uitzondering, normverlaging of nieuwe presentatiecontroller toegevoegd. De
blijvende regressietoetsen bewaken nu ook de twee fouten die de oorspronkelijke
statische telling alleen niet kon zien: behoud van Spatial op DS-hosts en
contrast van uitgeschakelde kantoorgesprekacties.

#### Onveranderlijke volledige nulmeting — 8 november

De nulmeting is commit
`070ffb83a214166e5dd6259a72b51d718e8356bf` op PR #706. De vier workflows
`CI` (`42496432623`), `Desktop- en mobielstandaard` (`42496432728`), `CodeQL`
(`42496432622`) en `Kwalificatie lokaal` (`42496432730`) zijn allemaal volledig
afgerond. De lokale reparatiewerkboom na deze commit telt niet mee als bewijs
voor deze meting.

**Alle 41 jobs.** Er zijn 24 geslaagde jobs, 8 mislukte jobs, 1 afgebroken job
en 8 verklaard overgeslagen jobs. De overgeslagen incrementele route is correct
omdat preflight de volledige route koos; bewijspublicatie en nachtelijke
kalibratie zijn op een PR geen vrijgavebewijs.

| uitslag | jobs |
|---|---|
| groen (20 in CI) | Bewijs-preflight; zware toets ast-grens; nieuwe dependencies; statisch + PostgreSQL; container; npm-audit; toetsscherven 1, 3 en 4; toegankelijkheidsdelen 1–4; ijkingen keuring, klok, boot-smoke, grens-sweep, meterijk en zaakdoos; adversarial rollen en isolatie |
| groen (4 overige workflows) | WebKit-kernroutes; alle schermen 390 px; CodeQL; kwalificatie lokaal |
| rood, primair | norm/instroom/build; toetsscherf 2; schermtoetsen 1, 2 en 3; alle schermen 1440 px; toegankelijkheidsoordeel |
| rood, afgeleid | eindpoort `Tests, checks en build`: de gekozen volledige bewijsroute was niet groen |
| afgebroken | schermtoetsen deel 4: de browserstap raakte na 45 minuten de jobgrens en had voordien drie concrete fouten gemeld |
| correct overgeslagen | incrementeel bewijs unit; incrementeel bewijs browser; incrementeel totaaloordeel; vertrouwd bewijsboek publiceren; nachtelijke Evidence Control Plane-kalibratie |
| verplicht maar door rode afhankelijkheid niet uitgevoerd | volledige tests/checks/build-samenstelling; schermdekkingsoordeel; waargenomen endpointdekking |

De vier nog niet beschikbare verplichte uitkomsten zijn dus: een voltooide
schermshard 4, het schermdekkingsoordeel, de volledige
tests/checks/build-samenstelling en de endpointdekking. Zij worden niet als
groen, foutloos of niet van toepassing behandeld.

**Primaire fouten en afgeleide gevolgen.** De vier toegankelijkheidsdelen zijn
als meetjobs groen, maar het totaaloordeel is terecht primair rood: samen
melden zij 21 contrastfouten. Zeven Foundation-schermen tonen in drie
authenticatierondes witte toegangstekst op `#faf7f2`: `pesten`, `steun`,
`hulpwijzer`, `opvoeden`, `studie`, `gevoel` en `mediawijs`. Het eindtoetsoordeel
is daarentegen uitsluitend afgeleid rood. Schermdekking en endpointdekking
hebben geen uitslag, omdat een onvolledige ronde geen dekkingscijfer mag
produceren.

**Acht unieke open bronoorzaken.** Concrete fouten worden hieronder slechts
een keer geteld, ook wanneer zij tientallen routes of drie authenticatierondes
raken.

| id | gedeelde bronoorzaak | klasse en herkomst | zichtbare gevolgen in de nulmeting | eigenaar | status / herstelvolgorde |
|---|---|---|---|---|---|
| DG-CI-01 | de generieke World Desktop-projectie overschrijdt op DS-hosts het centrale schileigendom | bevestigde recente functionele en architectuurregressie | 29 keer `legacy-shell-on-ds-screen`; de zeven Foundation-toegangsschermen leveren samen 21 blokkerende contrastfouten; Foundation-mediawijs meet een verkeerde toestand | World Desktop / DS-shell | **open, eerst**: DS-hosts begrenzen; daarna 1440 px, zeven a11y-routes en Foundation opnieuw meten |
| DG-CI-02 | twee nieuwe regressietoetsen sloten niet aan op de bestaande toetskwaliteitscontracten | bevestigde recente toetsregressie | los contrastbestand verhoogt `toetsenNietGemeten` van 141 naar 142; `world-desktop-ds.test.js` voegt de 33e klokwacht toe | toetsarchitectuur | **open, tweede**: bewering in gemeten contract onderbrengen en op waarneembare toestand wachten; norm + klokwacht opnieuw draaien |
| DG-CI-03 | browsertests bedienen na de DS-ownerwissel nog het verborgen legacy-menu en wachten op legacy `rtgDesktopState` | verlopen toetsverwachting door recente consolidatie, geen reden om het product terug te bouwen | 16 basis-service-timeouts; browserchrome 390/1280; twee `basis-ds`-fouten in shard 4; mogelijk een deel van de blikveldproef | centrale Edge / schermtoetsen | **open, na DG-CI-01**: dezelfde zichtbare centrale Edge-owner en bestaande `wachtOpSchil` gebruiken; productcontract behouden |
| DG-CI-04 | de Rahul-ingang wordt niet als contextactie in het centrale DS Edge-blad geprojecteerd | functionele regressie, herkomst nog aan bronverschil te binden | leverancier op drie formaten en Wonen/Studio op 390/1440 vinden `Rahul openen` niet | Rahul + Edge-actieregister | **open**: actiepublicatie en focuscontract herstellen; beide echte browserketens herhalen |
| DG-CI-05 | de centrale cookie-owner reserveert op de oudere 404-host minder documentruimte dan de werkelijke balkhoogte | functionele geometrie-/laadvolgorderegressie | `cookie centrale owner op oudere 404-host` | Cookie-componentowner | **open**: actuele geometrie na centrale ownerinitialisatie bewijzen, zonder tolerantie te verruimen |
| DG-CI-06 | de statisch bewijsbare i18n-load gebruikt een root-absoluut CSS-adres en breekt daardoor een projectprefix | bevestigde recente compatibiliteitsregressie | `/ds/taalkeuze-standalone.css` faalt onder een statisch projectpad | i18n + DS-laadgraaf | **open**: base-aware centrale asset-URL die ook statisch bewijsbaar blijft; JS-aan/uit en projectprefix herhalen |
| DG-CI-07 | de Foundation-gevoelstroom bereikt na bewaren niet de verwachte herzienbare toestand | functionele regressie, precieze bron nog niet bewezen | `Gevoelsdagboek: aantikken is vluchtig, bewaren is een keuze, herzien kan` loopt vast | Foundation Welzijn | **open**: sessie-, API- en DOM-overgang afzonderlijk vastleggen en herstellen |
| DG-CI-08 | schermshard 4 overschrijdt 45 minuten en verliest daardoor zijn samenvatting en journaal | infrastructuur-/toetsorchestratieprobleem met echte verborgen fouten | shard 4 afgebroken; vóór afbreken: twee basis-DS-fouten en één Edge-blikveldfout; de daaropvolgende tests zijn niet uitgevoerd | CI-verdeling + schermtoetsen | **open, na functionele oorzaken**: drie zichtbare fouten gericht sluiten, gewichten/verdeling actualiseren en shard volledig laten eindigen zonder timeout te verhogen als vervanging voor herstel |

De Rahul-, cookie- en Foundation-Welzijnfouten reproduceren ook buiten de
GitHub-samenvatting en zijn daarom geen administratieve ruis. Voor hun precieze
introductiecommit blijft de herkomstattributie open; zij tellen tot die tijd
volledig als productfout. Lokale sandboxbeperkingen (`EPERM` op loopback en
`ENOTFOUND` bij een Node-download) kwamen niet voor in GitHub en verklaren geen
enkele nulmetingsfout.

**Voortgang tegenover de vorige meetbare bronstand.** De 166 Design
System-schendingen uit commit `db3323e84e808a9eb2f5088f71ad727861017aef`
zijn op deze nulmeting 0: de statische + PostgreSQL-job is groen. Vier van de
vijf oorspronkelijke gedeelde DS-oorzaken zijn volledig gesloten. De
i18n-laadgraaf is statisch gesloten maar introduceerde DG-CI-06 en telt daarom
niet als integraal afgerond. De volledige run maakte acht eerder niet volledig
zichtbare oorzaken meetbaar; vier daarvan zijn aantoonbaar recente regressies
(DG-CI-01, DG-CI-02 en DG-CI-06, waarbij DG-CI-02 twee onafhankelijke
toetscontractschendingen bevat).

**Bewijs blijft fail-closed.** EXPERIENCEWERKT blijft `NOT_TESTED`: 0/114 apps,
0/316 schermen en 0/3.360 dimensieverplichtingen. APPWERKT meldt 342 fijnmazig
vervallen plus 570 grof verlopen bewijzen; alle 114 rijen blijven daarom
`NIET_GETEST`. Geen van deze registers wordt door de CI-reparatie opnieuw groen
verklaard. Herkwalificatie volgt pas op de stabiele kandidaatbron.

**Meetstand nulmeting.** Openstaande unieke oorzaken: **8**. Opgelost sinds de
vorige meetbare bronstand: **4 volledig**. Nieuwe regressies: **4 bevestigd**.
Eerder verborgen fouten ontdekt: **8 unieke oorzaken**. Niet-uitgevoerde
verplichte controles: **4 uitkomsten**. Deep Green: **GEBLOKKEERD**.

De herstelvolgorde is DG-CI-01, DG-CI-02, DG-CI-03, daarna de onafhankelijke
DG-CI-04 t/m DG-CI-07 en ten slotte DG-CI-08. Na elke groep draaien uitsluitend
de gerichte tegenproeven plus alle eerder gesloten regressies die dezelfde
owner raken. Een oorzaak sluit pas wanneer zij uit deze tabel verdwijnt. Pas
bij nul bekende oorzaken wordt een nieuwe exacte kandidaatcommit gemaakt en
loopt de volledige verplichte CI opnieuw.

#### Herstelronde 1 — acht oorzaken gericht gesloten

De nulmeting hierboven blijft ongewijzigd als historische bronwaarheid. Op de
reparatiewerkboom zijn de acht oorzaken in afhankelijkheidsvolgorde behandeld;
geen register is administratief groen gemaakt.

| id | structureel herstel | tegenbewijs op de reparatiewerkboom | status voor kandidaat-CI |
|---|---|---|---|
| DG-CI-01 | de globale legacy World Desktop-projectie stopt op `data-ds`; expliciete Workspace Runtime-contracten blijven beschikbaar | 1440px desktop-audit 309/309; zeven eerdere Foundation-a11y-routes in uitgelogd, ingelogd, zaak, telefoon, tablet, drie thema's en notch: 0 structuur, 0 contrast | gericht gesloten |
| DG-CI-02 | contrastbeweringen ondergebracht in de bestaande mutatiegemeten contracttoets; de nieuwe klokwacht verwijderd | `norm`: `toetsenNietGemeten=141`; gerichte unitcontracten groen | gericht gesloten |
| DG-CI-03 | browsertoetsen bedienen de zichtbare centrale DS Edge en wachten op `wachtOpSchil`, niet op verborgen legacy-staat | basis-service, basis-DS, browserchrome en Edge-blikveld groen | gericht gesloten |
| DG-CI-04 | de bestaande Rahul-gedragshaak declareert zijn contextactie aan de centrale Edge zonder tweede controller | leverancier op drie formaten en Wonen/Studio op 390/1440 groen | gericht gesloten |
| DG-CI-05 | de bestaande centrale cookie-owner en zijn waarneembare ResizeObserver-contract bleken intact; diagnostiek is aangescherpt | de volledige cookieproef eenmaal in de geconsolideerde ronde plus vijf opeenvolgende zelfstandige rondes groen | gericht gesloten; volledige CI bewaakt herhaling |
| DG-CI-06 | de i18n-component gebruikt de bestaande projectbasis voor zijn centrale stylesheet; de gegenereerde bundel is herbouwd | statisch projectpad met JavaScript aan en uit, alle publieke formaten en bundelgelijkheid: 10/10 groen | gericht gesloten |
| DG-CI-07 | de echte Foundation-sessiefixture draagt nu de al vereiste profielidentiteit; de eerste opslag moet aantoonbaar HTTP 200 antwoorden | volledige privé-dagboekstroom inclusief bewaren, herzien en wissen groen | gericht gesloten |
| DG-CI-08 | de vier CI-duurartefacten uit nulmeting `42496432623` voeden nu de bestaande normale-modusverdeler; de schermsuite telt vijf volledig meetellende delen | projectie per deel circa 34 minuten in plaats van circa 42; uitvoering, samenvoeging en bewijsverzameling zijn door een regressietoets aan dezelfde vijf delen gebonden | gericht gesloten; volledige vijfdelige CI vereist |

De geconsolideerde regressieronde over alle geraakte eigenaars telt 65/65
geslaagde toetsen. De verdeler- en bewijscontractronde telt 51/51 geslaagde
toetsen. De norm, de Design System-poort en de desktop-audit zijn groen. Twee
eerder afgeschermde concrete verwachtingen kwamen tijdens herstel vrij: de
Rahul-header verwachtte nog een legacy `wd-home`, en Edge-blikveld verwachtte
nog een dubbele legacy-hoofdactie. Beide horen bij de reeds bekende oorzaken
DG-CI-01/DG-CI-03 en vormen daarom geen nieuwe unieke bronoorzaak.

**Meetstand herstelronde 1.** Openstaande unieke oorzaken: **0 bekend vóór de
integrale tegenproef**. Opgelost sinds de nulmeting: **8**. Nieuwe regressies:
**0**. Eerder verborgen fouten ontdekt: **2 concrete fouten, 0 nieuwe unieke
oorzaken**. Niet-uitgevoerde verplichte controles: **4 uitkomsten** (de
vijfdelige schermronde, het schermdekkingsoordeel, de volledige
tests/checks/build-samenstelling en de endpointdekking zijn nog niet opnieuw op
de kandidaat uitgevoerd). Deep Green: **GEBLOKKEERD**.

De volgende stap is uitsluitend de integrale tegenproef: één schone
kandidaatcommit, alle verplichte CI-jobs laten eindigen en de volledige uitslag
opnieuw als foutboom classificeren. Een rode uitkomst heropent alleen de
bijbehorende oorzaak; een groene deeljob maakt Deep Green niet zelfstandig
bewezen.

#### Integrale tegenproef 1 — 8 november

De onveranderlijke kandidaat was commit
`69c1189764e0a3ad1d615a7bfe95e77342944d80`. De workflows `CI`
(`42513207005`), `Desktop- en mobielstandaard` (`42513206944`), `CodeQL`
(`42513206943`) en `Kwalificatie lokaal` (`42513206941`) zijn volledig
afgerond voordat aan deze werkboom verder is gewijzigd. Over alle vier
workflows eindigden 43 jobs: 28 geslaagd, 7 mislukt en 8 overgeslagen. De vijf
schermdelen eindigden alle vijf binnen hun bestaande 45-minutengrens; de
vijfdelige verdeling heeft DG-CI-08 dus aantoonbaar gesloten.

De zeven rode jobs vallen terug op drie unieke bronoorzaken. De afhankelijke
job `Tests, checks en build` is een afgeleid rood oordeel en geen vierde
oorzaak.

| id | gedeelde bronoorzaak | klasse en herkomst | zichtbare gevolgen | eigenaar | status / herstelvolgorde |
|---|---|---|---|---|---|
| DG-CI-09 | `EXPERIENCEWERKT.json` loopt na bron- en interactiewijzigingen terecht achter op zijn afleiding | verlopen afgeleid register; geen productbewijs en geen reden om bewijs groen te maken | mobiele inventariscontrole en `Toetsscherf 4` wijzen dezelfde exacte registerafwijking af | Experience-bewijsregister | **open, eerst**: uitsluitend de bestaande coverage-generator draaien; daarna `--check` en de unitcontracttoets, met 0 bewezen resultaten behouden |
| DG-CI-10 | de DS-audit telde ook de canonieke `body.ds-wereldwerkruimte > .wd-shell` als legacy; de eerste reparatie zette daarom de volledige bestaande werkruimteruntime uit | nieuwe functionele regressie door herstelronde 1, blootgelegd door de volledige schermronde | 11 browserfouten in LibraryOS, beeldeditor, Bureau-PDA, Volscherm, Foundation-toegang en World Desktop; favorieten, appvensters, persoonlijke beelden en fouttoestand initialiseren niet | World Desktop + DS-audit | **open, tweede**: bestaande runtime herstellen en de audit uitsluitend niet-canonieke shells of oude Edges laten afwijzen; alle geraakte werkruimtestromen herhalen |
| DG-CI-03 | de gedeelde Horeca-werkvloertoets wacht nog op verborgen `#osMenuBtn` naast de centrale DS Edge | eerder verborgen, onvolledig gesloten toetsverwachting; geen productreden om het legacy-menu terug te bouwen | Bar en Vloer wachten elk 30 seconden op een ingang die een DS-scherm niet hoort te tonen | centrale Edge / Horeca-schermtoets | **heropend, derde**: wachten op de zichtbare centrale menu-ingang en beide volledige werkvloermatrices herhalen |

Drie verplichte uitkomsten konden door deze fouten niet worden samengesteld:
`Volledige tests, checks en build`, `Waargenomen endpoint-dekking` en
`Schermdekking - het oordeel over alle delen`. De drie incrementele jobs waren
correct overgeslagen omdat preflight de volledige route koos; publicatie en
nachtelijke kalibratie zijn op een pull request geen kandidaatbewijs.

De overige poorten geven belangrijk negatief bewijs: CodeQL, de lokale
kwalificatie, alle vier toegankelijkheidsdelen plus hun oordeel, adversarial
rollen en isolatie, PostgreSQL, architectuur, norm, dependency-audit en drie
van de vier unitscherven zijn groen. Geen van deze deeluitkomsten heft de drie
open oorzaken op.

**Meetstand integrale tegenproef 1.** Openstaande unieke oorzaken: **3**.
Opgelost sinds de nulmeting: **6 van de oorspronkelijke 8**. Nieuwe regressies:
**1 unieke oorzaak** (11 concrete browserfouten). Eerder verborgen fouten
ontdekt: **1 heropende oorzaak** (2 concrete Horeca-fouten). Niet-uitgevoerde
verplichte controles: **3 uitkomsten**. Deep Green: **GEBLOKKEERD**.

De herstelvolgorde is DG-CI-09, DG-CI-10 en DG-CI-03. Daarna draaien eerst de
gerichte contract- en browserproeven en pas op een nieuwe schone commit opnieuw
alle verplichte workflows. De historische nulmeting en deze rode tegenproef
blijven ongewijzigd als bewijs van de foutontwikkeling.

#### Herstelronde 2 — 8 november

De drie oorzaken uit integrale tegenproef 1 zijn in afhankelijkheidsvolgorde
gesloten. Het Experience-register is opnieuw uitsluitend uit de actuele
inventaris afgeleid en blijft fail-closed: 114 apps en 316 schermen staan in de
noemer, zonder dat ontbrekend ervaringsbewijs als geslaagd is ingevuld. De
bestaande World Desktop-runtime is hersteld; de DS-audit accepteert alleen de
canonieke directe wereldwerkruimte en blijft oude of dubbele Edges afwijzen.
Ingebedde DS-schermen houden hun levende actiebronnen, waarna uitsluitend hun
expliciete `data-ds-actie`-contract via de bestaande ouder-Edge beschikbaar
wordt. De Horeca-proeven wachten nu op de centrale DS-menu-ingang in plaats van
op het verborgen legacy-menu.

De gerichte contractset sloot met **88/88** geslaagde toetsen. De acht eerder
geraakte browserbestanden sloten gezamenlijk met **23/23** geslaagde scenario's,
waaronder **14/14** World Desktop-scenario's. Twee gelijktijdig gestarte brede
schermmetingen controleerden elk alle **309** routes en hadden ieder een
eenmalige timeout op een andere route. Dezelfde routes zijn daarna sequentieel
in hun oorspronkelijke viewport herhaald: `/apps/office.html` op 1440 px en
`/apps/pay.html` op 390 px sloten beide zonder fout. Daarmee is resource-
concurrentie van twee volledige lokale audits onderscheiden van een
reproduceerbare productfout; de verplichte CI-schermdelen moeten dit nog op de
nieuwe kandidaatcommit bevestigen.

De verder gekomen bouw- en statische poorten maakten één gedeelde, eerder
verborgen coherentieoorzaak zichtbaar: afgeleide registers waren vóór de
definitieve buildvolgorde vernieuwd en liepen daarna terecht achter. De
bestaande generatoren voor `BEWIJS.md`, `BUNDELS.md`, taalbewijs, websitebeelden
en websitewaarheid zijn na de bronbuild uitgevoerd; daarna sloten
`experience:coverage:check`, `scripts/check.js`, `scripts/build.js` en
`scripts/norm.js` zonder fout. De sandbox kon de routekaart eenmaal niet op
loopback openen (`EPERM`); exact dezelfde statische controle is buiten die
beperking herhaald en sloot groen. Geen testregel, norm of bewijsstatus is
versoepeld.

**Meetstand herstelronde 2.** Openstaande unieke oorzaken: **0 binnen de lokaal
uitgevoerde herstelset**. Opgelost sinds de vorige meting: **4** (de drie open
CI-oorzaken plus één verborgen afleidingsvolgorde). Nieuwe regressies: **0**.
Eerder verborgen fouten ontdekt: **1 unieke oorzaak** (vier afgeleide
registermanifestaties). Niet-uitgevoerde verplichte controles: **3
samengestelde CI-uitkomsten** die pas op de nieuwe kandidaatcommit kunnen
worden gevormd. Deep Green: **GEBLOKKEERD**.

De volgende onveranderlijke stap is deze werkboom als één kandidaatcommit vast
te leggen, de vier verplichte workflows volledig te laten eindigen en alle
rode, afgebroken, geblokkeerde en overgeslagen jobs opnieuw als één foutboom te
classificeren. Alleen die tegenproef kan de drie nog ontbrekende samengestelde
uitkomsten sluiten.

#### Integrale tegenproef 2 — 8 en 9 november

De onveranderlijke kandidaat was commit
`00915695906acb02821e497649df0e6d53a72c4a`. De workflows `CI`
(`42520404092`), `CodeQL` (`42520404162`), `Kwalificatie lokaal`
(`42520404205`) en `Desktop- en mobielstandaard` (`42520404463`) zijn volledig
afgerond voordat de herstelwerkboom is gewijzigd. Over de vier workflows
eindigden 42 jobs: 28 geslaagd, 6 mislukt en 8 overgeslagen. CodeQL, de lokale
Slotsuite-route, WebKit en de volledige scherminventaris op 390 en 1440 px zijn
groen. In de hoofd-CI zijn 23 jobs groen, waaronder PostgreSQL, container,
architectuur, norm/build, drie unitscherven, twee schermscherven, vier
toegankelijkheidsdelen en alle ijkingen.

De zes rode jobs bestaan uit vijf primaire meetjobs en het afgeleide oordeel
`Tests, checks en build`. De drie incrementele jobs zijn correct overgeslagen
omdat preflight de volledige route koos. De volledige samenstelling,
schermdekking en endpointdekking konden door de rode primaire jobs niet worden
gevormd; bewijspublicatie en nachtelijke kalibratie zijn op deze pull request
evenmin vrijgavebewijs.

De concrete fouten vallen terug op vier gedeelde oorzaken. Een gevolg wordt
hier maar eenmaal geteld, ook wanneer het in meerdere schermscherven of drie
toegankelijkheidsrondes zichtbaar is.

| id | gedeelde bronoorzaak | klasse en herkomst | zichtbare gevolgen | eigenaar | herstelvolgorde |
|---|---|---|---|---|---|
| DG-CI-11 | schermtoetsen verwarden bewust behouden, verborgen DS-actiebronnen en de canonieke Workspace-schil met een zichtbare tweede eigenaar | verlopen toetscontract na de recente eigenaarsconsolidatie | Foundation-selectorcontract, Foundation-kindpoort, Reizen & Veilig, Wonen, Home en Luchthaven wezen geldig centraal gedrag af | schermtoetsen / DS-ownercontract | zichtbaarheid en directe eigenaar meten, niet DOM-afwezigheid of het oude elementtype |
| DG-CI-12 | `world-desktop-ds.test.js` wachtte met een nieuwe kale kloktimer | bevestigde recente toetsregressie | de klokschuld steeg van 32 naar 33 en maakte twee klokcontracttoetsen rood | toetsarchitectuur | wachten op microtaken/waarneembare toestand zonder tijdsvertraging |
| DG-CI-13 | de Foundation-toegangslaag kreeg de lichte generieke dialoogachtergrond boven haar donkere toegangstokens | bevestigde recente presentatieregressie | zeven Foundation-routes leverden in uitgelogd, ingelogd en zaak samen 21 contrastfouten per ronde | Foundation-componentowner | het bestaande beveiligde dialoogcontract specifieker eigenaar maken en alle betrokken a11y-toestanden herhalen |
| DG-CI-14 | brede legacy Editorial-regels lekten in donkere mobiele navigatie en de Foundation World Home-oppervlakken | eerder verborgen cascade- en eigenaarschapsfout, zichtbaar in de blinde/notch-as van de volledige a11y-meting | onleesbare mobiele navigatie en een transparant/onjuiste leeg- en operationeel oppervlak zonder hoofdcontrastfout in de gewone as | legacy Editorial + bestaande DS-componentowners | legacy selectors begrenzen en semantische DS-kleuren gebruiken; geen nieuwe stijlowner |

**Meetstand integrale tegenproef 2.** Openstaande unieke oorzaken: **4**.
Opgelost sinds de vorige meetbare bronstand: **0 in deze tegenproef**. Nieuwe
regressies: **2 bevestigd** (DG-CI-12 en DG-CI-13). Eerder verborgen fouten
ontdekt: **2 unieke oorzaken** (DG-CI-11 en DG-CI-14). Niet-uitgevoerde
verplichte controles: **3 samengestelde uitkomsten**. Deep Green:
**GEBLOKKEERD**.

#### Herstelronde 3 — 9 november

De vier oorzaken uit integrale tegenproef 2 zijn in afhankelijkheidsvolgorde
behandeld. Verborgen DS-koppen blijven als bestaande actiebron in de DOM, maar
de regressies meten nu uitsluitend zichtbare chrome. De canonieke
`body.ds-wereldwerkruimte > .wd-shell` blijft de bestaande Workspace Runtime;
Home wordt via zijn werkelijke DS-knop bewezen. Alle zichtbaarheid van elementen
uit een kindframe wordt voortaan door de `defaultView` van dat kinddocument
berekend, zodat een buitenvenster geen verborgen kindbediening als zichtbaar
kan tellen. De kale kloktimer is vervangen door een deterministische
microtask-wacht.

De Foundation-poort gebruikt dezelfde bestaande donkere beveiligde dialoog,
maar bezit haar achtergrond nu met voldoende selectorspecificiteit tegenover
de generieke dialoog. De legacy Editorial-laag is begrensd rond donkere
media-/veiligheidsnavigatie en `data-world-home`; de bestaande mobiele
navigatie gebruikt semantische DS-kleuren en de bestaande Foundation
World Home-kaart behoudt haar papieroppervlak en leesbare labels. Er is geen
nieuwe component, controller, stylesheet of dependency toegevoegd en de
legacybestanden zijn kleiner geworden.

Gericht tegenbewijs op de herstelwerkboom:

* de Foundation- en World Desktop-contractset sluit met **25/25** toetsen;
* de vier betrokken Edge/Foundation/Luchthaven-browserbestanden sluiten samen
  met **15/15** scenario's;
* de volledige appmenu-keten sluit met **11/11** scenario's, inclusief Reizen
  & Veilig en de contextvaste zichtbaarheidstoets;
* de Design System-poort meldt **0 schendingen** en 87 centraal gemigreerde
  schermen;
* toegankelijkheidsdelen 1, 2 en 3 sluiten met 0 structurele en 0
  hoofdcontrastfouten; deel 3 mat bovendien telefoon, tablet, drie thema's en
  alle blinde assen, inclusief notch, zonder contrast- of raakvlakfout. De al
  bekende niet-blokkerende duimbereikwaarneming bij `Berichten` blijft zichtbaar
  voor de latere Experience-kwalificatie. De volledige CI moet alle vier delen
  en het totaaloordeel nog bevestigen;
* `scripts/check.js` is inhoudelijk groen en houdt de 912 verlopen
  APPWERKT-bewijzen terecht fail-closed.

De brede appmenu-tegenproef maakte nog één concrete, eerder verborgen
meetfout zichtbaar: `getComputedStyle` uit het bovenvenster werd gebruikt voor
een element in een kindframe. Dit is geen vijfde productoorzaak maar een extra
manifestatie van DG-CI-11. Na de contextvaste reparatie bleef de volledige
11-scenario-keten groen.

**Meetstand herstelronde 3.** Openstaande unieke oorzaken: **0 binnen de lokaal
uitgevoerde herstelset**. Opgelost sinds de vorige meting: **4**. Nieuwe
regressies: **0**. Eerder verborgen fouten ontdekt: **1 concrete
testmanifestatie, 0 nieuwe unieke oorzaken**. Niet-uitgevoerde verplichte
controles: **3 samengestelde CI-uitkomsten**. Deep Green: **GEBLOKKEERD**.

De volgende stap blijft onveranderd: rond de lopende gerichte meting af, voer
de statische en afgeleide controles op dezelfde werkboom uit, leg daarna één
schone kandidaatcommit vast en laat alle vier verplichte workflows volledig
eindigen. Alleen die integrale tegenproef kan de drie samengestelde uitkomsten
en de actuele bewijsstatus sluiten.

#### Integrale tegenproef 3 — 9 november

De onveranderlijke kandidaat was commit
`ab50f14f4e03ad12af8ed054b281f9faa0926b94`. De workflows `CI`
(`42565992757`), `CodeQL` (`42565992679`), `Kwalificatie lokaal`
(`42565992760`) en `Desktop- en mobielstandaard` (`42565992514`) zijn volledig
afgerond voordat deze herstelwerkboom is gewijzigd. Over de vier workflows
eindigden 42 jobs: 30 geslaagd, 4 mislukt en 8 overgeslagen. CodeQL, de lokale
Slotsuite-route, WebKit en de volledige scherminventaris op 390 en 1440 px zijn
groen. De hoofd-CI telt 25 groene jobs. Alle vier toegankelijkheidsscherven,
vier van de vijf schermscherven en drie van de vier unitscherven hebben hun
primaire meting volledig uitgevoerd.

De vier rode jobs bestaan uit drie primaire oorzaken en het afgeleide oordeel
`Tests, checks en build`. Het toegankelijkheidsoordeel is wel een primaire
meetuitkomst: de vier geslaagde meetscherven rapporteerden samen 175
contrastmanifestaties. De drie incrementele jobs zijn correct overgeslagen
omdat preflight de volledige route koos. De volledige samenstelling,
schermdekking en endpointdekking konden door de rode primaire jobs niet worden
gevormd; bewijspublicatie en nachtelijke kalibratie zijn op deze pull request
geen kandidaatbewijs.

| id | gedeelde bronoorzaak | klasse en herkomst | zichtbare gevolgen | eigenaar | herstelvolgorde |
|---|---|---|---|---|---|
| DG-CI-14 | de brede Editorial-regel die alle links op papier het accent geeft heeft meer specificiteit dan de bestaande donkere componentowners | eerder bekende cascade-oorzaak, in herstelronde 3 onvolledig begrensd | dezelfde bordeauxkleur overschrijft het toegangsmerk, Sociaal-menu, Mall-partners en -poort en de Game Night-springlink; 175 contrastmanifestaties vallen op deze ene ownerfout terug | legacy Editorial / bestaande componentowners | de globale linkowner verwijderen en de al aanwezige componentowners laten beslissen; de betrokken a11y-scherven en het totaaloordeel herhalen |
| DG-CI-15 | een Rendez-vous-voorstel op een gedeelde locatie zonder actueel aanwezigheidsvenster wordt wel aangemaakt maar direct daarna als ongeldig afgewezen | bestaande tijdgebonden productinconsistentie, op 9 november voor het eerst zichtbaar doordat de vaste novemberfixture verliep | `arrange` antwoordt 200 en het onmiddellijk volgende akkoord 409 | Rendez-vous Arrange | geldigheid laten aansluiten op de oorsprong van het voorstel: gedateerde voorstellen vereisen nog dezelfde gedateerde overlap, ongedateerde voorstellen vereisen nog dezelfde gedeelde locatie; beide takken gericht bewijzen |
| DG-CI-16 | de Horeca-browserproef beoordeelt de conceptreden na slechts twee seconden en negeert eerst de mislukte toestandswacht | instabiele toets onder volledige runnerbelasting; de productassertie blijft vereist | een eenmalige lege DOM-stand wordt direct als definitief verlies beoordeeld, terwijl twee zelfstandige herhalingen op dezelfde bron groen sloten | Horeca-conceptcontinuiteit / schermtoets | wachten op de vereiste eindtoestand zonder de timeout te negeren; daarna de proef herhaald en onder de volledige schermshard uitvoeren |

**Meetstand integrale tegenproef 3.** Openstaande unieke oorzaken: **3**.
Opgelost sinds de vorige meetbare bronstand: **0 in deze tegenproef**. Nieuwe
regressies: **0 bevestigd**. Eerder verborgen fouten ontdekt: **3 unieke
oorzaken** (177 concrete manifestaties). Niet-uitgevoerde verplichte controles:
**3 samengestelde uitkomsten**. Deep Green: **GEBLOKKEERD**.

De herstelvolgorde is DG-CI-14, DG-CI-15 en DG-CI-16. Na iedere groep volgen
de gerichte regressies; pas wanneer alle drie aantoonbaar gesloten zijn wordt
een nieuwe kandidaat vastgelegd en de volledige verplichte CI opnieuw gestart.

#### Herstelronde 4 — drie primaire oorzaken gericht gesloten

DG-CI-14 is bij de eigenaar hersteld: de globale Editorial-regel eigent niet
langer alle links toe, zodat donkere componenten weer hun bestaande kleurregel
toepassen. De volledige toegankelijkheidsscherven 2/4 en 4/4 zijn lokaal op
elk 79 schermen uitgevoerd, inclusief uitgelogde, ingelogde, zaak-, beide
telefoonhanden, tablet-, champagne-, bordeaux-, royal- en blinde-asrondes.
Beide scherven sloten met 0 structurele, 0 contrast- en 0
raakvlakmanifestaties; de eerdere 175 contrastmanifestaties zijn daarmee op de
oorspronkelijke meetroute tot nul teruggebracht.

DG-CI-15 is als productcontract hersteld. Een gedateerd Rendez-vous-voorstel
vereist nog steeds de volledige oorspronkelijke aanwezigheidsdoorsnede; een
ongedateerd voorstel dat uit gedeelde voorkeurslocaties ontstond vereist dat
beide profielen die locatie nog delen. De bestaande vervalproef blijft groen en
een nieuwe tegenproef bewijst dat beide leden het zojuist ontvangen
ongedateerde voorstel kunnen aanvaarden. `rendezvous.test.js` en
`connection-final-routes.test.js` sloten samen met 34/34 geslaagde toetsen.

DG-CI-16 is in de toetswaarneming hersteld zonder de productbewering te
verzwakken. De proef wacht nu verplicht en begrensd op exact de teruggezette
conceptwaarde en negeert een timeout niet meer. Drie gelijktijdige zelfstandige
uitvoeringen van `horeca-vloer.e2e.js` sloten 3/3 groen onder runnerbelasting.

De brongebonden registers zijn uitsluitend met hun bestaande generators
bijgewerkt: `BEWIJS.md` telt de toegevoegde regressie en
`EXPERIENCEWERKT.json` blijft eerlijk `NOT_TESTED` met 0/3360 bewezen
voorwaarden. `npm run check`, `npm run norm`, Design System-controle, build,
service-workercontrole en Experience-inventariscontrole zijn groen. De
APPWERKT-versheidsmelding blijft 912 verlopen bewijzen rapporteren en wordt
niet als groen gepresenteerd. De drie samengestelde CI-uitkomsten blijven open
totdat een onveranderlijke kandidaat de volledige verplichte CI heeft doorlopen.

**Meetstand herstelronde 4.** Openstaande unieke oorzaken: **0 van de 3 in de
vastgelegde CI-nulmeting**. Opgelost sinds vorige meting: **3**. Nieuwe
regressies: **0 in de gerichte tegenproeven**. Eerder verborgen fouten ontdekt:
**0 extra**. Niet-uitgevoerde verplichte controles: **3 samengestelde
uitkomsten**. Deep Green: **GEBLOKKEERD**.

#### Integrale tegenproef 4 — volledige foutboom op kandidaat 243ddd0eea

De vier verplichte workflows zijn volledig geëindigd op commit
`243ddd0eea8d99c9111b3eab7db8db868e513c41`: CI `42577499659`, CodeQL
`42577499614`, Kwalificatie lokaal `42577499492` en Desktop- en
mobielstandaard `42577499506`. Over de vier workflows sloten 42 jobs: 31
geslaagd, 3 mislukt en 8 overgeslagen. CodeQL, lokale kwalificatie, beide
volledige scherminventarissen, WebKit, alle vier toegankelijkheidsscherven en
hun totaaloordeel zijn groen. De eerdere drie oorzaken DG-CI-14 tot en met
DG-CI-16 zijn niet teruggekomen.

Van de drie rode jobs is `Tests, checks en build` afgeleid: de gekozen volledige
route kon door twee rode primaire scherven niet samenstellen. De complete logs
van beide primaire jobs zijn verzameld voordat nieuw herstelwerk begon.

| id | gedeelde bronoorzaak | klasse en herkomst | zichtbare gevolgen | eigenaar | herstelvolgorde |
|---|---|---|---|---|---|
| DG-CI-17 | de constitutionele producttestteller bleef op 32 Rendez-vous-tests staan nadat de nieuwe geldigheidsregressie de aantoonbare baseline naar 33 bracht | nieuwe registerregressie uit herstelronde 4; productgedrag en alle 33 tests zijn groen | unitscherf 2 vergelijkt 33 met de oude exacte 32 en faalt als enige van dat bestand | Connection Constitution / testbaseline | de exacte baseline naar 59 producttests (26 Vonk + 33 Rendez-vous) brengen en de constitutionele proef gericht herhalen |
| DG-CI-18 | de documentequivalentieproef geeft een echte UI/Edge-handeling onder volledige schijfbelasting slechts de Playwright-standaard van 30 seconden om het verplichte antwoord waar te nemen | instabiele toetswaarneming; dezelfde volledige proef sloot daarna driemaal parallel groen in circa 28 seconden per uitvoering | schermscherf 5 ziet eenmaal geen `/api/bestanden/actie`-antwoord binnen 30 seconden; 255 overige toetsen in de scherf slagen | document-equivalentie / browserwaarneming | de vereiste response met een expliciete begrensde 60-secondenlasttermijn blijven eisen en de mislukking aan caller en case binden; daarna herhaald en in de volledige scherf bewijzen |

**Meetstand integrale tegenproef 4.** Openstaande unieke oorzaken: **2**.
Opgelost sinds vorige integrale meting: **3**. Nieuwe regressies: **1**
(DG-CI-17). Eerder verborgen fouten ontdekt: **1** (DG-CI-18).
Niet-uitgevoerde verplichte controles: **3 samengestelde uitkomsten**. Deep
Green: **GEBLOKKEERD**.

#### Herstelronde 5 — testbaseline en belastingswaarneming gesloten

DG-CI-17 is bij de constitutionele eigenaar gesloten. De bestaande exacte
producttestbaseline is bijgewerkt naar 59 aantoonbare producttests: 26 Vonk en
33 Rendez-vous. De norm blijft exact en de nieuwe geldigheidsregressie wordt
niet uitgezonderd. `connection-constitution.test.js` sloot gericht groen.

DG-CI-18 is bij de documentequivalentieproef gesloten zonder de producteis te
versoepelen. De proef vereist nog steeds exact het POST-antwoord van
`/api/bestanden/actie`, maar gebruikt daarvoor een expliciet begrensd
60-secondenlastbudget en rapporteert bij uitval de aanroeper en fixture. Drie
afzonderlijke uitvoeringen van `document-equivalence.e2e.js` sloten achter
elkaar groen; afwezigheid van de handeling blijft een harde fout.

De twee reparaties worden pas integraal gesloten wanneer een onveranderlijke
nieuwe kandidaat alle verplichte CI heeft doorlopen. Tot dat moment blijven de
drie samengestelde uitkomsten uit de vorige meting open.

**Meetstand herstelronde 5.** Openstaande unieke oorzaken: **0 van de 2 in de
laatste integrale tegenproef**. Opgelost sinds vorige meting: **2**. Nieuwe
regressies: **0 in de gerichte tegenproeven**. Eerder verborgen fouten ontdekt:
**0 extra**. Niet-uitgevoerde verplichte controles: **3 samengestelde
uitkomsten**. Deep Green: **GEBLOKKEERD**.

#### Integrale tegenproef 5 — verplichte CI volledig groen

De vier verplichte workflows zijn volledig geëindigd op commit
`0e18812ec8e070db10c8c47ba814206551e33ca0`: CI `42583567918`, CodeQL
`42583567815`, Kwalificatie lokaal `42583567640` en Desktop- en
mobielstandaard `42583567720`. Over de vier workflows sloten 42 jobs: 37
geslaagd, 0 mislukt en 5 conditioneel overgeslagen.

Alle vier unitscherven, vijf schermscherven, vier toegankelijkheidsscherven,
hun samengestelde oordelen, de volledige test-, check- en buildroute,
endpointdekking, adversarial beveiliging, PostgreSQL, CodeQL, WebKit en beide
volledige schermformaten zijn groen. DG-CI-17 en DG-CI-18 zijn onder de echte
matrixbelasting niet teruggekomen.

De vijf overgeslagen jobs zijn geen ontbrekende PR-controles: drie
incrementele bewijsroutes zijn door de gekozen volledige route vervangen,
publicatie van het vertrouwde bewijsboek is aan de publicatiecontext gebonden
en kalibratie aan de nachtelijke planning. Geen rode job is door een groene
afgeleide job gemaskeerd.

Deze tegenproef sluit de actuele verplichte CI-foutboom. Zij verklaart RTG nog
niet Deep Green: `npm run check` meldt 912 verlopen APPWERKT-bewijzen en
EXPERIENCEWERKT blijft eerlijk `NOT_TESTED` met 0/3360 bewezen voorwaarden.
Die twee kwalificatiedomeinen volgen als afzonderlijke verplichte metingen.

**Meetstand integrale tegenproef 5.** Openstaande unieke oorzaken: **0 in de
verplichte CI-foutboom**. Opgelost sinds vorige meting: **2**. Nieuwe
regressies: **0**. Eerder verborgen fouten ontdekt: **0**. Niet-uitgevoerde
verplichte controles: **2 kwalificatiedomeinen** (actuele APPWERKT- en
EXPERIENCEWERKT-bewijzen). Deep Green: **GEBLOKKEERD**.

#### APPWERKT-herstelronde — één beeldactie en semantische browsertabs

De volledige browsermeting op `e2144bfb5e` vond geen productdefect, maar hield
zeven onderdelen terecht op `NIET_GETEST`: LibraryOS, Pulse, Wonen, Decision
Room, Partner Network, Project Room en Web droegen naast de centrale Edge nog
een bedekte bronactie voor dezelfde beeldeditor. De bronactie blijft het
modulecontract voor Edge, maar heeft nu dezelfde toegankelijke identiteit en
wordt in de werkruimte niet als tweede zichtbare of focusbare knop
gepresenteerd. De bestaande Edge is de enige presentatie-eigenaar.

Gerichte APPWERKT-tegenproeven sloten daarop LibraryOS 4/4, Pulse 25/25,
Wonen 4/4, Decision Room 15/15, Partner Network 4/4 en Project Room 9/9.
Web bracht daarna een afzonderlijke, eerder verborgen semantische oorzaak aan
het licht: de tabsluitknop stond binnen een element met `role=button`. Tab
kiezen en tab sluiten zijn nu twee nevengeschikte echte knoppen. Web sloot
daarna 9/9 eigen acties en 22/22 gedeelde schilacties, zonder onaangeraakte,
onklikbare of onderschepte bediening.

De gerichte Browser-, beeldeditor- en muisregressies zijn groen; een eerste
samengestelde run telde 8/9 doordat de Design System-keuring terecht
`border-radius: inherit` weigerde. Na gebruik van het bestaande radiustoken
sloot ook die keuring groen. De volledige APPWERKT-registerherbouw en de
overige verlopen bewijsbronnen volgen uitsluitend op een schone commit; de
gerichte uitkomst wordt niet als vervanging daarvoor gepresenteerd.

**Meetstand APPWERKT-herstelronde.** Openstaande unieke oorzaken: **0 binnen
het pakket van zeven bedieningsgaten**. Opgelost sinds vorige meting: **2**.
Nieuwe regressies: **0 in de gerichte tegenproeven**. Eerder verborgen fouten
ontdekt: **1** (geneste tabbediening in Web). Niet-uitgevoerde verplichte
controles: **2 kwalificatiedomeinen** (integrale APPWERKT-herbouw inclusief de
overige bewijsbronnen, en EXPERIENCEWERKT). Deep Green: **GEBLOKKEERD**.

#### Proof-Bound Engineering fase 1 — Evidence-Aware Code Architect

Dit werkpakket bouwt geen Agent OS, register, releaseketen of nieuwe
bewijsbron. De bestaande Code Architect heeft één adviserende `preflight`-
projectie gekregen. Het vluchtige contract `rtg-proof-envelope-v1` bindt een
taak aan de exacte HEAD/base-commit, agent, toegestane bestanden, schermowners,
letterlijke runtimeverwijzingen, risicoklasse, gerichte en integrale toetsen,
bewijsimpact, kennisgaten, werkboom- en PR-conflicten en expliciete tijd-,
token- en CI-budgetten. Een afzonderlijke deterministische validator leidt
`VALID`, `INSUFFICIENT_CONTEXT` of `CONFLICT` af.

De projectie hergebruikt `SCHERMEIGENAAR.json`, de Code Architect-registers,
het bestaande evidence-plan, Git-worktrees en regressiehistorie. Zij schrijft
niets, voert geen shelltekst uit repositoryinhoud uit, promoveert geen bewijs
en kan niet pushen, mergen, locken of releasen. Een ontbrekende actuele
PR-snapshot, vuile werkboom, achterlopende basis of onbekende testrelatie houdt
de context onvoldoende. Bij een kennisgat blijven volledige CI en gerichte
APPWERKT-/EXPERIENCEWERKT-herkwalificatie verplicht.

Historische regressietoetsen dekken de vijf gedeelde oorzaken achter de eerdere
166 Design System-meldingen, de desktop-/mobiele schermlaag, de zeven recent
herstelde APPWERKT-gaten, een overlappende PR, een verouderde base-commit,
testversmalling bij onbekende afhankelijkheden en administratief groen ondanks
een conflict. Gedeelde runtime-, workflow-, container- en dependencybronnen
krijgen bovendien ten minste risicoklasse `high`. Samen met de bestaande Code
Architect-toetsen sluiten 18/18.

**Vergelijkbare nulmeting.** Op dezelfde lokale Node 26-werkboom gaf de oude
`context` voor `public/apps/browser.html` in 204 ms 4.338 bytes, maar geen
schermowner, gerichte test of conflictanalyse. De eerste volledige preflight
deed dit in 2.268 ms en 11.708 bytes; na begrenzing en compacte uitvoer in circa
2.053 ms en 9.768 bytes, met één owner, elf gerichte toetsen en elf gecontroleerde
werkbomen. Voor de gedeelde World-presentatie ging de preflight van de eerste
3.405 ms en 108.086 bytes naar circa 2.095 ms en 42.397 bytes, terwijl 261
geraakte schermowners en 83 gerichte of historische toetsen zichtbaar bleven.
De gerapporteerde tokens zijn uitsluitend een transparante bytes/4-proxy;
werkelijk modelverbruik en end-to-end kostenbesparing zijn nog niet bewezen.

De technische volledigheid is verbeterd, maar fase 1 is nog geen vrijgegeven
CI-poort. De schone commit `abd56ade374faa7f52ad000f6e3cffeeb2a682fa` is met
een actuele snapshot van alle acht open pull requests opnieuw beproefd. De
preflight voor `package.json` vond de werkelijke overlap met PR #709 en PR #702
en leidde deterministisch `CONFLICT` af. De preflight voor
`public/apps/browser.html` vond geen PR- of werkboomoverlap, maar bleef terecht
`INSUFFICIENT_CONTEXT`: `TOETSROUTES.json` ontbreekt en HTTP-/subprocesrelaties
zijn niet volledig in de bestaande statische impactgraaf waarneembaar. Deze
kennisgaten zijn niet als succes behandeld en houden integrale CI plus gerichte
APPWERKT-/EXPERIENCEWERKT-herkwalificatie verplicht.

**Volgende gecontroleerde stap.** De Proof Envelope wordt eerst uitsluitend
adviserend gebruikt op volgende Deep Green-werkpakketten. De volledige CI en
een echte vergelijking van taakduur en modelkosten blijven nodig voordat fase
1 als bewezen efficiëntieverbetering kan worden beoordeeld. Pas wanneer nul
verplichte tests worden gemist en de gemeten contextwinst de extra
preflightkosten rechtvaardigt, volgt een afzonderlijk voorstel voor fase 2,
Collision Guard. Die fase mag werkgebieden reserveren, maar begint niet in dit
werkpakket en wordt niet automatisch een blokkerende poort.

De eerste echte opvolgpreflight voor de integrale APPWERKT-herbouw voorkomt
meteen dubbel werk. Alle vijf voorgenomen bronnen (`scripts/appwerkt.js`,
`APPWERKT.json`, `APPWERKT-RAAKVLAK.json`, `BEVOEGD.json` en
`VOLTOOIPROEF.json`) zijn al als committed werkgebied aanwezig in werkboom
`rtg-open-prs-integration` op branch `codex/deep-green-round-4`. De preflight
leidt daarom `CONFLICT` af en selecteert 22 directe plus twee historische
toetsen, terwijl de integrale bewijscontroles verplicht blijven. De juiste
volgorde is de bestaande APPWERKT-eigenaar eerst inhoudelijk integreren of
afsluiten; deze Proof-werkboom maakt geen concurrerende wijziging.

**Meetstand Proof-Bound fase 1.** Openstaande unieke implementatieoorzaken:
**0 in de gerichte code- en validatietoetsen**. Opgelost: **de ontbrekende
verbinding tussen context, eigenaar, Git-conflict en bewijsplan**. Nieuwe
regressies: **0 in 18 gerichte toetsen**. Niet-uitgevoerde verplichte controles:
**volledige CI en een echte end-to-end kostenmeting op representatieve
ontwikkelingstaken**. Deep Green: **GEBLOKKEERD**.

#### APPWERKT actuele browsernulmeting — interne Web-paginaroute

De volledige browsercontrole en aansluitende registermeting zijn uitgevoerd
op schone broncommit `fc583728e7` met Node 26.12.1. De controle sloot met nul
productdefecten; de registermeting bezocht 114/114 apps en vond 1.991 unieke
eigen bedieningen. Daarvan zijn 1.990 werkelijk aangeraakt. Alleen `Verstuur`
op de dynamische Contact-pagina van App Web bleef terecht `NIET_GETEST`.

De gedeelde oorzaak is de ontbrekende declaratieve standidentiteit van de
interne sitepagina's. De meter ontdekte de verzendactie, maar kon na Home niet
bewijsbaar terugkeren via Contact en heropende daarom begrensd de ingang. De
sitepaginaknoppen publiceren nu hun bestaande route via `data-stand`; er is
geen uitzonderingslijst, geforceerde klik of administratief bewijs toegevoegd.
Een gerichte echte Chromium-regressie bootst Home -> Contact -> Verstuur na,
laat Home de actie eerst opnieuw verbergen en bewijst daarna dat de publieke
Contact-route wordt herhaald tot `Verstuur` werkelijk is aangeraakt. De
statische Browser-contracttoets is eveneens groen.

De overige zeven APPWERKT-dimensies blijven fail-closed: VOLTOOIPROEF,
LIEGRONDE en autorisatiebronnen zijn op deze bronstand nog verlopen. Deze
browserreparatie sluit dus uitsluitend het laatste actuele bedieningsgat. Een
nieuwe volledige browsermeting op de schone reparatiecommit is vereist voordat
114/114 bedienbaar wordt vastgelegd.

**Meetstand APPWERKT-browsernulmeting.** Openstaande unieke oorzaken: **1 in
de actuele browserbediening, technisch hersteld maar nog integraal te
hermeten**. Opgelost sinds de vorige meting: **0 reeds opnieuw samengestelde
registeroorzaken**. Nieuwe regressies: **0 in de gerichte contract- en
browserproef**. Eerder verborgen fouten ontdekt: **1** (ontbrekende
standidentiteit van interne Web-pagina's). Niet-uitgevoerde verplichte
controles: **volledige APPWERKT-browserhermeting, actuele samengestelde
bewijsbronnen en EXPERIENCEWERKT**. Deep Green: **GEBLOKKEERD**.

De vereiste volledige hermeting is daarna ononderbroken afgerond op schone
commit `d3a2cd8a66` met Node 26.12.1. Het actuele register bindt zich aan die
commit en meldt **114/114 bereikbaar, 114/114 bedienbaar, 1.980/1.980 unieke
bedieningen werkelijk aangeraakt, nul onklikbare bediening, nul restanten en
nul browserdefecten**. Het aantal gevonden knoppen verschilt van de eerdere
1.991 doordat de wegwerpwereld per run actuele dynamische inhoud opbouwt; de
bewijsgrens blijft de volledige noemer van de vastgelegde run en is daar
1.980/1.980.

**Afsluiting browserpakket.** Openstaande unieke oorzaken: **0 binnen
APPWERKT-bereikbaarheid en -bediening**. Opgelost sinds de nulmeting: **1**.
Nieuwe regressies: **0**. Eerder verborgen fouten ontdekt: **0 aanvullend**.
Niet-uitgevoerde verplichte controles: **de actuele VOLTOOIPROEF-, LIEGRONDE-
en autorisatiebronnen, APPWERKT-samenstelling over alle acht dimensies en
EXPERIENCEWERKT**. Deep Green: **GEBLOKKEERD**.

#### VOLTOOIPROEF actuele integrale herkwalificatie

De volledige bewijsproducerende VOLTOOIPROEF is ononderbroken uitgevoerd op
schone commit `734310b3b7` met Node 26.12.1. Alle **114/114 appscenario's**
sluiten. Het register bevat **342/342 gesloten taak-, persistentie- en
herstelbewijzen**, 114/114 gesloten menselijke antwoord- of schermstappen en
nul open bewijsstappen. De proef voerde echte nette herstarts, SIGKILL-
crashvensters, dubbele verzoeken, afgebroken verzoeken en opslagcontroles uit.

De expliciete bevoegdheidskruisproeven binnen deze functionele wereld sluiten
voor 107 apps; zeven contracten verklaren eerlijk dat dit instrument daar geen
vreemde actor heeft uitgevoerd. Zij worden niet afgeleid of als bevoegd groen
behandeld en blijven voor de afzonderlijke IDOR-, rol- en bevoegdheidsronde.

**Afsluiting VOLTOOIPROEF-pakket.** Openstaande unieke oorzaken: **0 binnen
voltooibaar, persistent, herstelbaar en menselijk**. Opgelost sinds de vorige
geldige bronmeting: **de volledige bewijsveroudering voor 114 appscenario's**.
Nieuwe regressies: **0 in 342 bewijsstappen**. Eerder verborgen fouten
ontdekt: **0**. Niet-uitgevoerde verplichte controles: **actuele LIEGRONDE,
volledige bevoegdheidsronde, APPWERKT-samenstelling en EXPERIENCEWERKT**. Deep
Green: **GEBLOKKEERD**.

#### LIEGRONDE actuele integrale herkwalificatie

De volledige LIEGRONDE is uitgevoerd op schone commit `acf193db3e` met Node
26.12.1. Alle **114/114 appcontracten** sluiten als `BEWEZEN`. De ronde toetst
de bestaande lege-, fout- en onbesliste antwoordpaden afzonderlijk van de
succesroute; een functioneel resultaat telt daardoor niet als waarheidsgetrouw
wanneer de interface uitvoering suggereert die de server niet bevestigde.

**Afsluiting waarheidsgetrouwheid.** Openstaande unieke oorzaken: **0 binnen
LIEGRONDE**. Opgelost sinds de vorige geldige bronmeting: **bewijsveroudering
voor 114 appcontracten**. Nieuwe regressies: **0**. Eerder verborgen fouten:
**0**. Niet-uitgevoerde verplichte controles: **volledige bevoegdheidsronde,
APPWERKT-samenstelling en EXPERIENCEWERKT**. Deep Green: **GEBLOKKEERD**.

#### BEVOEGD tussenmeting — gedeelde routebewijzen vervallen

De samengestelde bevoegdheidsronde op schone commit `3f4d8e88a2` bewijst
**110/114 apps**. Balans, Juridisch, Identiteit aantonen en RTFoundation
blijven `NIET_GETEST`; zij delen één bronoorzaak. De generieke `IDOR.json`- en
`ROLPROEF.json`-serverrondes zijn nog gemeten vóór elf relevante
serverwijzigingen, met `server/foutmelder.js` als eerste geraakt bestand. De
vier apps zijn daarom niet afzonderlijk gerepareerd en het oude bewijs is niet
opnieuw geldig verklaard.

**Meetstand bevoegdheid.** Openstaande unieke oorzaken: **1**. Opgelost sinds
vorige meting: **0**. Nieuwe regressies: **0**. Eerder verborgen fouten: **0**.
Niet-uitgevoerde verplichte controles: **actuele IDOR- en ROLPROEF-rondes,
daarna de nieuwe BEVOEGD- en APPWERKT-samenstelling**. Deep Green:
**GEBLOKKEERD**.

#### IDOR actuele integrale herkwalificatie

De volledige IDOR-proef is uitgevoerd op schone commit `378ed0251c` met Node
26.12.1. Het commitgebonden register onderzocht **2.627 routes** en meldt
**1.124 aantoonbaar gescheiden routes, nul doorbraken en nul gegevenslekken**.
Ook de afzonderlijke werkplek-, zaak-, werkruimte-, zware-pad-, passkey- en
realtime-streamproeven sluiten zonder doorbraak. De twee 409-antwoorden in de
wereldopbouw zijn verwachte domeinconflicten voor een reeds bestaand kringadres
en een dubbele reservering; zij hebben geen autorisatie- of isolatiebewijs als
geslaagd vervangen.

**Meetstand na IDOR.** Openstaande unieke oorzaken: **1 gedeelde
bevoegdheidsbron** (de rollenproef is nog vervallen). Opgelost sinds vorige
meting: **de IDOR-helft van de gedeelde bewijsveroudering**. Nieuwe regressies:
**0**. Eerder verborgen fouten ontdekt: **0**. Niet-uitgevoerde verplichte
controles: **actuele ROLPROEF, daarna BEVOEGD- en APPWERKT-samenstelling**. Deep
Green: **GEBLOKKEERD**.

#### ROLPROEF actuele integrale herkwalificatie

De volledige routegebonden rollenproef is uitgevoerd op schone commit
`94548d8f64` met Node 26.12.1. De inventaris vond **5.442 schrijfroutes**,
waarvan 4.606 een kruisbare rol hebben. **4.514 routes** zijn met 9.369
verkeerde-rolpogingen daadwerkelijk beproefd; 92 routes zijn expliciet als
niet kruisbaar geclassificeerd. Het resultaat bevat **nul open ACL-routes, nul
privacylekken, nul onbesliste uitkomsten, nul blijvende neveneffecten en nul
blinde rondes**. De 836 overige schrijfroutes zijn niet als groen afgeleid,
maar uitgesplitst naar handlerbewaking, objectpoorten, lichaamssleutels,
rem/cache-middleware en verzoekgebonden HMAC-contracten.

**Afsluiting gedeelde autorisatiebronnen.** Openstaande unieke oorzaken: **0
binnen IDOR en ROLPROEF**. Opgelost sinds vorige meting: **1 gedeelde
bewijsveroudering**. Nieuwe regressies: **0**. Eerder verborgen fouten ontdekt:
**0**. Niet-uitgevoerde verplichte controles: **nieuwe BEVOEGD-samenstelling en
daarna APPWERKT over alle acht dimensies**. Deep Green: **GEBLOKKEERD**.

#### BEVOEGD definitief samengesteld

De bevoegdheidsronde is op schone commit `2bee85c5af` opnieuw samengesteld uit
de actuele IDOR-, ROLPROEF- en VOLTOOIPROEF-registers. Geen bron is verlopen en
alle **114/114 appcontracten** hebben de status `BEWEZEN`. De negatieve 401- en
403-antwoorden in de uitvoer zijn de vereiste weigeringen voor vreemde,
anonieme of onvoldoende bevoegde contexten en zijn niet als functionele
successen behandeld.

**Afsluiting bevoegdheid.** Openstaande unieke oorzaken: **0 binnen de
appautorisatie**. Opgelost sinds vorige meting: **1 gedeelde bronoorzaak, met
vier daardoor gesloten apps**. Nieuwe regressies: **0**. Eerder verborgen
fouten ontdekt: **0**. Niet-uitgevoerde verplichte controles: **APPWERKT over
alle acht dimensies en EXPERIENCEWERKT**. Deep Green: **GEBLOKKEERD**.

#### APPWERKT 114/114 afgesloten

De bestaande bewijsgebonden samensteller heeft op schone commit `5c5f81258a`
de geldige browser-, VOLTOOIPROEF-, LIEGRONDE- en BEVOEGD-bronnen opnieuw per
app verbonden. Het resultaat is **114/114 `BEWEZEN`**, met voor ieder van de
acht bewijsgebieden afzonderlijk **114/114 `BEWEZEN`**. De aansluitende
`appwerkt:vers:controle` meldt **912 `GROF_VERS`-bewijzen, nul verlopen of
geraakte bewijzen en 114 geldige 8/8-rijen**. De browserstempel blijft bewust
gebonden aan de volledige 1.980/1.980-bedieningsronde op `d3a2cd8a66`; de
samensteller heeft die waarneming niet nagebootst of administratief vernieuwd.

**Afsluiting APPWERKT.** Openstaande unieke oorzaken: **0 binnen de acht
APPWERKT-dimensies**. Opgelost sinds de vorige integrale appmeting: **de laatste
bedieningsroute en de gedeelde autorisatieveroudering**. Nieuwe regressies:
**0**. Eerder verborgen fouten ontdekt: **0 aanvullend**. Niet-uitgevoerde
verplichte controles: **EXPERIENCEWERKT, operationele releasepoorten en twee
onafhankelijke integrale eindruns**. Deep Green: **GEBLOKKEERD**.

#### EXPERIENCEWERKT actuele nulmeting

Na APPWERKT 114/114 is het bestaande Experience-register opnieuw uit de
actuele inventaris afgeleid. De compiler is geldig en de noemer blijft volledig
op **114 logische apps en 316 fysieke schermen**. De bewijsstand is eerlijk nog
**0/114 apps, 0/316 schermen en 0/3.360 toepasselijke dimensiecontracten**.
Slechts één app-signature bestaat en is door de vernieuwde APPWERKT-noemer
geblokkeerd; 113 apps missen een signature. Tien schermsignatures zijn
gedeclareerd en 306 ontbreken. Alle acht releasekwalificatiepoorten staan op
`NOT_TESTED`.

**Meetstand Experience.** Openstaande unieke oorzaken: **drie gedeelde
contractgroepen**: ontbrekende app-signatures, ontbrekende schermsignatures en
ontbrekend commitgebonden Experience-bewijs. Opgelost sinds vorige meting:
**0 binnen Experience**. Nieuwe regressies: **0**. Eerder verborgen fouten
ontdekt: **de bestaande Juridisch-appsignature volgt de actuele
APPWERKT-interactienoemer niet meer volledig**. Niet-uitgevoerde verplichte
controles: **alle objectieve en menselijke Experience-proeven en de acht
releasekwalificatiepoorten**. Deep Green: **GEBLOKKEERD**.

#### Experience-appcontracten 114/114 gedeclareerd

Alle **114/114 logische apps** hebben nu een geldige Experience Signature. De
signatures verwijzen voor hun productdoel naar het bestaande appcontract en
voor hun volledige bedieningsnoemer naar het actuele APPWERKT-register. Daarmee
ontstaat geen tweede catalogus van productbeloften of knoppen. Identiteit,
compositie, beweging, dichtheid en menselijke taken blijven per app expliciet
gedeclareerd, met de vijf bestaande RTG-werelden en Heritage als gedeelde
presentatiebasis.

De Experience-engine-regressies sluiten **15/15** en de afgeleide
inventariscontrole bevestigt exact **114 apps en 316 schermen**. Dit pakket
declareert de vereiste kwaliteit; het levert bewust nog geen automatisch of
menselijk kwaliteitsbewijs.

**Afsluiting app-signatures.** Openstaande unieke oorzaken: **2 gedeelde
Experience-groepen**: 306 ontbrekende schermsignatures en het nog ontbrekende
commitgebonden bewijs. Opgelost sinds vorige meting: **114 appcontracten en de
verouderde Juridisch-interactienoemer**. Nieuwe regressies: **0**. Eerder
verborgen fouten ontdekt: **0 aanvullend**. Niet-uitgevoerde verplichte
controles: **schermcontracten, objectieve en menselijke Experience-proeven en
de acht releasekwalificatiepoorten**. Deep Green: **GEBLOKKEERD**.

#### Experience-schermcontracten 316/316 gedeclareerd

Alle **316/316 fysieke schermen** hebben nu een geldige Experience Signature.
De 306 ontbrekende contracten zijn toegevoegd op basis van het bestaande
SCHERMEIGENAAR-register, de actuele HTML-structuur, de wereldclassificatie en
waar beschikbaar de APPWERKT-interactienoemer. De tien bestaande handmatig
verdiepte schermsignatures zijn behouden. De actuele inventaris classificeert
20 technische redirects afzonderlijk; hun bestemmingen blijven eigenaar van
inhoud en bediening en de redirects behouden een expliciet terug/vooruit- en
luscontract.

De 316 signatures declareren samen **6.514 interactie-eisen** naast identiteit,
doel, compositie, beweging, herstel en menselijke taken. Dit vergroot en
formaliseert de bewijslast en is geen automatisch kwaliteitsbewijs. De
Experience-compiler blijft geldig, de contracttests sluiten **15/15** en de
afgeleide registercontrole bevestigt opnieuw exact 114 apps en 316 schermen.

**Afsluiting Experience-signatures.** Openstaande unieke oorzaken: **1
gedeelde Experience-groep: commitgebonden objectief en menselijk bewijs voor
de gedeclareerde noemer**. Opgelost sinds vorige meting: **306 ontbrekende
schermcontracten**. Nieuwe regressies: **0**. Eerder verborgen fouten ontdekt:
**0 aanvullend**. Niet-uitgevoerde verplichte controles: **de daadwerkelijke
Experience-proeven, inventarisvolledigheidsaudit en de acht
releasekwalificatiepoorten**. Deep Green: **GEBLOKKEERD**.

#### Inline-presentatiebron correct begrensd

De bestaande omzetter voor herhaalde inline-presentatie bleek
`style="..."`-voorbeeldtekst in CSS- en HTML-commentaar als echte
DOM-attributen te tellen. Daardoor rapporteerde de eerdere ronde zes
schijnverwijderingen in drie bestanden, terwijl geen element was gewijzigd. De
bronselectie sluit nu `<script>`, `<style>` en HTML-commentaar uit en heeft een
permanente tegenproef voor deze drie contexten.

Na de correctie zijn **53 werkelijke, herhaalde inline-attributen in drie
bestanden** opnieuw met berekende browserstijlen beproefd. Alleen twee identieke
presentatie-attributen in `public/apps/app.html` bleken cascadeveilig en zijn
naar één statische klasse geconsolideerd. De 41 attributen in Kantoren en tien
in Spelen zijn door de bestaande browserproef afgewezen en automatisch
hersteld; zij blijven zichtbaar als actieve migratieschuld en zijn niet
geforceerd. De actuele noemer is daardoor **51 attributen in twee bestanden**.

De omzetter- en bronregressies sluiten **27/27**, de Design
System-laadgraaf **82/82** en Heritage classificeert nog steeds **296 schermen
en 20 redirects** zonder ontbrekende wereld, stylesheet of vroege
overgangsobserver.

**Afsluiting inline-ronde.** Openstaande unieke oorzaken: **1 gedeelde
presentatieoorzaak: cascadeafhankelijke inline-stijlen in Kantoren en Spelen**.
Opgelost sinds vorige meting: **1 foutieve brondetectie en 2 aantoonbaar veilige
inline-attributen**. Nieuwe regressies: **0**. Eerder verborgen fouten ontdekt:
**6 eerder als verwijderd gerapporteerde commentaarvoorbeelden waren geen
DOM-attributen**. Niet-uitgevoerde verplichte controles: **gerichte browser- en
Experience-herkwalificatie op de uiteindelijke kandidaatbron**. Deep Green:
**GEBLOKKEERD**.

#### Experience-identiteit volledig uitvoeringsgebonden bewezen

De nieuwe signatureproducer is op schone commit `2f834642a3` met Node 26.12.1
uitgevoerd. De proef sloot **431/431 tests**: één volledige inventariscontrole
en **430 afzonderlijke, commit- en brongebonden contractwaarnemingen** voor
exact 114 apps en 316 schermen. De Experience-uitvoeringsprojectie is daarbij
hersteld: zij nam eerder alleen schermonderwerpen mee, waardoor werkelijk
uitgevoerde appbewijzen niet in dezelfde run konden worden geselecteerd.

De selectie heeft de status `PROVEN_IN_SCOPE`. Dit bewijst uitsluitend de
dimensie **identiteit / signature** voor de actuele inventaris. Het is geen
bewijs voor compositie, bediening, toegankelijkheid, vloeiendheid, menselijke
kwaliteit of vrijgave. De bewijsengine blijft terecht `INCOMPLETE`; lokale
artefacten krijgen buiten hun live procesreceipt geen herbruikbaar gezag.

**Afsluiting Experience-identiteit.** Openstaande unieke oorzaken: **objectieve
Experience-producenten voor de overige dimensies, menselijke beoordeling en de
acht releasekwalificatiepoorten**. Opgelost sinds vorige meting: **430 exacte
identity-contracten en de ontbrekende appprojectie**. Nieuwe regressies: **0**.
Eerder verborgen fouten ontdekt: **appbewijzen werden door de scherm-only
uitvoeringsprojectie weggelaten**. Niet-uitgevoerde verplichte controles:
**alle overige Experience-dimensies, operationele releasepoorten en twee
onafhankelijke integrale eindruns**. Deep Green: **GEBLOKKEERD**.

#### Statische inline-presentatie volledig uit de HTML-bron verwijderd

De gedeelde presentatieoorzaak uit de vorige ronde is zonder versoepeling van
de Design System-poort gesloten. In `Spelen` zijn **13** werkelijke statische
style-attributen verwijderd en in `Kantoren` **52**. Ook de twee eerder naar
een lokale klasse verplaatste rijen in `app.html` hebben nu één centrale
eigenaar. De gedeelde geometrie staat in de bestaande `public/ds`-architectuur
als component `presentatierol`; de drie legacyhosts laden uitsluitend die
centrale eigenaar en hebben geen nieuwe lokale stijlverantwoordelijkheid.

De toen gebruikte consolidatiescan meldde **0 automatisch samen te voegen
attributen over 0 bestanden**. Dat was geen volledige markupnoemer: unieke
presentatiewaarden en toestandsattributen werden bewust overgeslagen. De
volgende herstelronde heeft die meetfout expliciet gemaakt en de platformbrede
werkelijke noemer afzonderlijk vastgelegd.

De omzetting is in Chromium tegen de oude bronstand vergeleken. Spelen hield
op **306 DOM-elementen x 10 aangeraakte eigenschappen** nul berekend verschil;
Kantoren op **791 x 30** eveneens nul verschil. De twee app-rijen hielden exact
`display:flex`, `gap:9.6px` en dezelfde kindstructuur. De Design System-ratel
meldt daarna **nul schendingen** en **87 gemigreerde schermen**; tien al
gerealiseerde erfenisverbeteringen zijn in `ONTWERPNORM.json` alleen strakker
vastgelegd. De gerichte bron-, omzetter-, laadgraaf- en contractproeven sluiten
**139/139**, en de geraakte Experience-, app- en mutatieproeven **564/564**.

**Afsluiting statische inline-presentatie.** Openstaande unieke oorzaken:
**dynamische templatepresentatie en de nog ontbrekende objectieve/menselijke
Experience- en operationele vrijgavebewijzen**. Opgelost sinds vorige meting:
**65 statische markup-attributen, drie lokale presentatieowners en de
bestaande Design System-ratelovertreding in app.html**. Nieuwe regressies:
**0**. Eerder verborgen fouten ontdekt: **de eerste browsermeting zag een
eenmalig door de lokale stijlbundelaar toegevoegd head-element; na expliciete
warmup waren DOM en berekende stijlen reproduceerbaar gelijk**.
Niet-uitgevoerde verplichte controles: **de volledige Accessibility/Experience-
producer, menselijke Experience-beoordeling, operationele releasepoorten en
twee onafhankelijke integrale eindruns**. Deep Green: **GEBLOKKEERD**.

#### Inline-markupnoemer hersteld; ledenapp statisch schoon

De inline-consolidator rapporteert nu naast de automatisch samenvoegbare winst
ook de volledige werkelijke markupnoemer. De actuele platformscan vindt
**111 style-attributen over 37 HTML-bestanden**: 47 presentatie-attributen en
64 toestandsattributen. Daarvan zijn er 0 veilig automatisch te consolideren.
Deze 111 blijven actieve afbouwschuld; zij worden niet langer verborgen achter
de eerdere nul van de automatische kandidaatselectie.

De zes resterende werkelijke attributen in `public/apps/app.html` zijn wel
gericht gesloten. Vier vaste composities hebben de centrale
`presentatierol`-eigenaar gekregen. De Gezin-tab, haar meldingspunt en de
afhaal-QR gebruiken voortaan de bestaande `h-weg`-toestand via `classList`,
zodat tonen en verbergen geen inline presentatieschakelaar meer nodig hebben.
De gegenereerde appbundel, bouwstempel, websitewaarheid en echte appbeelden
worden vanuit de bron opnieuw opgebouwd; geen afgeleid bestand is handmatig
groen gemaakt.

De bestaande appbeeldproducer is daarbij bronafhankelijk gemaakt. Een scherm
wordt alleen hergebruikt wanneer route, bronvingerafdruk, beeldbestand en
beeldhash alle vier exact bij het eerdere bewijs horen; iedere afwijking sluit
fail-closed en maakt een nieuw echt screenshot. Twee opeenvolgende proeven op
dezelfde bron hergebruikten **3/3** ongewijzigde schermen en produceerden geen
nieuwe visuele diff. Daardoor vernieuwt een ledenappwijziging niet langer ook
de ongeraakte organisatie- en partnerschermen.

**Afsluiting markupnoemer.** Openstaande unieke oorzaken: **111 statische
markup-attributen in 37 overige HTML-bestanden, dynamische templatepresentatie,
ontbrekende Experience-bewijzen en operationele vrijgavepoorten**. Opgelost
sinds vorige meting: **de misleidende noemer, 6 ledenapp-attributen en 3 inline
toestandsschrijvers**. Nieuwe regressies: **0 in de gerichte proeven**. Eerder
verborgen fouten ontdekt: **111 werkelijke attributen werden niet door de
automatische-winsttelling gerapporteerd**. Niet-uitgevoerde verplichte
controles: **de volledige platformkwalificatie, menselijke Experience-
beoordeling, operationele releasepoorten en twee onafhankelijke eindruns**.
Deep Green: **GEBLOKKEERD**.

#### Personeelsmodulepresentatie geconsolideerd; statische noemer verder verlaagd

De vijftien conditionele module-tabs van de personeels-PDA begonnen allemaal
met een lokaal `style="display:none"`-attribuut en twaalf bronbestanden
schreven daarna rechtstreeks naar `style.display`. De bestaande centrale
`h-weg`-toestand is nu de enige presentatieowner: alle tabs beginnen met die
klasse en de bestaande modulelogica wisselt haar via `classList`. Er is geen
nieuwe component, controller of tweede toestandsmachine toegevoegd. De
servergestuurde modulelijst en alle bestaande modulevoorwaarden zijn behouden.

De werkelijke platformnoemer daalde daarmee van **111 naar 96** inline
markup-attributen en van **37 naar 36** HTML-bestanden. De verbeterde
afbouwmeter toont voortaan ook de twintig grootste werkelijke schuldbronnen,
ook wanneer geen attribuut automatisch samenvoegbaar is. Daardoor blijft de
resterende schuld zichtbaar in plaats van achter een nul voor automatische
kandidaten te verdwijnen.

De personeelscontracten en bronregressies sluiten **21/21**. De echte
Chromiumproef sluit **4/4** volledige PDA-scenario's, inclusief Team Room,
taalbediening, pauze, gastafhandeling en behoud van lokale concepten. De
Design System-controle meldt nul schendingen en 87 gemigreerde schermen;
Heritage blijft exact 296 schermen en 20 redirects classificeren en het
Experience-register blijft exact 114 apps en 316 schermen afleiden. De brede
statische controle bracht vijf reeds aanwezige coherentieafwijkingen tegelijk
in beeld; architectuurkaart, bewijsdocument, functielijst en taalbewijs zijn
daarom als een registergroep opnieuw uit hun bestaande bronnen opgebouwd. De
Code Architect-uitvoer gebruikt weer de geldende huisstijl zonder zijn
Proof-Envelope-contract te wijzigen.

**Afsluiting personeelsmodulepresentatie.** Openstaande unieke oorzaken:
**96 inline markup-attributen in 36 bestanden, dynamische
templatepresentatie, ontbrekende objectieve/menselijke Experience-bewijzen en
operationele vrijgavepoorten**. Opgelost sinds vorige meting: **15
toestandsattributen, 15 inline toestandsschrijvers en 5 registercoherentie-
afwijkingen**. Nieuwe regressies: **0 in de gerichte bron- en browserproeven**.
Eerder verborgen fouten ontdekt: **de schuldmeter rangschikte alleen
automatisch samenvoegbare kandidaten en toonde daardoor de grootste werkelijke
schuldbronnen niet**. Niet-uitgevoerde verplichte controles: **de volledige
platformkwalificatie, menselijke Experience-beoordeling, operationele
releasepoorten en twee onafhankelijke eindruns**. Deep Green:
**GEBLOKKEERD**.

#### Foundation Contacten gebruikt centrale presentatie; vaste markup schoon

De grootste resterende presentatieschuld zat in Foundation Contacten. Twaalf
vaste compositieregels voor het beschermde profiel, snaps, verhalen,
inkomende gesprekken en de snap-studio zijn verplaatst naar de bestaande
centrale `presentatierol`-component. De verborgen bestandsingang gebruikt de
bestaande `h-weg`-toestand. Het scherm laadt de centrale component rechtstreeks
en heeft vóór zijn gedragsbron geen vast inline style-attribuut meer. Dynamische
editorgegevens, waaronder de bewust gekozen penkleur, zijn niet als statische
vormgeving vermomd of administratief weggefilterd.

De platformnoemer daalde hierdoor van **96 naar 83** markup-attributen en van
**36 naar 35** HTML-bestanden; presentatie daalde van 47 naar 35 en toestand
van 49 naar 48. De Design System-contracten blijven streng: de nieuwe regels
gebruiken uitsluitend semantische kleurentokens, geen letterlijke kleurwaarden
of primitieve tokens.

De centrale Design System-, laadgraaf-, contract- en Vrienden-proeven sluiten
**114/114**. De echte Vrienden-browserproef bewijst daarnaast dat de volledige
contactenlijst, stream, verversing, chat, snap-studio en late bediening tot het
einde van het bestaande scriptblok bereikbaar blijven. Design System meldt
nul schendingen en 87 gemigreerde schermen; Heritage blijft exact 296 schermen
en 20 redirects classificeren.

**Afsluiting Foundation Contacten-presentatie.** Openstaande unieke oorzaken:
**83 inline markup-attributen in 35 bestanden, dynamische
templatepresentatie, ontbrekende objectieve/menselijke Experience-bewijzen en
operationele vrijgavepoorten**. Opgelost sinds vorige meting: **12 vaste
presentatie-attributen, 1 verborgen toestandsattribuut en 1 lokale
presentatiebron**. Nieuwe regressies: **0 in 114 gerichte proeven**. Eerder
verborgen fouten ontdekt: **geen aanvullende**. Niet-uitgevoerde verplichte
controles: **de volledige platformkwalificatie, menselijke
Experience-beoordeling, operationele releasepoorten en twee onafhankelijke
eindruns**. Deep Green: **GEBLOKKEERD**.

#### Office-documentstanden gebruiken één centrale presentatietoestand

De twaalf vaste zichtbaarheidsattributen voor Office-documenttypen,
werkbalken, presentatiebediening, gezinssamenwerking en Rahul-voorstellen zijn
vervangen door de bestaande centrale `h-weg`-toestand. De twee dynamische
opmaakbalken gebruiken daarnaast de bestaande `presentatierol`-component voor
hun flexcompositie. De gesplitste Office-bronnen blijven leidend; de bestaande
bundel is opnieuw uit die bronnen opgebouwd. Er is geen tweede
toestandscontroller of Office-variant toegevoegd.

De bestaande zichtbaarheidlezers voor Edge-capabilities, afdrukken,
tekstbediening en presenteren lezen voortaan de werkelijk berekende stijl. De
browserproef bracht daarbij één gedeelde contextfout aan het licht: het vaste
paneel voor zoeken en vervangen bleef na een documentwissel boven een nieuwe
presentatie liggen en onderschepte de knop. Een geslaagde documentwissel ruimt
nu alle documentgebonden Office-hulppanelen op. Daardoor blijft de inhoud van
het nieuwe document direct bedienbaar en hoeft geen test de klik te forceren.

De platformnoemer daalde van **83 naar 71** inline markup-attributen en van
**35 naar 34** HTML-bestanden; toestand daalde van 48 naar 36 en presentatie
bleef 35. De gerichte broncontracten sluiten **6/6** en de acht echte
Office-browserscenario's sluiten na het contextuele herstel **8/8**, inclusief
alle zes documentsoorten op mobiel en desktop, RTDocs, XLSX, formulieren,
schetsen, presentatie en afdruk. Design System meldt nul schendingen en 87
gemigreerde schermen; Heritage blijft exact 296 schermen en 20 redirects
classificeren en het Experience-register blijft exact 114 apps en 316 schermen
afleiden.

**Afsluiting Office-presentatietoestand.** Openstaande unieke oorzaken:
**71 inline markup-attributen in 34 bestanden, dynamische
templatepresentatie, ontbrekende objectieve/menselijke Experience-bewijzen en
operationele vrijgavepoorten**. Opgelost sinds vorige meting: **12
toestandsattributen, hun gekoppelde inline zichtbaarheidsschrijvers/-lezers en
1 documentgebonden overlaylek**. Nieuwe regressies: **0 na de gerichte
herstelproeven**. Eerder verborgen fouten ontdekt: **1 bestaand hulppaneel kon
bediening van een volgend Office-document onderscheppen**. Niet-uitgevoerde
verplichte controles: **de volledige platformkwalificatie, menselijke
Experience-beoordeling, operationele releasepoorten en twee onafhankelijke
eindruns**. Deep Green: **GEBLOKKEERD**.


#### Bestanden en Clips delen centrale presentatierollen

Bestanden gebruikt voor de twee voorwaardelijke overzichtskoppen, de
voorvertoning, versiegeschiedenis en herstelhandeling nu uitsluitend de
bestaande `h-weg`-toestand. Ook alle gekoppelde paneellogica wisselt dezelfde
klasse; de kaartbreedte komt uit de bestaande Daily Design System-rol. De
gesplitste Bestanden-bron blijft leidend en zijn bestaande bundel is opnieuw
gegenereerd.

De vijf vaste actie- en keuzerijen van Clips gebruiken de bestaande centrale
`presentatierol`-component. De studio, knipbediening, geluid, ondertitels en
reacties houden hun eigen inhoud en filmische Clip-identiteit; alleen de
herhaalde flexcompositie is geconsolideerd. Er is geen nieuwe mediacomponent,
studio of protocol toegevoegd.

De platformnoemer daalde van **71 naar 60** inline markup-attributen en van
**34 naar 32** HTML-bestanden; presentatie daalde van 35 naar 29 en toestand
van 36 naar 31. De vijftien gerichte bron-, Heritage- en protocolproeven sluiten
**15/15**. De echte Bestanden-browserproef sluit **1/1** volledige
upload-/deel-/versie-/herstelketen; de twee echte Clip-proeven sluiten **2/2**
voor opname, herhaalde deling, knippen, geluid, ondertitels en filteren. Design
System meldt nul schendingen en 87 gemigreerde schermen. Het
Experience-register blijft exact 114 apps en 316 schermen afleiden.

**Afsluiting Bestanden- en Clips-presentatie.** Openstaande unieke oorzaken:
**60 inline markup-attributen in 32 bestanden, dynamische
templatepresentatie, ontbrekende objectieve/menselijke Experience-bewijzen en
operationele vrijgavepoorten**. Opgelost sinds vorige meting: **6 Bestanden-
attributen, 5 Clip-attributen en de bijbehorende inline
zichtbaarheidsschrijvers**. Nieuwe regressies: **0 in 18 gerichte bron- en
browserproeven**. Eerder verborgen fouten ontdekt: **geen aanvullende**.
Niet-uitgevoerde verplichte controles: **de volledige platformkwalificatie,
menselijke Experience-beoordeling, operationele releasepoorten en twee
onafhankelijke eindruns**. Deep Green: **GEBLOKKEERD**.

#### Backoffice, Foundation Agenda en RTG iD delen centrale toestandsrollen

De live-indicator, tijdlijnpaginering en SOS-videolaag van Backoffice gebruiken
nu de bestaande `h-weg`-toestand plus centrale presentatierollen. De
Backoffice-bundel is opnieuw uit zijn bestaande gesplitste bronnen gebouwd.
Foundation Agenda gebruikt dezelfde toestand voor bevoegd nieuw maken,
schoolpunten en verwijderen; zijn notitieveld hergebruikt de bestaande
veldmaat. RTG iD gebruikt dezelfde toestand voor de koppelkaart, namens-keuze
en passkey-aanmaak. De identiteits- en autorisatiebeslissingen zelf zijn niet
verplaatst of verdubbeld.

De platformnoemer daalde van **60 naar 48** inline markup-attributen en van
**32 naar 29** HTML-bestanden; presentatie daalde van 29 naar 26 en toestand
van 31 naar 22. De gerichte bron-, architectuur- en laadgraafproeven sluiten
**94/94**. De echte Agenda-browserproef sluit **1/1**; de twee echte
Backoffice-scenario's sluiten **2/2**; de RTG iD-credential- en
idempotentiecontracten sluiten **7/7**. Design System meldt nul schendingen en
87 gemigreerde schermen. Het Experience-register blijft exact 114 apps en 316
schermen afleiden.

**Afsluiting gedeelde toestandsrollen.** Openstaande unieke oorzaken:
**48 inline markup-attributen in 29 bestanden, dynamische
templatepresentatie, ontbrekende objectieve/menselijke Experience-bewijzen en
operationele vrijgavepoorten**. Opgelost sinds vorige meting: **12
markup-attributen en hun gekoppelde zichtbaarheidslogica in drie
beveiligingsgevoelige schermen**. Nieuwe regressies: **0 in 104 gerichte bron-,
browser- en contractproeven**. Eerder verborgen fouten ontdekt: **geen
aanvullende**. Niet-uitgevoerde verplichte controles: **de volledige
platformkwalificatie, menselijke Experience-beoordeling, operationele
releasepoorten en twee onafhankelijke eindruns**. Deep Green:
**GEBLOKKEERD**.

#### Foundation School en Kassa sluiten hun vaste presentatie af

Foundation School gebruikt voor de toelichting, partnerdoorgang en
inloginstructie bestaande hulpklassen en de centrale presentatierol. Kassa
gebruikt dezelfde component voor vinklabels, keuzeopties en de schermlijst.
De inhoud, autorisatie en bedrijfslogica zijn ongewijzigd; alleen vaste
presentatie is uit de markup verwijderd.

De School-browserproef maakte daarbij een gedeelde bestaande fout zichtbaar:
Editorial V4 gaf iedere knop met een `!important`-regel opnieuw een zichtbare
flexpresentatie, ook wanneer de applicatie die knop met `hidden` en `h-weg`
had verborgen. De bestaande centrale knopselector sluit verborgen knoppen nu
uit. Foundation Agenda synchroniseert het native `hidden`-contract en de
bestaande hulpklasse, zodat zowel ondersteunende technologie als de visuele
laag dezelfde toestand lezen. Er is geen nieuwe zichtbaarheidstoestand of
stijllaag toegevoegd.

De platformnoemer daalde van **48 naar 42** inline markup-attributen en van
**29 naar 27** HTML-bestanden; presentatie daalde van 26 naar 20 en toestand
bleef 22. De vier gerichte broncontracten sluiten **4/4**. De echte
School-/Agenda-browserproef sluit **1/1** en de echte Kassa-herstelproef sluit
**1/1**. De volledige statische platformcontrole sluit zonder fouten, Design
System meldt nul schendingen en 87 gemigreerde schermen, en het
Experience-register blijft exact 114 apps en 316 schermen afleiden. De
gegenereerde architectuur-, bewijs-, bundel-, functie- en websiteafdrukken
zijn op dezelfde bronstand vernieuwd.

**Afsluiting School- en Kassa-presentatie.** Openstaande unieke oorzaken:
**42 inline markup-attributen in 27 bestanden, dynamische
templatepresentatie, ontbrekende objectieve/menselijke Experience-bewijzen en
operationele vrijgavepoorten**. Opgelost sinds vorige meting: **6 vaste
presentatie-attributen en 1 gedeelde verborgen-knopregressie**. Nieuwe
regressies: **0 in de gerichte bron- en browserproeven**. Eerder verborgen
fouten ontdekt: **1 centrale Editorial V4-selector maakte verborgen knoppen
zichtbaar**. Niet-uitgevoerde verplichte controles: **APPWERKT-herkwalificatie
na de bronwijzigingen, de volledige platformkwalificatie, menselijke
Experience-beoordeling, operationele releasepoorten en twee onafhankelijke
eindruns**. Deep Green: **GEBLOKKEERD**.

#### Vijf Heritage-werktuigen delen compositie zonder hun identiteit te delen

Foundation Overhoren, Gemeente, RTG Kantoor, Sitemaker en Websitestudio
gebruiken voor hun vaste accentkaart, bronnoot, invoerrijen, voortgang,
uploadstatus en actierijen nu de bestaande centrale `presentatierol`-component.
De pagina's behouden hun eigen wereld-, app- en werkstroomsignatuur; alleen de
herhaalde vaste compositie is geconsolideerd.

Bestanden gebruikt als Design System-scherm voortaan uitsluitend het native
`hidden`-contract uit de bestaande DS-reset. De vijf betrokken koppen,
voorvertoningen en herstelacties laden daardoor geen legacy-hulpblad meer.
De bronmodule en de gegenereerde bundel blijven gelijk. De browserproeven
brachten daarnaast een bestaande gedeelde isolatiefout aan het licht:
Editorial V4 legde zijn globale veld- en knopmaten over het Rahul-gesprek,
waardoor de verzendknop op telefoon 148 pixels breed werd en de werkruimte
74 pixels overstak. De bestaande Editorial-selector sluit de
Rahul-formulierbediening nu uit; Rahul blijft eigenaar van zijn systeemlaag.

De platformnoemer daalde van **42 naar 32** inline markup-attributen en van
**27 naar 22** HTML-bestanden; presentatie daalde van 20 naar 10 en toestand
bleef 22. De vijf gerichte broncontracten sluiten **5/5**. De browser- en
gedragsproeven sluiten **18/18** voor Overhoren, burger- en ambtenarenloketten,
Kantoor-AI, kantoorlogin, Bestanden en Rahul op drie schermformaten. De drie
Sitemaker-contextcontracten sluiten **3/3**. Design System meldt nul
schendingen en 87 gemigreerde schermen; het Experience-register blijft exact
114 apps en 316 schermen afleiden.

**Afsluiting vaste werktuigpresentatie.** Openstaande unieke oorzaken:
**32 inline markup-attributen in 22 bestanden, dynamische
templatepresentatie, ontbrekende objectieve/menselijke Experience-bewijzen en
operationele vrijgavepoorten**. Opgelost sinds vorige meting: **10 vaste
presentatie-attributen, 5 legacy-zichtbaarheidscontracten op een DS-scherm en
1 gedeelde Rahul-overloopoorzaak**. Nieuwe regressies: **0 na de geïsoleerde
herstelproeven**. Eerder verborgen fouten ontdekt: **1 globale
Editorial-selector overschreef de systeemlaag van Rahul op telefoon**.
Niet-uitgevoerde verplichte controles: **APPWERKT-herkwalificatie na de
bronwijzigingen, de volledige platformkwalificatie, menselijke
Experience-beoordeling, operationele releasepoorten en twee onafhankelijke
eindruns**. Deep Green: **GEBLOKKEERD**.

#### Vaste presentatie uit de resterende markup verwijderd

De laatste tien vaste presentatie-attributen van Leverancier, Podium, Pay,
Media, Zaal, Living Lab, Handel en drie Foundation-schermen gebruiken nu de
bestaande centrale `presentatierol`-component. De app-eigen inhoud en
filmische signatuur blijven intact; alleen herhaalde vaste compositie is uit
de markup gehaald. De platformmeter telt daardoor **22 inline
markup-attributen in 15 bestanden: 0 presentatie en 22 toestand**.

De gerichte bron- en browserreeks sloot 25 van 26 scenario's direct. De
overgebleven Zaal-keten legde een gedeelde semantische Edge-fout bloot:
`innerText` nam de visuele `text-transform` over en veranderde de toegankelijke
actie `Bewaren` in `BEWAREN`. De bestaande Adaptive Edge gebruikt nu eerst de
ongewijzigde `textContent`; de volledige Zaal-keten sluit daarna **1/1**. De
vaste presentatierolproef sluit **6/6**, Design System meldt nul schendingen en
87 gemigreerde schermen.

**Afsluiting vaste inline-presentatie.** Openstaande unieke oorzaken: **22
toestandsattributen in 15 bestanden, dynamische templatepresentatie,
ontbrekende objectieve/menselijke Experience-bewijzen en operationele
vrijgavepoorten**. Opgelost sinds vorige meting: **10 vaste
presentatie-attributen en 1 gedeelde semantische Edge-labeloorzaak**. Nieuwe
regressies: **0 na de gerichte bron- en browserproeven**. Eerder verborgen
fouten ontdekt: **1 CSS-transformatie wijzigde de toegankelijke naam van een
gekopieerde Edge-actie**. Niet-uitgevoerde verplichte controles:
**APPWERKT-herkwalificatie na de bronwijzigingen, de volledige
platformkwalificatie, menselijke Experience-beoordeling, operationele
releasepoorten en twee onafhankelijke eindruns**. Deep Green:
**GEBLOKKEERD**.

#### Alle vaste zichtbaarheid gebruikt één semantisch toestandscontract

De laatste 22 inline markup-attributen zijn verwijderd. Vijftien schermen
gebruiken nu native `hidden`; legacyhosts krijgen via de bestaande centrale
`presentatierol` uitsluitend een cascadegrendel en DS-schermen blijven hun
eigen reset gebruiken. Notities, Leverancier, Scanner, drie overheidsbalies,
Podium, Galerij, Handel, Vertaler en vijf Foundation-schermen schrijven geen
`style.display` meer voor deze toestanden. De zichtbare layout blijft van de
app-eigen componenten.

De broncontractproef sluit **7/7** en controleert alle betrokken
begintoestanden en gedragsbronnen. De gerichte browserreeks sluit **15/15**
voor Galerij, Handel, mediarechten, Notities, overheidsgrenzen, Geldschool,
Foundation-deuren, Scanner en Vertaler. De platformmeter telt nu **0 inline
markup-attributen over 0 bestanden**. Design System meldt nul schendingen en
87 gemigreerde schermen.

**Afsluiting markup-toestand.** Openstaande unieke oorzaken: **dynamische
templatepresentatie, ontbrekende objectieve/menselijke Experience-bewijzen en
operationele vrijgavepoorten**. Opgelost sinds vorige meting: **22
toestandsattributen en de bijbehorende lokale `style.display`-schrijvers**.
Nieuwe regressies: **0 in de gerichte bron- en browserproeven**. Eerder
verborgen fouten ontdekt: **geen aanvullende**. Niet-uitgevoerde verplichte
controles: **APPWERKT-herkwalificatie na de bronwijzigingen, de volledige
platformkwalificatie, menselijke Experience-beoordeling, operationele
releasepoorten en twee onafhankelijke eindruns**. Deep Green:
**GEBLOKKEERD**.

#### Gedeelde bediening produceert geen inline presentatie meer

De gedeelde Samen-laag, Workspace-console, paspoortscan, SchoolBel en
themaschakelaar bouwen hun dynamische DOM zonder `style`-attributen of lokale
`style.display`-schrijvers. Samen en Workspace hergebruiken bestaande
presentatieklassen. De paspoortscan en SchoolBel hebben hun vorm uit de
runtime-JavaScript verplaatst naar twee begrensde componenten onder
`public/ds/`; hun bestaande gedrag, routes en bevoegdheidsgrenzen zijn niet
gewijzigd.

De gedeelde broncontractproef sluit **8/8**. De gerichte school-, paspoort-,
CSP- en browserreeks sluit **38/38**. De CSP-proef bevestigt daarbij dat geen
eigen werk wordt geblokkeerd. Design System meldt nul schendingen en 87
gemigreerde schermen. De gegenereerde Samen- en Workspace-bundels zijn uit
dezelfde bron opnieuw opgebouwd.

**Afsluiting gedeelde dynamische markup.** Openstaande unieke oorzaken:
**runtime-stijlinjectie in overige gedeelde legacyhulpen, dynamische
app-templatepresentatie, ontbrekende objectieve/menselijke
Experience-bewijzen en operationele vrijgavepoorten**. Opgelost sinds vorige
meting: **12 gedeelde template-stijlattributen, 5 lokale
zichtbaarheidsschrijvers en 2 runtime-componentstijlen**. Nieuwe regressies:
**0 in de gerichte bron-, beveiligings- en browserproeven**. Eerder verborgen
fouten ontdekt: **geen aanvullende**. Niet-uitgevoerde verplichte controles:
**APPWERKT-herkwalificatie na de bronwijzigingen, de volledige
platformkwalificatie, menselijke Experience-beoordeling, operationele
releasepoorten en twee onafhankelijke eindruns**. Deep Green:
**GEBLOKKEERD**.

#### Pinherstel en Schermrust delen centrale systeemvensters

Pinherstel en Schermrust zetten geen volledige overlayvorm meer via
`style.cssText`. Hun bestaande herstel-, API-, timer- en rustlogica bouwt nu
uitsluitend semantische DOM; twee begrensde componenten onder `public/ds/`
bezitten de presentatie. De negen rustschermen en de appwerktafel laden die
componenten expliciet, zodat er geen tweede runtime-stijlregister ontstaat.

De gedeelde broncontractproef sluit **9/9**. De echte pinherstelketen sluit
**2/2**: zowel de eenmalige herstellink als de ingang vanuit het pinvenster
zetten aantoonbaar een nieuwe pin. De nieuwe Schermrust-browserproef sluit
**1/1**, controleert het modale venster, het minimale raakvlak van 44 pixels,
de afwezigheid van inline presentatie en de terugkoppeling na afronden. Design
System meldt nul schendingen en 87 gemigreerde schermen.

**Afsluiting herstel- en rustpresentatie.** Openstaande unieke oorzaken:
**runtime-stijlinjectie in overige gedeelde legacyhulpen, dynamische
app-templatepresentatie, ontbrekende objectieve/menselijke
Experience-bewijzen en operationele vrijgavepoorten**. Opgelost sinds vorige
meting: **2 volledige runtime-stijlconstructies en 12 lokale
presentatieschrijvers**. Nieuwe regressies: **0 in de gerichte bron- en
browserproeven**. Eerder verborgen fouten ontdekt: **geen aanvullende**.
Niet-uitgevoerde verplichte controles: **APPWERKT-herkwalificatie na de
bronwijzigingen, de volledige platformkwalificatie, menselijke
Experience-beoordeling, operationele releasepoorten en twee onafhankelijke
eindruns**. Deep Green: **GEBLOKKEERD**.

#### Meelezen en lokale ondertiteling delen één presentatiecontract

Meelezen en de lokale ondertitelbediening bouwen hun live baan voortaan zonder
`style.cssText`. De bestaande tekstveiligheid, grens van zestig regels,
menselijke/machinale herkomstmarkering en lokale modelroute blijven
ongewijzigd. Twaalf gespreks- en werkpagina's laden één centrale component
onder `public/ds/`; de functie blijft zonder AI bruikbaar via handmatig
meetypen.

De functionele tekst- en spraakproeven sluiten **21/21**, inclusief
tekstinjectie, naamveiligheid, begrenzing, modeluitval en de echte route van
geluid naar tekst zonder opslag. De ServiceBel-browserketen sluit **3/3**.
Design System meldt nul schendingen en 87 gemigreerde schermen.

**Afsluiting Meelezen-presentatie.** Openstaande unieke oorzaken:
**runtime-stijlinjectie in overige gedeelde legacyhulpen, dynamische
app-templatepresentatie, ontbrekende objectieve/menselijke
Experience-bewijzen en operationele vrijgavepoorten**. Opgelost sinds vorige
meting: **1 gedeelde toegankelijkheidscomponent over 12 hosts en 11 lokale
presentatieschrijvers**. Nieuwe regressies: **0 in de gerichte functionele en
browserproeven**. Eerder verborgen fouten ontdekt: **geen aanvullende**.
Niet-uitgevoerde verplichte controles: **APPWERKT-herkwalificatie na de
bronwijzigingen, de volledige platformkwalificatie, menselijke
Experience-beoordeling, operationele releasepoorten en twee onafhankelijke
eindruns**. Deep Green: **GEBLOKKEERD**.

#### Verbinding heeft één presentatie-eigenaar op alle zeven hosts

De gedeelde offline-, fout-, satelliet- en Zaakdooslaag bevat geen tweede
inline presentatiepad meer. Backoffice, Spelen, Leverancier, de
appwerktafel, Boardroom, Personeel en Werkplek laden nu expliciet de bestaande
centrale componenten voor meldingen en verbinding. De transportlogica,
retryregels, veilige Zaakdoosnavigatie en app-eigen meldingprioriteit zijn
ongewijzigd.

De bron- en gedragsproeven sluiten **18/18**, zowel met als zonder een
statische DS-marker. De echte browserproef sluit **1/1** en controleert
offline/herstel, 100% en 200% tekst, mobiel en breed scherm, minimaal 44
pixels raakvlak, satellietbediening, Zaakdoosstatus en bestaande
appmeldingen. Design System meldt nul schendingen en 87 gemigreerde schermen.

**Afsluiting Verbinding-presentatie.** Openstaande unieke oorzaken:
**runtime-stijlinjectie in overige gedeelde legacyhulpen, dynamische
app-templatepresentatie, ontbrekende objectieve/menselijke
Experience-bewijzen en operationele vrijgavepoorten**. Opgelost sinds vorige
meting: **4 gedeelde inline presentatiepaden over 7 hosts**. Nieuwe
regressies: **0 in de gerichte bron-, gedrags- en browserproeven**. Eerder
verborgen fouten ontdekt: **geen aanvullende**. Niet-uitgevoerde verplichte
controles: **APPWERKT-herkwalificatie na de bronwijzigingen, de volledige
platformkwalificatie, menselijke Experience-beoordeling, operationele
releasepoorten en twee onafhankelijke eindruns**. Deep Green:
**GEBLOKKEERD**.

#### Invisible Arrival hergebruikt het centrale locatievenster

De automatische naderingsvraag injecteert geen eigen stijlblad meer. De enige
host, Invisible Arrival, laadt al het volledige Design System; de bestaande
`ds-plek`- en knopcomponenten bezitten daarom voortaan ook deze presentatie.
De Arrival Pass, GPS-toestemming, actor- en passbinding, focusherstel en
serverroutes zijn ongewijzigd.

De locatie- en intrekkingsreeks sluit **38/38**, inclusief late responses,
actorwissel, pagehide, herhaalde rondes en een ingetrokken toestemming. De
twee echte browserreeksen sluiten **8/8**: de wens-aanvraag-passketen, nul
GPS-data in de puls, geen puls bij een andere zaak, foutpresentatie, mobiel,
desktop en RTL zijn aantoonbaar behouden.

**Afsluiting Arrival-presentatie.** Openstaande unieke oorzaken:
**runtime-stijlinjectie in overige gedeelde legacyhulpen, dynamische
app-templatepresentatie, ontbrekende objectieve/menselijke
Experience-bewijzen en operationele vrijgavepoorten**. Opgelost sinds vorige
meting: **1 volledig runtime-stijlblad op 1 TravelOS-route**. Nieuwe
regressies: **0 in de gerichte lifecycle-, privacy- en browserproeven**.
Eerder verborgen fouten ontdekt: **geen aanvullende**. Niet-uitgevoerde
verplichte controles: **APPWERKT-herkwalificatie na de bronwijzigingen, de
volledige platformkwalificatie, menselijke Experience-beoordeling,
operationele releasepoorten en twee onafhankelijke eindruns**. Deep Green:
**GEBLOKKEERD**.

#### Levende codes scheiden codec en presentatie

De gedeelde DynCode-toner schrijft geen vaste uitlijning, voortgangsgeometrie
of canvasvorm meer in de DOM. De appwerktafel en Foundation Vrienden laden één
begrensd component onder `public/ds/`; de bestaande HMAC-code, serverroutes,
rotatie, verval en verificatie blijven eigenaar van het gedrag.

De bron-, cryptografie- en presentatieproeven sluiten **20/20**. De echte
contactcode-browserketen sluit **4/4** en bewijst onder meer dat code en
aftelring werkelijk worden getekend, geen inline presentatie dragen en dat de
vaste pin na een bewuste uitschakeling server-side onvindbaar is. De Design
System-meting daalt van 85 naar **84 scripts met stijlinjectie** en van 172
naar **171 injectieplekken**, zonder schendingen.

**Afsluiting DynCode-presentatie.** Openstaande unieke oorzaken:
**84 scripts met resterende runtime-stijlinjectie, dynamische
app-templatepresentatie, ontbrekende objectieve/menselijke
Experience-bewijzen en operationele vrijgavepoorten**. Opgelost sinds vorige
meting: **3 vaste presentatieschrijvers op 2 hosts en 1 gedeelde
stijlinjectie-eigenaar**. Nieuwe regressies: **0 in de gerichte
cryptografie-, presentatie- en browserproeven**. Eerder verborgen fouten
ontdekt: **geen aanvullende**. Niet-uitgevoerde verplichte controles:
**APPWERKT-herkwalificatie na de bronwijzigingen, de volledige
platformkwalificatie, menselijke Experience-beoordeling, operationele
releasepoorten en twee onafhankelijke eindruns**. Deep Green:
**GEBLOKKEERD**.

#### De hoofdapp heeft geen verborgen licht/donker-eigenaar meer

De laatste host van de inmiddels verwijderde gedeelde thema-eigenaar gebruikt voortaan voor de zichtbare
driekeuze, de korte weergavetegel, Spotlight en Rahul dezelfde bestaande
`RTGOSThema`-controller. De drie bestaande keuzes Champagne, Donker en
Bordeaux en hun opslagcontract blijven behouden. Onbekende themawaarden
worden geweigerd. De oude afzonderlijke sleutel, verborgen knop,
MutationObserver en het volledige runtime-geinjecteerde stijlblad zijn uit de
bron verwijderd. Dit is een consolidatie van bestaand gedrag; de centrale
vier-materialenlaag en de resterende ROS-hosts blijven afzonderlijk zichtbaar
in de verdere migratielijst.

De bron-, thema- en Design System-contracten sluiten **51/51**. De echte
ledenbrowserketen sluit **1/1** en bewijst sessieherstel, beide richtingen van
de korte licht/donkerhandeling, opslag, het toegepaste wortelattribuut en het
weigeren van een ongeldige waarde. Het centrale DS-manifest bevat weer alle
begrensde componenten precies eenmaal. Design System meldt nul schendingen en
87 gemigreerde schermen. De actuele meter daalt van 84 naar **83 scripts met
stijlinjectie** en van 171 naar **170 injectieplekken**.

**Afsluiting oude hoofdapp-thema-eigenaar.** Openstaande unieke oorzaken:
**83 scripts met resterende runtime-stijlinjectie, resterende thema-eigenaren
op nog niet gemigreerde hosts, dynamische app-templatepresentatie, ontbrekende
objectieve/menselijke Experience-bewijzen en operationele vrijgavepoorten**.
Opgelost sinds vorige meting: **1 parallelle twee-standencontroller, 1
runtime-stijlblad en 3 dode verborgen-knopverbindingen**. Nieuwe regressies:
**0 in de gerichte bron-, Design System- en browserproeven**. Eerder verborgen
fouten ontdekt: **het centrale DS-manifest miste zes reeds begrensde
componenten; de contractproef heeft dit hersteld zonder laadwegen te
verbreden**. Niet-uitgevoerde verplichte controles:
**APPWERKT-herkwalificatie na de bronwijzigingen, de volledige
platformkwalificatie, menselijke Experience-beoordeling, operationele
releasepoorten en twee onafhankelijke eindruns**. Deep Green:
**GEBLOKKEERD**.

### Integrale bronwaarheid en uitvoeringscontract — 10 november 2026

Dit is geen tweede plan of register. Het integreert de opdracht voor Deep
Green, Proof-Bound Engineering, SENTINEL, inline-codebeheersing en de
Zaakdozen in dit bestaande afbouwprogramma. De volgorde is bewust streng:
eerst de actuele bron en bestaande voorzieningen kwalificeren, daarna alleen
de ontbrekende verbindingen bouwen. Een adviserende engineeringverbetering of
Mirage-pilot mag de releasekandidaat niet opnieuw laten bewegen zolang zij
geen bestaande releaseblokkade sluit.

#### Vastgelegde bronstand

`origin/main` op `290144d641` is met een mergecommit opgenomen in de
afbouwbranch. Daarmee zitten ook de audit-herstelketen, journaalmigratie,
productie-ankercontroles en de GitHub Pages-koppeling in dezelfde bron als de
recente Experience- en Design System-consolidatie. De vier conflicten waren
uitsluitend afgeleide registers (`ARCHITECTUUR.md`, `BEWIJS.md`,
`FUNCTIES.md` en `EXPERIENCEWERKT.json`); zij zijn opnieuw gegenereerd uit de
samengevoegde bron en niet handmatig groen gekozen. De gerichte
audit-/anker-/migratiereeks sluit **46/46** en de statische bronkeuring is
groen. De mergecommit is `c3948344cb`.

De open pull requests zijn #702 en de dependency-updates #703-#709. PR #702
heeft op zijn eigen oude head groene CI, maar is conflicterend met de actuele
main. Zijn enige patch die niet patch-equivalent in deze branch zit, verkort
een commentaar in `zakelijk-voorzijde.js` en vernieuwt het afgeleide
`BEWIJS.md`; hij bevat geen ontbrekend productgedrag. De Experience-
architectuur, signatures, coveragecontracten en fail-closed motor uit die
werklijn zijn al in deze afbouwbranch aanwezig. Daarom wordt de verouderde PR
niet blind gemerged. De dependency-PR's worden pas afzonderlijk gepromoveerd
na hun eigen compatibiliteits- en supply-chaincontrole.

#### Actuele kwalificatiestatus

| Gebied | Classificatie | Actuele bronwaarheid en volgende sluitvoorwaarde |
|---|---|---|
| APPWERKT | GEIMPLEMENTEERD MAAR NIET VOLLEDIG BEWEZEN | Het register bevat 114/114 op alle acht dimensies, maar zijn browserstempel hoort bij `d3a2cd8a66`. De huidige bron is `c3948344cb`; alle 912 app-dimensies blijven daarom te herkwalificeren na de volgende kandidaatbevriezing. |
| EXPERIENCEWERKT | OPENSTAAND | 114 appcontracten en 316 schermcontracten bestaan, maar de uitvoeringsstatus is eerlijk **0/114 apps, 0/316 schermen en 0/3360 voorwaarden**. Ontbrekende objectieve en menselijke uitvoering telt niet als groen. |
| Design System | GEIMPLEMENTEERD MAAR NIET VOLLEDIG BEWEZEN | De keuring meldt nul schendingen en 87 gemigreerde schermen. De aangescherpte ratel verwijdert drie verdwenen runtime-stijleigenaren uit de toegestane erfenis. Er blijven 83 scripts met runtime-stijlinjectie en 170 injectieplekken; die worden per gedeelde oorzaak afgebouwd, niet via een massale herschrijving. |
| Inline veiligheid | GEIMPLEMENTEERD MAAR NIET VOLLEDIG BEWEZEN | De centrale bronkeuring bewijst nul inline HTML-eventhandlers. `innerHTML`, dynamische templates en noodzakelijke runtimepresentatie worden niet op naam verboden maar per bron, escaping, Trusted Types/CSP-grens en eigenaar beoordeeld. |
| Proof-Bound Engineering fase 1 | BEWEZEN AFGEROND ALS ADVIESLAAG | Code Architect, Evidence Control Plane, Proof Envelope en Proof Delta hergebruiken de bestaande registers. **60/60** contract-, conflict-, negatieve en fail-closed toetsen zijn groen op de actuele bron. De laag blijft adviserend totdat een echte A/B-meting netto tijd-, token- en CI-winst bewijst zonder gemiste verplichte toets. |
| Collision Guard | GEIMPLEMENTEERD MAAR NIET VOLLEDIG BEWEZEN | De Proof Envelope vindt actuele PR- en worktree-overlap en leidt `CONFLICT` af. Tijdelijke werkreserveringen en promotie naar een blokkerende poort blijven open; permanente locks of een tweede Agent OS zijn verboden. |
| Causal CI | OPENSTAAND ALS VERBETERING | Bestaande CI, nulmetingen en foutboomclassificatie leveren de bron. Alleen de ontbrekende automatische oorzaak-/eigenaarkoppeling mag worden toegevoegd nadat de releasekritieke afbouw is gesloten. |
| RTG Motor en SENTINEL | BEWEZEN AFGEROND BINNEN DE LOKALE PROEF | De bestaande zero-dependency Rust-motor is gebouwd. **99/99** Rust-tests en de echte SENTINEL-procesgrensproef zijn groen. Verzoeksmuggling, doorgestuurde headers, betaalherhaling, upload/webshellpatronen, versleutelde snapshots, auditmanipulatie, isolatie en fail-closed herstel zijn geraakt. Productie-inrichting en incidentrepetitie blijven operationele poorten. |
| Upload- en webshellbescherming | BEWEZEN IN DE RUST-KERN, OPERATIE OPEN | De bestaande `ontsmetter` weigert PHP-in-afbeeldingen, dubbele extensies, PE-bestanden, EICAR, typevervalsing en verdachte inhoud. Uploadpaden en productieopslag moeten nog in staging aantonen dat uitvoerbaarheid werkelijk uitstaat. |
| Node-runtime en supply chain | BEWEZEN ALS BRONCONTRACT, OPERATIE OPEN | `.nvmrc` en de huidige proeven gebruiken Node 26; deze afbouwrun gebruikt Node 26.12.1. Er komt geen Node 24-migratie. SBOM, lockfile, dependency-audit en releasebewijs bestaan; patchpromotie blijft een afzonderlijke gekwalificeerde wijziging. |
| Zaakdozen | GEIMPLEMENTEERD MAAR NIET VOLLEDIG BEWEZEN | Apparaatsleutels, scope, intrekking, ondertekende updates, mTLS-proeven en afzonderlijke zaakbinding bestaan. Productieachtige multi-worker-, update-, rollback- en intrekkingsproeven op de kandidaat blijven open. |
| RTG Mirage | OPENSTAAND, NIET RELEASEKRITIEK | Er is geen volledige geïsoleerde deception-laag aangetroffen. Een latere kleine pilot mag uitsluitend synthetische data en niet-werkende credentials gebruiken. Mirage vervangt geen toegangsbeveiliging en wordt niet vóór de kernkwalificatie in productie opgenomen. |
| Definitieve release | GEBLOKKEERD | Er is nog geen vaste kandidaat met actuele APPWERKT-, EXPERIENCEWERKT-, menselijke, staging-, load-, back-up-, rollback- en incidentbewijzen, gevolgd door twee onafhankelijke volledige runs. |

#### Definitieve uitvoeringsvolgorde

1. Houd `origin/main`, open PR's en de afbouwbranch inhoudelijk coherent; neem
   alleen niet-dubbele, actuele wijzigingen op.
2. Sluit gedeelde Design System-, inline-template- en eigenaarschapsoorzaken en
   verwijder de vervangen erfenis uit de ratel.
3. Herhaal gerichte security-, financiële, autorisatie-, Zaakdoos- en
   runtimeproeven zodra hun bronnen veranderen.
4. Bevries één schone kandidaat wanneer de bekende technische oorzaken dicht
   zijn.
5. Bouw APPWERKT op die kandidaat opnieuw op; historisch groen bewijs is geen
   kandidaatbewijs.
6. Voer EXPERIENCEWERKT objectief uit voor 114 apps, 316 schermen en 3360
   voorwaarden en laat de menselijke taakpakketten door de eigenaar en de
   agent samen beoordelen.
7. Sluit staging, externe diensten, load, bestaande data, back-up, rollback,
   monitoring en incidentrespons.
8. Voer twee onafhankelijk opgebouwde volledige kwalificatieruns uit op exact
   dezelfde kandidaat.

**Meetstand integrale inventarisatie.** Openstaande unieke hoofdoorzaken:
**resterende actieve presentatie-erfenis, ontbrekende actuele APPWERKT-
herkwalificatie, 3360 niet-uitgevoerde Experience-voorwaarden en de
operationele vrijgavepoorten**. Opgelost sinds de vorige meetstand: **actuele
main-synchronisatie, volledige lokale bouw van de Rust-motor en de ontbrekende
SENTINEL-procesgrensproef**. Nieuwe regressies: **0 in 46 audit-/hersteltoetsen,
60 Proof-Bound-toetsen, 99 Rust-toetsen en 1 SENTINEL-eindproef**. Eerder
verborgen fouten ontdekt: **geen productfout; drie eerste Rust-failures bleken
uitsluitend de loopbackbeperking van de sandbox en sloten groen in de toegestane
testomgeving**. Niet-uitgevoerde verplichte controles: **actuele volledige
APPWERKT, 3360 Experience-voorwaarden inclusief menselijke proeven,
productieachtige Zaakdoos- en loadproeven, staging/herstel/rollback en twee
onafhankelijke eindruns**. Deep Green: **GEBLOKKEERD**.

#### Afgesloten gedeelde oorzaak: plaatsdienstpresentatie

De toestemmingskaart voor aanwezigheid tijdens een lopende dienst maakt niet
langer tijdens runtime een eigen stijlblad. De bestaande toestemming-, plaats-,
sessie- en servercontracten zijn ongewijzigd. Alleen de presentatie is naar de
bestaande centrale eigenaar verplaatst als
`public/ds/componenten/plaatsdienst.css`; de hoofdapp laadt dit begrensde
componentblad via zijn bestaande Design System-laadzone. Het component gebruikt
uitsluitend semantische tokens, behoudt de mobiele safe area en geeft beide
keuzes minimaal 44 bij 44 pixels bedieningsruimte. Focus start op de primaire
keuze en de bestaande focusherstel- en Escape-contracten blijven bestaan.

Gerichte kwalificatie op Node **26.12.1** sluit **5/5** servercontracttests en
**1/1** echte mobiele browserketen. De browser bewijst daarnaast dat geen
runtime-stijl voor dit component ontstaat, beide acties groot genoeg zijn en de
mens nog steeds vóór plaatswaarneming toestemming geeft. De taalroute is na de
bronwijziging inhoudelijk opnieuw uitgevoerd (**27/27**) en het websitebeeld is
opnieuw tegen de actuele appbron gecontroleerd. De volledige statische
bronkeuring sluit daarna groen. Design System meldt nul schendingen en 87
gemigreerde schermen. De actuele presentatiemeter daalt van 83 naar **82 scripts
met stijlinjectie** en van 170 naar **169 injectieplekken**; de verdwenen owner
is uit `ONTWERPNORM.json` verwijderd en kan daardoor niet ongemerkt terugkomen.

**Afsluiting plaatsdienstpresentatie.** Openstaande unieke oorzaken:
**82 scripts met resterende runtime-stijlinjectie, actieve legacybladen en
schermstijlblokken, ontbrekende actuele APPWERKT-herkwalificatie, 3360
niet-uitgevoerde Experience-voorwaarden en operationele vrijgavepoorten**.
Opgelost sinds vorige meting: **1 runtime-stijlowner en 1 injectieplek**. Nieuwe
regressies: **0 in de gerichte server-, browser-, taal-, websitebeeld-, Design
System- en statische proeven**. Eerder verborgen fouten ontdekt: **de lokale
standaardshell wees nog naar Node 24.18.0; het mislukte bewijs is niet
overgenomen en alle definitieve proeven zijn onder de voorgeschreven Node
26.12.1 herhaald**. Niet-uitgevoerde verplichte controles: **actuele volledige
APPWERKT, EXPERIENCEWERKT inclusief menselijke proeven, platformbrede
gedragssuite, staging/load/herstel/rollback en twee onafhankelijke eindruns**.
Deep Green: **GEBLOKKEERD**.

#### Afgesloten gedeelde oorzaak: eigenaarszetelpresentatie

De Boardroom-eigenaarszetel bouwt niet langer een eigen runtime-stijlblad. De
bestaande eigenaarspoort, Boardroom-API's, betaalprovideracties, talenregie,
Rahul-voorstellen en storingslog blijven ongewijzigd. Hun presentatie woont nu
in `public/ds/componenten/eigenaarszetel.css`, geladen via de bestaande
componentzone van de Boardroom en het centrale Design System-manifest.

De generieke elementbouwer accepteert geen ongebruikte `html`-eigenschap meer;
alle gebruikerszichtbare tekst blijft via `textContent` lopen. De statusstip en
de AI-actierij gebruiken centrale klassen in plaats van `element.style` en een
inline `style`-attribuut. De statusbetekenis blijft ook in tekst en bediening
zichtbaar. Alle interactieve zetelacties hebben centraal minimaal 44 bij 48
pixels bedieningsruimte en een zichtbare focusstaat.

Gerichte kwalificatie op Node **26.12.1** sluit **116/116** Design System-,
laadgraaf-, token- en contracttests en **2/2** echte Boardroombrowserketens. De
eigenaarproef bewijst een echte eigenaarssessie, het ontbreken van runtime- en
inline presentatie in de zetel, toegankelijke actieafmetingen en de intacte
koppeling naar het kostenbord. De niet-eigenaargrens blijft door de bestaande
server- en schermcontracten bewaakt. Design System meldt nul schendingen en 87
gemigreerde schermen. De actuele presentatiemeter daalt van 82 naar **81 scripts
met stijlinjectie** en van 169 naar **168 injectieplekken**; de verdwenen owner
is uit de ratel verwijderd.

**Afsluiting eigenaarszetelpresentatie.** Openstaande unieke oorzaken:
**81 scripts met resterende runtime-stijllading of -injectie, actieve
legacybladen en schermstijlblokken, ontbrekende actuele APPWERKT-
herkwalificatie, 3360 niet-uitgevoerde Experience-voorwaarden en operationele
vrijgavepoorten**. Opgelost sinds vorige meting: **1 runtime-stijlowner, 1
injectieplek, 1 ongebruikte generieke HTML-sink en 2 inline presentatiepaden**.
Nieuwe regressies: **0 in de gerichte Design System- en Boardroomproeven**.
Eerder verborgen fouten ontdekt: **geen**. Niet-uitgevoerde verplichte
controles: **actuele volledige APPWERKT, EXPERIENCEWERKT inclusief menselijke
proeven, platformbrede gedragssuite, staging/load/herstel/rollback en twee
onafhankelijke eindruns**. Deep Green: **GEBLOKKEERD**.

#### Afgesloten gedeelde oorzaak: Onderzoekslabpresentatie

De professionele laag van het Onderzoekslab maakt niet langer tijdens runtime
een eigen stijlblad voor KPI's, projectfasen en statusmeldingen. De bestaande
projectketen, kennisbank, onderzoekscoach, gegevensroutes en
autorisatiecontracten blijven ongewijzigd. Hun presentatie woont nu in
`public/ds/componenten/onderzoekslab.css`, met `ds-onderzoekslab` als begrensde
owner en uitsluitend semantische Design System-tokens.

De statusmelding houdt haar `role=status`, staat boven de mobiele safe area en
schakelt haar overgang uit bij reduced motion. De KPI-band en fase-indicatoren
behouden hun betekenis en bestaande DOM-contracten; `lab-pro.js` bevat alleen
nog gedrag. Gerichte kwalificatie op Node **26.12.1** sluit **129/129** Design
System-, laadgraaf-, token- en contracttests, **1/1** echte mobiele
Onderzoekslabbrowserketen en **8/8** bestaande Lab-domein- en
autorisatieproeven. De volledige statische huiskeuring sluit groen nadat de
bestaande architectuur-, bewijs- en functielijstafdrukken opnieuw uit de
actuele bron zijn opgebouwd.

Design System meldt nul schendingen en 87 gemigreerde schermen. De actuele
presentatiemeter daalt van 81 naar **80 scripts met stijlinjectie** en van 168
naar **167 injectieplekken**; de verdwenen owner is uit `ONTWERPNORM.json`
verwijderd en kan daardoor niet ongemerkt terugkomen.

**Afsluiting Onderzoekslabpresentatie.** Openstaande unieke oorzaken: **80
scripts met resterende runtime-stijllading of -injectie, actieve legacybladen
en schermstijlblokken, ontbrekende actuele APPWERKT-herkwalificatie, 3360
niet-uitgevoerde Experience-voorwaarden en operationele vrijgavepoorten**.
Opgelost sinds vorige meting: **1 runtime-stijlowner en 1 injectieplek**.
Nieuwe regressies: **0 in de gerichte Design System-, browser-, Lab- en
statische proeven**. Eerder verborgen fouten ontdekt: **geen productfout; de
eerste statische run kon de routekaart uitsluitend door de lokale
sandboxbeperking niet op loopback bouwen en is daarna in de toegestane
testomgeving volledig groen herhaald**. Niet-uitgevoerde verplichte controles:
**actuele volledige APPWERKT, EXPERIENCEWERKT inclusief menselijke proeven,
platformbrede gedragssuite, staging/load/herstel/rollback en twee onafhankelijke
eindruns**. Deep Green: **GEBLOKKEERD**.

#### Afgesloten gedeelde oorzaak: Living Lab-observatoriumpresentatie

Het Living Lab-observatorium maakt niet langer bij iedere tekening een eigen
runtime-stijlblad. Het bestaande serveroordeel, de zes seinen, storingslogica,
privacygrenzen en kantoortoegang blijven ongewijzigd. Alleen de presentatie is
verplaatst naar `public/ds/componenten/livinglab-observatorium.css`, met
`ds-livinglab-observatorium` als begrensde owner en uitsluitend semantische
Design System-tokens.

De bestaande volledige Living Lab-browserproef bewijst nu aanvullend dat het
bord zijn serverseinen en serverstand toont, het centrale raster werkelijk
gebruikt en geen `obsStijl` meer injecteert. Gerichte kwalificatie op Node
**26.12.1** sluit **21/21** observatorium-, route-, negatieve autorisatie- en
waarheidsproeven en **2/2** volledige Living Lab-browserketens. De Design
System-contractcontrole en de volledige statische huiskeuring sluiten groen.

Design System meldt nul schendingen en 87 gemigreerde schermen. De actuele
presentatiemeter daalt van 80 naar **79 scripts met stijlinjectie** en van 167
naar **166 injectieplekken**; de verdwenen owner is uit `ONTWERPNORM.json`
verwijderd en kan daardoor niet ongemerkt terugkomen.

**Afsluiting Living Lab-observatoriumpresentatie.** Openstaande unieke
oorzaken: **79 scripts met resterende runtime-stijllading of -injectie, actieve
legacybladen en schermstijlblokken, ontbrekende actuele APPWERKT-
herkwalificatie, 3360 niet-uitgevoerde Experience-voorwaarden en operationele
vrijgavepoorten**. Opgelost sinds vorige meting: **1 runtime-stijlowner en 1
injectieplek**. Nieuwe regressies: **0 in de gerichte Design System-,
observatorium-, autorisatie-, browser- en statische proeven**. Eerder verborgen
fouten ontdekt: **geen**. Niet-uitgevoerde verplichte controles: **actuele
volledige APPWERKT, EXPERIENCEWERKT inclusief menselijke proeven,
platformbrede gedragssuite, staging/load/herstel/rollback en twee onafhankelijke
eindruns**. Deep Green: **GEBLOKKEERD**.

#### Afgesloten gedeelde oorzaak: Magnaat-trainingsgrenspresentatie

De afgeschermde Magnaat-trainingskopie gebruikt op iedere host voortaan de al
bestaande centrale `ds-magnaatproef`-component. De tweede legacy-presentatie in
`magnaat-sandbox.js` is verwijderd. De hoofdapp laadt het begrensde
componentblad via haar bestaande Design System-componentzone; volledige
Design System-hosts krijgen dezelfde component via `rtg-ds.css`.

De beveiligingsgrens is ongewijzigd: API-verkeer, XHR, echte browseropslag,
camera, microfoon, locatie, realtimekanalen, serviceworkers en externe
navigatie blijven in de trainingskopie geblokkeerd. Gerichte kwalificatie op
Node **26.12.1** sluit **17/17** sandbox-, opslag-, netwerk-, apparaat- en
Design System-contractproeven en **6/6** echte Chauffeur-browserproeven. De
browser bewijst dat het keurmerk zichtbaar blijft, de centrale owner draagt,
geen runtime-stijl injecteert en geen mobiliteits-API raakt.

Omdat de hoofdappbron veranderde, zijn ook de taal- en websitebewijzen
inhoudelijk vernieuwd: **27/27** taalproeven sluiten groen en het werkelijke
gebruikersscherm plus zijn herkomstafdruk zijn opnieuw opgebouwd. De volledige
statische huiskeuring sluit daarna groen. Design System meldt nul schendingen
en 87 gemigreerde schermen. De actuele presentatiemeter daalt van 79 naar **78
scripts met stijlinjectie** en van 166 naar **165 injectieplekken**; de
verdwenen owner is uit `ONTWERPNORM.json` verwijderd.

**Afsluiting Magnaat-trainingsgrenspresentatie.** Openstaande unieke oorzaken:
**78 scripts met resterende runtime-stijllading of -injectie, actieve
legacybladen en schermstijlblokken, ontbrekende actuele APPWERKT-
herkwalificatie, 3360 niet-uitgevoerde Experience-voorwaarden en operationele
vrijgavepoorten**. Opgelost sinds vorige meting: **1 runtime-stijlowner en 1
injectieplek**. Nieuwe regressies: **0 in de gerichte sandbox-, Design System-,
browser-, taal-, websitewaarheids- en statische proeven**. Eerder verborgen
fouten ontdekt: **de bestaande centrale Magnaat-component was op de hoofdapp
niet geladen; dat laadpad is nu expliciet en door de echte host bewezen**.
Niet-uitgevoerde verplichte controles: **actuele volledige APPWERKT,
EXPERIENCEWERKT inclusief menselijke proeven, platformbrede gedragssuite,
staging/load/herstel/rollback en twee onafhankelijke eindruns**. Deep Green:
**GEBLOKKEERD**.

#### Afgesloten gedeelde oorzaak: dynamische ondertitelpresentatie

De gedeelde ondertitelband voegt niet langer tijdens runtime een stylesheet aan
het document toe. De vijf bestaande mediahosts laden nu expliciet uitsluitend
`public/ds/componenten/ondertitelband.css`; hun al aanwezige Design
System-tokens blijven de kleur-, ruimte- en typografiewaarden leveren. Daardoor
worden legacyhosts niet ten onrechte als volledig gemigreerde Design
System-schermen aangemerkt.

De cuevolgorde, tijdsprongen, opruiming na het einde, tekstveilige DOM-opbouw en
de bestaande mediafuncties blijven ongewijzigd. Gerichte kwalificatie op Node
**26.12.1** sluit **85/85** component-, laadgraaf- en architectuurproeven en
**5/5** echte browserketens voor ondertiteling, Clips, Media, Salon en mobiele
schermbreedte. De volledige statische huiskeuring sluit daarna groen.

Design System meldt nul schendingen en 87 gemigreerde schermen. De actuele
presentatiemeter daalt van 78 naar **77 scripts met stijlinjectie** en van 165
naar **164 injectieplekken**; de verdwenen owner is uit `ONTWERPNORM.json`
verwijderd en kan daardoor niet ongemerkt terugkomen.

**Afsluiting dynamische ondertitelpresentatie.** Openstaande unieke oorzaken:
**77 scripts met resterende runtime-stijllading of -injectie, actieve
legacybladen en schermstijlblokken, ontbrekende actuele APPWERKT-
herkwalificatie, 3360 niet-uitgevoerde Experience-voorwaarden en operationele
vrijgavepoorten**. Opgelost sinds vorige meting: **1 runtime-stijlowner en 1
injectieplek op 5 hosts**. Nieuwe regressies: **0 in de gerichte component-,
laadgraaf-, browser- en statische proeven**. Eerder verborgen fouten ontdekt:
**een statische verwijzing naar het volledige Design System zou vijf
legacyhosts onterecht als volledig gemigreerd classificeren; de bestaande
architectuurpoort heeft dit geblokkeerd en de laadscope is versmald tot het
componentcontract**. Niet-uitgevoerde verplichte controles: **actuele volledige
APPWERKT, EXPERIENCEWERKT inclusief menselijke proeven, platformbrede
gedragssuite, staging/load/herstel/rollback en twee onafhankelijke eindruns**.
Deep Green: **GEBLOKKEERD**.

#### Afgesloten gedeelde oorzaak: dynamische FocusUI-presentatie

FocusUI behoudt zijn bestaande toestand, leergeschiedenis, kaartbediening en
privacygrens, maar laadt niet langer tijdens runtime het volledige Design
System. De vier werkelijke hosts laden nu expliciet uitsluitend
`public/ds/componenten/focus.css`; hun bestaande tokenbladen blijven de
centrale waarden leveren. Hiermee blijft de migratiegrens van deze legacyhosts
eerlijk en is presentatie niet langer een bijwerking van gedragscode.

Gerichte kwalificatie op Node **26.12.1** sluit **84/84** FocusUI-, laadgraaf-
en architectuurproeven en **7/7** browserproeven voor de toegankelijke
kaarttoestand en de echte leverancierflows. De browser bewijst toetsenbord,
44-pixelbediening, reduced motion, vergrote tekst, dynamische inhoud,
domein-`hidden` en behoud van invoer. De vernieuwde taalproef sluit **27/27**,
de twee geraakte websitebeelden zijn uit de echte appbron opgebouwd en de
volledige statische huiskeuring sluit groen.

Design System meldt nul schendingen en 87 gemigreerde schermen. De actuele
presentatiemeter daalt van 77 naar **76 scripts met stijlinjectie** en van 164
naar **163 injectieplekken**; de verdwenen owner is uit `ONTWERPNORM.json`
verwijderd.

**Afsluiting dynamische FocusUI-presentatie.** Openstaande unieke oorzaken:
**76 scripts met resterende runtime-stijllading of -injectie, actieve
legacybladen en schermstijlblokken, ontbrekende actuele APPWERKT-
herkwalificatie, 3360 niet-uitgevoerde Experience-voorwaarden en operationele
vrijgavepoorten**. Opgelost sinds vorige meting: **1 runtime-stijlowner en 1
injectieplek op 4 hosts**. Nieuwe regressies: **0 in de gerichte FocusUI-,
laadgraaf-, browser-, taal-, websitewaarheids- en statische proeven**. Eerder
verborgen fouten ontdekt: **geen productfout; bronwijzigingen maakten de taal-
en websiteafdruk terecht ongeldig en beide zijn inhoudelijk vernieuwd**.
Niet-uitgevoerde verplichte controles: **actuele volledige APPWERKT,
EXPERIENCEWERKT inclusief menselijke proeven, platformbrede gedragssuite,
staging/load/herstel/rollback en twee onafhankelijke eindruns**. Deep Green:
**GEBLOKKEERD**.

### Scope freeze en classificatie resterende presentatiebronnen — 10 november 2026

Deze ronde bevriest de productscope op commit
`f44074bf7f6c43f2e177d55a0c1c15e8e109b48f`. Er is geen productcode,
architectuurgrens of kwaliteitsnorm gewijzigd. De bestaande Proof
Envelope-preflight is adviserend uitgevoerd. Hij meldt uitsluitend een
historische overlap op `AFBOUWPROGRAMMA.md` met de schone werkboom
`codex/proof-bound-phase1`; die branch bevat geen unieke patch ten opzichte van
de huidige integratiestand. De PR-snapshot bleef `UNKNOWN`, omdat geen actuele,
commitgebonden GitHub-snapshot aan de lokale preflight was meegegeven.

De teller **76 scripts / 163 injectieplekken** is een bronratel en geen telling
van 163 actieve DOM-injecties. `scripts/ontwerpsysteem.js` telt ook statische
`.css`-verwijzingen, service-worker-precache en de losse bronstukken van een
browserbundel. Daarom zijn alle 76 bestanden opnieuw beoordeeld op hun
werkelijke laadpad, DS-grens, bundelrol en bestaande regressiebewijs. De
volledige laadgraaf bevat op deze commit **nul bewezen en nul mogelijke
presentatie-injecties op DS-schermen**. `public/ds/contract.json` bevat geen
overgangsuitzonderingen en `ONTWERPNORM.json` blijft ongewijzigd fail-closed
ratelen.

#### RELEASEBLOKKEREND — 0 scripts / 0 plekken

Geen van de 76 resterende bronnen schendt op deze bronstand een verplichte
Design System-poort, lekt aantoonbaar legacy-presentatie in een DS-scherm of
veroorzaakt in de uitgevoerde proeven een gebruikersregressie. Dit oordeel
geldt alleen voor de presentatiebronclassificatie; het sluit APPWERKT,
EXPERIENCEWERKT of de operationele vrijgavepoorten niet.

#### VEILIG EN TOEGESTAAN — 60 scripts / 140 getelde plekken

De volgende twee service workers vertegenwoordigen samen **70** getelde
plekken. Het zijn statische precacheverwijzingen; een service worker heeft geen
document-DOM en injecteert deze bladen niet in een scherm:

* `public/apps/foundation/sw.js`
* `public/sw.js`

De overige **58** bronnen vertegenwoordigen **70** getelde plekken. Zij laden
een centraal, statisch of aantoonbaar door de DS-grens bewaakt blad, of zijn
losse bouwbronnen van zo'n byte-identieke browserbundel:

* `public/apps/foundation/palet.js`
* `public/apps/foundation/schil-os.js`
* `public/apps/foundation/sessie.js`
* `public/apps/foundation/sessie/sessie-00b.js`
* `public/apps/foundation/sessie/sessie-02.js`
* `public/apps/foundation/sessie/sessie-03.js`
* `public/apps/leverancier.js`
* `public/apps/leverancier/leverancier-78.js`
* `public/shared/appmenu.js`
* `public/shared/appmenu/appmenu-02.js`
* `public/shared/bediening.js`
* `public/shared/bediening/bediening-01.js`
* `public/shared/borden.js`
* `public/shared/borden/borden-01.js`
* `public/shared/collegachat.js`
* `public/shared/deelmenu.js`
* `public/shared/deelmenu/deelmenu-02.js`
* `public/shared/deur.js`
* `public/shared/edge/conceptwerk.js`
* `public/shared/gebaar.js`
* `public/shared/gebaar/gebaar-01.js`
* `public/shared/i18n.js`
* `public/shared/i18n/i18n-01.js`
* `public/shared/inlogkleur.js`
* `public/shared/ios.js`
* `public/shared/ios/ios-01.js`
* `public/shared/kaart.js`
* `public/shared/kantoorgesprek.js`
* `public/shared/kostenbeeld.js`
* `public/shared/levendekleur.js`
* `public/shared/levendekleur/levendekleur-02.js`
* `public/shared/ondernemerpoort.js`
* `public/shared/overdracht.js`
* `public/shared/plek.js`
* `public/shared/poortgesprek.js`
* `public/shared/rahul-mond.js`
* `public/shared/rahulpoort.js`
* `public/shared/rahulpoort/rahulpoort-01.js`
* `public/shared/randen.js`
* `public/shared/randen/01-laden.js`
* `public/shared/rtg-adaptive-edge-loader.js`
* `public/shared/rtg-edge-2-loader.js`
* `public/shared/rtg-edge-2-loader/01.js`
* `public/shared/scanknop.js`
* `public/shared/sneltoets.js`
* `public/shared/social-intelligence.js`
* `public/shared/split.js`
* `public/shared/spraak.js`
* `public/shared/sprong.js`
* `public/shared/sprong/sprong-02.js`
* `public/shared/teamcall.js`
* `public/shared/teamcall/teamcall-01.js`
* `public/shared/toegang.js`
* `public/shared/uitvoer.js`
* `public/shared/uitvoer/uitvoer-02.js`
* `public/shared/uurwerk.js`
* `public/shared/zaakcommand.js`
* `public/shared/zaakcommand/zaakcommand-01.js`

De berekende documentbestemmingen in Leverancier en Split en de dynamische
Edge-loader zijn niet als stijlpad genegeerd: hun bestaande negatieve
architectuurproeven controleren expliciet dat zij geen runtime-stijl maken,
dat de centrale DS-component wordt geladen en dat de Edge-assets eenmaal via
de bestaande gereedbarriere starten.

#### NIET-RELEASEKRITIEKE TECHNISCHE SCHULD — 16 scripts / 23 plekken

Deze bronnen bevatten nog een echte, lokaal begrensde runtime-`style` voor een
legacyoverlay, legacyfallback of ingebed Command-werkblad. De huidige
architectuurpoort staat dit buiten DS-schermen toe en de bronratel voorkomt
groei. Er is geen bestaand verplicht releasecontract gevonden dat voor deze
legacyhosts nul runtimepresentatie eist. Daarom worden zij niet blind in deze
release verwijderd, maar blijven zij zichtbaar als technische schuld:

* `public/apps/app-main.js`
* `public/apps/app-main/app-main-55.js`
* `public/apps/foundation/gezin-rt.js`
* `public/apps/foundation/gezin-rt/gezin-rt-03.js`
* `public/shared/basis.js`
* `public/shared/basis/basis-01.js`
* `public/shared/basis/basis-01ba.js`
* `public/shared/command/bladhaak.js`
* `public/shared/klok.js`
* `public/shared/klok/klok-01.js`
* `public/shared/klok3d.js`
* `public/shared/klok3d/klok3d-01.js`
* `public/shared/rahul-tab/style-base.js`
* `public/shared/rahul-tab/style-base/01-tab-kop.js`
* `public/shared/rahul-tab/style-twin.js`
* `public/shared/volscherm.js`

De losse deelbestanden in deze lijst zijn geen tweede browserimplementatie:
`scripts/bundel.js` bouwt ze byte-identiek samen tot de genoemde runtimeowner.
De bundelcontrole sluit groen. Verwijdering blijft pas verantwoord wanneer de
betrokken legacyhost en zijn gebruikersgedrag afzonderlijk zijn gemigreerd en
bewezen; de scope freeze verbiedt die niet-kritieke verbouwing nu.

#### ONBEKEND — 0 scripts / 0 plekken

De statische analyser meldt nog berekende navigatie- en bronadressen in enkele
grote owners, maar de relevante stijlvragen zijn door bestaande specifieke
contracttests gesloten. Er blijft daarom geen presentatiebron zonder
classificatie over. Nieuwe of gewijzigde laadpaden vervallen opnieuw naar
onbekend door de bestaande fail-closed laadgraaf.

#### Bewijs en vrijgavegevolg

Gerichte kwalificatie op Node **26.12.1** sluit **105/105** laadgraaf-, DS-,
wereldwerkruimte- en randenproeven plus **45/45** Edge-, Leverancier-, Split-,
Basis- en presentatieproeven. De bundels zijn byte-identiek. De Design
System-contractcontrole sluit met **nul schendingen** en meldt **87**
gemigreerde schermen. De eerste statische huiskeuring liep binnen de sandbox
tegen een verboden lokale loopbackbinding aan; exact dezelfde keuring buiten
die omgevingsbeperking sluit volledig groen. De vijf daarbij eerst gemelde
publieke-routevermeldingen waren afgeleide meldingen van de ontbrekende
routekaart en geen bronafwijkingen.

**Classificatieronde.** Releaseblokkerende bronoorzaken: **0 binnen de 76
geclassificeerde presentatiebronnen**. Bewezen afgesloten sinds vorige ronde:
**1 classificatieblokkade; alle 76 bronnen hebben nu een onderbouwde status**.
Nieuwe regressies: **0 in 150 gerichte tests, de volledige statische
huiskeuring en de Design System- en bundelcontroles**. Eerder verborgen fouten:
**0; de lokale loopbackfout was infrastructuurgebonden en verdween zonder
bronwijziging in de toegestane omgeving**. Nog niet uitgevoerde verplichte
controles: **actuele
volledige CI en commitgebonden GitHub-status, APPWERKT-herkwalificatie,
EXPERIENCEWERKT inclusief menselijke proeven, security/finance/load,
staging/back-up/herstel/rollback/incidentrespons en twee onafhankelijke
eindruns**. APPWERKT: **0/114 actueel geldig; 912 historische bewijzen zijn
verlopen**. EXPERIENCEWERKT: **0/316 schermen en 0/3360 voorwaarden actueel
gekwalificeerd**. Actuele broncommit vóór deze registerwijziging:
`f44074bf7f6c43f2e177d55a0c1c15e8e109b48f`. Eerstvolgende blokkade:
**één definitieve bronstand samenstellen en de volledige verplichte CI-status
op die commit vastleggen**. Deep Green: **GEBLOKKEERD**.

### Definitieve bronstand en open PR-afhankelijkheden — 10 november 2026

Na een verse `git fetch --prune origin` staat de gecontroleerde productbron op
commit
`760ecac68234a83b53fad80aec8b22d69d4b6898`, **58 commits voor** en **0
commits achter** `origin/main` (`290144d6411b81644dfb407365932c35a58ab277`).
De drie laatste productherstellen voor Magnaat, ondertiteling en FocusUI zijn
lineaire voorouders van deze stand; er ontbreekt geen aparte lokale
herstelcommit. De werkboom was schoon vóór deze register-only vastlegging; de
vastlegging zelf wordt de directe kindcommit van deze productbron.

De actuele open GitHub-PR's zijn als volgt beoordeeld:

* **#702 Experience Architecture v1** is `dirty` tegen main en gebouwd op de
  oude merge-base `08b4e2dca2`. De enige commit die niet in deze kandidaat
  voorkomt wijzigt een gegenereerde `BEWIJS.md`-afdruk van de oude bronstand en
  verkort alleen commentaar in `zakelijk-voorzijde.js`. Deze commit wordt niet
  geïntegreerd: de actuele kandidaat bevat de latere Experience- en
  presentatieafbouw en haar bewijs mag niet door een oude afdruk worden
  teruggezet.
* **#703, #704 en #705** vervangen uitsluitend vastgezette Postgres-, Rust- en
  Node-containerdigests. **#707 en #708** vervangen uitsluitend de vastgezette
  CodeQL-actiondigest. **#709** verhoogt uitsluitend de toetsbrowser van
  Playwright 1.64.1 naar 1.65.0. Zij zijn mergeable maar `behind`; GitHub meldt
  geen open Dependabot-security-alert voor de repository. Binnen de scope
  freeze zijn dit afzonderlijk te kwalificeren onderhoudsupdates en geen
  ontbrekende productherstellen. Ze worden niet stil in de kandidaat gemengd.
* **#696** is een draft tegen `claude/design-system-v1`, niet tegen main, en is
  daardoor geen afhankelijkheid van deze releasekandidaat.

De eerder gemergede PR #706 hoort bij dezelfde branchnaam maar eindigde op
`0e18812ec8`; de huidige 58 commits vormen dus een nieuwe kwalificatiescope.
Er staat nog geen open PR op de actuele branchkop. De volgende noodzakelijke
handeling is deze exacte branchkop publiceren, daar een afzonderlijke
kwalificatie-PR voor openen en alle verplichte GitHub-controles volledig laten
uitlopen. Een rode of niet-uitgevoerde job blijft blokkerend.

**Bronstandronde.** Releaseblokkerende bronoorzaken: **0 bekende
presentatieoorzaken; platformbrede CI nog niet uitgevoerd op de actuele kop**.
Bewezen afgesloten sinds vorige ronde: **main-synchronisatie, lokale
herstelcommitinventaris en open-PR-afhankelijkheidsanalyse**. Nieuwe regressies:
**0 in de gerichte en statische kwalificaties**. Nog niet uitgevoerde
verplichte controles: **GitHub CI op de actuele branchkop, APPWERKT,
EXPERIENCEWERKT, operationele proeven en twee onafhankelijke eindruns**.
APPWERKT: **0/114 actueel geldig**. EXPERIENCEWERKT: **0/316 schermen en
0/3360 voorwaarden actueel gekwalificeerd**. Eerstvolgende blokkade:
**commitgebonden kwalificatie-PR en volledige CI**. Deep Green:
**GEBLOKKEERD**.

### Onveranderlijke CI-nulmeting kandidaat `73ebe2d40a` — 10 november 2026

De eerste volledige GitHub-kwalificatie op exact commit
`73ebe2d40a2afb5fddf121f1c585520b4d115d0c` is volledig uitgelopen in run
`42740506546`; de afzonderlijke alle-schermenrun is `42740506180`. Van de 43
gerapporteerde controles waren er 12 niet groen. Twee daarvan zijn afgeleide
totaaloordelen en geen zelfstandige bronoorzaak. De mobiele 390-pixelrun werd
door GitHub na circa 49 minuten afgebroken en is daarom niet uitgevoerd bewijs,
geen geslaagde of mislukte productproef.

De concrete foutboom is bevroren voordat bronherstel begint:

| ID | Primaire oorzaak | Soort | Getroffen verplichte controles | Herstelvolgorde |
| --- | --- | --- | --- | --- |
| DG-CI-01 | Vijf centrale componentbladen worden in `public/apps/app.html` na Heritage en de observator geladen. Dit doorbreekt de vastgelegde first-paint- en bundelvolgorde. | Bronregressie | unit-shard 2 (twee Heritage-proeven), unit-shard 4 (`stijlbundel`) | 1 |
| DG-CI-02 | `componenten/magnaatproef.css` heeft twee import-eigenaren: rechtstreeks in `rtg-ds.css` en via `bediening.css`. | Architectuurschending | unit-shard 3 (cyclische/dubbele DS-import) | 1 |
| DG-CI-03 | De offline-shellvingerafdruk verwijst nog naar de vorige app-shellinhoud. | Gegenereerd artefact verlopen | unit-shard 1 | 2 |
| DG-CI-04 | `EXPERIENCEWERKT.json` is niet opnieuw afgeleid na de actuele broninventaris. | Verlopen bewijsregister | unit-shard 2, norm/build | 2 |
| DG-CI-05 | `STILLEZING.json` telt 185 scripts terwijl de actuele inventaris 184 scripts bevat. | Registerafwijking | unit-shard 3 | 2 |
| DG-CI-06 | Dit register noemde een inmiddels verwijderde thema-eigenaar nog als actief bronadres. | Documentatie-/adresregressie | unit-shard 2, norm/build | 2 |
| DG-CI-07 | Browserproeven lezen visueel getransformeerde `innerText` hoofdlettergevoelig als semantische tekst. De bron bevat de juiste tekst; de centrale DS-laag past alleen presentatie toe. | Testcontract verouderd | scherm-shard 2, scherm-shard 3 (`werkuitgaven`), scherm-shard 5 (`veiligheid`) | 3 |
| DG-CI-08 | Twee oude verbindingstests verwachten inline `style.transform` en inline CSS, terwijl zichtbaarheid en doelgrootte inmiddels centraal door `hidden` en `verbinding.css` worden beheerd. | Testcontract verouderd | unit-shard 4, scherm-shard 3 (`apps-ui`) | 3 |
| DG-CI-09 | `navigatiekaarten.e2e.js` bereikt onder gedeelde CI-belasting de shardtimeout, maar sluit op dezelfde commit lokaal volledig groen. | CI-instabiliteit, nog tegen te beproeven | scherm-shard 3 | 4 |
| DG-CI-10 | De gelijktijdige Magnaat-besluitproef ontvangt voor een worker een status buiten het vastgelegde contract. De CI-log bevat door afkapping alleen de eerste 200-respons; de tweede status moet in echte PostgreSQL worden gereproduceerd voordat bron of test wijzigt. | Onbekend, nader bewijs vereist | static+PostgreSQL | 4 |
| DG-CI-11 | De mobiele 390-pixelkwalificatie is door de CI-omgeving afgebroken en leverde geen geldige uitslag. | Niet-uitgevoerde verplichte controle | mobiele schermkwalificatie | 5 |
| DG-CI-12 | Acht toetsen die na de laatste mutatiecampagne zijn toegevoegd, hadden nog geen commitgebonden gevoeligheidsuitslag. Daardoor steeg `toetsenNietGemeten` van 141 naar 149. | Eerder verborgen ontbrekend bewijs | norm/build | 4 |

`Tests, checks en build` en `Toegankelijkheid - oordeel` zijn afgeleide
samenvattingen van bovenstaande deeljobs. Zij worden niet als extra oorzaak
geteld. Alle overige uitgevoerde verplichte jobs waren groen. De lokale gerichte
tegenproef bevestigt DG-CI-07 en DG-CI-08, terwijl `navigatiekaarten.e2e.js`
daarbij volledig slaagt; er zijn geen JavaScript-fouten of ontbrekende
productpanelen waargenomen.

**Nulmeting.** Openstaande unieke oorzaken: **12**, waarvan **7 direct
reproduceerbaar**, **3 register-/bewijsafleidingen**, **1 CI-instabiliteit** en
**1 nog onbekende PostgreSQL-uitkomst**. Opgelost sinds deze meting: **0**.
Nieuwe regressies: **0 gemeten na de nulmeting**. Eerder verborgen fouten:
**DG-CI-09, DG-CI-10 en DG-CI-11 werden pas zichtbaar nadat eerdere jobs waren
uitgelopen**. Niet-uitgevoerde verplichte controles: **1 mobiele shard plus de
latere APPWERKT-, EXPERIENCEWERKT-, operationele en dubbele eindkwalificatie**.
Deep Green: **GEBLOKKEERD**.

### Herstelronde kandidaat na `73ebe2d40a` — 10 november 2026

De broncorrecties volgen uitsluitend de bevroren foutboom. De centrale
first-paintvolgorde is hersteld in de bestaande Heritage-uitrol; zeventien
afhankelijke schermen zijn met dezelfde generator opnieuw afgeleid. De dubbele
Magnaatproef-import is bij de bron verwijderd. Offline- en Foundation-caches,
bundels, stillezing, taalbewijzen, websitewaarheid en Experience-inventaris zijn
via hun bestaande generatoren vernieuwd. Browserproeven lezen nu de semantische
toestand (`hidden` en `textContent`) in plaats van een visuele hoofdlettervorm of
een verdwenen inline-stijlcontract.

De gerichte statische kwalificaties zijn groen. De vijf geraakte browsergroepen
sluiten **34/34** groen. De echte geïsoleerde PostgreSQL-proef voor
Magnaat-besluiten sluit **6/6** opeenvolgende uitvoeringen groen, telkens met twee
workers, herstart, replay, inhoudsconflict en actorisolatie. Omdat de afwijkende
CI-status niet lokaal reproduceert, is de producttransactie niet gewijzigd; de
foutdiagnostiek meldt voortaan compact de statussen en foutcodes van beide
workers zodat een eventuele herhaling volledig zichtbaar blijft.

DG-CI-12 is gesloten door uitsluitend de acht nieuwe toetsen met de bestaande
mutatiemotor te meten. Vier zuivere toetsen en één browsertest zakken
aantoonbaar op de bestaande automatische foutproef. Voor de drie statische
presentatiecontracten raakt een rekenmutatie of serverliegpoort de beweerde
foutklasse niet; zij zijn daarom afzonderlijk beproefd met een hernoemde
thema-eigenaar, een verwijderd centraal presentatieblad en een onjuist
gepositioneerd rustvenster. Alle drie werden rood en iedere tijdelijke mutatie
is teruggezet. Daarmee keert `toetsenNietGemeten` terug van **149** naar de
vastgelegde **141** en `toetsenOngevoeligPct` naar **0**, zonder de norm te
verhogen of bestaand bewijs opnieuw te verklaren.

**Meetstand herstelronde 6.** Releaseblokkerende bronoorzaken: **3 nog uitsluitend
door de volledige GitHub-tegenproef te beslissen**: DG-CI-09 (gedeelde
CI-duur/instabiliteit), DG-CI-10 (de lokaal niet reproduceerbare PostgreSQL-
uitkomst) en DG-CI-11 (de niet-uitgevoerde mobiele kwalificatie). DG-CI-10 blijft
tot diezelfde tegenproef conservatief open als omgevingsafhankelijke uitkomst. Bewezen
afgesloten sinds de nulmeting: **9 van 12**. Nieuwe regressies: **0 in de
gerichte controles**. Nog niet uitgevoerde verplichte controles: **volledige CI
op de nieuwe schone commit, APPWERKT-herkwalificatie, EXPERIENCEWERKT-proeven,
operationele kwalificatie en twee onafhankelijke eindruns**. APPWERKT:
**0/114 actueel geldig**. EXPERIENCEWERKT: **0/316 schermen en 0/3360 voorwaarden
actueel gekwalificeerd**. Eerstvolgende blokkade: **commitgebonden volledige CI**.
Deep Green: **GEBLOKKEERD**.

### Tweede volledige CI-meting kandidaat `8c962c79ff` — 10 november 2026

De commitgebonden tegenproef is volledig geïnventariseerd voordat nieuwe
broncorrecties begonnen. CI-run `42780106784` eindigde rood; de afzonderlijke
desktop- en mobielrun `42780106704` werd door de omringende jobtermijn
afgebroken. CodeQL-run `42780106933` en de lokale kwalificatierun
`42780106718` sloten groen. Alle uitgevoerde static- en PostgreSQL-proeven,
unitscherven 1, 3 en 4, norm, security, adversarial, container, schermscherven
1, 3, 4 en 5, toegankelijkheidsdelen 1, 3 en 4, de 1440-pixelproef en WebKit
waren groen. Daarmee zijn DG-CI-09 en DG-CI-10 niet teruggekomen en is de
werkelijke mobiele productproef van DG-CI-11 groen; uitsluitend de daarna
gestarte, dubbele volledige Experience-producent kreeg onvoldoende jobtijd.

De vier resterende primaire oorzaken waren:

| ID | Primaire oorzaak | Soort | Bewijs op de bevroren commit | Herstel |
| --- | --- | --- | --- | --- |
| DG-CI-13 | `EXPERIENCEWERKT.json` was vóór de laatste test- en scriptwijzigingen afgeleid, waardoor uitsluitend de bronvingerafdruk achterliep | verlopen afgeleid register | unitscherf 2; inventaris bleef exact 114 apps, 316 schermen en 3360 voorwaarden | als laatste bronstap opnieuw afleiden en exactheidstoets uitvoeren |
| DG-CI-14 | de Leven-browsertest klikte de bewust verborgen legacy-`Acties`-trigger in plaats van de zichtbare centrale Adaptive Edge | verlopen toetscontract | schermscherf 2; productbron publiceerde alle Leven-acties correct in het centrale Edge-blad | bestaande `edgeActies`-helper gebruiken en de zichtbare contextknop bedienen |
| DG-CI-15 | toegankelijkheidsdeel 2 werd na 30:16 afgebroken terwijl dezelfde volledige scan nog liep; delen 1, 3 en 4 gebruikten 24:37-25:21 inclusief installatie | CI-orchestratiebudget | geen mislukte a11y-assertie; uitsluitend een geannuleerde job zonder samenvatting | omringende jobtermijn naar 45 minuten, zonder scan, norm of fail-closed gedrag te wijzigen |
| DG-CI-16 | de 390-pixeljob werd na 45:17 midden in de bestaande `screen-accessibility`-producent afgebroken; alle voorafgaande mobiele, WebKit-, Pass- en wereldpaletproeven waren groen | CI-orchestratiebudget | de producent heeft zelf een fail-closed maximum van 42 minuten, terwijl installatie en voorafgaande verplichte proeven circa 21 minuten gebruikten | omringende jobtermijn naar 75 minuten, zonder de producent of haar bewijsnorm te verkleinen |

`Tests, checks en build` en het samengestelde toegankelijkheidsoordeel zijn
afgeleide mislukkingen en tellen niet als extra bronoorzaken. Er is geen
productfout verborgen achter de twee termijnafbrekingen: de jobs bevatten geen
falende assertie en hun reeds uitgevoerde productassen waren groen.

De gerichte herstelproeven sluiten inmiddels lokaal: de volledige Leven-stroom
via de zichtbare Adaptive Edge is **1/1** groen; de Experience-inventaris en
vrijgavecontracten zijn **55/55** groen; de bestaande coverage-check bevestigt
exact **114 apps en 316 schermen**, met nog steeds **0** administratief
geproduceerde groene Experience-resultaten. De twee termijnwijzigingen laten
alle onderliggende opdrachten en kwaliteitsnormen bytegelijk staan. Hun
definitieve bewijs is de volgende volledige GitHub-run op de nieuwe commit.

**Meetstand herstelronde 7.** Openstaande unieke oorzaken vóór herstel: **4**.
Gericht opgelost sinds de vorige meting: **4**, waarvan twee pas door een
volledige GitHub-tegenproef definitief gesloten kunnen worden. Nieuwe
regressies: **1** (DG-CI-13, veroorzaakt door een te vroege registerafleiding).
Eerder verborgen fouten ontdekt: **3** (DG-CI-14 tot en met DG-CI-16).
Niet-uitgevoerde verplichte controles: **volledige CI op de nieuwe kandidaat,
APPWERKT-herkwalificatie, EXPERIENCEWERKT inclusief menselijke proeven,
security/finance/load, staging/back-up/herstel/rollback/incidentrespons en twee
onafhankelijke eindruns**. APPWERKT: **0/114 actueel geldig; 912 historische
bewijzen blijven verlopen**. EXPERIENCEWERKT: **0/316 schermen en 0/3360
voorwaarden actueel gekwalificeerd**. Actuele commit vóór deze herstelcommit:
`8c962c79ffc131e4c7dcc2cff5145c00a1061b87`. Eerstvolgende blokkade:
**de herstelwijzigingen vastleggen, publiceren en alle verplichte GitHub-jobs
volledig laten uitlopen**. Deep Green: **GEBLOKKEERD**.

### Derde volledige CI-meting kandidaat `88751960e1` — 10 november 2026

De verplichte CI-run `42798944414`, de afzonderlijke desktop- en mobielrun
`42798944439`, CodeQL en de lokale kwalificatie zijn volledig beoordeeld op
exact commit `88751960e12e900ef57ec56a59b82215b18c65b3`. Alle uitgevoerde
unit-, browser-, security-, PostgreSQL-, container-, architectuur- en
CodeQL-controles sloten groen, behalve unitscherf 2 en de samengestelde
toegankelijkheids- en mergeoordelen. De afzonderlijke 390-pixeljob liep ditmaal
volledig uit en leverde een inhoudelijke uitslag.

De twee primaire oorzaken waren:

| ID | Primaire oorzaak | Soort | Bewijs op de bevroren commit | Herstel |
| --- | --- | --- | --- | --- |
| DG-CI-17 | `EXPERIENCEWERKT.json` was gegenereerd terwijl een onbekend, niet vastgelegd bestand onder een bewaakt bronpad aanwezig was. De opgeslagen hash `9d95b8d9…` was daardoor niet uit de commit te reproduceren; een schone export van exact dezelfde commit berekent, gelijk aan CI, `3df0e405…`. | onreproduceerbaar afgeleid register | unitscherf 2; inventaris bleef exact 114 apps en 316 schermen | generatie weigert voortaan fail-closed bij onbekende invoer onder bewaakte bronpaden; register is daarna uit de vastgelegde bron opnieuw afgeleid |
| DG-CI-18 | De generieke Editorial-actieselector combineerde drie `:not()`-filters, waardoor zijn specificiteit hoger was dan die van de latere primaire en secundaire varianteigenaren. Late Editorial-activatie overschreef daardoor zeven routes en veroorzaakte twintig contrastmeldingen. | gedeelde Design System-cascaderegressie | toegankelijkheidsoordeel en 390-pixel Experience-producent | toestandsfilters staan nu in een specificiteitsloze `:where()`; een contracttest bewaakt dat de oude selector niet terugkeert |

De 390-pixelproducent meldde na het vroegtijdig stoppen van de centrale
toegankelijkheidsmeting 1.542 falende schermproeven. Dat zijn geen 1.542
afzonderlijke productfouten: het artefact toont eerst exact de twintig
contrastmeldingen van DG-CI-18 en daarna ontbrekende desktop-, touch- en
layoutmeetdata voor de resterende schermen. Deze meldingen zijn afgeleid van
dezelfde primaire oorzaak. Ook het samengestelde toegankelijkheidsoordeel en de
mergepoort zijn afgeleide uitkomsten.

De gerichte herstelproeven zijn groen. De zeven rechtstreeks getroffen routes
zijn opnieuw beproefd in uitgelogde, ingelogde en zakelijke toestand, op
telefoon en tablet en in de drie wereldpaletten: **0 structurele en 0
contrastmeldingen** over **3.330 zichtbare tekstelementen**. De Editorial-,
Adaptive Edge-, Experience- en bewijscontracten sluiten **48/48** groen. De
volledige oorspronkelijke unitscherf-2-batch van **75 bestanden** sluit op de
schone bronstand groen. De Design System-controle meldt **nul schendingen**, 87
gemigreerde schermen en één ratchetverbetering. De Experience-exactheidstoets
bevestigt opnieuw exact **114 apps en 316 schermen**.

**Meetstand herstelronde 8.** Openstaande unieke oorzaken vóór herstel: **2**.
Gericht opgelost sinds de vorige meting: **2**, beide nog door de volledige
GitHub-tegenproef op de nieuwe commit te bevestigen. Nieuwe regressies: **0 in
de gerichte controles**. Eerder verborgen fouten ontdekt: **0 nieuwe primaire
oorzaken; de 1.542 schermmeldingen zijn als afgeleide meetuitval
geclassificeerd**. Niet-uitgevoerde verplichte controles: **volledige CI op de
nieuwe kandidaat, APPWERKT-herkwalificatie, EXPERIENCEWERKT inclusief
menselijke proeven, security/finance/load,
staging/back-up/herstel/rollback/incidentrespons en twee onafhankelijke
eindruns**. APPWERKT: **0/114 actueel geldig; de historische bewijzen blijven
verlopen**. EXPERIENCEWERKT: **0/316 schermen en 0/3360 voorwaarden actueel
gekwalificeerd**. Actuele commit vóór deze herstelcommit:
`88751960e12e900ef57ec56a59b82215b18c65b3`. Eerstvolgende blokkade:
**herstelcommit publiceren en alle verplichte GitHub-jobs volledig laten
uitlopen op diezelfde bronstand**. Deep Green: **GEBLOKKEERD**.

### Vierde volledige CI-meting kandidaat `5be104037e` — 10 november 2026

De verplichte CI-run `42818852355`, de afzonderlijke desktop- en mobielrun
`42818852323`, CodeQL-run `42818852419` en de lokale kwalificatierun
`42818852331` zijn volledig uitgelopen op headcommit
`5be104037e79ed5689b32cdacec87c29c83e594b`. Van de 43 controles sloten er 28
groen, 7 rood en 8 als niet van toepassing overgeslagen. Het samengestelde
`Tests, checks en build`-oordeel is een afgeleide mislukking en geen
zelfstandige bronoorzaak.

De foutboom bevat vijf primaire oorzaken:

| ID | Primaire oorzaak | Soort | Bewijs op de bevroren commit | Herstelvolgorde |
| --- | --- | --- | --- | --- |
| DG-CI-19 | De twee bestaande service-workerbestanden bevatten nog de cachevingerafdruk van vóór de huidige app-shellbron. | Gegenereerd artefact verlopen | norm/build en unitscherf 1; `npm run build` produceert uitsluitend de nieuwe cache-identiteiten | 1 |
| DG-CI-20 | De Experience-bronvingerafdruk nam lokale lege runtime-mappen mee. Git bewaart zulke mappen niet, waardoor dezelfde bestanden in een schone CI-export een andere hash kregen. | Niet-deterministische bewijsvingerafdruk | unitscherf 2; lokaal opgeslagen `f133f6fd…`, schone export en CI beide `0f599223…` | 1 |
| DG-CI-21 | Eén presentatietest verwacht nog letterlijk de oude driemaal-`:not()`-selector, terwijl de productcorrectie dezelfde uitsluitingen specificiteitsloos in `:where()` vastlegt. | Verlopen toetscontract | unitscherf 3; de gerichte browserproef bewijst dat verborgen bediening verborgen blijft en dat de contrastregressie weg is | 2 |
| DG-CI-22 | De wereldidentiteitsproef verloor aan het einde van schermscherf 3 zijn browsercontext (`Target page, context or browser has been closed`) zonder falende productassertie. | Omgevings- of toetsinstabiliteit, nader te reproduceren | schermscherf 3: 222/223 groen; gerichte tegenproef vereist | 3 |
| DG-CI-23 | De centrale 390-pixeltoegankelijkheidsproducent bereikte zijn interne fail-closed grens van 42 minuten nadat drie volledige schermtoestanden zonder structurele of contrastfouten waren gemeten. De 1.542 vervolgmeldingen zijn ontbrekende meetdata, geen afzonderlijke productfouten. | Producent-/orchestratiebudget | 951 uitgevoerde schermmetingen groen; time-out na 42:03 bij de volgende touchronde; de bestaande deelmeter en het bestaande totaaloordeel kunnen dezelfde inventaris veilig parallel meten | 3 |

DG-CI-17 is door de fail-closed generatiecontrole inhoudelijk gesloten: de
lokale head kan niet meer met een onbekende invoer worden gegenereerd. DG-CI-18
is eveneens inhoudelijk gesloten: de uitgevoerde desktoptoestanden en de
gerichte telefoon- en tabletrondes melden nul contrastregressies. De eerdere
classificatie van DG-CI-20 als `main`-drift is door de exacte merge-refcontrole
verworpen: mergecommit `e3fa76476448` heeft dezelfde tree
`762fb8e361457e99e704752348849c3f01ca34de` als head `5be104037e`, en `main`
is al voorouder van de branch. Het verschil kwam uitsluitend uit lokale lege
mappen onder `server/opzet/data`, die in een schone Git-export niet bestaan.

**Meetstand herstelronde 9.** Releaseblokkerende bronoorzaken: **5**. Bewezen
afgesloten sinds de vorige volledige meting: **2** (DG-CI-17 en DG-CI-18).
Nieuwe regressies: **1** (DG-CI-21, uitsluitend het toetscontract van de
selectorcorrectie). Eerder verborgen fouten ontdekt: **4** (DG-CI-19,
DG-CI-20, DG-CI-22 en DG-CI-23). Nog niet uitgevoerde verplichte controles:
**gerichte tegenproef voor DG-CI-22, volledige mobiele Experience-producent,
volledige CI op de geïntegreerde herstelcommit, APPWERKT-herkwalificatie,
EXPERIENCEWERKT inclusief menselijke proeven, operationele kwalificatie en twee
onafhankelijke eindruns**. APPWERKT: **0/114 actueel geldig**.
EXPERIENCEWERKT: **0/316 schermen en 0/3360 voorwaarden actueel
gekwalificeerd**. Actuele commit: `5be104037e79ed5689b32cdacec87c29c83e594b`.
Eerstvolgende blokkade: **de vijf bron- en toetscorrecties sluiten en daarna de
volledige verplichte CI op één nieuwe commit uitvoeren**. Deep Green:
**GEBLOKKEERD**.

### Gerichte herstelronde na kandidaat `5be104037e` — 10 november 2026

De vijf oorzaken uit herstelronde 9 zijn lokaal in afhankelijkheidsvolgorde
gesloten. De bestaande build heeft uitsluitend de twee verlopen
service-workeridentiteiten vernieuwd (DG-CI-19). De Experience-bronvingerafdruk
baseert zich voortaan alleen op bestanden die Git daadwerkelijk kan bewaren en
is in een schone bronexport reproduceerbaar (DG-CI-20). Het oude
presentatietoetscontract volgt weer de specificiteitsloze `:where()`-eigenaar
(DG-CI-21). De toegankelijkheidsproducent verdeelt dezelfde fail-closed
inventaris over twee processen en voegt de uitkomst centraal samen; een
volledige 316-schermenmeting sloot zonder structurele of contrastmelding en de
strikte inventarisvalidator rapporteerde `PROVEN` (DG-CI-23).

DG-CI-22 is afzonderlijk tegenbeproefd. De vier eerder aan het einde van de
lange `appmenu`-scherf afgebroken Edge-, TravelOS- en Spatial-scenario's sluiten
geisoleerd **4/4** groen. De volledige systeemdeurcensus bracht vervolgens een
onjuist gedeelde testafhankelijkheid aan het licht: zij wachtte op alle
achtergrondverzoeken van elk scherm, hoewel haar contract uitsluitend menu of
veilige uitweg bewijst. Na 254 eerder geopende routes kon een vertraagd
`/api/chat/history`-verzoek daardoor Rijksloket rood maken. Rijksloket zelf
antwoordt in de gerichte tegenproef binnen circa 300 ms en wordt binnen 1,3 s
stil. De census wacht nu rechtstreeks op het vereiste zichtbare contract. De
volledige run opent alle 316 app-routes en sluit **2/2** groen in 3:47, zonder
de eerdere contextsluiting of het chat-history-timeoutsignaal.

De volledige toegankelijkheidsmeting ontdekte drie gedeelde
presentatieoorzaken die voor de volgende CI-run zijn gesloten:

| ID | Primaire oorzaak | Herstel en regressiebewijs | Status |
| --- | --- | --- | --- |
| DG-CI-24 | Zes schermen erfden een 40px muziek-/standenoverride boven de centrale 44px-doelmaat. | De globale muziekeigenaar is verwijderd; Heritage en het native DS bewaken centraal minimaal 44px. Alle eerder getroffen telefoon- en tabletdoelen meten nu nul overtredingen; een statisch eigenaarschapscontract voorkomt terugkeer. | bewezen gesloten |
| DG-CI-25 | Life/Vandaag lieten een flexkind en brontekst buiten de mobiele dagrij groeien. | `min-width:0`, afkapping en overflow-eigenaarschap staan bij het bestaande Life-scherm. Life en de Vandaag-omleiding meten op telefoon en tablet zonder horizontale overloop; de browsergroep sluit groen. | bewezen gesloten |
| DG-CI-26 | De globale Editorial-regel gaf `.standen` 100% breedte en overschreef daarmee de vaste insetbediening van Geld. | Geld behoudt zijn bestaande domeineigenaar en is expliciet uitgesloten van de globale breedteregel. Geld en Geld-command meten op telefoon en tablet exact binnen de viewport; een statisch contract bewaakt beide kanten. | bewezen gesloten |

Na deze correcties meldt de Design System-controle **nul schendingen**, **87
gemigreerde schermen** en **7 ratchetverbeteringen**. De rechtstreeks geraakte
statische groepen sluiten **49/49** en **6/6** groen; de browsergroepen voor
Life, Vandaag, redirects en RTMail sluiten **25/25** groen. De volledige
Experience-toegankelijkheidsmeting was groen voor de laatste
eigenaarschapsconsolidatie; alle daardoor geraakte routes zijn daarna op de
actuele bron gericht groen gemeten. De exacte volledige producent en de
volledige CI moeten daarom nog op de definitieve herstelcommit worden herhaald;
de eerdere producentuitslag wordt niet als actueel eindbewijs gepresenteerd.

De repositorybrede `npm run check`-poort sluit na afleiding van de bestaande
`ARCHITECTUUR.md`, `BEWIJS.md` en `FUNCTIES.md` volledig groen. Daarbij zijn
onder meer 316 app-pagina's, 5.508 bekende API-paden, 5.412 schrijfroutes, 302
collectie-eigenaars en de verboden afhankelijkheidsgraaf gecontroleerd. De
melding over 912 verlopen APPWERKT-bewijzen blijft bewust staan: zij is geen
check-fout, maar de open herkwalificatieopdracht en wordt niet administratief
vernieuwd.

**Meetstand herstelronde 10.** Releaseblokkerende bronoorzaken: **0 lokaal
bekend; volledige CI-tegenproef vereist**. Bewezen afgesloten sinds de vorige
volledige meting: **8** (DG-CI-19 tot en met DG-CI-26). Nieuwe regressies:
**0 in de gerichte actuele controles**. Eerder verborgen testkoppeling:
**1**, de ongerelateerde netwerk-rustvoorwaarde in de systeemdeurcensus.
Nog niet uitgevoerde verplichte controles: **exacte volledige
Experience-toegankelijkheidsproducent op de uiteindelijke herstelbron,
volledige CI, APPWERKT-herkwalificatie, EXPERIENCEWERKT inclusief menselijke
proeven, operationele kwalificatie en twee onafhankelijke eindruns**.
APPWERKT: **0/114 actueel geldig**. EXPERIENCEWERKT: **0/316 schermen en
0/3360 voorwaarden actueel gekwalificeerd**. Actuele vastgelegde commit voor de
herstelcommit: `5be104037e79ed5689b32cdacec87c29c83e594b`. Eerstvolgende
blokkade: **alle gerichte kwaliteitscontroles op de samenhangende werkboom,
daarna herstelcommit en volledige verplichte CI**. Deep Green:
**GEBLOKKEERD**.

### Integratieherstelronde op actuele `main` — 11 november 2026

De herstelbron is gecontroleerd samengebracht met `main` op
`81fd3442c2`. De nieuwe fotografische Beleving-laag, websitepresentatie en
bijbehorende schermproeven uit `main` zijn behouden. De latere centrale
Design System-eigenaars uit de Deep Green-herstelbron zijn eveneens behouden.
De merge bracht een verwijzing naar de al verwijderde legacy-themamodule
terug; die dode laadkant en de bijbehorende lokale verbergregel zijn
verwijderd. Daarmee blijft er één centrale
presentatie-eigenaar en geen schijnbaar beschikbare module die in productie
404 zou geven.

De gecombineerde bron is opnieuw opgebouwd. De schermbeelden en hun
herkomstregister zijn aan de actuele presentatie gebonden, de taalbewijzen en
Experience-inventaris zijn opnieuw afgeleid en de Design System-controle meldt
**nul schendingen**, **87 gemigreerde schermen** en **12 gecontroleerde
verbeterpunten**. De volledige statische repositorypoort sluit groen. Zij
controleert onder meer 316 app-pagina's, 5.508 bekende API-paden, 5.412
schrijfroutes, 302 collectie-eigenaars en de verboden afhankelijkheidsgraaf.
De 912 verlopen APPWERKT-bewijzen blijven terecht verlopen.

De gerichte integratieregressies sluiten groen:

* publieke Experience en statische fallback: **6/6**;
* gedeelde desktopwerelden, Edge, widgets en Foundation: **14/14**;
* documentbediening via UI, Edge, API en Rahul: **1/1**;
* volledige Edge- en systeemdeurcensus over alle 316 routes: **11/11** in
  6:39, met **0 failures** en **0 skips**.

De waarschuwingen met 401, 403, 404, 409 en 428 in deze proeven zijn de
verwachte negatieve autorisatie-, conflict- en contractscenario's; de
asserties bevestigen dat zij fail-closed blijven. De lokale meldingen over een
ontbrekende encryptiesleutel en ingeschakelde testvoorzieningen horen bij de
afgeschermde loopbackomgeving en gelden niet als productieconfiguratiebewijs.

**Meetstand herstelronde 11.** Releaseblokkerende bronoorzaken: **0 lokaal
bekend; GitHub-CI op de mergecommit vereist**. Bewezen afgesloten sinds de
vorige ronde: **1 integratieoorzaak**, de teruggekeerde dode thema-laadkant.
Nieuwe regressies: **0 in de actuele gerichte en statische controles**. Nog
niet uitgevoerde verplichte controles: **volledige GitHub-CI op de
mergecommit, exacte volledige Experience-toegankelijkheidsproducent,
APPWERKT-herkwalificatie, EXPERIENCEWERKT inclusief menselijke proeven,
operationele kwalificatie en twee onafhankelijke eindruns**. APPWERKT:
**0/114 actueel geldig**. EXPERIENCEWERKT: **0/316 schermen en 0/3360
voorwaarden actueel gekwalificeerd**. Actuele commit vóór het vastleggen van
de merge: `fbb854ec49`; geïntegreerde `main`: `81fd3442c2`. Eerstvolgende
blokkade: **mergecommit vastleggen, publiceren en alle verplichte GitHub-jobs
volledig laten uitlopen op exact die commit**. Deep Green: **GEBLOKKEERD**.

### Vijfde volledige CI-meting en afhankelijkheidsherstel — 11 november 2026

De verplichte CI-run `42925398536` is volledig uitgelopen op exact commit
`83a94968886d1f4262b8b99fde22dad4717f5f11`. Van de 37 jobs sloten **19
groen**, **10 rood** en **8 als afgeleid niet-uitvoerbaar overgeslagen**. De
samengestelde jobs `Tests, checks en build`, `Schermdekking` en de volledige
bewijsuitvoer zijn afgeleide uitkomsten: zij voegen geen zelfstandige
productoorzaak toe. De eerdere classificatie van de 76 resterende
presentatiebronnen blijft geldig: **0 releaseblokkerend, 60 veilig en
toegestaan, 16 niet-releasekritieke technische schuld en 0 onbekend**. Er is
daarom geen niet-kritieke CSS- of injectieopschoning aan deze herstelronde
toegevoegd.

De volledige foutboom is teruggebracht tot de volgende gedeelde oorzaken:

| ID | Primaire oorzaak | Getroffen jobs | Herstel en actueel gericht bewijs |
| --- | --- | --- | --- |
| DG-CI-27 | De norm- en mutatieafdruk liepen achter op de samengebrachte `main`-bron. | norm/build; vervolgens afgeleide build- en totaaljobs | De bestaande afleidings- en mutatievoorzieningen zijn op een schone bron uitgevoerd. `npm run norm` sluit groen en is op zeven meetpunten strenger, zonder verlaagde norm. |
| DG-CI-28 | Productcode en tests gebruikten op meerdere plekken de UTC-/hostdag terwijl RTG de Amsterdamse huisdag contracteert. De CI begon rond lokale middernacht; dezelfde ene kalendergrens liet daardoor eventtickets, agenda, balans, rooster, ochtendkaart, personeelszicht, leercurve, sociale lijn, verjaardagen en werkvenster tegelijk zakken. | unitscherven 1 tot en met 4 | De geraakte productmodules gebruiken de bestaande RTG-klok en tijdzonekalender. De gerichte tegenproef op het oorspronkelijke grensmoment `RTG_KLOK=2026-11-11T23:43:00Z` sluit **55/55** groen, zonder skips. |
| DG-CI-29 | Een globale minimale raakvlakregel met `!important` overschreef de bedoelde filmische minimumhoogte van de primaire wereldkaart. | schermscherf 4 | De bestaande kaartowner legt zijn 238/228/300px-varianten expliciet vast. De gerichte werktafelproef en de volledige vier-schermenbatch sluiten groen. |
| DG-CI-30 | De Reizen-toets verwachtte nog 44px terwijl de centrale mediabediening aantoonbaar naar de toegankelijkere 48px Design System-maat was geconsolideerd. | schermscherf 3 | Alleen het verouderde toetscontract is aan de bestaande 48px-owner gebonden; de zes Reizen/DS-scenario's en de gecombineerde browserbatch sluiten groen. |
| DG-CI-31 | De bestaande sfeerbeeldactie stond in een decoratieve laag achter de kop en werkruimte en was op 1100px niet met de muis te raken. | schermscherf 2 | Dezelfde actie, autorisatie en editor zijn zonder duplicaat naar de bestaande gereedschapskop verplaatst. De 1440- en 1100px-muisproeven sluiten **2/2** groen. |
| DG-CI-32 | De gedeeld-elementproef zag in de lange CI-scherf eenmaal niet beide overgangsgroepen. | schermscherf 5 | De bestaande overgangscode is niet gewijzigd: herhaalde gerichte tegenproeven en de actuele gecombineerde browserbatch sluiten groen. Dit blijft tot de nieuwe volledige CI als mogelijke omgevingsinstabiliteit onder observatie; het wordt niet administratief als eindbewijs behandeld. |

De actuele gecombineerde browserbatch voor Reizen, werktafel, sfeerbeeld en
gedeelde overgang sluit **14/14** groen, met 0 failures en 0 skips. De
kalendergrensbatch sluit **55/55** groen. De statische norm sluit volledig
groen. Deze gerichte resultaten bewijzen de herstelgroepen, maar vervangen de
volledige GitHub-tegenproef niet.

**Meetstand herstelronde 12.** Releaseblokkerende bronoorzaken: **0 lokaal
bekend; DG-CI-32 en alle overige herstelgroepen vereisen nog de volledige
GitHub-tegenproef op de nieuwe commit**. Bewezen afgesloten sinds de vorige
ronde: **5 gedeelde oorzaken** (DG-CI-27 tot en met DG-CI-31). Nieuwe
regressies: **0 in 69 actuele gerichte unit- en browserproeven en de volledige
normcontrole**. Nog niet uitgevoerde verplichte controles: **volledige CI op de
nieuwe herstelcommit, APPWERKT-herkwalificatie, EXPERIENCEWERKT inclusief
menselijke proeven, security/finance/load,
staging/back-up/herstel/rollback/incidentrespons en twee onafhankelijke
eindruns**. APPWERKT: **0/114 actueel geldig; historische bewijzen blijven
verlopen**. EXPERIENCEWERKT: **0/316 schermen en 0/3360 voorwaarden actueel
gekwalificeerd**. Actuele vastgelegde bron vóór deze herstelcommit:
`9d28ecab6f`. Eerstvolgende blokkade: **de samenhangende herstelcommit
publiceren en alle 37 verplichte GitHub-jobs opnieuw volledig laten uitlopen**.
Deep Green: **GEBLOKKEERD**.

#### Buildafdruk na herstelronde 12

De eerste GitHub-tegenproef op `c39c0627a8` sloot preflight, lokale
kwalificatie, WebKit en CodeQL groen, maar de norm/build-job wees de
idempotentie terecht af. Norm, instroom en de build zelf slaagden; de build
toonde uitsluitend dat de vastgelegde assetversies en twee
service-workercache-identiteiten nog bij de vorige bron hoorden. Die bestaande
buildartefacten zijn zonder handmatige bronaanpassing opnieuw gegenereerd en
vastgelegd als **DG-CI-33**.

De directe idempotentietegenproef stopte daarna fail-closed omdat het echte
gebruikersscherm op de openbare website nog aan de vorige schermbron was
gebonden. De bestaande `websitebeelden`-route heeft exact één appbeeld opnieuw
gemeten, twee ongewijzigde beelden hergebruikt en het herkomst- en
waarheidsregister vernieuwd. Een tweede volledige build sluit daarna groen en
laat de werkboom ongewijzigd. Dit sluit **DG-CI-34** lokaal; de volledige
GitHub-tegenproef blijft verplicht.

**Meetstand buildherstel.** Releaseblokkerende bronoorzaken: **0 lokaal
bekend; volledige CI vereist**. Bewezen afgesloten sinds herstelronde 12:
**2 afgeleide buildoorzaken**. Nieuwe regressies: **0 in de idempotente
tegenbuild**. Nog niet uitgevoerde verplichte controles: **volledige CI op de
definitieve commit, APPWERKT-herkwalificatie, EXPERIENCEWERKT inclusief
menselijke proeven, operationele kwalificatie en twee onafhankelijke
eindruns**. APPWERKT: **0/114 actueel geldig**. EXPERIENCEWERKT: **0/316
schermen en 0/3360 voorwaarden actueel gekwalificeerd**. Actuele vastgelegde
productbron vóór deze registerwijziging: `079d5ea570`. Eerstvolgende blokkade:
**de registercommit publiceren en alle verplichte GitHub-jobs zonder verdere
bronwijziging laten uitlopen**. Deep Green: **GEBLOKKEERD**.

#### Taalbewijs na buildafdruk — herstelronde 13

De volledige GitHub-tegenproef op `ec72bfc4be` is in de preflight fail-closed
gestopt. De preflight heeft geen productregressie gevonden: de voorafgaande
buildherstelronde wijzigde de gegenereerde appbronnen `public/apps/app.html` en
`public/apps/app-main.js`, terwijl het bestaande taalbewijs nog aan hun vorige
inhoud was gebonden. Beide bestanden vallen aantoonbaar onder het bestaande
`language:proof`-broncontract. Daardoor was het bewijs verlopen en zijn de
afhankelijke zware CI-jobs terecht niet uitgevoerd.

De herstelactie voor **DG-CI-35** is beperkt tot het opnieuw uitvoeren van de
bestaande inhoudelijke taalproef op de definitieve bron, gevolgd door de
volledige statische controle en een idempotente buildtegenproef. Er worden geen
bewijsregels versoepeld en geen bewijsbestanden handmatig groen gemaakt.

**Meetstand vóór tegenproef.** Releaseblokkerende bronoorzaken: **1 verlopen
taalbewijs**. Bewezen afgesloten sinds de vorige ronde: **0**. Nieuwe
regressies: **0 vastgesteld; de niet-uitgevoerde zware jobs blijven onbekend**.
Nog niet uitgevoerde verplichte controles: **de door preflight geblokkeerde
GitHub-jobs, APPWERKT-herkwalificatie, EXPERIENCEWERKT inclusief menselijke
proeven, operationele kwalificatie en twee onafhankelijke eindruns**.
APPWERKT: **0/114 actueel geldig**. EXPERIENCEWERKT: **0/316 schermen en
0/3360 voorwaarden actueel gekwalificeerd**. Actuele bron:
`ec72bfc4be7f09691cd46c028846ba22f19bdb7b`. Eerstvolgende blokkade: **het
taalbewijs inhoudelijk vernieuwen en dezelfde statische en buildpoorten opnieuw
sluiten**. Deep Green: **GEBLOKKEERD**.

De tegenproef sluit DG-CI-35 lokaal: `npm run language:proof` heeft **27/27**
inhoudelijke proeven zonder failure of skip uitgevoerd, `npm run check` heeft
alle statische en bewijsgebonden regels gesloten en `npm run build` heeft de
bron ongewijzigd gelaten. Releaseblokkerende bronoorzaken: **0 lokaal bekend;
volledige GitHub-CI vereist**. Bewezen afgesloten sinds de vorige ronde:
**1**. Nieuwe regressies: **0 in de uitgevoerde controles**. Eerstvolgende
blokkade: **alle verplichte GitHub-jobs op de nieuwe kandidaat volledig laten
uitlopen**. Deep Green blijft **GEBLOKKEERD**.

### Zesde volledige CI-nulmeting — 11 november 2026

De verplichte GitHub-controles zijn zonder tussentijdse bronwijziging volledig
uitgelopen voor PR-bron `6e163dde1712e90e2df54c10d34475ed5d302839`
tegen de vastgelegde `main`-basis
`81fd3442c25d2d124f840635d8cb1c33068f6688`. GitHub toetste daarvan de
onveranderlijke merge-snapshot `cf2b646a2ccc3772c3224149f0ce826b1856d5b2`.
Van de 43 gerapporteerde checks sloten **29 groen**, **6 rood** en **8
overgeslagen**. De rode totaaljob `Tests, checks en build` en de overgeslagen
samengestelde bewijsjobs zijn afgeleide gevolgen; zij voegen geen zelfstandige
productoorzaak toe. De incrementele jobs zijn volgens het volledige-runcontract
bewust niet van toepassing en zijn geen onverklaarde skips.

De volledige foutboom bevat vier unieke primaire oorzaken:

| ID | Soort en herkomst | Primaire oorzaak | Getroffen verplichte jobs | Vereiste herstelrichting |
| --- | --- | --- | --- | --- |
| DG-CI-36 | recente architectuurregressie | Drie presentatiecorrecties zijn rechtstreeks in twee geratchete legacy-eigenaars vastgelegd: `rtg-desktop-components.css` groeide 149 bytes en `rtg-simple.css` groeide 51 bytes en drie `!important`-declaraties. Het gedrag is nodig, maar het eigenaarschap is onjuist. | statisch/PostgreSQL; unitscherf 3 | Verplaats uitsluitend het benodigde gedrag naar de bestaande wereldwerkruimte-DS-eigenaars, herstel de legacy-ratchets en bewijs sfeerbeeld- en wereldkaartgedrag opnieuw. |
| DG-CI-37 | verlopen afgeleid register | `EXPERIENCEWERKT.json` is niet meer exact uit de actuele route-, scherm- en broninventaris afgeleid. De inhoudelijke Experience-run zelf sloot wel volledig groen: alle 21 producenten, inclusief **1.542** toegankelijkheidsproeven, rapporteerden `PROVEN_IN_SCOPE`. | unitscherf 2; alle schermen op 390px | Leid het register opnieuw af met de bestaande generator en voer de exacte inventariscontrole opnieuw uit; presenteer de geslaagde producent niet als volledige Experience-vrijgave. |
| DG-CI-38 | verouderd toetscontract | De Heritage-unit verwacht nog letterlijk `.cmd-startwereld:first-child{min-height:300px}`, terwijl het actuele contract een preciezere eerste-wereldselector gebruikt. De 300px-productnorm blijft verplicht. | unitscherf 3 | Bind de assertie aan de bestaande centrale DS-owner en de inhoudelijke 300px-norm; verzwak de norm niet. |
| DG-CI-39 | bestaande product-/herstelafwijking, nu volledig zichtbaar | De centrale cookiecontroller hermeet de gereserveerde ruimte van een oudere host niet betrouwbaar wanneer de tekstmaat na layout naar 200% verandert. De melding zelf blijft zichtbaar, binnen de viewport en met geldige 44px-doelen, maar `--rtg-cookieruimte` blijft 58px terwijl de melding 87px hoog is. | schermscherf 5 | Laat dezelfde centrale controller de ruimte idempotent vernieuwen bij tekstmaatswijziging en bewijs alle bestaande breedte-/zoomcombinaties opnieuw. |

Er zijn **geen** aanvullende fouten gevonden in de twee resterende
schermscherfen, de vier toegankelijkheidsscherfen, de 1440px-run, WebKit,
CodeQL, dependencycontrole, adversarial autorisatie, containerstart, AST-grens,
norm/build of de zeven ijkingen. De lange mobiele Experience-producent was geen
timeout of verborgen fout: hij sloot na 58 minuten inhoudelijk groen en faalde
pas in de daaropvolgende actuele-inventariscontrole door DG-CI-37.

**Meetstand herstelronde 14.** Releaseblokkerende bronoorzaken: **4**.
Bewezen afgesloten sinds de vorige volledige meting: **DG-CI-27 tot en met
DG-CI-35 blijven gesloten in de actuele CI**. Nieuwe regressies: **2**
(DG-CI-36 en DG-CI-38, beide uit de recente presentatiecorrectie). Eerder
verborgen fouten ontdekt: **1** (DG-CI-39). Verlopen afleiding: **1**
(DG-CI-37). Nog niet uitgevoerde verplichte controles na herstel: **gerichte
regressies voor de vier oorzaken, volledige CI op de herstelcommit,
APPWERKT-herkwalificatie, EXPERIENCEWERKT inclusief menselijke proeven,
security/finance/load, staging/back-up/herstel/rollback/incidentrespons en twee
onafhankelijke eindruns**. APPWERKT: **0/114 actueel geldig**.
EXPERIENCEWERKT: **0/316 schermen en 0/3360 voorwaarden als volledige
vrijgave gekwalificeerd**; de actuele geautomatiseerde Experience-producent is
wel inhoudelijk groen. Eerstvolgende blokkade: **DG-CI-36 en DG-CI-38 bij de
centrale presentatie-eigenaar sluiten, daarna DG-CI-37 en DG-CI-39 gericht
bewijzen**. Deep Green: **GEBLOKKEERD**.

#### Gerichte sluiting herstelronde 14

De vier oorzaken uit de onveranderlijke nulmeting zijn als één samenhangende
herstelgroep aangepakt. DG-CI-36 is bij de bestaande eigenaars gesloten: de
legacybladen zijn terug onder hun ratchets, de atmosfeeractie staat bij de
bestaande wereldwerkruimte-DS-owner en de globale 44px-regel laat de
redactionele wereldkaart haar eigen grotere maat bezitten. De
Design System-controle rapporteert **0 schendingen**, **87 gemigreerde
schermen** en **12 ratchetverbeteringen**. DG-CI-38 is zonder
toetsversoepeling gesloten: de oorspronkelijke inhoudelijke 300px-assertie
blijft gelden en sluit groen tegen de herstelde eigenaarschapsgraaf.

DG-CI-39 is in de bestaande centrale cookiecontroller gesloten. De controller
publiceert gereserveerde ruimte idempotent, trekt de oude maat bij een
tekstmaatswijziging direct in en meet na de browserlayout opnieuw. De
gegenereerde bundel komt weer exact uit haar bestaande splitsource. De
gecombineerde browsertegenproef voor cookie, sfeerbeeld en werktafel sluit
**9/9** groen, met 0 failures en 0 skips; daarin zijn de oudere host, 200%
tekstvergroting, 320/390/820px, de twee sfeerbeeldbreedtes en de vier
werktafelstromen opgenomen. De 47 gerichte Design System- en Heritage-units
sluiten eveneens volledig groen.

DG-CI-37 is met de bestaande afleider gesloten:
`EXPERIENCEWERKT.json` is exact gelijk aan de actuele inventaris van **114
apps** en **316 schermen** en alle 17 registercontracttests slagen. Dit bewijst
de volledigheid van het register, niet de nog openstaande integrale
Experience-vrijgave. De geraakte bundel-, taal- en websitebewijzen zijn alleen
via hun bestaande inhoudelijke producenten vernieuwd. De taalproducent sloot
**27/27** groen; `npm run check` sluit daarna volledig groen. De build is
herhaald met dezelfde bouwstempel en service-workercache-identiteiten en de
Experience-inventariscontrole blijft erna groen.

**Meetstand herstelronde 15.** Releaseblokkerende bronoorzaken: **0 lokaal
bekend; volledige GitHub-CI op de nieuwe commit vereist**. Bewezen afgesloten
sinds de vorige ronde: **4** (DG-CI-36 tot en met DG-CI-39). Nieuwe regressies:
**0 in 73 gerichte unit- en browserproeven, de volledige statische poort en de
herhaalde build**. Eerder verborgen fouten ontdekt: **0 aanvullende**. Nog niet
uitgevoerde verplichte controles: **volledige GitHub-CI op de herstelcommit,
APPWERKT-herkwalificatie, EXPERIENCEWERKT inclusief menselijke proeven,
security/finance/load, staging/back-up/herstel/rollback/incidentrespons en twee
onafhankelijke eindruns**. APPWERKT: **0/114 actueel geldig; 912 bewijzen zijn
terecht verlopen**. EXPERIENCEWERKT: **0/316 schermen en 0/3360 voorwaarden
als volledige vrijgave gekwalificeerd**; inventaris en afleiding zijn wel exact
114/114 en 316/316. Actuele vastgelegde bron vóór deze herstelcommit:
`6e163dde1712e90e2df54c10d34475ed5d302839`. Eerstvolgende blokkade: **de
samenhangende herstelcommit publiceren en alle verplichte GitHub-jobs volledig
laten uitlopen**. Deep Green: **GEBLOKKEERD**.

### Integratie van actuele main — herstelronde 16

De herstelbron `21efd9d2110449e546a343cf659b59914d36ad34` is lokaal
samengevoegd met de actuele `main`-bron
`abd1eafdccd6865631d634d5899676c1c1e7fa68`. Daarmee zijn de inmiddels op
main geïntegreerde PersonalOS-, CIVILIS- en bewijswijzigingen onderdeel van
dezelfde toekomstige kandidaat. Er is geen functionaliteit toegevoegd vanuit
deze herstelronde; de ronde sluit uitsluitend integratie- en bewijsafwijkingen.

De integratie maakte twee gedeelde presentatieoorzaken zichtbaar. Ten eerste
had `app.html` de legacy-stijlratel met 17 bytes verruimd voor een themaknop
waarvan de enige laadbron niet meer bestaat. De dode laadbron en selector zijn
verwijderd; de lagere ratel blijft ongewijzigd. De Design System-controle sluit
daarna met **0 schendingen**, **87 gemigreerde schermen** en **13
ratchetverbeteringen**. Ten tweede kon de centrale cookie-owner bij een
tekstmaatwijziging zijn eigen meetlus veroorzaken, omdat de reservering en de
tekstmaat hetzelfde `style`-attribuut wijzigen. De owner reageert nu uitsluitend
op een werkelijk veranderde tekstmaat. De cookieproef sluit tweemaal
achtereen **3/3** groen, inclusief de 404-host, 200% tekst en 320/390/820px.

Alle geraakte build-, taal-, websitebeeld-, bundel- en Experience-afleidingen
zijn via hun bestaande producent vernieuwd. De taalproef sluit **27/27** groen,
de Experience-inventaris is exact **114 apps en 316 schermen**, de volledige
statische controle sluit groen en de samengevoegde gerichte integratiebatch
sluit in een enkele run **100/100** groen, zonder failure of skip. Dit bewijst
de lokale integratie en haar gerichte regressies; het is geen vervanging voor
de volledige GitHub-CI of de nog openstaande product- en operationele
kwalificatie.

**Meetstand herstelronde 16.** Releaseblokkerende bronoorzaken: **0 lokaal
bekend; volledige GitHub-CI op de mergecommit vereist**. Bewezen afgesloten
sinds de vorige ronde: **2 integratieoorzaken**. Nieuwe regressies: **0 in de
definitieve batch van 100 gerichte controles en de volledige statische poort**.
Nog niet uitgevoerde verplichte controles: **volledige GitHub-CI,
APPWERKT-herkwalificatie, EXPERIENCEWERKT inclusief menselijke proeven,
security/finance/load, staging/back-up/herstel/rollback/incidentrespons en twee
onafhankelijke eindruns**. APPWERKT: **0/114 actueel geldig; 912 bewijzen zijn
terecht verlopen**. EXPERIENCEWERKT: **0/316 schermen en 0/3360 voorwaarden
als volledige vrijgave gekwalificeerd**; inventaris en afleiding zijn exact
114/114 en 316/316. Actuele bron vóór de nog te maken mergecommit:
`21efd9d2110449e546a343cf659b59914d36ad34` met
`abd1eafdccd6865631d634d5899676c1c1e7fa68`. Eerstvolgende blokkade: **de
mergecommit vastleggen, publiceren en alle verplichte GitHub-jobs zonder
verdere bronwijziging volledig laten uitlopen**. Deep Green:
**GEBLOKKEERD**.

### Zevende onveranderlijke CI-nulmeting — 11 november 2026

De volledige verplichte CI is zonder tussentijdse bronwijziging uitgelopen op
PR-head `adbd9e8204398bef04324df52adfc28c2d4e2fff`. De hoofd-CI is run
`42992771875`; Desktop- en mobielstandaard is run `42992771586`; CodeQL en de
lokale kwalificatie sloten afzonderlijk groen. Alle rode logs en het mobiele
bewijsartefact zijn gelezen voordat broncode is gewijzigd.

De foutboom bevat vijf unieke primaire oorzaken. De rode totaaljob en de
massale mobiele vervolgfouten zijn afgeleid en tellen niet als afzonderlijke
productoorzaken.

| ID | Soort | Primaire oorzaak | Getroffen controles | Herstelrichting |
| --- | --- | --- | --- | --- |
| DG-CI-40 | integratieregressie in centrale presentatie-owner | De actuele `main`-samenvoeging verwijderde elf bestaande DS-componentlinks uit `public/apps/app.html` en bracht acht statische stijlattributen terug. Eén gedeelde oorzaak brak FocusUI, melding/verbinding/dyncode, presentatierollen, stijlbundeling en de gekoppelde gezinsbediening. | unitscherven 2, 3 en 4; schermscherf 1 | Herstel uitsluitend de bestaande DS-links en presentatierollen, met behoud van de nieuwe PersonalOS-markup. |
| DG-CI-41 | testinfrastructuur | De minimale DOM-fixture van de cookie-unit implementeerde `setProperty` en `removeProperty`, maar niet de standaard-API `getPropertyValue` die de inmiddels bewezen centrale controller gebruikt. | unitscherf 2 | Maak de fixture browserconform; productgedrag en asserts blijven ongewijzigd. |
| DG-CI-42 | fout-negatief toetscontract | De raakvlakassertie vereiste onbedoeld minstens één declaratie tussen `min-width` en `min-height`. Aangrenzende geldige 44px-declaraties werden daardoor rood ondanks dezelfde inhoudelijke norm. | unitscherf 4 | Corrigeer uitsluitend de kwantor; beide 44px-eisen blijven verplicht. |
| DG-CI-43 | verlopen mutatiebewijs | De samengebrachte bron bevat negen toetsbestanden meer zonder actuele mutatiemeting: `toetsenNietGemeten` is 150 bij een ongewijzigde norm van 141. | norm/build | Meet exact de ontbrekende toetsen via de bestaande kandidaatgebonden mutatiemotor; verlaag de norm niet. |
| DG-CI-44 | CI-capaciteitsgrens | De volledige Experience-a11yproducent bereikte zijn harde interne grens van 55 minuten op Node 26.13.0 en leverde daardoor geen meting. De daaropvolgende 1.542 failures zijn uitsluitend afgeleid uit het ontbrekende document. | mobiel 390; daarna Experience-inventarisstap | Geef dezelfde fail-closed tweedelige scan de reeds gedocumenteerde volle 60-minutencontractgrens; inhoud, routes en normen blijven gelijk. |

Geslaagde onafhankelijke controles zijn onder meer statisch/PostgreSQL,
adversarial autorisatie, AST-grens, alle zeven ijkingen, containerstart,
dependencycontrole, WebKit, CodeQL, unitscherf 1, schermscherven 2 tot en met 5,
alle vier toegankelijkheidsscherven met hun totaaloordeel en desktop 1440.
Zes verplichte vervolgcontroles zijn niet uitgevoerd door de rode
afhankelijkheden: de volledige producent, het schermdekkingsoordeel, het
endpointdekkingsoordeel, publicatie van het vertrouwde bewijsboek, de Evidence
Control Plane-kalibratie en de Experience-inventarisstap na de mobiele
producent. De drie incrementele jobs zijn volgens het full-runcontract bewust
niet van toepassing en geen onverklaarde skips.

**Meetstand vóór herstelronde 17.** Releaseblokkerende bronoorzaken: **5**.
Bewezen afgesloten sinds de vorige ronde: **0**. Nieuwe regressies: **1
gedeelde bronoorzaak** (DG-CI-40); DG-CI-41 en DG-CI-42 zijn
testcontractfouten, DG-CI-43 is verlopen bewijs en DG-CI-44 is een
capaciteitsgrens. Eerder verborgen fouten ontdekt: **0 aanvullende
productoorzaken**. Nog niet uitgevoerde verplichte CI-controles: **6**;
daarnaast blijven APPWERKT-herkwalificatie, EXPERIENCEWERKT inclusief
menselijke proeven, security/finance/load,
staging/back-up/herstel/rollback/incidentrespons en twee onafhankelijke
eindruns open. APPWERKT: **0/114 actueel geldig; 912 bewijzen zijn terecht
verlopen**. EXPERIENCEWERKT: **0/316 schermen en 0/3360 voorwaarden als
volledige vrijgave gekwalificeerd**. Eerstvolgende blokkade: **DG-CI-40 tot en
met DG-CI-44 gericht sluiten en alle geraakte controles opnieuw uitvoeren**.
Deep Green: **GEBLOKKEERD**.

### Gerichte sluiting van de zevende CI-foutboom — herstelronde 17

De vijf primaire oorzaken uit de onveranderlijke nulmeting zijn uitsluitend in
afhankelijkheidsvolgorde behandeld. DG-CI-40 is gesloten door de elf bestaande
centrale Design System-links en acht bestaande presentatierollen in
`public/apps/app.html` te herstellen, met behoud van de nieuwe PersonalOS-
markup. De gecombineerde geraakte unitbatch sluit **126/126** groen en de echte
APPWERKT-gezinsbediening sluit **1/1** groen. DG-CI-41 is gesloten met een
browserconforme `getPropertyValue` in de bestaande minimale DOM-fixture.
DG-CI-42 is gesloten door uitsluitend de fout-negatieve regexkwantor te
corrigeren; beide afzonderlijke eisen van minimaal 44 px blijven verplicht.

DG-CI-43 is via de bestaande mutatiemotor gesloten voor exact de negen nieuwe
toetsbestanden. De normmeter `toetsenNietGemeten` staat weer op **141**, gelijk
aan de ongewijzigde norm. De normpoort heeft geen inhoudelijke verslechtering
gevonden; vóór vastlegging meldt zij uitsluitend terecht dat registers uit een
vuile werkboom niet reproduceerbaar zijn. DG-CI-44 gebruikt nu de reeds
gedocumenteerde volledige contractgrens van 60 minuten voor dezelfde
fail-closed Experience-a11yscan. De snelle contract- en inventarisproeven
sluiten **440/440** groen. De daadwerkelijke volledige producent blijft een
verplichte CI-tegenproef en wordt niet door deze lokale contractproef vervangen.

De door deze reparaties geraakte `BEWIJS.md`-, taal- en gebruikersbeeld-
afdrukken zijn uitsluitend met hun bestaande producenten vernieuwd. De
inhoudelijke taalproef sluit **27/27** groen. Na die afleiding sluit
`npm run check` volledig groen; zij blijft eerlijk melden dat **912**
APPWERKT-bewijzen voor alle 114 apps verlopen zijn. Er is geen APPWERKT- of
Experience-bewijs administratief groen gemaakt.

**Meetstand herstelronde 17.** Releaseblokkerende bronoorzaken: **0 lokaal
bekend; DG-CI-44 en de volledige foutboom vereisen de nieuwe GitHub-CI-run**.
Bewezen afgesloten sinds de vorige meting: **4** (DG-CI-40 tot en met
DG-CI-43); voor DG-CI-44 is de gerichte contractreparatie groen maar het
integrale bewijs nog open. Nieuwe regressies: **0 in 126 geraakte units, 1 echte
gezinsflow, 440 Experience-contractcontroles, 27 taalproeven en de volledige
statische poort**. Nog niet uitgevoerde verplichte controles: **de volledige
GitHub-CI op de nog vast te leggen herstelcommit; de zes eerder geblokkeerde
vervolgcontroles hebben daardoor nog geen geldig nieuw oordeel**. APPWERKT:
**0/114 actueel geldig; 912 bewijzen zijn terecht verlopen**.
EXPERIENCEWERKT: **0/316 schermen en 0/3360 voorwaarden als volledige vrijgave
gekwalificeerd**. Actuele vastgelegde bron vóór deze herstelcommit:
`adbd9e8204398bef04324df52adfc28c2d4e2fff`. Eerstvolgende blokkade: **de
herstelcommit vastleggen, de norm op de schone boom herhalen en alle verplichte
GitHub-jobs zonder verdere bronwijziging volledig laten uitlopen**. Deep Green:
**GEBLOKKEERD**.

### Achtste onveranderlijke CI-nulmeting — 11 november 2026

De volledige verplichte CI is zonder tussentijdse bronwijziging uitgelopen op
PR-head `fb3793d1f07f2b515e18daa0b6420b0a0ec9d623`. De hoofd-CI is run
`43007368857`; Desktop- en mobielstandaard is run `43007368802`; CodeQL-run
`43007368785` en lokale kwalificatie-run `43007369014` sloten groen. De rode
logs van iedere primaire deeljob zijn volledig verzameld voordat broncode is
gewijzigd.

De foutboom bevat vier unieke primaire oorzaken. De rode totaaljob is een
afgeleid oordeel en telt niet als afzonderlijke oorzaak.

| ID | Soort | Primaire oorzaak | Getroffen controles | Herstelrichting |
| --- | --- | --- | --- | --- |
| DG-CI-45 | verlopen bouwafleiding | `public/sw.js` draagt cache-identiteit `rtg-app-f569bb6f`, terwijl de actuele shell volgens de bestaande build `rtg-app-d5a15bae` vereist. De normpoort is inhoudelijk groen en faalt pas op de reproduceerbaarheidsdiff; dezelfde afwijking breekt de offline-shellunit. | norm/build; unitscherf 1 | Draai uitsluitend de bestaande buildproducent, leg de actuele cache-identiteit vast en bewijs build-idempotentie plus beide offline shells. |
| DG-CI-46 | verlopen Experience-inventaris | `EXPERIENCEWERKT.json` is niet byte-exact uit de actuele app-, scherm-, signature- en interactie-inventaris afgeleid. De fout maakt geen Experience-bewijs groen; het register blijft fail-closed. | unitscherf 3 | Leid het register opnieuw af met de bestaande producent en bewijs byte-exactheid en ongewijzigde noemers. |
| DG-CI-47 | contract- of productafwijking in Edge-blikveld | De echte browserproef ontvangt op het losse Living-scherm leespad `['living','pagina']`, terwijl het vastgelegde contract `['living','route']` vereist. Alle overige schermtoetsen in scherf 5 slagen. | schermscherf 5 | Bepaal aan broncontract en geschiedenis welke term eigenaar is; herstel vervolgens product of toets zonder de context- of privacynorm te verzwakken. |
| DG-CI-48 | Experience-producent bereikt geen bruikbaar eindoordeel | De mobiele `experience:prove`-run sluit alle voorafgaande producenten groen, maar `screen-accessibility` eindigt na circa 60 minuten met `FAILED (0 tests)`. Daardoor ontbreekt een routegebonden toegankelijkheidsmeting; de Experience-selectie blijft terecht `INCOMPLETE`. | mobiel 390 | Onderzoek proceslevenscyclus en uitvoertijd binnen de bestaande producent. Lever een expliciet fail-closed resultaat en sluit de volledige routeproef binnen de CI-capaciteitsgrens, zonder routes of normen te schrappen. |

In de hoofd-CI sloten 24 jobs groen. Vier primaire jobs waren rood; de
samengestelde totaaljob was afgeleid rood. Acht jobs werden overgeslagen: de
drie incrementele jobs zijn volgens het full-runcontract bewust niet van
toepassing; de volledige verzameljob en vier downstream bewijs-/publicatiejobs
werden door rode afhankelijkheden niet uitgevoerd. In de mobiele workflow
werd de opvolgende actuele-inventariscontrole niet uitgevoerd na DG-CI-48.
Daarmee zijn **zes verplichte vervolgcontroles** nog niet uitgevoerd. WebKit,
desktop 1440, CodeQL, lokale kwalificatie, statisch/PostgreSQL, adversarial
autorisatie, dependencycontrole, containerstart, AST-grens, alle ijkingen,
unitscherven 2 en 4, schermscherven 1 tot en met 4 en alle
toegankelijkheidsscherven sloten groen op dezelfde bronstand.

**Meetstand vóór herstelronde 18.** Releaseblokkerende bronoorzaken: **4**.
Bewezen afgesloten sinds de vorige meting: **DG-CI-40 tot en met DG-CI-44
blijven gesloten in de actuele CI**. Nieuwe regressies: **0 als productregressie
bewezen; DG-CI-47 vereist broncontractonderzoek**. Eerder verborgen fouten
ontdekt: **0 aanvullende**. Nog niet uitgevoerde verplichte controles: **6**;
daarnaast blijven APPWERKT-herkwalificatie, EXPERIENCEWERKT inclusief
menselijke proeven, security/finance/load,
staging/back-up/herstel/rollback/incidentrespons en twee onafhankelijke
eindruns open. APPWERKT: **0/114 actueel geldig; 912 bewijzen zijn terecht
verlopen**. EXPERIENCEWERKT: **0/316 schermen en 0/3360 voorwaarden als
volledige vrijgave gekwalificeerd**. Eerstvolgende blokkade: **DG-CI-47 aan het
broncontract toetsen, daarna DG-CI-45 en DG-CI-46 met hun bestaande
producenten vernieuwen en DG-CI-48 binnen de bestaande Experience-producent
structureel sluiten**. Deep Green: **GEBLOKKEERD**.
### TravelOS — eerste federatieve softwareketen, 11 november 2026

**Bron:** `22171d7d9ca1f7918c82be268f1e02bd350b8538` plus de lokale
implementatiewerkboom op `codex/personalos-civilis-afbouw`. Dit is geen
kwalificatie van een onveranderlijke kandidaat en geen uitspraak over main of
productie. De implementatiekaart en resterende ontwerpverbindingen staan in
`TRAVELOS-UITVOERING.md` paragraaf 15. Er is geen tweede bewijsregister gemaakt.

**Daadwerkelijk aangesloten:** dezelfde contractkern binnen het bestaande
reisbureau, reisAanvragen-opslag, persoonlijke account-/kantoor-/staffpoorten,
tenantregister en RTG Pay. Reiziger, RTG-kantoor, onafhankelijk bureau en
aanbieder gebruiken hun bestaande schermen. Offerte, akkoord, afzonderlijke
acceptatie, inning en leveringsverklaring hebben afzonderlijke standen. Een
gezamenlijke zaakversie voorkomt lost updates; duurzame ontvangst- en
economische sleutels begrenzen retries. Het oude RTG-reisbureau kan geen
partnerketen lezen, wijzigen of via een volledige-lijstschrijver verwijderen.

**Bij deze implementatie gevonden en hersteld:**

- De klassieke reisbetaling kon haar bedrag uit een gewijzigde catalogus
  reconstrueren. De aanvraag bewaart nu de prijsgrond; onbekende legacygrond
  wordt geweigerd in plaats van verzonnen.
- Gelijktijdige innings-/wijzigingshandelingen en een crash tussen boeking en
  projectie konden uiteenlopen. De bestaande aanvraag- en geldcollecties
  krijgen transactionele claims en stabiele projectie-identiteiten.
- De transportcache kon een oude projectie vóór actuele ketenautorisatie
  teruggeven. Alleen de twaalf betreffende routes gebruiken de bestaande
  operatiepad-uitzondering en lezen bevoegdheid/projectie opnieuw.
- Sluiting van een aanbieder na een reeds geboekte betaling met antwoordverlies
  blokkeerde herstel. `pay.boekBekend` sluit alleen bestaand, exact aansluitend
  betaalbewijs aan. Een storing of mismatch verleent nooit toestemming voor
  een nieuwe inning; daarvoor blijven alle actuele controles vereist.
- Levering overschreef de acceptatiereferentie. De opdracht bewaart nu beide
  actor- en tijdgebonden verklaringen; een replay voegt geen tweede bewijs toe.
- Een gesloten/hergebonden verkoper kon nog een offerteakkoord ontvangen.
  Ook de verkoper wordt bij aanvaarden opnieuw gecontroleerd.
- De offerte-UI liet meerregelige voorwaarden toe die de server weigerde.
  Alleen de twee tekstblokken accepteren regeleinden; HTML en overige
  besturingstekens blijven verboden.
- Een werkruimte-export kon onterecht als volledige tenantuitgang worden
  gelezen. De checksum-gedekte scope meldt nu expliciet gedeeltelijke dekking;
  import kan die grens, accountsleutels of nieuwe tenantbinding niet omzeilen.

#### Gerichte regressiemeting

De onderstaande gezamenlijke run sloot met **171/171 geslaagde tests**, nul
overgeslagen en nul mislukt. Het TAP-resultaat staat lokaal in
`artifacts/experience/travelos-regressie.tap`; de testbronnen zijn reproduceerbaar:

```sh
node --test test/reisbureau.test.js test/reisbureau-nazorg.test.js \
  test/reisbureau-thuis.test.js test/reisherkomst.test.js \
  test/reisteruggave.test.js test/reisbetaling-integriteit.test.js \
  test/reisbureau-keten.test.js test/reisbureau-keten-routes.test.js \
  test/reisbureau-keten-vrijgave.test.js test/reisbureau-legacy-isolatie.test.js \
  test/reisbureau-toegang.test.js test/reisbureau-tenantuitgang.test.js \
  test/tenantuitgang.test.js test/tenantherstelproef.test.js \
  test/tenantspine.test.js test/payboeking-bekend.test.js test/payboeking-takken.test.js
```

De kernproeven gebruiken expliciet gesimuleerde Pay-antwoorden en
copy-on-write-opslag voor foutinjectie. Daarnaast draaien de HTTP-spiegelketens
tegen echte lokale servers, SQLite en de bestaande Pay-ledger: RTG Travel en
het onafhankelijke bureau ontvangen ieder hun eigen betaling, drie aanbieders
behandelen uitsluitend hun eigen opdrachten, een herstart bewaart dezelfde
economische beweging en intrekking werkt ook met een herhaalde transportheader.
De klassieke betaalproef gebruikt twee echte serverprocessen op dezelfde
SQLite-database en een derde herstart. De nieuwe Pay-leesproef controleert ook
de echte economische sleutelindex. Motorantwoorden worden in de gerichte
adapterproef gesimuleerd; dit bewijst geen echte motor-/PSP-acceptatie.

Alle ondernemingen, toelatingscontroles, betalingen en providerreferenties in
deze proeven zijn fictieve lokale testgegevens. Een leveranciersverklaring is
geen extern reserverings-, capaciteits- of leveringsbewijs. De extra
agentreview is interne codebeoordeling, geen onafhankelijk securityonderzoek.

#### Browser-, sessie- en visuele regressiemeting

De afsluitende gerichte interfacereeks sloot met **39/39 geslaagde tests**, nul
overgeslagen en nul mislukt. Het lokale resultaat staat in
`artifacts/experience/travelos-browser.tap`. De echte browser was Chromium
**156.0.8078.4**, bij Playwright **1.64.1** uit de bestaande lockfile en
browserinfrastructuur. De bestaande CI-installatieroute gebruikt diezelfde
lockfile; deze lokale macOS-run bewijst geen uitgevoerde Linux-CI-run.

```sh
node --test test/reisbureau-keten.e2e.js test/reisbureau-keten-kantoor.e2e.js \
  test/reisketen-werktafel.e2e.js test/reisketen-sessiewissel.e2e.js \
  test/reisketen-leverancier-sessie.test.js test/reisbureau-ds.e2e.js \
  test/experience-travel.e2e.js test/uitvoer-ds.test.js \
  test/ds-edge-scroll.test.js test/kantoordeuren.e2e.js \
  test/reisbalie.e2e.js test/command-schilderlaag.e2e.js \
  test/levendekleur-ds.test.js
```

Dit is een **gemengde** reeks, niet 39 externe ketenacceptaties. De nieuwe
keten-, kantoor-, offerte-race-, ledenwissel- en schilderlaagproeven gebruiken
een echte browser. De leverancierssessieproef is een gerichte
wrapper-/lifecycle-simulatie; uitvoer- en DS-contracten bevatten ook
DOM-/bronproeven. API-antwoordverlies en vertraging worden doelbewust
uitgelokt; hun bodies komen uit de echte lokale server, niet uit nagemaakte
boekingsbevestigingen. Een tweede tabblad is geen tweede fysiek apparaat.

Bij deze reeks zijn daadwerkelijk hersteld:

- Een late werktafellezing kon een nieuwe offerteversie of een gewiste
  onbevoegde projectie terugzetten. Leesgeneraties en het mutatieslot sluiten
  die race; de tegenproef was vóór herstel rood en daarna groen.
- Oude antwoorden konden een leden-/leverancierswissel overleven. De
  sessiegebonden adapters controleren vóór én na transport; de bestaande
  leverancierswissel verwijdert de oude stationinhoud. De kantoorproef trekt
  de echte sessie in en controleert dat dossier en token verdwijnen.
- De mobiele Meenemen-knop bedekte de laatste reisactie. De bestaande DS
  reserveert nu ruimte; negen echte raakvlakpunten blijven bereikbaar.
- Een levende shell-pseudolaag schilderde over de Command-werkvloer heen.
  De DOM en hit-test waren groen terwijl de screenshot leeg was. De nieuwe
  pixelproef was eerst rood en is na de begrensde DS-correctie groen; de gewone
  inlogachtergrond blijft bestaan. De standaard-Home-opname is ook visueel
  gecontroleerd, zonder vervangende inhoud of extra menuklik.

`npm run build`, de ontwerpsysteemcontrole, `npm run swcache` en de
gecontroleerde websitebeeldopname zijn geslaagd. De afsluitende
`npm run check` sloot met "Alles in orde" nadat de bestaande architectuurkaart
uit de actuele code was gegenereerd. Dat is uitsluitend statische
repositorykwalificatie, geen integrale gedrags- of vrijgaveproef.
Het beeldscript wacht voortaan op de
zichtbare standaard-Home, geladen wereldfoto en afwezigheid van de
overlappende schilderlaag; het vervangt pas na drie geslaagde opnames de beeldset.
Browserversie, bron- en beeldhashes blijven in het bestaande `HERKOMST.json`.
De organisatieopname toont eerlijk de beperkte projectleidersrechten; dat is
geen kwalificatie van een volledig organisatiebrede werktafel.

#### Vrijgave blijft geblokkeerd

De nieuwe contractroutes weigeren buiten de bestaande bewezen lokale
installatiegrens. `afronden` weigert expliciet: financieel aansluiten is niet
hetzelfde als een bedrag op het scherm tonen. Settlement, wijzigingen na
akkoord, gedeeltelijke annulering/refund, externe betaalproviders per tenant,
volledige reisexport, offline noodset/synchronisatie en economische
nul-/nameting zijn nog niet gesloten voor deze contractvorm. Ook echte
leveranciersacceptatie, menselijke Experience-proeven, representatieve
mobiele prestatiemetingen en onafhankelijke security/privacy/financecontrole
blijven nodig.

Geen APPWERKT-app is door deze lokale proeven voltooid verklaard. De bestaande
912 verlopen APPWERKT-bewijzen worden niet overschreven. PersonalOS en Deep
Green krijgen geen GO; twee onafhankelijke volledige runs op dezelfde
kandidaatcommit ontbreken. Er is niets uitgerold.

### TravelOS — betaalgrenzen, nazorg en herstel, vervolg op 11 november 2026

**De eindnorm is niet behaald.** Dit vervolg bouwt op dezelfde lokale werkboom
boven `22171d7d9ca1f7918c82be268f1e02bd350b8538`, niet op een nieuwe vastgezette
releasekandidaat. Het vult de vorige meting aan en vervangt geen volledige
suite, externe acceptatie of menselijke aftekening. PersonalOS-functionaliteit
is niet uitgebreid en geen productiepoort is geopend.

#### Aangesloten en gericht bewezen

- **Identiteit en betaalvrijgave:** de klassieke én federatieve reisinning
  gebruiken de bestaande `onboarding.payGate` en `pay.vrijgavePoort.intern`.
  Een werkelijk ingetrokken verificatie blokkeert nieuwe inning; een ontbrekende,
  falende of dubbelzinnige poort sluit eveneens. Eerste Pay-gebruik veroorzaakt
  geen geneste opslagtransactie. Read-only herstel accepteert uitsluitend een
  reeds geboekte beweging met exact dezelfde economische identiteit, richting,
  centen en referentie. Een onzekere uitkomst opent geen tweede inning.
  Dit bewijst weigering van een nieuw verzoek na intrekking. Het bestaande
  Pay-contract leest identiteit uit de request-snapshot; atomair intrekken
  halverwege een al lopend verzoek is hiermee niet afzonderlijk bewezen.
- **Nazorg in dezelfde zaak en werktafels:** de eigen reiziger vraagt wijziging
  of annulering van onderdelen uit de exacte geaccepteerde offerte. Alleen de
  actuele eigen verkoper antwoordt. Versie, ontvangst en antwoord blijven
  controleerbaar na herstart. Het antwoord verandert geen offerte, opdracht,
  leveringsbewijs, betaalrecord of ledger. Een bronverwijzing is uitdrukkelijk
  een ongeverifieerde verklaring; `juridischGoedgekeurd` blijft `false`.
- **Documentaire reisuitgang:** de bestaande persoonlijke partner- en
  aanbiederslezingen leveren via de bestaande tenantuitgang een checksum-
  gedekt archief van uitsluitend hun zaakbevoegdheid. Verkoopgeschiedenis,
  verklaringen en nazorg krijgen beperkte projecties en zaaklokale actoraliases.
  De aanbieder krijgt geen nazorg- of klantdossier. Import/herexport maakt geen
  actieve reis, nieuwe tenantbinding, oorspronkelijke accountkey of betaalrecht.
- **Geopende sessies herstellen:** offerteconcepten blijven bij netwerkfalen
  en een versieconflict tijdelijk in dezelfde mount; na bronherlezing moet de
  medewerker expliciet herbeoordelen. Er is geen automatische replay of merge.
  Reis-API-antwoorden worden niet als gevoelig offline dossier gecachet.
  Een echte leveranciers-SSE mag de geopende offerte niet opnieuw opbouwen;
  de bestaande werktafel controleert wel opnieuw haar actuele zaaktoegang.
  Ook een succesvolle lege of anders begrensde projectie wist een inmiddels
  onbevoegd dossier. Een ouder, vertraagd antwoord kan dat wissen niet ongedaan
  maken. Opslaguitval sluit vóór transport; andere-tab-sessiewissel wist de oude
  reiswerkplek. Twee late kantoortekenaars houden hun eigen DOM-doel vast en
  tekenen niet meer nadat de sessiedeur dat doel heeft verwijderd.
  De extra interne codebeoordeling vond vervolgens dat een laat kantoorantwoord
  met token A het nieuw opgeslagen token B kon wissen. Beide echte gevallen
  (HTTP 200 en HTTP 401 na intrekking van A) waren eerst rood. De uitlogdeur
  ontvangt nu het afgewezen token en verwijdert alleen datzelfde opgeslagen
  token. De gerichte herhaling met de bestaande sessiegrenzen sloot 5/5 groen;
  B blijft server-side geldig en het oude dossier/concept verdwijnt. Dit is
  gerichte code-/browserkwalificatie, geen onafhankelijke externe audit.

#### Server- en contractbewijs

De herhaalde gerichte serverreeks sloot met **206/206 geslaagde tests**, nul
mislukt en nul overgeslagen, in 56,45 seconden. Lokaal TAP-resultaat:
`artifacts/experience/travelos-regressie-vervolg-2.tap`. De opdracht is de
171-testopdracht hierboven met `--test-concurrency=2` en deze vijf toevoegingen:

```text
test/reisketen-financiele-grenzen.test.js
test/reisketen-financiele-herstel.test.js
test/reisbureau-ketenexport.test.js
test/reisbureau-ketenexport-routes.test.js
test/reisketen-nazorg.test.js
```

De eerste gezamenlijke run bleef **205/206**, vastgelegd in
`artifacts/experience/travelos-regressie-vervolg.tap`: de bestaande negatieve
herkomstproef gebruikte een ongeverifieerd lid en kreeg door de gerepareerde
identiteitspoort 403 voordat zij haar bedoelde 409-grondslagcontrole bereikte.
De fixture doorloopt nu dezelfde bestaande `keurLidGoed` als de positieve proef;
de verwachte 409 en reden zijn niet afgezwakt. Er is een extra vergelijking
toegevoegd die bewijst dat saldo en ledgerhistorie ongewijzigd blijven.

De vijftien extra financiële proeven bestaan uit drie echte HTTP/SQLite-
controles en twaalf expliciet gesimuleerde fout-/herstelgevallen. De zeven
nazorgproeven gebruiken echte lokale HTTP/SQLite en de bestaande ledger,
inclusief verkeerde actoren, vervalste financiële/goedkeuringsvelden,
gelijktijdige vragen, antwoordoverschrijving en herstart. Export wordt zowel
met gerichte kernproeven als met echte HTTP export/import/herexport getoetst.
Alle partijen en externe bronverklaringen blijven fictieve testgegevens.

De bestaande PersonalOS-opdracht met `test/personalos-contract.test.js`,
`test/personalos.test.js` en `test/personalos-experience.e2e.js` sloot daarnaast
met **12/12 groen**, nul skips, in 22,02 seconden. Resultaat:
`artifacts/experience/travelos-personalos-regressie.tap`. Dit is een gerichte
regressiecontrole, geen nieuwe PersonalOS-vrijgave of bewijs voor alle vijf
contexten, echte apparaten en alle Deep Green-gates.

De bestaande mutatie-/ontvangstregressies zijn **60/60 groen**, nul skips:
`test/mutatiecontract.test.js`, `test/dubbeltik.test.js`,
`test/dubbeltikgzip.test.js` en `test/onboarding-ontvangst.test.js`.
Resultaat: `artifacts/experience/travelos-mutatie-regressie.tap`.
De voorafgaande registerproef ontdekte nog een verschil tussen 5.440 actuele
schrijfroutes en de oude inventaris van 5.425. De bestaande inventaris en
afleidgang zijn hergegenereerd, gevolgd door de afzonderlijke vastleggang;
er is geen route buiten de telling geplaatst en geen gedragsbewijs afgeleid
uit alleen de inventaris. De bestaande inventaris meldt nog oude kruisingen
met eerdere metingen; die zijn niet als nieuwe TravelOS-proeven geteld.

#### Afsluitende browser- en broncontrole

Na de laatste sessiereparatie sloot de gezamenlijke gerichte interfacereeks
met **51/51 groen**, nul mislukt en nul overgeslagen, in 207,55 seconden.
Resultaat: `artifacts/experience/travelos-browser-vervolg-3.tap`.
Dit is de bovenstaande 39-testopdracht met `--test-concurrency=2` en deze zeven
bestanden erbij:

```text
test/reisketen-continuiteit.e2e.js
test/reisketen-offline.e2e.js
test/reisketen-sessiegrenzen.e2e.js
test/reisketen-nazorg.e2e.js
test/reisketen-liveconcept.e2e.js
test/reisketen-livecontext.e2e.js
test/reisketen-kantoor-token.e2e.js
```

De werkelijk gebruikte browser was **Chromium 156.0.8078.4**, Playwright
**1.64.1**, gepinde browserrevisie **1248**, op lokale Node **v24.18.0**.
De bestaande gedeelde browserstarter is gebruikt; geen vervangende browser of
afgezwakte norm. De reeks blijft gemengd: echte browser/HTTP-proeven naast de
bestaande wrapper-, lifecycle- en DS-bronproeven. De testduur is geen mobiele
prestatiemeting. Meerdere browsercontexten zijn geen twee fysieke apparaten;
geopend-schermherstel is geen koude offline noodvoorziening.

De twee eerdere gezamenlijke runs van 49/49 staan in
`travelos-browser-vervolg.tap` en `travelos-browser-vervolg-2.tap`. Zij tellen
niet als kwalificatie van de latere reparatie. Extra gerichte tegenproeven en
codebeoordeling vonden fouten die die eerdere groene reeks nog niet afdekte;
alleen de laatste reeks omvat ook de twee A/B-tokentegenproeven. De
diagnostische eigen `pageerror`-luisteraar is verwijderd volgens het bestaande
testcontract; de centrale `letOpFouten` en lege-foutenasserties bleven intact.

De drie bestaande websitebeelden zijn opnieuw uit echte lokale schermen
opgenomen en visueel bekeken; browser-, bron- en beeldhashes staan in het
bestaande `public/images/start/app-schermen/HERKOMST.json`. Er is geen
vervangend demo-ontwerp getoond. De organisatieopname blijft bewust beperkt
tot de bestaande projectleidersrechten. `npm run build`,
`npm run websitewaarheid:controle`, `npm run ontwerpsysteem:controle` en
`npm run swcache` zijn op de afsluitende bron geslaagd. Een eerdere
ontwerpsysteemrun kruiste een gelijktijdige build en vond een tijdelijk
ontbrekend gegenereerd bestand; die run is ongeldig en is na de build volledig
herhaald, niet als groen geteld.

Ook de afsluitende `npm run check` eindigde met **Alles in orde**, exit 0.
De voorafgaande twee meldingen (de diagnostische foutluisteraar en de
verouderde FUNCTIES-afdruk) zijn via de bestaande helper en generator
gecorrigeerd; geen huisregel of uitzondering is gewijzigd. `git diff --check`
is eveneens groen. De huiscontrole meldt nog **912 vervallen APPWERKT-
bewijzen** en kwalificeert geen gedrag of productie. Dat is geen vrijgave.

#### Onveranderde vrijgavegrens en benodigde besluiten

`npm run afbouw:oordeel -- --eis-bewezen` gaf **ONBEWEZEN, 0/4**, exit 1:
het volledige suitebewijs hoort bij `816906a8`, en het vereiste bewijs voor
schermsuite, releasepoort en stagingrepetitie ontbreekt. Dit oordeel leest
commitbewijzen en kwalificeert de vuile werkboom niet alsnog. De bestaande
APPWERKT-inventaris weigerde eveneens op de ongecommitte bron te schrijven;
er is geen override gebruikt om er een geldige uitslag van te maken.

De betaal-/annuleringscontracten van beide echte pilots, de transactiegebonden
juridische rollen, bevoegde financiële actoren en echte provideracceptatie
zijn niet aangeleverd. De eigenaar heeft beide pilots gekozen, niet hun
verplichtingen ondertekend. De klassieke RTG-teruggave uit de eigen kas en
inkomende leveranciersfacturen zijn geen bevoegdheid om partnergeld uit te
betalen. Uitgevoerde wijziging, refund, settlement en reconciliatie blijven
daarom geblokkeerd; een getypte nazorgbron mag die grens niet opheffen.

Daarnaast blijven volledige tenantuitgang inclusief sluiting/bewaring, een
veilige koude offline noodset, economische nul-/nameting, representatieve
mobiele prestaties, menselijke Experience-proeven, onafhankelijk
security/privacy/financeonderzoek en twee volledige geldige runs op dezelfde
kandidaat open. Geen testnorm is verlaagd, geen app voltooid verklaard en geen
uitrol uitgevoerd. De volgende financiële implementatie vraagt eerst de
goedgekeurde pilotstukken en hun bevoegde eigenaar, niet een nieuwe GO-vlag.

### TravelOS — offlinegrens, veilige import en meetbare werktafel, 11 november 2026

**Vrijgave blijft NO-GO.** Dit vervolg staat nog steeds in de lokale werkboom
boven `22171d7d9ca1f7918c82be268f1e02bd350b8538`. Geen nieuwe app, tweede
reisbackend, nieuw bewijsregister, contractgoedkeuring of productie-uitrol.
Het bestaande APPWERKT-register is in deze ronde niet opnieuw groen gezet.

#### Gerepareerde grenzen, met eerst falende tegenproeven

- **Geen reisautoriteit uit een oude Zaakdoos-kopie.** De eerste twee
  tegenproeven faalden: het doosjournaal accepteerde persoonlijke reisroutes
  en een koude doos gaf een oude reisprojectie met HTTP 200 terug. De nieuwe
  `server/kern/zaakdoos/reisketen.js` weigert alle vijftien bestaande
  contractroutes met 503/no-store als de eerdere online proxy niet heeft
  geantwoord. De poort staat vóór antwoordcache, handlers en journaling.
  De padselectie komt uit het bestaande `idemsleutels-reisketen`-contract;
  `ontvangst-operatiepad` en het journaal delen diezelfde afbakening.
  Ook een vroeger correct ondertekende reisjournaalregel wordt niet
  nagespeeld. De proef controleert ongewijzigde SQLite-reisdata, geen
  reisjournaal, gewone online herlezing én een werkelijk werkende cloudproxy
  die na lijnuitval niet lokaal terugvalt. Dit is veilig weigeren, niet de
  nog ontbrekende koude offline noodset.
- **Import weigeren vóór gedeeltelijke opslag.** Van de negen nieuwe
  import-/levensloop-kernproeven waren er vóór reparatie zeven rood.
  `tenant/uitgang-validatie.js` controleert JSON-vorm en diepte,
  prototypevelden, unieke catalogussoorten, werkelijke aantallen, checksums,
  ledenvormen en de bestaande documentaire scope. `uitgang-reis.js`
  weigert onleesbare reisrecords. Correcte import/herexport blijft werken;
  oude accountkoppelingen, sleutels en moederbinding worden niet geactiveerd.
  Echte HTTP-tegenproeven vergelijken SQLite-waarden én versies vóór/na
  iedere geweigerde import.
- **Geen onware vernietigingsverklaring.** `tenant/uitgang-reisgrens.js`
  stopt de bestaande vernietigingshandeling bij eigen federatieve
  verkoop-, offerte- of leveringshistorie. Een onleesbare bron sluit met
  503; een bekende maar niet gedekte geschiedenis met 409. Er wordt geen
  gedeeld contract gewist, nieuwe termijn opgelegd of exportrecht verleend.
  Een echte HTTP-/SQLite-proef herstart met de bestaande testklok na
  31 dagen: de bewaartermijn is verstreken, maar werkruimte, tenantstand en
  reisdata blijven ongewijzigd; verlopen sessies worden niet hersteld.

Een afzonderlijke interne codebeoordeling vond nog dat `offerte: false`,
`0` of `''` als afwezig kon worden behandeld. Dat is gecorrigeerd met een
expliciete aanwezigheidstoets en drie regressiegevallen. Deze beoordeling
is geen onafhankelijke externe security-/privacyacceptatie. De bestaande
hoofdlettergevoelige online proxy blijft ongewijzigd: niet-canoniek
`/API/...` op een doos sluit veilig, ook wanneer de cloud bereikbaar is.

De gerichte Zaakdoos-, vrijgave- en bestaande journaalreeks sloot eerst
15/15 groen; daarna slaagde ook de toegevoegde echte online-proxy/uitvalproef.
De finale import-/levensloop-/exportgroep sloot afzonderlijk met **65/65**,
nul mislukt en nul overgeslagen, in 17,9 seconden:

```sh
node --test test/tenantuitgang-validatie.test.js \
  test/tenantreis-vernietiging.test.js test/tenantreis-vernietiging-routes.test.js \
  test/reisbureau-ketenexport.test.js test/reisbureau-ketenexport-routes.test.js \
  test/reisbureau-tenantuitgang.test.js test/tenantuitgang.test.js \
  test/tenantherstelproef.test.js test/tenantspine.test.js
```

Dit mengt geïsoleerde kernproeven met echte lokale HTTP/SQLite-proeven.
Fictieve accounts, leveranciers en testklok leveren geen extern of juridisch
operationeel bewijs. De productmodules van deze reparaties blijven onder
10 KB; bestaande uitzonderingen elders zijn niet verruimd.

#### Echte federatieve werktafel meten, niet de oude reismodule

De bestaande oudere TravelExperience-proeven raken niet vanzelf de nieuwe
`/api/reisbureau/keten`-route. Daarom meet
`test/reisketen-prestatie.e2e.js` het bestaande Reisbureau-scherm met echte
lokale HTTP/SQLite en de huidige gedeelde Chromium-starter, zonder
transportintercept of nagemaakte API-antwoorden. De hulpcode staat uitsluitend
onder `test/lib/reisketen-prestatiemeter.js`, niet in de productruntime.

Per profiel worden één verse browsercontext en twintig warme herlezingen
gemeten. Halverwege verandert de echte bronofferte van versie 1 naar 2;
de proef vergelijkt ref, versie, voorwaarden en offertehash, controleert
bruikbare acties en telt precies 21 bronverzoeken. Geen horizontale overloop
of browserfouten. De DOM-/framegrens is niet hetzelfde als zichtbare content
onder de vouw: de koude bereikbaarheidsmeting omvat expliciet de benodigde
scroll en controleert raakvlak, zichtbaarheid en bedekking.

De afsluitende herhaalcapture is **2/2 groen**, nul skips, in 30,62 seconden.
Een eerdere capture kruiste kort een eigen indexgenerator en is niet als
afsluitende meting gebruikt. De herhaling draaide zonder andere tests vanuit
deze taak; exclusief gebruik van de hele computer is niet gegarandeerd.

| Meting | Lokale desktop | Mobiele simulatie |
|---|---:|---:|
| Document → bereikbare offerte, inclusief scroll | 286,4 ms | 1.858,8 ms |
| Warme klik → actuele bronkaart + twee frames P50/P95/P99 | 47,0 / 48,3 / 55,4 ms | 195,4 / 317,1 / 341,2 ms |
| HTTP-verzoek → volledig antwoord P95 | 10,5 ms | 232,1 ms |
| Antwoord → bronkaart + twee frames P95 | 45,1 ms | 27,3 ms |
| FCP | 168 ms | 1.028 ms |
| Waargenomen LCP-kandidaat | 240 ms | 1.188 ms |
| JS-heap op eindmoment | 4.003.876 bytes | 3.996.736 bytes |

Mobiel betekent **390×844, CPU×4, 150 ms netwerklatentie, 1,6 Mbps download
en 0,75 Mbps upload** op dezelfde computer, geen fysiek mobiel apparaat.
Koud betekent een verse browsercontext, geen koude server/OS-cache.
P99 bij twintig monsters is het maximum, geen stabiele populatieschatting.
INP en CLS zijn expliciet **NIET_GEMETEN**; database- en autorisatiekosten
zijn niet afzonderlijk uitgesplitst. Geen prestatienorm, APPWERKT-status of
Experience-vrijgave volgt uitsluitend uit deze cijfers.

Ruwe monsters, definities, machinegegevens en bronbinding staan in de bestaande
artefactmap: `artifacts/experience/reisketen-prestatie.json` en
`artifacts/experience/reisketen-prestatie.tap`. Chromium **156.0.8078.4**,
revisie **1248**, Playwright **1.64.1**, Node **v24.18.0**. De bestaande
Experience-bronvingerafdruk bleef vóór/na gelijk:
`73ae065e6e8e566f017761e7098b2d5bf13904c33e5c9a6b0321c2180ef01a01`.
De stempel vermeldt terecht `boomVuil: true`; dit is geen schone kandidaat
en geen uitgevoerde Linux-CI- of fysieke-apparaatkwalificatie.

#### Brede herhaling en vrijgave

De uitgebreide gezamenlijke herhaling met `--test-concurrency=2` is **niet
groen**. Het resultaat blijft bewaard in
`artifacts/experience/travelos-grenzen-vervolg.tap`: meerdere echte
testservers bereikten de bestaande gezondheidsgrens niet, met gerapporteerde
hostbelasting van circa 2,3 tot 5,6 maal het aantal kernen. De eigen
overlappende broncontrole en vervolgens de brede run zijn gestopt. Dat
maakt de eerdere gerichte groene uitkomsten niet tot een geslaagde volledige
herhaling. Het is evenmin zelfstandig bewijs dat alle fouten uitsluitend
omgevingsproblemen zijn. Time-outs en testnormen zijn niet verruimd.

De build is geslaagd. De eigen volledige huiscontrole is onderbroken en mag
voor deze bron dus niet als groen worden opgevoerd. Het opnieuw gelezen
`npm run afbouw:oordeel -- --eis-bewezen` blijft **ONBEWEZEN, 0/4**, exit 1:
het oude suitebewijs hoort bij `816906a8`; schermsuite, releasepoort en
stagingrepetitie ontbreken. De eerder genoemde contractuele, financiële,
menselijke en onafhankelijke externe kwalificatieblokkades blijven ongewijzigd.
Geen merge, nieuwe vrijgave of uitrol uitgevoerd.

#### Herstel van de samengevoegde kandidaat, 11 november 2026

De gezamenlijke kandidaat is na de eerdere brede onderbreking structureel
hersteld. `kernlaag2` en `kernlaag4` zijn op reisbureau- respectievelijk
bedrijfsmaatgrens gesplitst; de federatieve routes gebruiken de bestaande
`reisbureau`-facade. De ratels staan daardoor weer op `dbDeuren 464`,
`kernBreedte 1695` en `kernGedeeld 260`. Vier door de bundel gegroeide modules
zijn weer onder de omvangwaarschuwing; de meter verbetert van 350 naar 349.

De gerichte functionele herhaling sloot **90/90 groen**. De daaropvolgende
mutatiecampagne mat de 33 nieuwe toetsen: alle 33 zakten; de twintig toepasselijke
servertoetsen zakten ook in de scherpe ronde op de inhoud. `MUTATIES.json` en
`BEWIJS.md` zijn uit die campagne vernieuwd. Dit vervangt niet de volledige
lokale CI-, release- en stagingpoort; die worden hieronder pas groen genoemd na
een nieuwe, brongebonden eindrun.

#### Volledige kandidaatcontrole en gerichte reparaties, 11 november 2026

Op de schone bron `67a7d688119582d54323724310f09117b0a0b475` zijn de
voltooiproef (114 apps, 342 gesloten kernproeven), IDOR-proef en volledige
rolproef opnieuw uitgevoerd. De rolproef deed 9.421 pogingen op 4.540 routes:
geen verkeerde rol kwam binnen, geen lekkende weigering of blijvende wijziging,
en nul onbeslist. De zeven niet expliciet door de voltooiproef onderzochte
actorgrenzen zijn daarmee niet achteraf als eigen voltooiproefbewijs gelabeld.
De keuring en normcontrole slaagden eveneens op deze bron; dit zijn afzonderlijke
controles, geen volledige softwarevrijgave.

De volledige Linux-CI `43104350250` is **rood**. Zij vond verouderde afgeleide
registers, de gewijzigde documentenkaart/startomvang, een verloren
ritmigratieverwijzing, een misleidende gratis-accountweigering, ontbrekende
bronverwijzingen aan drie reisgeldvormen en twee browserbevindingen. PostgreSQL,
toegankelijkheid, containerstart en adversarial controles slaagden binnen die
run, maar maken de rode suite niet groen. De afzonderlijke Beproeving
`43106103309` is eveneens **rood**: de rolronde had een te klein pogingenbudget
en miste eigen fixturecontroles; daarnaast overschreed de event-loopmeting
(137,7 ms) haar bestaande norm (97,9 ms). Geen van deze grenzen is versoepeld.

De gerichte reparatie bewaart nu een expliciete opgegeven productreferentie met
gecontroleerde leverancier-/organisatiebinding, van offerte via levering tot
eigen leveranciersprojectie en export. Dat is geen liveboekingsbewijs of
economische classificatie. Nieuwe offertehashes blijven onafhankelijk
herberekenbaar; historische offertes krijgen geen extra hashvelden. Vervalste
bronvelden geven geen recht op andermans opdracht. De kern-, toegang-,
vrijgave- en exportgroep is 54/54 groen. De echte HTTP/SQLite-keten- en
exportgroep is 11/11 groen, inclusief een echt geregistreerd gratis account:
de bestaande toegangsgrens blijft staan, de tekst noemt nu eerlijk het
vereiste betalende lidmaatschap.

De ritmigratiemeter herkent de doorgegeven `data.rides`-lezer op zijn nieuwe
plek; er is geen historische lezer als verdwenen winst weggeschreven.
Documenttoevoegingen staan los van de bevroren oorspronkelijke blokken en de
start blijft onder de ongewijzigde omvanggrens. Die twee controlegroepen
sluiten 18/18 groen. Bron- en bewijsregisters moeten na afronding van alle
reparaties opnieuw op de dan bevroren kandidaat worden afgeleid en beproefd.
De bovenstaande oudere groene deelproeven zijn geen groenbewijs voor latere
bronwijzigingen. Geen merge, productieclaim of uitrol volgt uit deze tussenstand.

De E3-rolcontrole in de Beproeving doorloopt nu standaard de volledige
aangeboden inventaris. Een expliciet kleiner budget blijft rood/onvolledig.
De bestaande positieve fixtures worden na de destructieve storm maar vóór de
toestandsijking opgebouwd. De bestaande meting bewaart alle routestatussen,
ook de onbesliste; een lekkend antwoord blijft een rode bevinding met route,
rol, status en categorie, zonder het antwoord of credentialfragment opnieuw
te publiceren. De canarieregressie heeft die oude lekregistratie eerst rood
aangetoond. De gerichte rol-/instrumentgroep sluit 49/49 groen, inclusief twee
echte HTTP-proeven met elk 17 kruispogingen en acht positieve fixtures.
Stormduur, workers en prestatielatten zijn ongewijzigd; de eerdere
event-loopoverschrijding is hiermee niet als opgelost aangemerkt.

Het afbouwoordeel las eerder alleen `geslaagd: false`, terwijl de volledige
suite haar resultaat onder `gemeten.groen` schrijft. Daardoor kon een rode
suite als geleverd meetellen. Vier nieuwe negatieve regressies maakten dit
aantoonbaar. De lezer vereist nu de werkelijke positieve boolean, een schone
bronstempel en de bestaande integriteitsratel voor de volledige TAP-telling.
De afbouw-, registerratel- en productiestatusgroep sluit 58/58 groen, nul skips.
Een gezamenlijke herhaling van document-, reis-, HTTP- en rolcontroles sluit
daarnaast 78/78 groen; dit is een gerichte selectie, niet de volledige suite.

De cookiecontroller reserveert tekstvergroting direct in de bestaande
MutationObserver-microtask. De negatieve browserproef toonde eerst de oude
te kleine reservering; de herhaling toetst ook de werkelijk bereikte tekstmaat
en afgeronde CSS-overgangen. De cookie-/Edge-selectie sloot 37/37 groen.
De aparte mobiele headerbevinding bleek een meetrace: de wereldlaadlaag houdt
een al gemonteerde kop terecht verborgen totdat haar presentatie gereed is.
De test wacht nu op dat bestaande contract en zichtbaarheid, met ongewijzigde
timeout en stabiliteitsduur. Een fixture met de echte laadlaag bevestigt dat
de oude predicate de verborgen kop accepteerde en de nieuwe niet.

Bij het opnieuw vastleggen van de drie echte website-appbeelden werd dubbele
partnerchrome zichtbaar. De leverancier laat nu de bestaande WerkOS-regel
over het verborgen tabmodel beslissen en sluit de oude merkbalk op de bestaande
headerowner aan. Actor- en meldingsbediening blijven binnen de sessiepoort;
zij worden niet naar de globale kop buiten die grens verplaatst. De uitgebreide
schilgroep sloot 71/71 groen, inclusief echte leverancierssessies op 390 en
1440 px, tabwissels, meldingen en gebruikerswissel. De rechtenmelding bij de
organisatieproeffiguur blijft staan: projectleider geeft geen klantrecht,
en een screenshot is geen reden om bevoegdheden te verruimen.

De laatste visuele hercontrole vond nog een oude universele padding-reset
die de bestaande DS-inhoudsruimte overschreef. Die reset en de ongebruikte
oude identiteitsstijlen zijn verwijderd; zaaknaam en type/plaats staan nu op
eigen regels binnen de sessiepoort. Een geometrische regressie toetst de
zijruimte op mobiel en desktop. De afsluitende cookie-/Edge-browserselectie
is 47/47 groen, zonder skips; de ontwerpsysteemcontrole vindt nul schendingen.
De aparte actuele rol-/Edge-selectie was 51/51 groen. Dit blijven gerichte
regressies, geen vervanging voor de volledige kwalificatie van de kandidaat.

Op broncommit `c4c453ab8672eae89b6b5b3d6f7ab0f40daff1bf` zijn de bestaande
bronregisters opnieuw afgeleid. De verse schrijfanalyse gaat daarbij vóór de
routevergelijking: alle 4.915 vergelijkbare routes stemmen overeen, zonder
verouderde verschillen of tegenspraak, op een routerinventaris van 5.573.
De registerregressies sluiten 89/89 groen, zonder skips. De bundelindex en
Commerce-afdruk zijn eveneens door hun eigen producent bijgewerkt; `NORM.json`
is ongewijzigd. Experience blijft uitdrukkelijk `NOT_TESTED`: een actuele
inventaris bewijst geen menselijke beoordeling of volledige uitvoeringsronde.

#### Technische eindronde en uitrolvoorbereiding, 12 november 2026

De eigenaar verduidelijkt de opdracht: volledig technisch groen en klaarmaken
voor uitrol; geen daadwerkelijke uitrol of integratie naar main. De bron- en
registerkandidaat is `b7f2fee9e5f90741cb73a1a32a954015a47a9f59`. De statische
huiscontrole en ongewijzigde normcontrole zijn groen. Volledige CI
`43118242096`, diagnostische performanceronde `43118243625` en een nieuwe
lokale voltooiproef zijn gestart. Gestart is geen geslaagd eindbewijs; de
profileronde is bovendien uitdrukkelijk geen prestatievrijgave.

Voor uitrol blijft `deploy/NATIVE.md` het bestaande draaiboek voor de Mac-host.
Staging met synthetische gegevens vervangt geen echte providerwerking of een
bewezen terugkeer naar een andere bekende goede release. De bestaande native
poort vraagt `READY`, terwijl de geldconfiguratie expliciet meldt dat een
productie-uitbetaalprovider nog ontbreekt (`server/config/productie-geld.js`).
`READY_ZONDER_RAIL` mag niet stil als geautoriseerde native productieroute
worden gepresenteerd. Providerkeuze, echte hostconfiguratie, getekende vorige
release en de gescheiden vrijgavebevoegdheden blijven uitrolvoorwaarden.
Er zijn geen productiegeheimen ingevuld, geldwegen geopend of hostverwijzingen
omgezet. De technische kandidaat wordt onafhankelijk daarvan verder getoetst.

De volledige ronde op `b7f2fee` is niet groen verklaard. De voltooiproef vond
in de Vandaag-keten een echte daggrensfout: na middernacht in de huiszone
vergeleken gezondheidsonderdelen nog met de UTC-datum. Gewoonten, metingen,
gemoed en Life gebruiken nu de bestaande huiskalender, ook voor kalenderdagen
over de zomer-/wintertijdgrens. De gerichte HTTP-/daggrensgroep sluit 54/54
groen en de afzonderlijke Vandaag-voltooiketen sluit alle onderdelen, inclusief
opslag, herstart en herstel. Die deelproef overschrijft het rode volledige
register niet. Een gelijksoortige leverancierslogboekfout is op dezelfde
bestaande kalenderbron hersteld; de HTTP-/daggrensgroep sluit 13/13 groen.

De diagnostische storm vond geen verkeerde positieve rolantwoorden, maar
wel een onbesliste domeinfixture en een oplopende alertteller. De domeinfixture
gebruikt nu een eigen bestaande website wanneer de leverancier zijn maximum
al bereikt heeft, zonder ontwerp te overschrijven of de limiet te verruimen.
Tijdafhankelijke alertpresentatie is geen stabiele toestandsvingerafdruk: de
rolproef vergelijkt nu expliciet de broninhoud van de bestaande signalenmaker,
met effectieve beleidswaarden en zonder klok/alerttekst. De telling blijft als
waarneming bewaard. Alleen een manager kan de bronstempel expliciet opvragen;
een ontbrekende of ongeldige stempel blokkeert de meting. Gewijzigde broninhoud
bij gelijke aantallen blijft rood. Het bereik heet `zaakcommand-signalen`,
behoudt de bestaande gastinboxgrens en claimt geen volledige databankdekking.
De gezamenlijke echte HTTP-/rol-/bronstempelgroep sluit 62/62 groen, nul skips.

Alle vijf browserdelen van CI `43118242096` zijn geslaagd; drie unitdelen
zijn afgekeurd. Naast de logboekfout betroffen de bevindingen verouderde
afgeleide documentgetallen, CODEWERELD, routedekking en twee nieuwe fixtures
die nog op het algemene load-event wachtten. De eigen registerproducenten
herstellen de documentafleidingen. De Edge-fixtures wachten op DOM, werkelijke
stylesheets en het bestaande versiecontract; de volledige Edge-selectie
sluit 31/31 groen. De oorspronkelijke prestatielatten blijven staan. De
profileronde met p99 233 ms en event-loop 135,2 ms is diagnostiek, geen
prestatievrijgave. Een nieuwe schone volledige kwalificatie blijft nodig.

De daaropvolgende bronkandidaat is
`5d400d11060b6336340b1605243f533e397332fd`. De nieuwe lokale IDOR- en
rolronde vinden geen nieuwe lekken, verkeerde positieve antwoorden of
rolmutaties; de rolronde voert 9.421 pogingen uit met alle acht fixtures
geslaagd en nul onbesliste antwoorden. De liegronde sluit 114/114 bewezen.
De bronregisterregressies sluiten 96/96 groen. De huiscontrole is groen nadat
de eigen FUNCTIES-producent het werkelijke aantal toetsbestanden bijwerkt.
Dit zijn deelresultaten: de volledige voltooiproef en uiteindelijke
samengestelde kwalificatie zijn daarmee niet vervangen.

De routedekking is afzonderlijk herleid uit de vijftien werkelijk uitgevoerde
routejournaals van CI `43118242096`, op exact diens broncommit `b7f2fee`.
Voor elk journaal zijn de GitHub-artifactbytes, digest, uploadstap en
bronidentiteit gecontroleerd. De ongewijzigde dekkingsproducent meet daarmee
5.573/5.573 routes, nul gaten; de actuele route-/FUNCTIES-regressies sluiten
14/14 groen. Dit zijn uitsluitend routewaarnemingen uit een afgekeurde CI-run,
geen bewijs dat de aangeraakte routes correct werkten. De mislukte unitdelen
blijven mislukt; er is geen groen CI- of OUTPUT-bewijs van gemaakt. Het
afzonderlijke waarnemingsdossier heet `COVERAGE-OBSERVATIONS-ONLY.json`, met
`qualification: NOT_PASSED` en `outputProof: false`. De normale
OUTPUT-collectiepoort is niet gewijzigd of omzeild.

De niet-geprofileerde performanceronde `43123586093` op `5d400d` sluit de
correctheidsstorm wel: 567 verhalen slagen, 8.164 verkeerde-rolpogingen leveren
geen lekken of mutaties, geen server-5xx en geen onbereikte eindpunten. De
gewijzigde alertteller verandert de stabiele bronstempel niet. De
prestatievrijgave blijft echter rood: p99 is 144 ms bij een grens van 144 ms,
maar de event-loop-p99 is 116,4 ms bij de oorspronkelijke grens van 64,8 ms.
De bronoorzaak wordt gericht onderzocht in onnodig volledige opslag tijdens
financiële bundels. Herstel mag de duurzame bevestiging, FULL-synchronisatie,
idempotentie, herstel na crash of periodieke volledige veiligheidsopslag niet
verzwakken. De norm krijgt geen ruimere prestatielat.

De volledige voltooiproef op `5d400d` eindigt vervolgens groen: 114 onderdelen,
342/342 gesloten bewijzen voor voltooibaarheid, persistentie en herstel, plus
114/114 gesloten antwoord-/schermbewijzen. De 107 expliciet aanwezige
bevoegdheidsketens sluiten; de overige zeven claimen dat afzonderlijke bewijs
niet. De brede IDOR-/rolbewijzen blijven daarvan onderscheiden.

De twee nieuwe daggrenstoetsen zijn bovendien met de bestaande mutatiemotor
gemeten in een onafhankelijke schone checkout op exact `5d400d`. Het opnieuw
inbrengen van de oude UTC-fout laat beide toetsen op hun specifieke
inhoudsasserties zakken; de nulproeven en herproeven zijn groen zonder skips.
MUTATIES bevat de daadwerkelijk geproduceerde, hashgebonden rijen. De interne
signaalbronfunctie heet nu `signalenBronVan`, zodat zij niet ten onrechte
dezelfde generieke naam draagt als leeftijds- en factuurherkomstfuncties.
De gerichte signaal-/rolgroep blijft 47/47 groen. Geen normgrens is aangepast.

De opslagverkenning verwerpt twee te brede optimalisaties vóór integratie.
Een uitsluitend op betaalwaarheid/inbox gerichte save verliest het al
verrekende oude puntentegoed bij de duurzame betaalcommit: de echte SQLite-
proef ziet 500 cent op schijf in plaats van nul, bij bestellen én ritten.
Het behouden van de bestaande brede betaalwaarheid herstelt beide proeven.
Ook globale Trust-scoping is niet overgenomen: consent en Vonk hebben nog
impliciete domeinschrijvingen vóór hun Trust-save. De review vond daar een
nieuw crashvenster; dit is bronanalyse, geen uitgevoerde consent-crashproef.
De brede betaalwaarheid- en Trust-opslag blijven daarom ongewijzigd.

Wel geïntegreerd op `14cc3f9aab`: de reeds opgeslagen betaalde rit gebruikt
de bestaande `naOpslag`-meldingsingang, net als een betaalde bestelling.
Een echte SQLite-regressie toont vóór de fix een onnodige tweede brede save;
na de fix slagen 42/42 selectieve-opslagproeven, inclusief punten, retry,
meldingscommitfailure en geen publicatie na die fout. Deze kleine winst
vervangt geen nieuwe performancekwalificatie; de prestatienorm blijft open.

Op diezelfde bronkandidaat sluiten de nieuwe volledige voltooiproef
(342/342 kernbewijzen), liegronde en bevoegdheidsronde (ieder 114/114),
IDOR-/rolronde, 96 registerregressies en 125 financiële regressies groen.
De huiscontrole en bronratels zijn groen zonder wijziging van NORM.json.
Dit vervangt de nog te vernieuwen samengestelde softwarekwalificatie niet.

De niet-geprofileerde performanceronde `43131252815` op exact `14cc3f9aab`
is afgekeurd: p99 233 ms bij de oorspronkelijke grens 144 ms en
event-loop-p99 139 ms bij 64,8 ms. De correctheidsstorm kent geen
server-5xx, onbereikte eindpunten of mislukte verhalen. Ook de kalibratie
is niet vergelijkbaar (9,5 ms tegenover 13,3 ms); deze ronde bewijst dus
geen prestatieverbetering of -verslechtering door de kleine ritwijziging.
Het oorspronkelijke artifact `13905827378` is gecontroleerd op SHA-256
`2fdc6f66ab1de235f68e554185b75e5d2824ea13f55700073d811c50c704f2d4`.
De kandidaat is daarmee nadrukkelijk nog niet technisch volledig groen.

Een afzonderlijke synthetische SQLite-verkenning met FULL-synchronisatie
vond geen winst door de auto-checkpointgrens van 1.000 naar 2.048 of 4.096
pagina's te verhogen: commitvertraging en WAL-piek namen juist toe. Dat is
diagnostiek, geen appkwalificatie. De opslaginstellingen blijven ongewijzigd.

Brondelta `1e57a34b09` vermindert vervolgens uitsluitend onnodig lezen: de
gewone SQLite-save haalt eerst versie en grafsteen op en leest de oude
payload alleen bij een nieuwere externe collectieversie. Beide lezingen
blijven onder hetzelfde bestaande schrijfslot. Geen opslagscope, volledige
veiligheidsscan, merge, FULL-synchronisatie of commitgrens is versmald.
De negen nieuwe echte SQLite-proeven tonen vóór de wijziging zes specifieke
mislukkingen en daarna negen successen. NORMAL én FULL, externe merges,
grafstenen, metadata-/payloadleesfouten, commitfouten en retry zijn afgedekt;
de onafhankelijke controle ziet bij eigen writes nul oude payloadbytes.
De brede opslag-/crashregressiegroep sluit 115/115 groen, zonder skips, ook
na overname in de hoofdwerkkopie. Dit is geen bewijs van de volledige
prestatienorm. De lopende APPWERKT-ronde op de vorige bron is bewust
afgebroken en levert geen eindbewijs; de nieuwe bron vereist nieuwe rondes.

### Technische vervolgronde 12 november 2026

De opdracht is verduidelijkt: volledig technisch groen en gereedmaken voor
uitrol; geen productie-uitrol, ondertekening of menselijke acceptatie namens
de gebruiker. De prestatienormen blijven ongewijzigd.

De bron `768d516cc9` bindt alle vijftien verplichte CI-journalen en hergebruikt
omzetdagberekeningen uitsluitend binnen één backofficeverzoek. De gerichte
broncontrole sluit 89/89 groen; de voorgeschreven Rust 1.97.1 sluit 99/99
groen. De on-geprofileerde performanceronde `43141943491` is desondanks
BLOCKED: p99 144 ms, event-loop-p99 110,8 ms en geheugenhelling 4 MB/min.
De hardware en kalibratie zijn vergelijkbaar; correctheid, dekking en
herstel slagen. Artifact `13910626753` heeft gecontroleerde SHA-256
`6d11981cdcf5797a26e6e2c219d6d9dcb9605bf1500351e2c20f8ab8a68700d8`.
Deze meting is geen technisch-groene vrijgave.

De volledige lokale testsuite op `768d516cc9` eindigt op 21.870 geslaagd,
2 mislukt, nul afgebroken en nul overgeslagen; daarnaast slagen alle 57
PostgreSQL-testbestanden. De twee oorzaken zijn een verouderd regeladres in
STILLEZING.json en een ontbrekende redis-cli. De registergenerator is opnieuw
uitgevoerd; de officiële Redis 7.4.11-client is lokaal gebouwd, na controle
van de gepubliceerde bronchecksum. De launcher toetst voortaan vooraf zowel
redis-server als redis-cli. De betreffende regressiegroep sluit daarna
10/10 groen. Dit maakt de eerdere volledige ronde niet achteraf groen.

Brondelta `b0bb9a0d57` bevat drie begrensde optimalisaties: niet-gebruikte
lengtemetadata niet berekenen, gecomprimeerde auditpagina's in een buffer
met exacte capaciteit bewaren, en de lokale opslag ná een order-/ritbetaling
beperken tot de eigen transactie en punten. De brede financiële en Trust-
commits, synchronisatie, serialisatie, retentie en betaalgrenzen zijn niet
versmald. De nieuwe gerichte negatieve proeven falen op de oude code en
slagen op de reparatie. Na integratie sluiten 253 opslag-, audit-, betaal-
en crashregressies groen, zonder skips.

Vier echte SQLite/autolaad/SIGKILL/herstartproeven stoppen direct na de
lokale betaalcommit, met nul of 500 cent oud tegoed, voor zowel order als
rit. Een tweede verbinding controleert bovendien de eerdere financiële
FULL-commit. Herhaling boekt geld of punten niet opnieuw; een dubbele
webhook levert één ontvangst op. Dit bewijst geld- en toestandsbehoud,
NIET volledig herstel van factuur, keuken en meldingen na die crashgrens.
Die naverwerking ligt ná de kill; herstel daarvan is nog niet bewezen.
Aanvullend brononderzoek vindt een bestaand herstelgat: de betaalhandlers
weigeren een reeds betaalde of financieel herhaalde poging vóór factuur,
voorraad en leveranciersmelding. De opstartronde van BetaalWaarheid herstelt
deze lokale gevolgen niet. Een afzonderlijke negatieve crashproef op een
ongewijzigde `b0bb9a0d57`-bronkopie bevestigt ook het eerdere venster: echte
Pay/Trust/SQLite, FULL-commit waargenomen op een tweede verbinding, SIGKILL
direct na Pay-retour, nieuw proces en uitsluitend de lid-handler herhaald.
Alle vier varianten (order/rit, nul/500 cent oud tegoed) falen op dezelfde
gewenste herstelassertie: de zaak heeft 2.000 cent, maar `paid` blijft false
en verdiende punten blijven nul. Zonder oud tegoed antwoordt de retry
"Al betaald"; met oud tegoed botst de opnieuw berekende betaalafdruk.
Geld, idempotentiesleutels en economische opladingsontvangst veranderen niet
opnieuw. De vier eerdere lokale-commitproeven slagen in dezelfde reeks.
Het log is `validation/payment-recovery-b0bb/pay-boundary-1794470236207.tap`
in de consolidatiewerkruimte. De negatieve proeven staan nog uitsluitend in
de tijdelijke proefkopie, niet als schijnbaar groene integratietoets.
Dit is geen nieuw
tekort door de opslagoptimalisatie, maar wel een open technische blokkade;
ongecontroleerd opnieuw aanroepen kan dubbele facturen of voorraadmutaties
maken en is dus geen hersteloplossing.

Een afzonderlijke synthetische auditproef meet bij 50.000 rijen dezelfde
85.020 gecomprimeerde inhoudsbytes, maar 85.020 in plaats van 25.584.000
vastgehouden backing-bytes. Oude snapshots en rij-identiteit blijven intact.
Dit betreft sterk comprimeerbare proefdata en externe buffercapaciteit;
de vrijwel gelijke JS-heap sluit geen geheugenhelling- of prestatienorm.
De niet-geprofileerde performanceronde op `b0bb9a0d57` (`43172045340`) is
BLOCKED: p99 233 ms tegenover het oorspronkelijke doel 144 ms, en
event-loop-p99 128,8 ms tegenover 64,8 ms. De geheugenhelling is 0 MB/min,
ook in de stille meting; 784/784 goede verhalen slagen, 4.689 endpoints
zijn bereikt, onverwachte 5xx zijn nul en herstel duurt één seconde.
De hardwareklasse en kalibratie zijn vergelijkbaar (9,6 tegenover 13,3 ms,
binnen de bestaande factor 1,4). Artifact `13922723272` heeft gecontroleerde
SHA-256 `638114464c0d4f995543964b11a370003f284448d5f9605b02ff36ea75036460`.
Doorvoer, kalibratie en werklast verschillen van de vorige ronde: deze
uitslagen bewijzen geen oorzakelijk prestatie-effect van één optimalisatie.
De kandidaat is niet technisch groen.

Op dezelfde bron slagen de 96 registerregressies, IDOR zonder doorbraak of
veldlek, de rolproef zonder onterechte 2xx of blijvende mutatie, en de
liegronde voor alle 114 onderdelen. Dit vervangt de nog uit te voeren
integrale software-, browser- en releasekwalificatie niet.

Brondelta `997452cb90` hergebruikt de native JSON-fragmenten van nieuw
aangemaakte, transitief bevroren Trust-records. Alleen de twee bestaande
record-eigenaren certificeren; geladen JSON blijft veranderlijk en wordt
nooit vanzelf gecertificeerd. De cache is aan exacte objectidentiteit
gebonden via WeakMap. Onbekende vormen, getters, foreign of geneste
trackerproxies, toJSON, rawJSON, boxed primitives, cycli en budgetoverschrijding
vallen terug op native serialisatie van de oorspronkelijke root. De mutable
containers worden elke keer gelezen; er verandert geen save-scope, norm,
retentie, encryptie, FULL-sync of commitgrens.

De extra echte SQLite-proeven vonden daarnaast een bestaand RAM-rollbackgat:
store en standalone ledger vergeleken een teruggelezen trackerproxy met de
ongewikkelde input, zodat hun eigen record bij een savefout achterbleef.
Zij onthouden nu de zichtbare toegepaste identiteit. Een vervangend record
of een nieuwere ledgerstaart wordt niet verwijderd. De negatieve proef
faalde aantoonbaar voor de reparatie; een los RAM-experiment op `b0bb9a0d57`
bevestigde hetzelfde bestaande gedrag. Ook een echte coordinator-COMMITfout
herstelt nu de oorspronkelijke RAM- en schijftoestand en laat de incidentpoort
dicht. Op de geïntegreerde bron slagen 133 Trust-/opslagregressies en de
afzonderlijke brede groep van 253 financiële, audit- en crashregressies,
zonder skips. Overlap tussen beide groepen wordt niet als unieke dekking geteld.
De logs staan in `validation/trust-json-997452` in de consolidatiewerkruimte.

De lokale synthetische proef met echte Trust-schrijvers meet bij 2.000 records
dezelfde 3.124.496 JSON-tekens: native 4,99–5,18 ms per opbouw en hergebruik
2,16–2,59 ms, in vier afwisselende rondes. Dit is geen storm- of p99-bewijs.
Een aanvullende onafhankelijke geladen-stateproef meet juist circa 0,07 ms
extra fallbackwerk; een heap-proef houdt bij 2.000 levende records circa
1,55 MiB extra fragmenten vast. Na loslaten van de eigenaar zijn nul van
2.000 WeakRefs nog levend. Dit zijn beperkte lokale proeven, geen bewijs
dat de platform-geheugennorm is gehaald. De on-geprofileerde performanceronde
`43187264502` op exact `997452cb90481592f3e81bf6cb14d32fd962b5a1` is BLOCKED:
p99 is 144 ms (het oorspronkelijke doel gehaald), event-loop-p99 113,8 ms
(doel 64,8, norm 97,9) en geheugenhelling 4 MB/min (norm 0), stil 0.
Alle 588 goede verhalen slagen, 4.689 endpoints zijn bereikt en onverwachte
5xx zijn nul. Artifact `13929742024` heeft gecontroleerde SHA-256
`b742411ee680df90535836bfc7c23b9e7b8d57a7db65157038053d61f7975485`.
De heapvloeren zijn afgerond 224, 224 en 225 MiB; één MiB in het laatste
interval van 15 seconden geeft 4 MiB/min. Dit bewijst geen cachelek en maakt
de norm evenmin groen. Hardwareklasse en kalibratie voldoen aan de gate,
maar CPU-model, doorvoer en afgehandeld werk verschillen van de vorige ronde:
er is geen gecontroleerde A/B en geen causale platformwinst toegekend.

Een kleine vervolgreparatie bewaart bij certificering alleen een koud
WeakMap-certificaat. Pas de eerste echte SQLite-serialisatie materialiseert
het native fragment; andere opslagmotoren krijgen geen ongebruikte tekst.
De negatieve proef faalt vóór de wijziging op één ongewenste JSON-aanroep;
erna slagen 31 gerichte en de omvattende 135 Trust-/opslagregressies, zonder
skips. Prototypewijzigingen en volledige fallback behouden native effecten.
De lokale synthetische proef met 2.000 records meet 10,74 ms eerste opslag
en 2,24–2,39 ms hergebruik tegenover 5,05–5,23 ms native. Eerste-gebruikskosten
zijn dus zichtbaar, niet weggeboekt; dit is nog geen nieuwe stormkwalificatie.

Deze vervolgreparatie staat op `626c5c1ce7cc097398a56262463f254fda5667b0`.
Op exact die bron slagen 135 Trust-/opslagregressies, de afzonderlijke groep
van 253 financiële/audit/crashregressies en 96 registerregressies, zonder
skips. Vijf gerichte bronmutaties zijn elk daadwerkelijk door een assertie
ontdekt, met groene baseline en herstelproef; de motor heeft de meting zelf
vastgelegd. De statische controle en aantalsnormcontrole slagen na verse
bronregistratie. De prestatienormen zijn daarmee NIET bewezen: de lokale
normcontrole slaat de oude, niet-vergelijkbare Mac-meting terecht over.
De ongeprofileerde Linux-belastingronde `43190997374` op dezelfde bron is
BLOCKED op alleen de event-loop: p99 144 ms, event-loop-p99 109,2 ms,
geheugenhelling 0 MB/min en stil 0, herstel één seconde. De duur is 186,8 s,
4.689 endpoints zijn bereikt, onverwachte 5xx zijn nul en alle goede verhalen
slagen. Hardware/kalibratie zijn vergelijkbaar volgens de bestaande gate
(4k/17g/Linux/SQLite, 12,4 tegenover 13,3 ms). Artifact `13930024869` heeft
gecontroleerde SHA-256
`025198fa829a2c282ecc9cd651164ae66553fd40e4b86b17d2f558f1ad196ce6`.
Dit is geen causale A/B-winsttoekenning. Alle 57 PostgreSQL-testbestanden
slagen daarnaast op deze bron. De volledige lokale suite is opnieuw gestart;
profielronde `43191767606` dient uitsluitend om resterende kosten te vinden,
nooit om een prestatienorm groen te verklaren.
Logs en mutatiebewijs staan in `validation/trust-json-626c5c` in de
consolidatiewerkruimte. De betaalherstelblokkade blijft afzonderlijk open.

De volledige suite op `626c5c1ce7` is afgerond: 22.082 van 22.087 toetsen
slagen, vijf falen, nul overgeslagen of geannuleerd; alle 57 PostgreSQL-
testbestanden slagen ook binnen deze ronde. De vijf fouten komen uit
`ritreferentie.test.js`: de eigen, volledig vervangende SQLite-fixture mist
`punten`, terwijl zij de puntenlogica dubbelt en de strikte ruwe save aan
de ritmodule geeft. Productie initialiseert deze collectie en gebruikt de
lid-save-adapter. De fixture krijgt daarom uitsluitend lokaal `punten: {}`;
opslagguards en productiecode worden niet versoepeld. De negatieve proef
faalt vijfmaal vóór die reparatie; erna slagen alle zes ritreferentietests.
Dit maakt de eerdere volledige ronde niet achteraf groen.

Brondelta `e49a5371adbe3c3db9df86dca2dc8b299a40c170` bevat die fixture-
reparatie en verfijnt alleen de optionele testprofiler met seriële kosten per
collectienaam (aantal, totale/maximale duur en tekentelling, geen inhoud).
Drie echte regressies bewaken de uitschakeling buiten expliciete teststand,
antwoord/fout/this/argumentbehoud, vensterreset en begrensde rapportage.
Negen gerichte profiler-/rittests slagen. Zeven kandidaatgebonden
bronmutaties zijn elk daadwerkelijk ontdekt en na herstel weer groen.
Profielronde `43202030269` is diagnostisch; zij kan geen prestatienorm sluiten.

Een afgescheiden callback-prototype op een b0bb-bronkopie is afgewezen.
De gewone weg zet geld, ontvangst en een lokale betaalmarker samen weg,
maar een synchrone afrondingsfout geeft 503 terwijl een onafhankelijke
SQLite-verbinding 2.000 cent bij de zaak, `paid: false` en geen ontvangst
ziet. `bijeen` flusht immers ook na een worp. Het log
`validation/payment-recovery-b0bb/callback-prototype-1794479883412.tap`
is permanent bewaard in de consolidatiewerkruimte. De prototypewijzigingen
staan uitsluitend in de tijdelijke kopie; de hoofdbron heeft deze onveilige
callback niet gekregen. Er is nog geen dynamisch bewezen betaalherstel.

### 12 november, vervolg: factuurkopie, volledige suite en WAL-barrière

`22c2ce7491a8e0d12760143f5633e7535ee1b254` voorkomt de overbodige
`facturen.slice()` na iedere factuur. Onder de grens blijven de oorspronkelijke
opslagobjecten behouden; boven 100.000 blijft de bestaande wortelvervanging
voor de begrotingscontrole intact. De negatieve proef vond eerst 50 proxies
in de ruwe opslagarray en daarna nul. Vier opslagvormproeven en 72 gerichte
factuur-/begrotingsregressies slagen. Acht gerichte bronmutaties zijn ontdekt.
De lokale seriële microproef is alleen diagnose, geen platformwinstclaim.

De volledige suite op exact `22c2ce7` is op 12 november van 11:21:24 tot
12:23:24 UTC uitgevoerd: **22.094 van 22.094 toetsen geslaagd**, nul fouten,
skips of annuleringen, 2.767 bestanden. Alle 57 PostgreSQL-testbestanden
slagen binnen dezelfde ronde. Het SUITE-register en de oorspronkelijke logs
zijn bewaard in `validation/suite-22c2ce` in de consolidatiewerkruimte.
Het gebonden PG-bewijs heeft SHA-256
`fd73abf1cc561b509a6b911c3353d74c220c702340106c17526203d0eac4172a`.
Dit resultaat geldt voor die bron, niet automatisch voor latere wijzigingen.

De ongeprofileerde Linux-ronde `43205992009` op dezelfde bron blijft BLOCKED:
p99 144 ms, event-loop-p99 110 ms (norm 97,9; doel 64,8), geheugenhelling nul,
stil nul en herstel één seconde. Alle 4.689 endpoints zijn bereikt, alle goede
verhalen slagen en onverwachte 5xx zijn nul. De kalibratie is vergelijkbaar
volgens de bestaande gate. Artifact `13940475121` heeft gecontroleerde SHA-256
`453efb4d24b4177c2b8d5825737e81e121edd34ce6851ea086c388bd27f43e3a`.

Een begrensde vervolgreparatie op `99356a0f4b5cb3bb1bb290a13e5d22623babccde`
gebruikt uitsluitend voor de duurzame netto-noop een FULL-checkpoint. De
schrijvende FULL-COMMIT, verificatie van volledige checkpointuitkomst en het
herstel van de synchronisatiestand blijven gelijk. Backup en afsluiten blijven
TRUNCATE gebruiken. Een actuele actieve WAL-lezer hoeft voor bevestiging niet
weg; een oude snapshot blijft fail-closed. Dit volgt de FULL/TRUNCATE-grens in
de SQLite-documentatie: https://sqlite.org/pragma.html#pragma_wal_checkpoint.
De echte negatieve lezerproef faalt eerst; daarna slagen 45 relevante
duurzaamheids-, procescrash- en herstartproeven. Met de nieuwe optionele
profilerproeven erbij slagen op de geïntegreerde bron 53 toetsen zonder skips.
Er is geen claim dat een fysieke stroomuitval is getest.

Vier lokale AB/BA-vergelijkingen met elk 64 gemeten synthetische cycli laten
lagere medianen met FULL zien (13,77–15,89 ms tegenover 17,10–18,95 ms).
De hoofdsuite draaide tegelijk; uitschieters zijn niet causaal toegeschreven.
Het WAL-bestand bleef groter voor hergebruik: 8.207.072 tegenover 4.202.432
bytes piek. Dit is geen prestatienormbewijs en geen absolute WAL-groottegrens.
Script, beperkte samenvatting en testlogs staan in
`validation/sqlite-noop-barrier` in de consolidatiewerkruimte.

De optionele testprofiler onderscheidt nu BEGIN, COMMIT, rollback, checkpoint
en bekende KV-schrijvers, met maximaal zestien anonieme verbindinglabels en
een restcategorie. Hij bewaart geen SQL-inhoud, parameters of payloads.
`storedChars` telt aangeboden tekst, niet fysieke diskbytes. Inspector- en
schrijffouten herstellen de hooks en stoppen de meettimers; acht gerichte
proeven slagen. Instrumentatie blijft uitsluitend diagnostisch.
`ba4a58ff8ca9a04d09ffbcb20423c57a6ffb737e` voegt alleen de reden voor de nieuwe
duurzaamheidstest toe aan de bestaande statische huisregel. De volgende
Linux-rondes moeten de event-loopgrens nog daadwerkelijk beoordelen.

Het afzonderlijke betaalherstelprototype is niet geïntegreerd. Acht SQLite-
proeven, acht requestcontextproeven en acht PG-testnodes voor zeven scenario's
bewijzen deelgrenzen, inclusief echte COMMIT, verloren bevestiging, behoud van
remote_apply en weigering van een als onveilig gerapporteerde fsync-stand.
Drie aanvullende echte PG-races falen echter alle drie: nieuwe request- of
gedeelde wijzigingen verdwijnen tijdens SQL of na COMMIT vóór publicatie,
terwijl het prototype succes teruggeeft. Het log staat in
`validation/payment-storage-prototype/collectie-pgrace-1794485211331.tap`.
Dit blokkeert gebruik als betaalafronding. Een oude ontvangst bevat bovendien
niet beide geldbewegingidentiteiten en geen oorspronkelijke intentiebinding.
De open betaalherstelblokkade wordt niet gesloten door de groene hoofdsuite.

### 12 november, vervolg: gemeten COMMIT-kosten en beveiligingslog in rijen

Op `ba4a58f` slagen 253 kandidaatregressies, 96 registertests, tien gerichte
bronmutaties, de huisregels en de aantalsnormen. De ongeprofileerde Linux-ronde
`43218091311` blijft echter BLOCKED: p99 233 ms (schuldendoel 144), event-loop
p99 124,9 ms (norm 97,9) en geheugenhelling 4 MB/min (norm nul). Alle 4.689
endpoints zijn bereikt, alle goede verhalen slagen en onverwachte 5xx zijn nul.
Kalibratie 13,1 tegenover 13,3 ms is volgens de bestaande gate vergelijkbaar.
Artifact `13945102605` heeft gecontroleerde SHA-256
`9886f4df366ad9187f48e31008bedd9372f81893a03ac583a3eec021ffd16a11`.
De geheugenhelling in rust is -4 MB/min; dit bewijst nog geen duurzame lekfix.

Diagnoseronde `43217809891` op `99356a0` onderscheidt de opslagfasen.
In vijf volledige stormvensters duren 33.171 COMMIT-aanroepen samen 29.864,844
ms, met maximum 459,677 ms; BEGIN kost samen 298,002 ms. De 242 expliciete
FULL-checkpoints kosten 3.002,860 ms. COMMIT omvat ook goedkope leestransacties;
de profiler onderscheidt interne fsync en automatisch checkpoint niet.
Van 2.048.182.403 aangeboden KV-tekens zijn 489.884.519 (23,9%) voor securityLog,
verspreid over 2.107 writes. Dit is aangeboden tekst, geen gemeten diskbytes.
Artifact `13945580613` heeft gecontroleerde SHA-256
`43c00ac8e892c74f82e99ac613b9dabd1c911ba6b006538396d69ecdaf1ca873`.

Daarom sluit securityLog nu in SQLite aan op de bestaande auditrijeigenaar:
dezelfde velden, hashketen, oudste-eerst fysieke opslag/nieuwste-eerst projectie,
5000-regelgrens, versleuteling en synchrone commitgrens. Alleen de eerste
schrijfactie migreert; lezen schept geen log. Een beschadigde migratiebron of
nog openstaande lokale vervanging/verwijdering weigert vóór de migratie.
Een pure duurzame auditbundel neemt haar collectienamen mee naar de bestaande
scopecontrole, zonder die controle af te zwakken. Lijst en keten blijven buiten
bundels hetzelfde snapshot lezen; binnen de bundel ziet de eigenaar de preview.

De negatieve proef faalt eerst op zes van zeven nieuwe scenario's, inclusief
bulkserialisatie, een ongecommitteerde RAM-regel en verlies bij twee schrijvers.
Een aanvullende negatieve migratieproef vindt daarna de lokale-vervangingsgrens.
Na herstel slagen in de afgescheiden bronkopie 135 gerichte audit-, inlog-,
retentie-, herstart- en regressietests. Dit is nog geen eindkwalificatie of
bewijs van prestatiewinst op de geïntegreerde kandidaat.

Uitrolvoorwaarde: geen gemengde oude en nieuwe schrijvers op deze rijopslag.
Een downgrade vereist gestopte schrijvers en de **nieuwe**
`scripts/audit-sqlite-rollback.js` om de rijen eerst naar de oude KV-vorm terug
te materialiseren. De synthetische nieuw-oud-nieuw-proef behoudt alle regels
en ketenbindingen. Er is geen productieopslag gemigreerd of release uitgerold.

Het afzonderlijke betaalontvangstprototype slaagt nu voor twaalf proeven,
waaronder echte kill/herstart voor order en rit met en zonder oud tegoed.
De v2-ontvangst bindt intentie-ID, eigenaar, collectie en beide geldbeweging-ID's.
Legacy/onvolledige ontvangsten worden niet als v2-bewijs herhaald. Dit is geen
volledig herstel: paid/punten worden in die proef bewust nog niet afgerond.
De volledige oorspronkelijke intentie, autoritatieve historische dekking,
PostgreSQL-requestcommit en veilige late publicatie blijven open. De drie
eerder gevonden PG-races zijn niet gerepareerd of in de hoofdbron geïntegreerd.

### 12 november, vervolg: geïntegreerd rijbewijs, backup en late PG-publicatie

Op `84989f4e3faecb9f85689dbcceac0c8ebef792b0` slagen 152 auditregressies,
253 betaal-/opslagregressies, 96 registertests en elf gerichte bronmutaties.
De mutaties zijn ontdekt en de bron is hersteld; de aantalsnorm is ongewijzigd.
De huisregel vond de ontbrekende reden voor de nieuwe duurzame auditbundeltest.
`c9f3de70464775568d152092bded86d1333338ff` voegt alleen die testregistratie toe.

`750288145b5982ec17618fd091f7ddabbc6fbf58` voegt twee echte versleutelde
backup/herstelproeven toe: normale TRUNCATE en een actieve oude WAL-lezer.
De productiebackupfabriek kopieert de rijtabellen; een nieuw proces op een
andere datamap behoudt alle regels, ketenkop en encryptie, en sluit de volgende
login aan met precies het volgende volgnummer. De tweede proef bevestigt dat
de meegekopieerde WAL echt nodig is; de eerste bevestigt een lege WAL.
De twee proeven plus Experience- en stille-lezingregressies slagen 26/26.

De eerste volledige ronde op c9f3de is bewust ABORTED, niet groen: na de
regeltoevoeging liepen alleen de Experience-bronhash en de catch-regeladressen
in STILLEZING achter. De gecontroleerde procesgroep is gestopt en leeg bevonden.
Alle 27 bronregistergeneratoren zijn op 750288 opnieuw uitgevoerd; de
ongewijzigde negatieve registertests en de huisregels slagen daarna.
De nieuwe volledige ronde begon om 13:39:33 UTC op exact 750288. Haar uitslag
moet nog worden afgewacht; het eerdere SUITE-bewijs op 22c2ce kwalificeert
deze bron niet automatisch.

De ongeprofileerde Linux-ronde `43224158065` op 84989f blijft BLOCKED:
p99 233 ms (schuldendoel 144), event-loop-p99 130,9 ms (norm 97,9; doel 64,8),
doorvoer 517/s, geheugenhelling en rusthelling nul, herstel één seconde.
Alle 4.689 endpoints zijn bereikt, alle goede verhalen slagen en onverwachte
5xx zijn nul. Kalibratie 10,9 versus 13,3 ms is volgens de bestaande gate
vergelijkbaar. Artifact `13948441113` heeft gecontroleerde SHA-256
`820234586fc249e130e4647b5fb04fd3dbbec057f7f5af658fd19e8a344c26c3`.
Een hogere doorvoer is nog geen gesloten latentieblokkade.

Diagnoseronde `43226881361` op c9f3de heeft artifact `13949081491`, SHA-256
`16a5236addb44520e80f3ce18a669d9999dcb438080d6f3633739f3759d31535`.
In vijf volledige stormvensters (13:24:48.230–13:27:18.388 UTC) verdwijnen
de securityLog-KV-writes geheel. 33.424 COMMITs kosten samen 7.162,7 ms,
maximum 18,0 ms; 287 FULL-checkpoints samen 796,2 ms, maximum 10,0 ms.
Alle aangeboden KV-tekens samen zijn 1.540.193.747. De serializer blijft een
hotspot: 17.925,2 ms sampled leaf-tijd; volledige saves bereiken 144,3 ms
(labfonds/stem) en 111,5 ms (order/pay). Dit is geen gecontroleerde A/B:
kalibratie verschilt, de profiler heeft overhead en de event-loopmeter gebruikt
een cumulatief histogram, ook terwijl profieluitvoer buiten de CPU-vensters
wordt geschreven. De volgende diagnose moet kosten per afzonderlijke lange
save correleren, niet op basis hiervan de checkpointbelofte verlagen.

Het afzonderlijke vaste-basis-PG-prototype bewaakt nu vóór callback, vóór
COMMIT en vóór publicatie de oorspronkelijke requestcontext, gedeelde wortel,
collectie-inhoud en cacheversies. Negen echte race-/vervolgopslagproeven slagen,
waaronder gesloten requestcontext, late wortelvervanging, rollback vóór COMMIT
en bekend gecommitteerd conflict zonder schijnsucces. Een vaste transactie
verbergt latere gewone requestwrites niet meer achter eigenCommit. De bestaande
acht PG-testnodes, acht contextproeven en acht SQLite-proeven blijven groen.
Deze code staat uitsluitend in de geïsoleerde prototypekopie: zware resync,
reëntrante publicatie, volledige betaalintentie en historische ontvangstdekking
zijn daarmee niet gesloten. Er is nog geen geïntegreerd automatisch betaalherstel.

### 12 november, vervolg: negatieve test gerepareerd en opslagkosten gecorreleerd

De volledige ronde op 750288 eindigde om 14:39:14 UTC: 22.116 van 22.117
tests geslaagd, één mislukt, nul overgeslagen/geannuleerd; 2.771 bestanden,
inclusief alle 57 PostgreSQL-bestanden. Het gebonden PG-bewijs heeft SHA-256
`9111d9bfc6bed74b238ae7da94fa3f804cea2eb363d40aa0ce3d54c2822fe518`.
Dit is ROOD en blijft zo bewaard. De fout zat in de negatieve SUITE-controle:
zij zette een al groene opgeslagen ronde opnieuw op groen en verwachtte dat
die ongewijzigde geldige invoer zou zakken. Een nieuwe hermetische groen/rood-
proef reproduceert dit eerst. Commit `5dec4c7132` maakt de drie mutanten vanuit
beide geldige kleuren echt ongeldig en bewaakt dat geen tegenproef een no-op is.
Alle twintig registerrateltests slagen; de ratel en productnormen zijn ongewijzigd.

Commit `cc06037ec58f1148d2e39e151476b1e75ee7e83d` breidt uitsluitend de
optionele testprofiler uit. Hij koppelt per save serializer- en native-fasen,
bewaart hoogstens de 32 traagste saves en acht serializergevallen per save,
en scheidt nesting, ongekoppelde kosten en profielonderhoud. Gesloten
save-callbacks blijven buiten de exportwrapper en worden niet als nul gemeld.
`unscoped` betekent geen expliciete sleutelset, NIET automatisch een volledige
collectiescan; het oude veld `storage.full` droeg precies die beperktere betekenis.
De eerder als volledige saves beschreven pieken zijn dus ongescopeerde oproepen.
`failed` betekent een geworpen fout, niet het ontbreken van een COMMIT.
Tijden overlappen bij nesting en zijn geen sluitende CPU-boekhouding. De gemeten
profieluitvoer staat één metadata-bestand later; dit is niet de gehele capture-gap.
31 profiler-/rateltests en 27 bronregistergeneratoren slagen op deze commit.
Diagnoseronde `43245368768` is gestart; die is geen ongeprofileerd prestatiebewijs.

De afgescheiden ontvangstchecker slaagt 57/57: beide legs, expliciete nul-legs,
tegenstrijdige bedragen/rekeningen, ID-hergebruik, retouren, ontbrekende historie
en inerte getters/proxies. Twee extra reviewproeven faalden eerst en zijn hersteld:
een echte accountkey wordt opaque gebonden, niet uit de codenaam verzonnen;
een cijferkey buiten de arraylengte kan geen retourregel meer laten verdwijnen.
Deze checker bewijst uitsluitend inputconsistentie. Hij bewijst geen duurzame
herkomst, volledig archief, puntenbeleid of toestemming en zet niets op paid.
Alle betaalherstelcode blijft buiten de hoofdbron; geen productieactie uitgevoerd.

### 12 november, vervolg: eigenaarscope en eerlijke JSON-foutbevestiging

De cc0603-diagnoseronde is afgerond, niet deepgreen: endpoint-p99 144 ms,
event-loop-p99 108,6 ms. Artifact `13957027311` heeft SHA-256
`bbbc45de90b5ca6a195112fc5d50b205f86d45ca4e36150cdf478227a473d3d1`.
Vijf volledige stormvensters tonen 32.944 COMMITs, samen 6.752,853 ms,
maximum 17,711 ms. De langzaamste geld/pot/zet-save kost 116,958 ms,
waarvan 110,072 ms serialisatie van 442 collecties, zonder KV-write/COMMIT;
de FULL-barriere kost 3,167 ms. Dit is een concrete kostenhypothese, geen
gecontroleerde prestatiewinst. Profileronderhoud zelf kost in die vensters
1.634,790 ms en kan het doorlopende event-loop-histogram raken.
De cc0603-checkpointregressie slaagt 56/56. Vier echte gerichte mutanten
(backup-WAL, correlatie, native observer en SUITE-volledigheid) zakken en
slagen na herstel. Na registerverversing haalt cc0603 de ongewijzigde norm.

De nieuwe bron `558fc52dc0e4e02f6ed9551946c6a1ed8d80b47d` bevat een
kleine eigenaarwijziging: zowel geldbeleidschrijvers als hun duurzame
afsluiting melden alleen geldbeleid. De bestaande save-poort bewaakt nog
steeds FULL, opslagfouten, sleutelunies en een expliciet brede buiten-save.
Ontbrekende eigenaar/legacy-interface behouden hun brede fallback; de
opstartcontrole blijft ongeldige save-afhankelijkheden vooraf weigeren.
De proef onderscheidt ook een gewone, niet-duurzame buitenbundel: die wordt
hiermee niet stilzwijgend tot FULL gepromoveerd. Twaalf initiële SQLite-
proeven plus de nieuwe opstartproef bewaken deze grenzen; een echte oude
WAL-lezer maakt de noop-bevestiging tijdelijk 503 en vrijgave herstelt haar.

De aanvullende JSON-proef vond een echte bestaande schijnbevestiging:
rename van db.json kon mislukken terwijl geldbeleid 200 antwoordde.
Verplichte snapshots geven nu schrijf-/serialisatiefouten en grootte-
cooldown door aan de duurzame aanroeper. Achtergrondopslag blijft best-effort;
een optionele Redis-mirrorfout na de geslaagde schijfwrite maakt vastgelegd
werk niet alsnog tot een schijnmislukking. Acht proeven dekken onder meer
gerichte bestands-fsyncfout, renamefout plus retry, cooldown, timingmetadata
en de mirrorgrens. Er is GEEN nieuwe JSON-persistentiestand verzonnen.
De bestaande schrijf-verloren-injectietak bij opslag zonder teller valt
buiten dit herstel en blijft een afzonderlijk open auditpunt; deze tests
bewijzen geen algehele JSON-duurzaamheid. Ook een niet-idempotente nieuwe
geldgrens krijgt hiermee geen algemene RAM-rollback na een mislukte commit.

De geïsoleerde bredere regressieronde slaagde 113/113 vóór de laatste twee
extra grensproeven; de hoofdbron heeft daarna de specifieke SQLite/JSON-
proeven groen uitgevoerd. De echte PostgreSQL-test leest pot en log vóór
antwoord onafhankelijk terug, herstart, forceert een KV-triggerfout en
herhaalt na herstel. Een testsequence bewijst dat de fouttrigger echt is
geraakt. De test is toegevoegd aan de expliciete PG-lijst: nu 58 bestanden.
Twee gerichte bronmutanten zijn op exact 558fc5 rood gezien en daarna groen
hersteld; de reguliere PG-HTTP-mutatiemotor laat ook de scherpe variant
(authenticatiedeuren open) zakken. De gerichte mutatiemotor weigert terecht
externe opslagdoelen en is daarvoor niet versoepeld.

De ongeprofileerde Linux-prestatieronde op 558fc5 is gestart. De volledige
kwalificatie moet op deze bron opnieuw; ouder SUITE-bewijs geldt niet vanzelf.
Geen norm verhoogd, geen productie-uitrol, geen ondertekende vrijgave.

### 12 november, vervolg: foutbevestiging, eigenaarherstel en native proefpakket

De volledige ronde op `558fc52dc0e4e02f6ed9551946c6a1ed8d80b47d`
is op 17:18:37 UTC groen gesloten: 22.143/22.143 tests, nul mislukt,
overgeslagen, geannuleerd of todo; 2.774 toetsbestanden en alle 58 echte
PostgreSQL-bestanden. De PG-bewijs-SHA is
`71a690c51d0386a60cb7db2989f2b235140a7ff7754cc265839cf4088eac73c3`.
Het archief staat buiten de checkout in `validation/suite-558fc5`.
Dit bewijs geldt voor 558fc5, niet automatisch voor de volgende reparaties.

Commit `f1d10e08fbc0c9c089343194ca398e3d66179e68` sluit de aanvullende
JSON-randen: gedeeltelijke writes worden afgemaakt, onmogelijke voortgang
wordt geweigerd, verplichte directory-fsyncfouten bereiken de aanroeper en
de bekende schrijf-verloren-injectie wordt ook zonder teller afgewezen.
Typed-arrayviews behouden hun byte-offset; ongeldige invoer faalt vóór open.
De gerichte hoofdbronregressie slaagt 100/100 en twee bronmutanten worden
onderschept. Een aanvankelijk te lang commentaar in bijeen veroorzaakte één
omvangsratel; b24dfb comprimeert alleen dat commentaar, zonder logica- of
normwijziging. Een fout na rename blijft een onzekere uitkomst, geen rollback;
proces-SIGKILL is geen bewijs van fysieke stroomuitval.

Commit `b24dfbf813d31149b327dcc927819f9ddd1f2591` wacht op de echte
bank-uitvoeringsaudit en maakt de besluitbundel duurzaam. Vóór herstel
faalden twee JSON-proeven na HTTP 200 plus SIGKILL en vier auditproeven.
Daarna slagen 38/38 bank-/opslagproeven, opnieuw 100/100 JSON-regressies en
de echte PostgreSQL-geldbeleidproef. Twee gerichte bankmutanten worden
onderschept. Bronregisters, huiscontrole en ongewijzigde norm slagen.
De scope is de besluit-ingang; automatische clearing en iedere toekomstige
buitenbundel krijgen daarmee geen algemene garantie. Ook hier is een
geworpen fout geen belofte dat reeds vastgelegd werk is teruggedraaid.

De ongeprofileerde Linux-ronde `43255615043` op 558fc5 sluit de
correctheidsstorm, maar NIET de prestatielat. Endpoint-p99 is 144 ms;
event-loop-p99 is 105,1 ms, boven zowel de normgrens 97,9 ms als het
oorspronkelijke doel 64,8 ms. Kalibratie 14 ms tegenover 13,3 ms; één ronde
bewijst geen causale verbetering. Artifact `13960049887` heeft SHA-256
`b522d0d6b1b21212e868dec9d064b53393b873e35af9c50a8cd8bed1bdf2bd24`.
De nieuwe bron heeft nog geen eigen prestatiekwalificatie. NORM.json bleef
ongewijzigd; een lokale normuitslag vervangt deze Linux-prestatiepoort niet.

Commit `eb4070d27d9b1707bf5f98a3fe244d934641e21e` herbevestigt de
eigenaarsave bij reeds in RAM afgehandelde betalingen van Markt, Assets en
Directpay. De eerste mutatie wordt niet opnieuw uitgevoerd: dezelfde tickets,
poolkas, betaalreferentie en ontvangstteller blijven exact eenmaal bestaan.
De nulproef op de hoofdbron gaf 14 rode en zes groene nieuwe grensproeven.
Na de fix slagen alle 56 nieuwe en bestaande regressies, inclusief de zes
bestaande Markt-betaaltests. Een eerdere ronde met verkeerd gespelde
bestandsnaam telde terecht slechts 50; de tijdelijke draaier weigert nu
ieder ontbrekend expliciet toetsbestand vóór hij begint.

Assets en Directpay zijn elk beproefd via provider- en klantretry, met
owner-only Truth-opslag én een gewone legacy-savefunctie. De owner-only
dependency is een proefgrens, geen overgenomen wijziging van productie-Trust
of betaalwaarheid. Naast een fout vóór schrijven wordt een geslaagde echte
SQLite-commit gevolgd door een geworpen fout en nóg een falende herstel-save
beproefd. Onafhankelijke SQLite-lezers controleren de opgeslagen bedragen.
Zes exact commit-/bron-/testgebonden mutanten falen op hun bedoelde assertie;
nulproeven en herproeven slagen. Registers, huiscontrole en norm slagen op
eb4070. Bewijs: `validation/owner-retry-eb4070` en de twee mutatiemapjes.
Geen PG-, stroomuitval- of volledig notificatieherstelbewijs afleiden uit
deze SQLite-ownerproeven; Assets-notificatie na een mislukte eerste save
blijft een afzonderlijke open bedrijfsafhandelingsgrens.

De drie prestatie-scopes blijven buiten de hoofdbron. De concrete Trust-
tegenproef vindt bij intrekking plus falende eigenaarsave wel opgeslagen
authority.revoked maar nog ACTIVE eigenaartoestemming. Op het bestaande
brede opslagpad slagen beide succes-/foutproeven, met onafhankelijke lezing
en een nieuw proces. Dat gedrag is nu een vaste regressietest. Alleen
Trust scopen zonder gezamenlijke geteste eigenaargrens blijft afgewezen.

De afgescheiden vaste-ontvangstverkenning heeft 15 replayproeven, 34
ontvangst-/crashregressies en 57 pure checkerproeven groen. Zij bewijst
uitsluitend inputconsistentie en zet geen order/rit op paid. Productie legt
nog geen servergebonden volledige betaalintentie en eenmalige tegoedreservering
vóór Pay vast. Dat moet eerst in één bestaande vaste eigenaar-/puntentransactie.
Een latere finalizer moet binnen dezelfde transactie ook receipt, afdruk,
boekingen, eigenaar, bevoegdheid en reservering controleren. Een losse
replaycheck gevolgd door een owner-save is onvoldoende. Begrensde KV-historie
bewijst geen afwezigheid van gearchiveerde retouren; onbekende legacy-intenties
mogen niet uit huidige saldi worden gereconstrueerd. Deze crashopening blijft
een technische blokkade, geen doorgeschoven externe auditvraag.

Uit een afzonderlijke schone checkout op exact eb4070 is een native macOS
arm64-pakket met Node 26.12.1 en Rust 1.97.1 gebouwd. De 338.893.686 bytes
hebben SHA-256
`1beebb70d6744018f1ca03d9227f7903c0a2f6848ba4a52dd76b53ae89d5e216`.
De eigen pakketproef slaagt op 20:48:33 UTC: aanmelden, documentmutatie,
herhaling, onbevoegde weigering, procesherstart, login, duurzame trash en
restore, twee onafhankelijke SQLite-integriteitscontroles en onveranderde
pakketbytes. Het dossier staat in `validation/native-eb4070` buiten de
checkout. Dit is uitsluitend een synthetische nonproductieproef; geen echte
geldrail, volledige appkwalificatie of rollback naar een vorige goede versie.
ARTIFACT-IDENTITY blijft NOT_SIGNED/BLOCKED en rollback blijft NOT_PROVEN.

Eindoordeel blijft NIET DEEP GREEN. Open staan het volledige financiële
crashherstel, de prestatielat, actuele APPWERKT-/ketenbewijzen, twee integrale
kwalificaties op dezelfde uiteindelijke kandidaat en de verdere operationele
releasepoorten. De bronboom is gecommit; gegenereerde bewijsregisters blijven
afzonderlijke werkuitvoer en vormen nog geen schone productievrijgave.
Geen productie geactiveerd, geen secrets gebruikt en geen vrijgave ondertekend.

### 12 november: expliciet main-besluit zonder publicatie

De eigenaar vraagt de integratietak naar main te brengen en kiest daarbij
uitsluitend main, zonder automatische websitepublicatie. Dit is een expliciet
integratiebesluit, geen Deep Green-verklaring of productie-/releasevrijgave.
De bestaande beschermde PR-route en vereiste controles blijven ongewijzigd.

De recentere main-bron 96c7d1a620fd360a2c36004f16275ed68d9fd40b wordt met
een mergecommit behouden, inclusief de gepubliceerde prijsbeleidsbron en
bijbehorende regressietoetsen. Afgeleide kaarten worden uit de gecombineerde
bron herbouwd. MUTATIES.json behoudt de gemeten records uit beide takken,
inclusief public-pricing.test.js; het samengevoegde register is geen nieuwe
integrale mutatiemeting.

De Pages-werkstroom is vooraf bij GitHub uitgeschakeld; er stonden geen
lopende of wachtende Pages-runs. In de bron vervalt de main-pushtrigger.
De publicatiejob eist voortaan zowel workflow_dispatch als refs/heads/main.
De twee contracttoetsen in pages-publicatie.test.js falen op de oude
werkstroom (2 rood) en slagen met deze begrenzing (2 groen). Handmatig
publiceren blijft een afzonderlijk besluit; deze integratie start het niet.
De hierboven genoemde open technische kwalificatiepunten blijven bestaan.

## RTG NEXT — technisch uitvoeringsprogramma van 11 november 2026

De eigenaar kiest voor verdere uitwerking van The Living System tot één
bouw- en kwalificatieprogramma voor alle bestaande 114 MAPPEN-ingangen.
De volledige afbouw blijft staan. De gedeelde Living Runtime wordt eerst
bewezen met twaalf representatieve ervaringen, vóór uitrol over de overige
ingangen. Dit vervangt de eerdere drie referenties in de premiumbijlage.

De uitvoering staat in `docs/rtg-premium-afbouwplan.md` §13–19, de
machineleesbare planning in `docs/rtg-next/programma.json` en de afgeleide
capabilitydossiers in `docs/rtg-next/werkboek.md`. De werkpakketbestanden zijn
een delta-overlay op bestaande functie-id's, geen tweede catalogus,
autorisatiebron of completion-register. Nieuwe premiumbeloften worden eerst
per eigenaar als scopewijziging beoordeeld; bestaande externe voorwaarden en
besluitklassen blijven gelden. RTFoundation Winkel blijft binnen de bestaande
schermscope met eigenaar rtf.winkel; een nieuwe menu-ingang of productbelofte
vereist een expliciet scopebesluit, geen ongemerkt toegevoegde app.

Plan Dossier, Consequence Graph en Provider Truth Gateway worden verbonden aan
de bestaande plancompiler, broker, gevolgcontracten, domeinbronnen en
providerbewijzen. Constitution, Experience Budgets en Change Impact bouwen
voort op bestaande regels en meetinstrumenten. De Premium Acceptance Council
vraagt een bevoegde, onafhankelijke menselijke reviewketen; de huidige
`human-quality`-blokkade wordt pas na bewezen implementatie opgeheven.

P0 legt de bouwbasis vast; P1/P4/P6 kunnen daarna parallel starten, met de
overige afhankelijkheden uit de planning. G1 kwalificeert de twaalf taken,
G2 de volledige actuele scope, G3 onafhankelijke kwalificatie en G4 productie. Ontwerp en
veiligheidsreparaties mogen parallel doorgaan; onveilige of onbewezen
fundamenten worden niet over de catalogus verspreid.

Deze aanvulling wijzigt geen bewijsstand. APPWERKT, EXPERIENCEWERKT, de
bestaande keten-/releasepoorten en afzonderlijk eigenaar-go/no-go blijven
bepalend. De planning-validator levert uitsluitend consistentiecontrole.
Er is hiermee geen runtimewijziging, productievrijgave of externe handeling
goedgekeurd of uitgevoerd.

### P0-toewijzing en afdwingbare poorten — 12 november 2026

Alle 316 apps-schermen hebben in het bestaande SCHERMEIGENAAR-register een
eigenaar, werkpakketten, scènefamilie, risico en taakfamilies. De bestaande
Experience-contracten leveren twaalf premiumcriteria, 48 aanvullende scenario's
en twaalf risico-/apparaatbudgetcellen bovenop de 228 specifieke scenario's.
Alle 114 premiumdossiers en productbeloften blijven behouden met een scope-lock.
De afgeleide Experience-bewijslast groeit mee; niets wordt hierdoor PROVEN.

De vier poorten worden technisch gelezen en vóór bestaande release-/activatie-
effecten afgedwongen. Acht oude consolidatieoordelen blijven open, waaronder
drie productbesluiten. De structurele routeplanning is bouwgereed; dit is geen
onvoorwaardelijke P0-sluiting, kwalificatie of toestemming tot integratie.
Het werkboek toont alle schermkoppelingen en resterende beslispunten.
Alle wijzigingen blijven lokaal tot expliciete integratiegoedkeuring.

Aanvullend eist de eigenaar een Premium Experience Gate: nieuwe gebruiker
zonder uitleg, efficiënte ervaren gebruiker, begrepen gevolgen vóór akkoord,
veilig hervatten en menselijke beoordeling van samenhang/verzorging/vertrouwen.
Alle vijf moeten afzonderlijk slagen. Deze kwaliteitsvoorwaarde gebruikt het
bestaande Experience-contract en blokkeert G1–G4 bij ontbrekend bewijs;
zij verleent geen uitvoering-, scope- of productiebevoegdheid.

#### Controleerbare lokale oplevering

| Bestanden | Wijziging |
|---|---|
| `SCHERMEIGENAAR.json` | 316 afbouwbindingen; twee verouderde/ontbrekende doelbeschrijvingen gecorrigeerd; bestaande eigenaars, rollen en open oordelen behouden. |
| `experience-architecture/coverage-contract.json` | Premiumcriteria, 48 gedeelde scenario's, taak-/risico-/apparaatbudgetten, bewijsroutes en vijfdelige Premium Experience Gate. |
| `docs/rtg-next/programma.json` | Scope-lock, bronverwijzingen, P0-bouwvoorwaarde en G1–G4. De twee bestaande `*-werkpakketten.json`-bronnen behouden alle 114 beloften en 228 scenario's. |
| `scripts/rtg-next-programma.js`, `scripts/lib/experience/qualification-planning.js` | Volledige koppeling-/normvalidatie, specifieke scenario-ID's, vijfdelige kwaliteitsbeoordeling en werkboekprojectie. |
| `scripts/lib/experience/coverage.js`, `scripts/lib/experience/dimensions.js` | Aanvullende eisen tellen mee in de werkelijke bestaande bewijsnoemer; ontbrekende koppelingen of verkleinde projecties worden geweigerd. |
| `scripts/lib/experience/evidence.js`, `scripts/veranderbereik.js` | Programmabronnen en APPWERKT-raakvlak opgenomen in kandidaatbinding; conservatieve impactprojectie zonder kleinere testring. |
| `scripts/lib/experience/qualification-gates.js` | Alleen-lezen G1–G4, kandidaat-/scopebinding, open eigendomsoordelen, menselijke bewijsgrens en afzonderlijke Premium Experience-check. |
| `scripts/release-gate.js`, `scripts/live-vrijgave.js`, `scripts/native-activate.js` | G3 vóór productiereleasebewijs en G4 vóór OCI/native activatie; bestaande geautoriseerde rollback blijft behouden. |
| `test/rtg-next-programma.test.js`, `test/rtg-next-planning-guards.test.js`, `test/rtg-next-coverage.test.js`, `test/rtg-next-specific-acceptance.test.js` | Dekking, scopebehoud, negatieve mutaties en echte koppeling van acceptatie aan requirements. |
| `test/rtg-next-gates.test.js`, `test/rtg-next-release-binding.test.js`, `test/rtg-next-app-proof-binding.test.js`, `test/rtg-next-premium-experience.test.js`, `test/rtg-next-impact.test.js`, `test/schermeigenaar.test.js` | Poort-/vrijgaveprotocol, echte Git-bronbinding, vijf conjunctieve kwaliteitsvragen, impact en behoud van alias-eigenaarschap. |
| `EXPERIENCEWERKT.json`, `docs/rtg-next/werkboek.md` | Opnieuw gegenereerde bestaande projecties; geen bewijsstatus opgewaardeerd. |
| `AFBOUWPROGRAMMA.md`, `DOCUMENTENKAART.md`, `docs/rtg-premium-afbouwplan.md` | Scope, uitvoeringsgrenzen, open besluiten en leeswijzer bijgewerkt. |

Open blijven drie productbesluiten (Pulse/Salon, Wereld/Sociaal, Commerce/Mall)
en vijf bestaande consolidatieopdrachten. Daarnaast ontbreken actuele volledige
productbewijzen, de gezaghebbende menselijke bewijsinvoer, echte onafhankelijke
deelnemers/reviewers en toepasselijke provider-/privacy-/productiegoedkeuringen.
Een complete inventaris en groene protocoltest zijn geen bewijs dat de apps
premium functioneren. Het normale CLI-poortoordeel blijft daarom BLOCKED.

Validatie van deze lokale oplevering (12 november): **412/412 gerichte tests
geslaagd, nul mislukt of overgeslagen**, inclusief de oorspronkelijke planning-
en registertests. Twee integratiefouten zijn vóór afsluiting gerepareerd en
opnieuw beproefd: een routerafhankelijke testfixture en de exportvolgorde van
de directe poort-CLI. De definitieve gezamenlijke run duurde circa 59 seconden.

```sh
node --test test/rtg-next-*.test.js test/wereldregister.test.js test/schermeigenaar.test.js test/experience-artifact.test.js test/experience-execution.test.js test/experience-typed.test.js test/experience-matrix-coverage.test.js test/experience-configurations.test.js test/experience-coverage.test.js test/experience-artifact-matrix.test.js test/experience-execution-matrix.test.js test/veranderbereik.test.js test/release-hardening.test.js test/afbouwpoort.test.js test/servicecaps-releasepoort.test.js test/appwerkt-vers-releasepoort.test.js test/bewijsraakvlak.test.js test/connection-constitution.test.js test/loop-fabric-constitution.test.js test/website-truth.test.js test/website-codeproof.test.js test/public-platform-owner.test.js
```

`node scripts/rtg-next-programma.js --check` en
`node scripts/experience-coverage.js --check` slagen; `git diff --check` is
schoon. De echte `--gate=G4`-aanroep herbeoordeelt G1–G4, eindigt verwacht met
exitcode 1 en BLOCKED, en wijzigt APPWERKT, APPWERKT-RAAKVLAK en EXPERIENCEWERKT
niet (voor/na-hashes gecontroleerd). G1 telt twaalf ingangen en 44 gekoppelde
schermen; G2 telt 114 en 316. Alle vijf Premium Experience-vragen blijven
zonder bevoegd uitvoeringsbewijs geblokkeerd.

Dit is lokale protocol-/integratievalidatie op Node v24.18.0; `.nvmrc` vereist
Node 26 voor het kwalificatietraject. Volledige CI op die runtime, echte
browser-/gebruikersproeven, onafhankelijke securityacceptatie en productie-
herstelproeven zijn hiermee niet uitgevoerd. HEAD blijft
`abd1eafdccd6865631d634d5899676c1c1e7fa68`; niets gecommit, gepusht of uitgerold.

## RTG NEXT — product- en marktconcept van 12 november 2026

Op verzoek van de eigenaar is het concept Salon/Pulse, Wereld/Sociaal en
Mall/Commerce uitgewerkt in `docs/rtg-premium-afbouwplan.md` §20. De broninspectie
richt zich op deze zes capabilities en bestaande zakelijke onboarding; zij
is geen nieuwe integrale audit of kwalificatie van de overige 108.

De aanbevolen richting behoudt zes eigen premiumervaringen: Salon voor
relaties en rijke publicatie, Pulse voor korte actuele gesprekken, Wereld
voor persoonlijke samenhang, Sociaal voor gecontroleerde voorbereiding,
Mall voor ontdekken/kiezen en Commerce voor transactie-/herstelregie.
Commerce neemt geen domeinorders of betaalwaarheid over. Publiceren vanuit
Wereld blijft via de sociale broneigenaar bestaan. Gemeenschappelijke sociale
schrijf-/rechtenpaden consolideren vraagt aantoonbare migratie, niet alleen
een nieuwe vormgeving.

De aanvulling werkt consumentenwaarde en zakelijke eerste waarde uit voor de
hele bestaande portfolio, zonder een tweede catalogus of nieuwe architectuur-
laag. Zij bevat zes ervaringssignaturen als ontwerpvoorstel, concrete bron-
afwijkingen, drie zakelijke instaproutes, onboarding/pilotdoelen, een
vergelijkingsprotocol en de terugkoppeling naar P0–P7 en G1–G4. Aanbevolen
eerste zakelijke doelgroep is horeca/hospitality binnen het bestaande
netwerk, naast RTG's eigen reisbedrijf als demonstrator. Dit is een te toetsen
marktkeuze, geen klanten-, omzet- of tijdsgarantie.

**Beslisstatus:** uitgewerkt concept, nog geen nieuw scope- of prijsbesluit.
De drie productrichtingen zijn gespecificeerd, maar de bestaande acht open
SCHERMEIGENAAR-oordelen zijn niet als uitgevoerd of toegestaan aangemerkt.
De voorstellen voor extra productbeloften, gewijzigde signaturen en eventuele
organisatiepublicatie op Pulse worden pas na expliciete vaststelling in de
bestaande werkpakket-/contractbronnen verwerkt. De huidige scope-lock blijft
ongewijzigd. Bouw, menselijke acceptatie, providerkwalificatie en technische
P0-sluiting worden niet geclaimd.

In deze conceptfase wijzigen uitsluitend deze uitvoeringsbijlage, dit
programmahoofdstuk en de leeswijzer in DOCUMENTENKAART. Eerdere lokale code-
en registerwijzigingen uit de P0-fase blijven behouden; geen nieuwe runtime,
stijl, catalogus, bewijsstatus of deployment is toegevoegd. Alles blijft lokaal.

### Controle van deze conceptoplevering

Op 12 november zijn **167/167 gerichte tests geslaagd**, nul mislukt of
overgeslagen: 89 planning-/register-/documentinstructietoetsen en 78 bestaande
Commerce-/Saloon-/poorttoetsen. Uitgevoerde opdrachten:

```sh
node --test test/rtg-next-programma.test.js test/rtg-next-planning-guards.test.js test/wereldregister.test.js test/schermeigenaar.test.js test/agentinstructies.test.js
node --test test/commerce-kern.test.js test/commerce-overdracht.test.js test/commerce-retour.test.js test/saloon-projectie.test.js test/saloon-zicht.test.js test/rtg-next-gates.test.js
node scripts/rtg-next-programma.js --check
node scripts/experience-coverage.js --check
git diff --check
```

Planning en gegenereerd werkboek zijn actueel; de Experience-projectie houdt
114 apps en 316 schermen in scope. De 30 expliciete server-/script-/public-
bronverwijzingen in het nieuwe hoofdstuk bestaan. De poorttoetsen bevestigen
ook dat open besluiten en ontbrekend bewijs blijven blokkeren. Geen generator
of productmutatie uitgevoerd; de bestaande registraties zijn niet opgewaardeerd.

Deze controle liep op Node v24.18.0 en vervangt geen kwalificatie op de vereiste
Node 26, browser-/gebruikersproeven, provideracceptatie, marktonderzoek of
productiecontrole. De nieuwe conceptbeloften zelf zijn niet getest als werkende
software. De drie product-/consolidatiebesluiten, nieuwe scopedelta en
operationele afhankelijkheden blijven zichtbaar open tot bevoegde besluitvorming
en daadwerkelijke uitvoering met bewijs.

## RTG NEXT — definitief intern commercieel besluit van 12 november 2026

Op de expliciete eigenaarsopdracht "Maak het definitief" is `PRIJZEN.md` §9.3
de vastgestelde beleidsbron voor commissiegrondslag, reisverantwoordelijkheid,
btw-inrichting, providerkeuze/kostenverdeling en correcties. Beleidsversie,
inwerkingtreding, bescherming van bestaande rechten en de resterende externe
bewijsvoorwaarden staan daar; geen tweede prijslijst of contractregister.

De bestaande P0/P3/P4/P6/P7 krijgen gerichte verwijzingen naar dit besluit voor
scope/migratie, uitvoering, begrijpelijkheid, ketenproeven en vrijgave. Dat is
een uitvoeringsopdracht, geen bewijs dat de nieuwe regels al zijn afgedwongen.
De vastgestelde commerciële regels worden bij implementatie gericht in de
bestaande capability-/acceptatiecontracten verwerkt met een traceerbare scopedelta.
Deze verwijzingsronde herschrijft de per-capability scope-lock niet en keurt
geen onbepaalde §8-servicecapaciteit, catalogusuitbreiding of upgrade goed.

Partner-/provideracceptatie, fiscale dossierbeoordeling, toepasselijke
reisdekking en kandidaatgebonden technische/menselijke kwalificatie blijven
afzonderlijk aantoonbaar vereist. Geen externe overeenkomst getekend, geen
runtime- of groene bewijsstatus gewijzigd en geen productieactivering.
Alle wijzigingen blijven lokaal tot expliciete integratiegoedkeuring.

**Controle van deze vaststelling:** 188 gerichte toetsen geslaagd, 0 mislukt
in de afsluitende runs: 87 bestaande commerciële/betaaltoetsen, 9
documentinstructietoetsen en 92 planning-/impact-/poorttoetsen. De
documentinstructietoets vond eerst drie gewijzigde historische tekstblokken;
de actualiseringen zijn los daarvan geplaatst en de woordelijke historie is
hersteld, zonder de controle of inventarishashes af te zwakken.

```sh
node --test test/commercie.test.js test/claims-btw.test.js test/betaaldienstfee.test.js test/connect-afrekening.test.js test/connect-takken.test.js test/connect-grootboek.test.js test/vrijgave-baseline.test.js
node --test test/agentinstructies.test.js
node --test test/rtg-next-programma.test.js test/rtg-next-planning-guards.test.js test/rtg-next-gates.test.js test/rtg-next-release-binding.test.js test/rtg-next-impact.test.js
node scripts/rtg-next-programma.js --write
node scripts/rtg-next-programma.js --check
git diff --check
```

Het werkboek is uitsluitend opnieuw gegenereerd; scope-lock, acht pakketten,
vier beslispoorten en `PLANNING_ONLY` zijn behouden. Rekensommen en bronpaden
in §9.3 zijn gecontroleerd. Getest op Node v24.18.0, niet op de vereiste Node 26;
geen releasekwalificatie of bewijs dat de nieuwe commerciële keten al werkt.

## RTG NEXT — eerste runtime- en bewijsaansluiting, 13 november 2026

De opdracht om NEXT af te bouwen en te integreren wordt uitgevoerd op een
afzonderlijke ontwikkeltak. De lopende publieke website-release en de bestaande
productiebackend blijven buiten deze wijziging. De 114 bestaande ingangen,
twaalf referentietaken, scope-lock en acht open eigenaarsbesluiten blijven staan.

**P1/P2, begrensde runtimeverbetering:** de bestaande Experience-broker bindt
een aandachtbevestiging nu aan een serverberekende bronrevisie. Een gewijzigde
vluchttijd, datum, status of andere domeininhoud maakt een oude preview ongeldig
vóór de wijziging naar gezien. Een eerder gezien item wordt bij gewijzigde
inhoud opnieuw zichtbaar. Alleen presentatiemetadata is uitgezonderd; oude
previews en acknowledgements zonder revisie verlenen geen stil akkoord.
Historische replay behoudt het oude ontvangstbewijs en bevestigt geen nieuwe
inhoud. Gezien, evidence en idempotentieresultaat worden samen gefinaliseerd
na foutgevoelige voorbereiding. De synchrone eindcontrole bewaakt ook twee
gelijktijdige previews; save-bundeling wordt niet als mutex voorgesteld.
De app herstelt een expliciet `STALE_ATTENTION` met een verse projectie
en nieuw menselijk akkoord. Ook een bronwijziging tussen het getoonde beeld en
de eerste preview vraagt eerst een nieuw beeld; een preview zonder dezelfde
bronrevisie wordt niet bevestigbaar. Bij een onzekere netwerkuitkomst blijft de bestaande
herhaalsleutel behouden. Dit is geen voltooide PlanDossier-implementatie en geen
provider-, boekings- of betaalbevestiging.

**P6, begrensde integratie:** `scripts/experience.js --prove --next-gate=G1`
kan echte uitvoerresultaten rechtstreeks aan de bestaande NEXT-beoordelaar
doorgeven. De originele objecten blijven in hetzelfde proces. Gekopieerde of
ingelezen rapporten krijgen geen uitvoeringsgezag. Een geselecteerde deelproef
kan slagen terwijl de aangevraagde poort terecht blokkeert. De verifier,
menselijke bewijsgrens en twee volledige onafhankelijke G3-builds zijn niet
afgezwakt. Gebruiksinstructies staan in het premium-afbouwplan §19.1.

De regressies voor gewijzigde broninhoud faalden op de oude runtime en slagen
na de reparatie. De echte lokale HTTP-keten controleert een agendatijdwijziging
tussen voorbereiding en akkoord. Dit zijn gerichte lokale proeven, geen
integrale APPWERKT-, browser-, menselijke of productiekwalificatie. Geen
completion-register, providerconfiguratie, productiedatabase of vrijgavebesluit
is opgewaardeerd. De afbouw van de overige referentietaken en kwalificatiepoorten
blijft vereist.

## RTG NEXT — drie gezamenlijke ervaringen, 13 november 2026

De eigenaar kiest expliciet: **“Per paar samenvoegen: drie ervaringen, met een
extra migratie- en ontwerptraject om bestaande functies en gegevens zorgvuldig
over te zetten.”** Dit betreft Salon/Pulse, Wereld/Sociaal en Mall/Commerce.
Het vervangt het eerdere advies voor zes zelfstandige productervaringen in
het premium-afbouwplan §20; de actuele uitvoering staat in §20.13.

De gezamenlijke presentatie behoudt alle bestaande functies, gegevens en
traceerbare capability-id's. Leeftijd, publiek, blokkade, actor, organisatie en
domeinbevoegdheid blijven afzonderlijke grenzen. Geen automatische
kruispublicatie, bredere inzage, dubbele order- of betaalwaarheid. Bestaande
ingangen blijven werken tot een geteste gezamenlijke route hun taken
overneemt. Een eventuele schema-/schrijfmigratie vraagt expliciete mapping,
geïsoleerde migratie- en herstelproeven en controle op intrekking/verwijdering.

De drie productkeuzes zijn hiermee gemaakt; de drie technische consolidaties
zijn niet voltooid verklaard. `SCHERMEIGENAAR.oordelen` houdt hun stand op
`open` en vermeldt de gekozen richting. De vijf overige open consolidaties,
114 capabilitybeloften, scope-lock en G1–G4-bewijsgrenzen blijven intact.
Dit besluit verleent geen providerrecht of productieautorisatie. De bestaande
backend blijft live terwijl NEXT afzonderlijk wordt afgebouwd en getoetst.

## RTG NEXT — portfolio consolideren, 13 november 2026

Aanvullende opdracht van de eigenaar: **“Ik wil ook dat next de apps en
schermen consolideert. Alles moet naar minimaal, clean en volledige, brede
en diepe apps/functies.”** Dit geldt voor het gehele portfolio, niet alleen
de drie hierboven gekozen paren.

Doel is minder zelfstandige gebruikersproducten en minder onnodige scherm-
overgangen, met volledige taken en verdieping binnen de juiste app. Alleen
menu-items verbergen of oude schermen in een nieuwe omhulling plaatsen is
geen consolidatie. Ook niet: elke functie op één dicht scherm proppen.
Een aparte app of scherm heeft een aantoonbaar eigen gebruikersdoel; anders
wordt het een stand, tab, detail of stap binnen de eigenaar van die taak.

De huidige capabilitybeloften vormen de behoudslijst, niet een minimumaantal
apps, schermen of tegels. Iedere bestaande taak krijgt een traceerbare
bestemming en behoudt gegevens, rechten en relevante historie. Canonieke
catalogus-/schermtellingen mogen pas dalen wanneer de overname en oude links
zijn getest. Rapporteer dan het oude bereik én de nieuwe bestemming, zodat
een kleiner aantal schermen nooit een kleinere kwaliteitsverplichting maskeert.
Geen nieuw vast streefaantal zonder inhoudelijke inventarisatie.

Per cluster worden gebruikersdoel, bestaande taken, bron-/schrijfeigenaars,
doelcompositie, migratie, terugval en behoudsproeven uitgewerkt in de bestaande
NEXT-werkpakketten en SCHERMEIGENAAR, niet in een tweede appcatalogus. Menselijke
kwaliteit wordt ook getoetst op vindbaarheid, taakvoltooiing en benodigde
overgangen; minder klikken alleen bewijst geen verbetering. De drie gekozen
paren zijn het begin. Andere samenvoegingen vragen een concrete afweging van
doelgroepen en bevoegdheden; gegevens of functies worden niet alvast gewist.

Dit is een productrichting en bouwopdracht, geen voltooiings- of
productievrijgave. De bestaande backend blijft behouden tot de afzonderlijke
releasevoorwaarden voor een vervanging zijn vervuld.

## RTG NEXT — website als magazinebasis voor apps, 13 november 2026

De eigenaar vult de consolidatieopdracht aan: **“de schermen moeten lijken
op de www. Website. Als een magazine. Slimme swipe dingen. Clean etc etc.
Fotografisch, quotes”**. De bestaande RTG-website is de visuele basis voor
de gezamenlijke apps: redactionele composities, fotografie tot aan de rand,
geverfde merkbeelden, Bodoni/Inter, korte tekst en herleidbare citaten.
Geen nieuwe merkidentiteit of parallel ontwerpsysteem.

Horizontaal bladeren verbindt begrijpelijke hoofdstukken of taakstanden;
verdieping opent doelgericht en mag waar nodig verticaal leesbaar zijn.
Verschillende swipes hebben herkenbare betekenis en zichtbare alternatieven
voor toetsenbord, schermlezer en mensen die niet kunnen vegen. De Edge blijft
het gedeelde bedieningspunt, standaard gesloten en transparant in rust.
Geen terugkeer van volle boven-/onderbalken of losse menusystemen per app.

De magazinevorm is een werkende app en geen stapel artikelcovers. Bij
zoekresultaten, gegevens, formulieren, rechten, prijzen, planning en akkoord
blijft de functionele hiërarchie leidend: egale leesbare vlakken, expliciete
bediening en een duidelijke terugweg. Geen foto of quote die kritieke
informatie of een onvoltooide handeling verdringt. Citaten worden niet
verzonnen en beeldrechten/publieksgrenzen blijven gelden; privébeelden worden
niet automatisch campagnebeeld. Mobiel en desktop delen de taal, niet een
geforceerd identieke indeling. Uitwerking binnen de bestaande DS/Heritage-
componenten en de NEXT-kwalificatie, zonder bestaande functies te schrappen.

### 8 december: RTG Next — expliciet betaalbewijs in de reisbedrijfketen

Binnen NX-03 uit `docs/rtg-unified-business-uitvoeringsplan.md` zijn de
bestaande klassieke en federatieve reisbetalingen aangescherpt. Ontbrekend of
truthy succes, ongeldige boekingsreferenties en een fout naast betaalbewijs
mogen geen betaalbevestiging vormen. Een tegenstrijdige uitkomst behoudt de
oorspronkelijke claim; herstel leest het bestaande bewijs op dezelfde
economische identiteit en int niet nogmaals. Nieuwe inning blijft achter
de actuele bestaande betaal- en huisvrijgavepoorten.

Vijf nieuwe negatieve testgevallen zijn eerst rood uitgevoerd op de oude
bron en daarna groen. De gerichte regressieronde slaagt 80/80, nul skips,
inclusief echte HTTP-routes, tenantgrenzen, twee gelijktijdige SQLite-processen,
herstart en nazorg. De nieuwe foutantwoordproeven zelf gebruiken gesimuleerde
Pay-antwoorden. De twee gewijzigde kernen halen de gerichte AST-scan.

Dit is lokaal bewijs op de gewijzigde werkboom, geen externe provideracceptatie,
PostgreSQL-herstelbewijs, volledige suite of productievrijgave. Settlement,
gedeeltelijke refunds, volledige operationele reisbedrijfkwalificatie en de
overige Next-pakketten blijven open. APPWERKT is niet opgehoogd; niets live gezet.

### 8 december: RTG Next — Business DNA-projectie en meetintegriteit

Het bestaande werkvormenoverzicht verklaart nu de activiteiten en kandidaat-
capabilities van een samengesteld bedrijf, met een organisatie-/zaakgebonden
inhoudsversie. Het blijft een afgeleide projectie, geen extra bedrijfsdatabase,
sessierecht of operationeel bewijs. De beveiligde route blijft aan de sessiezaak
gebonden en krijgt `private, no-store`. De PersonalOS HTTP-benchmark weigert
lege, publieke, foutieve of tijdens de meting van context wisselende composities.

De read-only crypto-inventaris omvat ook browser-JS: 6.962 bronbestanden,
waaronder 1.412 browserbestanden. 532 bundeldelen worden via de bestaande
bytegelijke canonieke bundels ontleed; verschillen of ontbrekende bron falen.
Geen sleutels of bronfragmenten in de inventaris; geen volledige CBOM-claim.

De gerichte regressieronde slaagt 86/86 zonder skips. De verwijderde
organisatiebinding gaf bij defectinjectie de verwachte falende profieltest.
Scope en open werk staan in paragraaf 17 van het bestaande gecombineerde plan.
Dit voltooit niet het gehele programma: zakelijke onboarding, complete
bedrijfsprocessen, productiebelasting, provideracceptatie en onafhankelijke
kwalificatie blijven open. Geen APPWERKT-status verhoogd en niets gedeployd.

### 8 december: bedrijfsinrichting — van projectie naar bedienbaar voorstel

De bestaande leveranciersapp toont onder Beheer de huidige bedrijfsactiviteiten
en laat de manager handmatige aanvullingen vergelijken. De keuzelijst en de
vergelijking gebruiken de bestaande werkvormeneigenaar. De nieuwe beveiligde
voorstelroute is alleen voor managers, is zaak- en versiegebonden en activeert
niets. Vergunningen, rechten, operationele inrichting en lopende verplichtingen
worden niet als beoordeeld voorgesteld. Details en open grenzen staan in
paragraaf 18 van `docs/rtg-unified-business-uitvoeringsplan.md`.

42 gerichte kern-/HTTP-/poorttests en één echte Chromium-schermproef zijn lokaal
geslaagd. Afzonderlijke defectinjecties in de versie- en managerpoort zijn beide
door hun negatieve proef gevonden. Vier gewijzigde bronbestanden halen de
AST-controle; de ontwerpcontrole meldt geen schendingen. Het is geen volledige
suite of platformkwalificatie. Activatie en de gehele zakelijke werkdag blijven
open; APPWERKT is niet opgehoogd en er is niets live gezet.

### Vervolg RTG Next — regelsimulatie en invoergrenzen

De bestaande bedrijfsregel-eigenaar weigert nu ongeldige drempelbedragen zonder
ze in nul om te zetten. De nieuwe alleen-lezen simulatie gebruikt de bestaande
regelselector en basiseisen, werkruimtepoort en semantische regelversie. Zij
verleent geen goedkeuring. Drempels, scopes, historie, rechten en vergelijking
met echte contractkeuringen zijn gericht getest. De oude omzettingsfout maakt
de nieuwe negatieve invoerproef aantoonbaar rood; de correctie is hersteld.
De bedrijfsprofielbrowserproef dekt nu ook een werkelijk vertraagd antwoord bij
gewijzigde invoer. Zie paragraaf 19 van het bestaande uitvoeringsplan voor
reikwijdte en open grenzen. Studio-publicatie en visuele regelbediening blijven
open. Geen APPWERKT-status verhoogd en geen publicatie uitgevoerd.

### Vervolg RTG Next — regelontwerp zonder activering

De bestaande regelsimulatie kan nu één nieuwe of gewijzigde bedrijfsregel
vergelijken met de huidige stand, op basis van een verplichte actuele versie.
Ontwerpen en opslaan delen dezelfde validatie en regelselector. Een echte
HTTP-keten vergelijkt het voorstel met de keuring van daarna aangemaakte
contracten; een defectinjectie bewijst dat de projectie geen gedeelde regelopslag
mag gebruiken. 33 gerichte regressietests slagen. De visuele bediening en de
inhoudgebonden publicatiebevestiging blijven open. Zie §20 van het bestaande
RTG Next-uitvoeringsplan; geen volledige kwalificatie of publicatie geclaimd.

### Vervolg RTG Next — persoonsgebonden regelpublicatie

Regelvoorstellen gebruiken nu de bestaande commandoketen voor voorbereiding,
eenmalige bevestiging en actiebon. Opslaan gebruikt de inhoud van het bewaarde
plan en dezelfde regeldomeinschrijver; actuele rechten en regelversie worden
opnieuw gecontroleerd. Overname van een persoonlijk plan door het gedeelde
beheertoken is na een rode HTTP-proef afgesloten. De gerichte regressieronde
telt 43 geslaagde tests. §21 van het bestaande uitvoeringsplan beschrijft de
grenzen: nog geen onafhankelijk bewijs van menselijke aanwezigheid, visuele
bediening of volledige crashkwalificatie. Geen productstatus verhoogd.

### Vervolg RTG Next — herstel van commandoplannen

Een echte JSON-herstartproef vond verlies na een bevestigd plan; opslagfout-
injectie vond daarna een regel die ondanks mislukte opslag in RAM bleef staan.
Plan en uitvoering gebruiken nu de bestaande duurzame bundel met uitgestelde
HTTP-bevestiging en gericht herstel van hun eigen mutaties. De nieuwe proef
controleert JSON en SQLite, SIGKILL vóór en na uitvoering, twee opslagfouten en
herhaling zonder dubbel effect. Zie §22 van het bestaande uitvoeringsplan voor
preciese grenzen. Dit is geen PostgreSQL-/failoverkwalificatie of productvrijgave.

### Vervolg RTG Next — visuele regelbediening

De bestaande werkapp kan contract- en uitgaveregels vergelijken, voorbereiden
en persoonlijk bevestigen via dezelfde domeinroutes. Een echte browserproef
controleert de volledige bediening en blokkeert een verouderd plan nadat een
andere beheerder de regel heeft gewijzigd. Met de HTTP-regelproeven slagen 20
gerichte tests. Zie §23 van het uitvoeringsplan voor reikwijdte en open grenzen;
dit is geen volledige Studio- of APPWERKT-kwalificatie en niets is gepubliceerd.

### Vervolg RTG Next — sessieraces in WorkOS

Vier eerst falende proeven bewezen dat oude antwoorden een nieuwe sessie konden
uitloggen of de gekozen werkruimte overschrijven. De bestaande sessiekern bindt
deze overgangen nu aan een generatie en controleert het account bij bootstrap.
Regelbeheer wist oude invoer direct bij sessiewisseling. Een echte browserproef
houdt een serverantwoord vast tot na opnieuw inloggen en bewijst dat er geen
oude bevestiging verschijnt. Elf gerichte tests slagen; §24 van het bestaande
uitvoeringsplan beschrijft de grenzen. Geen algemene privacykwalificatie of
productstatusverhoging.

### Vervolg RTG Next — historisch regelherstel

Contract- en uitgaveregels kunnen vanuit de bestaande werkapp naar een
volledige historische inhoud terug, via dezelfde vergelijking en persoonlijke
commandobevestiging. De server kiest de inhoud uit eigen historie; vervalste
waarden en onvolledige oude scope worden geweigerd. Terugzetten maakt een
nieuwe wijziging en bewaart de historie. Een echte HTTP-proef laat een reeds
actief contract onaangetast; browserbediening en regressies slagen samen met
34 tests. Zie §25 van het uitvoeringsplan voor grenzen; geen volledige Studio-
of productkwalificatie en geen publicatie.

### Vervolg RTG Next — Business DNA per vestiging

Het bestaande Concern-beeld en scherm tonen nu samengestelde activiteiten uit
de gekoppelde zaakprofielen, met bronverwijzingen en een contextgebonden versie.
Verplaatsen wijzigt de projectie zonder de zaakadministratie te kopiëren of te
wissen. Een gesloten vestiging kan geen nieuwe zaak meer opnemen; een gerichte
defectinjectie bewijst dat de sluitingsproef deze poort werkelijk bewaakt.
Kern-, echte HTTP- en browserproeven slagen. §26 van het uitvoeringsplan benoemt
de precieze dekking en resterende activatie-/rolketens. Geen productvrijgave.

### Vervolg RTG Next — activiteiten koppelen via Concern

De eigenaar kan bestaande zaken uit zijn actuele beheerrelaties kiezen en na
afzonderlijke bevestiging koppelen of losmaken. De bestaande routes controleren
de meegestuurde profielversie en het actuele beheerrecht. Browserproeven dekken
annuleren, losmaken en opnieuw koppelen; de HTTP-proef trekt het echte beheerrecht
in en ziet een eerdere keuze daarna geweigerd. Zie §27 van het uitvoeringsplan:
geen nieuwe rechtenbron, geen volledige operationele activering en geen release.

### Vervolg RTG Next — Concern-context bij vertraagde antwoorden

Een rode browserproef toonde Alfa-inhoud onder de keuze Bravo. Het scherm
verwerpt nu oude laadrondes en verwijdert de oude bediening bij wisselen.
Een echte twee-tabbladenproef controleert uitloggen terwijl een serverantwoord
onderweg is; de oude zaakbediening keert niet terug. De testopzet is gecorrigeerd
zodat een herlaad niet zelf opnieuw een accounttoken injecteert. Zie §28 van
het uitvoeringsplan voor reikwijdte; geen algemene privacy- of productclaim.

### Vervolg RTG Next — impact van vestigingsactiviteiten

Concern vergelijkt vóór bevestiging welke activiteiten en mogelijke functies
bij koppelen of losmaken veranderen. Het scherm bindt bevestiging aan het
huidige én voorgestelde profiel; de server rekent dit opnieuw en controleert
actuele koppelrechten. Personeel, vergunningen en verplichtingen blijven
expliciete afzonderlijke beoordelingen. 23 gerichte kern-, HTTP-, browser- en
domeingrensproeven geslaagd; zie §29 van het uitvoeringsplan voor de exacte
grenzen. Geen volledige operationele activering, productkwalificatie of release.

### Vervolg RTG Next — WorkOS-dashboardcontext

Het start- en directiebeeld verwerpen antwoorden uit eerdere werkruimtes of
laadrondes en wissen hun gegevens bij sessiewisseling. Twee rode proeven
bevestigden de oorspronkelijke overschrijving; 11 gerichte proeven en 2
Chromium-ketens slagen na herstel. Zie §30 van het Unified Business-plan.
De zakelijke PersonalOS-compositie en volledige contextkwalificatie blijven
open; dit herstel verhoogt geen APPWERKT-status en is niet gepubliceerd.

### Vervolg RTG Next — snelle acties zijn bediening

De tien WorkOS-startacties openen nu bestaande formulieren of leespanelen,
met focus op het juiste veld; openen schrijft niets. Niet-bestaande of
verkeerd benoemde verwijzingen zijn gecorrigeerd, niet als voltooid meegeteld.
Een echte browserroute maakt vanaf de briefing een taak en leest haar terug.
12 gerichte proeven en 4 Chromium-ketens slagen; de tijdelijke lege
identiteitskop uit §30 is daarbij hersteld. Zie §31 van het uitvoeringsplan:
geen volledige procesdekking, productkwalificatie of publicatie.

### Vervolg RTG Next — module- en formuliercontext

De bestaande WorkOS-modulelijsten, uitgaven en generieke formulieren binden
hun antwoorden aan de huidige laadronde en werksessie. Oude taken overschrijven
geen contractenpaneel; sessiewisseling wist formuliergegevens en zoektermen.
15 gerichte proeven en 5 Chromium-ketens slagen. Zie §32 van het
uitvoeringsplan voor reikwijdte en resterende uitbreidingspanelen. Geen
APPWERKT-statusverhoging, volledige isolatieclaim of productiepublicatie.

### Vervolg RTG Next — Concern-bedrijfsprofiel binnen WorkOS

De eigenaar kan via de bestaande entiteitskoppeling in WorkOS de actuele
Concern-vestigingen en activiteiten lezen. Account, persoonlijk lidmaatschap,
beheerrecht en entiteitseigendom worden per aanvraag gecontroleerd. De
leesafhankelijkheden zijn gedeclareerd; geen tweede bron of nieuw rechtenmodel.
16 gerichte proeven slagen, inclusief echte account-/browserketen en directe
weigering na rolintrekking. Zie §33 van het uitvoeringsplan. Zakelijke
PersonalOS en medewerker-scopes blijven open; geen productstatusverhoging.

### Vervolg RTG Next — vestigingsscope bij gedelegeerd beheer

WorkOS-beheer geeft niet vanzelf inzage in de hele gekoppelde onderneming.
De bestaande Concern-scopepoort begrenst de bedrijfsprofiellezing nu per
vestiging voor niet-eigenaren. De echte keten bewijst scopewijziging,
afdelingsgrens, rolverlies, verstreken dienstverband en een niet-meetellende
directierol bij een andere werkgever. Zie §34; 9 gerichte proeven geslaagd.
Operationele medewerkersroutes en zakelijke PersonalOS blijven open.

### Vervolg RTG Next — afgewezen personeelswijziging zonder rechtenlek

Concern valideert een dienstverbandwijziging nu volledig voordat rol en scope
op de levende bronrij worden toegepast. Onbekende, vreemde en gesloten
vestigingen laten de oorspronkelijke rij intact. De echte WorkOS-keten bewijst
dat een afgewezen promotie geen profielinzage oplevert. 25 gerichte tests slagen;
zie §35 van het uitvoeringsplan. Dit is geen bewijs voor opslagfalenherstel of
volledige productkwalificatie.

### Vervolg RTG Next — bestaande werkdaggegevens zichtbaar

De WorkOS-werktafel toont nu de al aanwezige uitgaven-, onboarding- en
nieuwsbronnen. Bronuitval wordt geen blok met ontbrekende getallen; verboden
bronnen verschijnen niet als ontbrekende functies. 12 gerichte tests slagen,
inclusief vier browserketens met echte gegevens en bestaande acties. Zie §36
van het uitvoeringsplan. Zakelijke PersonalOS en de volledige operationele
werkdag blijven open; geen productstatusverhoging of publicatie.

### Vervolg RTG Next — werkdagoverzichten openen hun bestaande module

Elf zakelijke overzichtsblokken zijn nu direct bruikbaar als ingang naar hun
bestaande module. De adapter voert geen mutatie uit en wist oude zoekfilters.
Zeven gerichte contracttests en vier browserketens slagen; de uitgebreide
keten toetst alle elf ingangen, toetsenbordbediening en bestaande taakopslag.
Zie §37. Dit is geen volledige sectorwerktafel of productkwalificatie.

### Vervolg RTG Next — inloggen zonder oude sessie-effecten

De inlogcallback kan een nieuwere werksessie niet meer wissen of openen op
basis van een oud antwoord. Een lege of mislukte controle opent niets; een
actuele weigering blijft zichtbaar. Tien gerichte scriptproeven en vier echte
browserketens slagen. Zie §38 voor bewijs en begrenzing. Geen volledige
productkwalificatie of publicatie.

### Vervolg RTG Next — werksessie veilig tussen tabbladen

Een andere tab die de sessie wijzigt sluit nu de oude lokale WorkOS-sessie,
zonder de nieuwe opgeslagen sessie te verwijderen. Focus en API-aanroepen
controleren ook gemiste opslagwijzigingen. Dertien gerichte scriptproeven en
vier browserketens slagen, inclusief twee echte tabbladen met een vertraagd
serverantwoord. Zie §39. Geen bewijs voor tokenintrekking op andere apparaten
of volledige productkwalificatie.

### Vervolg RTG Next — agendabron en zakelijke compositiegrens

WorkOS leest de persoonlijke agenda nu met de canonieke sleutelhelper, zodat
echte afspraken niet langer als een lege agenda verschijnen. De echte keten
bewijst afzonderlijke afspraken voor twee gekoppelde leden, geen notitie-inhoud
en geen persoonlijk blok voor het beheer-token. 17 gerichte tests slagen.
Zie §40: PersonalOS/Experience hebben nog geen gekwalificeerde zakelijke
vestigingscontext; deze reparatie claimt die compositie niet.

### Vervolg RTG Next — Experience-antwoorden niet cachebaar

Persoonlijke Experience-antwoorden vallen nu onder de centrale no-store-regel,
ook vóór authenticatie en bij een herhaalde opdracht uit de idempotentielaag.
De echte dubbele brokeropdracht onthulde dat routegebonden headers daarvoor
onvoldoende waren. 17 gerichte HTTP-/kernproeven slagen; één domeineffect en
één bewijsrecord blijven behouden. Zie §41, inclusief de nog vereiste
autoritatieve zakelijke baseline voor Experience-contexten.

### Vervolg RTG Next — brongebonden zakelijke contextbeschrijving

Het bestaande startantwoord beschrijft nu de actieve werkruimte en het
persoonlijk gekoppelde lidmaatschap in het bestaande Experience-formaat.
De context blijft stabiel; een rolwijziging verandert de revisie. 17 gerichte
kernproeven en vijf echte ketens slagen. Zie §42: dit object verleent geen
rechten en is nog niet als zakelijke brokercontext geactiveerd. Volledige
PersonalOS-compositie en productiekwalificatie blijven open.

### Vervolg RTG Next — eenduidige zakelijke productie-identiteit

Dubbele lidrecords voor hetzelfde account worden nu door de bestaande
productiepoort geweigerd; objectvolgorde mag geen bevoegdheden bepalen.
De eerst falende proef is na reparatie groen. 28 gerichte proeven slagen,
inclusief verse rolberekening, intrekking, tenantgrenzen, opslaguitval en
bestaande HTTP-/browserketens. De credential-deur noemt nu ook bedrijfsprofiel
en regelsimulatie. Zie §43: de nieuwe productiepoortketen gebruikt een
gecontroleerde opslagadapter en is geen PostgreSQL-productiekeuring.

### Vervolg RTG Next — zakelijke bronnen zonder persoonlijke nevenlezingen

De bestaande WorkOS-startdeur kan nu een expliciet werkruimtebeeld leveren.
Alle vijftien bronnen zijn bij hun eigenaar geclassificeerd. Persoonlijke en
ongeclassificeerde bronnen worden daarin niet aangeroepen; actuele rechten
blijven bepalend. Twaalf gerichte proeven en twee echte HTTP-/browserketens zijn
groen. Zie §44 voor bewijs en grenzen: dit activeert nog geen zakelijke
Experience-broker en verandert de bestaande persoonlijke werktafel niet.

### Vervolg RTG Next — zakelijke Experience-leesintegratie

De bestaande Experience-projectieroute leest nu een expliciete eigen werkruimte
via dezelfde WorkOS-poort en bronassembler. In productie gaat daar dezelfde
verse autoritatieve baseline aan vooraf. Privébronnen, client-projecties en
vreemde lidmaatschappen blijven buiten het beeld; actuele rollen bepalen de
blokken. Dertig gerichte proeven en vijf echte ketens slagen. Zie §45: dit is
alleen de leesintegratie. Zakelijke brokeracties, objectverwijzingen, resume,
PersonalOS en productie-/PostgreSQL-kwalificatie blijven open.

### Vervolg RTG Next — brongebonden zakelijke objectreferenties

Taken, projecten, verkoopkansen en nieuwsartikelen krijgen in de zakelijke
Experience-projectie stabiele, werkruimtegebonden referenties uit de bestaande
bronselectie. Geen tweede opslag, fictieve objecten of onbewezen deeplinks.
Persoonlijke voorkeuren worden niet meer voor zakelijke sortering gelezen.
Zeventien gerichte proeven en vijf echte HTTP-/browserproeven slagen, inclusief
echte taakaanmaak, herhaalde projectie en afronding. Zie §46 voor de grenzen.

### Vervolg RTG Next — van zakelijke objectlink naar echt dossier

Experience-objectlinks openen het bestaande WorkOS-paneel via de bestaande
dossierroute, met nieuwe toegangscontrole bij iedere lezing. Oude feiten en
vertraagde antwoorden blijven niet staan na een contextwisseling. De echte
browserketen bewijst openen, intrekken, verversen en opnieuw toelaten; veertien
gerichte scriptproeven slagen. Een aangetoond verversprobleem is opgelost met
een bereikbare dossierknop. Zie §47; zakelijke mutaties en PersonalOS zijn
hiermee nog niet voltooid.

### Vervolg RTG Next — actuele zakelijke bevestigingsstap

Plan, zoekresultaat, bevestigingsknop en uitvoeringsuitslag in de bestaande
WorkOS-commandobalk zijn nu opdracht- en sessiegebonden. Oude antwoorden kunnen
geen nieuwe bevestiging vervangen; dubbel klikken stuurt één uitvoering en een
onzekere uitslag wordt niet automatisch herhaald. Zeven gerichte proeven en
negen echte ketenproeven slagen; de uitgebreide browserproef houdt daarnaast
een echt oud planantwoord vast en is groen. Zie §48: dit beschermt de bestaande
uitvoerder, maar voltooit de zakelijke Experience-brokerintegratie nog niet.

### Vervolg RTG Next — onzeker antwoord veilig terugvinden

Nieuwe zakelijke actiebonnen zijn aan het oorspronkelijke plan gekoppeld.
De commandobalk biedt na een onzekere uitvoering een uitsluitend lezende
controle. Bonnen en aantallen volgen eigendom en actuele rechten; ontbrekend
bewijs wordt niet als niet-uitgevoerd voorgesteld. Twaalf gerichte proeven en
tien echte HTTP-/browserproeven slagen, inclusief verloren antwoord na echte
taakcommit, teruggevonden bon en exact één uitvoering. Zie §49; productieherstel,
zakelijke brokerintegratie en eindkwalificatie blijven open.

### Vervolg RTG Next — begrensde zakelijke domeinuitvoerder

De bestaande uitvoerder weigert onbekende werkwoorden, verkeerde actor of
werkruimte, ontbrekende rechten en ongeldige invoer vóór een domeinmutatie.
Alleen-lezen wordt nu ook bij gecombineerde rollen in beide commandostappen
afgedwongen. Twaalf gerichte proeven en dertien echte HTTP-/browser-/herstartproeven
slagen. Zie §50: behoud van domeineigendom en herstel is lokaal bewezen, maar
de zakelijke Experience-mutatie en platformbrede kwalificatie blijven open.

### Vervolg RTG Next — gelijktijdigheid in de gedeelde broker

Een vastgehouden domeinadapter maakte aantoonbaar dat de algemene broker dezelfde
actie gelijktijdig kon betreden. Proceslokale bewaking laat herhalingen met
dezelfde sleutel nu wachten en het duurzame resultaat herlezen; een andere
sleutel voor dezelfde lopende preview wordt geweigerd. Onafhankelijke acties
blijven vrij. 32 gerichte proeven en zeven echte HTTP-proeven slagen. Zie §51:
dit is geen clustergrendel of generieke rollback en opent nog geen zakelijke
Experience-mutatie.

### Vervolg RTG Next — duurzame Experience-voorstellen

De algemene broker neemt alleen deel aan een reeds duurzame buitenbundel.
De preview-HTTP-route wacht nu eveneens op duurzame opslag voordat zij een
bevestigbaar voorstel teruggeeft. Beide fouten zijn eerst gereproduceerd,
waaronder een werkelijk verdwenen voorstel na SIGKILL. 35 gerichte proeven en
negen echte HTTP-/herstartproeven slagen; JSON en SQLite behouden voorstel,
afspraak en één bewijs over harde herstarts. Zie §52 voor de nog open grenzen.

### Vervolg RTG Next — replay na opslagfout

Een echte verloren commit gaf bij de tweede aanvraag onterecht een succesvol
RAM-replayantwoord. Replay gaat nu opnieuw door de bestaande duurzame
opslaggrens, zonder tweede domeinaanroep of bewijsregel. 36 gerichte proeven en
zeven echte HTTP-/herstartproeven slagen. Zie §53: herbevestiging is geen
generieke rollback en kwalificeert nog geen nieuwe zakelijke brokeracties.

### Vervolg RTG Next — voorbereide bewijsafronding

De bestaande Experience-eigenaar berekent bewijs en herhaalontvangst nu volledig
voordat zij de stand aanpast. Voorbereidingsfouten laten de bronstand intact;
verbruikte previews en gebruikte sleutels worden niet opnieuw afgerond.
38 gerichte proeven en zes echte HTTP-/herstartproeven slagen. Zie §54: dit
bereidt geïsoleerde database-uitvoering voor maar vervangt die aansluiting niet.

### Vervolg RTG Next — attention zonder voortijdige mutatie

Een fout vóór bewijsafronding liet nog een gezien-markering achter. De adapter
bereidt nu alleen voor; de bestaande Experience-eigenaar schrijft attention,
bewijs en ontvangst samen na succesvolle voorbereiding. 40 gerichte proeven
en zes echte HTTP-/herstartproeven slagen. Zie §55 van de uitvoeringsbijlage:
de database-isolatie en zakelijke brokerintegratie blijven open.

### Vervolg RTG Next — duurzame SQLite-collectiepoort

De bestaande collectiepoort kan expliciet dezelfde FULL-garantie vragen als
de duurzame SQLite-schrijver, inclusief no-opbarrière en beleidsherstel.
Onbewezen opslagvarianten weigeren deze nieuwe optie vóór uitvoering.
40 opslagproeven en zes Experience-HTTP-/herstartproeven slagen; de brede
repositorycontrole heeft nog open meldingen. Zie §56 van de uitvoeringsbijlage:
de brokerbedrading en overige opslagvarianten zijn nog niet voltooid.

### Vervolg RTG Next — bevestigde JSON-collectiecommit

De bestaande JSON-schrijver bevestigt zijn volledige fsync/rename-keten nu
expliciet aan de collectiepoort. Een fout vóór rename herstelt RAM; een fout
erna blijft onzeker en bewaart de volledige ontvangst voor herbevestiging.
50 opslagproeven en zes Experience-HTTP-/herstartproeven slagen. Zie §57:
PostgreSQL-bedrading, geïsoleerde brokeruitvoering en eindkwalificatie blijven open.

### Vervolg RTG Next — PostgreSQL-collectiepoort met expliciet schrijfbeleid

De duurzame optie is door de bestaande opslagrij en verzoekaudit heen
aangesloten. PostgreSQL verifieert het schrijfbeleid vóór uitvoering en
herbevestigt bestaande ontvangsten met een eigen synchrone commit.
22 opslagproeven, negen echte PG-testresultaten en 40 Experience-proeven slagen.
Zie §58: brokerisolatie, failover, prestatiemeting en eindkwalificatie blijven open.

### Vervolg RTG Next — geïsoleerde attention-uitvoering

De bestaande attention-intentie gebruikt nu de duurzame collectiepoort voor
status, previewverbruik, bewijs en ontvangst samen. De contextgebonden
werkkopie sluit asynchrone ontsnapping af. 44 gerichte proeven slagen; de
JSON/SQLite-herstartketens controleren nu ook attention en dezelfde ontvangst.
Zie §59: overige domeinacties, de PG-brokerketen en eindkwalificatie blijven open.

### Vervolg RTG Next — PG-brokerketen en lezen zonder scheppen

Twee echte PostgreSQL-workers bevestigen dezelfde attention eenmaal; een
nieuwe worker herhaalt dezelfde ontvangst. De echte HTTP-/herstartproef vond
en sloot verborgen opslagmutaties in het WorkOS-overzicht. Twee PG-ketenproeven
en 88 domein-/regressieproeven slagen. Zie §60: vroege opstartschrijfpogingen,
andere intenties en brede eindkwalificatie blijven open.

### Vervolg RTG Next — gecontroleerde opstart en commitcrashes

De demo-personeelsvoorbereiding wacht binnen de bestaande pre-ready fase op
de accountspiegel; de collectiecommitrij loopt uit vóór het sluiten van die
fase. PG-pasgeschiedenis overleeft aantoonbaar een harde herstart zonder
duplicatie. Echte workercrashes vóór en na SQL-COMMIT bewijzen rollback of
replay van dezelfde attention-ontvangst. Vier PG-proeven en negentien
aanvullende regressieproeven slagen. Zie §61: dit kwalificeert geen andere
intenties, provideracties of platformbrede productie-eigenschappen.

### Vervolg RTG Next — zakelijke snapshotherstelgrens

WorkOS draait een reeds zichtbare JSON-snapshot niet meer alleen in RAM terug
wanneer directorybevestiging ontbreekt. Taak, verbruikt plan en actiebon blijven
samen; het antwoord blijft een fout. De eerst falende regressie en de echte
bestands-/procesherstartproef slagen, naast de bestaande gerichte uitvoerings-
en boncontroles (veertien proeven). Zie §62: dit activeert nog geen zakelijke
broker en bewijst geen stroomuitvalbestendigheid van een onbevestigde rename.

Aanvullend herstelt dezelfde commitgrens nu ook een ongeldige handlerretour
vóór de opslagbundel sluit. De achttien gerichte proeven omvatten twee eerst
falende regressies en JSON/SQLite-herstart zonder de afgewezen taak. Zie §62;
zakelijke brokeractivatie blijft een afzonderlijk open integratiestuk.

### Vervolg RTG Next — zakelijke commando-inventaris

Werkstart, boninzage en Experience delen nu de bestaande WorkOS-handelingstabel
voor beschikbare commando's. Actuele rechten en alleen-lezen bepalen wat wordt
getoond; de projectie draagt de domeineigenaar en bestaande app-ingang, geen
nieuwe uitvoeringsbevoegdheid. 37 gerichte proeven slagen. Zie §63: aansluiting
van de browser en zakelijke broker blijft open.

### Vervolg RTG Next — commando's in de bestaande WorkOS-bediening

De werkstart toont de serverinventaris en opent de bestaande taak-, ticket- of
regelbediening zonder automatisch een plan of uitvoering aan te vragen.
Sessiewisseling en nieuwe keuzes maken oude knoppen ongeldig. Dertien gerichte
browsercodeproeven en de echte commandobalk-browsertest slagen. Zie §64: de
algemene zakelijke Experience-broker en brede eindkwalificatie blijven open.

### Vervolg RTG Next — identiteitsbinding in de zakelijke werkkopie

De bestaande WorkOS-identiteitscontrole kan nu dezelfde beslisregels toepassen
op een complete commitwerkkopie, zonder cacheterugval of tweede opslaglezing.
De oorspronkelijke requestcontext blijft intact. Twintig verschillende
gerichte context-/credentialproeven slagen, inclusief de bestaande HTTP-
sleutelketen. Zie §65: de ingang opent zelf geen transactie; aansluiting van
rollen, domeinmutatie en ontvangst binnen één commit blijft nog nodig.

### Vervolg RTG Next — gedeelde afronding van werkhandelingen

De bestaande commandoroute gebruikt één domeinafronding voor uitvoering,
planverbruik, actiebon en journaal. Actuele actor, werkruimte, rechten en het
oorspronkelijke planobject blijven vereist; opslaan en antwoorden blijven bij
de commitlaag. Dertig gerichte proeven slagen, inclusief HTTP en echte
opslag-/herstartproeven. Zie §66: zakelijke brokeractivering, gezamenlijke
quota-/rollencontrole en brede eindkwalificatie blijven open. Geen uitrol.

### Vervolg RTG Next — quota en rollen uit dezelfde zakelijke werkkopie

De interne WorkOS-werkkopie gebruikt nu dezelfde contractregel zonder cache-
of write-behind-terugval. De bestaande rollenpoort leest het gebonden lid;
quota-uitputting, ontbrekende quota-engine en alleen-lezen behouden hun grens.
27 gerichte proeven slagen, inclusief de bestaande contract-HTTP-keten. Zie
§67: de volledige duurzame zakelijke commit, replay en brokeractivering
blijven nog te bouwen en te kwalificeren. Geen uitrol.

### Vervolg RTG Next — zakelijke duurzame opslaggrens

Een interne factory verbindt de bestaande poorten met de typed duurzame
commit van tenants en werkruimtes. Vijftien gerichte proeven slagen, waaronder
echte JSON-/SQLite-terugrol en herstart na harde processtop met gezamenlijke
taak, actiebon, journaal en quotum. Zie §68: productiebedrading, PostgreSQL-
concurrentie, bevestiging en brokerreplay blijven open. Geen uitrol.

### Vervolg RTG Next — zakelijke PostgreSQL-serialisatie

Twee echte processen zijn tegelijk op dezelfde tenantgrendel getest, zowel met
een krap als ruim quotum. Beide proeven slagen: één taak, bon en journaalregel,
correct planverbruik en overeenkomstige quota. De proeven zijn opgenomen in
de bestaande PostgreSQL-toetslijst. Zie §69: dit is nog geen brokerreplay;
SQL-crashherstel, bevestiging en productiebedrading blijven open. Geen uitrol.

### Vervolg RTG Next — zakelijke SQL-crashgrens

Vier PostgreSQL-proeven slagen, inclusief echte SIGKILL direct vóór en ná
COMMIT. De gezamenlijke tenant-/werkruimtestaat blijft volledig oud of nieuw;
een verbruikt plan wordt niet opnieuw uitgevoerd. Zie §70: dezelfde ontvangst
teruggeven bij herhaling, gebruikersbevestiging en productiebedrading blijven
open. De proefhelper is geen publieke bevestigingsroute. Geen uitrol.

### Vervolg RTG Next — gedeelde bevestigingsbeslissing

De bestaande WorkOS-route gebruikt nu één herbruikbare bevestigingscontrole
voor actor, werkruimte, planidentiteit, tijd, code en actuele rechten.
23 gerichte proeven slagen, inclusief de bestaande HTTP-commandoketen en
opslagherstel. Zie §71: zakelijke brokerpreview/ontvangst en de typed commit
moeten nog worden verbonden zonder dubbele bevestiging. Geen uitrol.

### Vervolg RTG Next — gedeelde bevestig-en-uitvoeropdracht

WorkOS HTTP en de zakelijke PostgreSQL-proeven gebruiken dezelfde volledige
domeinopdracht voor plan, bevestiging, uitvoering en actiebon. Vijf echte
PostgreSQL-proeven en achttien overige gerichte proeven slagen. Zie §72:
brokerpreview, ontvangst/replay en zakelijke contextactivatie blijven open.
Geen nieuwe planopslag, publieke route of uitrol.

### Vervolg RTG Next — gezamenlijk zakelijk effect en Experience-ontvangst

De interne typed commit kan de bestaande Experience-opslag meenemen naast
tenant en werkruimte. 22 gerichte proeven slagen, inclusief echte JSON-/SQLite-
terugrol na ontvangstafronding en harde herstart met gekoppelde bon en bewijs.
Zie §73: de echte brokerpreview/replay, drie-collectie-PostgreSQL-kwalificatie
en productiebedrading blijven open. Geen tweede bewijsregister of uitrol.

### Vervolg RTG Next — drie-collectie-PostgreSQL-kwalificatie

Negen echte PostgreSQL-proeven slagen, inclusief races en SIGKILL aan beide
kanten van COMMIT met gekoppelde zakelijke actie en Experience-ontvangst.
Nieuwe opslaginstanties bevestigen de corresponderende bon en integere
bewijsketen. Zie §74: publieke brokerpreview, geautoriseerde replay en
productiebedrading blijven open. Geen productstatusverhoging of uitrol.

### Vervolg RTG Next — gedeelde zakelijke voorstelopbouw

De bestaande planroute gebruikt één herbruikbare domeinvoorbereider voor
interpretatie, rechten en planvorm. 43 gerichte proeven slagen, inclusief
bedrijfsregelpublicatie met opslagfouten en harde herstart. Zie §75: dezelfde
voorbereider moet nog met brokerpreview en replay worden verbonden. Geen
tweede planregister, zakelijke intentactivering of uitrol.

### Vervolg RTG Next — zakelijke runtime-adapter

Een interne brokeradapter gebruikt dezelfde WorkOS-voorstel- en uitvoerfuncties
als de HTTP-route. Achttien gerichte proeven slagen; de planvingerafdruk en
actuele domeincontrole weigeren gewijzigde inhoud of bevoegdheden. Zie §76:
de adapter is nog niet publiek geregistreerd; contextbinding, brokerpreview
en geautoriseerde replay blijven te integreren. Geen uitrol.

### Vervolg RTG Next — tijdelijke zakelijke Experience-context

De contextmodule kan een door WorkOS gecontroleerde werkruimte tijdelijk
binden, zonder privéactierechten, andere actoren of async-doorlekken.
Dertig gerichte proeven slagen, inclusief de echte zakelijke adapter binnen
en buiten de scope. Zie §77: montage met broker en productiecommit blijft
open; publieke contextactivering blijft uit. Geen uitrol.

### Vervolg RTG Next — gezamenlijke zakelijke brokerketen

De bestaande broker heeft interne zakelijke preview-/uitvoer-ingangen met
actuele autorisatie bij replay. De Experience-kern monteert ze via de WorkOS-
eigenaar in dezelfde drie-collectiecommit. 27 gerichte proeven en 19 echte
PostgreSQL-proeven slagen, inclusief gelijktijdige processen en SIGKILL vóór
en ná COMMIT. Zie §78–79 van het bestaande uitvoeringsplan. Publieke bediening,
volledige JSON/SQLite-ketenkwalificatie en meting ná de buitencommit blijven
open. Geen productstatusverhoging of uitrol.

### Vervolg RTG Next — lokale brokerkwalificatie en observatie na commit

De echte zakelijke brokerketen is nu ook op JSON en SQLite beproefd over
previewherstel, rollback, harde herstart, replay en opgeslagen rechtenintrekking.
Dezelfde kernelmontage blijft op PostgreSQL groen. Operationele observaties
gebruiken de bestaande meters en volgen pas na de buitencommit; een meterfout
verandert het productbesluit niet. Zie §80–81 van het uitvoeringsplan voor
bewijs en grenzen. Publieke routing, bediening en bredere programma-afbouw
blijven open. Geen uitrol of productstatusverhoging.

### Vervolg RTG Next — contextgebonden bewijsinzage

Persoonlijke bewijslezing schermt zakelijke inhoud af; de interne zakelijke
inzage hercontroleert werkruimte en actuele handelingrechten. De bronketen
blijft intact en een selectie wordt niet als zelfstandig verifieerbare export
gepresenteerd. De ketencontrole detecteert nu ook verdwenen eindregels tegenover
het opgeslagen keteneinde. Zie §82 van het uitvoeringsplan voor de selectie-,
opslag-, HTTP- en herstartproeven en hun grenzen. Zakelijke publieke routing
en bediening blijven open. Geen statusverhoging of uitrol.

### Vervolg RTG Next — bestaande zakelijke HTTP-ingangen aangesloten

Preview, uitvoering en bewijslezing gebruiken bij een expliciete werkruimte
de gezamenlijke zakelijke commit. Een fout leidt niet tot een persoonlijke of
legacy-terugval. De bestaande actuele sessiecontrole wordt ook na wachten op
de opslaggrendel herhaald. Negen PostgreSQL-proeven, vijftien HTTP-/context-
regressies en twaalf opslag-/observatieproeven slagen. Zie §83 voor grenzen:
de sessie-uitgifte van de nieuwe HTTP-opstelling is een fixture; bediening via
de bestaande commandobalk en volledige productie-login-/browserkwalificatie
blijven open. Geen uitrol of statusverhoging.

### Vervolg RTG Next — commandobalk op het zakelijke transport

De bestaande WorkOS-balk gebruikt nu het serverafgeleide transportbesluit,
expliciete bevestiging en dezelfde sleutel bij handmatig hervatten van een
onzekere uitvoering. Onbekend transport blokkeert; zakelijke fouten vallen
niet terug op legacy. Veertig gerichte regressies, de bestaande lokale
browserproef en negen zakelijke HTTP/PostgreSQL-proeven slagen. Zie §84 van
het uitvoeringsplan voor de exacte bewijsgrenzen: volledige productie-login
en nieuwe zakelijke browserbediening samen blijven open, evenals de bredere
programma-afbouw. Geen uitrol of statusverhoging.

### Vervolg RTG Next — echte productie-browserketen

De bestaande WorkOS-bediening is nu met de volledige productieserver en
PostgreSQL beproefd: bevestiging, verloren antwoord na commit, identiek
hervatten, één taak/bewijs en weigering na rechtenintrekking. De proef vond
en sloot een transportcache die de brokerautoriteit overstemde en impliciete
leesmutaties in lege werkruimtes en de inbox. Zie §85 voor de precieze scope,
74 geslaagde gerichte regressies en één open afwijking uit de bredere
bedrijfsronde. Login-UI, live externe infrastructuur en bredere programma-afbouw
zijn hiermee niet gekwalificeerd. Geen productstatusverhoging of uitrol.

### Vervolg RTG Next — leeszuiverheid van de werkstart

Alle bestaande startbronnen worden gezamenlijk tegen schrijfpogingen bewaakt,
ook wanneer de assembler een fout opvangt. De onboardingstand blijft zichtbaar
zonder dossieraanmaak; een echte mensenstap blijft wel opgeslagen. De verouderde
bedrijfsregressie uit §85 is inhoudelijk bijgewerkt en de brede ronde slaagt
voor 39 tests. Zie §86 voor de aanvullende opslagproef en bewijsgrenzen.
Het programma blijft open; geen statusverhoging of uitrol.

### Vervolg RTG Next — herstel na paginaverversing

De bestaande WorkOS-commandobalk bewaart vóór uitvoering uitsluitend een
tabgebonden herstelverwijzing. Na verversen blijft de Edge gesloten; handmatig
hervatten gebruikt dezelfde brokeropdracht en sleutel met actuele autorisatie.
De gerichte ronde slaagt voor 32 tests en de productie-browserproef bewaakt
verloren antwoord, verversen, één taak/bewijs en ingetrokken rechten. Zie §87
van het uitvoeringsplan voor de beperkingen: geen cross-device wachtrij of
blijvend browserherstel en geen vervanging van servercontrole. Het gehele
programma blijft open; geen productstatusverhoging of uitrol.

### Vervolg RTG Next — passkey naar zakelijke commandoketen

De productie-browserproef loopt nu via passkeyregistratie, de gewone inlog-UI
en een nieuwe passkeysessie naar WorkOS, inclusief verloren antwoord en herstel
na verversen. Daarbij gevonden lege leesmutaties in passkeyhistorie, vakbewijs,
Rahul en zorg zijn hersteld zonder de opslagpoort te versoepelen. Naast deze
browserketen slagen 23 gerichte proeven en 45 bestaande serverregressies.
Zie §88 van het uitvoeringsplan voor de exacte bewijsgrenzen: virtueel toestel,
API-intake, geen kwalificatie van fysieke apparaten of live externe diensten.
De gehele programma-afbouw blijft open; geen statusverhoging of uitrol.

### Vervolg RTG Next — gecontroleerd verval en ontvangstherstel

De gedeelde broker weigert onleesbare previewtermijnen en brokertijd vóór
uitvoering. Een bestaande ontvangst blijft na previewopruiming uitsluitend
met actuele rechten opvraagbaar, zonder nieuwe domeinactie. De persoonlijke
en zakelijke platformronde slaagt voor 38 tests; tien HTTP/PostgreSQL-proeven
bewaken ook het duurzame verval- en herstelpad. Zie §89 van het uitvoeringsplan
voor aanvullende regressies en bewijsgrenzen. Geen statusverhoging of uitrol.

### Vervolg RTG Next — Studio via de gedeelde broker

Versiegebonden bedrijfsregelvoorstellen en de bestaande Studio-vergelijking
zijn aangesloten op dezelfde zakelijke broker en herstelbediening. De
domeinschrijver en autorisatie blijven dezelfde. Vijfentwintig gerichte
controles en de lokale Studio-browserproef slagen; de uitgebreide
productie-/PostgreSQL-kwalificatie is nog niet gesloten na testtimeouts.
Zie §90 van het uitvoeringsplan voor de exacte gemengde bewijsstand.
Geen statusverhoging of uitrol.

### Vervolg RTG Next — Studio-keten hertoetst

De uitgebreide regelpublicatieproef en volledige productie-browserketen slagen
nu. Daarbij zijn een niet-opslagbare conflictbon en twee onbedoelde lege
leesmutaties in service/veiligheid hersteld, zonder opslag- of autorisatiepoorten
te versoepelen. Het inrichtingsbudget van de PostgreSQL-proef is afzonderlijk
begrensd; dat is geen productprestatieclaim. Zie §91 van het uitvoeringsplan
voor tests en bewijsgrenzen. Overige programma-afbouw blijft open; geen
statusverhoging of uitrol.

### Vervolg RTG Next — Studio naar uitgavehandhaving

De gepubliceerde regels zijn in de productieproef gekoppeld aan echte uitgaven
op vier grensbedragen, drie afzonderlijke accounts, functiescheiding en een
persoonlijke tekenlimiet. De centrale betaalstop blijft vóór en na goedkeuring
gesloten; er is geen productiebetaling bewezen. Een lege uitgavenlijst schrijft
niet meer. De uitgebreide browserketen en negen gerichte regressies slagen.
Zie §92 van het uitvoeringsplan voor de exacte dekking en resterende grenzen.

### Vervolg RTG Next — betrouwbare goedkeuringsinzage

Keuring van een ontbrekend contract, besluit of uitgave maakt geen lege
administratie meer aan. De regeluitleg blijft bij het juiste domein en onbekende
soorten worden expliciet geweigerd. Achtentwintig gerichte tests en de
uitgebreide PostgreSQL-browserketen slagen. Zie §93 van het uitvoeringsplan;
geen statusverhoging of uitrol.

### Vervolg RTG Next — inhoudsgebonden documentbeslissing

Office-goedkeuring en archivering vereisen nu de beoordeelde inhoudsversie,
naast eigenaar en menselijke bevestiging. De client is aangesloten zonder een
nieuwe documentadministratie. Zestien kernel-/documentproeven, zeven HTTP-
proeven en de bestaande Office-browserproef slagen. Zie §94 van het
uitvoeringsplan voor compatibiliteit en resterende ketenkwalificatie; geen
algemene workflow-engine, productstatusverhoging of uitrol.

### Vervolg RTG Next — twee Office-vensters

De browserproef bewijst nu weigering van een oude goedkeuring, ook na enkel
statusverversing, en succesvolle goedkeuring na volledige zichtbare verversing.
De automatische leeslus houdt inhoud en versie samen en negeert late antwoorden
voor verlaten of lokaal gewijzigde documenten. Zie §95 van het uitvoeringsplan
voor de exacte dekking; meerproceskwalificatie en procescoördinatie blijven open.

### Vervolg RTG Next — versiegebonden Office-herstel

Een herstelkeuze is nu gebonden aan de gelezen documentgeschiedenis; een
verschoven lijst wordt geweigerd in plaats van een andere versie terug te
zetten. Alle vijf routefamilies en de bestaande client zijn aangesloten.
Kernel-, HTTP- en browserproeven slagen, inclusief opnieuw beoordelen na
herstel. Zie §96 van het uitvoeringsplan voor exacte dekking en grenzen.
Geen productstatusverhoging of uitrol; de algemene procescoördinatie blijft open.

### Vervolg RTG Next — contractintegriteit vóór proceskoppeling

Getekende contractvoorwaarden kunnen niet meer worden overschreven met behoud
van oude verklaringen. Gewijzigde ongetekende concepten verliezen hun eerdere
goedkeuringen, ook bij gelijk bedrag. De bestaande domeinschrijver en regelpoort
blijven eigenaar. Vier gerichte en 34 HTTP-proeven slagen; zie §97 van het
uitvoeringsplan voor de exacte dekking en resterende proces-/tekenkwalificatie.

### Vervolg RTG Next — gelezen contractvoorwaarden bevestigen

De bestaande tekenroute verlangt nu de getoonde voorwaardenversie. WorkOS leest
en toont die vóór bevestiging; een tussentijdse wijziging geeft 409 zonder
verklaring. Zes gerichte, 28 HTTP-tests en een echte browserconflictketen slagen.
Zie §98 van het uitvoeringsplan. Dit is geen juridische Sign-kwalificatie of
duurzame algemene procescoördinatie; het programma blijft open.

### Vervolg RTG Next — actuele rolvensters in de instroomketen

Instroom en toegang gebruiken nu dezelfde geldige rollen. De HTTP-tegenproef
vond en sloot bovendien een fout waarbij alleen de startdatum van een rol
wijzigen niet werd opgeslagen. Zes gerichte, negen historie- en vijf HTTP-
proeven slagen, inclusief echte weigering met de bestaande medewerkerssessie.
§99 beschrijft ook de nog ontbrekende bronkoppelingen tussen sollicitatie,
WorkOS-contract, Concern-employment en instroom; geen volledige hiringclaim.

### Vervolg RTG Next — arbeidscontract en werkruimtelid verbonden

Het bestaande contractformulier kan een arbeidscontract expliciet koppelen
aan een eigen werkruimtelid, met contract- én personeelsrechten. De referentie
is versiegebonden; het personeelsvenster toont alleen beperkte aantallen en
ververst bij openen. Elf gerichte, 34 HTTP-tests en de uitgebreide browserketen
slagen, inclusief intrekking bij opnieuw openen. Zie §100 voor bewijsgrenzen;
Concern-employment en duurzame procescoördinatie blijven open.

### Vervolg RTG Next — dienstverbandbron bij contracthandeling

De expliciete Concern-referentie is via de bestaande HTTP-routes op PostgreSQL
beproefd. De proef vond en sloot een ontbrekende domeinkoppeling en een oude
bronlezing op de tweede testworker. Geldige ondertekening blijft duurzaam;
verkeerde identiteit, entiteit en beëindiging worden zonder bijwerkingen
geweigerd, ook na herstart. Zie §101 van het uitvoeringsplan voor de exacte
teststand en de nog open concurrentie-, productie- en proceskwalificatie.

De concurrentiegrens is op 11 december verder beproefd: beëindiging op worker A
tussen routecontrole en commit op worker B werd eerst onterecht bevestigd.
Een expliciete bronbinding in dezelfde PostgreSQL-transactie weigert dit nu
zonder contractmutatie. Een echte SQL-fout geeft 503 en een retry op de andere
worker tekent precies eenmaal. Zes PostgreSQL-, 21 context- en twaalf bestaande
contractresultaten slagen zonder skips; zie §102 van het uitvoeringsplan.
De volledige instroomketen en productiekwalificatie zijn daarmee niet bewezen.

### Mutatieschuld — gemeten afbouw op 10 december 2026

De gezamenlijke mutatieronde verlaagt `toetsenNietGemeten` van de vastgelegde
350 naar de officieel gemeten 249. De twee verlopen afspraken met doelen
250 en 305 zijn daarmee gehaald; de oorspronkelijke deadlines blijven staan.
Van de twintig herstelde deadlines blijven achttien afbouwafspraken open.
De twee overlevende bronmutatieproeven zijn opnieuw uitgevoerd tegen hun
werkelijke bronmodule: beide vangen de fout. De mutatieregistratie telt nu
3180 gevangen mutaties, nul overlevenden en 197 niet-meetbare toetsen. De norm
voor ongevoelige toetsen blijft nul; dit lost de achttien andere afspraken niet op.

### Commerciële moduleafbouw — 11 december 2026

Vijf commerciële levenslopen delen nu de uitvoering van hun overgangstabel;
iedere levensloop behoudt zijn eigen toegestane stappen. De rijpheidsbeoordeling
van schaduwregels en de proceslokale nonce-opslag zijn uit hun levensloopmodules
gehaald. De 63 commerciële en 34 schaduw-/bewijstokentests slagen zonder skips.
De officiële normmeting op `82bd16402` meet `keuringDubbeling` 186 (was 187)
en `keuringOmvang` 339 (was 340), zonder verslechterde ratels. Die twee maxima
zijn aangescherpt. De achttien verlopen architectuurafspraken blijven open;
deze kleine afbouw is geen volledige aflossing of productiekwalificatie.

De inhoudelijke toets van een tokenclaim staat nu los van uitgifte, zegel,
verval en nonceverbruik. `bewijstoken/gebruik.js` vraagt dezelfde bestaande
bevoegdheidsregel voor scope en grenzen; het verleent of verbruikt zelf niets.
De levensloopmodule blijft eigenaar van de eenmaligheid. De 81 bestaande
token-, voornemen-, geldketen-, besluit- en versmallingsproeven slagen zonder
skips. De verse keuring meet omvang 338 (was 339), dubbeling 186 en acht te
grote modules. Alleen de omvangratel wordt aangescherpt. Dit aanvullende
deel staat apart van de lopende gebruikerskwalificatie op `42d8a2852`.


### Tenantquota, routezoekwerk en begrensde invoer — 11 december 2026

De officiële keuring op `18aa1cdae` meet 241 omvangwaarschuwingen, één te
 grote module en 118 naamgroepen. De omvangratel gaat van 250 naar 241.
Tenantquota, bestemmingzoeken, gezinsberichten, menselijke reisbevestiging,
energieadvies, klimaatscenario's, datumtaal, handtekeninggeometrie en de gemeten
offertekans hebben nu elk hun eigen uitvoeringseenheid. De bestaande
opslag-, bevoegdheids- en bevestigingsregels blijven bij hun eigenaren.
De vier gerichte rondes slagen: 33 tenanttests, 75 navigatie/schooltests,
61 reis/stadsweefseltests en 91 invoer-/code-/ondernemingtests. De 21 registers
zijn opnieuw opgebouwd op deze broncommit. De code-uitgifte woont binnen
codelevenscyclus; de require-scan vindt nul onverklaarde verbindingen.
De oorspronkelijke termijnen blijven staan; de vier verlopen doelen zijn
nog niet volledig gehaald. De laatste volledige PostgreSQL-kwalificatie
blijft 229/229 op `4c10dd43e`; de aanvullende codelevenscycluswijziging heeft
op `8f4b59c2a` drie eigen PostgreSQL/Redis-proeven zonder skips doorstaan.


### Integratie open lussen en bewijsherstel — 11 december 2026

De vier overgedragen broncommits `6587baced`, `fd63180e6`, `91e699aad` en
`2f7f1251a` zijn op de integratiekandidaat overgenomen. Verlof herleest actuele
rechten, dienstverband en rooster; onbekend toekomstig rooster blijft wachten.
De eigen gemeenschapsexport leest eigen beraadbijdragen bij hun broneigenaar.
Paspoortintrekking is ook na herstart en tegenover een ander account getoetst.
Reisadvies respecteert een expliciet gekozen bestemming vóór voorkeursscores;
ontbrekend aanbod geeft geen andere bestemming terug. Rome gebruikt betaalde
fixtures uitsluitend in zijn eigen wegwerpdatabase en bewaakt gratis toegang
apart. Dit bewijst geen betaalprovider of volledige groepsreis.

De browserproducent registreert zijn proef vóór browserwerk, bewaakt het
bestaande uurplafond met ruimte voor diagnose en opruiming, en behoudt alle
schermcellen. Eigen Node-kinderen erven de procesjournal, ook wanneer een
expliciete kindomgeving is opgegeven. De tegenproef laat een detached leider
stoppen terwijl zijn kleinkind doorgaat; de opruiming beëindigt ook dat kind.
Een hergebruikt PID met een andere starttijd wordt niet geraakt. De geneste
Node-TAP blijft gebonden aan de echte observaties; ontbrekende en dubbele
observaties blijven een fout.

De CI-bronmeters volgen expliciet bedrade, werkelijk aangeroepen beperkte
routepoorten naar dezelfde oorspronkelijke eigenaar. Dit is herstel van
herkomst na de architectuurverplaatsingen, geen nieuwe claim dat alle routes
atomair zijn. Onbekende methoden, ongebruikte diensten, niet-bedrade fabrieken,
hergebruikte aliassen en geschaduwde namen leveren geen as op. Verplaatste
mandaat- en overgangsbronnen blijven bij hun daadwerkelijke bronbestand gemeten.

De oorspronkelijke achttien architectuurdoelen waren op `d33146ced` gehaald,
met alle 272 bestaande termijnen ongewijzigd. De integratie voegt nieuw gedrag
toe en moet opnieuw worden gekwalificeerd. Eerder bewijs op een andere bron
is niet één groen vrijgavedossier. Main en productie zijn nog niet bijgewerkt.

Het geaccepteerde open-lussenprogramma blijft binnen dit afbouwprogramma;
APPWERKT.json blijft het completion-register. De achttien werkpakketten zijn:

| Pakket | Werk | Afsluiting |
| --- | --- | --- |
| 00 | Actuele basis en volledige werkvoorraad | Elke toezegging heeft eigenaar, scenario en verklaarde status. |
| 01 | Paspoorttoestemming | Verlenen, eigen inzage, intrekken, vreemde actor en herstart bewezen. |
| 02 | Integratie en browserblokkades | Oorzaken hersteld; dezelfde kandidaat slaagt volledig. |
| 03 | Reproduceerbaar bewijs | Geïsoleerde echte runtimes, positieve fixtures en exacte bronbinding. |
| 04 | Architectuurafspraken | Oorspronkelijke doelen zonder uitstel of normverruiming gehaald en behouden. |
| 05 | Herhaling, herstel, aflevering | Brontransactie, provideronzekerheid en ontvanger aantoonbaar afgehandeld. |
| 06 | Rome-testwereld | Betaalde en gratis beginvoorwaarden expliciet en controleerbaar. |
| 07 | Beschikbaarheid en toekomstig verlof | Eigen opslag, actuele bronrechten en bescherming bij roosterwijziging. |
| 08 | Bestemming en beschikbaar aanbod | Expliciete bestemming; capaciteit en leverancier opnieuw gecontroleerd. |
| 09 | Groepsreis | Eigen versiegebonden instemming; geldbesluiten en overdrachten expliciet. |
| 10 | Acht schermconsolidaties | Gekozen ervaringen met behoud van rechten, routes, concepten en terugweg. |
| 11 | Eigen uitvoer en levenscyclus | Brongebonden export, intrekking en beëindiging volledig. |
| 12 | Acht leerflows | Bronvoorwaarden, beoordeeld besluit, receipt, recall en verificatie. |
| 13 | Overige technische capabilities | Bestaande bronvoorwaarden aantoonbaar aangesloten. |
| 14 | Veertien besluitfamilies | Alleen echte bevoegde besluiten, geen veronderstelde toestemming. |
| 15 | Schaalarchitectuur | Begrensde queries, partitionering, herstel en betekenisvol volumebewijs. |
| 16 | Mandaat en modelvrije bediening | HTTP-verlenen, gebruiken, vervallen, intrekken en AI-vrije taakcontracten. |
| 17 | Bevroren release en productiehost | Volledige kwalificatie, providers, backup, rollback en echte vrijgave. |

Deze tabel declareert geen nieuw voltooiingspercentage. De al gekozen
Salon/Pulse-, Wereld/Sociaal- en Mall/Commerce-ervaringen worden niet opnieuw
ter besluitvorming voorgelegd. Het bestaande Reisgezelschapbesluit over
privéplafonds, periodes, voorkeuren en versiegebonden instemming blijft gelden;
instemming is geen boeking of betaling. Een nieuwe budgetoverdracht naar een
andere ontvanger of gesplitste inning vraagt het eigen inhoudelijke besluit.


### Begrensde gezamenlijke datumberekening — 11 december 2026

Reisgezelschap berekent de doorsnede nu per opgegeven periode, zonder iedere
kalenderdag tijdelijk in het geheugen te zetten. De bestaande maximaal zes
periodes per deelnemer blijven gelden; de bestaande privacyprojectie, drempel,
prijsstappen, toetslimiet en versiegebonden instemming blijven bij hun huidige
eigenaren. Aangrenzende eigen periodes gelden ook bij een concrete reisoptie
als één doorlopend beschikbaar venster; een echt gat blijft een afwijzing.
Ongeldige kalenderdatums worden bij invoer geweigerd in plaats van door de
JavaScript-datumparser naar een volgende maand verschoven.

De gerichte reeks heeft 25 geslaagde toetsen zonder skips: bestaande HTTP-
privacy- en instemmingsgrenzen, honderd vergelijkingen met onafhankelijk
uitgeschreven agenda's en twintig deelnemers met zes periodes over de gehele
viercijferige kalender in een eigen proces met 64 MiB heap. Dit is bewijs voor
deze berekening, geen kwalificatie van alle schaalcapabilities of sluiting van
de volledige Romeketen. Er is geen tweede opslag van privéperiodes gemaakt.

### Appmedia, PostgreSQL-lezingen en afgebroken live verzoeken — 12 december 2026

De integratie bevat alle veertien andere open PR-koppen en de definitieve
App Store-overdracht `11a229363`. Private foto's gaan door de scanner en een
bevestigde opslagreservering voordat bestanden worden geschreven. Delen vraagt
een afzonderlijke bevestiging; export en wissen blijven beschikbaar na stoppen.
De bestaande SQLite- en PostgreSQL-crashproeven bewaken herstel van onvoltooide
writes en fouten bij de reservering, ontvangst en verwijdering.

De echte PostgreSQL-browserlus vond drie oudere integratiefouten. De brug
bevestigt haar dagteller nu binnen ieder PostgreSQL-verzoek. Lege bibliotheek-,
omzet- en inhoudslezingen maken geen opslag meer aan. Een afgebroken live
verzoek schrijft na afloop geen teller buiten zijn gesloten verzoekcontext.
Op `c84f14805` slaagt de gehele deel-, moderatie-, bezwaar-, foto-, export- en
wisroute op een eigen PostgreSQL-database; ook na sluiten van het browservenster
blijft de server gereed. De proefdatabase is daarna verwijderd.

Op die bron slagen 246 gerichte domein- en opslagtoetsen zonder skips. De zeven
browserproeven slagen op `4d8febc99`; de laatste wijziging laat de proef op de
werkelijk geopende private appcel wachten. Negen gerichte bronmutaties worden
ontdekt, met groene begin- en herstelruns en nul skips. De proeven omvatten
leesintrekking tijdens I/O, crashherstel, geannuleerde fotodialogen, gebonden
instemming, onafhankelijk bezwaar, zuivere lezingen en verzoekgebonden tellingen.
Deze bewijsstukken kwalificeren hun genoemde bron en vervangen geen volledige
remote kwalificatie of onafhankelijke productievrijgave. De oorspronkelijke
architectuurtermijnen en normgrenzen zijn ongewijzigd.

### Gezamenlijke integratie: zes testfouten na main-samenvoeging (30 december 2026)

Basis `9aad1bda3`: de brede 786-toetsenronde vond zes fouten, 780 slaagden.
De consumentenlijst verloor een dubbele Table-vermelding en volgt de al
gemigreerde native Lifestyle-schil. Redactie wordt langs zijn gedeelde
bouwdoekrenderer gecontroleerd. De plancontrole heeft nu de ontbrekende
leesverklaring: zij voert geen domeinactie uit en elke herhaling toetst de
actuele bevoegdheid. Afbeeldingen en download-/authenticatorankers worden
expliciet als native elementen aangemaakt; unieke lokale namen voorkomen
verwarring met lusparameters in de statische laadgraaf. Het beeldmodel blijft
een gegevensobject, de bestaande afbeeldingkeuze en opslag blijven behouden.

Alle 128 toetsen uit de zes betrokken bestanden slagen zonder skips, inclusief
de volledige ontwerpsysteemcontrole en HTTP-plancontrole. Alle vier browserproeven
voor de drie editors en Mijn beveiliging slagen zonder skips. Bewijs en bronhashes
staan in `../bronnen/main-0b95-integratie/unit-herstel-manifest.json`. Dit is gericht
herstel, geen volledige nieuwe kandidaatkwalificatie. De normcontrole vond nog
342 ongemeten toetsen (grens 282), 744 handelingen zonder vaste naam (636) en
vier schermkopieparen (twee); die grenzen worden niet verhoogd.

### Gezamenlijke integratie: gedeelde tekenbediening en spelconfetti

Basis `f212bce5f`: bord en schrift gebruiken nu dezelfde toegankelijke
selectiestatus uit hun bestaande TekenBord-eigenaar. Speelhal en Speeltuin
delen hun bestaande lokale confettifysica in `foundation/speelfeest.js`;
de spelregels, kleuren, scoregrenzen en opslaggedrag veranderen niet.
De dubbele inline implementaties zijn verwijderd. De kopiemeter daalt van
vier naar twee paren, binnen de bestaande norm. Zowel vóór als na de extractie
slagen 43 toetsen zonder skips: alle zeven spelwereld-browserproeven, de
leswerklus met docent en leerling, het kopiecontract en de gehele DS-controle.
Bronhashes en logs: `../bronnen/main-0b95-integratie/schermkopie-manifest.json`.
De twee andere normafwijkingen en volledige kandidaatkwalificatie staan nog open.

### Gezamenlijke integratie: 113 blijvende handelingsnamen

Basis `b263e598a`: twaalf schermen geven 113 bestaande, unieke statische
knoppen een permanente DOM-identiteit. Dynamisch herhaalde rijen zijn niet
voorzien van dubbele ids. Buiten deze attributen zijn de schermbronnen
bytegelijk gebleven. De bestaande handelingindexgenerator bewaart alle
113 oude namen als verwijzing naar hun nieuwe identiteit; alle 1669
handelingen blijven aanwezig. Het aantal zonder vaste naam daalt van 744
naar 631, onder de ongewijzigde grens 636. De actuele indexcontrole en
22 contract-, alias-, vertaal- en brengproeven slagen zonder skips.
Bronhashes en selectie: `../bronnen/main-0b95-integratie/vaste-acties-manifest.json`.
Er is hiermee nog geen volledige browser- of kandidaatkwalificatie uitgevoerd.

### Gezamenlijke integratie: eerste ontbrekende mutatiemetingen

Op bron `d2b760bf6` zijn dertig bestaande functionele toetsbestanden door
de canonieke mutatiemotor gehaald, onder hostlease en afbouwslot. Van die
dertig detecteren 28 een echte bronfout of afwijkend domeinantwoord. Alle
vier serverproeven zakken ook in de scherpe ronde met open toegangsdeuren.
Eén bestaande proef valt onder de reeds vastgelegde categorie zonder
bronmutatie; één motorbronproef is al rood omdat haar verplichte externe
buildbinding niet in deze meetomgeving is aangeleverd. Dat is geen gevoeligheidsbewijs
en blijft open. De motor heeft alle tijdelijke bronwijzigingen hersteld;
alleen MUTATIES.json veranderde. De normvoorraad daalt hierdoor met 29,
maar valt nog niet binnen de grens. Log en afzonderlijke uitslagen staan in
`../bronnen/main-0b95-integratie/mutatie-eerste-manifest.json`.

### Gezamenlijke integratie: widgetfoutdetectie en gevonden contextverlies

Op bron `817fa137f` zijn 31 bestaande widget-browserbestanden gemeten.
Dertig detecteren de aangebrachte afwijking; alle 27 serverproeven met een
groene nulmeting detecteren ook afwijkende domeinantwoorden terwijl de
toegangsdeuren open blijven. Eén nulmeting is al rood: Privékantoor laadt
na de DS-migratie de bestaande niet-visuele zaakcontextregistratie en
framebrug niet meer. De bureauwidget kan daardoor de gekozen zaak niet
aan de buitenste Edge doorgeven. Die fout blijft open en wordt niet als
foutgevoeligheid geteld. De bron is hersteld; alleen MUTATIES.json veranderde.
Alle afzonderlijke uitslagen en logs staan in
`../bronnen/main-0b95-integratie/widget-mutatie-manifest.json`.

### Gezamenlijke integratie: Privékantoor houdt zijn zaakcontext

Basis `d17093a78`: Privékantoor laadt opnieuw het bestaande niet-visuele
contextregister, de objectpoort en de actieve-framebrug, zoals het native
DS-Reisboek. De DS-schil blijft de presentatie-eigenaar. De zaakpublicatie
wacht zo nodig op de geladen registratie; bron-, token- en beurtcontroles
blijven intact. De oorspronkelijke bureauwidgettest is niet versoepeld.
Alle 112 toetsen slagen zonder skips: de volledige bureauwidgetketen, de
registervolgorde en de gehele DS-controle. Dit herstelt het werkelijk
gevonden contextverlies; de eerdere statische consumentenlijstreparatie
was op zichzelf geen bewijs dat deze keten bleef werken. De lijst bevat
Lifestyle nu terecht weer. Bewijs en bronhashes staan in
`../bronnen/main-0b95-integratie/bureaucontext-manifest.json`.

### Gezamenlijke integratie: beide rode nulmetingen hersteld

Op bron `e968dc5c8` slaagt de bestaande Rust-releasebuild met locked/offline
afhankelijkheden. De actuele motorbron en echte binary zijn aan de build
gebonden; alle zes motorbronproeven slagen zonder skips. De herhaalde
mutatiemeting ontdekt een gewijzigde paarboekingsleesroute. De gerepareerde
bureauwidget detecteert eveneens de afwijking, ook in de scherpe ronde met
open toegangsdeuren. Beide eerdere rode nulmetingen zijn hiermee vervangen
door echte metingen; geen norm of timeout is aangepast. Alle tijdelijke
bronwijzigingen zijn hersteld. Buildbinding, logs en uitslagen:
`../bronnen/main-0b95-integratie/mutatie-herstel-manifest.json`.

### Gezamenlijke integratie: registeromvang en native Website-dialoog

Op basis van `b9ac6a10d` zijn de twee recente leesverklaringen naar het bestaande
recente deelregister verplaatst. Alle registerwaarden zijn voor/na gelijk; geen
routeverklaring is verwijderd. Dit herstelt beide omvangmeldingen zonder een
nieuwe abstractie of aanpassing van NORM.json. De Website-browserproef wacht op
het native dialoogvenster zelf, niet op een verdwenen CSS-klasse. Alle 42 toetsen
(idemschuld, idem-poort, planmotor en vier volledige modelvrije browserflows)
slagen, zonder skips. De aansluitende volledige normcontrole slaagt.
Bewijs: `../bronnen/main-0b95-integratie/register-dialoog-manifest.json`.
Dit is lokale norm- en gedragscontrole, geen volledige kandidaatkwalificatie.

### Gezamenlijke integratie: eerste bezoek, instellingen en vrije onderruimte

Op basis van `5cb0fd09c` gebruikt de eerste-bezoekproef de huidige DS-menu's,
met behoud van alle echte domeinasserties, taalwisseling, RTL, beeld en breedtes.
De proef vond ontbrekende instellingen in de Salon: de bestaande Appmenu- en
Bediening-eigenaren worden nu geladen. Galerij declareert Appmenu expliciet.
Een tweede echte fout bleek uit de CSSOM: de inactieve Handenvrijlaag zette
de door Genootschap gereserveerde onderruimte op nul. De inactieve laag
declareert nu geen padding; haar actieve mobiele bediening behoudt haar ruimte.
De eerder bedekte oprichtknop werkt zonder force-click, extra scrollstap of
timeoutverruiming. Alle 43 toetsen slagen zonder skips: vier eerste bezoeken
met echte acties en storingsherstel, basis/Tab-focus, muisvrije bediening,
presentatiecontract en het gehele DS-contract. Geometrie, mislukte rondes en
de eindmeting staan in `../bronnen/main-0b95-integratie/eerste-bezoek-manifest.json`.
Geen nieuwe stijllaag of tweede menu-eigenaar; bredere kandidaatkwalificatie
en overige browserbevindingen blijven afzonderlijk open.

### Gezamenlijke integratie: APPWERKT-gereedsignaal en legacy-Rahulproef

Op basis van `ee681b79d` zijn APPWERKT, leveranciers en negen Lifestyle-schermen
volledig opnieuw gemeten: 18 toetsen, 16 geslaagd, één legacyproef gefaald en
één Schoolpasproef verlopen. De Lifestyle-toegang/eigen gegevens, leveranciers-
mutaties, OS-ingangen, Gezin, Zorg en Navigatie slaagden in die nulmeting.
APPWERKT wachtte bij iedere native DS-heropening acht seconden op het verdwenen
legacy-gereedsignaal. Het leest nu `data-ds-ready` bij native DS en behoudt
`data-rtg-adaptive-ready` bij legacy/gasthosts. De ongewijzigde volledige
Schoolpasproef slaagt vervolgens in 93,9 seconden binnen dezelfde 120 seconden.
De legacy-presentatieproef gebruikt nu de daadwerkelijke Magnaat-profielruimte
en het HR-kantoor met passende testsessies. Websitestudio en Cellier zijn DS;
Spelen bezit geen host voor die oude Rahul-tab. Aanraakruimte, drie breedtes,
stijleigenaar, tekstbehoud en heropenen blijven beproefd. De drie geselecteerde
hermetingen slagen; daarnaast slagen alle 13 ingang- en linkcontracttoetsen.
Bewijs: `../bronnen/main-0b95-integratie/browsergereed-manifest.json`.
Geen timeoutverruiming, normwijziging, tweede meetmotor of verklaring dat
de eerdere 18 toetsen op deze gewijzigde bron opnieuw als geheel zijn gedraaid.

### Gezamenlijke integratie: ingebedde native DS-schermen

Op basis van `f93c54fc1` meet de kaderproef de huidige native DS-eigenaar
in alle dertien oorspronkelijke routes, met vier aanvullende query-ingangen.
Een echt kader krijgt geen eigen native of legacy-Edge; los staat de huidige
bediening zichtbaar en blijft de gedeelde kop waar van toepassing aanwezig.
De lokale RTMail-mappen en Rendez-vous-tabs blijven in het kader bereikbaar.
De proef wacht op het echte gereedsignaal en de lokale bediening, zonder vaste
slaaptijd of timeoutverruiming. Alle 15 toetsen slagen, zonder skips.
Bewijs: `../bronnen/main-0b95-integratie/ingebedde-ds-manifest.json`.
Dit herstelt verouderde legacy-aannames in de proef; volledige CI, afgeleide
registratie en kandidaatkwalificatie blijven afzonderlijk open.

### Gezamenlijke integratie: documentgelijkheid opnieuw gemeten

Op `0ec2105e0` slaagt het volledige bestand `document-equivalence.e2e.js`: vier
interfaces (UI, Edge, API en Rahul), ieder dezelfde acht scenario's en opgeslagen
SQLite-toestand. De eerdere remote Edge-timeout is lokaal niet gereproduceerd;
er is daarom niets aan dit productcontract veranderd. Dit is geen bewijs dat
de volledige CI of alle belastingsomstandigheden slagen. Log en binding:
`../bronnen/main-0b95-integratie/document-equivalence-manifest.json`.

### Gezamenlijke integratie: hoofdhandelingen voor beide handen

Basis `0ec2105e0`: 33 eerder gemelde routes opnieuw op 390x844 gemeten, voor
beide handen en met veilige toestelranden. De bestaande expliciete mobiele
knopmodifier geeft de betrokken hoofdhandeling haar eigen rij. De Geld-vraagrij
kan daarvoor nu omslaan; RTG iD behoudt de expliciete mobiele flexbasis. Clips,
Galerij en De Zaal plaatsen hun maakactie na de collectie; de gesloten Theater-
deur gebruikt het bestaande Status-scherm. IDs, listeners, rechten en de
voorwaardelijke Continue Key blijven bij hun huidige eigenaar.

De uitgebreide bestaande toegankelijkheidsproef slaagt 86/86 zonder skips,
inclusief 66 handmetingen en werkelijke aanraakbaarheid na scrollen. Daarnaast
slagen 39/39: echte eerste bezoeken/album/upload/herstel, Clips, Scanner met
mapuitval, posttoestemming en teruglezen, DS-geometrie en het volledige DS-
contract. De eerste nieuwe proef is gestopt wegens een te smalle testselector;
de tweede ontdekte nog layoutproblemen en een onjuist gemeten aliasovergang.
Beide ronden blijven bewaard naast de geslaagde hermeting.

Schuldreductie: de gemeten hoofdacties vallen niet meer buiten handbereik;
volledige platform-A11Y blijft open. Consolidatie: hergebruik van één bestaande
knopmodifier en Status-presentatie; geen nieuwe stijllaag of uitvoeringsowner.
Retirement: de onjuiste oude Clips-toelichting is vervangen; geen capability,
knop of toegangseis geschrapt. Bewijs en bronhashes:
`../bronnen/main-0b95-integratie/hoofdactie-manifest.json`.

### Gezamenlijke integratie: bouwbytes na mobiele hoofdhandelingen

Op `1c35cf554` zijn de bestaande build, handelingenindex (1669) en drie
brongebonden appbeelden opnieuw gemaakt; websitewaarheid sluit daarop aan.
De eerste bronkaarten zijn herleid. De vervolgmeter gastsplitsing weigerde
terecht de nog niet vastgelegde bouwbestanden; daarom worden deze eerst
gecommit. Geen vuile-boom-uitzondering gebruikt. Logbinding:
`../bronnen/main-0b95-integratie/herleiding-1c35-eerste-manifest.json`.
Volledige registers, routedekking en kwalificatie blijven open.

### Gezamenlijke integratie: verborgen randbediening bij veilige bovenrand

Basis `11adb6a6e`: de bestaande instellingenknop bleef bij een veilige bovenrand
van 59 pixels nog elf pixels zichtbaar. De gedeelde randencomponent trekt nu
ook die bovenrand af. Focus en Enter openen dezelfde bestaande instellingen.
De echte browser controleert bovenranden 0/59/120 bij tekstgrootte 100/200%.
De regressie faalde vooraf op de gemeten elf pixels en slaagt na de reparatie.

De bredere ronde ontdekte daarnaast een verouderde handenvrij-contractverwachting:
inactieve bediening mag de eigen onderruimte van het scherm niet meer nulmaken.
Dit contract volgt nu de eerder gerepareerde actieve reservering. De hermeting
slaagt 140/140 zonder skips; de eerdere ronde met 139/140 blijft bewaard.
Schuldreductie: gemeten zichtbare strook verholpen. Consolidatie: dezelfde
component blijft eigenaar voor DS en legacy. Retirement: onjuiste translatie
en oude nulruimteverwachting vervangen, geen ingang of functie geschrapt.
De eerste uitbreiding van de preflight gebruikte een onjuist subject; de
herhaling met het bestaande bronpad is geldig, met bekende contextwaarschuwingen.
Log- en bronbinding: `../bronnen/main-0b95-integratie/randen-bovenrand-manifest.json`.
Volledige kwalificatie en de remote CURE-/huisregelblokkades blijven open.

### Gezamenlijke integratie: bronregisters na bovenrandherstel

De build op `a1f6cc996` is geslaagd; de beeldbinding is vastgelegd in
`6f5800d30`. Daarna slagen alle 33 geplande registerstappen met de bestaande
generatoren. DEKKING blijft bewust ongewijzigd: daarvoor ontbreken nog de
volledige kandidaatgebonden routejournalen. Schuldreductie: actuele bronkaarten
en toetsindex. Consolidatie: uitsluitend bestaande producenten. Retirement:
geen meetgrens of historische bewijsuitslag verwijderd. Bouw- en registerlogs:
`../bronnen/main-0b95-integratie/herleiding-bovenrand-manifest.json`.

### Gezamenlijke integratie: bronbevindingen uit remote voorbereiding

De remote voorbereiding van `0ec2105e0` stopte bij CURE en zes huisregels.
Op basis `8f69b9859` zijn de twee te lange inleidingen ingekort: de uitvoerbare
bron van Mijn Beveiliging en Duelzaal is byte-identiek gebleven (9788/10090
bytes totaal). De twee verweesde Bank-hulpklassen zijn vervangen door
betekenisvolle klassen in de bestaande Geld-component, met dezelfde .7/.5rem
afstanden. Geen extra legacy-stijlblad. De bankproeven (schakelaar uit/aan en
werkelijke boeking), alle Geld-standen/voorbereiden/bewaren/teruglezen en het
DS-contract slagen 37/37, zonder skips. Schuldreductie: twee omvangbevindingen
en de ontbrekende stijleigenaar hersteld. Consolidatie: Bank blijft bij Geld-DS.
Retirement: twee verweesde hulpklassen en dubbele historische toelichting.
Binding: `../bronnen/main-0b95-integratie/huisregels-bron-manifest.json`.
Taalbewijs, CURE-binding en volledige voorbereiding blijven afzonderlijk open.

### Gezamenlijke integratie: taalbewijs en brongebonden documentgetallen

Op `483ee3cbd` slagen build en 27/27 taalproeven zonder skips. De bestaande drie
taalrapporten blijven expliciet beperkt tot de gemeten account- en terugvalroutes;
geen certificering van alle vertalingen. Vastgelegd in `febc345e9`. De 33
registerstappen slagen ook op die bron; 51 verouderde documentmarkeringen zijn
via getallen.js bijgewerkt en de controle slaagt. Schuldreductie: actuele
bronbinding en gedocumenteerde aantallen. Consolidatie: dezelfde producenten.
Retirement: uitsluitend verouderde projecties vervangen; geen bewijsgrens
verlaagd. Bewijs: `../bronnen/main-0b95-integratie/bouw-taal-483ee-manifest.json`
en `../bronnen/main-0b95-integratie/ci-projecties-manifest.json`.
Volledige kandidaatvoorbereiding en routejournalen volgen afzonderlijk.

### Gezamenlijke integratie: brede unitmeting en gerichte reparatie

Op `2c0908c2f` is de primaire unitmatrix volledig doorlopen: 44 gewone batches
en twaalf geïsoleerde bestanden, 30.271 tests: 30.239 geslaagd, 18 mislukt,
14 expliciete loopback-alias-skips. PostgreSQL, zware toetsen en losse ijkingen
vallen buiten deze ronde. Bron en gecontroleerde tijdelijke testmutaties zijn
na afloop hersteld; de complete rode uitslag en journalen zijn bewaard in
`../bronnen/main-0b95-integratie/unit-2c0908c2f-bewaring.json`.

De echte aanroepen dekken 5.885/5.885 routes. DEKKING is via zijn bestaande
producent geïmporteerd met expliciete broncommit en journaalhash; NORM bleef
byte-identiek. Dit is aanroepdekking, geen volledige groene suite of bewijs
van alle functionele routes. Acht back-upfouten verdwijnen met GNU Coreutils:
de hermeting slaagt 38/39; Linux-unshare blijft vereist. De Linux-terminalproef
en veertien loopback-alias-skips blijven eveneens open.

Gericht hersteld: de widgeteigenaar verwijst naar de bestaande inventaris;
de bestaande eigenaarstoets zit nu in de snelle registerselectie (74 bestanden).
De Canvas-toets leest ook bij DS de werkelijk geladen gedeelde tijdlijnbron.
Lokale kwalificatie canonicaliseert haar eigen tijdelijke map, zodat Git zijn
werkboom ook via een symlink herkent en opruimt. De expliciete symlinkproef
faalde vooraf en slaagt daarna; bronmutaties blijven geweigerd. Uurwerk wacht
op DOM plus zijn bestaande basis-/Edge-signaal, zonder onverklaarde load-wacht.
Alle 75 gerichte unitproeven en de echte Uurwerk-browserproef slagen zonder skips.

Schuldreductie: acht concrete unitbevindingen hersteld, acht platformfouten
hermeten zonder bronwijziging. Consolidatie: dezelfde inventaris, tijdlijn,
registerselectie en kwalificatie-eigenaren. Retirement: achterhaalde verwijzing,
onjuiste bronselectie, ongecanonicaliseerde padbinding en brede navigatiewacht
vervangen; geen norm, toegangsgrens of opruimcontrole versoepeld. Binding:
`../bronnen/main-0b95-integratie/unit-herstel-manifest.json`. Dit is geen nieuwe
volledige groene unitmatrix en geen container- of productievrijgave.

### Gezamenlijke integratie: nieuwe main met verzoekherstel

Tijdens de herleiding kwam main `7abc0734c` beschikbaar (PR #841). Die bron
is samengevoegd met de unitreparaties. De 32 conflicten betroffen 31 afgeleide
artefacten en het privacykeuzeveld van Wereld. Afgeleide conflicten behouden
voorlopig de bestaande projectie en worden opnieuw gegenereerd. Van 52 nieuwe
upstreambestanden is alleen de browseringang aangepast aan de zichtbare DS-actie.

Wereld combineert nu opeenvolgende keuzes uit main met ons bestaande herstel
bij antwoordverlies: na bevestiging mag de laatste volgende keuze door; bij
onzekerheid wordt de serverwaarde teruggelezen en niets automatisch opnieuw
geschreven. Mislukt teruglezen, dan blijft de keuze onbekend en geblokkeerd.
De echte browserproeven voor Schrift, Wereld-wachtrij en context/antwoordverlies
slagen 3/3 zonder skips. De eerdere 2/3-ronde met de verborgen legacyknop blijft
bewaard. Schuldreductie: concrete integratiebotsing hersteld. Consolidatie:
bestaande profiel- en DS-eigenaren. Retirement: verborgen testingang vervangen;
geen onzekerheids- of toegangsgrens verwijderd. Bewijs en conflictoplossingen:
`../bronnen/main-7abc-integratie/merge-browser-manifest.json`.
Verzoek-/geldcontracten, herleiding en volledige kandidaatkwalificatie volgen;
de brede unitmeting op 2c0908c2f blijft uitsluitend bewijs voor die oudere bron.

Op de samengevoegde bron `d46cb1af1` slagen alle 35 gewijzigde gewone
unitbestanden uit main: 665/665 zonder skips. Build slaagt na nieuwe echte
opnamen van drie appschermen; de eerste weigering op een achterhaalde
organisatiebeeldbinding blijft bewaard. Taalbewijs slaagt 27/27 zonder skips,
met behoud van zijn beperkte scope. Bewijs: `../bronnen/main-7abc-integratie/`
(`main-7abc-unit-manifest.json` en `bouw-taal-manifest.json`). Dit vervangt geen
volledige unitmatrix, PostgreSQL-, browser-, container- of releasekwalificatie.

Op de bron vastgelegd in `d7a18caf9` slagen alle 33 registerstappen. De 37
verouderde documentmarkeringen zijn via getallen.js bijgewerkt; de nacontrole
slaagt. De historische widgetvelden zijn behouden; alleen hun afbouwprojectie
is herleid. Bewijs: `../bronnen/main-7abc-integratie/herleiding-manifest.json`.

### Gezamenlijke integratie: volledige Zaal-keten via huidige bediening

De Zaal-browserproef op `a1eb1ad03` faalde op een verborgen legacyknop.
Nieuw stuk, deelkeuze en Bewaren lopen nu via dezelfde zichtbare DS-acties als
Studio; de publicatieknop wordt werkelijk aangeklikt. Alle inhoudelijke
ketencontroles blijven: originele generieke compositie, eigen tekst,
samenwerking op codenaam, credits, luisteren en menselijke RTG-naamgoedkeuring.
Zaal, Studio-DS en muziek-uitgavecontracten slagen samen 12/12 zonder skips.
Schuldreductie: verouderde testingangen hersteld. Consolidatie: bestaande
DS-helper. Retirement: oude adaptive-controls-selectie en programmatische
sectiekeuze vervangen; geen productbron of toestemmingsregel gewijzigd.
Bewijs: `../bronnen/main-7abc-integratie/zaal-herstel-manifest.json`.

### Gezamenlijke integratie: fasegrens van herstelquarantaine

Remote CI op `f0e447f1d` start de container succesvol, maar de back-upketen
stopt op een onjuiste testverwachting: geweigerde pogingen vóór de herstelstart
laten de appmap ongewijzigd, terwijl de proef daar al quarantaine verwachtte.
De bestaande intactcontrole onderscheidt nu expliciet vóór en na die start.
Vóór de start is ook een onverwachte blokkade fout; na de start blijven de
blokkade én de exacte herstelidentiteit vereist, ook na een latere proef.

De vijf controles van de echte intactfunctie met gesimuleerde I/O gaan van
3/5 naar 5/5; de twaalf bestaande EAP-herstelproeven slagen zonder skips.
Syntaxiscontrole slaagt. De volledige Linux-containerproef blijft open.
Schuldreductie: onjuiste faseverwachting hersteld. Consolidatie: dezelfde
herstelbaan volgt de bestaande hersteleigenaar. Retirement: onvoorwaardelijke
quarantaineverwachting vervangen; geen productcode of bevoegdheidsgrens
gewijzigd. Rode remote log, patch en deelbewijs staan in
`../bronnen/main-7abc-integratie/herstel-fasegrens/manifest.json`.

### Gezamenlijke integratie: Experience via DS en zichtbare exportmal

Remote Experience op `f0e447f1d` vond een ontbrekende ingang: de kernel laadde
wel, maar zijn knop hing uitsluitend aan de oude wereldrand. De bestaande
surface-eigenaar biedt nu op DS een gedeclareerde actie; dezelfde preview,
bevestiging, broker en bewijslezing blijven behouden. Dialoog, knoppen en
velden gebruiken DS; de oudere hostingang blijft werken waar hij bestaat.

De publieke dossiermal toont nu algemene uitleg en een bereikbare ingang naar
het Onderzoekslab. De bestaande exportproducent verwijdert die uitleg uit een
ingevuld dossier. De variantcontrole vereist de uitleg en de oorspronkelijke
exportmarkering; geen uitzondering op de mobiele leegtegrens toegevoegd.

Netwerk, Economic Proof/afspraak en Ontdekken/dossierexport slagen 6/6, zonder
skips. De eerste lokale 2/6-ronde blijft bewaard. Netwerkcontracten, herstel en
de export met beide handen in de echte mobiele meter slagen daarna 32/32.
Schuldreductie: verdwenen ingang en leeg publiek sjabloon hersteld. Consolidatie:
bestaande DS-, Experience- en exporteigenaren. Retirement: afhankelijkheid van
de oude rand en lege malweergave vervangen; geen domein-, privacy- of betaalrecht
gewijzigd. Bewijs: `../bronnen/main-7abc-integratie/experience-ingang-export/manifest.json`.
Volledige nieuwe CI blijft vereist. Voorbereiding op tussenbron `e85a2d143`
stopte correct bij een achterhaalde Experience-projectie (19/20 stappen groen);
projecties worden na deze samenhangende reparaties opnieuw afgeleid.

### Gezamenlijke integratie: mail- en Office-bediening

Remote schermdeel 5 op `f0e447f1d` vond vervangen mailselectoren en een Office-
meting die de zichtbare DS-lippen niet kende. Mailketens openen Alle post nu
via de bestaande DS-actiehelper. Office meet dezelfde laatste documentactie
tegen de werkelijk zichtbare Edge, inclusief haar ruststand. Alle drie hele
browserbestanden slagen 14/14 zonder skips: campagnelinks en klikprivacy,
mailinstellingen, alle documentsoorten, autosave, oude antwoorden en geweigerde
verwijdering blijven getoetst. Schuldreductie: verouderde testingangen hersteld.
Consolidatie: bestaande DS-helper en geometriecontrole. Retirement: oude
selectoren vervangen; geen productcode of inhoudelijke assertie verwijderd.
Bewijs: `../bronnen/main-7abc-integratie/mail-office/manifest.json`.

### Foundation en privacy: actuele bediening en beschikbare tijdvakken

De vijf volledige getroffen suites slagen 43/43 zonder skips. De verwijderfixture
vraagt een werkelijk beschikbaar boekingstijdvak op; een gesloten weekenddag
wordt niet meer verondersteld beschikbaar te zijn. Contacten opent Mijn vrienden
via de bestaande DS-actie. Buurtruil toetst native hidden, Babyboek zijn huidige
inhoud, en de lespositie wordt op een CSS-pixel gemeten onder de meescrollende kop.
Schuldreductie: vervallen selectors en kalenderafhankelijkheid. Consolidatie:
bestaande actiehelper en echte beschikbaarheidsdeur. Retirement: alleen oude
presentatieaannames; privacy-, toegang-, afwijzing- en bewaartoetsen blijven staan.
Rood, diagnose en groen: `../bronnen/main-7abc-integratie/foundation-toetscontracten/manifest.json`.

### Edge en venstervoorrang op de huidige DS-hosts

De volledige Edge-suite slaagt 13/13, de volledige metgezelproef 1/1.
Sociale schermen toetsen hun huidige bediening; Vonk bewaakt de identiteitsdeur.
De legacy claim blijft op leverancier beproefd: een echte balk wordt geclaimd,
een hero niet. Clips toetst fysieke sluitknoppen, een inerte achtergrond en
terugkerende Rahul-bediening voor twee vensters en op telefoonmaat. De echte
serverbronronde en de grens zonder uitvoering blijven behouden; AI staat in deze
proef uit. Schuldreductie en retirement: oude selectors vervangen. Consolidatie:
bestaande DS-openers en bestaande modaliteit. Bewijs (inclusief rode stappen):
`../bronnen/main-7abc-integratie/edge-dialoog/manifest.json`.

### Bellen, werkcontracten en gedeelde schermketens

Bellen registreert bestaande handelingen bij de DS-Edge, voorkomt herhaalde
startknoppen tijdens een oproep, meldt status toegankelijk en wisselt de
schermdeelactie bij stoppen/hervatten. De volledige belsuite slaagt 10/10,
inclusief werkelijk ontvangen beeld, blijven praten, microfoonweigering,
twee vensters en een tweede oproep. Geld reserveert binnen een Command-blad
geen ruimte voor een tweede Edge; de volledige adaptieve suite slaagt 10/10.
Office opent zijn bestaande sjabloonsectie; selecties, opmaak, bereikbaarheid,
één scrollbaan en dezelfde zelfstandige navigatie blijven daadwerkelijk beproefd.

Gedeelde Foundation-ketens slagen 7/7, persoonlijk inzicht 1/1, kinderschermen
5/5 en de volledige WorkOS-contractketen 1/1. Native dialogs en asynchrone
bibliotheekfilters worden op hun werkelijke toestand afgewacht. Het bestaande
raadstafelvoorstel verloopt via het zichtbare formulier. De tweefactor-statusroute
is een geverifieerde leesroute; de mutatieroutes blijven verboden in inzicht.
Gezinsbeheer blijft achter zijn bestaande sessiedeur. Contractherbevestiging
na 409 en rolintrekking met 403 zonder persoonsgegevens blijven getoetst.
Schuldreductie: ontbrekende DS-acties, statusrol, dubbele onderruimte en oude
testselectoren hersteld. Consolidatie: bestaande domeincontrollers en DS-helpers.
Retirement: oude presentatieaannames vervangen, geen toegangsgrens verwijderd.
Bewijs inclusief rode ronden: `../bronnen/main-7abc-integratie/schermketens/manifest.json`.

De volledige remote CI op oude bron `f0e447f1d` is afgerond met 20 groene,
9 rode en 9 overgeslagen jobs. De vijf schermdelen tellen 2.192 proeven:
2.085 geslaagd, 105 mislukt en 2 overgeslagen. Dit blijft een rode historische
meting; lokale reparaties worden daarvan niet afgetrokken als nieuw eindbewijs.
Bronlogs: `../bronnen/main-7abc-integratie/ci-f0e447f1d/manifest.json`.
Onder meer wereldstartschermen, overige legacy-Edge-verwachtingen, appmenu,
Garderobe en Webstudio vragen nog eigen diagnose en hermeting. De volledige
platformscope en onafhankelijke releasevoorwaarden blijven open.

### Communicatie, export en actuele wereldbediening

Tien volledige browserbestanden zijn op de huidige bron hersteld: chat/mail,
Webstudio en de lid-leverancier-aanvraaglus 8/8; Klankwerk, zakelijke post en
gezinscodes 4/4; wereldfeed en muis-/mobiele beeldeditor 5/5; wereldhuizen 5/5.
Alle uitslagen zonder skips. De rode tussenronde van wereldhuizen (3/5) blijft
bewaard. Echte aflevering, expliciete verzendbevestiging, geweigerde bronacties,
exportinhoud, originele studiofixture, reisimport, eigen agenda, kalenderuitval,
taalbehoud en gratis Foundation-toegang blijven daadwerkelijk beproefd.

Schuldreductie: oude Edge-selectoren, lokale downloadpad-aanname en achterhaalde
hero-/actieaannames vervangen. Consolidatie: dezelfde DS-helpers, native
formulieren, oorspronkelijke WorkOS-link en verplaatste bronknop. De oude
menucontrole blijft op de daadwerkelijk legacy leverancierhost bestaan.
Retirement: alleen vervangen presentatieaannames; geen domeinregels aangepast.
De Living-foto wordt op de huidige DS-compositie getoetst: geladen 4:3-foto,
leesbare tekst ernaast/eronder, zonder bedekking. Bewijs en rode ronden:
`../bronnen/main-7abc-integratie/communicatie-wereldselectors/manifest.json`.
De volledige CI op gepubliceerde kandidaat `1da579a84` loopt afzonderlijk;
nieuwe lokale testreparaties zijn geen groen eindresultaat voor die kandidaat.

### Mobiele schil, zoeken en Rahul-sluiting

Vier volledige browserbestanden zijn hersteld: mobiele schil 8/8, Rahul-sluiting
1/1 op beide schillen en twee breedtes, rust/focus/routeherstel 2/2 en Sprong
10/10 inclusief oudertest. Geen skips. Catalogusuitval, herstel, achterhaalde
antwoorden, interne adressen, echte zoeknavigatie, formulierbehoud en afspelen
blijven beproefd. De scrollproef verplaatst de focus met een echte muisklik:
een actief inlogveld blokkeert verkleinen terecht. Rahul wordt via de werkelijke
vraagmodus geopend en via zichtbare bediening opnieuw bereikbaar gemaakt.
De annotatiegrendel blijft op de legacyhost getest; DS laadt die eigenaar niet.
Schuldreductie: oude ingang/selectoraannames. Consolidatie: bestaande DS-openers,
zoekindex en domeinbediening. Retirement: geen controller vervangen of norm
versoepeld; legacygedrag blijft op de leverancierhost beproefd. Bewijs en rode
ronden: `../bronnen/main-7abc-integratie/edge-zoek-mobiel/manifest.json`.

### Paneelnamen en mobiele wereldbediening

De twee volledige browserbestanden slagen 6/6 zonder skips. De backofficekoppen
hebben nu een eigen vertaalbare titelspan: vertalen neemt de decoratieve
focuspijl niet meer op in de naam. Unieke acties, paneelfocus en reisbladen
blijven op telefoon en desktop beproefd. Cameraopname, compositie bewaren en
herladen, exacte berichtontvanger en gesprekstaak blijven echte ketens.
Wereldwissels lopen vanaf de zichtbare Home-knop via de accountgebonden
wereldkiezer naar de vier actuele huizen, met precies één zichtbare Edge.
Schuldreductie: oude bediening- en routeaannames; consolidatie: dezelfde
DS-helpers en wereldgids; retirement: geen domeinregels of grenzen verwijderd.
Bewijs inclusief de rode eerste ronde (4/6):
`../bronnen/main-7abc-integratie/wereldbediening/manifest.json`.

### Kijker, garderobe, stijlgrens en bewuste uitvoering

Vier volledige bestanden slagen zonder skips: album, verkoopbeheer en
Edge-blikveld elk 1/1; garderobe definitief 1/1 na expliciete deelkeuze en
wachten op de daadwerkelijk herbouwde navigatie. De eerdere rode garderobe-
ronde blijft bewaard. De fotokijker wordt fysiek geopend en op native open/
Escape getoetst. Verkoopbeheer controleert ook alle bronpaden in de stijlbundel.
De gewichtsproef draait op de overgebleven losse registerhost Magnaat: vóór
bevestiging nul uitvoeringen, daarna één; verhinderd betekent uitleg en nul
uitvoeringen. De echte Office-contextbrug blijft eerder in dezelfde proef.
Schuldreductie: verouderde modal- en stylesheetaannames plus herlaadrace;
consolidatie: bestaande DS-deelkeuze en registerlaag; retirement: geen grens
of domeinassertie geschrapt. Bewijs en rode ronde:
`../bronnen/main-7abc-integratie/kijker-garderobe-gewicht/manifest.json`.

### Appmenu-inventaris en veilige uitstap

De volledige appmenu-ronde eindigde op 10/11, zonder skips; alleen de oude
naam RTG Geld faalde. Die ene proef is vervolgens op het echte bestemmingsadres
hermeten: 1/1. De overige tien uitslagen komen uit de ongewijzigde proeven in
de volledige ronde, niet uit een tweede volledige run. De zelfstandige
hulpruimteproef slaagt 1/1 en bewaakt ook een bewust uitgeschakelde uitstap.
De inventaris accepteert de bestaande neutrale uitstapknop op hulpschermen;
ze krijgen geen onbedoelde systeemschil terug. De Geld-proef gebruikt DS Menu,
dezelfde instellingenhouder via Enter, Home en vier echte werelddeuren.
Schuldreductie: oude schil- en labelaannames; consolidatie: actuele ingangen;
retirement: geen routes, toegangsgrenzen of bereikbaarheidseisen geschrapt.
Bewijs inclusief de syntaxisfout in de eerste start en de rode volledige ronde:
`../bronnen/main-7abc-integratie/appmenu/manifest.json`.

### Desktop, zakelijke leeslaag en bronvermelding

Drie volledige browserbestanden slagen samen 19/19 zonder skips: wereldbureau,
kantoor en bronvermelding. De twee rode ronden (beide 15/19) blijven bewaard.
Echte widgetmutaties, onbekende schrijfuitkomst zonder herhaling, familie-
toegang, afgescheiden projector, invoer bij schaalwissel en bron-DOM blijven
beproefd. De persoonlijke beeldeditor en gedeelde contextingang zijn expliciet
onderscheiden van eigen zakelijke schrijfbediening op het kantoorscherm.
Rahul opent via de bestaande gedeclareerde DS-actie; de oorspronkelijke
bronwaarschuwing en HTML-escaping worden in zijn echte gesprek gecontroleerd.
Schuldreductie: oude schilselectoren en te vroege gereedheidsaannames;
consolidatie: actuele wereldhuizen, Home, bronhandeling en gespreksowner;
retirement: geen business- of privacygrens geschrapt. Bewijs:
`../bronnen/main-7abc-integratie/desktop-staving/manifest.json`.

### Werkopdracht en export met toetsenbord

Beide volledige browserbestanden slagen samen 8/8 zonder skips. De werkproef
behoudt echte rollen, zoekregisters en toegangsweigeringen zonder uitloggen.
De voorbereide opdracht blijft bewaard terwijl DS Menu en Acties dezelfde
niet-modale houder gebruiken. Export wordt met werkelijk opgeslagen
garderobegegevens beproefd: drie delen, cijfertoetsen, afgeschermde
achtergrondtoetsen, Tab-cyclus en Escape met focusherstel.
Schuldreductie: oude scherm- en modaliteitsaannames; consolidatie: bestaande
DS-acties en exporthouder; retirement: geen rolgrens of exportassertie vervalt.
Bewijs: `../bronnen/main-7abc-integratie/werk-premium/manifest.json`.

### Legacybediening, routegeheugen en kantoordeur

De volledige Heritage-suite slaagt definitief 19/19 zonder skips. De volledige
Adaptive Edge-suite slaagt 11/11 in de voorafgaande gecombineerde ronde; alleen
Heritage veranderde daarna. Home, merkvertaling, vijf ingangen, actuele
beschikbaarheid en menselijk scrollen blijven gecontroleerd. De oorspronkelijke
legacygedragingen draaien op echte resterende legacyhosts; Foundation en Home
worden via DS bediend. De Continue-component gebruikt een expliciete publieke-
API-fixture. Raakrechthoeken blijven tijdens twintig hoverframes stabiel en
alle zichtbare Edge-bediening is op zes breedtes minimaal 44px.
Een echte bronfout is hersteld: de kantoordeur zocht #main, terwijl de inhoud
#hoofd heet. Zijn body-terugval verwijderde bij een laat gidsantwoord de Edge.
De deur vervangt nu uitsluitend #hoofd; terug/vooruit behoudt navigatie en
laat de personeelsgrens gesloten. De geometrieproef wacht op stabiele
coordinaten; doorlopende kleuranimatie elders maakt bediening niet ongereed.
Schuldreductie: verkeerde deureigenaar en oude schilverwachtingen; consolidatie:
bestaande DS en legacy-eigenaren; retirement: geen toegang of grens afgezwakt.
Rode ronden, oorzaaktrace en eindbewijs:
`../bronnen/main-7abc-integratie/legacy-edge/manifest.json`.

### CI-voorwaarde, gastmerk en herstelquarantaine

Op remote kandidaat 1da579a84 slagen de drie Experience-meetdelen, desktop,
telefoon en WebKit; het gezamenlijke oordeel faalt op ontbrekende Rust-motor
en het gastmerk van 56x42px. De Experience-job bouwt nu dezelfde echte motor
als WebKit. De bestaande merklink gebruikt het 44px-doeltoken. Beide eetgast-
browserproeven en beide echte Travel-ketens slagen, plus twaalf functionele
herstelproeven: samen 16/16 zonder skips. De bestaande raakvlakmeter vindt
geen te kleine doelen op de gastingang bij 390 en 834px.
De remote containerproef bereikt herstel op lege volumes en constateert daar
de verplichte .eap-restore-block. Ook die tweede exacte bestandsverwachting
neemt de grendel nu op; de controle op overige bestanden en 0600 blijft.
Workflowparse en scriptsyntax slagen. De volledige gewijzigde Dockerproef
is lokaal niet gedraaid en moet nog remote slagen. Schuldreductie: ontbrekende
bouwvoorwaarde, klein merkdoel en oude inventaris; consolidatie: bestaande
motor, doeltoken en herstelgrendel; retirement: geen grens versoepeld.
Bewijs: `../bronnen/main-7abc-integratie/ci-raakvlak/manifest.json`.

### Taalrail van het exportsjabloon

De volledige taalunitproef en verkenning-browserproef slagen 18/18 zonder
skips. De statische proef herkent nu precies de zichtbare starthulp van het
losse dossier en eist daarbuiten dezelfde lege inhoudsplaats. De taalrail
blijft eenmaal inert in het native template; andere actieve scripts blijven
verboden. De browser opent het echte gevulde dossier en controleert dat de
starthulp verdwijnt en de gedeelde taalrail werkt. Schuldreductie: verouderde
leegteverwachting; consolidatie: hetzelfde exportsjabloon; retirement: geen
inertheids- of taalgrens verwijderd. Bewijs:
`../bronnen/main-7abc-integratie/dossiertaal/manifest.json`.

### Integratie van main 3430fce2c

PR850 is opgenomen: dagrente begint voor bestaande goedgekeurde leningen bij
de eerste bankronde, een vroege profielkeuze blijft zichtbaar en vluchtproeven
zetten hun datum eenmaal vast. De privacyfixture behoudt upstream twee
onderscheiden uren en zoekt werkelijk beschikbare dagen. Overige conflicten
betreffen afgeleide uitvoer; die wordt uit de verenigde bron herleid.
Normmeters zijn byte-inhoudelijk gelijk gebleven; alleen de upstream datum
is overgenomen. Het volledige oude routejournaal behoudt zijn bronidentiteit.
Deze merge is nog geen kwalificatie; gerichte integratieproeven en canonieke
herleiding volgen. Conflictbronnen: `../bronnen/main-3430-integratie/mergeconflicten/manifest.json`.

### Gemeten integratie van PR850

De vier volledige bestanden zijn afzonderlijk gevalideerd: bank8/8, privacy
22/22 en vluchten20/20 uit de gezamenlijke ronde van52/53; daarna het volledige
opslag-/profielbestand3/3. Geen skips. De ene rode upstreamprofielproef
verwachtte nog verborgen legacybediening en een inklapoverzicht. De DS-proef
gebruikt de zichtbare profielactie en controleert het bestaande profiel in de
echte wd-page. Een expliciete schedulerfixture houdt uitsluitend de publieke
desktopstart vast, omdat een geblokkeerd script ook de DS-scriptwachtrij stopt.
De oorspronkelijke start hervat daarna; alle echte scripts en velden blijven.
Schuldreductie: oude ingang en schilverwachting; consolidatie: dezelfde DS-actie;
retirement: geen schrijfvolgorde- of zichtbaarheidsgrens vervalt. Rode ronden,
mergebronnen en eindmeting: `../bronnen/main-3430-integratie/ketens/manifest.json`.

### Experience-herstelcontracten

De volledige voorzijdecontractproef slaagt 20/20 zonder skips. De DOM-fixture
bevat nu het bestaande HTML-documentelement en hasAttribute, zoals een echte
browser. Alle herstel-, revisie-, privacy- en eenmaligheidsasserties blijven
ongewijzigd. Schuldreductie: onvolledige fixture; consolidatie: dezelfde kernel;
retirement: geen. Dit herstelt tien opstartfouten uit unitdeel1 op 1da579a84;
het is geen nieuwe volledige CI-uitslag. Bewijs en bronverschil:
`../bronnen/main-3430-integratie/experience-dom/manifest.json`.

### Herleiding van de verenigde schermkandidaat

De canonieke build en beperkte taalronde slagen (27/27). De bronprojecties
zijn daarna herleid; de schone-bronwacht stopte eerst terecht op nog niet
vastgelegde bouwuitvoer. Na commit72dcf0b23 is vanaf gastsplitsing hervat;
alle resterende producenten slagen. De getallencontrole bevestigt470 merktekens
in27 documenten. Het historische DEKKING-journaal is ongewijzigd behouden.
Dit actualiseert projecties, geen volledige route- of releasekwalificatie.
Schuldreductie: verouderde afleidingen; consolidatie: bestaande producenten;
retirement: geen. Logs, eerste stop en bronverschil:
`../bronnen/main-3430-integratie/herleiding/manifest.json`.

### Juridische publicatiecontinuiteit

De remote ronde op1da579a84 gaf een extra tekstverschil bij de juridische
voltooiproef. Een lokale diagnose zonder vertraagde bron slaagde; de bron
bevat asynchrone prijsprojecties die de oude proef direct vergeleek. De
bestaande DS-wacht is gedeeld met de voltooiproef en controleert alle aanwezige
prijsvelden tegen de echte API. Verplichte velden blijven vereist; volledige
tekstequivalentie na reload, herstart en crash blijft ongewijzigd. Beide
volledige browserbestanden slagen13/13, zonder skips. Schuldreductie: onbepaalde
leesvolgorde; consolidatie: een gedeelde prijsprojectiewacht; retirement:
alleen de dubbele wachtroutine. De eerste kwalificatieronde opf73847afb is
bewust onderbroken; zij levert geen normuitslag op. Bewijs:
`../bronnen/main-3430-integratie/juridisch/manifest.json`.

De afgeronde historische CI op1da579a84 telt21 geslaagde,8 mislukte en9
overgeslagen jobs. Unitdelen2/4 en schermdeel5 zijn groen; dit kwalificeert
de latere lokale reparaties niet. De oorspronkelijke logbestanden staan in
`../bronnen/main-3430-integratie/ci-1da-afgerond/manifest.json`.

### Instroom main fb03c7edc — PR853

De lokaal voorbereide kandidaat ea3d51dba is naar PR848 gepusht: norm,20
PR-stappen, routecontrole tegen3430fce2c en build geslaagd. GitHub startte
geen PR-CI omdat de inmiddels gemergede PR853 conflicten gaf. De bronwijziging
behoudt een tik tijdens late layout en laat ongewijzigde bestandsrijen staan
bij stille verversing. De bronbestanden combineren zonder conflict. Tien
conflicten betreffen uitsluitend afgeleide uitvoer; beide kanten zijn bewaard
en worden opnieuw herleid. Normen blijven ongewijzigd. Geen main-merge of
uitrol; deze integratie staat uitsluitend op de afbouwtak. Bronarchief:
`../bronnen/main-fb03-integratie/mergeconflicten/manifest.json`.

### Gemeten integratie van PR853

Vijf volledige bestanden slagen43/43 zonder skips: gebaren, bestandsacties,
thuisbediening en desktopcontracten/-gedrag. De canonieke beelden en build
zijn opnieuw opgebouwd; de beperkte taalronde slaagt27/27. Normen blijven
ongewijzigd. Dit zijn deelproeven op de combinatie; de volledige lokale
voorbereiding en remote CI blijven vereist. Schuldreductie: actuele projecties;
consolidatie: bestaande gebaar- en desktopbezitters; retirement: geen grens
of toets vervalt. Bewijs: `../bronnen/main-fb03-integratie/ketens-bouw/manifest.json`.


### Vervolgbediening: persoonlijke Foundation-ingangen en beschikbare acties

Drie Foundation-ingangen gebruiken nu hun bestaande ledensessie. Een account
opent geen stad of giftstand: die negatieve grenzen blijven afzonderlijk
getoetst. Saloon-weergaven verwijzen naar hun bestaande feed; de planneropener
verwijst naar een uniek formulier en houdt zijn uitgevouwen toestand bij.
De appmeter telt expliciet aria-disabled bediening zoals native disabled,
maar neemt een later geactiveerde bediening alsnog op en klikt haar werkelijk.
De wijziging raakt de inventaris van knoppen, niet de herkenning van dialogen.

De oorspronkelijke gecombineerde nulmeting gaf zes bedoelde fouten en een
onbedoelde locatorambiguiteit in de plannerproef. Na precisering naar het
planningsformulier faalt ook die proef op de bedoelde assertion. Alle eerste
logs blijven bewaard. Negen volledige testbestanden slagen daarna50/50,
zonder skips; de echte preview-bevestigingsketen blijft onderdeel van de toets.
Gerichte terugmutaties en schermhermeting volgen afzonderlijk; dit is geen
volledige app- of releasekwalificatie. Schuldreductie: verkeerde proefpersona
plus inconsistent beschikbare bediening. Consolidatie: bestaande sessies,
controllers en meter. Retirement: geen toegangsgrens of bewijsnorm vervalt.
Bewijs: `../bronnen/vervolg-browser-herstel/manifest.json`.

De originele remote performancepoort op470aff65c blijft gesloten: p99=233ms
tegen144ms, event-loop-p99=149,5ms tegen61ms en doorvoer385/s tegen491/s.
Herstel1s, storm100% en geheugenhelling0 slagen. De bronboom en hardware zijn
vastgelegd; een microverbetering bewijst geen verbetering van de volle last.
Bewijs: `../bronnen/kandidaat-470aff65c/remote-performance/manifest.json`.

De vier gerichte terugmutaties opbd1905185 zijn gekwalificeerd: oorspronkelijke
proef groen, bedoelde assertiefout onder de terugmutatie en opnieuw groen na
herstel, zonder skips. De originele bronbytes zijn gecontroleerd hersteld.
De kwalificatie hoort bij deze vier reparaties, niet bij volledige appdekking.
Bewijs: `../bronnen/vervolg-browser-herstel/gerichte-mutaties/`.

### Vonk-proefcontext en eigen fragmentnavigatie

De appmeter gebruikt voor Vonk een afzonderlijk synthetisch volwassen proeflid,
via de bestaande kantoorverificatie. Het gewone lid en de minderjarigengrens
blijven gesloten; mislukte voorbereiding valt niet terug op een andere sessie.
De meter doorloopt eigen fragmentstanden en onderscheidt gelijknamige links
naar verschillende doelen. Algemene overslaan-links blijven gedeelde schil.

Die uitgebreidere proef vond een echte Vonk-fout: een profielanker verving
het formulier door Vandaag. De bestaande router herkent nu de zes profielankers
en behoudt invoer bij ankerklik en Terug. Echte opslag plus heropenen via een
profielanker zijn in de browser getoetst. Elf volledige bestanden slagen50/50,
zonder skips; de oorspronkelijke Vonk-meter slaagt binnen dezelfde tijdgrens.
Een eerdere ronde met timeout is onderbroken en blijft als onvolledige diagnose
bewaard. Schuldreductie: foutieve proefcontext en verloren profielinvoer;
consolidatie: bestaande verificatie en router; retirement: geen toegangsgrens,
tijdgrens of bewijsnorm vervalt. Gerichte mutaties volgen afzonderlijk.
Bewijs: `../bronnen/proefcontext-hashstanden-herstel/manifest.json`.

Vijf gerichte terugmutaties kwalificeren deze reparaties: groen, bedoelde
assertiefout, groen na byte-identiek herstel, zonder skips. De eerste verklaring
voor de profielproef wees nog naar verdwenen bediening; met de reeds gerepareerde
router faalde zij eerder op verloren invoer. Die onvolledige verklaring is
bewaard en uitsluitend de verklaring is aangescherpt naar de werkelijk bedoelde
invoerassertion; bron en proef bleven gelijk. Bewijs staat naast het manifest
in `gerichte-mutaties/` en `gerichte-mutaties-profielinvoer/`.

### Foundation-beschikbaarheid, giftvoornemen en rekeningisolatie

De appmeter opent een synthetische stad en giftstand uitsluitend in zijn eigen
tijdelijke database, via de bestaande bestuurs- en vierogenprojectroutes. Zonder
stad of giftbesluit blijven de schermen gesloten. De meting vermeldt expliciet
dat dit geen productieaanbod, werkelijke betaling of werkelijk giftbesluit bewijst.

De echte kliktrace vond een volgordefout: Ja werd vóór Terug bediend, waarna de
giftvoltooiing invoer wiste en de terugweg niet meer kon worden bereikt. Dezelfde
risicorangorde beproeft nu eerst de terugweg en daarna de expliciete Ja-keuze.
Beide blijven in de noemer en worden werkelijk aangetikt. De giftopener koppelt
zijn bestaande voornemenpaneel; bij een leeg bevestigingsantwoord blijft dat
paneel bereikbaar, met een eerlijke melding. De bestaande browserketen toetst
ook Terug en opnieuw voorbereiden. De algemene DS-skiplink is gedeelde schil.

Tien volledige bestanden slagen91/91 zonder skips. De oorspronkelijke meter
bereikt beide Foundation-schermen nu binnen ongeveer34 seconden, tegenover
bijna234 seconden met ontbrekende bediening. Eerdere mislukte rondes en de
onderbroken diagnostische kliktrace blijven bewaard en gelden niet als kwalificatie.

CI52992047166 op470aff65c vond daarnaast een te brede rekeningassertie: de cijfers
3000 uit het vreemde IBAN kwamen ook voor in een tijdstempel van het juiste
account. De proef controleert nu exact de eigen gemaskeerde rekening en naam,
geen onbeschermd of vreemd IBAN en behoud van het saldo van B. Productautorisatie
is niet veranderd. Schuldreductie: onbereikbare proefcontext en verkeerde klik-
en assertievolgorde; consolidatie: bestaande proefwereld en meter; retirement:
geen toegangsgrens, betaalnorm of tijdgrens vervalt. Gerichte mutaties volgen.
Bewijs: `../bronnen/foundation-proefwereld-herstel/manifest.json`.

### Game Night achter de schermdeur en hergebruik van opgeslagen kalenderdagen

De liegronde maakt voor Game Night via twee synthetische spelers, onderlinge
verbinding, instemming en eenmalige projectie-uitgifte een echte schermsessie.
De browser krijgt uitsluitend die sessie in tabopslag. Het functionele antwoord
blijft leeggelogen; de bestaande detectoren en oordeelgrenzen veranderen niet.
De renderer meldt nu ontbrekende spelgegevens in plaats van bij een leeg antwoord
een actuele koppeling te suggereren. Het rapport bevat geen schermcredential.

Het nieuwe CPU-profiel op470aff65c meet13.768ms eigen CPU-tijd in kalenderomzetting
via het kantooroverzicht. De bestaande weekberekening hergebruikt nu uitsluitend
de pure afbeelding van opgeslagen tijdtekst naar huisdatum, begrensd op4096
waarden. Nieuwe bronrijen met dezelfde tekst gebruiken dezelfde datum; gewijzigde
tijden, bedragen, weekvensters, groepsgrenzen en bewerkbare Dates blijven actueel.
De proef bewaakt600 transacties, herhaling, vervanging en mutatie. Dit is geen
behaalde performancepoort; die vereist de oorspronkelijke volledige remote storm.

Veertien volledige bestanden slagen80/80 zonder skips. De nulmeting had drie
bedoelde fouten. De eerste herstelronde had één foutieve testverwachting: een
verplaatste transactie vormde een te kleine daggroep, zodat het weekbedrag terecht
null bleef. De verwachting is gecorrigeerd met expliciete behoudscontrole van de
privacygrens. Schuldreductie: onbereikte scherminhoud en herhaalde pure omzetting;
consolidatie: bestaande proefwereld, liegronde en weekberekening; retirement:
geen authenticatie, opslagcontrole, privacygrens of prestatienorm vervalt.
Bewijs: `../bronnen/spelscherm-kantoor-herstel/manifest.json`.

### Terugmutaties van Foundation, Game Night en kalenderhergebruik

Op bron f79892a8c slagen acht gerichte terugmutaties groen-rood-groen zonder
skips of tijdverruiming. Ze herkennen ontbrekende Foundation-proefwereld,
verkeerde Ja/Terug-volgorde, meegetelde DS-skiplink, ontbrekende giftbevestiging,
onbereikte schermsessie, onterecht gekoppeld spelbeeld, herhaalde kalenderomzetting
en een giftopener zonder inhoudsrelatie. Alle bron- en testhashes zijn na herstel
gecontroleerd. Dit is gerichte gevoeligheid, geen onafhankelijke goedkeuring
of volledige releasekwalificatie. Bestaande normen en toegangspoorten blijven.
Bewijs: `../bronnen/foundation-spelscherm-mutaties/manifest.json`.

### Gezamenlijke schermhermeting en verklaarde Experience-dialoogdeur

De oorspronkelijke appmeter bereikt nu alle eigen bediening van Buurtruil7/7,
Geven10/10, Kwesties3/3, Wereld25/25, Vonk19/19, Mijn bestellingen8/8 en
LivingOS20/20. De eerste gezamenlijke ronde miste alleen Annuleer in LivingOS.
De kliktrace vond een bestaande Actueel-knop die wel een native dialoog opende
maar geen dialoogsemantiek declareerde. De opener draagt nu aria-haspopup=dialog;
de bestaande meter kan de publieke route terugvinden zonder een meetuitzondering.
Zeven volledige Experience-bestanden slagen45/45 zonder skips, inclusief de
bestaande economische en mobiele gebruikersketen. De nieuwe assertie faalde
voor herstel. De diagnostische trace is na oorzaakvinding gestopt en is geen
kwalificatie. Schuldreductie: ontbrekende openersemantiek; consolidatie: dezelfde
Experience-opener en native dialoog; retirement: geen norm of toegang vervalt.
De gedeeltelijke hermeting vervangt APPWERKT niet en is geen releasebewijs.
Bewijs: `../bronnen/vervolg-browser-appmeting/manifest.json`.

De Experience-dialoogdeur is op b7a2a30d7 aanvullend groen-rood-groen getoetst:
zonder aria-haspopup zakt de bedoelde browserassertie; na exact bronherstel
slaagt dezelfde volledige toets zonder skips. Bewijs: bovenstaande map,
`dialoogdeur-mutatie/manifest.json`. Geen onafhankelijk releaseoordeel.

### Kantoorweek zonder cacheverdringing en herhaalde labelformatter

De rode schaalproef met 6000 verschillende transactietijden toont dat de eerdere
cache van 4096 tijden bij iedere ronde opnieuw verdringt. De weekberekening
gebruikt nu acht bestaande huis-middernachten en deelt actuele orders en ritten
in zeven kalenderdagen in. Dagen van 23 en 25 uur behouden hun echte grenzen.
Eén vaste Nederlandse formatter benoemt de kalenderdatum zonder afhankelijkheid
van de serverzone. Bedragen, privacygroepen en bronmutaties blijven vers.
75 volledige kalender-, privacy-, dashboard- en verloftoetsen slagen zonder skips.
Daarnaast zijn 160 vergelijkingen met f14a0276e per serverzone (UTC en Kiritimati)
exact gelijk, inclusief labels. Twee oude implementatieverwachtingen zijn aangepast:
de nieuwe aanpak doet geen formatteromzetting per transactietijdstip; de toets
controleert nu ook precies acht echte middernachtgrenzen. Alle bedrag- en
privacyasserties blijven behouden. De lokale snelheidsverkenning is geen volledige
prestatietoets. De remote prestatienorm op f14a0276e blijft geblokkeerd.
Schuldreductie: cacheverdringing en herhaalde formatteraanmaak; consolidatie:
bestaande tijdzone.middernacht/plusDagen en de kantoorweek; retirement: alleen de
4096 tijdtekstcache vervalt. Geen opslag-, autorisatie-, privacy- of prestatienorm
vervalt. Bewijs: `../bronnen/kantoor-weekgrenzen-herstel/manifest.json`.

De kantoorweek is op 6fffcb720 aanvullend groen-rood-groen getoetst: een vaste
24-uursdag en teruggekeerde formatteromzetting per transactietijdstip worden
beide door de bedoelde assertie afgewezen. Beide volledige toetsen herstellen
naar groen zonder skips; bron- en testhashes zijn gecontroleerd. Bewijs:
`../bronnen/kantoor-weekgrenzen-herstel/gerichte-mutaties/manifest.json`.

### Verzoekgebonden zaakzone in de leveranciersbackoffice

Het diagnostische CPU-profiel op f14a0276e vond 9,3 seconden landherkenning
vanuit omzetdag. De gerichte nulproef bevestigt 301 zonebepalingen bij 300
transactietijden. De backoffice legt nu eenmaal per synchroon verzoek de bestaande
zaakZoneOfHuis vast. omzetdagVan blijft eigenaar van de 05:00-grens, ongeldige
tijden en kalenderomzetting. De volgende aanvraag bepaalt de zone opnieuw:
een gewijzigde plaats van Nederland naar Japan levert de actuele omzetdag.
62 volledige dashboard-, kalender- en reiswijzertoetsen slagen zonder skips.
Schuldreductie: herhaalde landherkenning van dezelfde zaak; consolidatie: de
bestaande verzoekgebonden dagcache en tijdzone-eigenaar; retirement: geen
betalings-, toegangs-, opslag- of meetgrens vervalt. Geen releasekwalificatie.
Bewijs: `../bronnen/backoffice-zaakzone-herstel/manifest.json`.
De tussentijdse voorbereiding op 507a745bb is bewust onderbroken om deze
profielgestuurde fix te bundelen; alleen NORM was gereed. Dat is geen gekwalificeerde
kandidaat. Bewijs: `../bronnen/kandidaat-507a745bb-onderbroken/manifest.json`.

De terugmutatie op 8fe46fe0f maakt de 301-voudige zonebepaling opnieuw zichtbaar:
volledige dashboardtoets groen-rood-groen, zonder skips en met exact herstelde
bron- en testhashes. Bewijs: `../bronnen/backoffice-zaakzone-herstel/gerichte-mutatie/manifest.json`.

### Centrale basis-springlink in de bestaande appmeter

De verse CI op f14a0276e vond in Juridisch, kaartpakket en Navigatie dezelfde
centrale basis-springlink als onbereikbare appbediening. De bestaande gedeelde
schil herkent nu exact a.rtg-spring.ds-basis__spring. Een gelijknamige app-eigen
link zonder basis-class blijft gemeten en voert zijn echte taak uit. De nieuwe
assertie faalde vooraf (7 in plaats van 6 eigen acties). Alle 22 toetsen in zeven
volledige bestanden slagen, zonder skips; de oorspronkelijke focus- en
toegankelijkheidscontracten blijven groen. Schuldreductie: onjuiste toewijzing
van centrale bediening; consolidatie: bestaande schilclassificatie; retirement:
geen appactie, norm, klikgrens of timeout vervalt. Geen volledige releasekwalificatie.
Bewijs: `../bronnen/basis-springlink-meter-herstel/manifest.json`.

De gerichte terugmutatie op 6f7da30c9 slaagt groen-rood-groen: zonder de exacte
basis-selector faalt de bedoelde telling; na bronherstel slaagt dezelfde volledige
toets. Geen skips of timeouts, bronhash exact hersteld. Bewijs: bovenstaande map,
`gerichte-mutatie/manifest.json`.

### Integratie van main 6837fbf63 in de gezamenlijke kandidaat

Main 6837fbf636bd6de10326a4e7bce1ee517968b271 is samengebracht met
5f62dd21c6d43bd9f2a1e733cdf1bdcad0aad422. De 88 oorspronkelijke conflicten
zijn met alle drie bronstadia bewaard in `../bronnen/main-6837-integratie/`.
Nieuwe betaal-, retour-, vrijwilligers-, loon- en vrachtlussen behouden hun
eigenaar; native DS, EAP, kalendergrenzen en expliciete domeinrechten blijven.
Aankoop krijgt zijn concrete routerrechten, zonder db/save/accounts. Vracht,
Kantoren, RTFOS, Payroll en Ledenbalie krijgen alleen de nieuw aangeroepen
rechten. Acht ongebruikte subcontextregistraties zijn verwijderd nadat hun
werkelijke parent/expliciete injectie is gecontroleerd. De globale impliciete
interface komt niet terug. Rechtenaantal 2868 blijft onder de bestaande 2874;
NORM is niet verruimd.

Alle 68 backendproeven slagen. De eerste browserronde haalde 39/43: Podium
vroeg abonnementinstellingen in een zone zonder abonnementen, twee proeven
misten de verplichte volwassenheidsbevestiging van hun begeleider en Zaakpay
kende zijn nieuwe rekeningstand-lezer nog niet. De gerichte herstelronde,
inclusief alle 25 gebruikers van het gedeelde Foundation-hulpje en zonebeleid,
haalt 100/100, zonder skips. Geen timeout, toegangs- of mutatiegrens is versoepeld.
De volledige Thuis-voltooiproef sluit: 10 kernstappen, 3 persistentie-,
4 herstel- en 4 bevoegdheidsstappen. Ook het betaalde toekomstige verblijf
weigert check-in met 409 en houdt de deurcode verborgen. Post: vijf gevangen,
nul naar buiten. Websitebeelden, build en taalbewijs zijn opnieuw opgebouwd.

Schuldreductie: vervallen fixture-aannames en ongebruikte bevoegdheidsregistraties.
Consolidatie: bestaande domeineigenaren en canonieke makers. Retirement: alleen
ongebruikte subcontextregistraties en oude testverwachtingen; geen beschermings-
of bewijsnorm vervalt. De afgeleide registers en kwalificatie volgen op de
vastgelegde bron; de bodemdrukmeter weigerde terecht de nog ongecommitteerde
integratie. Historische DEKKING blijft een volledige historische meting en
wordt niet met verse kopvelden gepresenteerd. Volledige CI, appmeting,
routejournaal, performance en releasekwalificatie op deze kandidaat blijven open.

De afzonderlijke performance-herstart 53020566977 op d3c185e32 liep niet tot
een meting: CURE weigerde omdat de inmiddels nieuwe main 6837fbf63 geen ancestor
was van die oude kandidaat. De eerdere verkeerde workflowselectie is hersteld;
de CURE-controle blijft behouden. Bewijs en foutlog staan onder
`../bronnen/kandidaat-d3c185e32/remote-performance-herstart/manifest.json`.

De aankoop-toegangsdeur is gericht teruggemuteerd op d7092b836: de volledige
domeingrenstoets gaat 47 groen, 1 bedoeld rood, 47 groen na exact bronherstel.
Geen skips of timeouts. Dit bewijst de gevoeligheid voor een verwisselde
lid/zaakdeur, niet algemene autorisatievolledigheid. Bewijs:
`../bronnen/main-6837-integratie/aankoop-guard-mutatie/`.

De kwalificatie op a33fd06f1 stopte bij NORM: twee centrale contractlijsten
waren over 10 kB en een lokale onderzoekskopie telde als extra serverboom mee.
De kopie is ongewijzigd naar het externe bewijsarchief verplaatst. De EAP-
cacheverboden staan nu als eigen domeindeellijst; de operationele luscontracten
zijn in de bestaande lusbesluit-aggregator samengebracht. Alle contractwaarden,
cacheverboden en invoeg-/overschrijfvolgorde zijn voor/na bytegelijk. De zes
volledige mutatiecontract-, idem- en EAP-bestanden slagen zonder skips.
Schuldreductie: twee te brede centrale opsommingen; consolidatie: bestaande
registratieketen; retirement: geen inhoud, guard of norm vervalt. Geen nieuwe
runtime of automatische ontdekking. Bewijs: `../bronnen/main-6837-integratie/
registerconsolidatie/manifest.json`. Kandidatenkwalificatie wordt opnieuw gedaan.

Op e44793543 slaagden NORM en de eerste 18 voorbereidingscontroles. De
huisregels vonden vier punten: Handel was 40 bytes te groot en nieuwe delen
van Geld, Loonstrook en Zaakpay droegen legacy-hulpklassen zonder bijbehorend
stijlblad. De schermen gebruiken nu bestaande native DS-klassen. Handel laat
zijn genre-/eenheidkeuzes bij het bestaande aanvraagonderdeel; de gedeelde
API, meldingen en laadronde blijven in de schil. Geen nieuw stijlblad, module
of normuitzondering. Alle 13 proeven in zes volledige schermbestanden slagen,
zonder skips; websitebeelden, build en taalbewijs zijn opnieuw opgebouwd.
Schuldreductie: onwerkzame stijlverwijzingen en te brede schil; consolidatie:
bestaande formulier- en DS-eigenaren; retirement: alleen oude klasseverwijzingen.
Bewijs: `../bronnen/main-6837-integratie/schermklassen/manifest.json`; de mislukte
voorbereiding blijft in `../bronnen/kandidaat-e44793543-voorbereiding/`.

Op 439527c52 slagen NORM en 19 voorbereidingsstappen. De registerproeven
vonden een verouderde handelingindex, 119 sinds de historische meting nieuwe
routes en een extra als geldvorm getelde verkiezingsuitslag. Dat laatste is
geen geldbedrag: de nieuwe regieprojectie dupliceerde het bestaande anonieme
uitslagbeeld met veld `totaal`. De regie hergebruikt nu dat bestaande beeld,
met dezelfde telling en opties, zonder persoonlijke stemstatus of stemrecht.
Er is geen fictieve herkomst toegevoegd of meterregel aangepast. De index
is canoniek vernieuwd. Alle 50 proeven in Overheid, Loket DS, Doorbelasting
en Sprongindex slagen, zonder skips. De ontbrekende routes worden via echte
volledige domeintoetsen aangeroepen. Historische routewaarnemingen blijven
herkenbaar en vormen geen actuele suitekwalificatie. Bewijsvoorbereiding:
`.release/gezamenlijk/vervolg/main-6837-registergaten-review.json`.

De dertig gerichte volledige domeinbestanden halen 155/155, zonder skips.
Hun routejournaal sluit de resterende 75 gaten naast de al bewaarde nieuwe
waarnemingen. De canonieke dekkingsmaker legt nu 6004/6004 routes vast met
`broncommit: null` en `kwalificatie: NIET_VASTGESTELD`: het is een expliciete
unie van historische en nieuwe echte journalen, geen volledige suite op één
bronstand. Het oorspronkelijke 2c0908c2f-journaal is uit gzip teruggelezen en
zijn hash is exact gecontroleerd; alle overige invoerbytes zijn gearchiveerd.
De 44 volledige dekking-, meter-, doorbelasting- en handelingindexproeven
slagen zonder skips. NORM is ongewijzigd. Build en taalbewijs zijn vernieuwd.
Bewijs: `../bronnen/main-6837-integratie/routewaarnemingen/manifest.json`.
Volledige nieuwe CI, gekoppelde PostgreSQL-suite, appmeting, performance en
staging op dezelfde kandidaat blijven open.


### Volledige appmeting f14: weigerreden, giftstand en Magnaat-vervolg

De volledige remote appmeting 53010110206 op f14a0276e is INCOMPLETE:
81 bewezen, 23 niet getest en 10 defectmeldingen. Alle zeven aangeleverde
registerhashes zijn gecontroleerd. De tien defectmeldingen hebben dezelfde
Metier-oorzaak: de meter las alleen `error`, terwijl de echte 400 `ok:false`
en `reden` bevat. Ook die expliciete afwijzing volgt nu de bestaande toets
op werkelijk zichtbare uitleg. Een verborgen reden blijft rood; succesvolle
antwoorden en losse uitleg tellen niet als weigerbewijs. Het echte scherm
wordt hiervoor bediend. De bestaande profielproef wacht nu op het vervangen
rolveld na bewaren; alleen de melding afwachten kon invoer laten verdwijnen.

Eenentwintig niet-geteste bedieningen betroffen de eerder herstelde centrale
basis-springlink. De overige twee zijn Geven en Magnaat. Geven toonde bij een
leeg antwoord zowel een ontbrekende giftuitleg als de technische maandgiftfout.
Beide bronbeelden blijven nu onbeschikbaar met begrijpelijke uitleg; er wordt
geen lege bron tot een open giftmogelijkheid gemaakt. De bestaande maandgift-
proef bewaakt ook stoppen nadat de boardroom giften dicht heeft gezet.

Magnaat verklaart Begin opnieuw als herstelbare schermstand; na de eerste tik
vervalt die navigatieverklaring en blijft de eigen bevestigingshandeling over.
De browserproef gebruikt de zichtbare wereldnavigatie en controleert nul
herstartverzoeken bij de opener, precies een bij bevestigen en een nieuwe
onbevestigde opener na de uitkomst. De brede lokale voorverkenning is bewust
afgebroken ten gunste van deze gerichte diagnose; zij telt niet als appbewijs.
Volledige appbedieningsdekking moet opnieuw worden gemeten.

Op basis bc9aa45df slagen alle 86 proeven in elf volledige bestanden, zonder
skips. De eerste rode diagnoses blijven bewaard. Schuldreductie: een blinde
vlek in de weigerredenmeter, technische fouttekst en een onverklaarde vervolg-
ingang. Consolidatie: bestaande zichtbaarheidstoets, giftbron en schermstand.
Retirement: geen norm, domeingrens of taak vervalt. Bewijs:
`../bronnen/appmeting-f14-herstel/manifest.json`. Kandidatenkwalificatie,
terugmutaties en de volledige nieuwe appmeting volgen afzonderlijk.

De drie expliciete terugmutaties op 2748c780c worden alle gedood: de echte
Metier-proef, de lege maandgiftbron en de Magnaat-gevolgenopener gaan groen,
bedoeld rood en na exact herstel opnieuw groen. Alle volledige bestanden
zonder skips of timeouts; geen onafhankelijke kwalificatie. Bewijs:
`../bronnen/appmeting-f14-herstel/mutaties/`.

De nieuwe performancepoort 53034379061 op bc9aa45df blijft BLOCKED: verzoek-
p99 233/144 ms, eventloop-p99 109,3/61 ms, doorvoer 455/491 per seconde en
geheugenhelling 4/0 MB/min. De gewone beproeving is PASS, de strengere
schuldpoort niet. De eerdere optimalisaties zijn dus onvoldoende; normen
blijven ongewijzigd. Een aparte profielrun 53036393353 onderzoekt dezelfde
bron en is uitsluitend diagnostisch. Originele uitslag en procesidentiteit:
`../bronnen/kandidaat-bc9aa45df/remote-performance/manifest.json`.

### Vervolg op de appmeting en PostgreSQL-instroom

De gerichte meting op d8456a075 bewijst Geven 10/10 en Magnaat 207/207.
Geld verliest de Metier-defectmelding maar blijft NIET_GETEST met 64/68:
Naam vrijgeven, Zoeken, Alleen wie openstaat voor werk en Vergelijk zijn
onaangeraakt. De vijf bestaande Metier-onderdelen verklaren nu hun bestaande
navigatie als herstelbare stand. De browserproef heropent de betrokken delen
vanuit Coach en controleert de echte bediening. Alle 27 proeven in drie
volledige bestanden slagen zonder skips; een volledige Geld-hermeting volgt.
Bewijs: `../bronnen/appmeting-f14-herstel/gerichte-meting/`.

CI 53034353835 op bc9aa45df faalt in de verse PostgreSQL-databaseproef:
525 van 6004 routes blijven voor een deur, vereist is minder dan 520.
Dezelfde fout is lokaal met SCRAM-authenticatie gereproduceerd. De proef
maakte een Living Lab maar gaf het lab-id ook aan onderzoeksroutes. Nu maakt
zij via de echte API een onderzoek aan en doorloopt 39 onderzoeksroutes met
het bijbehorende id. Daardoor bereiken 23 extra routes de inhoudelijke laag;
502 blijven buiten bereik. Alle drie proeven slagen, zonder skips. De twee
succesvolle leesantwoorden staan naast inhoudelijke afwijzingen van lege
opdrachten; geen antwoord wordt als volledige domeinwerking aangemerkt.
De oorspronkelijke grens blijft ongewijzigd. De eerste lokale opstelling met
trust-authenticatie voldoet niet aan de productiepoort en telt niet als bewijs.
Schuldreductie: ontbrekende broncontext in de proef. Consolidatie: de bestaande
studie-aanmaak en dezelfde verse-databaseveeg. Retirement: geen norm of route.

De expliciete Metier-terugmutatie op 2618fec89 wordt gedood: het volledige
browserbestand slaagt, faalt met de bedoelde standassertie na weghalen van de
koppeling en slaagt na exact herstel opnieuw, zonder skips of timeouts.
Bewijs: `../bronnen/metier-standen-verse-pg/mutaties/`.

Geld slaagt in de volledige gerichte hermeting op b24c62eac: 66 gevonden en
66 bediende knoppen, geen onaangeraakte bediening, geen bedieningsdefect.
De vorige telling 64/68 blijft bewaard: dynamische standen leveren hun eigen
waargenomen noemer, geen optelling over kandidaten. De metadatareparatie is
geen volledige app- of releasekwalificatie.

CI-toetsscherf 1 op bc9aa45df vond oude workspace-markeringen op de native
DS-schermen Partnerstudio en Redactie. Beide laden bewust geen legacyruntime;
alleen de achtergebleven `data-rtg-layout` is verwijderd. De bestaande
Heritage-controle is eerst rood gereproduceerd. Daarna slagen 19 contract- en
Magnaat-schermproeven plus 5 werktools-schermproeven, zonder skips. Geen nieuwe
runtime, normuitzondering of vervanging van domeinbediening.

### Backoffice-weekoverzicht: één doorloop per transactiesoort

Het diagnostische CPU-profiel 53036393353 op bc9aa45df bevat 14 profielen.
De backofficehandler blijft een gemeten leeslast. Zijn zeven dagbedragen en
zeven tellingen lazen iedere transactiedatum veertien keer. Een nieuwe proef
reproduceert dat met 4200 lezingen voor 300 orders. Nu groepeert elke bron in
één doorloop naar de zeven bestaande omzetdagen. Subtotalen per bron en hun
optelvolgorde blijven behouden; de kassaVandaag-waarde gebruikt dezelfde bak.
Alles blijft verzoeklokaal. De volgende aanvraag leest gewijzigde bedragen en
de actuele zaakzone; geen opslag-, autorisatie-, norm- of cachetermijnwijziging.

Alle 43 proeven in dashboard-dagen, tijdzone, omzetdag en leespad-schrijft-niet
slagen zonder skips, inclusief 05:00, beide DST-overgangen, ongeldige tijden,
numerieke tijden, Date-objecten en de vier omzetbronnen. Een diagnostische
vergelijking van 12000 proxyrijen geeft exact hetzelfde volledige antwoord:
drie rondes oud 23,00/24,26/23,08 ms, nieuw 7,57/7,88/7,43 ms per aanroep.
Dit is geen volledige performancekwalificatie. De remote oorspronkelijke
schuldpoort blijft open tot een nieuwe kandidaat haar werkelijk haalt.

De expliciete terugmutatie op e1df7475a herstelt de oude weekscans en wordt
op de bedoelde datumleesassertie gedood. Het volledige dashboardbestand slaagt
ervoor en na exact herstel, zonder skips of timeouts. Bewijs en vergelijking:
`../bronnen/backoffice-week-een-doorloop/`.

### Foundation Home en Veilig en Vertrouwd: bestaande kringverdeling

Basis b66106f06. CI 53034353835 vond in toetsscherf 4 een ontbrekend
oordeel voor Foundation Home en Veilig en Vertrouwd. Beide lezen de kring;
de brede gezin-prefix verwijst naar verschillende endpoints. De voorzijde
toont dag, groei en gezin; de veiligheidshub toont status en hulp. Beide
verwijzen voor banden en deelrechten naar de bestaande eigenaar Mijn banden.
Dit gedeeltelijke overlapoordeel legt die bronverdeling vast. Geen scherm,
capability-eigenaar, toestemming of norm wordt gewijzigd. Het bestaande
oordeel over locatie delen en stoppen in Veilig thuis blijft gelden.
De verse schermmeting en beide bestaande schermcontracten controleren dit
werkpakket; volledige kandidaatkwalificatie blijft afzonderlijk nodig.

### Routedossier: dossierbewijs aan de geladen eigenaar binden

Basis 4f5308718. CI 53034353835, toetsscherf 2, vond dat de API-voltooiproef
één van drie routes raakte. De twee nieuwe routes komen uit de gedeelde
DS-assistent: /api/fluister en /api/supplier/ai. Routedossier zelf gebruikt
alleen /api/office/routedossier in routedossier-voorzijde.js. Het bestaande
appcontract wijst nu die daadwerkelijk geladen module aan, zoals andere
begrensde schermcontracten al doen. De meter en de minimale overlapregel
blijven intact; dit kent geen bewijs toe aan de assistent of het hele scherm.
Contractproeven, de bestaande volledige API-voltooiproef en de bestaande
Routedossier-browserproef controleren deze koppeling en de dossierbediening.

Dezelfde volledige contractcontrole vond daarna één tweede verouderde
bronverwijzing: de Salon-likehandeling woont inmiddels in app-main-57.js,
terwijl het contract alleen de reacties in app-main-58.js aanwees. Beide
werkelijk geladen bundeldelen staan nu in het contract. De bestaande
Salon-voltooiproef blijft de werkelijke like- en reactiehandelingen toetsen.

### Browsergroep 3: actuele panelen en geldige bronfixtures

Basis 7269cab6c. CI 53034353835 vond vier browserfouten. Drie zijn lokaal
reproduceerbaar. Backoffice bouwde het paneelmenu voor de asynchroon geladen
lidmaatschappen; nu wordt de lijst bij openen uit actuele koppen opgebouwd.
De bestaande volledige Backoffice-proef slaagt inclusief alle panelen,
thema's, toetsenbord, tafelopslag en de twee toegangs-/gesprekproeven.

De Commerce-retourproef gebruikte een verzonnen ordernummer. Zij maakt nu
een echte retailaankoop voor een betaald testlid in de eigen wegwerpdatabase,
kiest die aankoop uit de retourbron en doorloopt de bestaande afhandeling.
De Foundation-proef volgt de huidige bestelrij en de toegankelijke statuszin
in plaats van verdwenen CSS-selectoren. Beide volledige browserproeven
slagen zonder skips; autorisatie en retourgrenzen blijven ongewijzigd.

De reisconceptproef slaagde lokaal al. Haar CI-timing wordt vastgelegd door
te wachten tot de bestaande broncontrole de reviewknop vrijgeeft, voordat
zij het actiemenu opent. De volledige proef slaagt daarna opnieuw, inclusief
antwoordverlies, broncontrole en twee verschillende werkstukken. Geen
timeoutverlenging, geen API-mock die uitvoering als geslaagd verzint.

### Horeca Service: uitgeschakelde iOS-laag niet laden

Basis 1b6198807. Browsergroep 1 van CI 53034353835 vond een DS-contractfout:
Horeca Service draagt bewust data-ios-uit maar laadde toch ios.js. Die module
stopt direct, zodat het scherm ten onrechte een actieve gebaren-owner leek
te declareren. De nutteloze scripttag is verwijderd; de bestaande opt-out
en DS-werkruimte blijven behouden. De Horeca-PDA behoudt zijn eigen actieve
iOS-DS-tak. De echte service-/PDA-browserproef en Horeca-schermproeven
controleren bronnen, toegang, thema's, Edge en het ontbreken van mutaties.

De voorbereiding op 601bd4de7 stopte voor de registertoetsen omdat SECURITYOS
nog de oude dossier-/Salon-bronpaden bevatte. De canonieke inventarisgenerator
is uitgevoerd: alleen deze bronverwijzingen en de inventarishash veranderen;
alle niet-uitgevoerde veiligheidskwalificaties blijven staan. Zestien
gerichte inventaris-, uitvoerings- en meetgrenstests slagen zonder skips.
De mislukte voorbereiding is bewaard bij kandidaat-601bd4de7.

### Widgetreisketen: PostgreSQL-processen en verloren writes

Basis e639aa026. De nieuwe vaste `widget-reis-workers.pg.test.js` gebruikt de
bestaande concept-, Reisboek- en aanvraag-eigenaren op een eigen PostgreSQL.
Twee vooraf gestarte processen worden tegelijk vrijgegeven: precies één
reisvoorbereiding en één aanvraag ontstaan. Een vreemd account kan de
voorbereiding niet gebruiken. Na SIGKILL direct na een bevestigde concept-,
aanvraag- of verwijdercommit leest een nieuw proces dezelfde bronstand.
Herhalen maakt niets dubbel; verwijderen van de voorbereiding annuleert de
bestaande aanvraag niet. Een echte PostgreSQL-trigger weigert writes:
503 bevestigt geen reis/ontvangst of aanvraag, en herhaling na herstel slaagt.

De proef is opgenomen in beide bestaande PostgreSQL-testlijsten, zonder
Redis-afhankelijkheid. De eerste verkennende fixture gebruikte een ongeldige
zestiencijferige bron-id; deze is gecorrigeerd naar de acht hextekens van de
bestaande Reisboek-eigenaar. De definitieve proef slaagt zonder skips.
Een gerichte mutatie verwijdert uitsluitend het bewaren van de conceptontvangst:
de proef zakt dan op twee nieuwe werkstukken en slaagt weer na bronherstel.
Logs en bronhash staan bij bronnen/widget-postgres-vaste-proef.

Dit sluit de gemeten domeinprocesgrens, niet P2 als geheel. HTTP-montage,
apparaatwisseling, aanbodwijziging, capaciteit, leveranciersacceptatie,
betaling en de gezamenlijke releasekwalificatie worden hiermee niet bewezen.
De prestatiemeting op e639aa026 blijft bewijs voor uitsluitend die kandidaat.

### Werkvormen: capabilityvraag zonder presentatiebouw

Basis f12f1fdfb. De performancepoort op e639aa026 is BLOCKED: verzoek-p99
haalt 144 ms, maar event-loop-p99 is 68,8 ms bij norm 61, doorvoer 445/s bij
norm 491 en geheugenhelling 4 MB/min bij norm 0. Het artefact en vijf interne
hashes zijn gecontroleerd. De voorbereiding op f12f1fdfb strandde afzonderlijk
op een achterlopende EXPERIENCEWERKT-inventaris: 888 van 889 registertests
slaagden, zonder skips; nieuwe-routecontrole en build zijn niet uitgevoerd.

De eerder gemeten werkvormberekening maakt voor een interne capabilityvraag
niet langer negen presentatiekaarten met labels en appnamen. Dezelfde
VORMEN-bronregels bepalen de selectie; type, extra vormen en bronrelaties
worden bij iedere vraag opnieuw gelezen. Geen capabilitycache of nieuwe
bevoegdheid. De openbare werkvormenpresentatie blijft behouden.

Negentien gerichte tests slagen zonder skips, inclusief 1536 combinaties
tegen de openbare projectie, intrekking, gewijzigde huisrelaties en
ongewijzigde HTTP-werkvorm-/voorstelroutes. De nieuwe kostenbewaking was eerst
rood: 18 onnodige label-/appnaamlezingen; na herstel zijn het er nul. Een
kleine synthetische vergelijking daalt van 71–77 naar 32–37 ms per 10.000
vragen. Dit is diagnose, geen nieuwe volledige performancekwalificatie.

De aparte geheugendiagnose vond een beperking van de bestaande fase-F-mix:
GET /api/notifications en POST /api/boekingen/mijn geven 404, en een
ongetekend POST /api/pay/overzicht geeft terecht 403. De vier overige
leespaden slagen. Die mix is expliciet behouden voor de diagnose, niet als
volledige leesdekking gepresenteerd. Auditregels blijven bewaard; de
geheugenoorzaak en alle oorspronkelijke prestatiegrenzen blijven open.

### Auditprojectie: dode cacheverwijzingen opruimen

De geheugendiagnose vond 3583 dode WeakRefs na het lezen van 4096 auditrijen.
Gesloten pagina's ruimen deze cacheboekhouding nu op zodra de rij verzameld
is. Paginabytes, auditretentie, rijnummers en oude snapshots blijven behouden.
De opruimer houdt ook de verwijzingskaart zelf alleen zwak vast. Een late
callback controleert of zijn verwijzing nog actueel is voordat hij verwijdert.

De nieuwe echte-GC-proef faalde eerst op de 3583 achterblijvende verwijzingen.
Na herstel slagen 360 gerichte audit- en snapshottests zonder skips. De
uitgebreide controle op een late callback en de bestaande modulelaadbewaking
slagen vervolgens in 47 tests zonder skips. Deze aantallen overlappen.
Vastgehouden objecten behouden hun identiteit en alle 4096 rijwaarden blijven
bytegelijk. Dit is herstel van cacheboekhouding, geen bewijs dat de volledige
geheugenhelling of de overige prestatiegrenzen nu slagen.

Beide gerichte bronmutaties zijn formeel onderschept: zonder opruiming blijft
de dode verwijzing staan; zonder actualiteitscontrole wist een late callback
de nieuwere verwijzing. Baseline en herstelde bron slagen beide. De gelijke
4096-rijendiagnose telt na herstel 513 levende en nul dode verwijzingen,
met dezelfde vastgehouden rij. Bewijs: bronnen/audit-rijcache.

De vervolgmeter leest alleen collectielengtes, geen rijwaarden of heapsnapshots.
Na vier korte belastingsblokken is heapUsed 171090416, 158709280, 160095616
en 160268952 bytes. Deze diagnose heeft de eerder genoemde beperkte routemix;
zij bewijst geen vlak geheugen en is niet rechtstreeks vergelijkbaar met de
vorige, ingrijpendere meetmethode. De volledige performancepoort blijft open.

### Vervolg op dee1e824c: gemeten resultaat en rijcache

NORM, alle twintig lokale voorbereidingscontroles, nieuwe-routecontrole en
productiebuild slagen op dee1e824c. De externe ronde 53055524570 geeft p99
144 ms, doorvoer 523/s, event-loop-p99 63,7 ms en geheugenhelling 0 MB/min.
Nul onverwachte 5xx, alle goede verhalen slagen en 5042 eindpunten zijn bereikt.
De poort blijft BLOCKED: 63,7 is hoger dan 61 ms en de gemeten machine is
4k/16g/linux/sqlite tegenover de norm 4k/17g/linux/sqlite. Beide runs hebben
dezelfde Ubuntu-imageversie; hun kalibraties zijn 10,4 en 12,4 ms. De hogere
doorvoer is daarom geen bewezen codewinst tegenover de eerdere machine.
Download en interne bewijshashes zijn gecontroleerd. De afzonderlijke
CPU-profielronde 53057293598 is uitsluitend diagnose, geen kwalificatie.

De mutatietracker zoekt een bekende rij nu eenmaal in zijn bestaande WeakMap
op. Die kaart bevat uitsluitend levende proxyobjecten; een ontbrekende waarde
blijft de bestaande aanmaakroute nemen. Prototype-/descriptorcontroles,
collectie-eigenaars, mutatiegeneraties en opslagbevestiging blijven behouden.
De nieuwe kostenproef zag eerst 200 cachevragen bij 100 rijlezingen en ziet er
nu 100. Identiteit, nieuwe rijvervanging en mutatieregistratie worden ook
getoetst. Alle 83 gerichte tracker-, SQLite-save- en audit-snapshottests slagen
zonder skips. Een kleine tijdmeting op de gedeelde ontwikkelmachine wisselde
sterk en bewijst geen snelheidswinst; alleen de werkvermindering is vastgesteld.
De volledige performancepoort blijft open.

### Bronregels zonder tijdelijke uitleg bij capabilityvragen

Het CPU-profiel van dee1e824c wees ook op bronlijstbouw onder capsVan.
Werkvormselectie en openbare uitleg delen nu dezelfde vaste bronregels.
Selectie rekent alle voorwaarden in dezelfde volgorde uit, zonder bronlijsten
te maken of vroeg te stoppen. De openbare uitleg blijft verse bronlijsten
geven; intrekking en gewijzigde bronrelaties worden opnieuw gelezen.
Een gouden matrix van 1536 combinaties behoudt vormen, capabilities en
profielversies exact (SHA-256 39402016d3affb4113ddba86aa6dc4400b3ddea6bc1c176b0aec15d1d8e9d7d3).
Alle 23 gerichte werkvormtests slagen zonder skips, inclusief bronlabels en
latere getterfouten na een eerdere treffer. De eerdere volledige poging liep
vast op ENOSPC; de herkansing slaagde toen weer schijfruimte beschikbaar was.
De eerste foutinjectiefixture schond een Proxy-invariant en is gecorrigeerd;
pas de volgende rode baseline wees de bedoelde negen bronlijstlezingen aan.
Zes kleine tijdmetingen waren gunstig, maar blijven diagnose op een gedeelde
machine en bewijzen geen volledige prestatiewinst. De CPU-profielronde had
geen geldige interne kwalificatiehashes wegens wijzigingen buiten de benoemde
meetuitvoer en wordt alleen als diagnose bewaard. De releasepoort blijft open.

Beide gerichte bronmutaties worden onderschept: opnieuw bronlijsten bouwen
en na de eerste treffer stoppen. Elke proef slaagt voor en na herstel en
faalt uitsluitend bij de bedoelde fout. Bewijs: bronnen/werkvormen-bronregels.

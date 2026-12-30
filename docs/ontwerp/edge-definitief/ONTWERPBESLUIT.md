# RTG Edge — definitief ontwerp

Vastgelegd op 30 december 2026 na expliciete goedkeuring door de gebruiker: “Wauw, perfect. Definitief maken”. Dit document legt de goedgekeurde visuele richting vast. De tekeningen zijn ontwerpbeelden met voorbeeldgegevens; deze vastlegging is geen implementatie of release.

## Goedgekeurde beelden

- [Desktop](edge-desktop.png): leidend voor de geopende desktopwerkruimte.
- [Mobiel: Rahul en contacten](edge-mobiel-gesprekken.png): leidend voor de geopende mobiele werkruimte.
- [Gesloten toestand](edge-gesloten-referentie.png): uitsluitend de linker telefoon is de referentie voor de gesloten Edge. De rechter telefoon is achterhaald: in de geopende toestand verdwijnen de lippen.

## Vastgelegde ontwerpafspraken

1. De Edge is standaard dicht. De geschilderde bordeauxrode lippen zijn de herkenbare ingang.
2. Een tik of klik opent de Edge. Uitgeklapt verdwijnen de lippen en krijgt de gespreksbediening hun ruimte. Inklappen brengt de lippen terug.
3. Meldingen verschijnen compact bij de Edge onderaan, niet als banner bovenaan. Een melding opent niet automatisch de volledige werkruimte.
4. Desktop toont widgets en het gesprek naast elkaar binnen één werkruimte. De huidige pagina blijft zichtbaar op de achtergrond.
5. Mobiel toont widgets boven het gesprek. Bij tekstinvoer krijgt het gesprek voorrang in de beschikbare schermruimte; de invoerbalk blijft bereikbaar boven het toetsenbord.
6. De gebruiker kan typen of spreken met Rahul en wisselen naar eigen contacten. De actieve gesprekspartner moet altijd duidelijk zichtbaar zijn. Contactgesprekken en assistentgesprekken blijven afzonderlijke gesprekken.
7. De gespreksbediening biedt tekstinvoer, spraak, bijlagen en verzenden. Contactgesprekken hebben passende bel- en videobelbediening waar de bestaande mogelijkheden dat ondersteunen.
8. Widgets tonen bruikbare informatie en directe acties. De tekening toont voorbeeldwidgets; het is geen beperking tot uitsluitend agenda, weer, notities, reisboek en verblijf.
9. De vormtaal bestaat uit ruime afgeronde vlakken, zachte transparantie, bordeaux, warm ivoor en gerookt antraciet. Serif voor hoofdaccenten, heldere sans-serif voor bediening en informatie. Verf blijft een herkenbaar, beheerst merkaccent.

## Uitwerking bij implementatie

De bestaande Edge-functies en brongebonden acties blijven het uitgangspunt. Beschikbaarheid van gegevens, spraak, bellen, video en widgets moet worden gecontroleerd; voorbeeldgegevens, bevestigingen en berichtstatussen uit de tekeningen mogen geen fictieve productstatus worden. De exacte inhoud, browseradresbalk en persoonsgegevens in de tekeningen zijn geen productspecificatie.

Toetsenbordgedrag, focus, contrast, beperkte beweging, laden, lege toestanden, fouten en behoud van conceptberichten moeten in het werkende prototype worden uitgewerkt en gecontroleerd. De goedgekeurde compositie en interactieafspraken hierboven vormen daarbij de basis.

## Herkomst

De beelden zijn gegenereerd met de ingebouwde beeldgenerator op basis van de door de gebruiker aangeleverde widgetstijl en RTG-merkbeelden. De laatste desktopopdracht vertaalde het goedgekeurde mobiele gespreksscherm naar widgets links en gesprekken rechts, met dezelfde materialen en zonder lippen in de geopende Edge.

## Aanvulling: vier standen en VELOCITY

Later goedgekeurd: gesloten lippen, horizontale balk, zijpaneel en volledige
werkruimte. De oorspronkelijke vier gelijke wereldvlakken zijn later vervangen door het werkblad hieronder. De
linkernavigatie is per wereld aanpasbaar. De publieke wereldkleuren blijven leidend.

De eerste implementatie bewaart indelingen via de bestaande accountvoorkeuren en
behoudt het gesprek bij standwissels. Apps laden uitsluitend op verzoek binnen Edge. Apart openen blijft optioneel.
Bestaande apps zonder lifecycleadapter behouden hun document bij wisselen, maar
zijn nog niet gekwalificeerd voor pauzeren en geheugenbeheer. Op mobiel toont de
volledige werkruimte één wereld tegelijk, met een wereldwisselaar en vaste knoppen
voor Werelden, Widgets en Rahul/contacten. De harde aansluit- en kwalificatiegrenzen staan in
[VELOCITY-EDGE](../../../VELOCITY-EDGE.md). De ruwe eerste schermopbouw is verfijnd
met lichtere wereldkoppen, compacte contextkeuze en rustigere navigatie.

## Laatste visuele referentie — licht atelier

De laatst aangeleverde afbeelding vervangt de eerdere donkerbordeaux omgeving als
visuele richting: licht ivoor rondom en in de wereldvlakken, subtiele eenkleurige
penseelaccenten in de koppen, bordeaux voor widgets en gesprekken. Het bestaande
Edge-component leest deze afwerking uit `edgewerk/atelier.css`; alle kleuren blijven
centrale tokens. De wereldaccenten binnen Edge zijn groen (Living), bordeaux
(Travel), nachtblauw (Work) en goud (Foundation). Dit wijzigt niet het publieke
websitepalet. De bestaande horizon wordt als decoratief masker in de koppen gebruikt;
het naamlogo en de gesloten lippen blijven ongewijzigd.

Op mobiel blijft één wereld tegelijk zichtbaar, met een wereldwisselaar en vaste
knoppen voor Werelden, Widgets en Rahul/contacten. Apps kunnen binnen Edge openen;
apart openen is een aanvullende keuze. Voorbeeldafspraken, reserveringen, voortgang
en contactnamen uit de afbeelding zijn geen productgegevens en worden niet gekopieerd.


## Leidend vervolg: het gezamenlijke werkblad

De eigenaar verwierp de vier gelijke schermvakken en koos een rustige gezamenlijke
werkruimte. De opdracht is om de nieuwe tekening met echte codefunctionaliteit te
bouwen. De tekening met de zomerplanning is een concept, geen bron van productdata.

Volledig open begint op desktop bij **Mijn werkblad**: bestaande live widgets in een
ruim centraal vlak, werelddeuren en zoeken in de catalogus links, één Rahul-/contactowner
rechts. De gebruiker kiest één wereld of expliciet twee werelden naast elkaar. Drie
verdelingen (50/50, 65/35 en 75/25) en de wereldkeuze worden accountgebonden bewaard.
De widget- en wereldnavigatie blijven aanpasbaar. Op mobiel blijft één wereld zichtbaar;
Widgets en Rahul/contacten houden een vaste ingang. De vier Edge-standen blijven bestaan.

Widgetacties openen bestaande apps in het centrale vlak. Een nieuwe takenlijst gebruikt
de bestaande Notities-editor. Afvinken gebruikt de bestaande Action Broker en
`/api/notities/vink`; geen tweede bewaarweg. Terug naar het werkblad ververst de
gekozen widgets via hun bestaande bron. De statische appcatalogus wordt door widgets
en wereldnavigatie gezamenlijk geladen. Inactieve appdocumenten worden niet opnieuw
opgebouwd bij wisselen. De lifecyclebeperkingen van legacyapps blijven gelden.

**Activiteit** toont uitsluitend taakwijzigingen die in deze Edge-sessie zijn
uitgevoerd, met werkelijk resultaat: bezig, opgeslagen of mislukt. Het is geen
platformbreed auditjournaal of autonome opdrachtenlijst. Geen verzonnen lopende
werkzaamheden, boekingen, gezinsgegevens, projectnamen of voortgang. De contextkeuze
benoemt expliciet dat alleen gekozen appnamen en de toelichting worden gedeeld;
appinhoud wordt niet automatisch gelezen. De bestaande Rahul Command-owner houdt
zijn eigen uitvoering en goedkeuring, waar die owner op het hostscherm aanwezig is.

Nog niet gebouwd: de conceptuele gezamenlijke tijdlijn uit vier domeinen, benoemde
projectwerkruimtes met eigen dossiers en automatische afhankelijkheden tussen
boekingen, gezinsagenda, werk en leren. Deze functies als actief tonen zou de echte
codefunctionaliteit overschatten. De nieuwe vorm ondersteunt het vervolg, maar
lokale browserproeven vormen geen platformbrede vrijgave.

De browserproef `test/edge-werkblad.e2e.js` maakt een geïsoleerd testaccount aan en
controleert live taakmutatie, netwerkfout zonder vals succes, centrale appopening,
tweevlaksindeling, conceptbehoud, mobiele wissels, accountvoorkeuren, zoeken,
expliciete context en accountwisseling. Schermbeelden in `design-review/gebouwd`
zijn echte browseropnamen met testgegevens, geen klantdossiers.


### Automatisch waar gewone code volstaat

Aanvullende voorkeur van de eigenaar: zo min mogelijk AI gebruiken als gewone code
voldoende is. Openen, zoeken, widgets lezen/verversen, taakmutaties, indelingen en
werkstatus gebruiken geen model. De browserproef bewaakt dat deze handelingen geen
`/api/fluister`, concept- of supplier-AI-aanroep starten. Rahul blijft expliciet
beschikbaar voor een verzonden vraag; de bestaande backend bepaalt of regels,
een lokaal model of een andere toegestane route nodig zijn. Volledig open komt
niet vanzelf in beeld. Meldingen mogen compact bij de gesloten Edge verschijnen.


## Leidend vervolg: fotografisch en kleurrijk

De nieuwste eigenaarsreferentie brengt fotografie terug achter de geopende Edge.
`edgewerk/cinema.css` gebruikt de bestaande lokale wereldbeelden; de actieve wereld
bepaalt de sfeer. Het werkblad gebruikt de wereld van de onderliggende pagina.
Warm gerookt glas draagt de bediening, ivoor draagt leesinhoud en bordeaux accentueert
Agenda. Het reisboek heeft een decoratieve foto, zonder bestemming, weer, boeking of
bevestiging te verzinnen. De vier standen en de mobiele wissels blijven intact.
Transparantiebeperking en verhoogd contrast krijgen solide paneelachtergronden.

De echte browserbeelden hieronder bevatten uitsluitend geïsoleerde testgegevens:
- [Werkend desktopwerkblad](edge-werkblad-gebouwd.png)
- [Werkend mobiel contactgesprek](edge-gesprek-gebouwd.png)

Deze beelden zijn implementatievoorbeelden, geen platformbrede productiekwalificatie.

## Leidend: verfijnd atelier in drie thema's — 30 december 2026

De eigenaar koos [de drie uitvoeringen](atelier-drie-themas.png) expliciet:
“Ik wil het zo”. Dit vervangt de fotografische werkruimte als visuele richting.
Licht, donker en bordeaux delen dezelfde indeling en bediening. De bestaande
kleurkeuze is bereikbaar in de Edge-kop en blijft lokaal bewaard.

De schilderkunst is een compact, veelkleurig accent in de kop. Functionele tekst
staat op egale vlakken. Het centrale werkblad toont een rustig register met de
echte widgetinhoud; de lege ingangen uit het ontwerpbeeld vervangen geen levende
agenda, taken of documenten. Wereldnavigatie staat links en Rahul/contacten rechts.
Mobiel behoudt de bestaande bereikbare wissels en toont de kunst bij de widgets.
De gesloten lippen, domeineigenaren en bevoegdheden blijven behouden.

De implementatie gebruikt de bestaande penseelhorizon en centrale thematokens.
De referentie is een ontwerpbeeld, geen screenshot of bewijs van live gegevens.
Browsercontroles moeten de drie paletten, leesbaarheid, conceptbehoud en de
bestaande widget-/gespreksketens afzonderlijk bewijzen.


### Lokale verificatie van het atelier

De browserproef `test/edge-atelier-themas.e2e.js` controleert alle drie thema's
op 1440 en 390 pixels, gemeten tekst-/actiecontrast op het gesprek, behoud van
een concept bij themawissels, lokale voorkeur na herladen en de schermgrenzen
in RTL. De beelden gebruiken een afzonderlijk testaccount met een werkelijk
opgeslagen afspraak en takenlijst. Dit zijn testgegevens, geen klantgegevens.
De bestaande werkblad-, vierstanden-, widget-, communicatie- en mobiele
browserproeven blijven afzonderlijk nodig voor de functionele verbindingen.
Dit is geen volledige toegankelijkheids- of productiekwalificatie.


## Modulair werkblad en informatiedichtheid — 30 december 2026

Aanvullend eigenaarsbesluit: compactere modulaire widgets, verfijnde velden,
natuurlijk geïntegreerde kunst, onderscheid tussen interactieve/actieve/inactieve
onderdelen en een dichtheidskeuze. De Edge biedt Ruim, Gebalanceerd (standaard)
en Compact. De keuze blijft per browser bewaard, los van het kleurthema.

Het rooster past het aantal kolommen aan de beschikbare ruimte aan. Een vergrote
widget beslaat de volle roosterbreedte; de overige widgets houden hun eigen
inhoud en eigenaar. Mobiel blijft één kolom houden, met aangepaste tussenruimte.
Dichtheid verbergt geen gegevens en verkleint geen klikdoelen. Widgetbediening
blijft minstens 44px. De vrije penseelhorizon wordt volledig getoond zonder de
rechthoekige uitsnede. Selecties, focus, hover en uitgeschakelde bediening krijgen
onderscheid; actieve navigatie heeft naast kleur ook een onderstreping.

`test/edge-dichtheid.e2e.js` meet de kolommen, overloop, klikdoelen, vergroten,
widgetselectie, invoerbehoud, lokale voorkeur en RTL op desktop en mobiel, met
opgeslagen testgegevens. De kleurthema- en functionele ketenproeven blijven gelden.

## Leidende verfijning — werkpanelen en rustige bediening

De gebruiker keurde daarna [deze verfijnde referentie](atelier-verfijnd-referentie.png)
goed met “Maak het precies zo”. Deze vervangt de eerdere gelijkkleurige widgets
als compositie: twee comfortabele kolommen, lichte agenda/notities, donkere of
themagebonden ondersteunende panelen, een compact optiemenu per widget, één
werkruimtebewaaractie in de kop en een compacte werkbladkeuze. Dichtheid verandert
ruimte en zo nodig het kolomaantal, maar compact dwingt niet meer drie kolommen af.

Rahul krijgt een rustige introductie met een werkende contextknop. De tekst noemt
wat de huidige eigenaar kan delen: appnamen en toelichting. De referentie bevat
voorbeeldgegevens; geen reis, bestand of autonome voorbereiding wordt verzonnen.
Licht en donker volgen dezelfde compositie als bordeaux.

Het [migratieplan](SCHERMMIGRATIE.md) en de [route-inventaris](SCHERMMIGRATIE.csv)
leggen de vervolgstappen voor alle normale schermen vast, met toetsbare grenzen.

[Browserbeeld van de uitvoering](atelier-uitvoering-bordeaux.png): 1600 × 1000,
bordeaux/compact, met opgeslagen agenda- en notitiegegevens van een testaccount.
Reisboek en Bestanden tonen hun echte beschikbaarheids-/leegtoestand. Dit is een
uitvoeringsbeeld, geen overgenomen mockup; het illustreert ook de inhoudelijke
afwijkingen van de referentie.

## Mobiele verfijningsronde — permanente navigatie

Op verzoek van de gebruiker blijven Werelden, Widgets en Rahul & contacten
permanent bereikbaar onderaan. Elke ingang heeft een lijnicoon én een tekstlabel.
De hoofdheader bevat alleen inklappen, RTG Edge en het menu met drie puntjes.
Schermstand, kleurthema, informatiedichtheid en indeling bewaren staan in dat menu;
de eerder beschreven bewaaractie in de kop verhuist hiermee naar het menu.

Compact herschikt de agenda: datum bovenaan, het tijdstip dominant, afspraakgegevens
ernaast, weekkeuze en openen op één rij. Op mobiel worden panelen niet opgerekt om
de hoogte van een andere widget te volgen. De Edge-widgets gebruiken hier een
expliciet centraal 8px-hoektoken; gewone schermpanelen houden hun bestaande norm.
Champagneaccenten blijven subtiel en tekstlabels dragen de betekenis.

De browserproef bewaakt de compacte header, aantoonbaar lagere agendahoogte,
blijvend bereikbare ondernavigatie bij kleinere schermhoogte, menu/Escape/focus en
de bestaande echte widget- en gespreksacties. Dit is een mobiele compositie, geen
verkleining van het desktoprooster.

[Mobiele uitvoering](atelier-uitvoering-mobiel.png): 390 × 900, bordeaux/compact,
met echte testaccountgegevens. De instellingen staan gesloten in het menu, alle
drie onderste ingangen blijven zichtbaar en agenda/notities behouden hun bronacties.

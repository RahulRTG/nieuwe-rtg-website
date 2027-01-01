# Integratiecontrole van Edge en bestaande gebruikersstromen

31 december 2026. Vervolg op de platformafbouw. Deze controle geeft geen toestemming voor livegang.

## Hersteld

De native DS-Edge sluit nu aan op de bestaande gespreksbediening. Microfoon, camera en ophangen bedienen de oorspronkelijke media-eigenaar. Verkleinen bewaart het gesprek; de ingang toont een bereikbare terugkeerknop. Meekijktekst en bediening gebruiken DS-kleuren en blijven leesbaar op een lichte grond. De test bewaakt bovendien dat het berichtconcept en het ingebedde document blijven bestaan. Er wordt geen echte contactpersoon gebeld.

De browsercontroles gebruiken de gesloten lippeningang en de huidige werkruimte. Zij eisen geen zichtbare oude navigatiebalk meer. De reisaanvraagtoets controleert herstel via het actuele uitvoeringsprotocol en verifieert dat geen tweede aanvraag ontstaat. Pay krijgt zijn testsessie vóór het eerste paginabezoek; alle bestaande saldo-, verzilver- en eenmaligheidsasserties blijven behouden.

De route-audit meet de daadwerkelijke DS-root. Twee bewust neutrale hulppagina’s behouden hun eigen nooduitgang zonder RTG-merk; hun bereikbaarheid wordt expliciet gemeten. Een leeg dossiersjabloon wordt als sjabloon gecontroleerd. Afbeeldingen buiten het venster met uitgesteld laden worden niet als reeds zichtbare foto behandeld; dit bewijst hun latere scrolltoestand niet.

## Uitkomsten en grenzen

- 312 routecontroles op 390 px en 312 op 1440 px: nul fouten. Dit zijn begin- en Edge-toestanden, geen volledige taakdekking achter iedere rol.
- 18 gerichte Chromium- en ownerproeven geslaagd: Pay, bewaren van berichtinvoer, iframe, microfoon, camera, verkleinen, terugkeren en ophangen.
- 35 Edge- en gespreksproeven geslaagd vóór de laatste verfijning van gesprekskleuren. De gespreksproeven zijn daarna onderdeel van de 18 hierboven.
- De WebKit-kernronde bevat 48 geslaagde en 2 mislukte proeven. De twee Pay-proeven blijven een open blokkerende controle; een geslaagde Chromium-proef vervangt deze niet.
- 78 statische projectcontroles en de productiebuild geslaagd. De build is geen productieacceptatie.
- 27 taalproeven geslaagd; de volledige 114-talenvrijgave blijft onwaar.
- De financiële herkomsttoets faalt op 183 niet-volgbare vormen bij een grens van 182. Het bestaande opgeslagen register bevatte al 183; deze schermronde wijzigt de grens en financiële broncode niet. 17 overige proeven in dat bestand slagen.

De exacte lokale bewijsbestanden en hashes staan in `INTEGRATIE-CONTROLES.json`. Remote CI op de uiteindelijke commit, volledige rollen en gebruikersreizen, native toestelacceptatie, performance en staging blijven open. De 912 vervallen APPWERKT-bewijzen blijven een releasebeperking. Geen merge of deployment.


## Platformgedrag: eigenaar, uitkomst en sessie — 31 december 2026

Notities & Taken sluit als eerste echte app aan op de beheerde Edge-lifecycle.
Het bevestigde bord kan worden ontladen; concepten en onbevestigde handelingen blijven
in hun document. De gedeelde widgets, Action Broker en bestaande auditowner onderscheiden
bevestiging, afwijzing, annulering en onbekende uitkomst. Native aanvragen en gedeelde
rechtenlezingen blijven aan hun startsessie gebonden. Taakbediening bewaart focus;
verversing onderbreekt actieve bediening niet. De implementatiegrenzen staan in
[PLATFORM-SAMENWERKING.md](../PLATFORM-SAMENWERKING.md).

- Gerichte eindronde: **76/76 geslaagd**, geen skips, over 17 testbestanden voor Edge,
  Notities, widgets, brokergedrag, sessies, rechten en compositie.
- De echte Notities-lifecycle afzonderlijk in **WebKit: 8/8 geslaagd**, inclusief twintig
  ontlaad-/hervatcycli. Dit meet geen heap- of batterijbudget en vervangt Safari/Pay niet.
- Taalbewijs: **27/27 geslaagd**; volledige 114-talenvrijgave blijft onwaar.
- Alle **78 statische projectcontroles** en de productiebuild geslaagd; bronbundels,
  bouwstempels en gekoppelde websitebeelden bijgewerkt.
- De aanvullende brede ronde bevat **84 geslaagde en 8 mislukte proeven van 92**. De acht
  bevinden zich in `workspace-travel-request.e2e.js`, `workspace-travel-recovery.e2e.js`
  en `world-desktop.e2e.js`. Diezelfde drie bestanden zijn in een geïsoleerde checkout
  van de ongewijzigde basis `fd38836c87946bdcc4a9fa850514e6c8c4bcee42` gedraaid:
  **8/16 geslaagd en dezelfde 8 mislukt**. Ze blijven open; ze zijn niet geschrapt,
  overgeslagen of door andere verwachtingen vervangen.
- Een extra parallelle Notities-ronde had één scrollstabiliteitstime-out in de gebaarproef.
  De geïsoleerde herhaling slaagde 2/2; de gerichte eindronde hierboven slaagde daarna
  volledig met dezelfde bron. Dit incident blijft deel van de meetgeschiedenis.

De nieuwe regressies draaien mee in de bestaande Edge VELOCITY-workflow. De overige
appowners en de twaalf platformdoelen zijn niet volledig afgebouwd. Remote CI,
menselijke taakacceptatie, de bestaande integratieproblemen en releasekwalificatie
blijven afzonderlijke voorwaarden; er is niets gemerged of uitgerold.

## Platformuitrol en besluit levende widgets

De widgetcatalogus volgt nu voor alle 313 ingangen de bestaande capability,
canonieke eigenaar en rol uit `SCHERMEIGENAAR.json`. Eén verplichte norm omvat
brondata, domeinacties, werkcontinuïteit, toegang, gekozen Rahul-context,
achtergrondkosten, adaptieve presentatie en kandidaatbewijs. Een ontbrekende
eigenaar blokkeert generatie. Het catalogusniveau blijft L0: metadata is geen
kwalificatie. Zie `PLATFORM-SAMENWERKING.md` voor verplichtingen en uitrolvolgorde.

De gedeelde live-presentatie behoudt gegevens met een zichtbare verouderdstatus
bij tijdelijke leesuitval; 401/403 wist de inhoud. Actieve bediening en verborgen
widgets stellen achtergrondlezingen uit. Online/herzichtbaarheid hervat via de
bestaande eigenaar; afbouw verwijdert de toegevoegde listeners.

RTMail is de negentiende bronpreview, via het bestaande eigen postvak en maximaal
drie berichten. De preview verandert geen leesstatus en verstuurt niets. Mail en
gesprekken blijven voor meldingen bij hun bestaande gebeurtenisbron. Er zijn
nog 294 ingangen zonder bronpreview; ook de 19 previews voldoen nog niet als
geheel aan de volledige levende-widgetnorm.

Getoetst op de gewijzigde bronnen:

- 45 gedeelde widget-, eigenaar-, bron-, sessie-, herstel- en aandachtproeven:
  alle geslaagd, geen overgeslagen tests.
- 5 browserproeven in Chromium en dezelfde 5 in WebKit: echte Notities-data
  op LivingOS/TravelOS/WorkOS, tijdelijke uitval, intrekking en RTMail-preview
  zonder leesmutatie, met opening van de oorspronkelijke app.
- De Foundation-profielnaam blijft zichtbaar in de gedeelde desktopheader.
  De bestaande identiteit-/werkblad-/meldingenproeven slaagden 5/5.
- EAP HTTP-proeven inclusief eigen uitkomst ophalen, ander lid geweigerd en
  geen herhaalde domeinmutatie bij reconciliatie: 14/14 geslaagd.

De remote preflight op de vorige commit liet daarnaast bestaande blokkades
zien: 183 financiële vormen boven een norm van 182, zeven ontbrekende routes
in het opgeslagen dekkingsbewijs en achterlopende Experience-/stillezing-
registers. De lokale routejournalen van deze gerichte proeven vervangen geen
volledige actuele platformmeting. Geen norm is verruimd en geen aanroepbewijs is
verzonnen. Bestaande brede scenariofouten, volledige eigenaar-aansluitingen,
mensen-/toestelproeven en vrijgave op één kandidaat blijven open.

Na de laatste bronwijziging zijn ook de productiebuild, 78 statische controles,
27 taalproeven en 17 Experience-registerproeven geslaagd. De controle blijft
lokaal: geen kwalificatie van de volledige release. De 313 ingangen verwijzen
naar 293 capability-eigenaren; hergebruik wordt per eigenaar georganiseerd.
De catalogus groeit gecomprimeerd van 20.695 naar 24.737 bytes door de expliciete
eigenaarkoppelingen en het gedeelde contract; dit is bestandsgrootte, geen
meting van render-, netwerk- of batterijprestaties.

Op de schone codecommit `e1453f47e` is het bestaande STILLEZING-register opnieuw
gegenereerd; de zeven eigen meterproeven slagen. Hiermee zijn de verplaatste
bronadressen hersteld zonder de meter of norm te versoepelen. Het actuele
Experience-register is eveneens opnieuw afgeleid en getoetst. De financiële
en platformbrede routedekkingsblokkades worden hiermee niet opgelost.


## Bronuitbreiding en volwassenheidsmeting

De catalogus bevat nu 34 bronpreviews en 279 ingangen zonder bronpreview.
Vijftien expliciete domeinprojecties gebruiken de bestaande gegevenspoorten,
met maximaal drie zichtbare items. De server blijft eigenaar van rechten en
gegevens; een preview voert geen domeinmutatie uit.

De bestaande Experience-bewijslaag registreert voor alle 313 ingangen zeven
bewijsverplichtingen: brongegevens, rechten, directe handelingen, onvoltooid
werk, herstel, Rahul-context en resourceverbruik. De releasekwalificatie blijft
geblokkeerd zolang deze volledige norm niet bewezen is. Huidige uitkomst:
0 volledig gekwalificeerd; 2.191 afzonderlijke verplichtingen. De getypeerde
zevenpuntscenario's per domein moeten nog worden aangesloten en uitgevoerd.
Dat wordt niet vervangen door de volgende lokale tests:

- 196 gerichte widget- en bewijsprotocoltests geslaagd, inclusief echte API's
  voor de vijftien bronprojecties, accountscheiding en bestaande bewijsbinding.
- 139 gerichte tests inclusief Experience-registerintegratie slaagden in de
  eerdere ronde van deze wijziging; dit overlapt de 196 en wordt niet opgeteld.
- Eén nieuwe mobiele Edge-proef in Chromium en dezelfde proef in WebKit
  geslaagd: opgeslagen eigen tekst, onderhoudsgegevens, geweigerde toegang,
  geen HTML-injectie en geen bronmutatie door bekijken.

Deze tests bewijzen geen volledige visuele acceptatie, resourcebudgetten of
productierijpheid. De eerder beschreven releaseblokkades blijven open.

Op de uiteindelijke bronnen zijn ook de productiebuild, 78 statische
huiscontroles, 27 taalproeven en 17 Experience-registertests geslaagd.
Websitebeelden en de afgeleide registers zijn via hun bestaande generators
vernieuwd. Dit blijft lokale validatie; volledige taal- en releasekwalificatie
blijven onvolledig.


## Vervolgronde: 51 aanvullende bronpreviews

De actuele aansluiting telt 85 van 313 ingangen; 228 blijven zonder
bronpreview. Dit is voortgang op de oorspronkelijke 279, geen afronding ervan.
De volledige zevenledige kwalificatie blijft op nul.

De uitbreiding omvat ledenbronnen (onder meer boeken, nieuws, verblijf,
ondernemingen en eigen lijsten), gezinsbronnen (onder meer klusjes, doelen,
leren en zakgeld), twaalf zaakbronnen en vijf kantoorbronnen. De identiteiten
blijven gescheiden. Foundation Edge gebruikt nu dezelfde gezinsleesdienst
zonder afhankelijkheid van een desktophost. Zakgeld heeft een zuiver
leesoverzicht dat geen weekgeld boekt. Tests meten bronvormen, toegangsweigering,
sessiewisseling en echte mobiele weergave; ze vervangen niet de ontbrekende
acties, werkcontinuiteit, Rahul-context en volledige resourcekwalificatie.

Gerichte verificatie van deze vervolgronde: 161 contract- en domeinproeven
geslaagd; twee mobiele scenario's in Chromium en dezelfde twee in WebKit
gehaald. De Foundation-proef voltooit de echte onboarding van een testgezin
en gebruikt vervolgens uitsluitend het profieltoken. De zakelijke proef
leest een daadwerkelijk opgeslagen HACCP-meetpunt. De zeven bewijsvelden
worden hierdoor niet automatisch groen geschreven.

Productiebuild, 78 statische controles, 27 taalproeven en 17
Experience-registerproeven slagen op deze vervolgronde. Het handelsregister is
via `commerce:vast` vernieuwd voor het nieuwe leesoverzicht. APPWERKT meldt
nog 912 verlopen bewijzen; deze beperkte nameting vervangt die niet. Geen
productievrijgave, merge of deployment.


## Vervolgronde op de 228: zestien aanvullende bronpreviews

101 van 313 ingangen hebben nu een bronpreview; 212 missen die nog.
Elf ledeningangen en vijf zaakingangen zijn toegevoegd. De bestaande
runtime blijft verantwoordelijk voor identiteit, herstel en achtergrondwerk.
Onvolledige bronverzamelingen en onbevestigde bewijzen worden expliciet
weergegeven. De redactieleespoort vertaalt haar bestaande 409-weigering naar
intrekking, zodat oude inhoud niet als stale data bewaard blijft.

160 gerichte bron-, herstel- en volwassenheidsproeven en twee aanvullende
redactie-/statusproeven slagen. Die laatste lezen een echt opgeslagen concept
van BODE en weigeren de niet-bevoegde KIKUNOI-sessie. Dit zijn bron- en
contractproeven, geen volledige kwalificatie van de zeven eigenschappen.

De mobiele bronproef slaagt in Chromium en WebKit, inclusief zichtbare
onvolledigheid en onbevestigde bewijsstatus. Veertien aanvullende proeven
voor acties, focus, gezins- en kantooridentiteit, mail en sessiecontinuiteit
slagen eveneens. De productiebuild, 27 taalproeven en 17 Experience-tests
slagen; websitebeelden zijn via de bestaande generator vernieuwd.
De volledige taal- en productiekwalificatie blijft open.

Alle 78 statische huiscontroles slagen. APPWERKT blijft 912 verlopen
bewijzen melden; de gerichte widgetproeven vervangen die platformmeting niet.


## Vervolgronde op de 212: zeven werk- en lijstbronnen

108 bronpreviews; 205 resterende ingangen; nul volledig gekwalificeerde
widgets. De bronnen zijn Wie betaalt wat, Media, Lab-fonds, Payroll, RTG ONE,
Project Room en Decision Room. De kantoorwidgets houden het expliciete
RTG-huis en de kantooridentiteit; de keuze voor RTF wordt niet afgeleid uit
een andere sessie of stilzwijgend overgenomen.

De fondspreview maakt geen startlocaties aan en haalt geen gekoppelde
onderzoeksstaat op. Payroll gebruikt de bestaande zuivere leesfunctie.
Proeven vergelijken de opgeslagen toestand voor en na lezen, controleren
accounts en gegevenshuizen en bewaken dat een besluit blijft wachten.
Alleen lijstmetadata komt in Media: geen audio, video of inhoud wordt opgehaald.

215 gerichte bron-, herstel-, kwalificatie-, fonds- en Payroll-proeven slagen.
Daaronder vallen een koud fonds en een koude loonrunopslag die na het lezen
nog steeds leeg zijn, een gevuld fonds dat niet verandert, en de weigering
om voor een preview een gekoppeld onderzoek op te halen. De mobiele proef
slaagt in Chromium en WebKit, met eigen medialijst en benoemde RTG-scope.
Dit is geen volledige kwalificatie van alle zeven eigenschappen.

Bij de resterende bronnen zijn concrete leesgrenzen vastgesteld:
`/api/bedrijf/mijn` kan in de ontwikkelstand een eigenaarswerkruimte aanmaken;
`/api/onderwijs/mijn` legt via `paspoort()` een ontbrekend leerpaspoort aan.
Deze ingangen zijn niet als achtergrondpreview aangesloten. De bestaande
eigenaren moeten daar eerst een expliciet leespad zonder die bijwerkingen
bieden. De fonds- en Payroll-wijzigingen van deze ronde zijn geen algemene
vrijstelling voor andere leesroutes.

De productiebuild, 78 statische controles, 27 taalproeven en 17
Experience-registertests slagen. COMMERCE en OBJECTMODEL zijn met de
bestaande generators vernieuwd. APPWERKT blijft 912 verlopen bewijzen melden;
volledige productiekwalificatie blijft open. Geen merge of deployment.


## Vervolgronde op de 205: leesgedrag en gedeeld transport

Zestien aanvullende bronpreviews brengen de stand op 124 van 313. Er blijven
189 ingangen zonder bronpreview; nul widgets zijn volledig gekwalificeerd op
de zeven eigenschappen. Dit rondt de opdracht om alle 205 af te bouwen niet af.

Aangesloten: WerkOS, RTG School, leerpaspoort, toetsplanner, babyboek,
gezinsbanden, gezinsvrienden, platformregister, routedekking, routedossier,
Podium, Dispatch, zakelijk vervoer, App Store-kantoor, Backoffice en uitgeverij.
Het routedossier benoemt dat de compacte uitsnede over ACL-bewijs gaat;
aangeraakte routes worden niet gepresenteerd als integraal bewezen gedrag.

De bestaande eigenaren hebben nu afgebakende lezingen zonder dossier-,
werksessie-, album-, App Store- of vervoersopslag aan te maken. De toetsplanner
verbergt oude toetsen tijdens lezen; opruimen gebeurt pas bij het toevoegen
van een toets. Babyboek en Podium leveren uitsluitend metadata: geen foto-
linkondertekening, streamstart, chatophaling of opruiming van kijkers. De
voertuigpreview vraagt geen personeelslijst of inzetbeoordeling op. De
vriendenpreview leest uitsluitend eigen actieve codenamen, zonder privéberichten
of het ophalen en aanmaken van contactcodes voor kindprofielen.

Identieke leesvragen delen binnen dezelfde bevoegdheid, bron en parameters
hetzelfde lopende verzoek en dezelfde korte cache. Verschillende agendaweken
blijven gescheiden. Profielwisseling breekt oud transport af; een afgebroken
antwoord uit de oude context wordt als sessieverlies behandeld. Een geslaagde
taakwijziging maakt de gedeelde notitiecache ongeldig. Dit is bewijs over
verzoekaantallen en levensduur, geen meting van batterijgebruik of CPU-budget.

De nog ontbrekende ingangen worden niet met een willekeurige API of een
verkleinde volledige app als voltooid geboekt. Een deel heeft aanvullende
context nodig (zoals een zetel, les, spel of bronobject); lokale hulpmiddelen
hebben een eigen interactieve widget nodig. Directe handelingen, werkbehoud,
Rahul-context en volledige resourcekwalificatie blijven per eigenaar te bewijzen.

Validatie van deze vervolgronde: 325/325 in de gecombineerde widget- en
eigenaarselectie; na de laatste vriendenwijziging 30/30 sociale en gezinsproeven.
De twee mobiele widgetscenario’s slagen zowel in Chromium als WebKit. De
Experience-registerproeven slagen 17/17; de taalbewijsproeven 27/27. Dit zijn
lokale uitsnedeproeven, geen platformbrede productie- of releasekwalificatie.
De bronmeetregisters zijn opnieuw opgebouwd met de bestaande generatoren;
HANDLERWACHT behoudt het invoerspoor en zijn beperktere structurele betekenis.


### Vervolgronde: persoonlijke bronnen

Wallet, RTG Pay, Métier en Balans zijn aangesloten. Actuele stand: 128 van 313
bronpreviews; 185 ontbreken nog; 0 volledig gekwalificeerd op zeven eisen.
Wallet geeft maximaal vier kaartmetadataregels terug, zonder toegangscodes,
kaartidentiteiten of muntsaldi. Métier combineert bestaande bewezen rollen
met expliciet zelf opgegeven ervaring; een aangeleverde bevestigingsvlag kan
het verschil niet vervalsen. Geen naamvrijgave, aanbevelingen of inzagelog
worden voor deze preview gelezen of aangemaakt. Balans gebruikt uitsluitend
de eigen agenda voor het komende weekbeeld; het zorgdossier en betaalpatroon
worden niet opgehaald. RTG Pay hergebruikt de bestaande saldo-presentatie,
standaard afgeschermd tot de gebruiker het zichtbaar maakt.

De bestaande eigenaarsroutes behouden hun toegangscontrole. Afwezigheid van
een opslagregel wordt leeg weergegeven; een ongeldige aanwezige leesvorm
wordt niet als een leeg of succesvol overzicht gepresenteerd. Deze stap
voegt bronpreviews toe; zij kwalificeert geen betaalhandeling, naamvrijgave
of platformbrede productie-uitrol.


De mobiele controle vond daarnaast twee gedeelde lifecycleproblemen. De
widgetkiezer vervangt zijn native keuzevelden niet meer tijdens een wijziging;
focus en de bestaande widgetweergavestatus blijven behouden. Een bevestiging
van een eerdere opslagronde mag een inmiddels gewijzigde indeling niet als
opgeslagen tonen. De automatische bezitsbewijsroute gebruikt uitsluitend een
bestaande toestelsleutel; alleen expliciete toestelbinding maakt een sleutel.
De server blijft dezelfde bewijs- en toegangsregels afdwingen. Een netwerkfout
na ondertekenen leidt niet langer tot een tweede POST vanuit de bewijswrapper.
IndexedDB-verbindingen worden na het lees- of schrijfantwoord gesloten.

Validatie: 277/277 gerichte widget- en eigenaartests en 6/6 mobiele Edge-
regressieproeven in Chromium. Het nieuwe persoonlijke scenario slaagt na het
herstel ook in WebKit, inclusief toetsenbordselectie en saldo tonen/verbergen.
De aanvankelijke WebKit-timeout is onderzocht en niet als geslaagde proef geboekt.

De afzonderlijke toestelbinding-/bezitsbewijsselectie slaagt 40/40. De
Experience-registerproeven slagen 17/17 en taalbewijs 27/27. Dit verandert
de open releasekwalificatie niet; alle zeven volwassenheidseisen blijven
per ingang afzonderlijk te bewijzen.


### Vervolgronde op de 185: kluismappen, onderhoud, werkopdrachten en zaakoverzichten

Tien bronpreviews toegevoegd: Memo, Scanner, Woningdossier, Wonen, Theater,
Commerce, OVControl, OVdienst, OVroutes en Sportclub. De stand is 138 van 313;
175 ontbreken nog. Volledige kwalificatie op de zeven eigenschappen blijft
per ingang afzonderlijk vereist: de teller volledig gekwalificeerd blijft 0.

De kluisprojectie leest uitsluitend de bestaande eigen appmap en maximaal
vier metadataregels, zonder bytes, delen, andere kluizen of automatische
prullenbakverwijdering. De drie mapkeuzes hebben afzonderlijke cache-identiteiten.
Wonen toont expliciet open woningonderhoud; Home Kit-demoapparaten worden
hiervoor niet aangemaakt. Theater gebruikt de bestaande werkplekkoppeling,
behoudt de ledenpoort en toont ontbrekende videos eerlijk. De verklaring
van een medewerker wordt niet als gemeten kijkgedrag gepresenteerd.
Retouren berekenen de bestaande vervalregel zonder een statusovergang,
betaalhandeling of opruimactie uit te voeren. OV toont de eigen opgeslagen
lijnen; Sportclub uitsluitend teammetadata, zonder trainers of spelers.
De bestaande genrepoorten blijven gelden, inclusief het wissen van oude
widgetinhoud bij een zakelijke 409 die dit broncontract als intrekking duidt.

Contextlabels werken nu ook voor persoonlijke widgets. Kluisdatums worden
met de bestaande taalcontext leesbaar weergegeven. Alle kaarten gebruiken
de gedeelde widgetruntime en het bestaande designsysteem; geen nieuwe
opslaglaag, notificatieroute of bevoegdheid toegevoegd.


## Vervolgronde: persoonlijke gewoonten en rust

Life en Rust krijgen een begrensde bronpreview. De stand is 140 van 313,
met 173 ontbrekende bronpreviews en 0 volledig gekwalificeerde widgets.
Life toont uitsluitend maximaal vier eigen, niet gestopte gewoonten en of
ze vandaag zijn gedaan. Redenen, daghistorie en prestatiereeksen blijven
buiten de preview. De context benoemt expliciet dit onderdeel van Life.
Rust toont de huidige stand en eindtijd. Een verlopen stand wordt in de
preview als uit weergegeven zonder de opgeslagen stand te wijzigen.
Persoonlijke notities gaan niet mee. Bestaande volledige applezingen en
mutaties behouden hun eigen contract; widgets kunnen geen eigenaar of
mutatie via invoer kiezen. Ongeldige bronvormen worden niet als leeg getoond.
Beide gebruiken de bestaande sessie, widgetruntime en DS-presentatie.
Directe domeinhandelingen en de overige kwalificatie-eisen zijn hiermee
niet als voltooid geregistreerd.

Validatie: 303 gerichte widget- en eigenaartests, 17 Experience-registertests
en 27 taaltests slagen. De mobiele proef met acht persoonlijke bronwidgets
slaagt in Chromium en WebKit. Dit is bewijs voor deze uitbreiding, geen
platformbrede productie- of visuele kwalificatie.


## Doorlopende aansluiting van achttien bronnen

De stand is nu **158/313 bronpreviews, 155 ontbrekend en 0 volledig
gekwalificeerd**. Aangesloten: Thuiswacht, Vitale check-in, Connect, Home,
Klankwerk, Handel, Gevoel, Geld & Later, Geven, Buurtruil, Klimaatfonds,
Navigatie, Marketing, Boardroom, Clips, Browser, Bank en Gereedschap.

De nieuwe lezingen gebruiken de bestaande eigenaar en sessiepoort. Ze maken
geen lege broncollecties, demoapparaten, akkoord of transacties aan. Ze
versturen geen alarm, voeren geen scene uit en publiceren geen inhoud.
Beschadigde opslag wordt niet als een succesvol leeg overzicht weergegeven.

- Wachten en timers tonen opgeslagen instellingen met de grens dat een
  verstreken tijd geen bezorgde melding bewijst.
- Connect toont feiten uit het eigen leerdossier, geen beoordeling. Home toont
  uitsluitend opgeslagen scenes. Klankwerk en Clips tonen eigen metadata,
  zonder media, noten, posters of beschikbaarheidsclaim voor toestelbestanden.
- Handel hergebruikt de koper-, gunnings- en genrepoort. Marketing behoudt de
  managerpoort en laat conceptteksten, ontvangers en uitvoeringsdiensten weg.
- Gevoel vraagt opnieuw toestemming en weigert met 403 na intrekking. Alleen
  het eigen gevoel van vandaag wordt opgehaald; geen notitie of historie.
  Geld & Later leest de bestaande spaardoelen zonder zakgeld te boeken.
- Geven en Buurtruil lezen de eigen plannen en aanbiedingen. Klimaatfonds
  toont actieve duurzaamheidsprojecten uit open steden; geen gifttoezegging.
- Navigatie toont gekozen kaartgebieden, ook verdwenen keuzes, zonder een
  serverpakket te verwarren met een kaartdownload op het toestel.
- Boardroom toont opgeslagen eigen functievoorkeuren met bestaande
  platform- en werkgeversbeperkingen. Bank toont rekeningmetadata zonder
  saldo, IBAN of stilzwijgende instemming; een gesloten bank blijft benoemd.
- Browser leest alleen gepubliceerde RTG-sites, zonder bezoektellers bij te
  werken. Gereedschap leest eigen timers en ingeschakelde wekkers.

De Edge-kiezer gebruikt nu het broncontract voor de scheiding tussen
leden- en gezinswidgets, niet de wereldnaam. Een ledenbron in Foundation is
daardoor vanuit de ledenwerkruimte bereikbaar; een gezinswerkruimte krijgt
er geen ledenrechten bij. De bestaande lifecycle, focusbescherming,
verversing en sessiegebonden cache gelden ook voor deze bronnen.

Dit is een uitbreiding van de leesprojecties. Directe domeinhandelingen,
volledige werkcontinuiteit, gecontroleerde Rahul-context en gemeten
resourcebudgetten blijven afzonderlijke bewijseisen. Geen aantallen omzetten
in een claim dat alle widgets of alle zeven eigenschappen zijn afgebouwd.


Validatie van deze aansluiting: 385 widget- en eigenaartests geslaagd in de
brede gerichte ronde; na toevoeging van Bank en Gereedschap slagen 198
bron-, route-, herstel-, kwalificatie- en klokproeven en afzonderlijk 32
bank-/routeproeven. Deze overlappende rondes worden niet bij elkaar opgeteld.
De eindronde bevat 36 geslaagde proeven voor de twee mobiele gebruikersstromen,
het Experience-register en de Marketingroutes; beide mobiele stromen slagen
ook in WebKit. De ledenstroom controleert twintig widgets, de gezinsstroom
controleert de eigen rechten en het gesloten gevoelsdagboek. Geen skips.
De productiebuild en 27 taalproeven slagen; de volledige 114-talenvrijgave
blijft onwaar.


## Doorlopende aansluiting van communicatie, partijen en eigen werk

De daaropvolgende zestien aansluitingen brengen het register op **174/313
bronpreviews, 139 ontbrekend, 0 volledig gekwalificeerd**. Samen met de vorige
achttien zijn in deze doorlopende ronde 34 van de 173 ontbrekende bronnen
gebouwd. Dit voltooit de gevraagde uitrol nog niet.

Aangesloten: Meet, Service bellen, Oog, Chauffeur, Spelen, Arena, Societeit,
de Foundation-Magnaatingang, Ik, Kwesties, Genootschap, Concern, Mijn neigingen,
zakelijke RTMail, Foundation Marktplaats en Foundation Winkel.

- Meet toont eigen en expliciet geadresseerde kamers zonder opruiming, toetreding
  of verbinding te starten. Service bellen toont eigen gespreksmetadata en
  berekent verlopen rinkeltijd zonder een gesprek te beeindigen.
- Oog beperkt zich tot de namen van aangeleerde spullen van de eigen zaak.
  Chauffeur toont lopende ritmetadata van de vervoerder en benoemt die scope;
  dit is geen claim dat iedere rit persoonlijk aan deze chauffeur is toegewezen.
- De vier spelpreviews delen dezelfde bron, bewaartermijn en sessiepoort.
  Ze geven geen spelbord, medespelers of codes door en accepteren geen uitnodiging.
  Arena, Societeit en Magnaat behouden vaste filters en de gezinsidentiteit.
- Ik toont alleen gekozen aanspreekvoorkeuren. Kwesties behoudt eigenaars- en
  volgersrechten zonder leesstatus bij te werken. Genootschap toont uitsluitend
  eigen lidmaatschappen, zonder ledenlijsten of uitnodigingen te openen.
- Concern leest eigen entiteiten met dezelfde geldigheidsdatums als de bron.
  De domeingevel blijft de toegang; een naam bevestigt geen registratie of
  tekenbevoegdheid. Mijn neigingen behoudt grond en weigering en toont afgeleide
  voorkeuren niet als vastgestelde feiten. Verversen ruimt niets op.
- Zakelijke RTMail toont alleen onderwerp, datum en leesstatus. De bestaande
  managerpoort bepaalt de zichtbaarheid van leidingpost, ook voor oude post die
  nog in het gedeelde vak staat. Lezen migreert of markeert niets en stuurt geen
  tweede Edge-melding naast de bestaande aandachtbron.
- Marktplaats bindt advertenties aan gezinscode EN profiel EN partijsoort.
  Winkel toont eigen bestelstatussen zonder aankoop, gift of betaling te starten.

De nieuwe lezingen gebruiken het bestaande widgetcontract voor pauzeren,
herstel, verouderde gegevens en sessiewisseling. Beschadigde bronvormen falen
zichtbaar. Een bronpreview blijft onderscheiden van bewezen directe acties,
werkcontinuiteit, Rahul-context en resourcebudgetten.

Validatie: 376 gerichte tests slagen, inclusief bestaande spel-, democratie-,
mail-, neiging-, concern- en genootschapfuncties. Drie mobiele stromen slagen in
Chromium en dezelfde drie in WebKit, zonder skips: 29 persoonlijke widgets,
9 gezinswidgets en de zaakgebonden operatorwidgets. Vier aanvullende
leidingpostproeven slagen; de preview houdt medewerker- en managerrechten
ook over de echte HTTP-route uit elkaar. Overlappende rondes zijn niet opgeteld.

De productiebuild, 78 statische platformcontroles en 27 taalproeven slagen.
De eindronde van het Experience-register en de echte leidingpostdeur slaagt
met 21 proeven. De 912 verlopen APPWERKT-bewijzen blijven open, net als de
volledige 114-talenvrijgave en de platformbrede productiekwalificatie.


## Vervolg op de 139 ontbrekende bronpreviews

Elf aanvullende bronpreviews: Mijn gegevens, Werkplek, Residence, Krant,
Mijn Stad, Foundation-start, Campus, Reisuitnodiging, Service, Leverancier en
Personeel. Daarmee zijn 185 van 313 ingangen aangesloten; 128 ontbreken.
De volledige kwalificatie blijft nul: deze lezingen bewijzen geen directe
handeling, werkoverdracht of alle zeven eigenschappen op een releasekandidaat.

- Werkplek leest bestaande toegangsrechten zonder bezetting of bedrijfsmetingen
  op te halen. Intrekking werkt bij de volgende bronlezing door.
- Residence toont alleen de eigen bewaarde suite; lezen maakt geen penthouse,
  aanwezigheid of kamerbezoek aan.
- De gegevenskaart toont aantallen per uitkomst, inclusief onbekend. Het
  inzagejournaal wordt in de preview bewust niet gepeild; dat staat zichtbaar
  bij de telling. De bestaande toestel- en commerciële voorkeurlezingen
  initialiseren hun opslag niet meer.
- Mijn Stad toont eigen zaakstatus zonder simulatie, geografische initialisatie,
  melders, meldingstekst of locatie. Krant toont alleen namen en onderschriften
  van gepubliceerde kranten, zonder artikelen te openen of leestellers te verhogen.
- Foundation-start en Campus lezen de eigen toegevoegde apps met de huidige
  doelgroep. Campus houdt daarnaast de bestaande servercontrole op een
  leerlingprofiel met bevestigde leeftijd.
- Reisuitnodigingen tonen eigen uitgegeven metadata zonder gastlink,
  migratie, activering of geldigheidsbelofte.
- Service houdt de kantoorpoort en zetel op naam. De wachtrij staat nu bij
  de bestaande bordenmodule; het werk aan een zaak blijft in de zaakroutes.
- Leverancier toont eigen verbonden werkgevers. Personeel leest alleen eigen
  klokmomenten bij de huidige werkgever, zonder plaatsgegevens, vertrouwenslijn,
  verlofredenen of loonberekening.

De nieuwe lezingen gebruiken het bestaande widgetruntime-, sessie-, herstel-
en resourcecontract. Geen tweede gegevensopslag of meldingssysteem toegevoegd.
De kopie voor kwesties noemt nu terecht zowel ingebrachte als gevolgde kwesties.

Bewijsbestanden van deze ronde staan lokaal in `.review/widget-vervolg139/`.
De brede bronregressie slaagt met 307 proeven; de aanvullende werk-, zetel- en
operatorronde met 28. De mobiele persoonlijke, gezins- en operatorstromen slagen
in Chromium en WebKit. Dit zijn deels overlappende rondes, geen optelbare totaalclaim.
Productie- en platformkwalificatie blijven afzonderlijke open poorten.

De afsluitende widget-, rechten-, herstel- en Experience-ronde slaagt met
208 proeven. De zuivere stadslezing heeft daarnaast 29 geslaagde regressies.
De nieuwe bestandsprojectie krijgt haar bestaande bron nu van de
bestanden-eigenaar, zodat zij niet zelf een ruwe collectie opent; de bestaande
document-fitnesscontrole meldt daarna geen overtredingen en de zeven
bestands-/browserproeven slagen. Ook de productiebuild, 78 statische controles
en 27 taalproeven slagen. De lokale kwalificatieworkflow volgt nu tevens het
bestaande Experience-contract waarvan de bouw afhankelijk is.

De zeven ontbrekende aanroepen in het vorige routebewijs zijn werkelijk
beproefd met de bestaande EAP- en uitvoeringsproeven (32 proeven geslaagd,
inclusief de lokale releaseketen). De officiële routegenerator weigert terecht
het bewijs te vernieuwen: de beschikbare lokale journalen bevatten niet alle
5.711 routes. DEKKING.json is daarom niet aangepast. De volledige actuele
routemeting blijft open; geslaagde gerichte proeven sluiten die poort niet.

De eerdere CI-registerfouten zijn opnieuw gemeten op commit `0ed9dd6ae` met
de bestaande generators voor CAPABILITEIT, DOORBELASTING, GROEPVORM,
IDEMIDENTITEIT, MAGNAATLAB, NAMENSVORM en PLAATSVORM. Geen modellen of normen
zijn geschrapt: de compacte schrijfwijze van twee generators verklaart hun
grote tekstuele diff; GROEPVORM meet nog steeds 150 ruime en 42 smalle vormen,
PLAATSVORM 59 ruime en 18 smalle vormen. DOORBELASTING meet 182 niet-volgbare
vormen bij grens 182; die resterende schuld is niet opgelost door hermeting.

De gezamenlijke registercontrole slaagt nu voor 644 van 646 proeven. Alleen
de twee routedekkingsproeven blijven rood op dezelfde zeven ontbrekende
waarnemingen in DEKKING.json. De aparte geïsoleerde rondes slagen met 9 en 8
proeven. HANDLERWACHT en STILLEZING zijn na de broncommit op een schone
codeboom vernieuwd. Dit is geen groene preflight of releasegoedkeuring.

## Widgetaansluitingen: vervolg op de 128 resterende ingangen

De catalogus bevat nu **188 compacte bronpreviews en 125 native werkvlakken**.
Er zijn **0 ingangen zonder aansluitroute**. Dat vervangt niet de noemer van
volwassenheid: **0 van 313 ingangen zijn volledig gekwalificeerd** onder alle
zeven kandidaatgebonden bewijseisen. Een native werkvlak is geen nieuwe
bronpreview en geen bewijs dat een domein al alle beloofde functies heeft.

Foundation Mail, Rijksloket en Foundation Clubswerk hebben een echte, begrensde
leesprojectie via hun bestaande profiel-, zaak- of kantoorpoort. Foundation
Mail wijzigt geen gelezen-status; Rijksloket leest alleen bestaande installaties
van de actor; Clubswerk laat contactgegevens en programma-inhoud weg.

Voor de andere 125 ingangen opent de widget de oorspronkelijke app **binnen
het widgetvlak**. Dezelfde native host wordt door de bestaande Edge-wereldvlakken
gebruikt. Er is geen tweede gegevensopslag, contextservice of mutatie-API.
De eigenaarpagina verzorgt haar eigen toegang, objectkeuze en handelingen.
Lokale, informatieve en contextgebonden apps worden niet tot fictieve
serveroverzichten omgebouwd. Appcel vraagt een expliciete app-link; openen
vanuit dezelfde eigenaarpagina behoudt de bestaande query en fragmentpositie.
Een opgegeven link mag niet naar een andere app of externe herkomst verwijzen.

- Documenten starten uitsluitend na gebruikersbediening. Per host zijn maximaal
  twee native documenten tegelijk geopend, op toestellen met weinig geheugen één.
- Vergroten houdt hetzelfde document. Een geopende native widget blokkeert
  destructief hertekenen door indelingswijzigingen of vertraagde voorkeurlezingen.
- Sluiten vraagt om expliciete bevestiging. Sessiewisselingen wissen de documenten.
- De host kopieert geen formulierinhoud of credentials naar Rahul. De bestaande
  contextkeuze blijft leidend; geen nieuwe automatische AI-contextvrijgave.
- Verborgen documenten worden niet als gepauzeerd geregistreerd. De limiet op
  documenten is geen bewijs voor CPU-, batterij- of geheugenbudgetten per app.
- Behoud in het huidige document is geen duurzame opslag, apparaatcontinuïteit
  of herstel na procesverlies. Die eigenschappen blijven bij de domeineigenaar
  en vereisen afzonderlijke bewijzen; alleen de bestaande Notities-adapter
  heeft expliciete lifecycle-acknowledgements.

De brede gerichte widgetronde slaagt met 403 proeven. De zeven native-contractproeven
controleren alle cataloguspaden, luie activatie, documentlimieten, geweigerd
sluiten, contextvalidatie en sessiewisseling. De mobiele eindronde slaagt met
zeven proeven voor native invoer, het bestaande werkblad en herstel op drie
werelden. Een aanvullende ingelogde proef vertaalt daadwerkelijk via de
bestaande dienst en bewaart de zin via de oorspronkelijke toestelopslag.
De native mobiele gebruikersstroom slaagt ook in WebKit. Dit zijn
lokale, deels overlappende rondes; geen volledige gebruikersacceptatie van alle
125 apps en geen productiekwalificatie. Logs: `.review/widget-128/`.

De afsluitende productiebuild (`424a576a`), alle 78 statische controles en
27 taalproeven slagen. De aanvullende ingelogde vertaal-/bewaarstroom slaagt
in Chromium en WebKit; de gecombineerde native-, Experience- en laadgraafronde
slaagt met 17 proeven zonder skips. HANDLERWACHT en STILLEZING zijn via hun bestaande
meters op broncommit `f0cce1f99` vernieuwd. De melding over 912 verlopen
APPWERKT-bewijzen en de overige releasegrenzen blijven ongewijzigd open.

## Zeven volwassenheidseisen — uitvoering en grenzen

De zeven eisen zijn aangescherpt tot 27 verplichte scenario's per catalogusingang
(8.451 scenario's bij 313 ingangen). Een totaalbewijs zonder de onderliggende
scenario's kan geen volledige eigenschap kwalificeren. De bestaande Experience-
beoordeling blijft eigenaar van kandidaatbinding en bewijscontrole. Het aantal
volledig gekwalificeerde widgets blijft **0/313** totdat echte uitvoeringsbewijzen
alle scenario's sluiten. De onderstaande lokale regressieproeven vervangen die
kandidaatgebonden kwalificatie niet.

| Eis | Uitgevoerd in deze ronde | Nog nodig voor volledige kwalificatie |
| --- | --- | --- |
| Actuele brongegevens | Gedeelde broncache heeft een TTL van 30 seconden, maximaal 32 records van 64 KiB; grotere antwoorden worden niet gecachet. Hervatten en verversen lopen via de eigenaar. | Actuele bronvergelijking, leeg/partieel/fout per oorspronkelijke eigenaar. |
| Correcte toegangsrechten | Alle 188 previews wissen direct bij sessiewissel, ook tijdens focus; late antwoorden tellen niet mee. Vertaler leest accountgebonden werk pas na `/api/auth/me` en gebruikt oude ongebonden geschiedenis niet. | Volledige rol-, tenant-, profiel- en intrekkingsmatrix per ingang. |
| Directe handelingen | Notities kan een onbekende taakstand expliciet bij de eigenaar inspecteren zonder de mutatie te herhalen. De uitkomst zegt `executed: false`; het is een bronwaarneming, geen verzonnen commitbevestiging. | Domeinspecifieke acties, afwijzingen en dubbele bediening per ingang. |
| Behoud van onvoltooid werk | Native documenten beschermen verlaten. Vertaler bewaart invoer, taalkeuze en zinnen onder de geverifieerde eigenaar; opslagfout of een gewijzigde bewaarversie weigert een checkpoint. | Andere native owners hebben veelal nog geen duurzaam conceptcheckpoint. Vertaler heeft lokale toestelopslag, geen synchronisatie tussen apparaten. |
| Herstel na onderbreking | Browserproeven onderbreken het antwoord na een echte Notities-mutatie en herstellen via een leesverzoek. Vertaler ontlaadt werkelijk en herstelt zijn eigen invoer. | Procesverlies, herautorisatie en onbekende transacties bij iedere andere eigenaar. |
| Gecontroleerde Rahul-context | Geen formulierinhoud, lokaal concept of credential wordt door de native host naar Rahul gekopieerd. Checkpoints bevatten uitsluitend een vaste ownerreferentie. Vier expliciete contextscenario's zijn verplicht. | Daadwerkelijk gekozen context, intrekking en uitvoeringsgrenzen per widget aantonen; geen claim dat afwezigheid van overdracht de hele eis sluit. |
| Begrensd resourceverbruik | Bronmodule: maximaal 4 actieve verzoeken en 32 wachtende; intrekking annuleert de wachtrij. Native documenten maximaal 2 (1 bij weinig geheugen). Vertaler gebruikt dezelfde Edge-lifecycleadapter als Notities en kan veilig worden ontladen. | Andere native owners bevestigen nog geen pauze. Per eigenaar gemeten geheugen/reactietijd via VELOCITY ontbreekt nog. |

Vertaler blijft eigenaar van zijn inhoud. Edge ontvangt slechts
`vertaler:werk:v1`. Bestaande ongebonden toestelgegevens worden niet automatisch
geïmporteerd omdat hun eigenaar niet vaststaat. Een gewijzigde lokale bewaarversie
wordt gedetecteerd; dit is geen database-transactie of synchronisatieprotocol.

Relevante proeven: `world-widget-resources`, `world-widget-recovery`,
`world-widget-actions`, `world-widget-owner`, `experience-widget-maturity`,
`edge-widget-recovery.e2e`, `edge-widget-owner.e2e`, `edge-notities.e2e` en
`vertaler.e2e`. Browserproeven gebruiken echte lokale accounts/eigenaarsroutes;
netwerkuitval en opslagfouten worden bewust geïnjecteerd. Volledige platform- en
productiekwalificatie blijft open. Geen productie-uitrol.

De bestaande Experience-executor heeft nu een gesloten producerbinding voor
`widget-vertaler-recovery`, uitgevoerd met
`node scripts/experience.js --prove --proof=widget-vertaler-recovery`.
Deze meet uitsluitend de vier werkbehoudscenario's en herstel na ontladen van
Vertaler, binnen de mobiele Chromium-testconfiguratie. De waarnemingen komen uit
de echte native widget met echte lokale accounts; opslagfouten worden geïnjecteerd.
Een tweede account krijgt wel dezelfde toestelopslag mee, maar geen toegang tot
het eerste concept. Alleen de executor kan procesreceipts uitgeven; import van
een rapportbestand levert geen nieuw uitvoeringsgezag op. De huidige
uitvoeringssnapshot staat in `artifacts/experience/report.json`; de statische
`EXPERIENCEWERKT.json` blijft zonder actieve receipts een ongekwalificeerde
inventaris. Geen overerving naar andere widgets, toestellen of eigenschapseisen.

### Vervolgronde: intrekking, annulering en release-invoer

Actieweigeringen (401/403) wissen nu de bronpreview direct, ook tijdens focus.
Een eerder leesantwoord kan de inhoud niet terugplaatsen. Een nog niet gestarte
actie vervalt bij sessiewissel; late taakcallbacks schrijven niet in een vervangen
surface. Dit gebruikt dezelfde live-widgethost en bestaande eigenaaracties.

Vertaler breekt het lopende vertaalverzoek af zodra nieuwe invoer het achterhaalt.
Een lopende spraakinvoer levert geen veilig Edge-checkpoint op. Bij verlaten
worden de debounce, het vertaalverzoek en spraakherkenning gestopt; terugkeer via
de browsercache hervat vanuit de eigen invoer. Dit is geen meting van batterij,
geheugen of de volledige resource-eis.

De CI op 60845a8aa liet ook ontbrekende containerinvoer zien. Het bestaande
Experience-contract gaat nu mee in het image en valt onder hetzelfde
release-inhoudsbewijs. De werkbladtoets kiest de nieuwe-taakactie expliciet;
na toevoeging van herstelbediening wees de oude brede locator naar taakinspectie.

De zeven ontbrekende routewaarnemingen in DEKKING blijven een afzonderlijke
releaseblokkade. Deze ronde verlaagt geen norm en kent geen extra volwassen
widgets toe op basis van alleen lokale regressietests.


### Foundation: profielgrens en eigen toestelwerk

De bestaande Foundation-sessielaag bindt toegangscontrole nu aan gezin, token en
profiel. Een oude serverreactie mag een nieuw profiel niet openen of afmelden.
Een gewijzigde identiteit vergrendelt de oude pagina; opnieuw openen voert de
controle voor de nieuwe eigenaar uit. Een tijdelijke storing houdt werk verborgen
zonder het te wissen. Een definitieve weigering meldt intrekking aan de eigenaar.

`Sessie.lokaalWerk` beheert uitsluitend het bestaande app- en profielgebonden
opslagvak. De eigenaar valideert het schema. Lezen vereist bevestigde toegang;
schrijven vereist dezelfde eigenaar, een ongewijzigde bewaarversie en succesvolle
teruglezing. Beschadigde inhoud, quota en conflicten leveren geen opgeslagen-status
op. De grens is 65.536 tekens per app en profiel. Dit is opslag op dit toestel,
geen serverback-up, atomaire synchronisatie tussen tabbladen of beveiliging tegen
iemand met toegang tot de browseropslag.

CV, Begroting en Presenteren gebruiken dit contract vanuit hun eigen code. De
bestaande Edge-lifecycleadapter ontvangt alleen hun vaste checkpointreferentie.
Presenteren pauzeert zijn oefenklok bij checkpoint/achtergrond en hervat nooit
ongevraagd. Bij opslagfalen weigert Edge het ontladen; de invoer blijft beschikbaar.
Profielwisseling of ingetrokken toegang wist zichtbare invoer en blokkeert export.

`test/edge-foundation-work.e2e.js` gebruikt echte Foundation-profielen en echte
native documenten. De gesloten Experience-producer `widget-foundation-recovery`
meet vijf scenario's per eigenaar: wisselen van weergave, duurzaam checkpoint,
opslagweigering, eigenaarisolatie en heropenen. Alleen een schone kandidaatmeting
via de bestaande executor kan deze vijftien waarnemingen kwalificeren. Dit sluit
niet de overige zes eigenschappen af en wordt niet naar andere apps geëxtrapoleerd.
De beschermde Foundation-schermen delen de sessieverbetering; alleen deze drie
nieuwe eigenaren zijn hier op het toestelwerkcontract aangesloten.

De remote preflight op `deb1cab94` wees daarnaast een ontbrekend workflowpad aan:
het image bevat de volledige Experience-contractmap, maar de lokale kwalificatie
werd alleen door wijziging van één bestand daarin gestart. Het bestaande padfilter
omvat nu de volledige map; `test/ketenlokaal.test.js` bewaakt dezelfde afhankelijkheid.
De routewaarnemingen en brede schermacceptatie blijven afzonderlijke open poorten.


### Gedeelde sessiecontinuiteit voor previews en native werkvlakken

Beide bestaande widgethosts toetsen nu de werkelijke sessie bij opslagmeldingen.
Een voorkeur met `session` in de naam of een melding zonder gewijzigde identiteit
mag geen open werk of bronpreview wissen. Echte identiteitswijzigingen blijven
leidend, inclusief wijzigingen die tijdens verblijf in de browsercache plaatsvonden.
Native werkvlakken toetsen ook vóór openen; previews toetsen vóór laden, uitvoeren
en het verwerken van antwoorden. Oude antwoorden kunnen daardoor geen vorige
identiteit terugplaatsen wanneer een opslagmelding is gemist.

De native host negeert late laadfouten van een vervangen iframe. De beheerde
lifecyclehost laat late open- of pauzeantwoorden na intrekking geen opgeslagen- of
actiefstatus meer terugzetten. Alle listeners worden via de bestaande destroy-route
opgeruimd. Dit voegt geen sessiedienst, opslaglaag of eigenaarrechten toe.

Catalogusproeven lopen over alle 313 native aansluitroutes en alle 188 bronpreviews;
zij bewijzen het gedeelde hostgedrag, niet alle zeven domeineisen per app. De echte
Vertaler- en Foundation-browserproeven controleren behoud en herstel in de
geïntegreerde omgeving. Definitieve productiekwalificatie blijft afzonderlijk.

De twee bestaande HTTP-suites `edge-eap-http` en `edge-uitvoering-http` zijn in
deze ronde opnieuw met de echte Rust-testmotor uitgevoerd: 14/14 geslaagd.
Hun eigen routejournaal bevat alle zeven routes die de remote preflight mist.
Dit is een gerichte waarneming; het historische volledige DEKKING-register is
hiermee niet stilzwijgend vervangen of als nieuwe volledige meting aangemerkt.


### Herstelstatus blijft bij de eigenaar van de handeling

De gedeelde bronmodule scheidt nu het afbreken van leesverzoeken van lopende ledenmutaties. Opslagmeldingen zonder identiteitswijziging behouden pending reads, cache en onbekende taakuitkomsten. Een gezinsprofielwisseling trekt oude gezinslezingen in, maar wist geen lopende of onzekere Notities-mutatie van hetzelfde lid. Alleen expliciete broninspectie kan de onbekende taakstand verzoenen; inspectie verstuurt geen schrijfverzoek. Een echte ledenwissel en opruimen breken de mutatietransporten af en weigeren late bevestigingen. Terugkeer uit de browsercache controleert dezelfde bestaande identiteitsgrenzen.

Dit is herstel binnen de levensduur van de bestaande module. Het bewijst geen duurzame bewaring van onbekende handelingen na volledig procesverlies. Er is geen nieuwe opslag, contextlaag of automatische herhaling toegevoegd.

Validatie: 423 gedeelde widget- en hersteltests geslaagd. De aangescherpte mobiele browserproef controleert op LivingOS, TravelOS en WorkOS dat een opslagmelding tussen een gecommitteerde handeling met verloren antwoord en broninspectie geen tweede mutatie veroorzaakt; de vijf browsertests slagen afzonderlijk in Chromium en WebKit. De volledige zeven-eisenkwalificatie blijft afzonderlijk open.

### Gedeelde schermcontracten na de DS-migratie

LivingOS en WorkOS registreren hun oorspronkelijke hoofdfoto nu bij de bestaande persoonlijke beeldenvoorziening. De gekozen foto en uitsnede komen daardoor terug na herladen; de uitsnede blijft binnen de foto en veroorzaakt geen horizontale overloop op mobiel. Foundation blijft dezelfde profielgebonden beeldenvoorziening gebruiken.

De actieve wereld bepaalt het accent via het bestaande palet, ook wanneer een andere wereld binnen Pass of een desktopvenster opent. De vaste route-identiteit verandert niet. De bestaande weergavevoorziening synchroniseert de browserrand met de werkelijk geschilderde achtergrond. Edge-panelen hebben een zichtbare, toetsenbordbereikbare sluitknop; de vaste Edge gebruikt één document-scrollcontract. Native widgetstijlen zijn begrensd tot hun DS-werkruimte. Iframes krijgen hun bron direct op het oorspronkelijke native element, vóór het aan configuratiehelpers wordt doorgegeven; de bestaande laadgraaf kan daardoor documentnavigatie bewijzen zonder uitzonderingen of lagere normen.

De brede browserproeven zijn aangepast aan de daadwerkelijk gemigreerde DS-bediening en bewaren hun controles op route, identiteit, persoonlijke beelden, offline herstel, mobiel bereik en echte geschilderde kleuren. 26 browserproeven slagen over Chromium en WebKit; daarnaast slagen 418 gedeelde widgettests, 47 gerichte owner-/DS-tests en de native eigenaar-browserproef. Deze aantallen zijn deelbereiken, geen volledige kwalificatie van alle apps of visuele goedkeuring voor lancering.

### Onbekende lokale bewaaruitkomsten en opnieuw geautoriseerd herstel

De bestaande Foundation-profielopslag bewaart nu de exacte nog onbevestigde lokale schrijfpoging. Bij de volgende eigenaarcontrole wordt eerst teruggelezen. Alleen overeenkomst met die eigen poging geeft alsnog een bewaarbewijs zonder tweede schrijf. Werk van een ander venster, onleesbare opslag, ingetrokken toegang en profielwisselingen blijven blokkeren. De inhoud blijft bij de oorspronkelijke app; Edge ontvangt uitsluitend het bestaande checkpointreceipt.

De bestaande Foundation-herstelproducer is versie 2 geworden. Acht echte browserscenario's per eigenaar (CV, Begroting en Presenteren) dekken werkbehoud en onderbrekingsherstel: vier bestaande werkbehoudproeven plus offline hervatten, herstart, verzoenen van een onbekende lokale bewaaruitkomst en hernieuwde autorisatie vóór herstel. De verbindingsproef schakelt de browser werkelijk offline. De opslagproef schrijft eenmaal en onderbreekt teruglezing. De autorisatieproef houdt de echte toegangspoort tegen en controleert dat het oude werk nog niet zichtbaar is. Oude versie-1-bewijzen voldoen niet aan het uitgebreidere contract. Dit bewijst lokale toestelopslag, geen cloudsync of apparaatoverschrijdend herstel.

De remote Edge-proef wees daarnaast op een focusregressie: de nieuwe sluitknop nam de initiële focus van de inhoud over. De bestaande inhoudsactie krijgt weer voorrang; de sluitknop blijft beschikbaar en vangt de focus op wanneer het paneel geen bedienbare inhoud heeft.

Validatie van deze vervolgronde: 34 gerichte opslag- en bewijscontracttests, de drie uitgebreide Foundation-browserproeven en alle 553 tests van de bestaande eerste Edge VELOCITY-workflowstap slagen. Die workflowstap bevat lifecycle, widgetbronnen, communicatie, sessiewissels en de verschillende Edge-presentaties. De overige releasepoorten en de volledige zeven-eisenkwalificatie blijven afzonderlijk.

### Automatische widgetkwalificatie en controle van de tests zelf

`npm run experience:widgets` selecteert alle widgetproducers uit de gevalideerde Experience-bindingen. Nieuwe producers sluiten daardoor automatisch aan. Iedere producer draait eenmaal, ook als hij meerdere eigenaren en scenario's bewijst. De originele procesreceipts blijven samen in dezelfde uitvoering en worden aan dezelfde schone kandidaat gekoppeld. Lege groepen, onbekende selecties, dubbele producers, afwijkende instrumenten en ontbrekende waarnemingen blokkeren. Een geslaagde widgetselectie verklaart het gehele platform niet geslaagd.

De bestaande Edge VELOCITY-workflow voert deze groep uit in een eigen job en bewaart ook mislukte uitvoeringsartefacten. Een tweede geïsoleerde job gebruikt de bestaande gerichte mutatiemotor: eerst moeten de tests groen zijn, daarna moeten zij een bewust overgeslagen widgetproducer en een onterecht groene bewijsuitkomst met de verwachte inhoudelijke assertie afwijzen, waarna de herstelde bron opnieuw moet slagen. De declaraties worden per kandidaat met bron- en testhashes opgebouwd. Dit voegt geen alternatieve kwaliteitsmotor toe. De twee gerichte fouten bewijzen testgevoeligheid voor deze regressies, geen volledige mutatiedekking.

De zeven volwassenheidseisen blijven ongewijzigd. Automatische uitvoering geldt voor geregistreerde producers; nog ontbrekende domeinscenario's worden hiermee niet afgebouwd of groen verklaard. Historische rapporten worden niet als nieuw uitvoeringsbewijs geïmporteerd. De bestaande brede bronvingerafdruk blijft leidend; selectief hergebruik van oud bewijs is niet aangezet.

### Vertaler: verzoenen vóór opnieuw bewaren

De bestaande Vertaler-opslag bewaart de exacte onbevestigde lokale schrijfpoging. Bij een volgende checkpointaanvraag leest de eigenaar eerst terug. Komt die stand overeen met de eigen poging, dan kan dezelfde inhoud zonder tweede schrijf worden bevestigd. Een nieuw concept wordt pas daarna bewaard. Een schrijf die aantoonbaar niet is uitgevoerd kan opnieuw worden geprobeerd; een afwijkende stand van een ander venster, onleesbare opslag en ingetrokken identiteit blijven blokkeren. Bij sessie-intrekking vervalt ook de onbekende poging.

De Vertaler-producer is uitgebreid naar versie 2 met acht browserscenario's: de vier bestaande werkbehoudscenario's, herstart, werkelijk offline gaan en hervatten, een lokale schrijf met onderbroken teruglezing, en opnieuw verifiëren via de echte accountpoort vóór herstel. Offline mag de eigenaar bevestigde lokale toestelopslag blijven gebruiken; dit is geen online autorisatieclaim. De vertraagde accountpoort bewijst dat oud werk nog niet zichtbaar is vóór de nieuwe toegang. Oude versie-1-bewijzen dekken het uitgebreidere contract niet. Foundation behoudt zijn eigen toegangsregels en 24 scenario's.

Vijf gerichte opslagtests bewaken verzoening, uitval vóór schrijven, gewijzigd vervolgwerk, vensterconflicten en ingetrokken sessies. De bestaande gerichte mutatiemotor krijgt een derde foutinjectie: uitgeschakelde verzoening moet door de inhoudelijke opslagassertie worden onderschept. Dit wordt automatisch meegenomen door de al aangesloten CI-poort. Lokale toestelopslag bewijst geen synchronisatie tussen apparaten of serverback-up.

### Achtergrondwissel tijdens widgetopening

De gedeelde native widgethost onthoudt een achtergrondwissel tijdens een lopende opening. Na bevestiging van openen volgt eenmaal de bestaande owner-checkpoint- en pauzeprocedure. Terugkeer naar de voorgrond laat het uitgestelde verzoek vervallen. Een sessie-intrekking verhindert vervolgwerk. Een geweigerde checkpoint houdt het document open en veroorzaakt geen automatische herhaalstorm. Dit geldt voor beheerde aansluitingen met het bestaande lifecyclecontract; onbeheerde documenten krijgen hierdoor geen onbewezen pauzeclaim.

De hostregressietest dekt bewaren, weigeren, terugkeer en intrekking, en draait voortaan expliciet in Edge VELOCITY. Deze reparatie voegt geen volledig gekwalificeerde widget toe: de zeven volwassenheidseisen blijven afzonderlijk bewijs vereisen.

### Openfout behoudt documenttelling en veilige sluitbediening

Wanneer creatie slaagt maar hervatten faalt, houdt de gedeelde widgethost het document binnen het bestaande gelijktijdigheidsbudget. Hij biedt de sluitbediening aan; de normale owner-checkpoint bepaalt of opruimen toegestaan is. Een geweigerde checkpoint behoudt zowel het document als zijn budgetplaats. Alleen een opening die werkelijk geen document achterlaat geeft die plaats direct vrij. De regressieproef gebruikt de echte lifecyclemanager en controleert fout, budget, checkpointweigering, bevestigde sluiting en nieuwe opening. Dit bewijst hostgedrag, geen volledige resourcekwalificatie voor alle domeinen.

De bestaande gerichte mutatiemotor krijgt een vierde foutinjectie: de documentretentie na hervatfout uitschakelen moet de budgetassertie laten falen. De bestaande CI-job voert deze declaratie automatisch uit, met groene baseline en herstelproef.

### Foundation-profielwissel: meting vóór navigatie

Remote Edge VELOCITY-run 53025983240 blokkeerde terecht op de Budget-herstelproef: een afzonderlijke opslaguitlezing na `Sessie.zet` verloor haar browsercontext door navigatie. De proef meet verwijdering en opslagbehoud nu synchroon tijdens dezelfde browsertaak als de profielwissel. Zij bewaart eerst het oorspronkelijke iframe en eist dat juist die node onmiddellijk ontkoppeld is; een latere paginavervanging kan deze assertie dus niet toevallig groen maken. De bestaande inhoudelijke eisen, autorisatiepoorten en productcode blijven gelijk. De onafhankelijke profielisolatieproef blijft behouden.

### Wereldwerkvlak: geen late actie na opruimen

De gedeelde wereldapphost voert een ownervervolgactie uitsluitend uit als het werkvlak nog leeft en de lifecyclemanager dezelfde sleutel als actief en gemount bevestigt. Vernietiging en managerreset blokkeren late vervolgacties tijdens wachtrij, creatie en hervatten. Dubbele bediening tijdens een lopende opening wordt samengevoegd; een nieuwe bewuste bediening na voltooiing blijft mogelijk. De tests gebruiken de echte lifecyclemanager. Dit verandert geen domeinautorisatie en bewijst geen algemene idempotentie van domeinhandelingen.

Een vijfde gerichte foutinjectie verwijdert de vernietigingscontrole vóór de vervolgactie. De bestaande gevoeligheidsjob moet dan de inhoudelijke assertie over late owneracties zien falen, tussen een groene baseline en herstelproef.

### Native lifecycle: oorspronkelijke eigenaar controleren

Alle vijf native adapters gebruiken dezelfde eigenaarcontrole voor zowel losse checkpoints als lifecycle-checkpoints en Notities-vervolgbediening. Een navigatie naar een ander apppad maakt een achtergebleven API-object niet bevoegd om veilig ontladen te bevestigen. De weigering behoudt het document. Unitproeven meten dit voor alle vijf adapters; de Notities-browserproef behoudt het oude API-object terwijl het pad verandert en eist dat werkelijk ontladen wordt geweigerd. Dit bewijst de appgrens van deze adapters, niet de zeven volledige volwassenheidseisen voor de catalogus.

### Doorlopende bewaking en begrensde APPWERKT-deelmetingen

De native eigenaarpadproef heeft een eigen toetsinstrument en draait zowel in de reguliere Edge-job als in de bestaande gerichte mutatiemotor. De CI-koppelingstest eist unieke instrumenten en aansluiting van ieder mutatie-instrument op reguliere CI. Hiermee blijft de eerdere aanvullende lokale foutinjectie voortaan automatisch behouden.

APPWERKT schreef bij `--filter` dezelfde centrale bestanden als bij een volledige ronde. Deelmetingen worden nu uitsluitend opgeslagen onder `artifacts/appwerkt/<filterhash>/`, met beide gekoppelde bewijsbestanden en expliciete metadata `platformbreed: false`. Alleen een ongefilterde ronde vervangt de centrale registers. Een echte schrijfproef beschermt beide centrale bestanden, ook bij filters die padtekens bevatten; een zevende gerichte foutinjectie verwijdert de aparte uitvoermap en moet die proef laten falen.

De versheidsinventarisatie op kandidaat `ed460ff28c527bb3ad6f8b34684e3e96baebcda6` bevat 114 bestaande ingangen uit meerdere werelden, geen volledig gekwalificeerde rijen: 342 browserbewijzen zijn vervallen en 570 samengestelde bewijzen vallen terug op de grove verouderingsregel. Dit is geen herkwalificatie. Het bestaande APPWERKT-register en zijn hashes blijven behouden totdat een volledige nieuwe meting beschikbaar is; de nieuwe deelmetingbescherming repareert geen historisch bewijs.

### APPWERKT meet de aangeboden stand, inclusief URL-fragment

De ongefilterde hermeetronde op `db3bbccd75799236bdf30ee2e19736f99678d169` is diagnostisch onderbroken: `meetIngang` verwijderde het URL-fragment uit fysieke catalogusingangen. Daardoor werden onder andere `/apps/geld.html#wallet` en `#bank` opnieuw als het algemene geldscherm geopend. De ronde vervangt geen bestaand register en levert geen kwalificatiebewijs.

De meter bewaart nu zowel query als fragment van een aangeboden ingang zolang het document met het fysieke contract overeenkomt. Een afwijkend document blijft geweigerd. De unitproef controleert vier echte catalogusstanden; de bestaande Geld-browserproef opent Wallet en Bank via de echte APPWERKT-ingangselectie en controleert het zichtbare paneel. De achtste foutinjectie verwijdert opnieuw het fragment en moet de catalogusassertie laten falen. Deze metercorrectie kwalificeert de 114 app-ingangen niet automatisch opnieuw.

### Gedeelde zichtbare Rahul-bediening voor kwalificatie

De volledige diagnostische voltooiproef op `4d9848424` doorliep 114 onderdelen: 336 van de 342 taak-, opslag- en herstelbewijzen sloten. De twee open ketens (`os:rtf` en `os:videobellen`) zochten nog een `input` terwijl het Edge-werkblad een toegankelijk benoemde `textarea` gebruikt. De zes open bewijzen zijn niet handmatig gesloten en de diagnostische uitvoer vervangt het centrale register niet. Van de gelijktijdige APPWERKT-browserronde is geen afgerond register beschikbaar; deze blijft open.

APPWERKT, Foundation-keuze en de videobelproef gebruiken nu dezelfde zichtbare `vraagRahul`-helper: Edge openen, het tekstveld op zijn toegankelijke naam vinden en met Enter verzenden. Er is geen directe aanroep van een private appfunctie. De bestaande query-ingangproef blijft eisen dat beide catalogusingangen werkelijk bereikbaar zijn en honderd procent van hun gevonden bediening aangeraakt wordt; zij draait voortaan ook in Edge VELOCITY. De bestaande voltooiscenario's behouden hun controles op bestemming, opgeslagen keuze, herstart, mediaverkeer, peeridentiteit en opruiming.

De hertest maakte ook een productgat zichtbaar: Rahul Command in het Edge-werkblad sloeg de bestaande `RTGAppDirectoryCommand` over en stuurde een lokale openopdracht naar vrije hulp. Het gesprek gebruikt nu eerst diezelfde accountgebonden gids. Een afgehandelde, onbekende of geweigerde bestemming gaat niet alsnog naar een model; een gidsfout blijft een fout. Gewone vragen behouden hun bestaande gesprekseigenaar. De negende foutinjectie verwijdert deze aansluiting en moet de assertie tegen AI-uitwijk laten falen.

De videobelproef volgt de bestaande gesloten Edge-melding naar de oorspronkelijke opnameknop. Op DS-schermen gebruikt zij de oorspronkelijke gespreksknoppen; de verborgen legacy-knoppenrij geldt niet als bedienbaar. De bestaande Foundation- en videobelvoltooiproeven draaien voortaan ook expliciet in Edge VELOCITY. APPWERKT wacht op het gereedheidssignaal van DS of de bestaande Adaptive Edge, zonder een afwezige laag als gereed te markeren.

De echte opnameklik legde daarnaast een productdefect bloot: `callIncoming` stond nog onder de klikdoorgevende oude `#shell` (`pointer-events: none`). De bestaande communicatiehost verplaatst nu ook dat oorspronkelijke venster naar de body, zoals hij al met `callScreen` deed. Knoppen, listeners, oproepidentiteit en media blijven van dezelfde eigenaar; er wordt geen tweede oproep gemaakt.

### Volledige bronproeven en tegenstrijdige kliktellers

De officiële voltooiproef op `6b75b6fce` sluit 342/342 bewijzen over 114 onderdelen. Menselijke terugkoppeling sluit 114/114; expliciete bevoegdheidsproeven sluiten 111, met drie niet beproefde scenario's. De liegronde op `b6028857f` meet 111 bewezen onderdelen, twee niet getest en één defect. Dit zijn kandidaatgebonden resultaten, geen vrijgave van latere wijzigingen.

De brede remote Edge-controle vond een tegenstrijdige APPWERKT-uitkomst: vijf geraakte knoppen én een geregistreerde mislukte bediening werden samen nog als bewezen beoordeeld. De poort vereist nu ook een expliciet lege lijst mislukte bedieningen. De tiende gerichte foutinjectie verwijdert juist deze voorwaarde. Ongeclassificeerde bedieningsfouten houden bovendien hun eerste foutregel in de waarnemingen; een onbekende oorzaak wordt niet als succes weggeredeneerd.

De eerste Rahul-vraag kon de dynamisch geladen sessie- en goedkeuringsmodules voor zijn. De bestaande eigenaar wacht nu begrensd op die modules, behoudt de eerste-ingang-wint-regel en weigert overdracht na een gewijzigde sessievorm. Er komt geen tweede transport of automatische herhaling. Een mislukte overname laat het bestaande Edge-concept staan.

De liegronde maakte twee ontbrekende broncontroles zichtbaar. Balans accepteert geen ontbrekend weekbeeld meer, wist zijn exportbron bij een leesfout en presenteert een bronfout niet langer als een verzonnen 401. Mecenaat maakt van ontbrekende bedragen geen nulstand onder Betaald. Beide gebruiken de bestaande lege/foutpresentatie. De browserproef controleert echte lege brongegevens, onvolledige en null-antwoorden, en herstel naar de echte eigenaar. Game Night blijft buiten het waarheidsbewijs wanneer het in deze proef geen backendantwoord opvraagt.

Ook de korte fase vóór het beschikbaar worden van de hook is begrensd: Edge wacht wanneer de pagina de Rahul- of Metgezel-module heeft aangekondigd. Die laadfase opent geen tweede AI-route. Een accountwissel of uitblijvende eigenaar weigert overdracht en behoudt de vraag.

### 1 januari 2027 — herleidbare toegankelijkheidsdiagnose en contrastreparatie

De volledige toegankelijkheidsronde op `717e3c861` heeft 333 fysieke HTML-bronnen gemeten. De uitslag is afgekeurd: de drie sessierondes bevatten respectievelijk 73, 68 en 71 contrastmeldingen en ieder één structurele melding. De ruwe delen en proceslogs blijven nu ook bij afkeuring bewaard onder `artifacts/experience/a11y`; een afgekeurde ronde produceert geen gekwalificeerd totaalbestand. Een nieuwe ronde verwijdert oude deelbestanden voordat zij start. De regressieproef controleert beide grenzen met echte kindprocessen.

De diagnose leidde tot gedeelde DS-reparaties: de springlink houdt zijn kleurpaar in de bestaande schermlaag, toegangstekst gebruikt inkt voor het eigen materiaal, en algemene Foundation- en kringlinks overschrijven geen primaire knop of introductieactie meer. Browsertegenproeven toonden vóór de reparaties contrast van circa 1:1. Na herstel slagen vijf browserproeven, waaronder zeven echte routes in licht, donker en bordeaux, plus de bestaande toetsen voor focus, instellingen en foutafhandeling. Deze proef staat tevens in de bestaande Edge VELOCITY-workflow. De websitebeelden zijn opnieuw uit de echte app vastgelegd.

Dit is gericht herstel, geen nieuwe volledige a11y-kwalificatie. Overige structurele, contrast-, aanraakdoel- en ergonomiebevindingen uit de volledige ronde blijven open. De reparaties zijn eerst geïsoleerd uitgevoerd en daarna geïntegreerd. De afzonderlijke APPWERKT-ronde op a48619af8 stopte na minstens 70/114 onderdelen zonder eindrapport; zij levert geen nieuwe platformkwalificatie. De oorzaak van de procesbeëindiging is niet vastgesteld. De meter bewaart voortaan ieder afgerond onderdeel direct als diagnostische JSONL onder artifacts/appwerkt/voortgang, met kandidaat en verwachte onderdelen in run.json. Deze bestanden zijn expliciet niet kwalificerend, vervangen geen register en worden nooit automatisch met een volgende ronde samengevoegd.

# Widgetwerkplekken: volledig bouwplan en oorspronkelijke onderzoeksbasis

De opdracht omvat alle apps: widgets moeten volwaardige taken dragen, samenwerken met Edge, Rahul en bestaande domeinen, en aantoonbaar eenvoudiger werken. De scope is niet teruggebracht tot een nieuw uiterlijk of een eerste proefapp.

Dit plan bewaart de volledige onderzoeksrichting op broncommit `64d5f345cf5815278ad502669db0e8c2b6a7d77b` van `RahulRTG/nieuwe-rtg-website`. De tekst hieronder beschrijft die nulmeting en de te bouwen eindketens. Sindsdien is productcode gewijzigd. De actuele uitvoering en nog open eisen staan in [WIDGETS-BOUWSTATUS.md](WIDGETS-BOUWSTATUS.md); dit plan is geen voltooiingsverklaring.

Voor het onderzoek zijn 313 catalogusingangen op compacte bronkoppeling geïnventariseerd, niet inhoudelijk gekwalificeerd. Vier bestaande testbestanden slaagden toen met 24 tests. De nieuwe implementatie heeft afzonderlijk bewijs. De canonieke catalogus en de bestaande bronhouders blijven leidend; het inventarisbestand is alleen een onderzoeksbijlage.

## 1. Wat al bestaat en dus geen nieuwe widgetuitvinding is

| Onderdeel | Aangetroffen basis | Betekenis voor het plan |
|---|---|---|
| Meerdere presentatievormen | Workspace Runtime en Module SDK kennen peek, panel, workspace en focus. | Uitbouwen binnen dezelfde runtime. Vier groottes alleen leveren geen nieuwe productwaarde. |
| Samengestelde werkruimtes | Blueprints met persoonlijke, uitvoerders-, coördinator-, manager- en enterprise-indelingen. | De indeling bestaat; objectgebonden samenwerking en meerdere instanties moeten nader worden uitgewerkt. |
| Objecten tussen apps gebruiken | Spatial Shell heeft een protocol voor verwijzingen en bevestigde overdracht. | Geen nieuw algemeen sleepmechanisme bedenken. Widgets moeten op bestaande objectcontracten aansluiten. |
| Rahul ziet actieve context | Edge projecteert wereld, titel, objectverwijzing en beperkte Workspace-context. | Context verder aansluiten op de widget-host en expliciet gekozen werkstukken. Geen onbeperkte scherm- of dossierkopie. |
| Rahul en gebruiker bewerken hetzelfde concept | `reisconcept.js`, `edge/conceptwerk.js` en de Rahul-helper ondersteunen versiegebonden wijzigingen. | Het gedeelde werkstuk bestaat voor een afgebakende reiswens. De widget moet dit kunnen huisvesten en voortzetten. |
| Regie over lopend werk | Een Regie-module projecteert Service- en Privékantoorzaken; WorkOS kan een geselecteerde zaak aan een werkruimte binden. | Geen nieuwe universele case-engine. Bestaande regie completeren en bereik verbreden waar domeinen het toelaten. |
| Voortgang en onzekerheid | Travel kent ontvangen/onzeker/hercontroleren; de Edge heeft een taakbeeld met echte stapstatussen. | Deze betekenis behouden en in widgets consequent zichtbaar maken. |
| Aanbod samenstellen | World Network maakt begrensde voorstellen uit bestaande bronnen. | Een nieuwe widget kan voorstellen bewerkbaar maken; dat is geen automatische integrale planning of boeking. |
| Leren uit eerdere uitvoering | Loop Fabric heeft doel- en brongebonden recall met actuele rechten en broncontrole. | Relevante lessen bij het concrete werk presenteren; geen tweede lerend geheugen bouwen. |

Bronnen: [Workspace Runtime](RTG-WORKSPACE-RUNTIME.md), [Blueprints](public/shared/interface/workspace-blueprints.js), [objectoverdracht](public/shared/rtg-schil/06b-objecten.js), [Rahul-projectie](public/shared/edge/rahulzicht.js), [conceptwerk](public/shared/edge/conceptwerk.js), [Regie](public/shared/interface/modules/coordination.js), [recall](server/kern/loop-fabric/recall-query.js).

## 2. De gemeten widgetbasis

| Primaire wereld in de catalogus | Ingangen | Met compacte bronkoppeling |
|---|---:|---:|
| LivingOS | 105 | 11 |
| WorkOS | 77 | 2 |
| TravelOS | 30 | 2 |
| FoundationOS | 101 | 3 |
| Totaal | **313** | **18** |

Dit is een telling per primaire wereld; gedeelde beschikbaarheid in meerdere werelden is niet dubbel geteld. De 313 omvatten apps en deelapps. De aparte Workspace-functiegids telt 116 ingangen vanuit een andere bron en doorsnede. Die aantallen zijn niet onderling uitwisselbaar.

Alle catalogusregels dragen `L0`; die classificatie zegt iets over de catalogusinschrijving, niet dat iedere achterliggende app onvolwassen of defect is. Het gedeelde widgetdatamodulecontract noemt zichzelf L3, maar de 313 ingangen zijn daarmee geen 313 native modules.

In `world-widget-data.js` zijn 18 bronkoppelingen aanwezig. Het gedeelde contract biedt twee acties: `desktop.widget.read` en `desktop.task.check`. Andere bediening kan de bestaande app openen. Voor 295 ingangen ontbreekt in deze compacte laag een eigen livebron; de terugval toont onderwerpen/mogelijkheden.

Volledige lijst: [docs/widget-inventaris.json](docs/widget-inventaris.json). Bron: [widgetdata](public/shared/interface/world-widget-data.js), [weergave en terugval](public/shared/interface/world-widget-live.js).

## 3. De gaten die widgets daadwerkelijk kunnen sluiten

### G1 — De wereldwidget wordt nog geen eigen taak in de bestaande runtime

**Vastgesteld.** De wereldhome registreert de gedeelde `desktop.widgets`-module, verbergt die en tekent kaarten daarnaast. De kaarten gebruiken `app.id`; ze zijn geen afzonderlijke actieve native modules met eigen objectcontext en taakacties. Uitbreiden opent de bestaande app in een iframe. De framehost kan bestaande Edge-bediening doorgeven; er is dus wel integratie, maar op het niveau van het geopende appblad.

**Gebruikersgat.** Een compacte kaart en een rijke Workspace-module hebben verschillende toegang tot bestaande mogelijkheden. De gebruiker kan een interessante widget niet vanzelf als eigen lopende taak behandelen.

**Toevoeging.** Iedere geïntegreerde widget krijgt een instantie binnen het bestaande runtimecontract, met verwijzing naar het actuele werkobject, activiteit en beschikbare domeinacties. Vergroten, verkleinen en via de Edge bedienen behouden die identiteit.

**Eindproef.** Open een reisconcept als widget, wijzig het, vergroot het, verklein het en voer een passende Edge-actie uit. Object, actuele versie en eigenaar blijven gelijk. Een wissel naar een andere widget verandert zichtbaar het actiedoel.

**Bronnen.** `world-desktop-home.js:60–61,108`; `world-desktop-cards.js:61–69`; `world-desktop-frame/01.js:4–26,28–57`.

### G2 — Twee exemplaren van dezelfde app kunnen niet als twee onafhankelijke werkstukken bestaan

**Gereproduceerd.** De blueprintvalidator weigert twee regels met module `travel` met “module staat dubbel”. De runtime weigert dubbele module-id's. Favorieten en hun tijdelijke weergavestaat zijn eveneens op app-id georganiseerd. De framehost hergebruikt een bestaand frame bij dezelfde URL.

**Gebruikersgat.** Twee reizen of dossiers naast elkaar krijgen geen eigen algemeen instancecontract binnen deze voorzieningen. Twee vensters of verschillende URL's zijn niet hetzelfde als expliciete objectgebonden instanties.

**Toevoeging.** Scheid app/module-identiteit van widgetinstantie. Een instantie verwijst naar haar bronobject, context, werkstand en waar nodig bronversie. Actieregistratie blijft bij de bestaande app; acties worden gericht op de juiste instantie. Gedeelde netwerklezingen mogen blijven bestaan, terwijl selectie en conceptinvoer gescheiden zijn.

**Eindproef.** Japan en Italië staan naast elkaar als twee reiswidgets. Een wijziging, Rahul-vraag, laat antwoord of herstelactie voor Japan verandert Italië niet. Sluiten van Japan wist geen werk in Italië.

**Bronnen.** `workspace-blueprints.js:38`; `workspace-runtime.js:46`; `world-desktop-cards.js:61,67`; `world-desktop-frame/01.js:8`.

### G3 — Rahul kan al aan een werkstuk bijdragen, maar dat werkstuk heeft geen volwaardige widgetlevensloop

**Vastgesteld en deels gereproduceerd.** De huidige reisconcepten hebben id, versie, eigenaar en een gevalideerde wijzigingsroute. Ze zijn begrensd tot vijf concepten en 24 uur; de bewerkbare velden zijn bestemming, reizigers, dagen en budget per persoon. De kaart leeft in de Rahul-interactie. De algemene Rahul-Workspace-projectie zoekt bovendien expliciet `rtgCommand.__rtgSecondScreen.runtime`; de wereldwidget-host publiceert zijn runtime via `RTGDesktopHome.current`. In de geïsoleerde proef levert die tweede host geen Workspace-velden op. Andere Edge-objectcontext kan daar nog wel beschikbaar zijn.

**Gebruikersgat.** “Hier wil ik verder aan werken” kan nog niet via een algemeen widgetpad worden omgezet naar een blijvend, terugvindbaar werkstuk met dezelfde betekenis voor app, Rahul en Edge.

**Toevoeging.** Maak “Zet dit werkstuk vast” mogelijk. De widget verwijst naar hetzelfde concept en gebruikt dezelfde wijzigingsroute. Voor langer bewaren komt er een expliciete overgang naar een daarvoor geschikt, bronbeheerd dossier of concept met passend bewaarbeleid. De bestaande 24-uursgrens wordt niet stil verlengd. De Rahul-projectie leest via een gedeelde hostaansluiting alleen de geselecteerde instantie en toegestane objectverwijzingen.

**Eindproef.** Rahul maakt een reisconcept. De gebruiker zet het vast en kiest waar het duurzaam bewaard wordt. Wijzigen met woorden en met bediening werkt op dezelfde versie. Een conflict wordt zichtbaar. Een verlopen tijdelijk concept wordt nooit als bewaard reisplan voorgesteld.

**Bronnen.** `server/kern/fluister/reis/reisconcept.js:29–39,82–114`; `public/shared/edge/conceptwerk.js`; `public/shared/edge/rahulzicht.js:61–95`; `public/shared/rahul-tab/helpers.js:106–121`.

### G4 — Een bewaarde indeling hervat nog niet het inhoudelijke werk

**Vastgesteld.** Workspace Continuity bewaart volgorde, verborgen modules, actieve module en dichtheid. Experience Resume bewaart gecontroleerde navigatie en objectverwijzingen. Travel Continuity bewaart optioneel datum en reizigers in een tabgebonden intentie; vrije wensen blijven buiten die opslag. Dit zijn bewuste datagrenzen, geen defecten.

**Gebruikersgat.** Dezelfde apps terugvinden betekent nog niet dat een onderhanden vergelijking, open beslissing of relevante taakstap terugkomt.

**Toevoeging.** Een inhoudelijk hervatpunt verwijst naar een door het domein bewaard concept, opdracht of versie. De widget haalt bij hervatten de actuele inhoud, toegang en taakstatus opnieuw op. Lokaal blijven alleen toegestane weergavevoorkeuren. Offline/incomplete hervatting krijgt een eigen toestand.

**Eindproef.** Sluit een werkruimte halverwege een taak en open die later opnieuw. Het juiste werk komt terug of de widget zegt precies welk deel niet bewaard/beschikbaar is. Ingetrokken toegang en wijzigingen op een ander apparaat worden verwerkt.

**Bronnen.** `workspace-continuity.js:1–5,26–28`; `modules/travel-continuity.js:7–8,44–58`; `server/kern/experience/resume.js`.

### G5 — Een zaak overzien sluit de taak nog niet

**Vastgesteld.** De bronprojectie `zaakregiebeeld.js` kent beslissingen, voorstellen, verantwoordelijkheden, deelopdrachten en herstel. De Regie-module biedt openen, verversen en een Servicezaak naar een mens doorgeven. WorkOS projecteert in zijn Edge-adapter openen en verversen. Rijkere bronmogelijkheden worden niet automatisch uitvoerbare widgethandelingen. Sommige ketens, zoals de Travel-aanvraag, zijn al dieper uitgewerkt; die aanpak verdient hergebruik.

**Gebruikersgat.** Juist waar werk aandacht vraagt, kan de gebruiker vanuit het overzicht vaak nog niet de bijbehorende inhoudelijke stap afronden.

**Toevoeging.** Per app de volledige belangrijkste taaklus ontsluiten: de informatie begrijpen, een alternatief of reactie maken, controleren, besluiten, het bevestigde resultaat volgen en herstellen. Bestaande bronacties krijgen een passende widgetbediening. Ontbrekende bronacties worden apart als domeinwerk ingepland.

**Eindproef.** Vanuit een geselecteerde zaak kan de bevoegde gebruiker een ondersteunde reactie of beslissing voltooien en dezelfde nieuwe status terugzien in de bronapp. Onzekere uitvoering leidt naar statuscontrole, niet naar blind opnieuw uitvoeren.

**Bronnen.** `server/kern/zaakregiebeeld.js:50–94`; `modules/coordination.js:10–14,94–103`; `modules/work-edge.js:10–25`; `modules/travel-edge.js:14–49`.

### G6 — Bronuitval kan verdwijnen achter een geruststellende status

**Gereproduceerd.** Bij afwijzing van beide bronverzoeken in Regie levert de module `items: []`, `error: null` en de status **“Alles rustig”**. De bronlezers vangen fouten afzonderlijk af als lege lijsten, waardoor de overkoepelende foutweergave niet wordt bereikt.

**Aanvullend vastgesteld.** De compacte widgets laden bij openen en op hun lokale `rtg-widget-changed`-signaal. Een cachetermijn van 30 seconden is geen abonnement op bronwijzigingen. Op dit pad is geen algemene aansluiting op domeinwijzigingen aangetroffen.

**Gebruikersgat.** Een rustig of ongewijzigd scherm kan worden gelezen als actueel, terwijl bronnen ontbreken of wijzigingen niet opnieuw zijn opgehaald.

**Toevoeging.** Iedere widget toont afzonderlijk: geladen/actueel, verouderd, gedeeltelijk, geen toegang, niet bereikbaar en werkelijk leeg. Nieuwe domeinsignalen maken de relevante bron ongeldig of actualiseren haar volgens het bestaande eventcontract. Een lopende tekstbewerking wordt daarbij niet overschreven.

**Eindproef.** Laat één bron uitvallen: de andere blijft bruikbaar met een zichtbare dekkingsgrens. Laat alle bronnen uitvallen: geen “Alles rustig”. Wijzig het bronobject elders: de widget toont de nieuwe revisie of meldt dat actualiseren nodig is.

**Bronnen.** `modules/coordination.js:54–77`; `world-widget-live.js:12–29,48–50`; `world-widget-data.js:62–70`. Reproductie in `controle.cjs`.

### G7 — Compositie verbindt nog niet algemeen de uitvoering en haar afhankelijkheden

**Vastgesteld.** Workspace Blueprints beschrijven modules en schermstanden. Het orchestratorbestand bevat concrete regels voor Messages/Travel/Safety. De Spatial Shell kan objecten overdragen. World Network kiest begrensde aanbodopties per behoefte; de uitvoer zegt expliciet `NOT_BOOKED` en heeft geen samengesteld totaalbedrag. Dit zijn verschillende bestaande voorzieningen met een eigen functie.

**Gebruikersgat.** Een verzameling naast elkaar geplaatste apps beschrijft nog niet algemeen welk resultaat wordt nagestreefd, welke stappen afhankelijk zijn, wie moet handelen en welk deel voltooid is.

**Toevoeging.** Widgets kunnen zich binden aan dezelfde bestaande reis, Conciergezaak, Servicezaak of andere bronbeheerde opdracht. Vanuit de relaties van die bron tonen zij hun bijdrage aan de uitvoering. Een gewijzigde aankomst kan bijvoorbeeld de betrokken vervoer- en verblijfstaken zichtbaar raken, maar alleen wanneer de betreffende domeinen die relaties en handelingen ondersteunen.

**Eindproef.** Eén bronwijziging markeert precies de relevante gevolgen. Een al bevestigde stap blijft bevestigd, een nog open voorstel blijft een voorstel, een ontbrekende leverancier blijft zichtbaar als beperking. Er ontstaat geen tweede centrale taakadministratie.

**Bronnen.** `workspace-blueprints.js:30–63`; `workspace-orchestrator.js:42–51`; `rtg-schil/06b-objecten.js`; `experience/network-compose.js:68–82`; `zaakregiebeeld.js:55–75`.

### G8 — Ervaring bereikt de volgende taak nog niet via een algemene widgetaansluiting

**Vastgesteld.** Loop Fabric heeft al recall op bronverwijzingen, doel, ontvanger, actuele bevoegdheid en geldigheid. In het onderzochte gedeelde widgetdatapad staat geen aansluiting op deze voorziening. Dat bewijst geen afwezigheid van leren in afzonderlijke apps.

**Gebruikersgat.** Een gebruiker die in een widget een vergelijkbare taak voorbereidt, krijgt daar nog niet via een gedeeld contract de daarvoor beschikbare, toegestane les bij.

**Toevoeging.** Een geschikte taakwidget kan met haar actuele broncontext relevante recall opvragen en tonen waarom die les past. De gebruiker kan de actuele werkwijze openen en toepassen via het oorspronkelijke domein. Evaluatie loopt terug via bestaande observatie- en besluitroutes.

**Eindproef.** Een geldige eerdere les verschijnt bij de passende taak. Een ingetrokken of vervangen les wordt niet als actuele instructie getoond. Een niet-gerelateerd doel krijgt geen toegang tot die kennis.

**Bronnen.** `server/kern/loop-fabric/recall-query.js`; `world-widget-data.js`.

## 4. Gaten die een widget zichtbaar maakt maar niet zelf kan sluiten

Het World Network-contract noemt `employment` en `external_inventory` expliciet `NOT_CONNECTED` voor die netwerkprojectie. Dat betekent niet dat RTG nergens personeels- of voorraadfuncties heeft. Het betekent dat deze compositor er geen aangesloten bron voor heeft.

Een widget kan dus niet door een mooier overzicht actuele externe beschikbaarheid, personeelsmandaat of een bevestigde leveranciersboeking scheppen. Per keten is nodig:

1. De bron/eigenaar en beschikbare verbinding vaststellen.
2. De noodzakelijke handeling en bevoegdheid bij dat domein realiseren of aansluiten.
3. De widget het echte resultaat en de werkelijke beperking laten presenteren.
4. Pas daarna de hele keten met bronuitval en gedeeltelijke uitvoering toetsen.

Hetzelfde geldt voor brede scenariovergelijking. Voorstellen en losse varianten bestaan op meerdere plaatsen; een algemene causale simulatie van het hele platform is in dit onderzoek niet aangetoond. Begin met expliciete rekenregels binnen één taak en laat onbekende gevolgen onbekend.

## 5. Wat de gebruiker hierdoor nieuw krijgt

De nieuwe producthandeling is: **“Maak hiervan mijn werkplek.”**

Dat kan beginnen bij een Rahul-concept, een dossier, een aanvraag of een geselecteerde zaak. De gebruiker kiest wat hij wil volgen of bewerken. Er ontstaat een widgetinstantie met het juiste gereedschap en de volgende betekenisvolle stap.

Voorbeeld — een reis voorbereiden:

1. Rahul maakt een reisconcept met de huidige ondersteunde velden.
2. De gebruiker zet het als eigen werkstuk vast; langer bewaren is een bewuste overgang bij de bron.
3. Een tweede widget opent een andere reis. Context en invoer blijven gescheiden.
4. Rahul en de Edge werken op het geselecteerde werkstuk. Voorstel, wijziging en indiening hebben ieder hun eigen betekenis.
5. Een aanvraag krijgt na bevestigde indiening een volgwidget op dezelfde bronverwijzing.
6. Een open vraag of herstelactie verschijnt als taak bij de bestaande verantwoordelijke.
7. Terugkomen hervat het inhoudelijke werk, met opnieuw gecontroleerde toegang en status.

Dit voorbeeld is een te bouwen eindketen. Het is geen bewering dat al deze stappen nu samen werken.

Dezelfde ontwerpregel krijgt per familie een eigen uitwerking:

| Familie | Het werk dat de widget moet kunnen dragen |
|---|---|
| Reizen en verblijf | Eén voorbereiding, aanvraag of verblijf met open beslissingen en daadwerkelijke opvolging. |
| WorkOS, leveranciers en Regie | Eén zaak, opdracht of operationele selectie met verantwoordelijke, besluit en herstel. |
| Documenten en creatie | Eén werkstuk/versie met inhoudelijke bewerking, beoordeling en publicatiegrens. |
| Communicatie | Een geselecteerd gesprek en de concrete vervolghandeling, zonder automatisch toezeggingen uit tekst te maken. |
| Agenda en planning | Een afspraak of planningsvraag met echte deelnemers, capaciteit en gevolgen voor gekoppeld werk. |
| Geld en commerce | Eén uitgave, verzoek of transactie met verklaarbare status en bevoegd uitvoeren via de bestaande geldlaag. |
| Foundation en leren | Een eigen leer- of hulpactiviteit met leeftijds- en profielgrenzen, zonder ongevraagde vergelijking of toezicht. |
| Media, spel en gereedschap | Het eigen canvas of sessie hervatten en gebruiken binnen de bestaande bewaar- en rechtenregels. |

Dit is een ontwerpopdracht per familie; geen reeds uitgevoerde audit of uniforme checklist voor alle apps.

## 6. Uitvoeringsvolgorde

**P0 — Betrouwbare waarneming.** Herstel de gereproduceerde Regie-status bij bronuitval. Definieer brondekking en actualiteit voor widgets. Dit is nodig voordat zij operationeel werk gaan bewaken.

**P1 — Werkidentiteit en aansluiting.** Introduceer het onderscheid module/instantie binnen de bestaande runtime, sluit de wereldwidget-host op de bestaande Edge/Rahul-projectie aan en zorg voor actuele focus en bronverwijzingen. Geen nieuw appregister of derde contextmodel.

**P2 — Eerste volledige werkstukketen.** Bouw de reisconcept-naar-aanvraag-naar-opvolgingketen. Leg vooraf vast waar langlopende concepten horen, welke acties al bestaan en welke ontbreken. Toets twee instanties, versieconflicten, refresh, sessiewissel, onbekende uitkomst en hervatten.

**P3 — Regie en organisatiecontext.** Sluit inhoudelijke bronacties aan op de Regie-widget en toon afhankelijkheden vanuit de bestaande zaak. Bewijs de overdracht tussen lid, bevoegde medewerker en organisatiecontext afzonderlijk.

**P4 — Alle catalogusfamilies.** Werk alle 313 ingangen af met een canonieke eigenaar en expliciete mapping naar apps/deelapps. Per familie behoudt een serieuze widget haar eigen gereedschap. Een verwijzing of miniatuur telt niet als afgeronde taakwidget.

**P5 — Verdieping.** Voeg domeinspecifieke vergelijking, uitvoering over meerdere bronnen en relevante recall toe zodra hun broncontracten en taakuitvoering aantoonbaar werken.

Het voorstel behoudt de oorspronkelijke ambitie voor alle apps. De eerste keten bewijst het ontwerp; zij verkleint de uiteindelijke scope niet.

## 7. Wanneer een widget werkelijk als serieuze app telt

- Zij heeft een duidelijk onderwerp of afgebakende verzameling, een eigenaar en een eigen instantie.
- De belangrijkste inhoudelijke taak is volledig uitvoerbaar, met passend gereedschap.
- Edge, Rahul en de widget wijzen naar hetzelfde actuele werkstuk.
- Werk kan worden onderbroken en hervat volgens het bewaarbeleid van het domein.
- Samenwerking maakt bron, rol, verantwoordelijkheid en resultaat zichtbaar.
- Ontbrekende bronnen, gedeeltelijke uitvoering en onbekende status blijven herkenbaar.
- Nieuwe inhoudelijke mogelijkheden zijn traceerbaar naar domeincontracten; visuele omvang telt niet als diepte.
- De bronapp en widget tonen na uitvoering dezelfde werkelijke uitkomst.

Toekomstige kwalificatie moet deze punten per app en per relevante rol in browserketens bewijzen. De 24 geslaagde deeltests uit dit onderzoek zijn daarvoor een nuttige basis, geen vervanging.

## 8. Afbouwroute vanaf bouwronde 34

Opgesteld op 30 december 2026 op basis van productcommit `f056848d513a7cbe0489fbe2a1132e4ee03833d9` en het bouwverslag. Dit is de uitvoeringsvolgorde voor de resterende scope, geen nieuwe voltooiingsclaim. P0–P3 zijn gedeeltelijk gebouwd; P4 en P5 blijven open. De 34 bouwrondes zeggen niet hoeveel procent van alle hoofdtaakroutes af is.

Het beoogde resultaat: een gebruiker maakt van een reis, gesprek, afspraak of zaak een eigen werkplek. De juiste apps werken op hetzelfde onderwerp, Edge biedt de passende bediening en Rahul helpt binnen de actuele rechten. De gebruiker hoeft gegevens en bedoeling niet bij elke overgang opnieuw in te voeren. Uitvoering en bewaren blijven bij de bestaande domeinen.

### A. Maak de resterende omvang sluitend — eerst

Controleer de actuele canonieke catalogus tegen de oorspronkelijke 313 ingangen. Leg toevoegingen, aliassen en verdwenen ingangen expliciet vast; verklein de oorspronkelijke scope niet stilzwijgend. Gebruik bestaande catalogus-, eigenaars- en bewijsregisters en het bouwverslag, geen tweede appregister.

Leg per ingang vast: bronhouder, hoofdtaak, benodigde rollen, bestaande widgetbediening, ontbrekend domeinwerk, bewaarbeleid, afhankelijkheden, eindproef en bewijscommit. Onderscheid gebouwd, gericht getoetst, volledig gekwalificeerd en geblokkeerd. Alleen een aantoonbare alias mag hetzelfde bewijs delen; een eigen taak of rol vereist eigen dekking.

**Sluitcriterium:** elke oorspronkelijke en actuele ingang heeft een verklaarde plaats en een concrete resterende taak. Daarna kan de omvang per familie worden geraamd. Voor die inventaris is een betrouwbare einddatum of een voltooiingspercentage niet beschikbaar.

### A1. Verbind widgets, schermen en Edge met het bestaande design system

Aanvulling op verzoek van de eigenaar, 30 december 2026. Het bestaande contract in `ONTWERPSYSTEEM.md` en `public/ds/contract.json` blijft de enige ontwerpbron. Het Reisboek laadt al de centrale DS-shell en componenten; de werkruimte heeft nog eigen waarden en componentregels in `public/shared/interface/workspace-components.css`. De bestaande widgetoppervlakken, contextbrug en Travel-Edge-adapter leveren onderdelen van de verbinding. Dit is een vastgestelde gedeeltelijke aansluiting, geen volledige migratieclaim.

**Afstemming met PR #821:** gelezen op 30 december 2026 op commit `0a4f57c54dbbf0860997c69096d0e85093fc6716` ([schermen-PR](https://github.com/RahulRTG/nieuwe-rtg-website/pull/821)). Deze draft is de integratiebasis voor de schermverfijning, DS-shell, weergavethema's en contextuele Edge. Het bestaande `public/ds/componenten/wereldwerkruimte-widgets.css` levert al de centrale vormgeving van compacte wereldwidgets; geen vervangende widget-stijlbron bouwen. De Edge-adapter in `public/ds/edge-context.js` projecteert het bestaande actieregister en controleert actuele bindingsgeldigheid. Widgetacties moeten deze eigenaar blijven gebruiken.

De PR meldt 316 van 330 productroutes aangesloten, met 14 resterende routes. Dat is niet dezelfde noemer als de 313 widget/app-ingangen en geen herhaalde validatie in deze checkout. De gelezen wijzigingen raken de centrale DS-shell en componenten; de Reisboek-controllerbestanden van deze herstelronde hebben geen wijziging in de gelezen PR-diff. Dat bewijst geen conflictvrije integratie of gelijk gedrag na samenvoegen. Herlees vóór integratie de dan actuele #821-kandidaat, controleer gedeelde bestanden en registreer beide broncommits. Toets vervolgens één volledige reis-hoofdtaak op de gezamenlijke kandidaat: compacte widget → werkvenster → volledig scherm → Edge/Rahul, met themawisseling, smalle container, focusherstel, actuele rechten en onzekere uitkomst. Pas na die gezamenlijke proef geldt de aansluiting als gekwalificeerd. Geen automatische merge van #821 of #830.

**Concreet integratiepunt:** op de gelezen #821-commit is `RTGDs.edgeContext` een functie die een actielijst projecteert. In deze widgetcheckout is het een object met `lees`, `toon`, `ververs` en `bij`; `public/ds/edge-scherm.js` gebruikt die methoden. Ook de shell-laadvolgorde verschilt: de huidige shell laadt de Edge-werkbladen en Rahul-concepthost, terwijl #821 de nieuwe presentatie/themakeuze aansluit. Los overnemen van `edge-context.js` of kiezen van één shellversie is daarom geen veilige integratie. Breng beide verantwoordelijkheden onder één compatibel contextcontract samen, behoud werkbladen en conceptbediening, en toets zowel de bestaande consumenten als actuele actiebindingen. Dit is een vastgesteld verschil tussen twee branches, geen bewezen fout in de afzonderlijke #821-kandidaat.

**Contractaansluiting gebouwd (ronde 41):** herlezen op #821-commit `04de365aa9d21a1ab6a0941b8ce7698e576a55df`, tegenover widgetbasis `a625ec2947a5f16975f983fff4cfd75f44d7b5f3`. `edgeContext` is nu één aanroepbare presentatie-adapter met behoud van `lees`, `toon`, `ververs` en `bij`. Het Edge-actiemenu projecteert het bestaande adaptieve register en controleert de oorspronkelijke binding vóór uitvoering. De vijf contractproeven slagen ook met het ongewijzigde `edge-modi.js` uit die #821-commit in een aparte checkout. Dat is een gerichte API-integratieproef, geen volledige gezamenlijke schermkandidaat. Een proefmerge van beide genoemde commits gaf **79 conflicterende bestanden** en is teruggedraaid. De shell, thema's, schermen, bron-/backendoverlap en gegenereerde registers moeten nog per eigenaar worden verenigd. Bestaande werkbladen en Rahul-conceptbediening zijn niet verwijderd; hun regressies slagen. De volledige gezamenlijke reis-hoofdtaak met alle presentatievarianten blijft vereist.

**Gedeelde weergave gebouwd (ronde 42):** op widgetbasis `d21d66f38825f47f95aa63bdf12cc05fda74b6b2` en opnieuw gelezen #821-commit `4bd331e16a479fe0ab1ad713dd0a49a216cb6eac` is de tweede API-botsing opgelost. De shell behoudt de vroege thematoepassing en `weergave()`; `weergave.zet()` en `weergave.open()` ondersteunen de schermbediening uit #821. Menu en Edge-voet gebruiken dezelfde bestaande keuzecomponent. Eén voorkeur (`rtg.ds.weergave`) neemt de oude sleutel over na geslaagde opslag; `bordeaux` en `rtg` worden vertaald naar de bestaande DS-tokenstand. Open DS-tabs en ingebedde DS-werkbladen volgen de keuze via browser-storage-events, met behoud van invoer, focus en één buitenste Edge. De browserproef slaagt ook met het originele `edge-modi.js` uit de gepinde #821-commit. Geen tweede weergavemotor of inklapgedrag laden: de bestaande shell, Edge-voet en Edge-scherm blijven eigenaar. De brede CSS-/schermmerge en volledige appkwalificatie blijven open; de 79 conflicten uit ronde 41 zijn geen nieuwe telling op deze #821-versie.

**Eerste schermintegratie met behoud van widgetgedrag (ronde 43):** Table gebruikt nu de DS-presentatie uit #821 (`4bd331e16a479fe0ab1ad713dd0a49a216cb6eac`) samen met de bestaande widgetcontrollers uit basis `580d4099352772879bdfe006bfcfe0a802adb6be`. De inline controller uit de schermenbranch is niet overgenomen: die zou het latere werkstukherstel, vervolgtekstbehoud en de bronbevestiging vervangen. Lokale stijlblokken en legacy-styleloads zijn verwijderd; `componenten/tafel.css` gebruikt de bestaande centrale tokens. Gelegenheden zijn toetsenbordknoppen, velden en verwijderacties hebben namen en het Edge-menu gebruikt de bestaande bronknoppen. De volledige en ingebedde Table-variant zijn getoetst, inclusief twee zelfstandige gelegenheden, invoerbehoud, bronherstel, thema's, RTL, smalle weergave en toegang. De algemene schermmerge blijft open. Volgende familie: Aandacht/Attenties, met dezelfde scheiding tussen presentatie uit #821 en de al gebouwde widgetcontrollers.

**Aandacht aangesloten (ronde 44):** presentatie uit #821 (`6b9396f41ec60d02e8ae6866dea8c352a20eaa20`) geïntegreerd op widgetbasis `eb8c394b2424190768d08efd61748ab071491376`. Centrale DS-root, toetsenbordrelaties en Edge-bronacties gebruiken de bestaande werkstukeigenaar, bronherstel en invoerbewaring. De oude lokale stijl- en Social-schil is vervangen; Sociaal blijft via de eigen ingang beschikbaar. De oudere controller uit #821 is niet overgenomen. Volgende stap: resterende overlappende schermen beoordelen tegen hun huidige broncontroller en de gezamenlijke Travel-hoofdtaak op de integratiekandidaat toetsen. Alle A–G-eisen blijven open waar bewijs ontbreekt.

**Training en Food Court aangesloten (ronde 45):** presentatie uit #821 (`d518a77d2d3080697a1adf1a98e3b6d44ae2f26d`) verenigd met widgetbasis `708f279f8332d80d6a4628f4bf0156f9f7a57d6b`. Training bewaart vervolgtekst en kan na een onzeker antwoord herlezen zonder paginaherlading; selectie, voorstellen en metingen behouden hun bestaande eigenaar. Food Court behoudt restaurantkeuze, toestemming en de aanvraag-/bevestigingsketen, ook na antwoordverlies. Beide families gebruiken centrale DS-componenten, thema's, toetsenbordbediening en de bestaande buitenste Edge. De nieuwe browserproeven omvatten smalle breedte, RTL en ingebedde bediening. De DS-telling is 93 schermen; alle 313 oorspronkelijke ingangen en open eisen A–G blijven in scope.

De afbouw geldt tegelijk voor compacte widgets, uitgebreide werkvensters, volledige appschermen, Edge, Rahul-bediening, meldingen, formulieren en herstelpanelen:

- Vormgeving komt uit centrale tokens, wereldthema's en componenten: kleur, typografie, ruimte, afmetingen, focus, beweging en dichtheid. Resterende lokale waarden worden per eigenaar gemigreerd en vervolgens verwijderd; geen tweede widget-design-system.
- Compact, uitgebreid en volledig scherm houden dezelfde werkstukverwijzing en actuele bronstatus. Wisselen van oppervlak behoudt selectie en volgt het expliciete bewaarbeleid voor invoer; gelijke vormgeving bewijst geen gedeelde opslag.
- Widget, scherm, Edge en Rahul gebruiken dezelfde gedeclareerde acties en uitvoerende domeinbron, inclusief actuele rechten, bevestiging en herstel. Geen gekopieerde actiehandlers of nieuwe uitvoeringsrechten vanuit het design system.
- Laden, leeg, gewijzigd, bevestigd, onzeker, geblokkeerd en herstel krijgen gedeelde componenten en betekenis. Alleen een geldige bronbevestiging mag een successtatus veroorzaken; visuele synchronisatie levert zelf geen bewijs.
- Toetsenbord, focus bij openen/sluiten, schermlezer, taal/RTL, minder beweging en telefoon/tablet/desktop behoren tot hetzelfde contract. De omvattende shell blijft eigenaar van Edge: ingebedde widgets starten geen tweede Edge.

**Uitvoering:** inventariseer de afwijkingen van bestaande widgetoppervlakken tegen het centrale DS-contract; sluit eerst de reis-hoofdtaak van compacte widget via werkvenster naar scherm en terug. Breid daarna per appfamilie uit en verwijder vervangen stijlen/controllers pas na functiebehoud. Gebruik bestaande eigenaars- en bewijsregisters; een algemene tokenwijziging kwalificeert niet automatisch alle 313 ingangen.

**Sluitcriterium:** per gemigreerde hoofdtaak zijn dezelfde selectie, toegestane acties en bronstatus aantoonbaar op alle ondersteunde oppervlakken; visuele, toegankelijkheids-, responsieve en functionele proeven slagen. Geen dubbele Edge, verdwenen bediening of lokaal achtergebleven stijlowner. De domeinbron blijft eigenaar van opslag en bevoegdheden. Deze aansluiting loopt mee met B–G en vervangt de overige afbouw niet.

### B. Sluit werkidentiteit en herstel voor de aangesloten apps — P0/P1

Rond voor de al aangesloten apps dezelfde basis af: twee afzonderlijke werkstukken, juiste actieve bron voor Edge/Rahul, actuele rechten, conflicten, onzekere uitkomst en hervatten. Controleer per app of tijdelijke invoer, langdurige concepten en opdrachten werkelijk gescheiden blijven. Native exemplaren pas vrijgeven na de eigen app-proef; twee frames bewijzen geen native opslagisolatie.

Concrete vervolgaudit: Food Court heeft nu gerichte navigatie, maar nog geen gekwalificeerde restaurantcontext voor Rahul of nieuwe sessie-/opslaggrenzen. Table publiceert een begrensde objectverwijzing; inhoudelijke toegang door Rahul is daarmee niet bewezen. Bepaal benodigde vervolgstappen vanuit de hoofdtaak en bestaande rechten.

**Sluitcriterium:** per aangesloten app slagen twee-werkstukken-, sessiewissel-, late-antwoorden-, bronuitval- en hervatproeven. Onbewaarde inhoud wordt nooit als bewaard gepresenteerd; onbekende uitvoering leidt eerst naar broncontrole.

### C. Maak de volledige reisketen af — P2

Volg één reis van Rahul-concept via eigen Reisboek, actueel aanbod en expliciete aanvraag naar bevestigde bronstatus, open vragen en opvolging. Sluit nog ontbrekende datum-/duur-/capaciteitscontracten en gevolgen van gewijzigd aanbod. Maak de bestaande pasgrens zichtbaar; een eventuele verruiming van huisbrede voorbereiding is een afzonderlijk productbesluit, geen impliciete toegangsverlening.

**Sluitcriterium:** dezelfde reis blijft herkenbaar na verversen, onderbreken en wisselen van apparaat. Verloren ontvangst leidt niet tot dubbel uitvoeren. Bronuitval, ingetrokken toegang en ontbrekend aanbod hebben bruikbare herstelpaden. Vereiste PostgreSQL-proeven met meerdere processen slagen; lokale JSON- of SQLite-proeven vervangen die niet.

### D. Maak organisatieoverdracht af — P3

Rond Regie, Service en Privékantoor af voor de keten lid → bevoegde medewerker → organisatie → terugkoppeling. Sluit inhoudelijke reacties, ondersteunde besluiten, verantwoordelijkheid, afhankelijkheden en herstel aan op bestaande zaakacties. Leg ontbrekende bronacties bij het domein neer.

**Sluitcriterium:** elke relevante rol kan haar eigen stap uitvoeren en het echte resultaat terugzien. Overdracht verliest geen zaakidentiteit of vervolgwerk. Intrekken van rechten en wisselen van organisatie verbreekt ook oude bediening en context.

### E. Werk alle overige appfamilies af — P4

Gebruik de uitkomsten van A om kleine, sluitbare pakketten te maken. Binnen iedere familie gaat een complete hoofdtaak vóór verdere verbreding. De lanceerbare kern heeft prioriteit; dit schrapt geen overige wereld.

| Volgorde | Familie | Af te sluiten werk |
|---|---|---|
| 1 | TravelOS, WorkOS en leveranciers | Overige voorbereidings-, verblijf-, opdracht- en operationele taken; rolgebonden uitvoering en opvolging. |
| 2 | Geld en commerce | Verzoeken en transacties begrijpen, bevoegd uitvoeren en volgen via de bestaande geldlaag. |
| 3 | Documenten, communicatie en planning | Bewerken, beoordelen, afstemmen en plannen; conflicten en gevolgen voor gekoppeld werk. |
| 4 | Overig LivingOS | Eigen volledige taak per app, waaronder Table/Food Court; een restaurantkeuze is nog geen complete gezamenlijke avondplanning. |
| 5 | Foundation, leren, media, spellen en gereedschap | Eigen leeractiviteit, hulpactiviteit, canvas of sessie; behoud van leeftijds-, profiel-, bewaar- en rechtenregels. |

**Sluitcriterium per ingang:** de acht voorwaarden uit paragraaf 7 zijn bewezen voor de hoofdtaak en relevante rollen. Een kaart, snelkoppeling of algemene iframe-ingang alleen sluit geen ingang af. Onbeschikbare domeinverbindingen blijven als blokkade meetellen.

### F. Bouw de onderscheidende samenwerking — P5

Werk vervolgens concrete samenwerking uit op bestaande bronrelaties:

- Een gewijzigde reis maakt relevante gevolgen voor vervoer, verblijf, Agenda en communicatie zichtbaar. Voorstellen blijven gescheiden van bevestigde afspraken.
- Een zaak verbindt gesprek, documenten, verantwoordelijke en vervolgstap, zodat het werk bij overdracht niet opnieuw hoeft te worden uitgelegd.
- Domeinspecifieke alternatieven tonen echte verschillen, aannames en onbekende gevolgen.
- Loop Fabric levert alleen relevante, geldige lessen voor het huidige doel en de actuele bevoegdheid. Toepassen loopt via het oorspronkelijke domein.

Afhankelijkheden mogen al tijdens C–E worden gebouwd; een samenwerking sluit pas als alle betrokken broncontracten werken. Geen tweede centrale taakadministratie, onbeperkt Rahul-geheugen of afgeleide uitvoeringsrechten.

**Sluitcriterium:** één concrete wijziging raakt aantoonbaar precies de juiste gekoppelde werkzaamheden. De gebruiker kan begrijpen wat verandert, kiezen wat hij uitvoert en de bevestigde uitkomst terugvinden.

### G. Bewijs gebruiksgemak en kwalificeer de release

Meet gebruiksgemak al bij C en D en herhaal dit per familie: dezelfde taak via de bestaande bediening en via widgets. Vergelijk afronding, tijd, opnieuw invoeren, navigatiewissels, fouten, herstel en begrip van bewaard/aangevraagd/bevestigd. Leg per taak de acceptatiegrens vóór de meting vast. Geslaagde codeproeven zijn geen menselijke gebruiksmeting.

Toets relevante formaten en browsers, toetsenbord en toegankelijkheid, lang werk, verbindingverlies, apparaatwisseling en uitvoering onder meerdere processen. Bind de volledige CI, actuele gedragsbewijzen, performance- en stagingcontroles aan één exacte kandidaat. De geblokkeerde lokale voorbereiding uit ronde 34 moet opnieuw worden uitgevoerd zodra de gedeelde vergrendeling vrij is; het rapport van ronde 33 geldt niet voor nieuwere code.

**Eindcriterium:** alle ingangen en hoofdtaakroutes zijn verantwoord, verplichte eindproeven en releasepoorten zijn geslaagd en het gebruiksgemak is aantoonbaar beter. Een onopgeloste bronblokkade blijft open scope. Review en het expliciete integratie-/uitrolbesluit blijven afzonderlijke stappen.

### Voortgang tijdens de afbouw

Elke bouwronde sluit een benoemde hoofdtaak of een noodzakelijke blokkade daarvan. Het bouwverslag vermeldt telkens het gebruikersresultaat, de geraakte oorspronkelijke eisen, het actuele bewijs en wat nog openstaat. Rapporteer aantallen geïnventariseerd, gebouwd, gekwalificeerd en geblokkeerd afzonderlijk; tel eerdere tests niet op tot een fictief platformbewijs.

De eerstvolgende uitvoering is A, gevolgd door de noodzakelijke gaten uit B voor C. Daarna C en D inhoudelijk sluiten, de resterende families volgens E afwerken en F/G per bewezen keten afronden. Voor ontbrekend aanbod, productbesluiten, menselijke metingen of testinfrastructuur wordt de concrete afhankelijkheid vastgelegd; die wachttijd wordt niet als bouwwerk of voltooiing geboekt.

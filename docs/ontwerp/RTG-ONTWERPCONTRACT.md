# RTG — moeiteloos, sensueel, eigenzinnig

Eigenaarsbesluit, 31 december 2026. Vastgelegd op verzoek van de eigenaar na afwijzing van de brede pilotronde. Dit is het contract voor nieuwe en aangepaste schermen. Het vult ONTWERPSYSTEEM.md en HERITAGE.md aan. De goedgekeurde referenties staan in `edge-definitief/`; een technische controle vervangt de visuele beoordeling niet.

## 1. De bedoeling

RTG is moeiteloos te gebruiken en herkenbaar als RTG. De door de eigenaar genoemde eenvoud van Apple is een ambitie voor begrijpelijkheid en afwerking, geen opdracht om diens vormgeving te kopiëren. RTG draagt sensualiteit, kunst, stedelijke energie en eigenzinnigheid. De bediening geeft vertrouwen; de uitstraling wekt verlangen.

Vijf toetsbare eigenschappen:

| Eigenschap | Ontwerpbesluit | Afwijzen wanneer |
|---|---|---|
| Moeiteloos | Eén zichtbare hoofdtaak, contextbehoud, hergebruik van bekende gegevens waar toegestaan | De gebruiker dezelfde informatie opnieuw moet zoeken of invoeren |
| Sensueel | Warm materiaal, krachtige serif, tactiel beeld en subtiele reactie | Goud, schaduw en lege ruimte alleen als versiering worden gestapeld |
| Eigenzinnig | Eén dominant expressief gebaar per compositie | Elk paneel een eigen effect krijgt of kunst slechts een rechthoekige sticker is |
| Beheerst | Een vaste hiërarchie met duidelijke actieve, interactieve en inactieve toestanden | Alles even groot, even opvallend of even klikbaar lijkt |
| Menselijk | Heldere taal, herstel en zichtbare grenzen van assistentie | De interface zekerheid, uitvoering of toegang suggereert zonder bewijs |

## 2. Drie niveaus, één systeem

1. Fundament: semantische kleuren, Bodoni Moda/Inter, ruimte, contrast, geometrie en beweging in public/ds.
2. Componentcontracten: kop, actierij, formuliergroep, registerrij, widget, selectie, contextkeuze, feedback en navigatie.
3. Compositiecontracten: overzicht, detail, taak, gesprek, canvas en status. Leg plaats, verhouding, volgorde en samenwerking met Edge vast. Losse correcte componenten maken nog geen goed scherm.

Geen route-eigen kleuren, fonts, inline-stijlen of extra stylesheet buiten public/ds. Bestaande componenten worden vervangen of hergebruikt; geen onbeperkte stapeling van correctielagen. Elke nieuwe gedeelde compositie begint bij één begrensde route.

## 3. Eenvoud is minder inspanning

Meet per taak: zoeken, begrijpen, invoeren, beslissen en herstellen. De primaire handeling blijft zichtbaar. Een optiemenu bevat aanvullende handelingen, thema, dichtheid en schermstand. Verbergen is geen vereenvoudiging als de hoofdtaak daardoor moeilijker wordt.

Bewaar formulierinvoer en gesprekconcepten bij fouten en presentatie-wissels. Toon wat opgeslagen is en wat nog niet. Gebruik bestaande gegevens en bevoegdheden; vraag alleen wat ontbreekt. Automatiseer geen geld-, toestemmings- of uitvoeringsbesluit als vormgevingswijziging.

## 4. Sensualiteit, rebellie en kunst

Sensualiteit ontstaat uit spanning tussen serif en precieze bediening, donker materiaal en warm papier, expressief beeld en een beheerst register. Champagne is een accent met betekenis, geen rand om alles. Witruimte groepeert, benadrukt of laat beeld ademen; onbenutte hoogte is geen luxe.

Het rebelse zit in uitgesproken uitsneden, kunst, culturele inhoud, makers, architectuur, mode en gecontroleerde asymmetrie. Bedieningspatronen blijven voorspelbaar. Geen kunstmatige urgentie of aandachtstrucs.

Kunst heeft vier mogelijke rollen: merkaccent, binnenkomst, redactionele inhoud en rustmoment. Leg per asset uitsnede, schaal, achtergrond, mobiele toepassing en contrast vast. Gebruik bestaande eigen of aangeleverde assets. Een sfeerbeeld wordt als sfeerbeeld benoemd en nooit als foto van een geboekt hotel of bestemming voorgesteld. In een drukke taak mag kunst afwezig zijn.

## 5. Scherm, Edge en Rahul

Het scherm bezit de taak en gegevens. Edge bezit de continuïteit van widgets, werelden en gesprekken. Rahul helpt begrijpen en voorbereiden via de bestaande gesprekseigenaar. Geen tweede datamodel, boekingsmotor of verborgen contexttransport voor het ontwerp.

De detailcompositie: terugweg → objecttitel en echte metadata → panoramisch sfeer- of objectbeeld → taaknavigatie → programma met compacte regels en een ondersteunend detailvlak. De hoofdhandeling hoort bij het object. Een Edge-zijpaneel verkleint het beschikbare werkvlak; het mag de taak niet bedekken. Een vanuit Edge gestarte appactie geeft het werkvlak terug.

Context delen is expliciet. De huidige Edge deelt gekozen appnamen en toelichting, geen automatische uitlezing van een reis. Toon die grens. Een voorbereide vraag blijft een bewerkbaar concept tot de gebruiker verzendt; overschrijf geen bestaand concept. Geen verzonnen restaurantvoorstel, bevestiging of beschikbaarheid.

## 6. Mobiel is een eigen compositie

Eén rustige header. Geen geperste desktopkolommen. Prioriteit op taak en eerstvolgende stap. Edge houdt zijn vaste onderste navigatie met lijniconen en tekst. Inhoud scrolt boven die navigatie; toetsenbord en veilige schermranden mogen invoer niet bedekken. Herstel focus en plaats na sluiten.

Aanraakdoelen ten minste 44px; kleine selectievakken krijgen een groot gekoppeld label. Zichtbare focus, reduced motion, RTL en grotere tekst zijn onderdeel van de taak. Compact verandert ruimte en zichtbare informatiedichtheid, niet de leesbaarheid of de aanraakbaarheid.

## 7. Drie materialen

Licht: warm papier en redactionele helderheid. Donker: inkt en concentratie. Bordeaux: uitgesproken RTG met warme accenten. Per materiaal kloppen oppervlakken, lijnen, focus, selectie en kunst. De structuur en betekenis blijven gelijk. Dichtheid is een onafhankelijke voorkeur.

Geen thema geldt als af omdat alleen de achtergrond verandert. Gewone tekst haalt 4,5:1; grote tekst en noodzakelijke bedieningsgrenzen 3:1. Selectie heeft naast kleur ook vorm, tekst of een toegankelijke toestand.

## 8. Bewijs en stopregel

Vier beoordelingen: uitstraling, gebruik, gedrag en samenhang. Een technisch werkend scherm dat visueel afwijkt is niet klaar.

Per referentiescherm bewaren we:
- echte applicatiebeelden op 390px en desktop, plus reflow op 320px en 200% zoom;
- alle drie materialen en werkelijk gemeten compact/ruim;
- hoofdtaak, opslag/herladen, geen toegang, leeg, fout/herstel, lange inhoud en toetsenbord;
- Edge gesloten, zijpaneel en volledig scherm, met behoud van concepten;
- vergelijking met de door de eigenaar goedgekeurde referentie;
- bronbestanden, testcommando's, exacte commit en expliciete open punten.

Screenshotvergelijking signaleert verandering; menselijke beoordeling bepaalt kwaliteit. De eigenaar heeft op 31 december opdracht gegeven alle schermen via het bestaande Design System te verbeteren. De uitwerking gaat per compositie door, zonder een nieuwe toestemming per route. Een bronmigratie of geautomatiseerde screenshotmeting is geen visuele goedkeuring. Geen releaseclaim zonder de bestaande releasepoorten.

## 9. Bouwvolgorde en status

Eerst Reisboek + bestaande Edge/Rahul: zelfstandig, zijpaneel, volledig scherm en mobiel. Daarna Berichten als tweede bewijs van herbruikbaarheid. Daarna batches per compositie volgens `edge-definitief/SCHERMMIGRATIE.md`.

De afgewezen brede pilotronde is geen referentie. Deze tekst legt de standaard vast; hij verklaart geen scherm of platform bij voorbaat voltooid. De brede bouwopdracht is actief; open beoordelingen en afgeschermde toestanden blijven zichtbaar in de matrix.

## Reisboek: mobiele verfijning

De eerstvolgende activiteit krijgt een ivoorkleurig vlak; de datum en eventuele tijd komen uit het eigen reisboek. Verstreken activiteiten worden nooit als volgend getoond. Zonder volgend moment blijft het programma beschikbaar met een eerlijke lege melding. De tijdlijn maakt datum, tijd/type en titel afzonderlijk leesbaar. Bewerkhandelingen zitten in Reisopties; toevoegen blijft direct naast de programmatitel bereikbaar.

Mobiel heeft het document een eigen scrollgebied boven een vaste Edge-ruimte, inclusief safe area. De systeemdeur ligt nooit op de tekst. Licht, donker en bordeaux behouden dezelfde hiërarchie. Bestemmingsfotografie krijgt een herleidbare bron, gebruikslicentie en zichtbare credit. Een sfeerbeeld wordt niet als feitelijke bestemming gepresenteerd.

Kunst in een taakscherm is geen los miniatuur naast de titel: gebruik een ruime, gedeeltelijke uitsnede die zacht in het achtergrondmateriaal verdwijnt. Houd tekst en bediening volledig leesbaar; de volledige merkhandtekening hoort alleen op een bewuste merkplek.

De ingeklapte mobiele Edge heeft alleen het herkenbare beeldmerk: geen zichtbaar tekstlabel en geen harde scheidingslijn. De toegankelijke naam en de ruime aanraakzone blijven bestaan.

De mobiele detailheader heeft één terugweg links, een werkelijk gecentreerde merknaam en opties rechts. De wereldnavigatie blijft via het menu bereikbaar. Geen tweede terugrij of desktopnavigatie boven de objecttitel; het kopmateriaal sluit aan op het gekozen thema.

Centreer het woordbeeld binnen het aanraakvlak van de merklink. Alleen het klikvlak centreren is onvoldoende; meet ook de tekstpositie tegenover de header en de bediening.

## Dynamiek zonder visuele drukte

Een huisstijl is geen verplicht identiek ritme. De inhoud bepaalt het verschil:
- TravelOS beeldcollecties: één ruim openingsbeeld, gevolgd door kleinere beeldverhalen. Desktop gebruikt asymmetrie; mobiel houdt de bronvolgorde en zet secundaire beelden naast de tekst. De eerste positie is geen aanbeveling of bevestigde beschikbaarheid.
- Schrijfwerk en notities: warm papier met donkere inkt. Bestanden en ondersteunende feiten: compacte regels. Een echte vastgepinde notitie krijgt nadruk; willekeurige kaarten krijgen geen verzonnen prioriteit.
- Operationele werkruimten: compacte navigatie en een helder werkvlak, met meetwaarden en acties in verschillende typografische rollen. Geen reisfotografie op een werkformulier.
- Verandering is een gevolg van een handeling of echte toestand: selectie, openklappen, laden, bewaren en terugkeren. Geen carrousels, automatisch verspringende informatie of permanente beweging om het scherm levend te laten lijken.

Gebruik bestaande DS-componenten en expliciete varianten. Nooit afwisselende kleuren via willekeurige even/oneven regels, een kunstwerk op elke kaart, of dezelfde hero op alle routes. Een compositie moet ook zonder kunst en animatie duidelijk blijven.


### Afwerking: visuele prioriteit vóór variatie

Een dagelijks taakscherm heeft één gecentreerde koprij en één inhoudelijke hoofdhandeling. Archief, export, uitleg en andere hulpfuncties staan in het gedeelde kopmenu, met hun bestaande bronknoppen en bevoegdheden. Een exportmogelijkheid krijgt geen tweede vaste balk wanneer het scherm dit menu heeft. Escape herstelt de focus; een geopende dialoog blijft eigenaar van zijn eigen toetsenbordbediening.

Gebruik voor een rijhandeling een tekstactie en voor de inhoud het materiaalvlak. Vermijd een kader rond ieder interactief onderdeel. Een agenda toont tijd, afspraak en plaats in één uitgelijnde compositie, zonder lege scheidingstekens. Zoekvelden, tabs en secundaire acties blijven herkenbaar zonder extra gevulde panelen. Controleer deze keuzes met echte gevulde schermen, lege toestanden, toetsenbord, 200% tekst en alle drie materialen. Technische passing is geen esthetische goedkeuring.


### Edge: een tijdelijk moment aan de onderrand

De gesloten Edge toont alleen de lippen. Eén werkelijk, afgerond bronresultaat mag de ingang tijdelijk verbreden tot een compacte capsule binnen dezelfde gereserveerde onderruimte. Geen tweede balk, teller, carrousel, geluid of voortdurend pulserend beeldmerk. Het merk opent Edge; de melding opent de bijbehorende activiteit met toetsenbordfocus. Sluiten brengt de focus terug naar de lippen.

Standaard verschijnen berichten die aandacht vragen: nieuwe post, nieuwe gesprekken, oproepen en taakfouten. Onder Edge menu → Edge meldingen kan de gebruiker alle updates kiezen, inclusief inhoudswijzigingen van widgets en taakbevestigingen, of tijdelijke meldingen stilzetten. Deze apparaatvoorkeur bevat geen dossierinhoud. Het bestaande activiteitsoverzicht blijft beschikbaar: maximaal veertig gebeurtenissen in deze paginasessie, gewist bij sessiewissel of verlaten van de pagina. Dit is geen duurzame inbox.

Een gewoon moment verdwijnt na tien seconden zichtbaarheid. Aanwijzer boven de melding, toetsenbordfocus en een verborgen tab pauzeren het verdwijnen. Een inkomende oproep blijft staan tot openen, sluiten of beëindiging door de belowner. Oproepen hebben voorrang boven andere meldingen; er is geen wachtrij die daarna achtereenvolgens afspeelt. De inhoud onder focus wisselt niet. Verminderde beweging schakelt de intredeanimatie uit. De melding doet zelf geen nieuwe AI-aanroep, neemt niet op en vraagt geen mediatoegang.

Alle bestaande live-widgets delen dezelfde meldingsingang en kunnen veranderingen in hun zichtbare broninhoud melden. Alleen gemonteerde, ondersteunde widgets verversen elke minuut, terwijl de pagina zichtbaar is en de widget geen toetsenbordfocus heeft. Eerste lading en eigen navigatie gelden niet als nieuwe gebeurtenis. Persoonlijke RTmail, Berichten en bestaande dienstmeldingen worden in een afzonderlijke, geldige ledensessie elke dertig seconden gelezen via hun bestaande endpoints. Eerste lezing vormt de beginstand. Geen herhaling van oude post, geen inhoud uit een andere sessie en geen persoonlijke post in een afzonderlijke werk-, beheer- of Foundation-sessie.

CollegaChat en TeamCall leveren gebeurtenissen vanuit hun bestaande verbinding; de leden-belowner levert `rtg-call-state`. Eén tik opent de bestaande bediening. De ontvanger bevestigt opnemen of weigeren daar zelf. De gesloten strook toont een korte bronomschrijving; berichtinhoud blijft in de bronapp. Bij een bron zonder actieve verbinding of leesrecht ontstaat geen verzonnen melding. Deze aansluiting werkt binnen een geopende app; achtergrondpush bij een gesloten browser is hiermee niet uitgebreid.

Referentie, aansluitingen en controles: `edge-moment-2026-12-31/README.md`.

### Fijnafwerking van invoer en koppen

Compacte weergave verkleint tussenruimte, nooit de leesbaarheid van invoer. Native tekstvelden, selects en tekstvlakken blijven bij de normale tekstinstelling ten minste 16px; tabs en filters gebruiken de kleine leesteksttoken. Bewerkbare `ds-velden` gebruiken het bestaande papiermateriaal met interne scheidingslijnen. Geen extra kader om elke rij binnen dezelfde groep. Focus en foutstatus moeten op ieder materiaal zichtbaar blijven.

Een teruglink in een compacte kop gebruikt het gedeelde lijnicoon en behoudt een beschrijvende toegankelijke naam. Controleer het icoon in de werkelijk samengestelde kop, inclusief het appmenu: een aanwezig SVG-element zonder zichtbare breedte telt niet als bediening. Lange actienamen mogen doorlopen zonder de pagina breder te maken.

Referentie en controlegrenzen: `fijnafwerking-2026-12-31/README.md`.

### Platformafbouw: materiaal, taakcontinuiteit en bereikbaarheid

Een expliciet gekozen thema blijft eigenaar van de achtergrond. De levende kleurlaag mag alleen een subtiele transparante gloed toevoegen; zij mag licht of bordeaux niet alsnog met het oude nachtblauwe grondmateriaal overschilderen. Ivoor is een semantisch werkvlak voor een belangrijke taak of eerstvolgende activiteit. Ken dit expliciet toe aan de betreffende sectie, nooit op basis van toevallige positie in de DOM.

Selectievakken en radioknoppen houden hun native naam, toestand en toetsenbordbediening. Het zichtbare teken is 18px bij normale tekstgrootte, binnen het bestaande aanraakvlak van minimaal 44px. Geselecteerd, onbepaald, focus en uitgeschakeld blijven afzonderlijk herkenbaar; in geforceerde systeemkleuren krijgt de native bediening voorrang. Een invoerveld houdt zijn zichtbare label ook nadat er iets is ingevuld.

De mobiele Foundation-sessiekop centreert het wereldwoordbeeld tussen terug en profiel/berichten. Samen en Rahul behouden hun bestaande acties in een afzonderlijke compacte rij. Wereldbestemmingen mogen horizontaal schuiven als alle bestemmingen met toetsenbordfocus volledig in beeld komen. Bij te weinig ruimte of grote tekst mag de kop herschikken; bediening mag nooit verdwijnen om symmetrie te behouden.

Een automatisch herbouwd deelmenu mag een veld onder toetsenbordfocus niet verbergen. Een sectie met een veranderlijk aantal in haar titel krijgt een stabiele `data-deel-id`. Na een geslaagde bewaarhandeling blijft de relevante sectie open en toont zij de werkelijk herladen gegevens. Een fout houdt de invoer beschikbaar. Een eindtoestand zonder gekozen app mag geen blijvende laadbelofte tonen.

Bij een brede schermafbouw worden beginmetingen, vastgelegde testmomenten en afgeronde taken afzonderlijk geregistreerd. Een toegangspoort bewijst alleen die poort. De lokale kijktafel is reproduceerbaar met `node scripts/schermbewijs.js`; zij is geen automatische visuele of productievrijgave. Bewijs en grenzen van deze ronde: `platform-afbouw-2026-12-31/README.md`.

## Platformbrede functionele samenhang

Het [platformsamenwerkingscontract](PLATFORM-SAMENWERKING.md) concretiseert de aanvullende richting: contextcontinuïteit, gedeelde handelingsstatus, herstel via de bestaande eigenaar, voorspelbare prioritering en verplichte aansluiting van nieuwe capabilities. Het Design System presenteert deze betekenis; bevoegdheid, gegevens en uitvoering blijven bij hun bestaande eigenaren. Het document onderscheidt bestaande bouwstenen, ontbrekende verbindingen en vereiste ketenbewijzen. De verantwoordelijkheden van CURE 3.0, VELOCITY en RTG ONE gelden voor dezelfde kandidaat; deze verwijzing verklaart geen implementatie of vrijgave voltooid.

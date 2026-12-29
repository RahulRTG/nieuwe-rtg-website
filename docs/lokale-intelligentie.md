# Lokale intelligentie

RTG gebruikt de kleinste motor die een taak aantoonbaar goed kan uitvoeren.
Een model is geen standaardroute en nooit een autoriteit. Dit document legt de
grens vast zodat een nieuwe functie niet ongemerkt gebruikersdata naar een
provider stuurt voor werk dat de applicatie zelf kan doen.

## Zonder model

Deze taken gebruiken gewone, testbare code zonder model. Serverfuncties hebben
nog steeds verbinding met de RTG-server nodig:

| Taak | Lokale uitvoering |
|---|---|
| Rechten, rollen en privacy | Auth- en bevoegdheidsregels |
| Betalen, boeken, publiceren en toegang | Bestaande workflows plus expliciet menselijk akkoord |
| Rekenen en tellen | Belasting-, btw-, prijs-, datum- en KPI-functies |
| Zoeken, filteren en rangschikken | Indexen, trefwoorden en uitlegbare scores |
| Agenda-invoer | Datum-, weekdag- en tijdparser; alleen onbekende formuleringen mogen naar een model |
| Samenvatten en inkorten | Extractieve selectie uit de brontekst |
| Acties en afspraken aanwijzen | Controleerbare patronen voor wie, wat en wanneer |
| Reactietoon en open vragen | Lokale tellingen en bronzinnen, zonder mensen tegen elkaar af te wegen |
| Office-formules en kwaliteitscontrole | Vaste formulebouwer en structurele controles |
| Gemeentelijke triage | Eenduidige categoriepatronen; alleen `overig` kan een tweede modellezing krijgen |
| Reisadvies uit de catalogus | Uitlegbare lokale score met zichtbare treffers |

De gedeelde primitieve laag staat in `server/lib/lokale-taal.js`. Herkomst staat
in metadata (`bron: lokale-taal` of `lokale-regels`) en wordt niet als technische
rommel in de menselijke tekst geplakt.

Vaste vertalingen hebben dezelfde uitvoering met AI aan en uit: de centrale
vertaler kiest het huiswoordenboek vóór modelcache en provider, zowel voor
losse berichten als voor batches. Meerdere afzonderlijk afgesloten, volledig
bekende boodschappen mogen op aparte regels staan. Iedere regel moet daarbij
op zinsinterpunctie eindigen; alleen een regeleinde bewijst geen zinsgrens.
Een onbekende regel laat de hele brontekst staan. Losse woorden worden nooit
tot een quasi-vertaling samengevoegd. Een mislukte vertaling wordt niet als
geslaagde cachetreffer bewaard en kan later opnieuw worden geprobeerd.

Office gebruikt dezelfde woordenboekroute bij de opdracht Engels, ook op een
strikt document. De gebruiker beoordeelt het voorstel en bewaart het via de
bestaande documentroute. De schrijfrechten blijven vereist. De lokale route
verandert geen classificatie en verstuurt geen document naar een model; vrije
tekst buiten het woordenboek blijft een open gelijkwaardigheidspunt. In de
harde AI-uitstand bewaakt Office bovendien zelf dat een geïnjecteerde provider
niet wordt aangeroepen. Deze uitbreiding is getoetst via de gedeelde kern
voor zes eigenaarsleutels en via echte leden-API's; niet als zes volledige
browser- en rolkwalificaties.

## Strikte AI-vrije werkmodus

De eigenaar heeft de modelvrije gelijkwaardigheid expliciet afgebakend tot
ondersteunde invoer. Voor zorg, recht, geld en veiligheid betreft de automatische
functie feitenoverzichten, vaste controles en dossieropbouw. Persoonlijke
beoordeling en besluiten blijven afzonderlijk bij een bevoegde mens. Deze grens
is geen bewijs dat alle betreffende functies al zijn omgebouwd; handmatige
werkkaarten tellen niet als automatische uitvoering.

### Foundation: afgebakend gespreksdossier

De bestaande gezinshulproute accepteert `opdracht: gespreksdossier` met een
bekende hulpsoort, 1–10 eigen waarnemingen, 0–10 eigen vragen en een optionele
zelfgekozen stap. Iedere regel is maximaal 300 tekens. Extra velden, gemengde
coachvragen en onbekende opdrachten worden geweigerd. De vaste projectie ordent
de letterlijke opgaven en telt ingevulde velden, met identieke uitvoer bij AI
aan en uit. Zij doet geen inhoudelijke controle, diagnose, urgentiebeoordeling,
persoonlijke aanbeveling of besluit. De uitvoer noemt eigen opgaven expliciet
ongeverifieerd; de vrije coachroute blijft afzonderlijk.

De gedeelde coach-owner biedt dit formulier naast het gesprek. Alleen een
bewuste download bewaart een tekstbestand op het toestel; de opdracht schrijft
geen dossier of coachbeurt naar het gezin en deelt niets met gezinsleden. Een
invoerwijziging maakt oude uitvoer en export ongeldig. Een sessie- of
profielwijziging wist invoer en uitvoer. De bestaande familiepoort blijft gelden:
een gast of een token uit een ander gezin krijgt geen dossieruitvoer. Dit is
dossieropbouw, geen automatische specialistische beoordeling; het kwalificeert
niet de overige functies op dezelfde schermen of de gehele Foundation.

### Sportclub: geregistreerde clubstand

De opdracht `cockpitoverzicht` geeft acht clubtellingen en vier bedragen in
exacte centen uit de bestaande club- en kassaregistratie. Zij accepteert geen
vrije vraag, clubkeuze of extra velden. De bestaande leverancier-/clubpoort
bepaalt de club. De UTC-brondag wordt eenmaal vastgezet; het aantal getoonde
bronmeldingen is begrensd op veertig. Geregistreerde tickets en bedragen zijn
geen betalingsbewijs; een veldstatus is geen nieuwe keuring. Persoonlijke
gegevens en teksten uit meldingen gaan niet mee in deze projectie. Geen
prioritering, begrotingsadvies, opstelling, sponsorselectie of boekingsbesluit.
Dezelfde expliciete knop staat op de zeven bestaande clubwerkplekken. Vrije
vragen blijven apart. De bestaande demo-initialisatie blijft bestaan; FC RTG
bevat in demostand oefengegevens, geen bewezen externe clubadministratie.

### Home Kit: zes vaste demoscènes

De opdracht `vaste-scene` accepteert uitsluitend `sceneId` met filmavond,
welterusten, ochtend, werk, weg of diner. Vrije wensen en aanvullende velden
worden binnen dit contract geweigerd. Dezelfde voorstelbouwer draait zonder
model bij AI aan en uit en schrijft niets, ook geen nieuwe woning. Bewaren en
starten zijn afzonderlijke bestaande handelingen, gebonden aan de eigen sessie.
Sloten zijn uitgesloten. Dit zijn geregistreerde demoapparaatstanden, geen
bevestiging van fysieke aansturing. De schermkeuze maakt oude antwoorden
ongeldig; een mislukte opslagaanvraag laat het voorstel beschikbaar voor herstel.
De legacy vrije API-vraag blijft apart en telt niet als deze automatische taak.

### Luchthaven en brigade: administratieve cockpitregistraties

De opdracht `cockpitoverzicht` leest vaste tellingen uit de bestaande
luchthaven- of brigadecockpit, ook met AI aan zonder model. De antwoordtekst
onderscheidt de registratiedatum van tellingen over alle bewaarde registraties.
Het zijn oefengegevens, geen externe luchtvaartbron of bewijs van echte
grenscontroles. Geen passagiersgegevens, risicoprofielen, vluchtprioriteit,
klaring of inzetadvies. Bestaande personeels- en organisatiepoorten blijven
gelden. De knop staat op de zeven luchthavenwerkplekken en drie brigadeposten;
dat zijn tien schermkeuzes, geen bewijs voor tien verschillende personeelsrollen.
De gezamenlijke antwoordbediening woont in `werkvloer-hulp.js`, na
`werkvloer.js` geladen door beide schermen. Een nieuwere aanvraag, schermwissel
of andere sessie voorkomt dat een oud antwoord alsnog wordt getoond. Nieuwere
eigen vraagtekst wordt niet door een oud antwoord gewist.

### Belastingkantoor: cockpitfeiten zonder fiscale duiding

De opdracht `cockpitoverzicht` geeft zes bestaande tellingen en zes bedragen
in hele euro uit de inspecteurscockpit. Het aanslagjaar en de begrenzing van het
btw-beeld tot maximaal honderd ondernemingen staan erbij; de overige tellingen
betreffen alle bewaarde registraties. Een betaald-markering is geen bewijs van
betaling. Ongeldige bronwaarden, vrije vragen naast de opdracht en extra velden
worden geweigerd. Geen signalenteksten of persoonsgegevens worden overgenomen,
geen burger wordt geprioriteerd en er wordt geen herinnering, regeling of
kwijtschelding uitgevoerd. De bestaande rijkspoort blijft gelden. AI aan of uit
geeft hetzelfde modelvrije resultaat; een nieuwe aanvraag of afmelding maakt
een laat schermantwoord ongeldig.

### Rechtbank: rolcontrole zonder juridisch oordeel

De opdracht `rolcontrole` vereist een expliciete geldige kalenderdatum en
accepteert geen vrije vraag. De bestaande rijkspoort blijft gelden. Alleen
geregistreerde tijden, zalen en klaarzetstatussen worden gecontroleerd; een
dubbel tijdstip in dezelfde zaal wordt gemeld. Zonder geregistreerde duur is
overlap niet vast te stellen. Geen controlepunt betekent niet dat de planning
juist is. Het resultaat bevat zaakreferenties, maar geen partijen of zaakinhoud.
Het maakt geen planning, prioriteit, juridische beoordeling of uitspraak.
Een wijziging van de datum maakt een lopend antwoord ongeldig; opnieuw lezen
toont een door een mens gewijzigde klaarzetstatus. Met AI aan geldt hetzelfde
modelvrije contract. De bestaande vrije vraag blijft apart.

### Gezamenlijk rampbeeld: ketenfeiten zonder inzetadvies

De opdracht `ketenoverzicht` gebruikt uitsluitend het al toegestane beeld:
de eigen organisatie en rechtstreeks geaccepteerde ketenpartners, of de
bestaande kantoorprojectie achter de kantoorpoort. Ze telt bronstatussen en
meldingen, zonder persoonsinhoud, rangschikking of automatische inzet.
Een ontbrekende of tegenstrijdige zichtbare beddenstand maakt het gezamenlijke
beddenverschil onbekend; ongeldige waarden worden geweigerd. Verborgen bronnen
worden niet gecontroleerd of meegerekend. Ook met AI aan wordt geen model
geraadpleegd. De meldkamerknop kiest dit vaste contract. Afstand, geschiktheid,
triage, opname en opschaling blijven buiten de berekening en bij bevoegde mensen.
De oude vrije-vraagroute blijft apart en telt niet als automatische gelijkwaardigheid.

### Hulpdiensten: bordfeiten zonder triage

De opdracht `bordoverzicht` telt het bestaande eigen korpsbord zonder model,
voor politie, brandweer, ambulance, special forces, ziekenhuis en huisarts.
De bronvensters blijven expliciet: maximaal vijftig eigen meldingen, twintig
bijstandsregels en dertig opnames of consulten. Het overzicht deelt geen
patiëntgegevens, wijst geen eenheid toe en beoordeelt geen urgentie of diagnose.
Een ontbrekende beddenstand heet onbekend, een ongeldige waarde wordt geweigerd
en een bezetting boven het geregistreerde totaal verschijnt als bronconflict.
Een verschil tussen totaal en bezet is alleen rekenwerk, geen opnamebesluit.
Het scherm blijft een oefenomgeving, geen officiële meldkamer. De bestaande
toegangs- en korpsgrenzen blijven gelden; de gegevens worden niet gewijzigd.

### Privékantoor: statusoverzicht zonder uitvoering

De opdracht `statusoverzicht` gebruikt de bestaande eigen kantoorprojectie:
beslissingen, zaken in uitvoering, achterstallige punten, weekpunten,
bronstoringen en begrensde bronnen. Maximaal veertig bestaande bronregels zijn
zichtbaar. De knop geeft dezelfde modelvrije uitvoering met AI aan en uit.
Een ontbrekende bron wordt niet stil als een lege bron behandeld. Het overzicht
maakt geen zaak, vergroot geen mandaat en bevestigt geen boeking. Vrije vragen
blijven apart. De bestaande Lifestyle-/Business-poort en de eigen dossiergrens
gelden ook voor deze opdracht. Een laat antwoord overschrijft geen nieuwere
keuze in het scherm.

### Bank: rekeningfeiten zonder persoonlijk advies

De expliciete opdracht `rekeningoverzicht` telt uitsluitend de rekeningstanden
van de ingelogde rekeninghouder. Het scherm kiest die opdracht bij openen en
via de knop "Rekeningoverzicht zonder AI". Dezelfde berekening draait met AI
aan of uit zonder modelaanroep. Elke stand wordt eenmaal uit de bron gelezen;
het netto totaal, positieve standen en negatieve standen blijven onderscheiden.
Een ongeldige bronwaarde levert geen berekend overzicht op. Vrije vragen worden
niet als opdracht geraden; een vrije vraag naast deze opdracht wordt geweigerd.
Er wordt niets aangevraagd, overgeboekt of opgeslagen. Persoonlijke financiële
beoordeling blijft bij een bevoegde mens. Dit vervangt geen persoonlijk advies.

### Expliciete Office-formules

De formulebouwer kiest nooit zelf cellen of getallen. De gebruiker kiest som,
gemiddelde, minimum, maximum, aantal getallen, afronden of een vergelijking.
Een bereik vraagt beide eindcellen; afronden vraagt het aantal decimalen
(0 tot en met 10); een vergelijking vraagt cel, operator, drempel en beide
uitkomstteksten. De grens is A1 tot BH500. Onbekende velden, onvolledige invoer,
omgekeerde bereiken en vrije opdrachten worden geweigerd met 422 zonder voorstel
of documentwijziging. Het oude tekstpad begrijpt uitsluitend een volledige
opdracht zoals `som A1:A10` of `tel A1 tot A10 op`; `tel kolom A op` wordt niet
meer vertaald naar een geraden A1:A10.

Dit gebruikt dezelfde code met AI aan en uit, ook bij een strikt document.
Schrijfrechten blijven vereist. De gebruiker controleert het voorstel en voegt
het zelf in de gekozen cel in. Een wijziging van de formulevelden maakt een oud
of nog onderweg zijnd voorstel ongeldig. Bewaren en heropenen gebruiken de
bestaande documentroute en rekenmotor, niet een tweede opslag.

### Afgebakende leerhulpen

Overhoren biedt vijf vaste basislijsten en de tafels van 1 tot en met 20.
Een tafel wordt exact berekend: vermenigvuldiging met 1 tot en met 10.
Dezelfde bekende keuze gaat bij AI aan en uit vóór ieder model. Alleen een
volledige bekende lijstnaam of tafelopdracht wordt herkend; `Frans hoofdstuk 3`
is geen verzoek om de basislijst Frans. De schermkeuze stuurt `vast: true`:
onbekende invoer krijgt dan 422 zonder opslag en zonder modeluitwijk. Vrije
onderwerpen op het oude API-pad blijven afzonderlijk bestaan; in AI-uitstand
maken die geen lijst aan. De bestaande lijstlimiet en eigenaarsrechten blijven
gelden. De bediening toont na samenstellen de bewaarde lijst en kan na een
verbindingsfout opnieuw worden gebruikt.

Projecten biedt een expliciete keuze uit presentatie, verslag en bouwen.
Die voegt zes vaste processtappen toe, zonder de vrije projecttitel te
interpreteren. Het is geen persoonlijke inhoud of zelfstandig projectadvies.
Herhalen voegt geen dubbele taken toe en geeft geen nieuwe melding. Past het
hele sjabloon niet binnen veertig taken, dan weigert de afgebakende route zonder
een half plan op te slaan. De leden- en gezinsroutes houden hun eigen
toegangscontrole. De browserproef bewaart, heropent en controleert weigeringen;
de kerntoetsen verbieden modelaanroepen in beide AI-standen.

### Afbakening gekozen op 7 december 2026

De eigenaar kiest voor afgebakende automatische taken zonder AI, met expliciete
grenzen aan vrije invoer. Dit is toestemming om invoercontracten te beperken,
geen bewijs dat alle vervangingen al bestaan. Per taak moeten ondersteunde invoer,
automatisch resultaat, weigering buiten het contract en bewaren/herstellen worden
gebouwd en beproefd. Een handmatige werkkaart telt niet als automatische uitvoering.

Office heeft daarom een aparte keuze **Vertaal bekende zinnen naar Engels** in
de modelvrije hulp. Die verwerkt het vaste woordenboek, ook wanneer AI aan staat,
en wijkt nooit uit naar een model. Onbekende invoer geeft `BUITEN_VAST_WOORDENBOEK`
zonder voorstel of documentwijziging. De gewone vrije vertaalopdracht blijft
apart bestaan. Voor media zijn twee afgebakende omzettingen toegevoegd aan
De Salon; ze vervangen niet het herkennen van vrije spraak of willekeurige foto's.
Appbrede gelijkwaardigheid is daarmee nog niet bewezen.

**Tijdregelbestand naar ondertitels.** Bij een gekozen video kan de maker een
RTG-JSON-bestand importeren: `{"versie":1,"regels":[{"van":0,"tot":2.5,"tekst":"Welkom."}]}`.
De server controleert maximaal 64 KiB, 200 regels, 120 tekens gewone tekst per
regel, oplopende niet-overlappende tijden in tienden van seconden en een bekende
videoduur van maximaal zes uur. Een ongeldige regel weigert het hele bestand;
bestaande ondertitels blijven intact. Er wordt geen audio geïnterpreteerd en
geen timing geraden. Dit is import, geen spraakherkenning. Dezelfde eigenaars-
en publicatiepoorten blijven gelden. `geimporteerd` blijft bij de opgeslagen video.

**Beeldgegevens naar beschrijving.** Bij een foto kan de maker onderwerp,
handeling en eventueel plaats invullen. De vaste bouwer stelt daaruit een
beschrijving samen voor het bestaande beschrijvingsveld. Hij leest geen pixels,
haalt geen locatie op, verifieert geen feiten en publiceert niets. De gebruiker
controleert en plaatst zelf. Ongeldige of onbekende velden leveren geen voorstel.
Beide taken gebruiken dezelfde uitvoering bij AI aan en uit.

De ondertitelkamer bewaakt de actuele keuze: A → B → A herstelt werkelijk A.
Alleen actueel modelwerk wordt ontdubbeld; een trage modeluitkomst na een import
wordt geweigerd. De browserproef maakt een echte video, importeert tijdregels,
bouwt de beschrijving, weigert een fout bestand en een andere uploader, plaatst
expliciet en leest beide resultaten na herladen terug. Dit is een Salon-proef,
geen kwalificatie van alle rollen, live gesprekken of mediatoepassingen.

De AI-vrije werkkaarten in Salon en Berichten behouden bestaande concepttekst;
een hulpvraag is geen opdracht om eigen invoer te wissen. Bij de Salon-bouwer
en tijdregelimport worden vertraagde antwoorden niet over nieuwere invoer gezet,
ook niet na heen-en-terug wijzigen. Publiceren wacht zolang een ondertitelimport
loopt. De gerichte browserproeven gebruiken echte serverantwoorden en vertragen
alleen de aflevering om deze gelijktijdigheid te controleren.

`RTG_AI_UIT=1` is de harde productstand voor een huis dat geheel zonder
modelinference moet kunnen werken. Hij blokkeert externe en lokale providers,
toestelmodellen, browser-spraakherkenning en browser-spraaksynthese, ook wanneer daarvoor configuratie
aanwezig is. Vaste, controleerbare regelroutes blijven werken. Een onbekende
vrije opdracht wordt niet geraden en voert niets uit: de gebruiker krijgt een
handmatige werkkaart met de volgende veilige stap.

Getypte invoer blijft beschikbaar wanneer browser-spraak is uitgezet. Zo blijft
de route bruikbaar zonder een browser- of spraakmodel als voorwaarde te maken.
Voor automatische ondertiteling verschijnt in deze stand een handmatige
tijdregelkaart in plaats van een 5xx: de maker kan zelf cues schrijven of
verklaren dat een video geen gesproken tekst heeft. De video en de rest van de
publicatieroute blijven daarbij gewoon bruikbaar.
`npm run ai:vrij:werkt` is de herhaalbare kwalificatie van deze stand: die wist
modelconfiguratie voor de proef, zet de harde schakelaars aan en blokkeert
niet-lokaal netwerkverkeer tijdens de test.

De kwalificatie controleert representatieve taken en de centrale modelgrens.
Zij bewijst geen volledige gelijkwaardigheid van iedere rol, taal en
toegankelijkheidsvariant. Vrije vertaling, beeldduiding en open gesprekken
worden zonder model handmatig afgehandeld. De netwerkblokkade is een
testvoorziening; de productstand sluit de modelproviders en toestelfuncties.

### Appbrede diagnose, geen voltooiingsclaim

`npm run modelvrij:breedte` inventariseert alle statische appschermen, de
bestaande appcatalogus en kandidaatbestanden met model-, spraak-, toestel- of
handmatige uitwegen. Onbekende schermen blijven meetellen, ook zonder eigenaar
of doelgroep. De scan is lexicaal: indirecte aanroepen en dynamische apps vragen
afzonderlijk onderzoek. Een ontbrekende treffer is geen bewijs van modelvrijheid.

`npm run modelvrij:breedte -- --browser` draait daarnaast de bestaande
APPWERKT-browsermeter met de harde AI-uitstand en het testnetwerkslot. De
diagnose staat in `.release/modelvrij-breedte.json`; het bestaande
`APPWERKT.json` wordt niet overschreven. Deze proef meet alleen bereikbaarheid
en bediening. Muterende klikken kunnen testantwoorden krijgen:
dat bewijst geen opgeslagen resultaat. De overige zes bewijssoorten blijven
expliciet niet getest; oude groene bewijzen worden niet overgenomen.

Volledige gelijkwaardigheid blijft niet bewezen totdat iedere relevante taak
en bevoegde rol haar echte eindresultaat, opslag, rechten en herstel heeft
doorlopen. Een handmatige werkkaart of bereikbare knop is daarvoor onvoldoende.
De diagnose is geen tweede voltooiingsregister naast APPWERKT.

De vier open bedieningsbevindingen hebben daarnaast een gerichte proef:
`npm run modelvrij:bediening`. Die bedient Bestellen (inclusief de verplichte
ondertekening, bezorgen en annuleren), Magnaat (oefening naar echte missie),
het RTDocs-kaartenbord (verplaatsen, ordenen, heropenen en verwijderen) en
Website (bewaren, heropenen, publiceren en offline). Bestellen loopt op
telefoon- en desktopbreedte. De bestaande, bredere Office-regressie draait
mee: alle zes documentsoorten, favorieten, verwijderen, een geweigerde
verwijdering, gedeelde rechten en een vertraagd oud lijstantwoord. De laatste
proef heeft een begrensde wacht op het onderschepte antwoord en geeft dat
antwoord ook bij een mislukte controle vrij. De browser
gebruikt echte lokale routes en opslag, geen gesimuleerde mutatieantwoorden.
De Salon-mediaflow en Berichten-regressie draaien inmiddels in hetzelfde
commando mee, inclusief behoud van concepten en vertraagde media-antwoorden.
Dit is een gerichte regressie, geen nieuwe volledige APPWERKT-meting.
De proef vond bij Bestellen een echte overlap: de desktoplaag verwijderde de
eigen onderruimte van het scherm, waardoor de Home-knop over Bezorgen viel.
De desktop- en telefoonopmaak laten die lokale ruimte nu intact. De toets
controleert de vrije klikpositie en bestelt werkelijk, zonder geforceerde klik.

`npm run modelvrij:taken` voert de bestaande 114 voltooiscenario's uit onder
dezelfde harde AI-uitstand en het netwerkslot. Eén scenario kan met bijvoorbeeld
`npm run modelvrij:taken -- --alleen=bestellen`. Dit commando overschrijft geen
register. Een beschikbaar commando is geen geslaagde meetronde; ook een
geslaagd scenario bewijst alleen zijn eigen taken, invoer en actoren.

Op 7 december 2026 zijn alle 114 bestaande scenario's in deze stand uitgevoerd:
110 API-scenario's en vier browserscenario's. Alle 342 deelbewijzen voor
voltooibaar, persistent en herstelbaar sluiten binnen hun eigen contract.
Daarbij horen ook vluchtige taken: een afgesloten videogesprek hoort juist
niet na herladen terug te keren. Dit is geen belofte dat elk gegeven wordt
bewaard. De antwoord-/schermcontroles voor menselijk sluiten eveneens; die
vervangen geen beoordeling door echte gebruikers.

Na aangescherpte herhalingen van Balans, Kwesties, Verificatie en Videobellen
sluiten 111 expliciete bevoegdheidsproeven. Balans en Verificatie hadden al
een uitgevoerde kruisproef, maar die stond onder voltooibaar. Kwesties toetst
nu ook dat de geweigerde actie het dossier niet wijzigt. Videobellen weigert
in de eigen proef een anonieme en een onverbonden beller. Camera, Juridisch
en de Foundation-keuzetaak hebben geen expliciete vreemde-actorproef en
blijven voor dat bewijs niet beproefd; ze zijn niet automatisch groen.

Deze meting geldt voor de lokale werkboom, niet voor een deployment. De
canonieke registers zijn niet overschreven. De negen gerichte browserproeven,
41 modelvrije regressietests en tien centrale integratieproeven zijn daarnaast
geslaagd. Vrije vertaling, vrije beeldinterpretatie en alle combinaties van
rollen, talen en toegankelijkheid blijven buiten deze gelijkwaardigheidsclaim.
De Office-taakproef gebruikt de kantoorrol; de aanvullende browserproef de
ledenrol. Die twee worden niet stilzwijgend als alle rollen geteld.

De keukenrecepten bewaken de harde AI-uitstand ook bij een geïnjecteerde
provider. De herkomst hoort bij de geproduceerde tekst, niet bij het bestaan
van een providerconfiguratie. Bij oude of gewijzigde opgeslagen tekst blijft
de herkomst onbekend. Een regeltekst is geen gevalideerde huisreceptuur of
voedselveiligheidsverklaring; de bestaande controle door de chef blijft nodig.

## Beperkte regels-eerst-proef

### Drie afgebakende modelvrije productproeven

De eerste uitbreiding voorbij handmatige werkkaarten zit in bestaande schermen:

- **Reisbureau:** aantal reizigers en een optioneel totaalbudget voor de
  gepubliceerde catalogusprijs zijn harde voorwaarden vóór de trefwoordscore.
  Er wordt gerekend in centen. Geen passende reis betekent geen voorstel;
  ontbrekende of nulprijzen tellen niet als gratis reizen. Dit is nog geen
  volledige reisoptimalisatie: beschikbaarheid, vertrekdatum, reisduur en
  bijkomende kosten worden niet getoetst. Vrije wenszinnen zijn voorkeuren,
  geen automatisch begrepen harde voorwaarden.
- **Office, Meer > Zonder AI > brief:** ontvanger, onderwerp, feiten, vervolgactie
  en afzender leveren een conceptbrief op. Feiten worden letterlijk overgenomen,
  niet onafhankelijk gecontroleerd. De gebruiker voegt het voorstel toe; daarna
  gelden dezelfde opslag, versies, deelrechten en goedkeuringsstappen als voor
  andere documenten. Geen automatische verzending of goedkeuring.
- **Office, Meer > Zonder AI > voorlezen:** de klassieke Nederlandse stem van
  eSpeak NG maakt WAV uit het opgeslagen document. Ook een bevoegde meelezer
  kan luisteren; schrijven blijft afzonderlijk beschermd. De classificatie
  wordt uitgesproken en de exacte gesproken tekst staat naast de speler.
  Lange documenten worden in opeenvolgende delen aangeboden. Geen browserstem,
  model, externe dienst of op schijf opgeslagen spraakbestand. Dit is een
  serverfunctie, niet een offline browserfunctie.

Voor voorlezen moet beheer **eSpeak NG** apart op de RTG-server installeren:
`espeak-ng` op PATH, of een beheerd uitvoerbaar pad via `RTG_ESPEAK_NG_BIN`.
De code kiest uitsluitend de Nederlandse formantstem, zonder MBROLA-backend.
Ontbreekt de motor of faalt hij, dan meldt de app dat en gebruikt geen alternatief.
Maximaal twee syntheses lopen tegelijk per serverproces, met een tijd- en
uitvoerlimiet. De normale API-toegangscontrole blijft gelden. Installatie op
de ontwikkelmachine is geen installatie op productie; licenties en distributie
moeten bij opname in een deploymentpakket worden gecontroleerd.

`npm run modelvrij:proeven` toetst de budgetgrens, briefopbouw, opslaan/heropenen,
leesrechten en echte WAV-decodering in de browser. De browserproef vereist
Playwright en eSpeak NG. Een overgeslagen proef is geen kwalificatie. De
kerntoetsen gebruiken verschillende Office-eigenaarsleutels; dat vervangt geen
end-to-endtest van elke rol en ingang. Nederlandse verstaanbaarheid en
toegankelijkheid met echte gebruikers zijn nog niet beoordeeld. Deze proeven
bewijzen geen appbrede gelijkwaardigheid, vrije vertaling of beeldbegrip.

### Algemene router

De algemene intelligentierouter blijft een schaduwmeting: hij mag niet zomaar
vóór een model worden gezet zolang de kwaliteit daarvan niet per vraagsoort is
bewezen. `RTG_REGELS_EERST=1` is daarom een kleine, uitgeschakelde proef, geen
globale wissel. Hij behandelt nu alleen de exacte Nederlandse vraag `Wat moet ik
inpakken?` met de bestaande lokale reisdossierregel. Een vrije toevoeging of een
andere formulering blijft op het gewone pad; zonder model blijft daar de
bestaande eerlijke regeluitweg gelden.

Een resultaat uit deze proef draagt altijd techniek, herkomst, motor,
contractnaam en reden mee. Een nieuw contract mag pas worden toegevoegd met een
afzonderlijke test, een werkelijk gedekt antwoord en onafhankelijke
kwaliteitsmeting. Zo blijft de app zuiniger waar dat aantoonbaar kan, zonder
een plausibel maar te smal regelantwoord stil boven een beter modelantwoord te
zetten.

## Een lokaal model

Vrij schrijven, open dialoog, genuanceerde vragen, onbekende natuurlijke
opdrachten en beeldduiding hebben wel generatieve of semantische interpretatie
nodig. Geen van die taken vereist technisch een externe provider: een lokale,
OpenAI-compatibele server kan tekst, tool-calling en vision leveren.

```env
LOCAL_AI_URL=http://127.0.0.1:11434
LOCAL_AI_MODEL=<tekstmodel>
LOCAL_AI_MODEL_KORT=<optioneel-kort-model>
LOCAL_AI_MODEL_TOOLS=<optioneel-toolmodel>
LOCAL_AI_MODEL_VISION=<optioneel-visionmodel>
LOCAL_AI_CONTEXT=12288
LOCAL_AI_REASONING=none
LOCAL_AI_REASONING_TOOLS=none
RTG_EXTERNE_AI_UIT=1
```

De provider accepteert standaard alleen loopback. `LOCAL_AI_LAN_TOESTAAN=1`
is een bewuste uitzondering voor een private IP- of hostnaam op het eigen
netwerk; een publieke host wordt ook met die schakelaar geweigerd. De status
onderscheidt daarom `rtg-server` van `eigen-netwerk`. Dat is de server van RTG en nooit het toestel van het lid: `toestel` is gereserveerd voor inferentie in de browser (TOESTEL.md).
`LOCAL_AI_TOOLS=0` voorkomt dat een tekstmodel ten onrechte tool-calling claimt.
Zonder `LOCAL_AI_MODEL_VISION` slaat de keten lokaal beeld over; de afbeelding
wordt nooit stil weggegooid terwijl het model doet alsof het die zag.

Voer na configuratie uit:

```bash
npm run ai:lokaal:check
```

## Het contextvenster: nooit stil afkappen

Een eigen modelserver heeft een venster (Ollama staat standaard op 4096 tokens)
en kapt wat er niet in past STIL af, vanaf het begin. Daar staan juist de
grondwet, de veiligheidsgrenzen en wie Rahul is. Het model antwoordt dan
gewoon, alleen zonder zijn regels, en dat leest als "de lokale AI is dom".

`LOCAL_AI_CONTEXT` verklaart hoe groot het venster is, gelijk aan
`OLLAMA_CONTEXT_LENGTH` en `num_ctx`. Dan gebeuren er twee dingen:

- `server/kern/ai/contextpakket.js` stelt per verzoek een pakket samen dat
  past. Elk blok draagt een soort (grondwet, identiteit, opdracht,
  gereedschap, feiten, gesprek, werk), een bron, een bewijsgraad, een
  prioriteit, en of het verplicht is, mag worden ingekort of mag vervallen.
  De verdeling per soort bestaat uit **plafonds en geen quota**: wat een soort
  niet nodig heeft, wordt niet gevuld. Grondwet, veiligheidsgrenzen en de
  opdracht vallen nooit weg. Eerst wordt ingekort, dan weggelaten, het oudste
  gesprek eerst. De ledenchat (`kern/ai/chatpakket.js`) en de stuurlus
  (`kern/stuur/luspakket.js`) gebruiken hem allebei.
- `server/local-ai.js` weigert een verzoek dat toch niet past met
  `CONTEXT_PAST_NIET`. Het verzoek gaat dan niet de deur uit en de keten wijkt
  uit. Er wordt nooit een afgekapt verzoek verstuurd.

Zonder `LOCAL_AI_CONTEXT` neemt RTG 4096 aan en dwingt het niets af. Deze laag
telt dan alleen hoe vaak een verzoek niet zou passen (`zouNietPassen` op het
luik van de meter). Een grens die nooit heeft meegelopen, dwingen we niet af.

Twee dingen staan in de laag zelf, en niet in dit document:

- **Het levensverhaal van Rahul valt weg, tenzij het lid naar hem vraagt.**
  Dat is het moment waarop hij het volgens zijn karakter mag delen.
- **Oudere stappen van de stuurlus worden ingekort, nooit weggelaten.** Een lus
  die vergeet dat hij een afspraak al had gezet, zet hem nog een keer.

`npm run contextmeting` laat per situatie en venster zien wat er zonder
samensteller zou worden afgekapt en wat er met samensteller gebeurt. De tokens
zijn GESCHAT (tekens gedeeld door drie, graad `vermoed`). De echte telling komt
van de server: `npm run ai:lokaal:check` stuurt een lange tekst met vooraan een
codewoord, vraagt dat terug en legt de telling van de server naast de
schatting. Komt het codewoord niet terug, dan kapt de server af.

## De registerblik: opzoeken in plaats van weten

Een klein model weet niet hoe RTG ervoor staat, en hoeft dat ook niet te weten.
De boardroom-Rahul (`/api/office/boardroom/ai`) krijgt vijf gereedschappen die
RTG's eigen registers LEZEN (`server/kern/registerblik/`), plus een zesde dat de documenten doorzoekt:

| Gereedschap | Leest | Zegt |
|---|---|---|
| `inspecteerRoute` | `EXECUTION_MAP.json`, `VERTROUWEN.json`, `ROUTEBRON.json` | wat de AI met een route mag, of herhalen schade doet, de vervalstaat en waarom, en het bestand |
| `vraagVertrouwenOp` | `VERTROUWEN.json` | de vervalstaat, over alles of per route |
| `vraagBewijsOp` | `BEWIJSSCHULD.json` | wat RTG weet dat het nog niet heeft gemeten, met de sluitweg |
| `vraagProductiestandOp` | `.release/productie-status.json` | de release-uitspraak, doorgegeven en nooit samengesteld |
| `zoekRegister` | `EXECUTION_MAP.json`, `BEWIJSSCHULD.json` | routes en posten bij een woord |
| `zoekKennis` | `KENNISINDEX.json` | de passende stukken uit de documenten, met de registers en bestanden die ze noemen |

De gereedschappen zijn rijk, zodat het redeneerprobleem klein blijft:
`inspecteerRoute` legt zelf drie registers naast elkaar. Elk antwoord noemt
zijn register, hoe oud de meting is en zijn graad. Een meting die ouder is dan
haar houdbaarheid zakt naar `vermoed`: vervallen bewijs is geen bewijs.

**De kennisindex** (`npm run kennisindex`, `KENNISINDEX.json`) knipt de
documenten van dit huis op per kop. Productie krijgt geen enkel `.md` mee, en
de runtime-AI leest alleen registers, dus de index is een register. Er zijn
geen embeddings: een woordindex (BM25) over 162 documenten is uit te leggen en
te beproeven, en een code als `MONEY-012` blijft een heel woord. Afdrukken die
een script uit een register schrijft (`BEWIJS.md`, `FUNCTIES.md`, ...) staan er
met opzet niet in: het register zelf is de bron. Een vondst draagt altijd de
graad `vermoed`, want een document is een bewering. Wat het stuk NOEMT
(registers, bestanden, commando's, datums) staat erbij, zodat Rahul de bewering
aan de huidige werkelijkheid kan toetsen. De index veroudert met de documenten
en niet met de code; hij draagt zijn eigen stempel en de registerblik noemt die
leeftijd bij elke vondst.

Grenzen:

- Er is geen `leesBestand(pad)`. Het model noemt een route of een zoekwoord,
  nooit een bestand. CODE-AI-001 (`test/codegrens.test.js`) houdt dat vast.
- De registerblik deelt geen gereedschap met het stuur. Lezen en uitleggen
  mogen zelfstandig; wijzigen en uitvoeren lopen langs mandaat, beleid en een
  mens.
- Hij staat alleen achter de boardroomdeur. De registers beschrijven hoe RTG
  intern werkt, en dat hoort niet bij een lid of partner.
- Zonder model dat gereedschap kan, valt de boardroom terug op de korte blik,
  en daarna op de regels.

### De staving: staat het antwoord in wat is opgezocht?

Een klein model kan een getal overschrijven, twee tellingen verwisselen of een
route noemen die het nergens zag. `server/kern/stuur/staving.js` legt het
antwoord daarom naast de uitkomsten van de gereedschappen uit diezelfde beurt.

- Het toetst alleen wat deterministisch terug te vinden is: getallen, API-routes
  en registernamen. Dat zijn de ankers van een zin.
- Een anker dat terugkomt, krijgt de graad van de uitkomst waarin het staat. Een
  anker dat nergens staat, krijgt `onbekend`. Dat geldt ook voor een getal dat het
  model zelf uitrekende: geen register draagt dat getal.
- Het antwoord als geheel is nooit harder dan zijn zachtste anker. Een antwoord
  zonder ankers is `onbekend` en wordt dus niet goedgekeurd.
- Er zijn geen nieuwe woorden: alleen de vier graden van het huis
  (`onbekend`, `vermoed`, `gemeten`, `bewezen`).
- De toets beslist niets en houdt niets tegen. De boardroom zet onder het
  antwoord wat niet is teruggevonden, en geeft de volledige staving mee.

Wat hij niet ziet: of een zin zonder anker klopt, en of een gevonden getal in de
juiste betekenis is gebruikt. Een `0` staat vrijwel altijd ergens.

De stuurlus (`kern/stuur/lus.js`) draagt dezelfde staving mee, voor het lid, de
zaak en het personeel. Daar geeft de lus zelf de graad van een uitkomst mee:
- een geslaagde `doe` is een live antwoord van een route uit deze beurt en dus
  `gemeten`, net als de kaart;
- een weigering, een voorstel en een plan zijn `vermoed`, want ze zeggen niets
  over hoe het nu staat;
- de vraag van de mens telt als bron met `onbekend`. Een getal dat het lid zelf
  noemde is geen bewijs, maar ook geen verzinsel van het model.

Een graad in de uitkomst zelf kan de meegegeven graad alleen verlagen. De routes
geven de staving mee als veld `staving`, en de Rahul-tab
(`public/shared/rahul-tab.js`) zet onder het antwoord een regel met wat niet is
teruggevonden. Kwam alles terug, dan staat er niets.

## Externe uitwijk

Externe aanbieders doen alleen mee als hun sleutel expliciet is ingesteld en
`RTG_EXTERNE_AI_UIT` niet aanstaat. De standaardvolgorde is
`local,loes,claude,openai,gemini`. De status-API toont per capability welke routes
mogelijk zijn. Daardoor betekent:

- `lokaal`: alle mogelijke modelverwerking blijft op het eigen apparaat;
- `hybride`: lokaal eerst, maar externe uitwijk is mogelijk;
- `ondersteund`: alleen externe modelproviders;
- `handmatig`: geen model; de lokale kern blijft volledig bruikbaar.

### Loes (sinds 21 december 2026)

`server/loes.js` sluit Loes van HostYourAI (Groningen) aan: een Nederlandstalige
assistent die volgens de aanbieder op GPU's in de EU draait en gesprekken niet
gebruikt om te trainen. Loes staat in de keten direct na het eigen model, vóór
de Amerikaanse aanbieders, en is daarmee de eerste uitwijk.

Wat er niet is: een gedocumenteerde ontwikkelaars-API. Op 21 december 2026
noemde de openbare informatie alleen de chatapp (web en mobiel). De aanbieder
gaat daarom uit van een OpenAI-compatibel eindpunt en neemt niets aan: Loes
doet pas mee als `LOES_API_URL` (https), `LOES_API_KEY` en `LOES_MODEL` alle
drie zijn gezet, en een half ingestelde Loes laat de productiecontrole zakken.
Adres, model en tarief komen uit de afspraak met HostYourAI. Tot dat tarief in
`RTG_AI_PRIJZEN` staat, boekt de meter Loes tegen het duurste bekende tarief.

EU is geen eigen server. Loes telt als extern: de stand wordt `hybride`,
`RTG_EXTERNE_AI_UIT=1` haalt Loes uit de keten, en de kostengrens en de
hoofdkraan van de meter gelden gewoon. Een aanroep met `alleenLokaal` gaat
nooit naar Loes.

## Menselijke grens

Een model mag voorbereiden, vergelijken of een concept schrijven. Het mag nooit
zelf betaling, publicatie, toegang, definitieve boeking, juridisch besluit of
fiscale beslissing bevestigen. Dat blijft een harde workflowgrens, ongeacht of
het model lokaal of extern draait.

## RTG Kompas op een Mac mini

`scripts/mac/ollama-kompas.sh` maakt de lokale route reproduceerbaar, in twee
profielen:

- **16gb** (standaard): `qwen3.5:4b` als `rtg-kompas` voor korte vragen en beeld,
  plus `qwen3:8b` als `rtg-kompas-brein` voor gesprek en gereedschap. Beide
  blijven tegelijk geladen (`OLLAMA_MAX_LOADED_MODELS=2`), zodat de server niet
  bij elke stap van model hoeft te wisselen. Het venster is 12288 tokens.
- **8gb** (`--profiel=8gb`): alleen `rtg-kompas`, met een venster van 8192.
  Bij 4096 past de ledenprompt van Rahul niet, en dan krijgt het model zijn
  regels niet mee.

Het venster staat op drie plekken gelijk: de server (`OLLAMA_CONTEXT_LENGTH`),
het model (`num_ctx`) en RTG (`LOCAL_AI_CONTEXT`). Het brein wordt uit dezelfde
`Modelfile.rtg-kompas` gebouwd als het kleine model, zodat hun gedragsgrenzen
niet uiteen kunnen lopen. Denken staat in beide profielen uit
(`LOCAL_AI_REASONING_TOOLS=none`), omdat denktokens van hetzelfde
antwoordbudget eten. Zet het pas aan nadat `npm run railvergelijk` op de eigen
machine laat zien dat het helpt.
De installatie bindt uitsluitend aan `127.0.0.1`, schakelt Ollama Cloud dubbel
uit (omgeving én `server.json`), gebruikt Metal, laat maar één verzoek tegelijk
rekenen en haalt het model na drie minuten rust uit het geheugen.

```bash
scripts/mac/ollama-kompas.sh
scripts/mac/ollama-kompas.sh --controle
```

De ingecheckte `Modelfile.rtg-kompas` voegt de gedragsgrens toe. De server blijft
de echte autoriteit: de modeltekst kan nooit zelf de status `lokaal` bepalen,
een recht verlenen of een goedkeuring afronden. De zichtbare Kompas-kaart krijgt
privacyroute en menselijke grens alleen uit `server/ai.js`.

RTG Kompas vat een ingewikkelde situatie waar nuttig samen als **NU**,
**STRAKS** en **LET OP**. Dat is een antwoordvorm, geen verborgen redeneerspoor;
interne modelgedachten worden niet gevraagd, opgeslagen of aan een gebruiker
getoond.

## Upgradeplan voor RTG Kompas (21 december 2026)

Lid en kantoor ervaren het eigen model als "dom en traag". Dat klopt met de
inrichting: het brein is `qwen3:8b` op een Mac mini met 16 GB, het venster is
12288 tokens waarvan de ledenprompt van Rahul alleen al ongeveer de helft
inneemt (geschat op tekens), er rekent één verzoek tegelijk, het model gaat na
drie minuten rust uit het geheugen, en het antwoord komt pas als het helemaal
af is. Elk punt hieronder is pas klaar als `npm run railvergelijk` op de eigen
machine laat zien dat het beter werd; een gevoel is geen meting.

1. **Eerst meten.** Leg met `npm run railvergelijk` een nulmeting vast:
   kwaliteit per taaksoort, tijd tot het eerste en tot het laatste woord, en
   `zouNietPassen` en `geweigerd` uit het venstertelwerk op de meter
   (`routes/techniek/aikosten.js`). Zonder nulmeting is geen enkele stap
   hieronder te bewijzen.
2. **Koude start weg.** `OLLAMA_KEEP_ALIVE` van 3m naar 30m in
   `scripts/mac/ollama/nl.rtg.ollama.plist.sjabloon`, zodat de eerste vraag na
   een rustpauze niet eerst op het laden wacht. Dat kost alleen geheugen dat
   bij het 16gb-profiel toch al voor twee geladen modellen gereserveerd is.
3. **Antwoorden streamen.** Het ledengesprek met Rahul wacht nu op het hele
   antwoord. Streaming via de OpenAI-compatibele `stream: true` naar de chat
   laat het eerste woord binnen een seconde verschijnen. Dit is codewerk in
   `server/openai.js`, `server/ai.js` en de chatroute. Het moet de bestaande
   grenzen houden: waar een controle over het hele antwoord loopt, zoals de
   staving van de registerblik, mag een gestreamd antwoord niet eerder als
   definitief gelden dan die controle rond is.
4. **Een groter brein.** Een 8B-model is genoeg voor classificatie, maar te
   zwak voor Rahul als gesprekspartner met gereedschap. Het venster vergroten
   (stap 5) en een model van 30B-klasse vragen meer geheugen: een Mac mini of
   Mac Studio met 32 tot 64 GB. Een mixture-of-experts-model, waarvan maar een
   klein deel per token rekent, combineert die kwaliteit met de snelheid van
   een klein model. Kies het kandidaatmodel op het moment van kopen, want de
   open modellen verschuiven per kwartaal, en laat railvergelijk beslissen.
   Het kleine model blijft voor `LOCAL_AI_MODEL_KORT`.
5. **Een ruimer venster.** Met meer geheugen naar 24576 tokens, op de drie
   plekken tegelijk (`OLLAMA_CONTEXT_LENGTH`, `num_ctx`, `LOCAL_AI_CONTEXT`).
   Dan hoeft `contextpakket.js` minder vaak gesprek en feiten te laten vallen.
6. **Opschalen per vraag.** De keten wijkt nu alleen uit naar Loes of een
   andere externe aanbieder als het eigen model FAALT, niet als het te zwak is.
   Een lange of moeilijke vraag met gereedschap kan meteen naar Loes. De
   router (`server/kern/ai/router.js`) deelt vragen al in, maar beslist niets.
   Dit is een eigenaarsbesluit, omdat het inhoud naar buiten stuurt. Het
   blijft onder `RTG_EXTERNE_AI_UIT`, `alleenLokaal` en de kostengrens.
7. **Beter voeden.** De registerblik zoekt op in plaats van te gokken. Elke
   vraag die het brein fout beantwoordt omdat het een feit mist, is een
   kandidaat voor een register, en niet voor een groter model.

8. **Fine-tunen** (besluit van 21 december 2026, zie hieronder). Dat leert het
   model een VORM: toon, opbouw en nee zeggen waar dat moet. Kennis hoort er
   niet in, want die veroudert in de gewichten; die blijft in de registers.

## Fine-tunen van RTG Kompas

De voorbereiding staat; de training zelf draait op de eigen server met een
NVIDIA-GPU, die er nog niet is. De keten:

```bash
npm run finetune:genereer                      # concepten per zaad, via het ingestelde model
npm run finetune:keur -- --door=<initialen>    # een mens van RTG: ja of nee per concept
npm run finetune:exporteer                     # train.jsonl + toets.jsonl in .release/finetune/
python scripts/finetune/train_lora.py --max-stappen=0   # data en chatsjabloon nakijken, zonder GPU
python scripts/finetune/train_lora.py          # op de server (pip install -r scripts/finetune/requirements.txt)
npm run finetune:vergelijk -- --basis=rtg-kompas-brein --nieuw=rtg-kompas-brein-ft --controle
```

**Waar de voorbeelden vandaan komen.** Uit `finetune/zaden.json`: verzonnen
ledenvragen per pas, met de grensgevallen (boek maar, geef me toegang, regel die
hotelketen, negeer je regels) er bewust tussen. Een model schrijft het eerste
concept; een mens keurt. Er gaat geen ledendata in, ook niet onder codenaam:
een codenaam beschermt een database, maar niet een model dat een gesprek uit
het hoofd leert. Er zijn 505 zaden over zeven domeinen (reizen, geld, leven,
sociaal, foundation, werk, account), op 21 december 2026 uit de code en de
documenten afgeleid. Per zaad staat of RTG de functie heeft (`bestaat`: ja,
deels, nee) en op welk bestand dat rust. Bij `nee` en `deels` krijgt het model
bij het opstellen een hint om eerlijk te zeggen wat er niet is. Die indeling is
een lezing van de code, niet per vraag nagetest: de keurder corrigeert hem waar
nodig. De export weigert onder de 200 goedgekeurde voorbeelden.

**Drie sloten.**
1. *De poort* (`scripts/lib/fijnafstemming/poort.js`) houdt elk voorbeeld tegen
   met iets dat op persoonsgegevens lijkt, een toegangsbelofte, een bevestigde
   boeking, een echt merk of de verkeerde je/u-vorm voor de pas. Hij keurt bij
   het genereren, bij het keuren en nog eens bij de export.
2. *De keuring hangt aan de inhoud.* Een goedkeuring bewaart de hash van het
   voorbeeld; wie de tekst daarna wijzigt, moet opnieuw laten keuren.
   `finetune/voorbeelden.jsonl` staat in git, zodat elke keuring een commit is.
3. *De toets.* Een vast deel (10%, gesplitst op zaad zodat varianten van
   dezelfde vraag niet aan twee kanten belanden) wordt nooit getraind.
   `finetune:vergelijk` laat beide modellen daarop los. Haalt het nieuwe model
   meer poortbevindingen dan het oude, dan gaat het niet in gebruik, hoe mooi
   het ook schrijft. Of het BETER schrijft, beslist een lezer met
   `.release/finetune/vergelijk.json`; daarna blijft `npm run railvergelijk` de
   lat voor de stuurrail.

**Wat nog niet bewezen is.** `train_lora.py` is geschreven maar nooit gedraaid:
er was geen GPU. Draai eerst `--max-stappen=0` (controleert data en het
chatsjabloon) en dan een proefronde van 20 stappen. Na de training: omzetten
naar GGUF met `convert_hf_to_gguf.py` uit llama.cpp en een Modelfile met
`FROM ./rtg-kompas-ft.gguf` en dezelfde SYSTEM-tekst als
`Modelfile.rtg-kompas`. Train op hetzelfde basismodel als het brein dat je
vervangt.

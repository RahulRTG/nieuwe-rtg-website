# RTG modulair — technisch groot, gelanceerd klein

## RTG ONE: uitvoeringsbesluit van 30 december 2026

De eigenaar heeft opdracht gegeven de RTG ONE-architectuurschets te bouwen.
RTG ONE is hier de werknaam van de architectuurafspraak, niet het bestaande
product RTG One en niet een nieuwe runtime, app, graaf of centrale database.
De volledige opdracht blijft gelden; de eerste implementatie hieronder is
geen voltooiing van de platformbrede migratie. Voortgang en bewijs wonen in
`AFBOUWPROGRAMMA.md`, normen in NORM en bronwaarheid bij bestaande eigenaren.

**Doel:** RTG kan groeien terwijl een afzonderlijke verandering begrijpelijk,
begrensd en aantoonbaar veilig blijft. Een nieuwe app hoeft geen nieuwe
identiteit, betaalwaarheid, interactietaal of bewijsautoriteit te introduceren.
Er is een gezaghebbende bron per feit, met verklaarde projecties en herkomst.
De gegevens, bevoegdheden en economische werelden worden niet samengevoegd.

### Verantwoordelijkheden en contracten

Experience bezit de ervaring; Rahul onderzoekt en bereidt voor; Edge draagt
context en interactie. Domeinen bezitten zakelijke betekenis en datahandelingen.
Capabilities zijn publieke contracten voor bestaande mogelijkheden, geen
verplichte extra runtime. Shared Core bevat uitsluitend aantoonbaar gedeelde,
stabiele fundamenten. Infrastructuur bezit opslagmechanismen en transport.
Authority en de domeinbron bewaken bevoegdheid; SecurityOS bewaakt zijn
veiligheidsgrenzen; EAP begrenst aangesloten uitvoering. CURE verbetert binnen
bestaande normen; VELOCITY mag vereiste garanties niet wegoptimaliseren.
De aanwezigheid van een naam in dit ontwerp is geen bewijs van implementatie
of volledige aansluiting. `docs/cure.md`, `AUTHORITY.md`, `EXECUTIE.md` en de
bijbehorende broncontracten blijven leidend voor hun feitelijke dekking.

Vier vragen blijven afzonderlijk: wie bepaalt de zakelijke betekenis, wie
beheert implementatie en contract, wie mag gegevens wijzigen, en wie mag
namens deze actor handelen? Een schermeigenaar beantwoordt niet alle vier.
Een routegroep is ook niet automatisch een zakelijk bounded context.

Een domeincontract verklaart betekenis, invoer, afnemers, rechten, effecten,
invarianten, foutuitkomsten, herhaling, gelijktijdigheid en herstel. Het maakt
versie, compatibiliteit, geldigheidsduur en uitfasering expliciet. De bestaande
mutatie-, bewijs- en bevoegdheidscontracten leveren die gegevens; geen tweede
contractregister. `MUTATIECONTRACT.md` blijft gelden: niet elke handeling hoort
idempotent te zijn, maar haar bedoelde herhalingsgedrag moet bekend zijn.

Gegevensgezag omvat bron, toegestane schrijvers, projecties, correcties,
versheid, bewaartermijn, verwijdering en audit. Een lokale ondeelbare wijziging
heeft een verklaarde transactie-eigenaar. Een keten met externe effecten
verklaart tussenstanden, reconciliatie en herstel. Code terugzetten draait
geen uitgevoerde betaling, verzonden bericht of externe bevestiging terug.

### De vijftien hervormingen blijven de volledige opdracht

| Hervorming | Uitvoering bij bestaande eigenaar | Acceptatie |
|---|---|---|
| Single Ownership | Domeinbron, bestaande eigenaarsverklaringen en Authority | Betekenis, implementatie, data en handelingsbevoegdheid zijn onderscheiden; geen onopgeloste dubbele verantwoordelijkheid. |
| Capability-First | Bestaande publieke handelingen en afnemers | Semantiek, gedrag en rechten komen overeen voordat gedeeld wordt. |
| Bounded Contexts | Bestaande modulaire runtime en domeingrens | Een afnemer ontvangt alleen zijn handelingen; zelfstandig gedrag wordt beproefd binnen een verklaarde omgeving. |
| Automatic Architecture Map | Code Architect en bestaande registers | Een antwoord toont herkomst, graad, versheid, tegenspraak en onbekenden. |
| Expliciete dependencies | Opstartbedrading en domeineigen interfaces | Geen ongemerkte brede context, verborgen volgorde of onverklaarde cyclus in de gemigreerde scope. |
| Architecture Ratchet | NORM, deltapoort, bestaande meters | Afzonderlijke dimensies; geen saldering, normversoepeling of kleinere noemer als schijnwinst. |
| Agentstandaard | AGENTS, DOCUMENTENKAART, Code Architect, Proof Envelope | Ontdekken, begrijpen, hergebruiken, vereenvoudigen, bouwen, bewijzen, consolideren en integreren volgen dezelfde route. |
| Continuous Simplification | Verplicht CURE-protocol | Schuld, consolidatie en retirement krijgen drie brongebonden beoordelingen; niet-wijzigen blijft geldig. |
| Contract-Driven Development | Domein-, mutatie- en bewijscontracten | Afnemers, bedoelde effecten, compatibiliteit en herstel blijven aantoonbaar kloppen. |
| Een interactietaal | Bestaand Design System en Experience-kwalificatie | Voorstel, voorbereiding, akkoord, uitvoering, bevestiging, onzekerheid en herstel hebben dezelfde betekenis. |
| Een ontwikkelomgeving | Bestaande npm-ingangen en Code Architect | Vindbaar starten, inspecteren, impact bepalen, verifiëren en verbeteren zonder parallelle uitvoering. |
| Change Impact | Veranderbereik, impactbereik, Evidence DAG, actuele PR-snapshot | Onbekende impact vereist volledige CI; afwezige snapshot betekent geen bewezen overlapvrijheid. |
| Code Retirement | CURE, afnemeronderzoek, compatibiliteits- en herstelproeven | Dynamische afnemers, historische data en zeldzame herstelroutes zijn onderzocht vóór verwijderen. |
| Architecturale immuniteit | Regressie-, mutatie- en sabotageproeven binnen CURE | Een bescherming vangt de bedoelde foutcategorie binnen verklaarde dekking. |
| Zero Architecture Inflation | Bestaande consolidatiebeoordeling | Iedere abstractie verantwoordt noodzaak, alternatieven, afhankelijkheden, beheerkosten en verwijdercriterium. |

Noodzakelijke veiligheidsgrenzen mogen code toevoegen. Het doel is geen minimum
aantal regels. Alle complexiteitsdimensies blijven apart: semantische duplicatie,
impliciete dependencies, cycli, interfacebreedte, gegevensbereik, oude afnemers,
veranderbereik, vindbaarheid, opstartkoppeling en operationele/bewijslast.
Waar een betrouwbare meter ontbreekt staat onbekend. Menselijke begrijpelijkheid
vraagt taakproeven; bestandenaantal is daarvoor geen vervangende maat.
Nieuwe meters worden eerst geijkt en in schaduw beoordeeld, daarna pas afgedwongen.
Nieuw ontdekte oude schuld is afzonderlijk van nieuw geïntroduceerde schuld.

### Permanente platformaansluiting: tien definitieve mechanismen

Deze eigenaarsaanvulling geldt naast alle vijftien hervormingen en vijf garanties.
Iedere bestaande en toekomstige functie erft haar toepasselijke verplichtingen.
Ontdekking, registratie, designsysteemgebruik, vindbaarheid bij Rahul en een
succesvolle proef verlenen nooit gegevens- of uitvoeringsrechten. Ook functies
zonder scherm vallen hieronder. De actuele inventaris van bestaande eigenaren
is de noemer; 114 is de oorspronkelijke opdrachtomvang, geen vaste actuele telling.
`appInventory` en `screenInventory` in `scripts/lib/experience/subjects.js`
houden logische apps en schermen afzonderlijk. Onbekende aansluiting verhindert
een voltooiingsclaim en wordt niet als niet-van-toepassing weggefilterd.

| Mechanisme | Bestaande verantwoordelijkheid en contract | Verplichte acceptatie |
|---|---|---|
| 1. Automatische platformregels | RTG ONE verbindt Experience, Intelligence, Security, Execution, Performance, Quality en Evidence; Code Architect ontdekt, bestaande CURE/NORM/CI toetsen. | Een nieuwe functie komt zonder handmatige inventarisaanpassing in scope. Toepasselijkheid heeft bron en eigenaar; ontbrekende aansluiting blokkeert kwalificatie. |
| 2. Verbeteringen doorgeven | Bestaande impactberekening, Evidence DAG, domeincontracten en release-/herstelketen. | Gedeelde wijziging identificeert afnemers, bewaart compatibiliteit en herkwalificeert geraakt bewijs vóór begrensde uitrol. Onbekende impact vereist volledige CI; herstel houdt rekening met externe effecten. |
| 3. Gelijkwaardige widgets | Dezelfde canonieke capabilities, Authority, EAP en domeineigenaren; Edge draagt context, het designsysteem presenteert. | App, widget en Rahul controleren dezelfde actor, bronversie en uitvoeringsstatus; contextoverdracht geeft geen extra recht en bewaart onderbreking en onzekerheid. |
| 4. Beschermde kwaliteitsregels | CURE, NORM en bestaande beschermde CI-/reviewmechanismen. | Een wijziging kan haar eigen goedkeuring niet behalen door eisen, tests, noemers of bewijs te verzwakken. Een gewijzigde bewaker is niet haar eigen onafhankelijke goedkeurder. |
| 5. Onbekende nieuwe app beproeven | Bestaande inventaris-, eigenaars-, impact- en kwalificatielezers in een geïsoleerde fixture. | Fictief scherm, widget, API, domein, synthetische gevoelige stroom, achtergrondtaak, Rahul-capability en gesimuleerde externe transactie worden ontdekt. Bewuste overtredingen falen; geen productieresten of echte externe handeling. |
| 6. Volledige gebruikersreizen | Domeineigenaren, Authority, EAP, Experience en bestaande keten-/herstelproeven. | Domeinoverstijgende reizen onder onderbreking, intrekking, dubbele aanvragen, gelijktijdigheid en externe uitval blijven coherent; afzonderlijke deelproeven zijn geen volledige ketenkwalificatie. |
| 7. Asymmetrische overerving | Verplichtingen via bestaande kwaliteitsketen; bevoegdheid uitsluitend via expliciete domein- en actorcontracten. | Negatieve proeven op directe en indirecte ingangen, widgets, agents en achtergrondtaken. Geen automatisch recht door een nieuwe registratie, overerving of geslaagde test. |
| 8. Herkwalificatie bij verandering | Bestaande stempel-, raakvlak-, Experience- en impactmechanismen. | Bron, techniek, afhankelijkheid, contract, configuratie of bevoegdheid kan bewijs ongeldig maken. Kandidaat en omgeving zijn gebonden; verouderd en onbekend blijven zichtbaar. Ook beleidswijzigingen zonder applicatiecodewijziging worden beproefd. Alleen aantoonbaar bron-equivalent bewijs mag worden hergebruikt. |
| 9. Gecontroleerde vervangbaarheid | Bestaande canonieke domein- en infrastructuurcontracten beschermen afnemers; adapter alleen bij aangetoonde noodzaak. | Gecontroleerde testimplementaties voor AI, opslag, betalingen, browser en uitvoering behouden compatibiliteit, migratie, foutsemantiek en herstel. Gevestigde cryptografische libraries worden veilig geïntegreerd en op interoperabiliteit getest; geen eigen cryptanalyse of nieuwe cryptografie. Geen live providerwissel of financiële handeling. |
| 10. Bewakers vallen onder dezelfde regels | CURE, NORM, Code Architect en RTG ONE binnen bestaande beschermde CI/review. | Onderzoek schuld, duplicatie, ouderdom, complexiteit, prestaties, blinde vlekken en onterechte blokkades. Bewaar positieve en negatieve referentiegevallen en kwalificeer wijzigingen onafhankelijk. Ontbrekende onafhankelijke handhaving blijft expliciet open. |

Aanwezig, aangesloten, daadwerkelijk gebruikt en bewezen zijn afzonderlijke
standen. Een import of registratie bewijst geen uitvoering. Een uitzondering
vereist eigenaar, onderbouwing, begrensd bereik en herbeoordeling; onbekend is
geen uitzondering. De concrete bestaande bron, huidige implementatie, ontbrekend
werk, acceptatieproef en kandidaatbewijs per mechanisme staan uitsluitend in
het bestaande `AFBOUWPROGRAMMA.md`, niet in een parallel register.

De verantwoordelijkheden veranderen niet: CURE verbetert en consolideert; NORM
bewaakt afzonderlijke kwaliteitsstandaarden; VELOCITY prestaties; SecurityOS
vertrouwen en gegevens; Authority bevoegdheid en EAP begrensde uitvoering;
Rahul toegestane intelligentie; Edge en designsysteem interactie; Code Architect
inzicht en herleidbaarheid. Het designsysteem biedt geen serverautorisatie.
Een nieuwe technologie of architectuurlaag is pas aan de orde wanneer uitvoering
aantoont dat een noodzakelijke verantwoordelijkheid nergens past.

### Beschikbaarheid en menselijke bedoeling

Technisch aanwezig, zichtbaar, toegestaan, actief, beschikbaar en in herstel
zijn verschillende eigenschappen. Een uitgezette functie moet ook voor directe
aanroepen en achtergrondwerk haar bedoelde grens houden. Ontbrekende leverancier,
capaciteit, betaalrail of geldig mandaat levert geen verzonnen aanbod of succes.
Een onzekere uitkomst wordt bij de bestaande bron onderzocht voordat herhaling
mag plaatsvinden. Voorbereiding verleent geen blijvende bevoegdheid: relevante
voorwaarden worden bij uitvoering opnieuw gecontroleerd.

De referentieketen is een reis met gezin, reisbureau en leverancier: Rahul
begrijpt de wens, Edge toont open beslissingen, domeinen bereiden voor, de
bronleverancier bevestigt beschikbaarheid en de betaalbron haar eigen resultaat.
Het dossier bewaart voortgang over onderbreking. Een agenda krijgt alleen
toegestane gegevens. Deze keten is een acceptatiedoel, geen gerealiseerde
ketenclaim. Alle apps uit de actuele inventaris moeten afzonderlijk en gezamenlijk kwalificeren;
logische apps, schermen, routes en configuraties houden hun eigen noemers.

### Werkende ingangen en eerste runtime-migratie

| Doel | Bestaande ingang |
|---|---|
| Starten | `npm start` |
| Inspecteren | `npm run codearchitect -- dossier <onderwerp> --json` en `map`, `explain`, `unknowns` |
| Impact | `npm run codearchitect -- impact <bestand>` en `npm run pr:ready:plan` |
| Verifiëren | Gerichte gedragstoetsen, daarna `npm run pr:ready` op een schone kandidaat en vereiste remote CI |
| Verbeteren | Brongebonden `codearchitect preflight` en het protocol in `docs/cure.md`; geen automatische productmutatie |

`rtg` blijft de bestaande App Store-CLI. Code Architect blijft alleen lezen.
Het dossier verbindt context en impact met MUTATIECONTRACT, SCHERMROUTES en
SCHERMEIGENAAR. Letterlijke schermpaden en mogelijke voorvoegselrelaties bewijzen
geen volledige aanroepgraaf. Schermverklaringen blijven vermoed; een gemeten
contractrij is geen bewezen gedrag. Ontbrekende, onleesbare en verouderde bronnen
blijven zichtbaar en geven geen recht op toetsreductie.

In `server/opzet/routes-dwars.js` krijgen Klok, Vertaler en Boeken hun functies
via `routecontract.js`, bovenop de bestaande domeindoorkijk. De samenstelling
naast de aanroep is de contractbron; er komt geen handmatige lijst elders.
De projectie is gesloten en bevroren, volgt actuele functies en bewaart de
bewakernaam en middleware-arity voor de routermetingen. Een ontbrekende functie
faalt expliciet bij gebruik. Dat bewijst geen volledige startupgereedheid.

De drie routers krijgen geen `db`, `save`, `accounts` of volledige kern. Hun
opslag, bedrijfsregels, HTTP-paden, bronautorisatie en achtergrondwerk blijven
bij de bestaande eigenaren. Resultaten worden als gewone gegevens gekopieerd;
services, getters, cycli, classinstanties en gedeelde buffers worden geweigerd.
`app.post` en `auth` zijn expliciet resultaatloos, met behoud van Promise-afloop:
de app-chain en response gaan niet via hun retourwaarde naar de router.
Het is geen JavaScript-sandbox of controle op de betekenis van ieder gegevensveld.
Sessiekeuze, bronautorisatie, fouten en effecten blijven bij vertrouwde domeincode.
De rest van de runtime is nog niet op deze vorm gemigreerd.

### Referentiemethode voor CURE: Klok, Vertaler en Boeken

`test/routecontract.test.js` is de uitvoerbare referentie. Zij monteert de echte
samensteller en vergelijkt de echte routers/domeinen met hun oude brede invoer.
De Vertaler gebruikt daarbij een expliciete lokale fixture; de bestaande
`test/vertaal.test.js`, `test/boeken.test.js` en `test/gereedschap.test.js` testen
ook de echte HTTP-server. Code Architect ontsluit toetskandidaten via de bestaande
`proof-envelope.testsFor`, naast registercontext; geen tweede selectie-algoritme.

| Gevraagde garantie | Referentie en grens |
| --- | --- |
| Geen toegang buiten verantwoordelijkheid | Gesloten functieoppervlak, ontbrekende db/save/internals en A/B-sessies; geen bewijs tegen kwaadaardige code in hetzelfde proces |
| Geen indirecte ontsnapping | Gewone resultaten gekopieerd, nested opslagmutaties en service/getter/buffer-uitgangen negatief beproefd; toegestane functies en fouten blijven vertrouwde code |
| Identiek gebruikersgedrag | Negen route-uitkomsten en opslag/save-effecten gepaard bij vaste tijd/ids; volledige browser- en externe-providerkwalificatie blijft nodig |
| Geen prestatieregressie | Expliciet OPEN: lokale gepaarde routermeting toont kopieeroverhead; bestaande request-/eventloop-poorten niet vervangen door deze microproef |
| Alles vindbaar | Samenstelling, contractbron, bestaande registers en toetsvindplaatsen beschikbaar; dynamische afhankelijkheden en ontbrekende/verouderde bronnen blijven kennisgaten |

CURE hergebruikt de **proefmethode**, niet een algemene claim van geslaagde
migratie: inspecteer eigenaar en alle ingangen/uitgangen, behoud autorisatie,
vergelijk antwoorden én effecten, saboteer de nieuwe grens in een geïsoleerde
proef en meet prestaties met dezelfde invoer. Beoordeel schuldreductie,
consolidatie en retirement afzonderlijk in de bestaande Proof Envelope.
Geen automatische verspreiding van de resultaatkopie naar andere apps zolang een garantie openstaat.
De latere eigenaarsopdracht om codebreed te werken wordt uitgevoerd op de
bestaande gezamenlijke domeingrens, met afzonderlijk bewijs voor die verandering.
De bestaande NORM-, CURE- en CI-poorten blijven beslissen. Een andere
gegevensvorm vraagt een eigen onderbouwd contract; voeg geen generieke bypass toe.

Reproduceer de routermeting met
`node --test test/routecontract.test.js`. De meting is een
warme, afwisselende vergelijking van 60 batches van 100 aanroepen, met 20
wekkers en 200 leesposities; percentielen betreffen batchgemiddelden, geen
request-p99. De vier gemeten lees/vertaalpaden omvatten geen netwerk of browser.

### Codebrede aanscherping van de bestaande domeingrens

De aanvullende eigenaarsopdracht luidt: doe het nu de gehele code breed. Daarom
is de begrenzing niet meer beperkt tot drie apps. Alle 244 geregistreerde
routecontexten gebruiken uitsluitend hun expliciete namen uit `GRENZEN.json`.
Er zijn geen automatisch toegestane infrastructuur- of doorgeefnamen meer.
De bestaande generator inventariseert ook deze namen; de runtime leest alleen
het gereviewde register en kent zichzelf nooit rechten toe vanuit actuele code.

De 10.485 eerdere naamtoekenningen zijn teruggebracht tot 2.874. Er verdwenen
7.612 impliciete toekenningen; de bestaande publicatie van `techniek.isolatie`
is als één aanvullende expliciete naam vastgelegd. 43 bestaande afhankelijkheden
zijn bij echte opstart gevonden die de statische scan niet kon herleiden.
De HTTP-regressie vond bovendien de vertraagde SSO-lezing van Werk OS-lidmaatschappen
in `server/sso/binnenkomst.js`; ook die bestaande db-toegang is expliciet vastgelegd.
Dit zijn geregistreerde routecontexten, niet 244 bewezen zakelijke domeinen.

Schrijven kan geen rechten meer toevoegen. Onbekende contexten stoppen bij
opbouw. De inventarisatiemeldstand is in productie verboden.
Prototype, symbolen, property-descriptors en objectmutaties kunnen de
wortelgrens niet omzeilen. Toegestane namen blijven laat gebonden. De algemene
domeingrens kopieert geen diensten of resultaten; de strengere resultaatproef
blijft bij Klok, Vertaler en Boeken totdat andere contracten zijn onderzocht.

NORM bewaakt drie onafhankelijke ratels via de bestaande grensmeter:
`grensToekenningen` (2.874), `grensOpslagContexten` (50) en
`grensIdentiteitContexten` (35). Tegenproeven wonen in de bestaande meterijking.
Een kleiner totaal mag extra opslag- of identiteitsbereik niet compenseren.
`node scripts/grenzen.js --json` toont de volledige lijst per context, zodat
Code Architect, ontwikkelaars en CURE dezelfde canonieke grenzen onderzoeken.

Dit sluit de topniveau-bedrading, niet alle gegevensuitgangen: 50 contexten
bezitten nog algemene opslagtoegang en 35 accountstoegang. Directe imports,
subcontexten, gedeelde objecten en zakelijke actor-/tenantrechten blijven werk
voor de volledige opdracht. Browser-, provider-, PostgreSQL-, prestatie- en
volledige CI-kwalificatie mogen niet uit een groene lokale grensproef worden afgeleid.

### Gefaseerde uitvoering en eindcriteria

1. Broninventaris en betrouwbare complexiteitsnulmeting: definities, invoer,
   dekking, geldigheid en blinde vlekken vastleggen via bestaande producenten.
2. Canoniek eigenaarschap en zakelijke grenzen per capability onderzoeken.
3. Impliciete afhankelijkheden per afnemer begrenzen; lifecycle, start, stop,
   ontbrekende dependency en herstel expliciet beproeven.
4. Gegevensgrenzen en lokale/externe transactiebetekenis kwalificeren; alleen
   semantisch gelijke implementaties consolideren.
5. Architectuurinformatie en ontwikkelgereedschappen bij bestaande ingangen
   aansluiten; contractmigraties en tijdelijke adapters krijgen afnemers,
   eigenaar, verwijdercriterium en einddatum.
6. Geijkte complexiteitsgrenzen binnen bestaande NORM/CURE/CI handhaven.
7. Iedere app en relevante samengestelde gebruikersketen kwalificeren, inclusief
   afwezigheid van leveranciers/rails, intrekking, fouten en herstel.
8. Permanente vereenvoudiging en retirement met onafhankelijke beoordeling en
   herkwalificatie bij gewijzigde bronnen of omstandigheden.

De modulaire monoliet blijft het uitgangspunt; procesisolatie vereist een
concrete behoefte aan veiligheid, schaal of foutisolatie. Geen megaherschrijving
of tijdelijke tweede architectuur zonder einde. Voltooiing vraagt alle fasen,
afzonderlijke schuldbeoordelingen en de bestaande kandidaatgebonden integratie-
en releasepoorten. De eerste drie routers of een groene deelsuite sluiten dit
programma niet. `CONSOLIDATIE.md`, ZERO en LAT blijven onverkort van kracht.

---

Dit document gaat over één belofte, en het bestaat omdat die belofte tot 2
september 2026 niet na te rekenen was:

> **RTG kan technisch groot zijn terwijl elk gelanceerd product aantoonbaar klein
> blijft.**

Niet "we hebben feature flags". Feature flags heeft dit huis al jaren, en goede:
`server/functies/toegang.js` schakelt per functie op zes assen (globaal, pas,
land, plaats, persoon, genre) plus een canary die zegt vóór hoeveel mensen iets
open gaat. Wat ontbrak is het antwoord op de vraag daarachter: **als ik dit
uitzet, staat het dan ook uit — en als ik dit aanzet, wat wordt er dan wakker?**

Vijf registers beantwoorden die vraag, elk met een eigen meter, een eigen ratel
in `NORM.json` en een eigen toets. Ze zijn er in deze volgorde gekomen, en die
volgorde is de inhoud: eerst meten wat er is, dan pas een laag verzinnen.
Dezelfde volgorde als bij `OBJECTMODEL.json` (waar `Asset` sneuvelde) en
`SEMANTIEK.json` (waar `VERMOGENS` sneuvelde).

## 1. De verstrengeling — wie kan wie wakker maken

`npm run verstrengeling` → `VERSTRENGELING.json`

<!--getal:verstrengeling.randen-->3724<!--/getal--> randen tussen de knopen van dit huis, waarvan er
<!--getal:verstrengeling.onverklaard-->0<!--/getal--> **onverklaard** zijn. Dat getal moet naar nul, en het
aantal randen niet: een huis waarin domeinen elkaar nooit nodig hebben, is geen
huis maar een map met losse programma's.

**Het staat op nul.** Honderdelf randen zijn met de hand nagelezen -- per stuk de
aanroepregel, met bestand en regelnummer in de reden -- en ingedeeld. Daarmee
verschuift het risico: de gevaarlijkste beweging is nu niet een nieuwe rand maar
een slechte verklaring. "Hoort zo" houdt de meter op nul en meet niets meer.
`test/verstrengeling.test.js` legt de bodem (een soort die bestaat, een reden die
iets uitlegt, geen twee verklaringen voor dezelfde rand); of een reden WAAR is,
blijft mensenwerk, en daarom staat bij elke verklaring waar hij vandaan komt.

**Een knoop is laag + domein, nooit domein alleen.** De eerste ronde meldde
`supplier -> horeca` (37 randen) als zwaarste verstrengeling, terwijl dat
`routes/supplier` is dat `kern/horeca` aanroept — een ingang die zijn eigen
domein gebruikt. Wie de laag weglaat, gaat spaghetti opruimen die niet bestaat.

Drie soorten leidt de meter af (laagrand, eigen data, gemeten primitief); de
rest is een menselijk oordeel en komt uit `scripts/lib/verstrengeling-verklaringen.js`
of heet `ONBEKEND`. **`GEDEELDE_PRIMITIEF` is een meting en geen promotie tot
kern** — `SEMANTIEK.json` laat zien dat hetzelfde woord op drie plekken nog geen
gedeelde betekenis is.

Omgekeerd staat er wat er breekt als iets er niet is:
<!--getal:verstrengeling.uitneembaar-->50<!--/getal--> van de <!--getal:verstrengeling.domeinen-->951<!--/getal--> domeinen sleept géén ander
domein mee. Bovenaan de andere kant staat `eigencollectie` met 246: dat is geen
domein meer maar een verborgen kern, en dat is een besluit (noem het kern) of
werk (breng de koppelingen terug).

## 2. De activering — wat wordt er wakker

`npm run activering` → `ACTIVERING.json`

Per functie uit de catalogus: welke routes, welke bestanden, welke domeinen.
<!--getal:activering.functies-->229<!--/getal--> functies dragen routes; een doorsnee functie raakt
<!--getal:activering.mediaan-->106<!--/getal--> knopen.

**Vier graden, en ze zijn niet uitwisselbaar.** <!--getal:activering.gemeten-->192<!--/getal--> functies
zijn `gemeten`; <!--getal:activering.ondergrens-->30<!--/getal--> zijn `ondergrens` (er hangt méér aan dan
hier staat, en nieuwe broninformatie zou helpen); <!--getal:activering.onbepaald-->0<!--/getal--> zijn
`onbepaald` (de bronnen spreken elkaar tegen — dat vraagt een besluit en geen
betere meter); en zeven zijn `deels-niet-toe-te-rekenen` (hun route hangt in de
bedrading, en de sluiting vanaf `server.js` is het hele huis).

**Die twee soorten onzekerheid worden nooit opgeteld.** Op een hoop gegooid kun
je "preciezer" worden door onzekerheid van de ene naar de andere emmer te
schuiven, en dan daalt het getal terwijl er niets is opgelost. Er is daarom een
derde meter die op **nul** staat en dat moet blijven: `activeringZonderReden` —
elke resterende onzekerheid draagt een machineleesbare reden.

**Zeven constructies, geen 79 gevallen.** De ondergrenzen kwamen niet uit
negenenzeventig losse problemen maar uit een handvol manieren waarop een sleutel
bij een routebestand komt: via een require in de ouder (ook gedestructureerd, ook
in twee stappen via een lokale variabele), lokaal gebouwd in de ouder, geschreven
door een zuster in de gedeelde context, of als alias van de tas zelf
(`const wctx = { kern }`). Elke afleiding draagt bewijs — bestand en vorm — en
`test/activering.test.js` pint ze vast; dat bracht 79 naar 47.

Drie ronden gaven drie verschillende getallen en alle drie de keren was de vorige
fout — de fouten staan uitgeschreven in de kop van `scripts/activering.js`. De
belangrijkste: **de require-graaf ziet de hoofdbedrading van dit huis niet.** De
meeste route-bestanden hebben nul requires en krijgen hun domein via de kern-tas
(`module.exports = (kern) => { const { gewoontenVan } = kern; }`). Daarom wordt
bij het opstarten vastgelegd welk bestand welke sleutel levert, in vier slagen:
bij het `require`, via de waarde bij een letterlijk object, achteraf over de tas
zelf (voor `kern.x = ...`), en als laatste door de brontekst van de functie
letterlijk terug te zoeken in `server/`.

Die laatste is met opzet een ZOEKTOCHT en geen aanname. Wat overbleef had je ook
"komt uit de bedrading" kunnen noemen -- dat klopt waarschijnlijk, en het zou 130
functies van `ondergrens` naar `gemeten` tillen zonder dat er iets gemeten is.
Nu telt alleen een UNIEKE treffer; twee treffers of geen is onbekend en blijft
onbekend.

## 3. De deltapoort — er komt niets bij

`npm run delta`

De onverklaarde randen hoeven niet weg om ergens aan te mogen werken; er mag
alleen niets bijkomen. Een nieuw bestand staat op de norm (nul), een aangeraakt
bestand mag zijn erfenis houden maar niet vergroten. De uitweg is niet "haal de
rand weg" maar **"verklaar hem"**, met een reden die klopt.

Dat hoort in de deltapoort en niet in de keuring, want de som over het huis
verrekent: een rand weg in het ene domein betaalt een nieuwe in het andere.

## 4. De tredeproef — kan een trede zelfstandig bestaan

`npm run tredeproef:alle` → `TREDEPROEF.json`

De zeven treden van `LAUNCH.md` staan machineleesbaar in
`server/functies/register` (`FASES`). De proef zet er één aan, de rest uit, en
kijkt of er dan werkelijk niets anders openstaat. Op trede 0: <!--getal:trede.inTrede-->344<!--/getal-->
van de <!--getal:trede.routes-->4848<!--/getal--> API-routes open, en <!--getal:trede.lekken-->0<!--/getal--> lekken.

| trede | functies | routes open | zuiver | beproefd | rondgang | onvoltooid |
|---|---|---|---|---|---|---|
| 0 · De smalle snee | 19/204 | 331 | 0 | 0 | 0 | 0 |
| 1 · Leden onder elkaar | 26/204 | 544 | 0 | 0 | 0 | 0 |
| 2 · De partners erbij | 30/204 | 1408 | 0 | 0 | 0 | 0 |
| 3 · De vloer draait | 34/204 | 1446 | 0 | 0 | 0 | 0 |
| 4 · Het fundament | 38/204 | 1475 | 0 | 0 | 0 | 0 |
| 5 · De stad | 55/204 | 2011 | 0 | 0 | 0 | 0 |
| 6 · Alles open | 204/204 | 4651 | 0 | 0 | 0 | 0 |

**En een derde uitslag: de rondgang.** Zuiver en beproefd zeggen allebei dat er
niets *anders* opengaat — een trede waarop niemand kan inloggen scoort daar
vlekkeloos. De rondgang loopt daarom een echte ingelogde reis langs wat trede 0
belooft: binnenkomen, zien wat ik mag, mijn gegevens, aanmelden voor een pas, de
leden-app, De Salon. Zes stappen, elk gekoppeld aan de functie van de trede die
hij beproeft, en `test/tredeproef.test.js` zakt zodra een stap een functie noemt
die niet in trede 0 zit. Alle zes slagen, op elke trede.

De rondgang groeit mee met de trede: elke stap noemt zijn functie, en staat die
aan dan hoort de stap te slagen, staat hij uit dan hoort hij 503 te geven. Op
trede 0 is dat een rondgang van zes geslaagde en negen correct geweigerde
stappen; op trede 6 lopen alle vijftien, inclusief de hele wig — **een zaak
vinden, zijn kaart lezen, bestellen en betalen**.

**Een derde uitkomst: onvoltooid** — een stap wiens functie aan staat, maar wiens
voeding op die trede nog dicht zit. Geen zakker (de code mankeert niets) maar een
uitspraak over de **ladder**, apart geteld zodat niemand code gaat repareren die
heel is.

Die uitkomst verdiende zich meteen terug. Op trede 2 t/m 5 stond `bestellen`
open terwijl `ov-suppliers` (`/api/suppliers`, het partneroverzicht) pas op
trede 6 openging: een lid kon op "de vloer draait" geen zaak vínden om bij te
bestellen. De code deed precies wat de fase-lijst zei, en de fase-lijst kwam niet
rond. `ov-suppliers` staat nu in trede 2, waar de partners binnenkomen, en de
kolom staat overal op nul.

**Geld heeft een tweede slot, en dat is niet de schakelkast.** Trede 3 belooft de
complete werkvloer *zonder geld*, afgedwongen met `RTG_BETALEN_UIT=1`. De proef
zet die vlag nu zelf onder trede 4 en kijkt of de betaalstap dan weigert met 503
**én** `code: 'betalingen-uit'` — twee weigeringen met dezelfde statuscode die
iets anders zeggen. Wie alleen naar 503 kijkt, kan die belofte niet nakijken.

Wat de rondgang niet dekt: alles wat een **eigen account** eist (de korte inlog
geeft een pas-sessie zonder account, dus `/api/ik` weigert daar terecht) en alles
wat een **tweede mens** eist — een gesprek, een verbinding, een uitnodiging.
`member-dm` valt daaronder.

**Twee uitslagen die nooit worden opgeteld.** *Zuiver* vraagt de beslissing zelf
over álle routes: compleet, en het bewijst de bedrading niet. *Beproefd* klopt
echt aan over HTTP: dat bewijst de bedrading en kan niet compleet zijn. De eerste
ronde liet zien waarom dat verschil bestaat — de zuivere kant zei dat
`/api/betaal/webhook` dicht was en de webhook antwoordde 200. Die staat nu als
verklaarde uitzondering met de reden erbij; een uitzondering die je niet ziet is
een lek.

## 5. De wekkers — wat begint werk zonder dat iemand iets opvraagt

`npm run wekkers` → `WEKKERS.json`

De tredeproef bewijst de HTTP-kant. Daarnaast staat de gevaarlijkste vorm van
"uit": het ziet er dicht uit en het draait. <!--getal:wekkers.totaal-->66<!--/getal--> ingangen in
vijf soorten — klok, bus, webhook, **luisteraar** en **werker** — waarvan er
<!--getal:wekkers.onverklaard-->0<!--/getal--> geen enkele functie raken en niet verklaard zijn.

Die luisteraars zijn de reden dat deze kaart breder moest dan klokken: dit huis
draait **een eigen IMAP-server, een SMTP-ontvanger, een STUN-server en een
CA-loket**. Wie alleen naar `/api/` kijkt, ziet die vier niet — en het zijn wel
deuren.

**En daar zit de scherpste bevinding van deze ronde.**
<!--getal:wekkers.functieUitToch-->3<!--/getal--> ingangen doen het werk van een functie zonder langs
haar schakelaar te komen: de SMTP-ontvanger, de IMAP-server en de eigen
STUN-server. **Met de voorwaarde erbij**, want die hoort er: IMAP en SMTP-in
starten alleen als de beheerder hun poort zet — `luister-poorten.js` doet dat met
opzet niet vanzelf, want een mailpoort die overal openstaat is een deur die
niemand heeft besloten open te zetten. STUN staat wél altijd aan.

**En dat is niet gebleven bij een bewering.** De tredeproef zet die twee poorten
zelf open en klopt aan. In de eerste ronde antwoordde SMTP op trede 0 met
`220 rtg-mail RTG Mail klaar` en IMAP met `* OK RTG Mail IMAP klaar` terwijl hun
functie uit stond: twee gemeten lekken op trede 0 tot en met 5, en nul op trede
6. Luisteren is de opstelling; **antwoorden** is het werk, en alleen dat telt.

**Die twee zijn uitgezocht, en het waren twee verschillende dingen.**

- **IMAP was een meetfout van mij.** Ik had hem opgeschreven als
  `ov-werkmail`, en dat is de bezorging van interne werkmail (`/api/werkmail`).
  `server/imap.js` is iets anders: een leeslaag boven `kern/rtmail-vak.js`,
  hetzelfde postvak dat over HTTP achter `/api/member/rtmail` zit. Dat valt onder
  `member`, en `member` staat vanaf trede 0 aan. Er was hier geen lek — er was een
  verkeerde verklaring, en die telde er wél een. Verklaringen zijn zelf ook meting.
- **SMTP was een echt gat, van dezelfde vorm als `ov-suppliers`.** `member` opent
  op trede 0 het RTG Mail-postvak, maar de enige weg waarlangs post van buiten
  dat postvak bereikt (`ov-mail-binnen`) bleef tot "alles open" dicht. Een postvak
  dat een lid kan openen terwijl er niets in kan vallen, is een deur zonder kamer
  erachter. `ov-mail-binnen` staat sinds 2 september 2026 in `FASE_VOORDEUR`, met
  de reden erbij in `server/functies/register/index.js`. Wat de trede open zet is
  niet zorgeloos maar begrensd: de rem per minuut, de onbetrouwde baan, de
  ontvangertoets (een adres zonder postvak krijgt 550) en de bijlagescan zitten in
  `kern/mailaanname.js` en staan los van deze trede.

Daarmee staat de teller op <!--getal:trede.ingangLekken-->0<!--/getal--> gemeten lekken over
alle zeven treden, en de ratel is op nul vastgelegd. De teller
`wekkers.functieUitToch` blijft op 3 staan en dat is juist: die telt ingangen
**zonder schakelaar**, en dat zijn het alle drie nog. De trede eromheen klopt nu;
de bedrading niet.

Dat is een **bevinding en geen uitzondering**: hij heeft een eigen teller die
niet daalt door er een reden bij te schrijven, en `test/wekkers.test.js` draait de
echte meting om te bewaken dat hij niet stilletjes op nul wordt gezet. Twee
mutaties deden dat namelijk — de bevindingen bij de verklaarde gevallen tellen,
en het luisteraar-patroon weghalen — en allebei zagen ze er in de ratel uit als
vooruitgang, want die telt omlaag.

**De AI is hier geen gat**, en dat is nagekeken: `kern/stuur.js` r.130 roept zijn
paden aan met `fetch('http://127.0.0.1:' + poort + pad)`, dus over echte HTTP en
dus langs dezelfde schakelaars als een mens.

Deze meter **blokkeert niets**. Dat is de volgorde van `CONTROLPLANE.md` en niet
van gemak: je kunt niet afdwingen wat nooit in de schaduw heeft gelopen.

## 6. De zaakwig — één bestelling, van het lid tot in de kassa

`npm run zaakwig` → `ZAAKWIG.json`

De vijf registers hierboven meten **breed**. Dit is er met opzet géén: één lid,
één zaak, één bon, en bij elke schakel de vraag of de **bedrijfsregel** klopt.
Niet "antwoordt hij 200" maar *is het er precies één, ziet de kassa dezelfde bon,
en weigert hij de tweede keer*. Op trede 3, 4 en 6, want daar verandert de
semantiek. Gezakte stappen en invarianten:
<!--getal:zaakwig.gezakt-->0<!--/getal-->.

**De volgorde die deze proef heeft rechtgezet.** Eerst stond de keten als
*bestellen → de zaak ziet hem*. Dat is fout: een bon met status
`wacht-op-betaling` wordt op drie plekken uit het zicht van de zaak gefilterd, en
dat is geen bug maar de regel — een zaak krijgt geen werk van wie niet betaald
heeft.

**Met een gevolg voor trede 3.** "De vloer draait" belooft bestellen zonder
betaalrail. Langs deze weg kan dat niet: een vooruitbetaalde bestelling blijft op
`wacht-op-betaling` staan en bereikt de zaak nooit. De vloer draait daar dus via
de **horeca-rekening** (betalen na het eten) en niet via `/api/order`. Vastgesteld
in plaats van vermoed.

**En één echt defect.** Op trede 3 gaf `/api/supplier/pos/redeem` een 200: de
kassa zette de bon administratief op betaald terwijl de betaalrail uit stond.
`betaalstop.js` verbiedt dat in zijn eigen kop — *nergens een betaling simuleren
of alleen administratief als voldaan markeren* — maar de route glipte langs beide
stoppen: de catch-all kijkt naar het láátste padstuk (`redeem` stond er niet in)
en er ging geen geld door de poort van RTG Pay, dus de interne stop kwam er niet
aan te pas. Het precedent stond een regel hoger: `giftcard/redeem` staat er al in,
om precies dezelfde reden. Eén regel erbij, en de wig is groen.

## 7. De meetleer — mag de lezer dit geloven, en hoeveel

`npm run meetleer` → `MEETLEER.json`

De zes meters hierboven beantwoorden vragen over RTG. Deze beantwoordt een vraag
over de meters zelf, en het is de vraag die daarna komt: **kan iemand die alleen
het register heeft, er meer uit concluderen dan erin zit?**

`VERSTRENGELING.json` meldt "0 onverklaarde randen". Dat is waar, en het betekent
iets veel kleiners dan het klinkt: elke rand *draagt* een reden, niet elke reden
is goed — en de meter ziet de kern-tas helemaal niet. Wie dat getal op een bord
zet als "architectuur in orde", liegt niet en heeft toch ongelijk. Het
bronregister hoort die lezing onmogelijk te maken.

Dat is geen nieuwe gedachte hier. `TOETSDUUR.json` mocht niet suggereren dat een
modus op deze machine gemeten was terwijl dat niet zo was. Dit is dezelfde regel,
een stap verder: **een register mag niet liegen over waar zijn bewijs vandaan
komt, én het mag de lezer niet meer laten concluderen dan het aantoont.**

**Zeven slots, en drie uitslagen per slot.** De slots zijn niet verzonnen maar
gezocht: welk veld draagt vandaag al welke betekenis? Het verschil tussen de
eerste twee uitslagen is het hele punt.

| uitslag | wat het betekent |
|---|---|
| `veld` | machinaal leesbaar — een dashboard **kan** de beperking tonen |
| `proza` | de betekenis staat er, maar in een vrije zin. Een zorgvuldige lezer wordt niet misleid; een dashboard wel, want dat leest geen proza |
| `ontbreekt` | er staat niets |

**De stand over <!--getal:meetleer.registers-->202<!--/getal--> registers.** Twee getallen die nooit worden
opgeteld: <!--getal:meetleer.onleesbaar-->876<!--/getal--> slots zijn onleesbaar voor een machine (proza óf
leeg — dat daalt ook als een zin een veld wordt), en <!--getal:meetleer.blind-->4<!--/getal-->
registers zijn **blind**: die zeggen nergens wat ze niet aantonen, veld noch zin.
Daar wordt zelfs een zorgvuldige lezer niet geremd, en dat is het gevaarlijke
geval. De blinde acht gaat aan de ratel, de 380 niet.

**Drie dingen die niet mogen sneuvelen.**

`bewijst` zonder `grens` is **geen vooruitgang maar een verslechtering**: een
positieve claim zonder de bijbehorende beperking is precies de vorm waarin
overclaiming ontstaat. Zo'n register wordt teruggedraaid en apart geteld
(`losseClaims`), en telt nooit als gevuld slot.

**Proza telt maar voor één slot**, en die grens moest in de meter zelf worden
gerepareerd. Eerst vulde één beperkende zin zowel `watBewijstDitNiet` als
`blindeVlekken` — 46 en 59 — maar dat is één zin die als antwoord op twee vragen
wordt geteld. Wat een meting niet *aantoont* en wat zij niet *ziet* zijn
verschillende dingen. `blindeVlekken` ging daarmee van 59 naar 0: geen
verslechtering, maar het wegvallen van een getal dat de meter zelf had opgeblazen.

**`gemetenOp` draagt drie namen** — `stempel` (41), `gemeten` (42) en `gemetenOp`
(6) — en die staan er alle drie in als **benoemde botsing**. Dit instrument meet
en ruimt niet op; een vierde naam bijzetten zou hem verergeren. `SEMANTIEK.json`
noemt dat patroon duur, en dit is er een binnen de meetlaag zelf.

**Hij blokkeert niets.** `CONTROLPLANE.md`: je kunt niet afdwingen wat nooit in de
schaduw heeft gelopen. Eerst zichtbaar dalen, dan pas een regel in
`scripts/meetkeuring.js`.

`MEETLEER.json` vult als enige register zijn eigen zeven slots. Dat is geen
netheid: een meetleer die 5 van de 7 scoort op zijn eigen schaal, vraagt van
anderen wat hij zelf niet doet.

## Wat er bewust NIET staat

- **Geen mapverhuizing.** Een indeling in `kern/ domeinen/ producten/` verplaatst
  2847 bestanden en levert niets op. De grens hoort in een poort, niet in een map.
- **Geen capability-register eroverheen verklaard.** `CAPABILITEIT.json` heeft die
  vraag al gemeten: er is geen capabilitylaag, er zijn er 21. Een nieuw register
  ernaast wordt de 22ste.
- **Geen gelijktijdigheid.** De zaakwig is één bon van één lid bij één zaak. Wat
  er gebeurt als twee mensen tegelijk dezelfde afhaalcode innen, of als een
  betaling halverwege afbreekt, staat er niet in — dat laatste vraagt een
  provider die kan haperen (`server/betaal/synthetisch.js`).
- **Geen afdwinging op de wekkers.** Zie hierboven: eerst de schaduw.
- **Geen `default = dicht` in `functieAan()`.** De regel `if (!f) return true`
  staat er nog. Het gat in de vorm is echt, maar het staat vandaag niet open:
  `routesNietSchakelbaar` is nul en van de 97 routes zonder functie verklaart het
  platformregister alle 97 als bediening. Omdraaien is een besluit met een risico
  dat niet uit deze metingen volgt.

## Het einddoel, en waar we staan

Het doel is: RTG Horeca volledig zichtbaar terwijl Mobility, School en Office uit
de runtime verdwijnen, zonder één fout. Voor de HTTP-kant is dat bewezen op alle
zeven treden, in beide richtingen: er gaat niets anders open, én de trede zelf
werkt.

Wat nog niet bewezen is, en dat is de eerlijke rest: elke wekker draagt nu een
functie of een reden, maar er wordt nog niets AFGEDWONGEN buiten HTTP om — die
laag loopt met opzet eerst in de schaduw. En de rondgang stopt bij wat trede 0
belooft: bestellen, betalen en een bevestiging zijn nooit end-to-end beproefd
met de rest van het huis uit.

# RTG World Network

Gebouwd op `main` f3978e914, 30 september 2026. RTG krijgt een gedeelde,
machineleesbare verbindingslaag boven de bestaande domeinen. Nieuwe aanbieders
met ondersteund, zichtbaar aanbod doen bij de volgende lezing mee. De vier
werelden gebruiken dezelfde kern en houden hun eigen presentatie.

## De verbetering van het oorspronkelijke idee

Beleid staat vóór ontdekking én opnieuw vóór handelen. Een relatie bewijst
geen bevoegdheid. Een gevonden combinatie is een voorstel; een opgeslagen
selectie is geen reservering of transactie. Mensen krijgen geen netwerkscore.
Een onbekende beschikbaarheid wordt nooit een groen vinkje.

Het netwerk is een afgeleide projectie, geen nieuwe database waarin personen,
organisaties, agenda's, voorraad en geld opnieuw worden beheerd. De bestaande
Mall biedt al één aanbodvorm over elf bronnen. Daarop aansluiten vermijdt een
tweede catalogus en individuele integraties per bedrijf van een ondersteund type.
Een nieuw extern systeem heeft nog steeds een gecontroleerde domeinadapter nodig.

## Werkende lus

Open in LivingOS, TravelOS, WorkOS of FoundationOS het paneel **Context en
aandacht**, kies **Stel samen**, geef het plan een naam en kies maximaal acht
soorten onderdelen. Plaats en tweeletterige landcode zijn optioneel. De
samensteller toont per onderdeel maximaal drie alfabetische alternatieven,
zonder commerciële rangschikking. Niet-gevonden onderdelen blijven staan.

Kies onderdelen en gebruik **Controleer en bewaar**, gevolgd door **Bevestig
en bewaar**. De selectie verschijnt in de bestaande **Mijn lijsten**. Prijs,
zichtbaarheid en beschikbaarheidsmelding worden opnieuw gelezen voordat de
broker atomair de domeinlijst en het bewijs vastlegt. Gelijktijdige herhalingen
met dezelfde sleutel leveren dezelfde lijst op. De actor komt uit de sessie.
Er wordt niets betaald, geboekt of naar een derde verstuurd.

**Bekijk bij aanbieder** controleert de aanbodversie opnieuw en opent de
bestaande domeinpagina. Die pagina vraagt en controleert de boekingsgegevens.
De koppeling is nu een domeiningang, geen automatische voorinvulling van datum,
reizigers, kamer of dienst. De tijdelijke zoekbedoeling leeft alleen in het
open paneel. Een bewust bewaarde lijst volgt de bestaande Mall-levenscyclus.

## Machinecontract en code-eigenaars

| Onderdeel | Eigenaar / ingang | Gedrag |
|---|---|---|
| Aanbod | `kern/mall/aanbod.js` | Eén normalisator, lijst én stream, elf bestaande bronnen |
| Netwerkcontract | `kern/experience/network-contract.js` | Versie, primitives, grenzen en aansluitdekking |
| Bronadapter en beleid | `network-offers.js` | Whitelist; geen zakelijke prijzen, privé-adressen of personeel |
| Intent en compositie | `network-compose.js` | Begrensde invoer, Unicode-plaats + land, expliciete onzekerheid |
| Graaf | `network-graph.js` | Organisatie, plaats, mogelijkheid, resource; optioneel eigen contextrefs |
| Orkestratie | `POST /api/experience/network` | Verse lezing, geen gedeelde gebruikerscache, `private, no-store` |
| Mutatie | `network.plan.save` | Preview, bevestiging, broncontrole, duurzame brokertransactie |
| Bewaren | `mallLijsten.samenstellen` | Bestaande domeinopslag, alle regels controleren vóór schrijven |
| Ervaring | `shared/experience-network.js` | Dezelfde bediening in vier bestaande wereldpanelen |

Graafknopen hebben stabiele, getypeerde ids. Aanbod draagt bron, inhoudsversie,
prijsbetekenis en een expliciete toestand. Randen zeggen `provides`, `offers`,
`locatedAt` of `hasContext`; iedere rand draagt `grantsAuthority: false`.
Particuliere advertenties worden niet tot een persoonsnetwerk samengevoegd.
Persoonlijke contextrefs verschijnen alleen na een expliciet verzoek en de
bestaande servercontrole op de huidige actor en context.

Er is één volledige, verse doorgang over aangesloten aanbod. Geen per-aanbod
lineaire leverancierszoekactie, geen cartesiaans product van combinaties en
geen tijdzoneberekening voor zaken zonder urenbron. De samensteller bewaart
maximaal drie opties per behoefte. Leveranciers- en identiteitsindexen groeien
nog wel met de bron: dit is geen constante geheugenbelofte.

## Bewijs en praktische grenzen

Proeven: `test/experience-network.test.js`, `experience-network-http.test.js`,
`experience-network-scale.test.js` en `experience-network.e2e.js`. Ze controleren
automatische toetreding, vier werelden, afgeschermde contexten, intrekken,
gewijzigde prijzen, bronuitval, dubbele uitvoering, privacy, onbekende plaatsen,
Unicode, mobiele/desktopbediening en herstel na netwerkverlies zonder AI.

Lokale synthetische proef met 100.000 retailbedrijven en één artikel per
bedrijf: eerste implementatie ongeveer 7.7 seconden / 1441 MiB proces-RSS;
na streamverwerking en uitgestelde tijdzoneberekening ongeveer 0.55 seconden /
303 MiB. Een gezamenlijke testuitvoering mat 0.66 seconden / 304 MiB. Geen harde
tijdassertie: hardware en gelijktijdige belasting verschillen. Dit meet één
Node-proces met testdata, geen productiedatabase of gelijktijdige gebruikers.

Het machinecontract vermeldt de nog niet aangesloten onderdelen expliciet:
werknemersrelaties en gedelegeerd gezag, externe livecapaciteit en federatieve
transacties. De bestaande domeinen blijven daar gezaghebbend. Een willekeurige
nieuwe medewerker of privérelatie maakt dus niet automatisch openbaar aanbod.
Ook Foundation-hulp wordt niet afgeleid uit commerciële voorkeuren.

Voor veel gelijktijdige zoekers op honderdduizenden organisaties is de volgende
stap een domeinonderhouden zoekprojectie met revisiecursor, verwijderingsberichten,
herbouwbaar checkpoint en gemeten achterstand. Eerst een productiebelastingproef;
geen globale TTL-cache die een ingetrokken recht nog minuten laat doorwerken.
Daarna kunnen capability-adapters worden aangesloten, elk met eigen
publicatie-, bevoegdheids-, herstel- en bewijstests. De universele vorm vervangt
geen sectorspecifieke betekenis of menselijke bevestiging.

---

# Uitwerking: het verbonden web (voorstel, 22 december 2026)

**Stand: voorstel, niet gebouwd en niet door de eigenaar vastgesteld.** Par. G
bevat de proef die laat zien wat vandaag al werkt en waar het breekt. De
aanleiding is het concept "RTG NetworkOS": iedere persoon, zaak en plek een
eigen digitale plek die niet alleen toont maar ook handelt, met de RTG-browser
als ingang. Dat concept is geschreven zonder de broncode te kennen. Hieronder
staat het naast wat er werkelijk is. Par. B is gelezen in de code, niet getest.

## A. De conclusie vooraf

Het meeste bestaat al, maar het hangt niet aan elkaar. De browser zoekt sites en
bedrijfsnamen, terwijl de Mall ernaast al aanbod, vrije momenten en aanvragen
kent. **Het werk is daarom vooral verbinden, niet bouwen.**

Er komt geen product "NetworkOS" bij. World Network is deze laag al, en de
vier-productregel (`PLATFORM.md` par. 0) laat geen vijfde app toe. Voor een lid
heet het gewoon **RTG Browser** en **Mijn website**.

## B. De twintig bouwstenen tegen de code

**Staat** = de kern is er. **Verbinden** = de delen zijn er, de draad ertussen
niet. **Ontbreekt** = nog te maken. **Besluit** = eerst een keuze van de eigenaar.

| Bouwsteen uit het concept | Wat er al is | Stand en wat resteert |
|---|---|---|
| Living Web | `kern/webplatform-live.js`: live blokken voor menu, kamers, agenda, winkel, vacatures | **Staat** voor zaken. **Ontbreekt** voor leden: hun site is alleen tekst en beeld |
| Intent Engine | `kern/mall/concierge.js` (zin naar filters, met terugval zonder AI), `kern/experience/network-compose.js` (tot acht onderdelen) | **Verbinden**: de browser gebruikt geen van beide |
| Universal Search | `kern/mall/zoek.js`; `/api/browser/zoek` zoekt alleen sites en bedrijfsnamen | **Verbinden** |
| Economic Graph | `kern/experience/network-graph.js`, `kern/commerce/graaf.js` | **Staat** als leeslaag; blijft zonder eigen opslag |
| Reverse Marketplace | `kern/mall/aanvragen.js`: plaatsen, reageren, kiezen, aanvaarden, afronden | **Staat** voor één vak per vraag. **Ontbreekt**: één vraag met meerdere onderdelen |
| Collaboration Engine | `kern/synergie.js`: pakket van 2 tot 5 zaken, ieder tekent voor zijn aandeel | **Staat**. **Verbinden** met een aanvraag, plus de punten in par. D |
| Agent Exchange | `kern/stuur/mandaat.js`, `kern/namens/`, `kern/agentteken.js` | Grenzen **staan**. Overleg tussen twee agents **ontbreekt** |
| Opportunity Engine | `kern/mall/vraagbeeld.js`: tekorten per plaats, zonder personen | Vraagkant **staat**. Koppeling aan vrije capaciteit **ontbreekt** |
| Capacity Exchange | `kern/mall/stand.js`, `stand-agenda.js`, `extern.js` | Tonen **staat**. Restcapaciteit aanbieden aan andere zaken **ontbreekt** |
| Service Protocol | `kern/mall/aanbodvorm.js` en `kern/commerce/werkwoordlijst.js` | Intern **staat**. Een export in een open standaard **ontbreekt** |
| City Engine | `kern/stadsweefsel/`, `kern/mall/plek.js`, `apps/stad.html` | **Verbinden**: geen stadspagina in de browser |
| Destination Engine | `kern/reis*`, `kern/reisoplosser.js` | **Staat** bij TravelOS; blijft daar |
| Identity Layer | codenamen, `kern/paspoort.js`, RTG iD | **Staat** |
| Consent Engine | `kern/consent*.js` | **Staat**; nieuwe deling wordt daar geregistreerd |
| Trust Web | `kern/paspoort.js`, `kern/persoonseis.js`, `kern/aanmeldingen/bewijs.js` | Controles **staan**. **Verbinden**: de browser toont niet wát gecontroleerd is |
| Transaction Engine | `kern/pay/`, `kern/commerce/`, `kern/handelsketen.js` | **Staat**; er komt geen tweede betaalweg |
| Social Economy | `kern/rtfos/`, waaronder `ruil.js` (buurtruil zonder geld) | **Staat**, bewust gescheiden van de commerciële economie |
| Knowledge Network | School, bibliotheken, LibraryOS | **Staat**; geen werk in dit plan |
| Web Federation | `kern/webdomein.js`, standaard uit | **Besluit**: hierdoor kan iedereen meelezen |
| Developer Platform | `kern/appstore/` | **Staat** |

Van de vijf mechanismen die het concept als eerste wil bouwen, hebben er vier al
een kern. Alleen gecontroleerde agentcommunicatie is echt nieuw.

## C. De bouwvolgorde

Elke stap levert iets bruikbaars op en kan los worden teruggedraaid. De proef in
par. G en de bouwstenen in par. H veranderen de volgorde; die staat onderaan par. H.

### Stap 1. Iedereen een eigen plek

- **"Mijn website" bovenaan de browser**, met bekijken, bewerken en online
  zetten. De lege gids krijgt dezelfde knop in plaats van een verwijzing.
- **Het startontwerp is een concept.** `/api/site/persoonlijk` publiceert nu
  direct; dat wordt klaarzetten, en het lid publiceert zelf. Het concept ontstaat
  bij het eerste openen, niet bij registratie: anders ontstaan duizenden pagina's
  die niemand heeft gevraagd.
- **Hergebruik:** `genereerPersoon`, `bewaar`, `publiceer`, de maker en zijn
  versies. Geen nieuwe opslag.
- **Eerst repareren: de grens van 20.000 sites.** `kern/webmaker.js` kapt de
  lijst af na elke nieuwe site. Nagespeeld: bij een volle lijst verdwijnt de
  oudste site, ook als die online staat, en de maker krijgt gewoon "gelukt". Het
  hoort te weigeren met uitleg, zoals `kern/mall/aanvragen.js` doet.
- **Ook repareren:** de persoonlijke site wordt herkend aan zijn adres. Wie het
  adres wijzigt, krijgt een tweede. Er hoort een eigen kenmerk op.

*Klaar als:* een nieuw lid in de browser zijn concept ziet, niets online staat
zonder eigen handeling, en site 20.001 geen bestaande site verwijdert.

### Stap 2. De browser zoekt oplossingen

- Het zoekvak vraagt naast sites ook `mallZoek`, met `concierge.js` voor hele
  zinnen. Resultaten staan onder drie koppen: **Direct te regelen**, **Bedrijven**
  en **Sites van leden**.
- Een zin met meerdere onderdelen gaat naar de samensteller die hierboven staat.
- Niets gevonden? Dan **"Plaats als vraag"**, met de bestaande aanvraag vooraf
  ingevuld.
- Onbekende beschikbaarheid blijft "onbekend". De knop opent het domein dat boekt.

*Klaar als:* "tafel voor vier in Haarlem" echte aanbieders toont, en dezelfde
zoekvraag zonder AI ook werkt.

### Stap 3. Websites die iets doen

- **Leden:** een live blok "Wat ik aanbied" uit de eigen advertenties op de
  marktplaats, en een blok "Wat ik zoek". Beide staan uit tot het lid ze plaatst.
- **Zaken:** bij diensten, tafels en kamers het eerstvolgende vrije moment uit
  `stand-agenda.js`, met een knop naar de bestaande boeking.
- **Vertrouwen:** de browser toont per zaak wat er is gecontroleerd en wanneer.
  Geen score.
- Een blok leest alleen en rekent nooit zelf (`COMMERCE.md` par. 5, grens 5).

*Klaar als:* een prijswijziging of volle agenda op de site klopt zonder dat de
eigenaar zijn site bewerkt.

### Stap 4. Eén vraag, meerdere aanbieders

- Een vraag "bruiloft voor 15.000 euro" wordt een verzameling gewone aanvragen,
  één per vak. Elke zaak ziet alleen haar eigen onderdeel.
- Het lid ziet één overzicht: per onderdeel de voorstellen, de som en wat nog
  ontbreekt. Kiezen blijft per aanbieder, met een eigen bevestiging.
- Pas daarna een gezamenlijk voorstel via `synergie.js` (zie par. D).

*Klaar als:* één gedeeltelijk geslaagde vraag eerlijk toont wat rond is en wat
niet.

### Stap 5. Elkaars diensten op je site

- Een hotel kan het aanbod van een taxibedrijf op zijn site zetten, na akkoord
  van beide kanten. Dat loopt via het patroon van `kern/samenwerking.js`.
- Het blok wijst naar de echte aanbieder en zegt wie levert. Trekt één partij
  zich terug, dan verdwijnt het meteen.
- **Commissie is een besluit** (`COMMERCIE.md`, `PRIJZEN.md`) en komt niet vanzelf
  mee. Is die er, dan ziet de koper dat.

### Stap 6. Kansen signaleren

- Tekorten uit `vraagbeeld.js` naast vrije capaciteit van zaken die daar zelf voor
  kiezen. Uitkomst: een voorstel aan de zaken, nooit een automatische afspraak.
- Begin met één plaats en twee vakken, en meet of zaken er iets mee doen.

### Stap 7. Agents die voorbereiden

- De agent van een zaak zet een reactie op een aanvraag klaar; die van een lid
  vergelijkt reacties. Ze wisselen **vaste velden** uit (prijs, datum,
  voorwaarden, geldigheid) en geen vrije tekst. Zo kan de tekst van de ene partij
  de agent van de andere niet sturen.
- Het mandaat kan bestaande rechten alleen versmallen, en een mens bevestigt.
  Betalen valt er altijd buiten.

### Stap 8. Naar buiten

- Pagina's op een eigen domein krijgen schema.org-gegevens uit de bestaande
  aanbodvorm, zodat zoekmachines ze begrijpen.
- Een stadspagina bundelt sites, aanbod en events van één plaats.
- Kan pas na het besluit over `dom-eigendomein`.

## D. Wat eerst een besluit of reparatie vraagt

1. **Vlucht plus hotel is een andere zaak dan een bruiloft.** Meerdere
   reisdiensten samen verkopen kan een pakketreis zijn, met garantie en
   aansprakelijkheid (`PRIJZEN.md`, `TRAVELCOMMERCE.md`). Gezamenlijke
   reisvoorstellen blijven dicht tot een jurist de rol van RTG heeft bepaald.
2. **`synergie.js` is niet klaar voor breder gebruik.** De aankoop controleert
   geen beschikbaarheid en boekt de aandelen na elkaar. Weigert een latere
   boeking, dan draait deze code de eerdere niet terug. Eerst alles-of-niets.
3. **Medische vragen horen niet op de open vraagmarkt.** Ook een anonieme
   aanvraag kan iemands gezondheid prijsgeven. Die gaan naar de zorg- en
   Foundation-domeinen.
4. **Geen betaalde plaatsing.** Het concept noemt advertenties; `MARKETING.md` en
   `SALOON.md` sluiten betaalde rangschikking uit. Passend is alleen een aanbod
   op een vraag die iemand zelf plaatste.
5. **Ruilhandel met waarde** heeft fiscale gevolgen en is geen onderdeel van dit
   plan. De buurtruil zonder geld bestaat al.
6. **Schaal.** Gids en zoeken lopen nu door alle sites heen, en de gids toont er
   hooguit 200. Meten vóór er een site per lid staat.

## E. Hoe dit past in de lopende afspraken

`CONSOLIDATIE.md` staat geen nieuwe domeinen toe tot de domeininventaris klaar
is. Stap 1 tot en met 3 verbinden bestaande domeinen en vallen daar naar mijn
lezing buiten. Stap 4, 6 en 7 voegen gedrag toe en vragen vooraf een expliciet
akkoord. Elke stap is een eigen PR met eigen toetsen; niets gaat vanzelf live.

## F. Openstaande besluiten

| Besluit | Voorstel | Alternatief |
|---|---|---|
| Wie krijgt een website? | Alle leden met een pas, zoals nu | Ook gratis accounts, met één pagina en extra toezicht |
| Hoe begint hij? | Als concept; het lid zet hem online | Direct online, maar dan met vrijwel lege pagina's |
| Wat eerst? | De volgorde onderaan par. H: reparaties, één keten, dan het recept *vakman* | Eerst iedereen een website (stap 1) |

## G. De ketenproef: kan RTG dit vandaag al?

Op 22 december 2026 is op een tijdelijke testserver één vraag nagespeeld: *"Ik
wil mijn woning in Haarlem verduurzamen met maximaal 3000 euro"*, zonder AI. De
testgegevens bevatten geen Haarlemse zaken; de aanbiederskant is daarom ook op
Ibiza gespeeld, met een bouwbedrijf en een goudsmid. Het was een handmatige
proef en er is nog geen vaste toets van.

**Uitslag: in elke stap werkt iets, maar als losse stukken. De keten is niet
rond.**

| Stap | Wat werkt | Waar het breekt |
|---|---|---|
| **1. Begrijpen** | De concierge antwoordt en zegt eerlijk dat hij de zin als gewone zoekopdracht las | Plaats en budget komen niet uit de zin, ook al staan ze er letterlijk. Resultaat: 43 treffers, waaronder een reis naar Lissabon en een jurk. De browser vindt niets |
| **2. Ontdekken** | De samensteller zegt eerlijk dat er in Haarlem niets is | Hij kent alleen "een dienst". Op Ibiza is een APK-keuring het eerste voorstel voor een woning |
| **3. Verbinden** | De aanvraag bereikt zaken op plaats; in Haarlem ziet niemand hem | Er wordt op verdieping gekozen, niet op vak: de goudsmid krijgt de isolatieklus ook. Een gezamenlijke offerte kan niet |
| **4. Controleren** | Een reactie draagt prijs, zaak en tijd | Een prijs van 4200 euro op een budget van 3000 krijgt geen signaal. De reactie toont niet wat er over de zaak is gecontroleerd |
| **5. Uitvoeren** | Vraag, keuze en aanvaarding werken. De losse vakofferte wordt na akkoord een bevestigde boeking in de agenda van de zaak | **De grootste breuk:** een aanvaarde aanvraag wordt geen offerte of boeking. Het lid begint opnieuw in een ander scherm |
| **6. Herstellen** | Haakt de aannemer af, dan opent de vraag weer en is de andere reactie direct te kiezen | Na annuleren van de boeking blijft de offerte op "akkoord" staan |

**Subsidie en financiering horen hier niet als werkend te staan.** De regeling
"Verduurzaming woning, maximaal 4000 euro" komt uit voorbeeldregels van een
simulatie (`kern/overheid/demo-beleid.js`), maar het antwoord aan het lid zegt dat
niet. Zo'n uitkomst mag nooit in een echt plan belanden. Financiering is in deze
proef niet gespeeld en vraagt eerst de bevoegdheidslaag (`kern/bevoegdheid/`).

### De eerste verticale keten

Geen zes motoren, maar deze ene vraag van begin tot eind, voor één soort klus:

1. **Lezen zonder AI.** Bekende plaatsen, bedragen en datums haalt gewone code
   uit de zin. AI mag aanvullen; het lid ziet en verbetert wat er begrepen is.
2. **Vak op de aanvraag.** De vraag gaat naar passende genres, niet naar een hele
   verdieping. `kern/handelsketen.js` doet dit tussen zaken al.
3. **Signaal bij de reactie:** boven budget, en welke controles RTG heeft gedaan.
4. **De draad van keuze naar offerte.** Aanvaardt de zaak, dan ontstaat met
   dezelfde gegevens een vakofferte met verwijzing naar de aanvraag. Het bestaande
   akkoord maakt de boeking.
5. **Terugweg.** Annuleren werkt door in offerte en aanvraag, zodat het lid een
   andere zaak kan kiezen.
6. **Een vaste ketenproef** met dit verhaal, inclusief een afhaker en een dubbele
   verzending.

*Klaar als:* het lid één keer zijn vraag stelt, één voortgang ziet en na een
afhaker verder kan zonder iets opnieuw in te vullen. Pas daarna hetzelfde patroon
bij een tweede markt. Blijkt daar veel eigen code nodig, dan is het geen generiek
mechanisme en hoort dit plan te worden herzien.

## H. Bouwstenen: een onderneming samenstellen zonder te programmeren

Aanvulling van de eigenaar, 22 december 2026: een gebruiker moet niet alleen een
website bouwen, maar RTG-functies kunnen combineren. **Dit wordt de kern van het
voorstel.** De website is dan de buitenkant van wat iemand heeft samengesteld.

### Wat er al ligt

`CREATE.md` par. 3 onderscheidt drie soorten blokken: **inhoud** (12), **view**
(1, leest een bron) en **handeling** (1, het formulier). Lego voor ondernemingen
betekent dus vooral: van één handelingsblok naar een kleine, gecontroleerde set.
De functies erachter bestaan grotendeels.

| Bouwsteen | Eigenaar vandaag | Wat er nodig is |
|---|---|---|
| Reserveren | `/api/reserveer`, `kern/vakwerk/` | Blok voor zaken; een boekbare agenda voor gewone leden heb ik niet gevonden |
| Betalen | `kern/pay/`, `kern/commerce/` | Het blok opent de bestaande afrekening en rekent nooit zelf |
| Winkel | `webplatform-live.js`, bron `winkel` | **Gebouwd maar onbereikbaar:** de maker bewaart het blok stil als "contact" (nagespeeld) |
| Gastenlijst | `/api/event/rsvp`, bijeenkomsten in `kern/genootschap/` | Blok, plus een keuze: event van een zaak of bijeenkomst van een groep |
| Ledenbeheer | `kern/genootschap/`, `kern/clubs/` | Blok "word lid" dat een aanvraag doet; de beheerder laat toe |
| Onderwijs | `kern/lesmaker.js`, `kern/connect/` | Blok dat een les of leertraject opent; kinderen houden hun eigen regels |
| Samenwerking | `kern/samenwerking.js`, `kern/synergie.js` | Blok met aanbod van een partner, na akkoord van beide kanten |
| AI-agent | `kern/stuur/mandaat.js` | Eerst alleen voorbereiden: vragen sorteren, antwoord klaarzetten |
| Sponsoring | `kern/rugdekking/` | **Besluit:** `RUGDEKKING.md` is het besluit vóór de sponsorknop |
| Ruilhandel | `kern/rtfos/ruil.js`, zonder geld | **Besluit** zodra er waarde of een bedrijf bij komt |

### Eén contract per bouwsteen

De bouwstenen worden geen nieuw domein maar een **register**: een gesloten lijst
in de vorm van `kern/appstore/machtigingen.js`. Elke bouwsteen verklaart:

- **wie de eigenaar is**, en welke bestaande route hij opent;
- **wat hij nodig heeft**: pas, genre, vergunning, vakbewijs of 18+;
- **wat je mag instellen**, als vaste velden en nooit als vrije code;
- **wat er gebeurt bij herhalen**, volgens de zes klassen van `kern/mutatie.js`;
- **wat de bezoeker ziet** als de bouwsteen uitvalt.

De server toetst dit bij plaatsen, bij publiceren **en bij elk gebruik**. Een
blok op een pagina geeft dus nooit recht op een handeling. Verloopt een
vergunning, dan sluit het blok vanzelf.

### Drie niveaus, in deze volgorde

1. **Recepten.** Eén keuze zet een werkend geheel klaar: *fotograaf* (portfolio,
   offerte, afspraak), *vereniging* (leden, bijeenkomst, gastenlijst), *docent*
   (lessen, aanmelding). Dit is voor de meeste mensen genoeg.
2. **Losse bouwstenen.** Zelf toevoegen, weghalen en instellen in de maker.
3. **Verbindingen.** "Als een offerte akkoord is, zet dan de les klaar." Alleen
   uit een vaste lijst van gebeurtenissen en gevolgen.

Niveau 3 is het moeilijkste. Daar ontstaan lussen, dubbele uitvoering en
gevolgen die niemand overziet. Daarom: maximaal één gevolg per verbinding, geen
verbinding die een andere start, alleen gevolgen die veilig herhaalbaar zijn, en
een zichtbaar logboek. Geld, toegang en contracten mogen nooit een automatisch
gevolg zijn; daar wordt het een klaargezette taak voor een mens.

### Wat dit niet wordt

- **Geen eigen code van gebruikers.** Dat is de App Store, met zijn keuring en
  afgesloten cel. Een app van derden kan later een bouwsteen worden.
- **Geen gedeeld projectmodel.** `CREATE.md` mat dat makers bijna niets delen.
  Een bouwsteen wijst naar zijn domein en kopieert er niets uit.
- **Geen onderneming zonder ondernemer.** Wie structureel verkoopt, loopt langs
  de bestaande controles voor een zaak. Een blok is geen omweg daaromheen.

### Hoe dit samenvalt met de ketenproef

De ketenproef vond de zwakke plek al: twee bestaande functies die niet op elkaar
aansluiten. Lego op losse aansluitingen valt uit elkaar. Daarom eerst één recept
met een echte keten eronder.

**Eerste recept: vakman.** Website, vraag, offerte, akkoord, afspraak, met de
terugweg uit par. G. Dat raakt maar één nieuw soort blok ("Vraag een offerte") en
bewijst het hele contract.

*Klaar als:* een vakman zonder uitleg het recept kiest en publiceert, een klant
via die website een afspraak krijgt, en een afhaker of dubbele klik geen verloren
of dubbele klus oplevert. Daarna het tweede recept (vereniging), dat heel andere
functies gebruikt. Past dat in hetzelfde contract, dan is het echt Lego.

### Aangepaste volgorde

1. Reparaties: de grens van 20.000 sites, het winkelblok en de offerte die na
   annuleren op "akkoord" blijft.
2. De keten uit par. G voor één soort klus.
3. Het register met het recept *vakman*.
4. "Mijn website" in de browser (stap 1 uit par. C), nu met recepten als begin.
5. Het recept *vereniging*, als toets of het contract standhoudt.
6. Pas dan losse bouwstenen, verbindingen en de overige stappen uit par. C.

## Uitvoering 27 december 2026: universele coördinatie, eerste vakmanketen

**Eigenaarsbesluit voor deze bouwstap.** World Network verbindt doelen,
bevoegdheden, mogelijkheden en aantoonbare uitkomsten over bestaande domeinen.
De horizon is maatschappelijke samenwerkingsinfrastructuur: van huishouden en
buurt tot stad, regio en internationale samenwerking. Dit verleent geen nieuwe
bevoegdheden aan RTG, AI, commerciële partijen of een relatie in de graaf.
FoundationOS blijft onafhankelijk; zorg, relaties en financiën worden niet
meegenomen in commerciële ontdekking. PLATFORM, CIVILIS, CREATE, COMMERCE,
GEMEENSCHAP en MAATSTAF blijven de bestaande domeingrenzen bepalen.

De online gecontroleerde bouwbasis was de open concept-PR #808, head
`473b14665cc87e7453b8ff5f28107bb33d272798`, opvolgend aan de eerder onderzochte
kandidaat `267d6f855c87838b766af520284bb1beb11aec55`. #799 wordt niet opnieuw
als losse integratie aangeboden. Deze bouwstap staat op een eigen branch;
geen merge, deployment of wereldwijde kwalificatie hoort bij dit besluit.

### De 25 functionele netwerkgebieden

Dit is het richtinggevende bereik, geen verklaring dat 25 netwerken zijn
opgeleverd. Iedere aansluiting vraagt eigen bevoegdheids-, herstel- en
uitkomstproeven. De genoemde domeinen zijn de aansluitrichting; hun bestaande
broncontracten bepalen welke functies daadwerkelijk gebruikt kunnen worden.

| Gebied | Bestaande aansluitrichting / te behouden grens |
|---|---|
| Identity | Identiteit, rollen, vertegenwoordiging; rechten actueel toetsen |
| Personal | LivingOS, relaties en agenda; persoonlijke context alleen op verzoek |
| Human Development | School, LibraryOS en WorkOS; leren is geen automatische kwalificatie |
| Community | GEMEENSCHAP en verenigingen; deelname en rollen blijven lokaal |
| Care & Support | Zorg en ondersteuning; geen commerciële afleiding |
| Enterprise | Zaakprofiel en WorkOS; vertegenwoordiging is expliciet |
| Commerce | Commerce, Mall en brondomeinen; geen gezamenlijke schijnafrekening |
| Procurement | Bestaande inkoop en leveranciers; afzonderlijke afspraken |
| Capacity | Agenda, locaties en capaciteit; alleen de bron reserveert |
| Workforce | Werk, opdrachten en kwalificaties; geen mensenscore |
| Financial | Pay, facturen en financiële bronnen; één geldwaarheid |
| Innovation | Kennis, projecten en ondernemingen; toestemming voor samenwerking |
| Mobility | Vervoer en logistiek; eigen capaciteit en uitvoering |
| Spatial | Locaties en werkplekken; gebruiksrecht is geen eigendomsrecht |
| Destination | TravelOS, verblijf en bestemmingen; afzonderlijke verplichtingen |
| Resource | Materialen, energie en circulariteit; beschikbaarheid onderbouwen |
| Environmental | Milieu en duurzaamheidsbronnen; claims vragen bewijs |
| Civic | Gemeente en publieke diensten; bevoegd gezag blijft beslissen |
| Institutional | School, instellingen en stichtingen; institutionele rollen |
| Solidarity | FoundationOS en vrijwilligerswerk; vrijwillig en onafhankelijk |
| Cultural | Cultuur, evenementen en makers; rechten blijven bij de bron |
| Living Web | Webplatform en makers; publiceren blijft een eigenaarsbesluit |
| Knowledge | LibraryOS, School en bronnen; herkomst zichtbaar |
| Developer | App Store en integraties; toelating, machtigingen en versies |
| Intelligence | Rahul en Loop Fabric; interpretatie is geen menselijke bevestiging |

### Vijftien mechanismen met een toetsbare grens

Intent Resolution onderscheidt invoer van interpretatie. Capability Discovery
vindt werkelijk gepubliceerd aanbod. Relationship Intelligence projecteert
bevestigde relaties zonder rechten te verlenen. Demand Aggregation bundelt
alleen vrijwillige vraag en behoudt afzonderlijke verplichtingen. Capacity
Exchange leest beschikbaarheid; de capaciteitseigenaar reserveert. Composition
laat ontbrekende onderdelen staan. Negotiation & Agreement bewaart versies,
geldigheid en expliciet akkoord. Trusted Execution verlangt bronbewijs.
Commitment Management toont de verschillende bronstanden zonder nieuwe
statusadministratie. Dependency Intelligence verklaart gevolgen zonder ze
stil uit te voeren. Continuity & Recovery onderscheidt hervatten, terugdraaien,
compenseren en vervangen. Outcome Verification scheidt aanbod, afspraak,
uitvoering, ontvangst en betaling. Network Learning gebruikt begrensde
procesgegevens binnen Loop Fabric. Network Governance regelt toelating,
schorsing, klachten, contractversies en lokale verantwoordelijkheden.
Federation sluit alleen afzonderlijk toegestane externe functies aan.

Iedere nieuwe overdracht specificeert actor, actueel gezag, doel, broneigenaar,
bronreferentie, revisie, voorwaarden, actualiteit, benodigde toestemming,
concrete handeling, herhalingsgedrag, duurzaam resultaat, herstel, intrekking en
bewijs. Dat is een beoordelingscontract, geen universeel opslagobject. De
vakmanketen gebruikt daarvoor bestaande aanvraag-, offerte- en boekingsvelden.

### Gebouwde eerste verticale aansluiting

`webplatform-recepten.js` registreert versie 1 van vakman voor bouw en installatie.
Het bestaande World Network-contract verwijst naar dat register. De zaakmaker
maakt een concept; publiceren blijft de bestaande managerhandeling. De knop
opent Mijn Mall bij het aanvraagformulier met het gekozen vak en de zaakcode.
De klant beschrijft en verstuurt de aanvraag zelf. Een bestaand ontwerp wordt
niet stil vervangen en bestaande adressen en publicatierechten blijven gelden.
De RTG-browser maakt uitsluitend de vaste receptingang klikbaar. Op een eigen
domein verwijst die naar de geconfigureerde HTTPS-APP_URL; ontbreekt die, dan
wordt de route naar de leden-app uitgelegd zonder een niet-werkende knop.
Vrije makerlinks, tokens in adressen en alternatieve uitvoeringsroutes worden
door deze receptkoppeling niet geactiveerd.

Mall beheert vraag, budget, reacties en keuze. Het vak en eventueel de gekozen
zaak begrenzen wie de aanvraag ziet. Een reactie boven het budget is zichtbaar
als zodanig; het is geen geaccepteerde prijs. Bij aanvaarding maakt Vakwerk één
offerte en bewaart de collectiepoort aanvraagverwijzing en offerte atomair.
Een herhaling controleert opnieuw bevoegdheid en verwijst naar hetzelfde werk.
Geen losse CRM-rij, centrale order of tweede boekingsadministratie ontstaat.

De manager biedt prijs, datum, begintijd, duur en geldigheid aan. De klant ziet
die gegevens en bevestigt de offerteversie. Pas dan legt de bestaande
boekingspoort capaciteit vast. Werktijden, blokkades, verstreken tijd, actuele
zaakbeschikbaarheid en overlap worden opnieuw getoetst. De afspraak is
achteraf te betalen; akkoord betekent nooit betaald. Werkbon, uitvoering,
beoordeling, annulering, betaling en eventuele restitutie blijven bij hun
bestaande domeiningangen.

De directe, oudere offerte-ingang blijft bestaan. De verplichte tijdvak- en
versievelden gelden in deze stap voor offertes uit het vakmanrecept; oudere
vrije offertes zijn daarmee niet met terugwerkende kracht tijdvakboekingen.
De website- en offertecapaciteitsgrens weigert nieuwe creatie met 503 in plaats
van eerdere gegevens te verdringen. Dit is behoud, geen onbeperkte schaalclaim.
De winkelbron wordt door de bestaande maker bewaard.

### Annulering en herstel

| Situatie | Handeling en acceptatie |
|---|---|
| Klant stopt vóór overdracht | Bestaande aanvraag intrekken; geen offerte of boeking |
| Klant stopt vóór akkoord | Offerte intrekken bij Vakwerk; geen capaciteit of geld vastgelegd |
| Akkoord is vastgelegd | Annuleren via de bestaande boeking; historische offerte blijft bewaard |
| Betaling of restitutie onzeker | Bestaande betaalclaim controleren; geen vervangende automatische boeking |
| Antwoord op aanvaarden verloren | Zelfde aanvraagversie herhalen; hetzelfde offerte-id |
| Antwoord op akkoord verloren | Zelfde offerteversie herhalen; dezelfde boekingsreferentie |
| Opslag weigert | Geen positieve bevestiging en geen halve overdracht; dezelfde handeling hervatten |
| Aanbod verlopen of capaciteit bezet | Geen boeking; klant en zaak moeten opnieuw afspreken |
| Bronobject ontbreekt | Onbekend tonen; geen voltooiing of annulering afleiden |
| Andere uitvoerder nodig | Eerst bestaande verplichting afhandelen; daarna bewust nieuwe aanvraag |
| Werk uitgevoerd | Bestaande werkbon en uitvoeringsstand; betaling afzonderlijk controleren |

De huidige boekingsbron gebruikt onder meer `geweigerd` voor een geannuleerde
achterafafspraak. Offertes tonen de actuele boekingsstand naast het historische
akkoord. Een onbereikbare leverancier, lege zoeklijst of time-out bewijst geen
annulering. Gekoppelde aanvragen kunnen niet via “afronden” of “heropenen” een
lopende offerte of boeking omzeilen. Het aanvraagverloop blijft terugvindbaar.

### Acceptatie en volgende uitvoering

De bronproeven controleren behoud bij 20.001 websites en 5.001 offertes,
herladen van winkelblokken, één overdracht, opslagfalen, ingetrokken gezag,
vakfiltering, budgetwaarschuwing, tijdvakvastlegging en herhaald akkoord.
`test/worldnetwork-http.test.js` loopt concept, publicatie, gerichte aanvraag,
reactie, keuze, offerte, akkoord en annulering door via echte routes, en leest
de offerte en boekingsstand opnieuw na een nette serverherstart. RAM-herladen
is geen procesherstart; een lokale HTTP-server is geen productiecluster.
Deze proeven vervangen geen volledige appmeting, browserproef, concurrente
PostgreSQL-proef, betaalproef of releasekwalificatie. Bestaande bewijsregisters
worden door hun producenten bijgewerkt, nooit handmatig groen gemaakt.

De concrete vervolgreeks voor Codex blijft: (1) inventariseer capabilities en
bronrechten, (2) herstel integriteitsgaten, (3) kwalificeer verticale ketens,
(4) verbind bestaande makers, browser en uitvoerbare bouwstenen, (5) voeg
vrijwillige vraagbundeling en capaciteitsuitwisseling toe, (6) sluit Rahul en
procesleren gecontroleerd aan, (7) bewijs externe interoperabiliteit, (8) voer
regionale belasting-, herstel- en onafhankelijke kwalificatie uit. Iedere fase
vereist eigen meetbaar bewijs vóór bredere beschikbaarstelling.

Vereniging is het tweede contractonderzoek: ledenaanmelding, bevoegd bestuur,
bijeenkomst, gastenlijst, intrekking en uitvoering bij hun bestaande eigenaars.
Het wordt pas een uitvoerbaar recept nadat die keten zelfstandig is bewezen.
Horeca, mobiliteit en onderwijs volgen hetzelfde beginsel. De scenario's hotel
openen, wijkontwikkeling en omscholing zijn richtinggevende samengestelde
klantreizen, geen functionaliteitsclaim van deze eerste bouwstap.

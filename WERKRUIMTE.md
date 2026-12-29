# RTG Spatial Workspace

> **RTG Desktop is not a collection of pages. It is a movable operational space.**

`ONTWERP.md` legt de vormtaal vast, `PLATFORM.md` hoe apps zich tot elkaar
verhouden. Dit bestand legt vast hoe RTG zich op een groot scherm gedraagt.

Wat het **niet** wordt:

- geen klassieke Windows-desktop met titelbalken en drie knopjes;
- geen SaaS-sidebar links met één pagina rechts;
- geen `max-width: 1200px` op een 32-inch scherm.

## Wat hier is herzien, en waarom het hier staat

Hier stond dat de desktop "fundamenteel iets anders is dan de mobiele app, niet
een uitvergroting ervan", en in de lijst hierboven stond "geen grotere mobiele
app". Dat is een besluit dat is teruggedraaid, dus het hoort hier niet meer te
staan alsof het nog geldt.

De werktafel draait sinds deze ronde **op elke breedte**. Wat met de breedte
verandert is de vorm en niet wat er is:

| | telefoon | vanaf 1000px |
|---|---|---|
| de bank met de werelden | een lade van onderen, met een greep in de tabbalk | een vaste rail links |
| bladen | één in beeld, de rest staat in de tabbalk | tot twee naast elkaar, met een sleepbare scheiding |
| het beginscherm | de klok met de werelden | dezelfde klok, in het tabletkader met de wings ernaast |

Twee dingen zijn dus GELIJK op beide, en dat is de kern: het beginscherm, en
wat er gebeurt als je een app opent. De werktafel is geen laag die over de home
valt — hij ontstaat als je iets opent en verdwijnt met het laatste blad.

Wat daarmee vervalt is de derde regel uit paragraaf 1 hieronder ("telefoon, het
bestaande OS"): RTG Mobile is niet langer een eigen omgeving naast de shell,
maar dezelfde shell in zijn smalle vorm.

Wat NIET vervalt: de wél gebouwde stukken van paragraaf 11 (werkruimtes, ⌘K,
slepen) zijn met de muis en het toetsenbord ontworpen en hebben op een telefoon
nog geen vorm. Ze staan er, ze doen daar alleen niets.

---

## 1. Drie omgevingen, één shell

| Naam | Voor | Waar |
|---|---|---|
| **RTG Mobile** | de persoonlijke wereld | telefoon — dezelfde shell, smalle vorm |
| **RTG Workspace** | waar iemand werkt | laptop en groter |
| **RTG Command** | besturing en toezicht | operations, directie, security |

Eronder ligt **de RTG Spatial Shell**: vensters, docking, formaat, context,
slepen, werkruimtes, toetsenbord, meerdere schermen en AI-schikking. Elke app
erft dat gedrag; geen enkele app vindt zelf uit hoe desktop werkt. Dat is niet
alleen prettiger, het is de enige manier waarop twintig apps hetzelfde blijven
doen.

---

## 2. De centrale console

Midden op het scherm staat een smalle console (420–520px). Geen menu met twintig
apps, maar **de huidige context**:

```
RTG COMMAND
Rahul · Nederland / RTG
⌘K  Vraag of open iets

NU          3 dingen vragen aandacht
WERELDEN    Reizen · Geld · Werk · Salon · Huis
ACTIEF      Reizen · Mail · Agenda · Finance
RAHUL       "Wat wil je doen?"
```

De console is het **anker**, niet de navigatie-sidebar. Alles eromheen is vrije
werkruimte: een digitale commandotafel.

**De console beweegt mee.** Bij één open app staat hij naast die app; bij vier
staat hij in het midden met apps eromheen; wordt één app dominant, dan schuift de
console naar de rand. De werkruimte vormt zich rond het werk, niet andersom.

---

## 3. Surfaces, geen vensters

Een app is een **surface**. Een surface kan bewegen, van formaat veranderen,
docken (links/rechts/boven/onder), zweven, tijdelijk volledig scherm worden,
inklappen tot een smalle rail, aan de console vastklikken, naar een tweede
scherm, en samen met andere surfaces als werkruimte worden bewaard.

**Frameless.** Geen dikke rand, geen titelbalk met drie knopjes — dat is Windows
in bordeaux. In plaats daarvan één **dunne gouden RTG Handle** bovenaan:

```
 ─────────                         ← de handle: pakken = bewegen
 REIZEN                       ···
 ─────────────────────────────────
 3 komende reizen    + Nieuwe reis
 29 AUG   Ibiza
 17 SEP   Gstaad
 06 OKT   Monaco
```

| Handeling | Gevolg |
|---|---|
| handle slepen | surface beweegt |
| naar schermrand slepen | dockt daar |
| naar de console slepen | koppelt eraan |
| dubbelklik op handle | focus (Deep) |
| rand aanwijzen | `grab · resize · dock` verschijnt subtiel |

---

## 4. Drie zoomniveaus per surface

| Stand | Toont |
|---|---|
| **Glance** | `REIZEN · 3 komend · 3 wachten · €5.830` |
| **Work** | het register, de normale app |
| **Deep** | register + filters + dossier + tijdlijn |

Klik je Finance aan terwijl Reizen Deep staat, dan wordt Finance Deep en krimpt
Reizen vanzelf naar Glance. Daardoor voelt de werkruimte vloeiend in plaats van
als een stapel vensters.

---

## 5. RTG Context Linking

Dit maakt het meer dan een windowmanager. Selecteer je in Reizen een boeking:

```
RTG-R-6F612F · Ibiza
```

dan volgt de rest **automatisch**:

| Surface | Wordt |
|---|---|
| Mail | berichten over RTG-R-6F612F |
| Finance | transacties gekoppeld aan die boeking |
| Agenda | Ibiza, 29 augustus |
| Bestanden | documenten van deze reis |
| Rahul | context: Ibiza / RTG-R-6F612F |

Vijf zelfstandige apps gedragen zich tijdelijk als één applicatie. Dat is exact
de super-app-regel uit `PLATFORM.md`: **de apps houden hun diepte, de bovenlaag
verbindt ze.**

**De regel eronder:** de shell verstuurt alleen een **verwijzing** (soort, id,
label), nooit een kopie van de gegevens. Elke surface lost die verwijzing op met
zijn eigen sessie en zijn eigen rechten. Anders wordt de werkruimte een sluiproute
om iets te zien waar je niet bij mag — precies de fout die de Media OS bij het
delen van een stuk in een gesprek al vermeed.

---

## 6. Objecten slepen tussen apps

Niet alleen surfaces bewegen; de **objecten** bewegen door RTG heen.

| Sleep | Naar | Gevolg |
|---|---|---|
| een mail | Reizen | toevoegen aan dossier |
| een persoon | Agenda | uitnodigen |
| een factuur | een boeking | koppelen |
| een foto | Salon | nieuwe post |
| een voertuig | Dispatch | toewijzen |
| een hotelreservering | Agenda | reisblok toevoegen |

Dat maakt het een *operating environment* en geen verzameling webpagina's.

**Een sleep is een voorstel, geen handeling.** Loslaten toont wat er gaat
gebeuren en wie het uitvoert; bevestigen doet een mens. Dezelfde drempel als bij
geld en bij Rahul (`CLAUDE.md`).

---

## 7. Werkruimtes

Een gerangschikte set surfaces is opslaanbaar en met één klik terug te halen.

```
Mijn Directie   Command centraal · Finance linksboven · Agenda linksonder
                Operations rechts · Mail als rail · Rahul in Command

Reisbureau      Reizen rechts · Mail links · Klantdossier rechts
                Agenda onder · Finance zwevend

Restaurantavond Kassa · keuken · reserveringen · bezetting · voorraad
```

Eén klik en de hele kamer staat er. Dat voelt zwaarder dan "apps openen", en dat
is het ook.

---

## 8. Extra pixels worden extra informatie

| Scherm | Comfortabel |
|---|---|
| laptop | 2–3 surfaces |
| 27 inch | 3–4 |
| ultrawide | 5–6 |
| twee schermen | één werkruimte over beide |

Een 32-inch scherm hoort **méér RTG** te tonen dan een laptop, niet hetzelfde
maar groter. De dichtheid schaalt mee (`ONTWERP.md` par. 2): meer ruimte betekent
een dichtere modus, niet grotere letters.

---

## 9. Rustig blijven met vijf apps open

Vijf surfaces mogen nooit vijf gekleurde vensters worden.

- diep zwart/antraciet als grond;
- bordeaux voor grote omgevingsvlakken;
- ivoor voor tekst;
- **goud alleen voor focus, autoriteit en interactie**;
- één uiterst subtiele contextkleur per actieve wereld.

Een surface draagt: 1px haarlijn, minimale radius, zachte diepte, en een dunne
gouden handle **alleen als hij actief is**. Precies één surface is actief.

**Ruimte tussen de surfaces** (12–20px workspace gutters) is geen decoratie: het
is wat maakt dat de apps als losse voorwerpen op een commandotafel liggen in
plaats van als een dichtgeplempt raster. Dat is de combinatie waar het om gaat —
lucht én informatiedichtheid.

---

## 10. De console is de navigator

Geen sidebars overal. `⌘K` in de console doet het werk:

```
facturen ibiza        → Finance opent, gefilterd op Ibiza
boekingsnummer 6F612F → Reizen opent dat dossier
maak ruimte voor mail → Rahul herschikt de werkruimte
```

En daarmee wordt Rahul nuttig in plaats van decoratief:

> *"Zet mijn werkdag klaar."* → Agenda linksboven, Mail links, Werk centraal,
> CRM rechts, console versmalt, drie urgente onderwerpen open.
>
> *"Ik wil alleen alles rondom Ibiza zien."* → irrelevante surfaces sluiten,
> Reizen + Mail + Finance + Bestanden + Agenda openen, alle vijf op Ibiza.

Ook hier geldt de bestaande drempel: **Rahul schikt de ruimte, maar verstuurt
niets en betaalt niets.** Een model dat vensters verplaatst is iets anders dan
een model dat handelingen doet.

---

## 11. De volgorde van bouwen

Klein en omkeerbaar, en elke stap levert op zichzelf iets op.

1. ✅ **Deze specificatie.**
2. **De shell-primitieven**: surface, handle, verplaatsen, docken, de drie
   zoomstanden, en de gutters. Zonder inhoud, puur het gedrag.
3. **De console** als anker, met de actieve surfaces erin.
4. **Context Linking**: de verwijzingenbus, en twee apps die erop reageren.
5. ✅ **Werkruimtes** bewaren en terughalen (`shared/rtg-schil/06-werkruimtes.js`).
   Wat er bewaard wordt is met opzet weinig: per surface een naam, een adres,
   de zoomstand, en alleen bij een zelf neergezette surface de rechthoek. Geen
   inhoud, geen sessie. Een werkruimte is een MEUBELPLAN; wie hem terughaalt
   opent dezelfde apps opnieuw met zijn eigen rechten. Stond er inhoud in, dan
   was hij een tweede administratie en een sluiproute langs de rechten --
   precies wat par. 5 over Context Linking al verbiedt. `test/werkruimte.e2e.js`
   bewaakt dat: het meubelplan mag geen andere velden dragen.
6. ✅ **⌘K** in de console. Opent apps, haalt een bewaarde werkruimte terug en
   sluit een surface. Geen fuzzy zoeken en geen scores: wat je typt staat
   vooraan, daarna wat het bevat. Een palet dat je niet kunt voorspellen, kun
   je ook niet uit je hoofd leren -- en daar bestaat het voor.
7. ✅ **Slepen van objecten** tussen surfaces, met de bevestigingsstap
   (`shared/rtg-schil/06b-objecten.js`). Het koppelvlak is een gesprek van vier
   berichten, alle vier same-origin `postMessage`:

   ```
   app   -> schil   sleep-start    {object:{soort,id,label,velden}}
   schil -> app     sleep-kan      "kun jij hier iets mee?"
   app   -> schil   sleep-kan-ja   {wat:'ik zet er een afspraak van'}
   schil -> app     sleep-doe      pas NA bevestiging door een mens
   ```

   **Zwijgen is nee.** Een app die de soort niet kent antwoordt niet, en licht
   tijdens het slepen dus niet op. **De schil draagt een verwijzing, nooit een
   dossier**: soort, id, label en een handvol `velden` die de verzender al op
   het scherm had staan — dezelfde regel als bij Context Linking, en de
   ontvanger doet de handeling met zijn eigen sessie en zijn eigen rechten.

   Eerste paar dat het doet: **Reizen → Agenda** ("zet deze reis als afspraak").
   `test/werkruimte-objecten.e2e.js` bewaakt de drie regels die dit een
   operating environment maken in plaats van een desktop met vensters: loslaten
   doet niets, annuleren doet niets, en een surface die de soort niet kent is
   geen doelwit.

   *Wat het bouwen leerde:* zodra de cursor boven een surface hangt, gaan de
   pointer-events naar dat iframe en ziet de schil de muis niet meer bewegen.
   Er ligt daarom een doorzichtig vangvlak over de ruimte zolang er gesleept
   wordt — en alleen dan, want een vlak dat blijft liggen maakt elke app
   onklikbaar.
8. **Rahul schikt de ruimte.** *Nog niet gebouwd.* Nu stap 7 er is, kan dit
   wel: de shell weet welke soorten een surface aankan. Wat er nog niet is, is
   een reden om het door Rahul te laten doen in plaats van door de gebruiker —
   surfaces verplaatsen kost een sleep, en een assistent die dat overneemt moet
   het aantoonbaar beter doen. Eerst een echte werkruimte met vijf apps in
   dagelijks gebruik; dan pas is te zien wat er te schikken valt.

Stap 2 en 3 zijn de voorwaarde voor de rest: zolang een surface geen shell-gedrag
erft, bouwt elke app zijn eigen desktop en zijn we terug bij twintig stijlen.

---

## 12. De permanente schil

> **Een lid mag bij gewone navigatie niet merken dat hij tussen afzonderlijke
> RTG-producten beweegt. De applicatie blijft bestaan; alleen context en inhoud
> veranderen.**

Dat is het architectuurdoel (besluit van de eigenaar, 11 oktober 2026), en het
is met opzet een DOEL en geen toestemming voor een grote verhuizing. Een
permanente schil is hier geen prestatietruc: ook als vooruitladen een tik snel
laat LIJKEN, start bij elke documentnavigatie de stapel eronder opnieuw op
-- de sessie, de gedeelde lagen, het geheugen van het scherm. Daarom staat het
doel hier los van de vraag of de snelle verbeteringen "genoeg" zijn.

### 12.1 Wat er gemeten is, en wat dat over de vorm zegt

`npm run schilherstart` (`SCHILHERSTART.json`) loopt de weg die een duim neemt:
werktafel, een wereld uit de bank, een onderdeel binnen die wereld, Home, en
zo door alle vier de werelden. Per handeling telt hij nieuwe documenten (in de
werktafel zelf en in een blad), hoeveel Edge-balken er tegelijk in beeld
staan, scripts, KB JavaScript, API-verzoeken en de blokkade van de hoofddraad.
De eerste versie liep van adres naar adres met `page.goto`; dat is niet wat
een lid doet, en het verschil bleek de hele vraag.

Drie uitkomsten, en elk ervan stuurt het voorstel:

1. **De werktafel IS al een permanente schil.** Een wereld openen zet hem als
   blad (iframe) in de werktafel (`shared/command/werktafel.js`, `toon()`); de
   buitenste schil blijft staan, en er staat nooit meer dan één Edge-balk in
   beeld. Het gevoel "elk scherm is een eigen app" komt dus niet van twee
   schillen naast elkaar.
2. **Maar elk blad start zijn hele stapel opnieuw.** Elke tik op een wereld of
   een onderdeel is een nieuw document met 31 tot 64 scripts en 0,6 tot 0,8 MB
   JavaScript, en onder een vier keer vertraagde CPU blokkeert dat de
   hoofddraad 2 tot 3,5 seconde (graad `vermoed`). **27 scripts (362 KB) zijn in
   elk blad dezelfde** -- de gedeelde laag, ruim de helft van wat een blad laadt
   -- en een deel daarvan is schilcode die de host al draagt: de centrale
   navigatie (`ios.js`, 36 KB), de sprong (`sprong.js`), de Continue Key,
   `randen.js`. Welk deel in een blad aantoonbaar niets doet, is per laag vast te
   stellen en nog niet vastgesteld (trede 1 hieronder).
3. **Het ophalen is niet de rem; het uitvoeren is dat.** De scripts komen na
   de eerste keer uit de cache van de service worker: **0 bytes over het
   netwerk** bij een warm blad. Vooraf laden heeft dus niets meer te winnen en
   is niet toegepast. Bundelen is anders: de scripts komen parallel door de
   service worker, elk tot ~300 ms, en het laatste komt binnen op 570-644 ms van
   een document dat op 659-889 ms klaar is (zonder CPU-vertraging). Het ophalen
   via de service worker zit dus op het kritieke pad, en de 27 gedeelde scripts
   tot één samenvoegen kan dat pad korter maken -- een vermoeden, en daarom een
   proef met een voor- en nameting voordat het gebouwd wordt.

### 12.2 Er zijn al drie hosts, en er komt geen vierde

| host | waar | hoe een scherm erin komt |
|---|---|---|
| **RTG Command-werktafel** | `apps/app.html`, `shared/command/` | blad = iframe, max. twee, met kind-naar-host-overdracht (`RTGCommand.uitKind`) |
| **Spatial Shell** | `apps/werkruimte.html`, `shared/rtg-schil/` | surface = iframe met greep, docken en zoomstanden |
| **Workspace Runtime** | het Second Screen op de werktafel, `shared/interface/` | Living Module zonder iframe, via `RTGWorkspaceModuleHost`, met een bevroren capabilitycontext en een scriptbudget per stand |

De permanente schil is de **werktafel**. Hij is het enige beginscherm
(WERELD.md), hij draagt de sessie en de Edge, en hij doet het al op elke
breedte. De Spatial Shell blijft de desktopvorm van dezelfde gedachte; de
Workspace Runtime is de manier waarop inhoud ZONDER eigen document in die
schil komt. Een vierde host is precies de `VERMOGENS`-fout van OS.md, en die
wordt hier vooraf uitgesloten.

### 12.3 De migratie, in vier treden

Elke trede is los terug te draaien, en geen trede raakt een grens van een
domein: een scherm houdt zijn eigen verzoeken, rechten en bevestigingen.

| trede | wat er verandert | stand |
|---|---|---|
| **0. De host herstart niet meer** | een kale `/apps/app.html` laadt een keer in plaats van twee (app.html, "de pas van deze werktafel"), en een teruggezet blad laadt op een telefoon pas als het in beeld komt (`shared/command/geheugen.js`, `hervat`) | **staat** (11 oktober 2026) |
| **1. Een licht blad** | een scherm dat weet dat het in de werktafel staat (`rtg-in-frame`), laadt de schilcode niet die alleen de host draagt | een stap weg: eerst per laag vaststellen of hij in een blad iets doet |
| **2. Een wereld als module** | een wereld komt als Living Module in de werktafel in plaats van als iframe-document | een besluit, en eerst op een route (12.4) |
| **3. Een schil, alle werelden** | de iframe-weg wordt de terugval en niet de regel | jaren weg in de zin van PLATFORM.md: per wereld, nooit in een keer |

### 12.4 De eerste beperkte route: TravelOS, "Uw reis"

Waarom deze: er bestaat al een Living Module `travel`
(`shared/interface/modules/travel.js`, rijpheid L4) met een verklaard budget
van 40 KB in `peek` en 150 KB in `panel`, en hij leest zijn dossier langs de
bestaande ledenroute. Het werk is dus aansluiten en niet uitvinden.

**Wat de proef doet.** Een tik op TravelOS in de bank opent de module in de
werktafel in de stand `workspace`, in plaats van `reizen.html` als blad. Alle
andere onderdelen van TravelOS blijven bladen.

**Acceptatiecriteria** -- elk ervan door een meter en niet door een indruk:

1. `schilherstart` telt voor de stap "wereld TravelOS" **0 nieuwe documenten**
   en de schil blijft staan (één Edge-balk).
2. De stap laadt **niet meer dan 150 KB** JavaScript (het budget dat de module
   zelf verklaart), tegenover 668 KB als blad.
3. Wat de module toont is gelijk aan wat `reizen.html` toont voor hetzelfde
   lid: dezelfde reis, dezelfde open punten, geen voorbeeldreis. Een toets legt
   de twee naast elkaar.
4. **Geen bevoegdheid verschuift.** De module krijgt alleen de bevroren
   capabilitycontext van de runtime; geen sessietoken, geen kantoorweg. Een
   handeling die geld of een tweede persoon raakt, gaat langs dezelfde
   bevestiging als in het blad (GELD.md, LIFE.md, GRAMMATICA.md).
5. `SCHERMEIGENAAR.json` krijgt een oordeel: de module is een tweede INGANG
   naar dezelfde capability, en `reizen.html` blijft eigenaar. Zonder dat
   oordeel zakt `test/schermeigenaar.test.js` -- terecht.
6. Het geheugen groeit niet: de heap na een rondgang van tien wisselingen ligt
   binnen 10% van die na een (de module ruimt op bij `onUnmount`).
7. Toegankelijkheid zakt niet: de a11y-poorten voor de werktafel blijven op
   nul, en de module heeft een kop, een landmark en een focusvolgorde.

**Terugval.** Een vlag per route in de bank: valt de module om (een fout in
`create` of `mount`, die de host al opvangt), dan opent hetzelfde adres als
blad. Een kapotte module mag een lid nooit zonder TravelOS laten.

**Risico's, met wie ze draagt.**

- *Isolatie.* Een iframe vangt een fout van een scherm af; een module deelt
  het document. De host heeft een foutgrens per module, maar een module die
  het globale bereik vervuilt, raakt de werktafel. Tegenmaat: modules krijgen
  alleen hun eigen surface, en de proef eist nul paginafouten over de route.
- *Een tweede scherm voor dezelfde capability.* Dat is de fout waar
  SCHERMEIGENAAR.json voor bestaat. Daarom criterium 5, en daarom tonen en
  openen en nooit zelf bouwen.
- *CSS van een wereld in de host.* Een blad heeft eigen stijlen; een module
  niet. De module gebruikt de vormtaal van de host (ONTWERP.md, HERITAGE.md),
  en een wereldspecifieke stijl gaat niet mee.
- *Diepe links.* Een adres als `/apps/reizen.html#reizen` moet blijven werken;
  dat blijft een blad.

### 12.5 Wat de eerste fase opleverde, gemeten

Dezelfde meter, dezelfde route, drie rondes, op de basiscommit en op de tak
(11 oktober 2026; tellingen `gemeten`, tijden `vermoed`):

| | voor | na |
|---|---|---|
| herstarts over de route | 13 | **11** |
| waarvan de werktafel zelf | 4 | 3 |
| structureel dubbele API-verzoeken | 31 (+6 soms) | **19 (+0)** |
| API-verzoeken | 179 | 164 |
| terug naar de werktafel vanuit een losse wereld | 4 documenten, 52 verzoeken, 12 dubbel, 3,3 MB JS | **2 documenten, 37 verzoeken, 0 dubbel, 2,9 MB JS** |

De JS-heap aan het eind van de route staat er met opzet niet in: hij liep tussen
twee metingen op dezelfde commit van 9,4 naar 19,8 MB, dus hij zegt meer over
wanneer de vuilnisman draaide dan over de code.

Wat er NIET bewoog: de blokkade van de hoofddraad over de hele route (64 tegen
61 seconde, binnen de ruis), en het opstarten van een blad (31-64 scripts per
tik). Dat laatste is wat trede 1 en 2 aanpakken. De resterende 19 dubbele
verzoeken: 18 in de allereerste lading van de werktafel op een vers toestel
(de pas is daar nog nergens bekend, dus een herlading blijft daar de weg), en
een op `reizen.html`, waar de redactionele wereldlaag
(`world-widget-data.js`) `/api/reis/reizen` naast het scherm zelf leest.

Daarnaast staat er een eerste gedeelde-elementovergang: de kaart "Uw
reisboek" in TravelOS wordt de kop van het reisboek, op het bestaande
`pageswap`-mechanisme van `shared/rtg-heritage-transition.js` en het
structurele bewegingstoken (`test/gedeeld-element.e2e.js` kijkt in een blad
van de werktafel naar wat de browser werkelijk animeert).

### 12.6 De besluiten van de eigenaar (11 oktober 2026)

Het voorstel is aangenomen, en de opdracht is breder dan alleen techniek:
**RTG wordt één permanente, vloeiende applicatie, met de visuele identiteit van
de website en de Edge als de laag die de complexiteit temt.** *Calm by default,
power on demand.*

1. **TravelOS wordt de eerste wereld zonder eigen paginaherlading** -- als Living
   Module in de werktafel, met `reizen.html` als terugval, langs alle zeven
   criteria van 12.4.
2. **Trede 1 (een licht blad) gaat door**: aantoonbaar onnodige scriptuitvoering
   en dubbele verzoeken eruit, gemeten, met behoud van beveiliging en herstel.
3. **De bundelproef gaat door**, en wordt alleen behouden als de voor- en
   nameting beter zijn zonder regressie.
4. **De website is de visuele referentie** voor de hele app (filmische
   fotografie, Bodoni en Inter, bordeaux, zwart, rust, witruimte, subtiel goud),
   met de bestaande regels en componenten -- geen tweede ontwerpsysteem.
5. **De Edge is de centrale contextuele interactielaag.** De werktafel en de
   werelden blijven rustig; de Edge vangt aanvullende bediening, suggesties en
   begeleiding op. Rahul begrijpt de bedoeling en zet klaar, de Edge presenteert
   en vraagt toestemming, de uitvoering bewaakt de bevoegdheid. De Edge verbergt
   geen essentiële informatie en verleent nooit zelf een bevoegdheid (EDGE.md).
6. **Eén bewegingsgrammatica**: de vier tokens en de bestaande view transitions.
7. **Geen nieuwe technische schuld**: bestaande infrastructuur, registers en
   architectuur; privacy, toegankelijkheid, veiligheid, herstel en directe
   adressen blijven.

Werkwijze: controleerbare PR's, niets wordt zelfstandig gemerged, en er wordt
gerapporteerd met meetbare uitkomsten en afwijkingen **voordat** een tweede
wereld migreert.

**Hoe de PR's beoordeeld worden** (de eigenaar, dezelfde dag), en dit is de lat
en geen wens:

- *Een licht blad*: een laag gaat niet weg alleen omdat het eerste beeld gelijk
  blijft. Interacties, toegankelijkheid, rechten, de Edge-context naar de host
  en herstel na een fout moeten blijven werken -- een laag over gebaren of
  toetsenbord ziet een schermafdruk per definitie niet.
- *TravelOS*: dezelfde projectie (`shared/rtg-world-home.js`) gebruiken bewijst
  niet dat de functionaliteit gelijk is. Navigatie, diepe links,
  terugnavigatie, het verlopen van de sessie en bediening op een telefoon worden
  apart beproefd; de zeven criteria van 12.4 blijven leidend.
- *De visuele standaard*: de website is de referentie voor de IDENTITEIT, niet
  voor de hoeveelheid inhoud. Een wereld wordt niet voller om op de website te
  lijken; de bediening mag verschillen, en de Edge vangt de complexiteit op.

### 12.7 Wat dit voorstel met opzet NIET doet

- Geen 313 schermen tegelijk verhuizen. Per wereld, per route, met een meter.
- Geen tweede router of single-page-framework naast de werktafel.
- Geen optimistische uitvoering: een module toont "aangevraagd" waar het blad
  "aangevraagd" toont. Sneller voelen mag nooit iets beweren wat niet waar is.
- Animatie verbergt geen traagheid. Een gedeelde-elementovergang komt NA de
  meting, op een stap die al snel is.

### 12.8 Edge als tweede werkvlak — lokale uitvoering, 14 november 2026

De bestaande Command-werktafel heeft nu maximaal twee hoofdbladen en één
Edge-blad (`shared/command/surfaces.js`). Dit vervangt voor deze uitvoering de
grens van twee bladen uit 12.2; het is geen vierde host. Op desktop kunnen beide
hoofdbladen naast elkaar staan, op een smaller scherm staat één hoofdblad in
beeld. Het Edge-blad blijft daarnaast actief. Vastzetten en wisselen verplaatsen
geen iframe in de DOM en laden het document niet opnieuw. Daardoor blijven een
concept, selectie en lopende media bij die handelingen behouden. Een vol
Edge-blad wordt niet stilzwijgend vervangen. Home laat het Edge-blad staan;
uitloggen of de sessiegrendel sluit beide werkvlakken.

De lippen klappen de Edge uit, ook met Ctrl/⌘K. Sinds 22 december 2026 is dat
de Edge van het Design System als gast (`EDGE.md` par. 15.2), met zoeken, Rahul,
de handelingen van het open blad en de bladen waar iemand mee bezig was;
`shared/edge/command-center.js` bezit de plek en de rij van het tweede vlak. De gids leest de bestaande wereldcatalogus,
handelingsbestemmingen en appacties; hij kent geen eigen rechtenregister en
controleert de beschikbare bestemming opnieuw bij het openen. Vindbaarheid van
een bestemming is geen bewijs dat iedere achterliggende werkstroom getest is.

Chat blijft van Comm en bellen van de bestaande eigenaar in `app-main`.
`shared/edge/communication.js` toont alleen diens gespreksstand en bediening:
verkleinen, terughalen en ophangen maken geen tweede verbinding. Dezelfde
oorsprong, sessie en contactvoorwaarden blijven gelden. Bevestigingen van
schermhandelingen zijn gebonden aan hun oorspronkelijke blad en context;
een oude bevestiging mag niet de inmiddels actieve taak uitvoeren.

Bewijs: `command-surfaces.e2e.js` controleert document- en mediabehoud;
`edge-command-center.e2e.js` de echte catalogus, navigatie en geometrie op
1440, 834 en 390 pixels; `communication-controls.e2e.js` de chat- en
gespreksbediening. De gespreksproef gebruikt nagebootste media en signalering,
geen echte oproep tussen apparaten. `edge-action-binding.test.js` controleert
verouderde bevestigingen en `edge-offline.test.js` de gedeelde cache-assets.
De brede Edge-kaart en schermdekkingsmeting zijn hiermee niet opnieuw bewezen.
Deze lokale uitvoering is nog geen productie-uitrol, cross-device overdracht
of bewijs dat alle RTG-functies end-to-end werken.

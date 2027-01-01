# Het RTG Design System: één afdwingbare visuele architectuur

**Ontwerpcontract 31 december 2026:** [RTG — moeiteloos, sensueel, eigenzinnig](docs/ontwerp/RTG-ONTWERPCONTRACT.md) is leidend voor schermcompositie, kunst, Edge/Rahul, mobiel en visuele acceptatie. Bouw eerst één complete referentie; technische tests zijn geen visuele goedkeuring.

*Eigenaarsbesluit van 19 oktober 2026. Dit document zegt waarom RTG zijn
vormgeving niet nog een keer bijwerkt maar vervangt, hoe het nieuwe systeem in
elkaar zit, en welke machine voorkomt dat het oude probleem terugkomt. Het
volgt `HERITAGE.md` (de ontwerpgrammatica) en vervangt de vele bladen die die
grammatica tot nu toe moesten dragen.*

> **Geen extra visuele laag bovenop de oude structuur. De oude structuur wordt
> gecontroleerd vervangen door één duurzaam systeem.**

## 1. De diagnose (fase 1, gemeten op 19 oktober 2026)

`npm run ontwerpsysteem` telt het opnieuw; dit is de nulmeting.

| Wat | Stand |
|---|---|
| Stijlbladen in `public/` | 179, samen 2,3 MB |
| `!important` in die bladen | 7.503 |
| Hexkleuren in die bladen | 5.639 |
| Schermen met een eigen `<style>`-blok | 290 (453 blokken, 1,6 MB, 214× `!important`) |
| Scripts die zelf stijl in de pagina zetten | 125 (229 plekken) |
| Erfenisbladen per scherm, gemiddeld (statisch afgeleid) | 48,7 |
| Zwaarste scherm | `/apps/app.html`, 62 bladen |
| Kandidaat-wezen (door niets geladen of genoemd) | 11 |
| Verschillende "ivoor/papier"-tinten als eigen token | minstens 10 |

**De oorzaak is geen gebrek aan ontwerp, maar dat er nooit iets wegging.**
Elke ontwerpronde legde een laag bovenop de vorige (`rtg-heritage`,
`rtg-editorial-v4`, `rtg-cinematic-system`, `rtg-edge-2`, `rtg-adaptive-edge`,
`rtg-worlds-2026`, `rtg-world-home`, ...). Omdat de nieuwe laag van de oude
moest winnen, kwam er `!important` bij, en uiteindelijk
`rtg-heritage-order.js`: een MutationObserver die de "nieuwste" laag steeds
achteraan in `<head>` terugzet. Een nieuw ontwerp kwam dus binnen als de
zoveelste laag, en de oude lagen duwden het terug. Daarom werkte bijwerken
niet, en daarom zou nog een ronde bijwerken ook niet werken.

De bestaande ratels (`schermenZonderVormtaal`, `inlineStijlAttributen` in
`NORM.json`) maten de ADOPTIE van een nieuwe laag, en niet of er een oude bij
kwam. De hoekregel in `scripts/check.js` (regel 58) heeft een toelatingslijst
per bestand die met elke laag langer werd. Een meting die het stapelen niet
ziet, houdt het stapelen ook niet tegen.

## 2. De architectuur

```
RTG Core → Design System → Wereldthema → Component → Schermtype → Scherm
            tokens.css      thema/*.css   componenten/  schermen/
```

Alles staat in `public/ds/`, en een volledig gemigreerd scherm laadt precies
één blad: `/ds/rtg-ds.css`. Tijdelijke minimale ingangen voor centrale
componenten op nog niet gemigreerde hosts staan expliciet in
`public/ds/contract.json`; zij zijn geen tweede componentowner en verdwijnen
met hun laatste legacyhost. De eerste regel van de hoofdroot legt de volgorde
van de **CSS-cascadelagen** vast:

```css
@layer rtg.reset, rtg.tokens, rtg.thema, rtg.component, rtg.scherm;
```

Dat is de structurele vervanging van `rtg-heritage-order.js`. Welke regel wint,
hangt niet meer af van welk `<link>` het laatst in `<head>` staat of van
`!important`, maar van deze ene declaratie. Een schermtype wint van een
component, een component van een thema, en dat geldt altijd en in elke
laadvolgorde.

- **Tokens** (`tokens.css`). Twee niveaus. De primitieven (`--ds-p-*`) zijn de
  merkkleuren uit `AGENTS.md` en de wereldaccenten uit `HERITAGE.md` par. 3.
  Daarboven liggen de semantische tokens (`--ds-grond`, `--ds-accent`,
  `--ds-inkt`, ...), en dat is het enige wat componenten lezen. Dit is het
  ENIGE bestand waarin een kleurwaarde mag staan.
- **Wereldthema's** (`thema/living|travel|work|foundation.css`). Een thema zet
  uitsluitend de tokens die `contract.json` → `themabaar` noemt, op
  `[data-rtg-world="..."]` (het attribuut dat `scripts/heritage-uitrol.js`
  al op elk scherm zet). Een thema kan dus nooit een knop, kaart of marge
  overschrijven. TravelOS volledig veranderen raakt WorkOS niet.
- **Componenten** (`componenten/`): kop, knop, kaart, veld, lijst, chip,
  dialoog en edge. Elke selector begint bij een eigen `.ds-`-klasse. Een
  verbetering aan `.ds-knop` werkt door in elk aangesloten scherm van elke
  wereld.
- **Beleving** (`componenten/beleving.css`) is het gedeelde contract voor de
  nieuwe publieke voordeuren en de appwerelden. `data-ds-beleving="publiek"`
  geeft fotografie de brede cover, sluier en redactionele lucht;
  `data-ds-beleving="werktafel"` bewaart hetzelfde ritme maar laat de handeling
  vooropstaan. De beeldreeks `.ds-belevingsverhalen` gebruikt één groot moment
  en twee rustige hoofdstukken. Zo kunnen LivingOS en volgende wereldpagina's
  fotografisch worden zonder een routegebonden kaartstijl of nieuwe kleuren.
- **Schermtypen** (`schermen/`): de zeven uit de goedgekeurde mockups,
  namelijk **Cover, Collectie, Taak, Detail, Gesprek, Canvas en Status**. Elk
  scherm van RTG is een van deze zeven of een samenstelling ervan.
- **Talen**: alle 19 uit `public/shared/i18n.js`. Er staat geen enkele
  fysieke richting in het systeem (`margin-left`, `text-align: right`, ...),
  alleen logische eigenschappen. Arabisch werkt dus vanzelf van rechts naar
  links zodra i18n `dir="rtl"` zet, zonder aparte RTL-bladen.

- **Elk scherm meet zichzelf.** `.ds-scherm` is een container
  (`container: ds / inline-size`). Schermtypen reageren dus met
  `@container ds` op hun eigen breedte, en maten en goten rekenen in `cqi`
  in plaats van `vw`. Daardoor klopt een scherm ook in een split-paneel, een
  ingebed kader of het telefoonkader. De schermhoogte is een token
  (`--ds-schermhoogte`), dat het kader verzet.
- **De voorbeeldpagina** (`/ds/voorbeeld.html`) zet alle zeven schermtypen in
  een telefoonkader naast elkaar, gebouwd uit niets anders dan de echte
  componenten. Dit is de plek om het systeem naast de goedgekeurde mockups te
  leggen; `test/ontwerpvoorbeeld.e2e.js` bewaakt hem.

`public/ds/contract.json` is de machineleesbare vorm hiervan: lagen, werelden,
schermtypen, componenten, themabare tokens en talen.

## 3. De handhaving: het staat niet alleen in een document

`npm run ontwerpsysteem:controle` (`scripts/ontwerpsysteem.js --controle`)
draait in `ci.yml` naast de andere poorten en zakt bij elke schending.
`test/ontwerpsysteem.test.js` bewijst per regel dat hij echt dichtgaat (elke
toets zet één verboden ding neer en eist dat het wordt tegengehouden).

| Regel | Handhaving |
|---|---|
| Geen nieuw stijlblad buiten `public/ds/` | ratel: een pad dat niet in `ONTWERPNORM.json` staat, bestaat niet |
| Geen nieuw `<style>`-blok in een scherm | ratel per scherm |
| Geen extra `!important` of hexkleur in de erfenis | ratel per bestand en per veld; alleen krimpen |
| Een erfenisblad groeit niet | ratel op bytes per bestand |
| Geen nieuwe stijlinjectie uit een script | ratel per script (`<style>`, `insertRule`, `adoptedStyleSheets`, `.css`-namen) |
| Alles in `public/ds/` zit in een cascadelaag uit het contract | contractregel 1 |
| Geen `!important` in het systeem | contractregel 2 |
| Kleurwaarden alleen in `tokens.css` | contractregel 3 |
| Alleen logische eigenschappen (RTL) | contractregel 4 |
| Afronding alleen via `--ds-radius-*` | contractregel 5 (en `check.js` regel 58 verwijst ernaar in plaats van een lijst per bestand) |
| Een thema zet alleen themabare tokens | contractregel 6 |
| Een component raakt alleen zijn eigen `.ds-`-klassen en leest geen primitieven | contractregel 7 |
| Een `@import` haalt nooit erfenis binnen | contractregel 1 |
| Een gemigreerd scherm draagt geen eigen `<style>`-blok | contract |

**Per bestand, niet als som.** Een som laat toe dat het ene scherm opruimt en
het andere er evenveel bij zet. Daar waarschuwde de deltapoort al voor.

**Uitzonderingen** gaan in `ONTWERPNORM.json` → `uitzonderingen` (en een
stijlzettend script op een ds-scherm in `contract.json` → `overgangsscripts`),
met `pad`, `eigenaar`, `reden`, `plan` (het verwijderplan) en `vervalt`. Een
uitzondering zonder een van die vijf, of over haar datum, laat de controle
zakken. `--vastleggen` zet de lat strakker zodra er iets
is opgeruimd, en weigert hem ooit losser te zetten of een nieuw pad op te nemen.

**Aanwezigheid is geen laadweg.** Een lokaal bewezen native
`document.querySelector` of `querySelectorAll` leest bestaande elementen. Een
scriptadres in die selector blijft vermeld in de broninventaris, maar wordt
niet als extra scriptlading gevolgd. Dit geldt ook voor een aantoonbaar veilige
`document`-parameter van een directe IIFE. Gewijzigde of onbekende bindings
blijven onzeker. De uitzondering geldt uitsluitend voor die selector in de
bron: een tweede, onbekende laadweg met hetzelfde adres blijft een blokkade.
De regressietoets gebruikt hiervoor ook de echte Rahul-routering van Edge.

**Wat de controle niet ziet**, en dat hoort er even groot bij te staan: of een
scherm overeenkomt met de mockup, en welke stijl een script tijdens het draaien
via `element.style` zet. De laadgraaf is statisch afgeleid. Het eerste vraagt
de visuele vergelijking uit fase 3, het tweede valt onder
`inlineStijlAttributen` in `NORM.json`.

## 4. Eigenaarsbesluiten van 19 oktober 2026

De mockups botsten op drie punten met de huisregels. De eigenaar besliste:

1. **Fotografie met mensen mag**, gecontroleerd: als sfeer en nooit als
   bewijs (`HERITAGE.md` par. 2.3), zonder echte merken, en met dezelfde
   herkomstregels als het overige beeld. De regel "géén mensen" in
   `AGENTS.md` is daarop aangepast.
2. **Afgeronde elementen mogen**, alleen via de tokens: inhoud blijft vrijwel
   recht (`--ds-radius-inhoud`, 2px), systeemlagen zijn herkenbaar rond
   (`--ds-radius-systeem`), en knoppen, chips en invoervelden mogen een
   capsule zijn (`--ds-radius-capsule`).
3. **Wereldspecifieke accentkleuren mogen**, alleen als primitief in
   `tokens.css` en alleen via een wereldthema: diepe wijn (TravelOS),
   zwartgroen (WorkOS) en nachtblauw (FoundationOS), naast bordeaux en goud.
   Dat volgt `HERITAGE.md` par. 3. De logokleuren veranderen niet.

## 5. Wat "gemigreerd" betekent

Een scherm telt als gemigreerd als het `/ds/rtg-ds.css` laadt, **geen enkel
erfenisblad** (alleen `fonts.css` mag ernaast), en geen eigen `<style>`-blok
draagt. `npm run ontwerpsysteem` telt het aantal.

Half migreren bestaat niet, en dat is een eigenschap van CSS en geen keuze.
Een regel buiten een cascadelaag wint van elke laag. Een scherm dat het nieuwe
systeem laadt maar de oude bladen ook houdt, krijgt dus nog steeds de oude
vorm. De migratie haalt per scherm de oude bladen weg en zet niets nieuws
eroverheen.

De bestaande Workspace Runtime en haar desktoploader zijn gedrag, geen
stijlbron. Bij consolidatie blijven domein-DOM, sessies, widgets en panelen
bij die eigenaar. Een DS-route mag die runtime eenmaal na de synchrone
DS-ingang starten, met uitsluitend centrale werkruimte-CSS. Native canvassen
houden een begrensd werkvlak; gewone schermen houden hun documentstroom.
Een routegebonden browserproef moet de actieve bladen, één schileigenaar en
het behoud van bediening en toestand bewijzen. Alleen het verwijderen van
de runtime is geen geldige consolidatie. Onbekende transitieve laadpaden
blijven blokkeren; deze gedragsgrens is geen vrijstelling van de stijlpoort.

## 6. De fasen, en waar ze staan

| Fase | Wat | Stand |
|---|---|---|
| 1. Diagnose | inventaris van bladen, blokken, injecties, laadgraaf en wezen | **gedaan**: `npm run ontwerpsysteem`, `--json=pad` voor de volledige graaf |
| 2. Fundament | tokens, lagen, vier thema's, acht componenten, zeven schermtypen, contract, CI-poort | **gedaan**: `public/ds/`, `ONTWERPNORM.json`, `ci.yml` |
| 3. Proefmigratie | TravelOS volledig als referentie, met visuele vergelijking tegen de mockups, mobiel/tablet/desktop, end-to-end, toegankelijkheid en 19 talen | volgende stap |
| 4. Platformmigratie | LivingOS, WorkOS, FoundationOS en de rest, wereld voor wereld, kern eerst (`CONSOLIDATIE.md`: RTG Pass, TravelOS, WorkOS, betalen, Edge) | open |
| 5. Opschoning | bladen die geen scherm meer laadt, `rtg-heritage-order.js`, de toelatingslijst van `check.js` regel 58, de wezen | open; elke verwijdering zet de ratel strakker |
| 6. Bewaking | CI-poort, contract, regels in `AGENTS.md` | **gedaan** voor nieuw werk; groeit mee met elke fase |

Het werk is af als (1) alle schermen gemigreerd of met reden uitgezonderd
zijn, (2) `ONTWERPNORM.json` geen bladen en blokken meer bevat, (3) de
gebruikersstromen hun ketenproeven halen en (4) visuele regressietoetsen
aantonen dat een wijziging aan één wereld de andere niet raakt. Dat ziet er
dan niet alleen mooier uit, maar is ook aantoonbaar schoon.

Dit is geen garantie dat er nooit meer een ontwerpfout ontstaat. Het zorgt er
wel voor dat de oorzaak van deze fout, het stapelen van lagen, niet ongemerkt
kan terugkomen.

## 7. Luxury Without Complexity: de nadruk (eigenaarsbesluit van 19 oktober 2026)

> **De gebruiker hoeft nooit te kiezen tussen schoonheid, eenvoud, snelheid,
> toegankelijkheid en betrouwbaarheid.**

Dit is het ene ontwerpcontract voor het hele platform: elke wereld en elke app,
nu en later. Het heeft twee gelijkwaardige kanten. De **beleving** gaat over de
merkidentiteit uit de zes goedgekeurde mockups: cinematografisch beeld,
Bodoni Moda, het wereldaccent, redactionele lucht en de Edge. Het
**gereedschap** gaat over functionele eenvoud: voorspelbare bediening,
begrijpelijke formulieren en fouten, geen onnodige handelingen, eerlijke
status, herstelbare taken, toetsenbord en schermlezer, 19 talen en snelheid op
een eenvoudig toestel.

**Het zijn geen twee stijlsystemen, maar vier nadrukken binnen dit ene
systeem.** Een nadruk is een handvol tokens in `tokens.css` die bepalen wat een
deel van een scherm vooropzet. Het attribuut heet `data-ds-nadruk`, want
`data-ds-modus` was al bezet door de Edge.

| Nadruk | Mockup-term | Waarvoor | Wat hij verlegt |
|---|---|---|---|
| `beleving` | Experience | covers, ontdekken, inspireren | meer lucht (64px), staand beeld (4:5) |
| `balans` | Balanced | collecties, vergelijken, details | lucht 48px, beeld 4:3 |
| `gereedschap` | Utility | formulieren, dagelijks werk, communicatie, betalen | compacte kop, lucht 32px, liggend beeld (16:9), korte beweging |
| `bevestiging` | Confirmation | bevestigingen, resultaten, herstel, belangrijke status | de uitkomst op titelmaat |

De nadruk komt zonder attribuut uit het schermtype (`contract.json` →
`nadrukStandaard`): Cover is beleving, Collectie en Detail zijn balans, Taak,
Gesprek en Canvas zijn gereedschap, en Status is bevestiging. Een scherm
verlegt hem met `data-ds-nadruk` op zichzelf of op een deel. Zo is op de
TravelOS-Cover het binnenkomen beleving, het overzicht eronder balans, en
"zelf iets toevoegen" en het taxiblad gereedschap. De identiteit blijft
overal gelijk: dezelfde letters, kleuren, componenten en Edge.

**Handhaving** (contractregel 9, `scripts/lib/nadruk.js`, toetsen in
`test/ontwerpsysteem.test.js`):

- de lijst is gesloten;
- elk schermtype heeft een standaard;
- `tokens.css` zet per nadruk precies de tokens uit `nadrukTokens`;
- de standaard van een schermtype is letterlijk die nadruk, en staat in
  `:where()`, zodat het attribuut altijd wint;
- alleen `tokens.css` zet een nadruktoken, en een thema kan het niet, want het
  staat niet in `themabaar`;
- een onbekende `data-ds-nadruk` in een scherm of script laat de controle
  zakken.

`test/ontwerpvoorbeeld.e2e.js` meet in de browser dat elk schermtype zijn
standaard volgt en dat elke nadruk de berekende stijl werkelijk verandert.
`test/reizen-ds.e2e.js` doet dat op het echte scherm.

**De kwaliteitslat** die bij dit contract hoort:

- WCAG 2.2 AA;
- bedienelementen van minimaal 24×24 px (poort: `scripts/a11y.js`), met 44 als
  ontwerpdoel (`--ds-doel` is 48);
- 19 talen met rechts-naar-links;
- LCP ≤ 2,5 s, INP ≤ 200 ms en CLS ≤ 0,1 onder benoemde labcondities;
- geen onterechte claims over reserveringen, betalingen of bevestigingen.

Een groene CI is geen UX-acceptatie: iOS Safari, Android Chromium en
desktopbrowsers worden ook met de hand gekeurd. De meting van de drie
web-vitals staat in `TRAVELOS-MIGRATIE.md` zodra hij er is. Tot dan is hij
niet gemeten, en dat staat er dan ook zo.

**Wat dit contract verbiedt**, naast par. 3:

- een tweede componentbibliotheek, of een tweede set tokens per nadruk;
- een knop die een functie suggereert die niet bestaat (`AFBOUWPROGRAMMA.md`
  par. 2), in de Edge net zo goed als op een scherm;
- een tijdelijke uitzondering zonder eigenaar, reden, vervaldatum en
  verwijderplan.

De lijst `contract.json.overgangsscripts` is leeg. I18n, Cookie, Uitvoer,
Sprong, Poortgesprek, Basis, Plek, Plaatsnadering en de Magnaat-sandbox hebben
hun uitzondering verloren: hun actuele DS-pad injecteert geen legacy-stijl
meer. Een gerichte bronproef bewaakt dit zonder uitzondering. Plek en
Plaatsnadering delen de niet-modale locatiekaart, zodat zoeken bruikbaar
blijft. De legacy-presentatie voor werkelijke niet-DS-consumenten blijft
apart bestaan totdat die consumenten bewezen zijn gemigreerd. Een lege
uitzonderingslijst is geen bewijs dat alle schermen of laadpaden zijn afgesloten.

## 8. Vaste logo-lockup (eigenaarsbesluit 12 november 2026)

Dit besluit is bij de main-integratie woordelijk uit `AGENTS.md` verplaatst;
de verplichte leesverwijzing blijft daar staan. Zo blijft de startinstructie
binnen haar bestaande omvanggrens zonder merkregels te laten vervallen.

- Gebruik het aangeleverde logo als één ongewijzigd geheel: `public/images/brand/rahul-travel-group-logo.jpg`.
- De bordeaux balk met de witte naam **Rahul Travel Group** en de gouden slogan **EXPERIENCE THE ELITE CLASS** eronder blijven altijd samen, in hun oorspronkelijke verhouding van 1280 × 470.
- De volledige lockup niet opnieuw zetten met webfonts, bijsnijden, uitrekken, inkleuren, filteren of de slogan op mobiel verbergen. Alleen proportioneel schalen.
- **Goedgekeurd navigatiesubmerk**, volgens het aanvullende eigenaarsbesluit van 12 november 2026: de eigenaar koos **A — Inkt**, de expressieve geschilderde Rahul-lippen. `public/images/brand/rtg-mark.svg` is de optische microreductie daarvan in exact logo-bordeaux, met asymmetrische cupidoboog, oplopende rechter mondhoek en een open mondspleet. Het vervangt het eerdere RTG-letterblok en mag zonder slogan in navigatie en favicon staan. De centrale component `ds-brand-mark` toont het op 40 × 32px binnen een klikdoel van minimaal 44 × 44px, op een lichte navigatiegrond. Het navigatiemerk gaat naar Home; hulp van Rahul houdt een afzonderlijk herkenbaar actielabel.
- **Klein en minimaal**: één submerk in de navigatie, geen grote gecentreerde merkbanner. De volledige oorspronkelijke lockup blijft in de publieke footer staan, proportioneel op 176px breed.
- De centrale DS-componenten `ds-brand-lockup` en `ds-brand-mark` bewaken de presentatie. Gebruik deze twee canonieke logo-assets; dit besluit geeft geen toestemming voor willekeurige andere varianten. De gekozen geschilderde uitvoering `public/images/brand/rtg-ink-artwork.webp` mag daarnaast eenmaal als vrijstaand redactioneel kunstmoment op de homepage staan: volledig in beeld, niet als watermerk, achtergrondpatroon of knop. Herkomst en productieprompt staan bij het asset in `ink-provenance.json`. Het volledige oorspronkelijke naamlogo blijft ongewijzigd.
- **Terugkerende schildertaal**, aanvullend eigenaarsbesluit 12 november 2026: “Ik wil dat geverfde look, vaker terug komen, maak het lekker chique kleurrijk.” De homepage gebruikt daarnaast `rtg-painted-horizon.webp` bij de opening en afsluiting, en `rtg-painted-colourfield.webp` als zelfstandige kleurspread. Dit zijn redactionele penseelbeelden in de bestaande bordeaux-, goud-, blauw- en groenfamilies, geen nieuwe logo's. Het citaat en het RTG-kunstbeeld hebben afzonderlijke bronvermelding. Tekst, knoppen, prijzen en formulieren blijven op egale leesbare vlakken; navigatie en volledige lockup blijven ongewijzigd. Productieprompts, afmetingen, optimalisatie en hashes staan in hetzelfde `ink-provenance.json`.
- **Hele www (12 november 2026):** A — Inkt en de LivingOS-kleuren gelden voor alle dertien publieke bronnen in `public/ds/contract.json`: homepage, passen, werelden, techniek, Explore en 404. Alleen `fonts.css` + `ds/rtg-ds.css`, met `html[data-ds]`; geen legacy CSS. Domeinidentiteit en controllers blijven behouden. De bewijsverwijzing is geen geslaagde proef.


## 9. Edge als persoonlijke werkruimte — eigenaarsbesluit 30 december 2026

De goedgekeurde [ontwerpbeelden en interactieafspraken](docs/ontwerp/edge-definitief/ONTWERPBESLUIT.md)
zijn leidend voor Edge op mobiel en desktop. De geschilderde lippen vormen de
standaard ingeklapte ingang en verdwijnen wanneer de werkruimte opent.
Widgets en gesprekken delen de systeemlaag. Volledig open toont desktop één gezamenlijk werkblad, met echte widgets centraal, de wereldkeuze links en Rahul rechts. Eén wereld of bewust twee werkvlakken kunnen het werkblad vervangen; vier gelijke vlakken zijn vervallen. In de volledige
mobiele werkruimte staat één wereldvlak centraal; vaste knoppen geven direct toegang
tot Werelden, Widgets en Rahul/contacten. De wereldwisselaar wisselt tussen de vier
werelden. Apps kunnen ter plekke openen; een afzonderlijk tabblad is optioneel.

`componenten/edgewerk.css` en zijn widgetdeel vormen één centraal component.
Het gekozen verfijnde atelier toont widgets op het volledige werkblad als
register met scheidingslijnen en behoudt hun echte inhoud. De systeemlaag en
gespreksbediening blijven afgerond; dit verruimt niet de vormregels van gewone
inhoudskaarten. Licht, donker en bordeaux komen uit centrale thematokens en
zijn bereikbaar via Kleurthema in de Edge-kop. Een compacte veelkleurige
penseelhorizon staat buiten de functionele tekst; alle werkvlakken zijn egaal
en ondoorzichtig. Bodoni Moda en Inter blijven de bestaande lettertypen.
Meldingen blijven bij de Edge onderaan en openen de werkruimte niet vanzelf.

Edge presenteert bestaande widgetowners, de Action Broker en de bestaande
Rahul-/contactbediening. Geen kopie van rechten, domeinmutaties of
contactgeschiedenis. De widgetkeuze en behouden concepten leven voorlopig
in deze pagina; dit is geen opslag- of synchronisatiecontract tussen toestellen.
De feitelijke implementatiestand en resterende controles staan in
[volwassen-schermen](docs/volwassen-schermen.md).

### Edge: communicatie naast het werkblad

De rechterkant heeft Rahul en Berichten als vaste ingangen. Meer opent besloten
Groepen (`genootschap`), Social (`salon`), Kranten (`krant`), Videogesprek (`meet`)
en Betalen (`pay`). Dit zijn bestaande RTG-eigenaren, geen externe WhatsApp- of
socialmedia-integraties. Iedere deur laadt pas op verzoek en houdt het geopende
document bij wisselen vast. Een accountwisseling verwijdert de documenten.
Foundation behoudt zijn eigen vrienden-eigenaar en krijgt geen ledenroutes in deze
keuzelijst. Rahul-context en besluiten zijn alleen zichtbaar bij Rahul; de hub
leest geen gespreksinhoud en start zelf geen AI-, bericht-, bel- of betaalactie.

Berichten maakt via Nieuw gesprek ook groepsgesprekken met minstens twee eigen contacten; de bestaande server controleert iedere verbinding. Berichten houdt zijn bestaande één-op-één belbediening; Meet beheert kamers en
groepsvideo. Als de bestaande telefonie-eigenaar een overdracht naar de hoofdapp
nodig heeft, blijft dat gedrag gelden. Betalen opent RTG Pay zonder een ontvanger
uit het huidige gesprek af te leiden. Achtergrondprocessen van deze legacy
schermen zijn nog niet automatisch gepauzeerd; bewaren van het document is geen
VELOCITY-kwalificatie. Ook volledige externe bel- en betaalafhandeling is hiermee
niet opnieuw gekwalificeerd.

# Het beginscherm — één, en het is de werktafel

Vastgelegd 11 augustus 2026 als *De levende wereld*; herschreven 17 augustus 2026,
toen de klok van het beginscherm af ging. Dit document beschrijft het
**beginscherm**; CANVAS.md beschrijft de opbouw van elk ánder scherm en blijft
daar leidend, WERKRUIMTE.md beschrijft het desktopparadigma van RTG Command,
ONTWERP.md en MATERIAAL.md gaan over de vormtaal.

## De regel, in één zin

> **Er is één beginscherm, en dat is de werktafel van RTG Command.**

Wie inlogt komt daar uit. Wie zijn laatste werkblad sluit blijft daar. Wie op
Home drukt komt daar terug. Drie handelingen, één plek.

### En sinds 19 augustus: één van die drie eindigt niet meer leeg

Hier stond dat alle drie op dezelfde **lege** tafel uitkwamen. Dat is voor
inloggen omgedraaid: **je komt terug waar je gebleven was.** De andere twee
blijven wél leeg uitkomen, en dat is de hele constructie:

| | uitkomst |
|---|---|
| inloggen | je laatste werkbladen staan er weer |
| Home | lege tafel, en het geheugen is gewist |
| je laatste werkblad sluiten | lege tafel, en het geheugen is gewist |

Zonder die laatste twee is er geen weg terug naar een schone tafel, en dan is
hervatten geen gemak maar een gevangenis. Ze hoeven geen eigen regel:
`sync()` schrijft de stand van dat moment weg, en **nul werkbladen wegschrijven
ís het wissen**. Wie hier ooit een uitzondering maakt — "Home laat het geheugen
staan" — maakt de lege tafel onbereikbaar.

Wat er onthouden wordt is klein en met opzet: alleen het adres en de titel van
een werkblad. Geen scrollpositie, geen formulierinhoud, geen sessie. Een
werkblad is een iframe naar een gewone pagina; die bewaart zijn eigen dingen
zelf, en dit hoort geen tweede plek te worden waar iets van een lid staat. Een
adres dat niet met één schuine streep begint wordt geweigerd: anders trekt een
regel in opslag een vreemde site de schil in. En bij uitloggen gaat het weg,
naast `rtg_actieve_tab` — anders ziet de volgende mens op een gedeeld toestel de
titels van de vorige.

*Waar dat staat:* `shared/command/geheugen.js`, `land()` en `thuis()` in
`shared/command.js`, `hervat()` en `sync()` in `shared/command/werktafel.js`.
*Wat het bewaakt:* `test/werktafelgeheugen.test.js` en `test/werktafel.e2e.js`.

### En sinds 12 september 2026: het huis opent nooit leeg

Hier stond: *op een lege tafel zegt het scherm wat het is — "Kies een wereld om
te beginnen." Er staat dan niets voorgekookt open.* Die regel was goed bedoeld
en pakte slecht uit. Hij is herzien op grond van een meting, niet van een
mening: `npm run eersteminuut` liet een vers lid registreren, tekende de
overeenkomst, en telde op het scherm dat daarna verscheen **nul** leesbare
handelingen. De vier werelden stonden er wel — in de schilbalk, als pictogram
zonder opschrift, onder een tweede onderbalk die eroverheen schilderde.

**De nieuwe regel:**

> Het huis opent nooit leeg. De eerste zichtbare toestand geeft direct
> betekenis, een herkenbare ingang en ten minste één bruikbare volgende stap.
> RTG mag context tonen, maar start geen onomkeerbare activiteit zonder
> aanleiding of toestemming.

Wat daarmee NIET verandert, en wat de oude regel terecht beschermde: er gaat nog
steeds niets vanzelf lopen. Het beginscherm laadt niets, opent niets en
verstuurt niets. Wat er staat is een begroeting, een ingang in gewone taal en de
werelden bij naam — en verder legt de tafel alleen terug wat je zelf had
opengelaten.

Wat de regel bewust ruim laat: of daar later ook een Vandaag, een hervatbare
journey of adaptieve inhoud bij komt. *"Het huis opent altijd een dashboard"*
zou dezelfde fout in spiegelbeeld zijn — te specifiek, en over een half jaar
weer in de weg.

*Waar dat staat:* `shared/command/beginscherm.js` (eigen bestand; de werelden
komen uit `o.werelden()`, dezelfde bron als de bank, en de ingang opent de
bestaande balk van Rahul — geen tweede lijst, geen tweede pad).
De vorm staat in `public/ds/componenten/begin.css` en nergens anders; hij volgt
dezelfde weergave als de Edge (Licht, Donker, RTG Bordeaux). De rij met open
bladen verschijnt pas als er een blad open is.
*Wat het bewaakt:* `npm run eersteminuut` (`EERSTEMINUUT.json`), met de tand
`eersteMinuutGezakt` in `NORM.json` op nul: die mag alleen omlaag.

### De onderste rand heeft één eigenaar

Hoort bij dezelfde herziening, want het was de helft van de oorzaak. Op
telefoonformaat bezetten twee balken dezelfde 48 pixels: `.cmd-balk` van RTG
Command en `.rtg-edge-bottom` van de Edge-schil. De tweede schilderde over de
eerste heen, en daardoor was de navigatie van dit beginscherm onzichtbaar en
tegelijk aantikbaar.

ADAPTIEF.md legt één balk met drie zones vast, en die ene is `.cmd-balk`. Waar
een commandobalk bestaat (`body.rtg-command`, onder 1000px) laat de edge-balk de
rand los; op elk scherm zonder commandobalk verandert er niets en houdt hij zijn
eigen MENU en HOME. Wie hier ooit een tweede vaste balk op dezelfde rand zet,
krijgt dit probleem terug bij safe-area, het toetsenbord en de Continue Key.

## Wat hier stond, en waarom het weg is

Hier stond de klok. Niet als widget maar als **kern**: de hoofdwerelden hingen
als merken op een bezel eromheen, je draaide eraan om te reizen, je zoomde een
wereld in zonder de cirkel te verlaten, en lang drukken gaf een Command Wheel met
vijf werkwoorden. Daarnaast lag een schakelaar Wereld / Rooster in het
bedieningspaneel, en de belofte eronder was: *er zijn geen twee beginschermen,
beide standen delen dezelfde lijst, dezelfde klok en dezelfde balk van Rahul.*

Die belofte is niet gesneuveld — hij is verhuisd. De werktafel werd het
beginscherm (commit `c974015`), en daarmee waren er alsnog twee: de klok waar je
op landde, en de werktafel die eroverheen kwam. Eén van de twee moest weg, en dat
is de klok geworden. Wat er van hem over is:

- **Het horloge staat nog op het inlogscherm** (`os-lock-klok`, `shared/klok.js`).
  Daar is het het eerste wat je ziet, en dáár is het merk het antwoord op een
  leeg scherm. Op een beginscherm was het een groot rond ding boven de dingen
  waarvoor je kwam.
- **De werelden staan in de bank** van de werktafel, en sinds 19 augustus 2026
  staat er verder niets meer boven de voet (`shared/command/bank.js`). Ze dragen
  hetzelfde teken als hun huis, in goud, want een wereld is hier geen app maar
  een huis.
- **Er stond een tweede kopje, en dat is weg.** Onder "Software" hingen twaalf
  apps uit `shared/command/catalog.js` die in geen enkele wereld stonden. Een lid
  moest daardoor bij elk ding twee vragen beantwoorden: in welke wereld hoort
  dit, en zo niet, staat het dan in de lijst ernaast? Die twaalf staan nu in de
  wereld waar ze horen (`WERELDEN.md`). De catalogus zelf blijft bestaan — hij is
  Rahuls routeertabel en de bron van werkbladtitels — maar hij tekent geen bank
  meer. `test/wereldregister.test.js` zakt als er ooit weer een app in staat die
  nergens hangt.
- **Op een telefoon is Uw ruimte de bank, en dan gelden dezelfde regels.** De
  persoonlijke laag (`shared/interface/second-screen-personal.*`) neemt op een
  telefoon de lade over: profiel, wat nu speelt, berichten en de snelle deuren.
  Sinds 11 september 2026 draagt zij de werelden weer **bovenaan** en de
  systeemdeur weer **in de voet**; daarvoor stonden die twee op `display:none`
  en waren de vier huizen op een telefoon nergens meer te bereiken. De module
  Werelden staat **vast** (`pinned` in het manifest, `workspace-composer.js`):
  niet te verbergen en niet te verplaatsen, en de samenstel-lijst zegt waarom
  in plaats van een grijze knop te tonen. De Rahul-deur staat er één keer --
  Uw ruimte heeft "Open Rahul", dus de tweede in de voet wordt daar weggedrukt
  (`data-deur="rahul"`). `test/appmenu.e2e.js` meet dit op telefoonformaat.
- **De onderdelen staan op het huis zelf.** `/apps/rtg.html`,
  `/apps/kantoor.html`, `/apps/reizen.html` en `/apps/foundation/os-publiek.html`
  dragen ze. Ze een tweede keer in de bank hangen zou een rail van veertig regels
  geven, en de vraag welke van de twee lijsten de echte is.
- **`shared/wereld.js`, `shared/wereld.css` en `test/wereld.e2e.js` zijn
  verwijderd**, samen met de schakelaar Wereld / Rooster, de momenten op de
  wijzerplaat, de gouden ring van Rahul en de ritme-teller die alleen die ring
  bediende. Een laag die zijn enige lezer verliest gaat mee; blijven staan maakt
  hem niet reversibel, alleen onvindbaar.

## En toen ging het springboard er ook af

De schil eronder (`.os-thuisscherm` in `apps/app.html`) bleef eerst nog staan als
scherm: één knop in de bank vouwde de werktafel op en dan stond hij er weer. Dat
was opnieuw een tweede beginscherm, en hij is een dag later gevolgd — **je kunt
er niet meer komen**, en `command.css` houdt hem uit beeld ook als er iets anders
misgaat.

Wat daar woonde en NIET mocht verdwijnen, staat nu boven de werktafel in plaats
van eronder:

- **Het bedieningspaneel** — met scannen, je Zegel, je backoffice, de Boardroom,
  de algemene pin, taal, weergave, push, zoeken, meldingen en **uitloggen**. Het
  hing achter de knop rechtsboven op het springboard; het staat nu in de **voet
  van de bank**, en de bovenrand omlaag halen werkt nog steeds (`shared/randen.js`
  luistert op `document`, niet op een scherm).
- **Rahul** — zijn balk stond onderaan het springboard. Gemeten na het weghalen:
  nul zichtbare ingangen. Zijn console in de werktafel wordt verborgen door
  `shared/rahul-tab/style-base.js`, de tab die daarvoor in de plaats komt vindt
  op deze pagina geen gastheer, en de handenvrij-balk hangt bewust weg tot je hem
  roept. Hij woont nu **in de schilbalk zelf** — zie hieronder.

De schil zelf blijft bestaan als **la**, niet als scherm: een doorzichtige,
klikdoorlatende laag boven de werktafel waar die panelen in hangen. Gaat er tóch
een scherm open (een tab uit Spotlight), dan is hij even weer een scherm —
ondoorzichtig, met een terugknop die je op de werktafel terugzet.

**En ze zijn van hetzelfde gemaakt als de werktafel.** Allebei kwamen ze uit de
oude OS-laag en droegen ze die vormtaal nog: het bedieningspaneel was gebouwd uit
`--card`/`--card2` — geen materiaal maar een mengsel waar `levendekleur.js` de
dagkleur doorheen mengt, en die is overdag blauw, dus het paneel had een paarse
zweem naast een werktafel van onyx. De balk van Rahul was een platte strook met
een harde gouden bovenlijn en twee grijzen (`#333`, `#444`) die nergens uit het
merk komen.

Beide dragen nu het materiaal van de console van RTG Command: **onyxglas met een
haarlijn van champagnegoud**, licht dat langs de bovenrand invalt, Inter, en goud
uitsluitend voor "geselecteerd" (ONTWERP.md par. 4). Kies een materiaal, geen
kleur — MATERIAAL.md. Twee dingen die daarbij bovenkwamen en al stuk waren: de
kaart "Nu speelt" stond altijd leeg bovenaan het paneel (`display:flex` op een
klasse wint van `[hidden]`), en de schuif Beweging stond op systeemblauw.

Twee dingen die daarbij aan het licht kwamen en hier horen te staan, want ze
waren allebei al stuk:

1. **`openTab()` vertelde de schil niet dat het scherm wisselde.** `sync()` hing
   aan een waarnemer op `#app`, en `openTab` raakt `#app` niet aan. Gevolg: je
   opende Ter plaatse en de statusbalk bleef die van het beginscherm, zónder weg
   terug. Dat viel niet op zolang het springboard eronder lag.
2. **`shared/levendekleur.js` schildert elke `[data-levendegrond]` met
   `!important`** — en dat is deze schil. Zonder een even hard antwoord lag er
   een ondoorzichtige lap over de werktafel.

Het springboard is als *registry* niet weg: `#osMappen` blijft de plek waar de
bank en Spotlight uit gevuld worden. Dat is een lijst, geen scherm.

## Rahul woont in de balk

De balk onderaan zegt *"Kies een wereld"*. Rechts staat **zijn mond** — hetzelfde
gezicht als overal in dit huis (`shared/mond.js`) — en een tik erop maakt van
diezelfde balk een vraagveld. Nog een tik, of Escape, en hij is weer de balk met
je werkbladen. Wat hij zegt komt in een strook erboven, van hetzelfde glas.

**Geen paneel dat opkomt.** Dat is de hele keuze: er lag eerst een zwevende balk
(`shared/handenvrij-balk.js`) bovenop een balk die er al was — een tweede meubel
voor iets wat één ding is. Nu verandert het meubel dat je hebt van taak. Op een
breed scherm bestaat de schilbalk niet; daar verschijnt dezelfde balk alleen in
de vraagstand, als strook rechtsonder. Eén ding, twee vormen — net als de bank,
die daar een rail is en op een telefoon een lade.

**De mond blijft rechts, en de greep blijft bereikbaar.** In de vraagstand week
eerst ook de greep van de bank, en daarmee de enige weg naar de werelden: stond
Rahul open, dan zat je vast tot je hem sloot. Wat wijkt zijn de bladen en de
sluitknop — die gaan over het blad dat je las, en dat blad blijft waar het is. De
volgorde is greep, veld, mond, en dat is DOM-volgorde en geen `order`: zo staat
de mond in beide standen op dezelfde plek en leest een schermlezer hem waar hij
staat. Op een breed scherm vervalt de greep, want daar staat de bank al als
vaste rail in beeld.

**Eén instrument, geen rij widgets.** De eerste versie had drie behandelingen in
achtenveertig pixels: een goud getint vlak achter de mond, een afgerond
invoerveld met binnenschaduw, en een gevulde gouden schijf met een pijl. Elk voor
zich te verdedigen, samen een kermis — precies wat ONTWERP.md par. 7 bedoelt met
*niet elk stuk informatie hoort in een afgerond rechthoekje*. Wat er nu staat
volgt het ritme dat de balk zelf al had: zones naast elkaar, gescheiden door een
haarlijn, geen enkel gevuld vlak. Het veld draagt geen eigen kader — de balk ís
het veld — en goud draagt alleen de pijl, want sturen is de enige handeling met
autoriteit (ONTWERP.md par. 4).

**Wat hij zegt is een register, geen chatvenster.** Rijen op haarlijnen, dezelfde
vorm als `.rtg-register`, in dezelfde strook als de balk eronder. Wie er aan het
woord is staat er als **woord** en niet als kleur of bolletje — dezelfde regel als
bij status (par. 5). Alleen de vraag draagt dat label, want Rahul is de stem die
er standaard staat en "RAHUL" boven elke regel is ruis. Het label is *Vraag* en
niet *u* of *jij*: de aanspreekvorm verschilt per pas, en een label dat op de ene
pas beleefd is en op de andere mis, is geen label maar een fout die wacht.

De laag staat in `shared/command/praat.js` en **verzint niets**. Een opdracht
("open Geld") gaat naar `o.bestemming()`, dezelfde router die de console
gebruikt; al het andere naar `RTGThuisRahul.vraag()`. Wat terugkomt leest hij van
één plek af: de draad `#osAiDraad` die app-main vult. Vandaar een spiegel en geen
tweede gesprekslijst.

Drie dingen die daarbij zijn misgegaan en hier horen te staan, want ze zijn alle
drie stil:

1. **Het merkje op een bronregel moet naar de HUIDIGE strook wijzen.** De
   werktafel wordt opnieuw opgebouwd zodra de stand wisselt (gesloten → open na
   het inloggen). Zonder die voorwaarde wees het merkje naar een weggehaald
   element en verscheen er in de nieuwe strook nooit meer een regel.
2. **Een laag die verdwijnt moet ook worden afgebroken.** De oude praat-laag
   verloor alleen zijn verwijzing; zijn waarnemer bleef luisteren. Twee levende
   lagen kaatsten elkaars merkje heen en weer en zetten elke zin dubbel neer —
   een keer vaker bij elke herbouw.
3. **De strook gaat niet vanzelf open.** Bij het opbouwen staat er al een zin van
   Rahul in de draad, en die zette hem meteen in beeld: een gesprek dat begint
   zonder dat je erom vroeg, boven een balk die zegt "kies een wereld".

## Eén lijst werelden, en waar hij woont

`MAPPEN` in `apps/app-main/app-main-24a2.js` is de **enige** lijst werelden, met
`itemZichtbaar` als de enige vraag wat bij jouw pas hoort. `shared/command.js`
weet daar met opzet niets van: het krijgt de lijst aangereikt via
`RTGCommand.werelden(...)` (`app-main-29c.js`) en houdt er geen kopie van.

Dat is dezelfde afspraak die de wereldstand en het rooster ooit bij elkaar hield,
alleen tussen andere partijen. Wie in `shared/command/` ooit een eigen lijst
werelden ziet ontstaan, heeft de fout te pakken waar LAT.md regel 4 over gaat:
twee lijsten die op verschillende momenten worden bijgewerkt, zíjn twee lijsten.

Nul werelden is een geldige stand en geen storing — een gast, of een pagina
zonder `app-main`. Dan staat er geen kopje en is de bank leeg op zijn voet na.

## Dezelfde lucht als de poort

Je logt in onder een sterrenhemel, en die twee lagen zijn niet met de klok
meegegaan:

- **`data-inlogkleur`** — `shared/inlogkleur.js` verft elk vlak dat dit attribuut
  draagt met de levende dagkleur: de boog van de dag, het seizoen, de dag van het
  jaar. Eén kleur, op één plek uitgerekend.
- **`shared/sterren.js`** — hetzelfde firmament, met de echte sterrenbeelden op
  de plek waar ze op dit moment vanaf jouw locatie staan.

**En een les die drie keer dezelfde was.** Zowel de gloed als de sterrenhemel
ging mis op hetzelfde punt: ze maten zichzelf op één moment in plaats van het
scherm te volgen. Een doek van 1 bij 1 dat werd uitgerekt tot een egale lap; en
toen dat verholpen was, een doek dat middenin de openingsanimatie werd opgehangen
en 386 bij 773 mat waar het scherm 393 bij 788 was. Niet kapot — net wazig, en
precies het soort verschil dat niet als fout leest maar als goedkoop.

Wie hier een laag bijzet: meet niet op een moment. Volg het element (een
`ResizeObserver`), en hang niets op zolang de getekende maat en de indelingsmaat
niet gelijk zijn.

## Wat er bewust NIET staat

**Geen statusstrook met "97%", "€ 8,4M", "alles draait perfect".** Zulke cijfers
zouden hier verzonnen zijn, en CANVAS.md is er hard over: een stand die niet
gemeten kan worden, hoort niet getoond te worden.

**Geen voorgekookt werkblad.** Er stonden hier ooit twee `open()`-aanroepen;
welke apps dat zouden zijn is een keuze van een mens en niet van het huis. Dat
staat nog steeds, en hervatten is er geen uitzondering op maar het bewijs ervan:
wat er na het inloggen openstaat heeft die mens zelf opengezet.

**Geen foto's.** Getekend in CSS, SVG en canvas — geen stockbeeld, geen modellen
(CLAUDE.md).

## Handhaving

`test/werkscherm.e2e.js` meet de werktafel. `test/werktafelgeheugen.test.js` meet wat
er tussen twee bezoeken wordt onthouden, inclusief dat nul werkbladen
wegschrijven het wissen ís. `test/appmenu.e2e.js` meet de bank:
dat de vier werelden er staan, dat ze hun eigen glyf dragen, dat ze hun
huis als wérkblad openen, en dat het springboard niet terugkomt. `test/apps-ui.e2e.js`
meet dat de sessie echt is hersteld en dat Rahul vanaf het beginscherm in één
stap bereikbaar is — bóven de werktafel en niet erachter. `test/zware-bundels.test.js`
bewaakt dat `shared/glyf.js` vóór `apps/app-main.js` staat — zonder die volgorde
dragen de werelden in de bank geen teken.

Wat hier nog **niet** machinaal gehandhaafd wordt, en dus op mensen berust: dat er
één beginscherm blijft. De drie wegen ernaartoe komen op één plek uit omdat ze
dezelfde functies aanroepen, niet omdat een toets het meet. Wie een vierde weg
bijbouwt, hoort hem daar te laten uitkomen — en te kiezen of hij hervat of leeg
begint, want die twee zijn sinds 19 augustus niet meer hetzelfde.

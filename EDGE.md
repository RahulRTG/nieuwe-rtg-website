# RTG Edge 3.0 — één canonieke context-, trust- en actielaag voor heel RTG, opgebouwd uit bestaande primitives

Dit is een **richtingsdocument**, zoals `PLATFORM.md`, `EXECUTIE.md` en
`MACHINE.md`: per onderdeel staat er of het **staat**, **een stap weg** is, **een
besluit vraagt** of **jaren weg** is. Zo kan niemand die vier voor elkaar aanzien.

De Edge is de balk onderaan elk scherm: de bank links, de werelden of de
handelingen in het midden, Rahul rechts (`ADAPTIEF.md`, `GRAMMATICA.md`,
`WERELD.md`). Het voorstel van 23 september 2026 wil daar de runtime van het hele
huis van maken: één plek die weet waar je bent, waar je mee bezig bent, wat je
mag, wat er loopt, waar je vandaan kwam en hoe je terugkomt. Dat voorstel is
goed, en het heeft één val die dit huis al vijf keer heeft gezien (`Asset`,
`Koopbaar`, `Career`, `Moment`, `Manier`): **een laag die alles wil weten, gaat
alles bezitten.** Daarom staat de kern van dit document in twee zinnen die het
bouwen sturen:

> **De Edge bezit de werkelijkheid niet; hij krijgt er een blikveld op.**
>
> **De Edge presenteert bevoegdheid; hij verleent haar nooit.**

### De canonieke app-uitvoering

De actieve appschil laadt één visuele en functionele Edge via
`shared/randen.js`, `rtg-edge-system.js`, `rtg-edge-2-loader.js` en
`rtg-adaptive-edge-loader.js`. De compacte balk en het uitklappende scherm zijn
daarom geen kopieën per pagina. `rtg-adaptive-edge.js` bezit de stand en de
navigatie; `rtg-adaptive-edge-services.js` presenteert de schermen Nu, Rahul,
Connect, Media en Account. Die servicelaag wijst uitsluitend naar bestaande
RTG-routes of naar de bestaande mediaspeler. Zij krijgt geen eigen
capabilityregister en geen eigen bevoegdheidsbeslissing.

De schermdekkingsmeter blijft de grens bepalen: echte appschermen krijgen deze
uitvoering via de centrale lader, redirects tekenen niets dubbel en een
projectie- of gastoppervlak zonder persoonlijke sessie krijgt niet alsnog
accountcontext. Zo betekent "één Edge" één gedeelde implementatie, niet één
persoonlijke interface die ook op een publiek televisiescherm wordt opgedrongen.

Er komt dus geen derde contextmodel, geen `edge.canPay()` en geen Edge-state die
naar een domein terugschrijft. Wat er wél komt, en in ronde 0 is gebouwd, is een
meetbare fundering: een kaart van wie wat doet (`EDGEKAART.json`), één leespad
met herkomst per waarde (het **Edge Blikveld**), een actiecontract met vier
standen, en een dekkingsmeter per scherm (`EDGEDEKKING.json`) met ratels. Nieuwe
productintelligentie — cross-device geheugen, AI-personalisatie, nieuwe decks,
voorspellend laden, een visueel herontwerp — hoort er in ronde 0 met opzet
niet bij.

---

## 0. De metingen die dit document eerlijk houden

Twee registers, twee vragen, en ze worden nooit opgeteld.

**`npm run edgekaart` → `EDGEKAART.json`: wie doet wat in de Edge.** Een
verklaring per bestand (laag, rollen, verantwoordelijkheden) plus een
mechanische extractie uit de bron (globals, gebeurtenissen, attributen, opslag,
netwerk). Elke rol draagt een citaat dat **letterlijk** in het bestand moet
staan; ontbreekt er een, dan zakt het script, want een verklaring die niet meer
op de code past is een verouderde kaart en geen kaart. `--controle` hercompileert
en vergelijkt met het ingecheckte register.

Uitslag: <!--getal:edgekaart.bestanden-->80<!--/getal--> bestanden met
<!--getal:edgekaart.rollen-->220<!--/getal--> verklaarde rollen, allemaal met een
citaat dat letterlijk staat;
<!--getal:edgekaart.dubbeleEigenaars-->12<!--/getal--> verantwoordelijkheden met
meer dan één schrijver of beslisser (par. 1), en
<!--getal:edgekaart.dodeKanalen-->0<!--/getal--> dode kanalen: `rtg`-gebeurtenissen
in `public/` waar wel naar geluisterd wordt maar die niemand verstuurt, of
andersom. Die laatste telling loopt over heel `public/` en niet alleen over de
Edge, want een dood kanaal naast de Edge is net zo dood. Bij de eerste meting
waren het er 17, en vijf daarvan waren precies de signalen die de Edge zou
moeten krijgen (`rtg-adaptive-project`, `-presence`, `-identity`,
`-continuation`, `-action`: de adaptieve Edge luisterde, en geen enkel scherm
verstuurde ze). Ronde 1 heeft ze alle 17 gesloten (par. 11). Daarnaast staan er
<!--getal:edgekaart.levendeKanalen-->27<!--/getal--> levende kanalen, met zender
én luisteraar: dat getal houdt de nul eerlijk, want een wandeling die niets ziet
geeft ook nul dood. Namen die in code worden samengesteld, staan apart onder
`dynamisch` en worden niet geraden.

**`npm run edgedekking` → `EDGEDEKKING.json`: wat een scherm aan de Edge
vertelt.** Per scherm onder `public/apps/`, in een echte browser met een echte
ledensessie, gelezen uit `RTGEdgeBlikveld.lees()` — nooit geraden uit de bron.
Per veld een telling, en met opzet **geen samengesteld percentage**: een
gemiddelde over tien velden verbergt welk veld bewoog (`BEWIJSMACHINE.md`).

Uitslag over <!--getal:edgedekking.schermen-->318<!--/getal--> schermen, waarvan er
<!--getal:edgedekking.metBlikveld-->288<!--/getal--> een blikveld laden (de rest is
een doorverwijzing, een scherm zonder Edge, of een scherm dat een lid niet
opent — elk met de reden in het register):

| Veld | Schermen met een waarde | waarvan het scherm hem zelf levert |
|---|---|---|
| identiteit | <!--getal:edgedekking.identiteit-->0<!--/getal--> | <!--getal:edgedekking.identiteitZelf-->0<!--/getal--> |
| wereld | <!--getal:edgedekking.wereld-->287<!--/getal--> | <!--getal:edgedekking.wereldZelf-->0<!--/getal--> |
| context | <!--getal:edgedekking.context-->288<!--/getal--> | <!--getal:edgedekking.contextZelf-->84<!--/getal--> |
| object | <!--getal:edgedekking.object-->0<!--/getal--> | <!--getal:edgedekking.objectZelf-->0<!--/getal--> |
| activiteit | <!--getal:edgedekking.activiteit-->0<!--/getal--> | <!--getal:edgedekking.activiteitZelf-->0<!--/getal--> |
| presence | <!--getal:edgedekking.presence-->0<!--/getal--> | <!--getal:edgedekking.presenceZelf-->0<!--/getal--> |
| voortzetting | <!--getal:edgedekking.voortzetting-->0<!--/getal--> | <!--getal:edgedekking.voortzettingZelf-->0<!--/getal--> |
| hoofdactie | <!--getal:edgedekking.hoofdactie-->88<!--/getal--> | <!--getal:edgedekking.hoofdactieZelf-->83<!--/getal--> |
| trust | <!--getal:edgedekking.trust-->0<!--/getal--> | <!--getal:edgedekking.trustZelf-->0<!--/getal--> |

Lees ook de ja's goed, want een `ja` zegt dat er een waarde is en niet wie hem
leverde — daarom staat de herkomst per veld in het register. De wereld komt op
bijna elk scherm uit de ROUTE (de wereldkaart), niet uit het scherm. De context
is op bijna elk los scherm de titel die het scherm aan het Edge-casco gaf, en
niet wat het via `RTGAdaptief` over zichzelf zegt: dat doet een los scherm bij
binnenkomst vrijwel nergens (in de schil wel, via de brug). En van de
hoofdacties wijst het scherm het merendeel zelf aan met `data-hoofdactie`; de
rest komt uit de padtabel van Edge 2. Bij de meting van 23 september 2026 droegen
twee schermen een gebrek: de agenda toont in
de Edge een andere hoofdactie dan hij aanwijst (`hoofdactie-dubbel`), en de
passkeyspagina wijst er twee aan (`hoofdactie-meervoudig`).

Lees die nullen goed. Identiteit en voortzetting staan op nul omdat er in de
app **geen producent** is: een scherm zou ze via de directe API melden
(`setIdentity`, `continueWith`), en dat doet alleen de openbare landing. De
luisteraars op `rtg-adaptive-identity` en `-continuation` zijn in ronde 1
weggehaald, omdat niemand ze verstuurde (par. 11); er is geen zender bij verzonnen
(besluit 2 en 7). Presence heeft er
precies één: de Ga verder-toets meldt zich terwijl hij een handeling uitvoert —
en de meter voert niets uit. Object en activiteit staan op nul omdat ze in ronde 0 zijn
**toegevoegd** en nog geen scherm ze zet. Trust staat op nul omdat de twee
schermen die een Trust Rail publiceren (Office en Bestanden) dat pas doen als er
een document of bestand open is, en de meter niets aanklikt. Voortzetting
wordt bovendien per scherm LOS gemeten, zonder de schil eromheen — in de schil
komt hij uit het geheugen van de werktafel. Dat zijn vier verschillende
oorzaken voor dezelfde nul, en dat is precies waarom er geen samengesteld
percentage bestaat.

De handelingen tellen apart, per herkomst: die uit `RTGAdaptief` en die uit het
tweede register (`edge-compat`). Die tweede bak blijft met opzet staan als
zichtbare nul: het register is in ronde 2 weggehaald (stap 18), en een meter die
de bak zou laten vallen, kan niet meer zien dat hij terugkomt. Een handeling die geblokkeerd is zonder reden,
telt als schuld en hoort op nul te staan; dat staat hij. Een ongemeten gevolg
telt als `onbekend`, en daar staan ze vandaag vrijwel allemaal — geen enkel
scherm draagt nog een serveroordeel of een gemeten gevolg (par. 3 en 5).

Wat de dekking **niet** zegt: of wat een scherm publiceert ook klopt. Een
wereld die `ja` zegt, zegt dat er een waarde is met een herkomst; dat de waarde
de juiste is, bewijst de toets van dat scherm. En de meting loopt als **lid**:
een scherm dat een lid niet mag openen, staat er met zijn status en zonder
velden, en dat is een eigenschap van de meting en geen oordeel over het scherm.

---

## 1. Wat er gemeten is, en wie wat bezit

De Edge is geen bestand maar een stapel van lagen die elk iets anders deden, op
verschillende momenten gebouwd:

| Laag | Bestanden | Wat het doet |
|---|---|---|
| grammatica-kern | `shared/adaptief.js`, `adaptief/grammatica.js`, `adaptief/register.js` | de leer (maten, vormen, keuring), het gewicht en de verhindering, het register van capabilities en de vluchtige context |
| grammatica-render | `adaptief/balk.js`, `balkknop.js`, `orb.js`, `lagen.js`, `vasthoud.js`, `diepte.js` | tekent de handelingen van het register |
| trust | `adaptief/gewicht.js`, `waarom.js`, `rail.js` | de bevestiging per gewicht, "waarom kan ik dit niet", de Trust Rail |
| brug | `adaptief/brug.js` | brengt context en capabilities van een blad (iframe) naar de schil |
| adaptieve balk | `rtg-adaptive-edge*.js` | de zichtbaarheidsstand, de onderbalk, gebaren, het blad met handelingen |
| Edge-casco | `rtg-edge-system.js`, `-library`, `-worlds`, `-smart-menu`, `-appbar` | kruimelpad, werelden, gereedschap, het slimme menu |
| Edge 2 | `rtg-edge-2*.js` | zichtbaarheidsstanden en het contextpaneel |
| schil | `command.js`, `command/*.js` | de werktafel van `app.html`: bladen, geheugen, wereldlabel |
| continuïteit | `rtg-continue-key*.js`, `rtg-route-memory*.js`, `rtg-world-identity.js` | Ga verder, routegeheugen, welke route bij welke wereld hoort |
| blikveld | `edge/blikveld.js`, `edge/blikveld-hoofdactie.js`, `edge/actiestaat.js` | **nieuw in ronde 0**: het ene leespad (de hoofdactielezer sinds ronde 1) |

**Het eigendomsoordeel, en waarom het pas na de meting komt.** Het voorstel zei
vooraf: `shared/adaptief/` is de semantische kern en `rtg-adaptive-edge*` de
presentatie- en compatlaag. Dat klopt, maar een oordeel dat vóór de meting wordt
uitgesproken is een aanname met een mooie naam. De kaart stelt het nu vast op de
verantwoordelijkheden, met een gesloten woordenlijst van veertien:

Van de veertien hadden er bij de eerste meting twee één eigenaar (identiteit en
presence — en die hebben in de app nauwelijks een producent). Na ronde 1 leek
`gebaar-drempel` de derde, maar dat was een blinde vlek van de kaart: de
gebaarlaag van de lijsten (`shared/gebaar/`, op elk scherm met `basis.js`)
beslist met eigen maten en stond er niet op. Ronde 2 zette hem erop, samen met de
andere producenten die de kaart miste; de code is daarvoor niet veranderd. Dus
hebben er weer twee één eigenaar en twaalf meer, en
dat is geen detail maar de kern van het voorstel: **de Edge weet vandaag niet
wat er speelt omdat hij het op te veel plekken tegelijk weet.**

| Verantwoordelijkheid | Wat de kaart vond |
|---|---|
| capability-register | EEN register: `RTGAdaptief` (declareren, keuring via de leer en de grammatica). De Edge-kern had een tweede (`registerAction`, `setProjection`, een eigen uitvoerweg); dat kende sinds ronde 1 alleen licht en is in ronde 2 weggehaald (stap 17 en 18). Het had vijf producenten en niet de drie schermen die eerst werden genoemd: zijn eigen zeven standaardingangen (op elk scherm met de adaptieve Edge), Signals (`primary`), de sociale runtime, het wereldbureau (`home`) en de landing -- vóór het weghalen telde de meting daaruit 1983 handelingen (273 schermen met 7, 9 met 8). De sociale runtime declareert sinds stap 16 in `RTGAdaptief`, het wereldbureau vangt Home sinds stap 14 op met een annuleerbare gebeurtenis op `window` (die overleeft een herstart van de Edge), de landing viel eruit in stap 15, en de standaardingangen en Signals verdwenen in stap 17. De teller zakt er niet van: de controls oogsten paginaknoppen als tweede bron van wat er in het blad staat, dus deze verantwoordelijkheid houdt twee beslissers |
| vluchtige-context | twee contextmodellen: `RTGAdaptief.context()` en `RTGEdge.active.ctx` van het casco. `RTGWorkspaceContext` had een eigen `current` en een eigen ontdubbeling en was daarmee een derde; sinds ronde 2 (stap 23) leest hij het blikveld op het moment van vragen, zonder eigen staat, en staat hij als lezer op de kaart. De teller beweegt daar niet van: er blijven twee schrijvers en twee beslissers |
| wereld | vier plekken BEPALEN de wereld: het casco, `randen.js` met een eigen padlijst, `bladstand.js` en de wereldcatalogus naast `MAPPEN`. GESCHREVEN wordt hij op meer plekken, en die stonden tot ronde 2 niet op de kaart: `rtg-world-identity.js` bakt hem uit het MANIFEST op body, het wereldbureau zet zijn label in het merk van de Edge, en de landing zet hem per scène vanuit drie scripts |
| hoofdactie | de library maakt de knop, casco en padtabel zetten tekst en actie, de Ga verder-toets herbouwt hem, de controls verhuizen hem — terwijl het scherm zijn eigen `data-hoofdactie` aanwijst |
| voortzetting | vier geheugens voor "waar was ik" (`continueWith`, de werktafel, de routecontext, Recent bezocht) die elkaar niet lezen |
| zichtbaarheidsstand | drie standmachines (Edge 2, zijn loader met een tweede autoregel en de vensterboolean, de adaptieve balk) die geen stand delen; de vierde, de Edge 1-vouwstand, is in ronde 2 weggehaald. Work zet de Edge 2-stand bij een hashwissel sinds ronde 2 via `setState` als automatiek (stap 11), zodat een handmatige stand wint; bij het laden en in FoundationOS (`os-publiek.html`, bij een stadswissel) wordt hij nog buiten `setState` om op body gezet. De Second Screen stond hier als vijfde en is er in ronde 2 afgehaald: zijn stand (peek, panel, workspace, focus) gaat over de bank van de schil (`.cmd-bank`) en niet over de Edge. Dat is een **indelingscorrectie en geen samenvoeging**: er is geen code veranderd en er is niets opgelost |
| onderbalk | negen schrijvers van wat er onderin staat (de negende, het Edge-commando dat de menuknop claimt, stond er als beslisser en is in ronde 2 ook als schrijver erop gezet) |
| trust-rail | drie plekken leiden verbinding en beveiliging zelf af, elk op een eigen strook |
| gewicht | de tabel en de regel staan in `grammatica.js`, en sinds ronde 1 lezen de uitleg en de orb het werkelijke gewicht uit `effectief()`; twee plekken hebben nog een eigen standaard `licht` voor een ONTBREKEND gewicht (`adaptief.js`, `brug.js`), de regel voor "zonder gewichtlaag" staat drie keer apart (balk, orb, actiestaat; de werkmodus gaat sinds ronde 1 via de balk), en de gebaarlaag houdt een eigen borgtijd van 800 ms naast `VASTHOUD` (die blijft tot ronde 3, besluit K-borg) |
| gebaar-drempel | `DREMPELS` in `grammatica.js` is de tabel en zes herkenners lezen hem, maar twee plekken beslissen met eigen maten: de gebaarversheid van Edge 2 (1500 ms, 14 px) en de gebaarlaag van de lijsten (richting 8 px en stil 6 px in `gebaar-02.js`, voor veeg of scroll en de klik erna). Lang drukken, stil en `scherp` in `gebaar-03b.js` lezen sinds ronde 2 (stap 10) de tabel, en zonder tabel loopt daar geen timer. De gebaarlaag stond na ronde 1 niet op de kaart; daarom telde deze verantwoordelijkheid toen als opgelost |
| waarom | de vijf bronnen staan twee keer (`grammatica.js` en `waarom.js`), en "verhinderd gaat niet door" wordt op vier plekken beslist |
| bevoegdheid | drie plekken in de client beslissen wat mag (de sessiegrendel van de werktafel, `allowed` van de Edge-kern, de gastblokkade van RTGDaily), terwijl er geen serverroute is die per principal een oordeel geeft |

De teller `edgeDubbeleEigenaars` mag alleen dalen. Hij daalt doordat een
verantwoordelijkheid één eigenaar krijgt — nooit doordat een bestand van de
kaart verdwijnt: het citaat moet letterlijk staan, dus een schrijver weghalen
betekent de code weghalen. En sinds ronde 2 ook nooit doordat alleen een
ETIKET verdwijnt: tot dan stonden etiketten en citaten los naast elkaar, en
verlaagde het weghalen van een etiket de teller zonder een enkele keurfout. Nu
hangt elk citaat aan het etiket waar het over gaat (`naam:letter`, of `-` als
het over geen van de veertien gaat), heeft elk etiket s of b minstens één citaat
dat het draagt, en zegt een uitgeschreven tabel (`DRAAGT`) welke rol welke letter
kan dragen: een lezing maakt niemand eigenaar, en `rendert`, `projecteert` en
`bewaart` dragen een schrijver alleen als het bestand de toestand zelf houdt.
Twee etiketten bleken toen geen citaat te hebben (`waarom` in `grammatica.js`,
`trust-rail` in de library) en tien citaten gingen over iets wat het bestand
las zonder dat de `l` erbij stond; die zijn eerst rechtgezet, zodat de
formaatwijziging zelf aantoonbaar niets aan de telling veranderde.

Stijgen doet de teller alleen met een uitgeschreven besluit in `NORM.json`, en
dat is in ronde 2 één keer gebeurd (11 naar 12, hierboven): **een meter die
stijgt omdat hij beter ziet, is geen achteruitgang; een meter die laag blijft
omdat hij iets niet ziet, is erger.**

Omdat de kaart VERKLAARD is, staat er alleen op wat iemand opschrijft — zo
stond de gebaarlaag er na ronde 1 niet op. Sinds ronde 2 leggen drie
**afgeleide controles** de code ernaast, lexicaal uit dezelfde wandeling over
`public/` als de dode kanalen: wie `registerAction` aanroept op de Edge-kern is
gelijk aan de schrijvers van capability-register met die aanroep als citaat, wie
`data-rtg-world` op body zet staat erop als `wereld:s`, en wie
`data-rtg-edge-2-state` op body zet als `zichtbaarheidsstand:s`. De eerste is
de meter voor "het tweede register is leeg": die lijst staat sinds stap 18 op
nul, en een zelfijking met een nagemaakt bestand houdt vast dat hij kan zakken. Het is een
ondergrens (een samengestelde naam of een `CONTRACT`-veld ontsnapt; Edge 2 zelf
staat er daarom met de hand op), elke uitzondering noemt bestand en reden (het
actieregister van de werkruimte deelt alleen de naam `registerAction`; twee
platformscripts van de site hebben geen lader, en dat wordt bij elke meting
opnieuw nagekeken), en een uitzondering die niets meer uitzondert laat de
controle zakken.

Het oordeel dat daaruit volgt:

- **`shared/adaptief/` bezit de betekenis**: welke capabilities er zijn
  (`register.js`), wat er nu speelt (de vluchtige context), wat een handeling
  weegt (`grammatica.js`) en waarom iets niet kan (`waarom.js`). Een tweede
  schrijver van een van die vier is een gebrek, en de kaart noemt hem.
- **`rtg-adaptive-edge*` hoort de vorm te bezitten**: de zichtbaarheidsstand en
  de onderbalk; de gebaardrempels LEEST het sinds ronde 1 uit `DREMPELS` in
  `grammatica.js`, want wat een gebaar betekent en wanneer het er een is, hoort
  bij de taal en niet bij een van de balken. Tot ronde 1 besliste het op twee plekken nog
  over betekenis: `registerAction` in de kern was een tweede register met een
  eigen uitvoerweg, en de adaptieve Edge vroeg met `window.confirm` in plaats van
  langs het gewicht. `window.confirm` is weg (ronde 1), en het tweede register is er
  sinds ronde 2 niet meer (stap 17 en 18; `test/edgeregister-leeg.test.js`
  laadt kern en weergave en maakt de API zelf onmogelijk). Welke handelingen
  er zijn, leest het sinds ronde 0 niet meer zelf: `rtg-adaptive-edge-controls.js`
  vraagt ze aan het blikveld in plaats van `RTGAdaptief.voorNu()`.
- **Het Edge-casco en Edge 2 zijn compat**: de padtabel van het casco is een
  tweede bron naast `RTGAdaptief`. Ernaast stond tot ronde 2 ook
  `registerAction`; dat werd in ronde 0 niet verwijderd maar **zichtbaar
  gemaakt** (herkomst `edge-compat` in het blikveld), zodat eerst te zien was
  wie erop leunde, en pas in ronde 2 weggehaald toen die producenten waren
  overgegaan.
- **Er zijn vandaag al twee contextmodellen, en een lezer.** "Geen derde
  contextmodel" betekent daarom niet dat er één is: `RTGAdaptief.context()` is
  de bron van wat een scherm over zichzelf zegt, en `RTGEdge.active.ctx` is het
  casco (kruimelpad, gereedschap, de padtabel). Het blikveld leest die twee en
  zegt bij elke waarde welke; het maakt er geen derde van.
  `shared/interface/workspace-context.js` (`RTGWorkspaceContext`) hield een
  eigen `current`, gevoed uit het eerste met een eigen ontdubbeling; sinds
  ronde 2 (stap 23) geeft hij op het moment van vragen vier velden van het
  blikveld door (wereld, context, object, activiteit), met herkomst, gezag en
  sinds ongewijzigd, en zonder blikveld `velden: null` met de reden. De eerste
  lezer is 'Nu relevant' in de Second Screen: die toont de titel alleen als
  een scherm of blad hem zei. De twee modellen samenvoegen komt na ronde 2
  (besluit K-casco), en de richting is dat het casco een LEZER wordt van de
  context van het scherm.

---

## 2. Het Edge Blikveld

`public/shared/edge/blikveld.js`, geladen door de loader van de adaptieve Edge
direct na de kern, levert `window.RTGEdgeBlikveld` met twee functies:
`lees()` (alles wat de Edge nu ziet, als platte data) en `acties()` (de
handelingen in de vorm die de balk tekent, met hun Edge-stand erbij). Er is geen
`op()` en geen setter — een capability zonder aanroeper bestaat niet
(`CONTROLPLANE.md`), dus een luisteraar komt er pas bij met de aanroeper die hem
nodig heeft.

**Elk veld heeft dezelfde vorm**: `{ waarde, herkomst, gezag, sinds }`, en een
leeg veld draagt `reden`. Een leeg vak zonder reden wordt gevuld met iemands
eigen indruk (`SERVICE.md` par. 12).

| Veld | Waar het vandaan komt (in deze volgorde) | Herkomst |
|---|---|---|
| identiteit | de Edge-kern, als een scherm `setIdentity` aanroept | `edge-signaal` — en er is vandaag **geen** producent |
| wereld | het open blad in de schil; anders de route in `rtg-world-identity.js`; anders `data-rtg-world` op de pagina | `blad`, `route`, `pagina` |
| context | de context die het scherm in `RTGAdaptief` zette (in de schil: die de brug uit het actieve blad doorgaf); anders het Edge-casco; anders de documenttitel | `scherm` (in de schil `blad`), `edge-casco`, `document` |
| object | `object` in de context van het scherm, alleen als die context een bron heeft (anders leeg: het scherm zegt niet wie het is) | `scherm` (in de schil `blad`) |
| activiteit | `activiteit` in de context van het scherm, alleen met een bron, net als het object | `scherm` (in de schil `blad`) |
| presence | de Edge-kern | `edge-signaal` |
| voortzetting | het geheugen van de werktafel (in de schil); anders het signaal van de kern | `toestel:werktafel`, `edge-signaal` |
| hoofdactie | in de schil het ACTIEVE blad (`[data-hoofdactie]` daarin, anders leeg met reden); los het scherm zelf, anders de knop van de padtabel | `blad:data-hoofdactie`, `blad`, `scherm:data-hoofdactie`, `edge-padtabel` |
| trust | de `rail` in de context; offline als toestand van het toestel | `scherm:rail` (in de schil `blad:rail`), `toestel` |
| bevoegdheid | **niets**, met de reden erbij | — |

**Gezag heeft vier waarden en de hoogste is vandaag leeg.** `autoritatief` is
voorbehouden aan een oordeel van de server; `afgeleid` is berekend uit iets dat
de pagina weet (de route, het open blad); `ui` is wat een scherm over zichzelf
zegt; `geen` is dat er niets is. `test/edgeblikveld.test.js` houdt vast dat
`autoritatief` alleen met de herkomst `server` kan voorkomen — en die herkomst
bestaat nog niet, omdat er geen route is die per principal een oordeel geeft.
Het veld `bevoegdheid` staat daarom op `null` met die reden, en niet op een
waarde die de Edge zelf heeft bedacht.

**Het blikveld schrijft niets.** Geen attribuut, geen opslag, geen bericht,
geen context. Dat staat niet alleen in de kop maar in twee toetsen: de
unittoets zoekt in de bron naar elke schrijfweg en draait `lees()` in een
nagemaakt venster waarin elke schrijfweg een verklikker is, en
`test/edgeblikveld.e2e.js` doet hetzelfde in een echte pagina met alle lagen
geladen. Wie het blikveld nieuwer vindt dan het scherm, heeft ongelijk
(besluit 5).

**Wat de schil ziet, en wat niet.** Een scherm in een blad (iframe) laadt zijn
eigen Edge niet; de schil claimt hem. De context van dat blad komt via de brug in
het blikveld van de schil. De `[data-hoofdactie]` van dat blad leest sinds ronde 1
een eigen lezer, `edge/blikveld-hoofdactie.js`: bij elke `lees()` het ACTIEVE
blad, alleen bij dezelfde herkomst en alleen dat ene verklaarde attribuut, en hij
onthoudt en schrijft niets. Wijst het blad geen hoofdactie aan, dan staat het veld
leeg met die reden (`blad`) en leent het niet de knop van de schil -- de padtabel
van Edge 2 draait niet in een blad. Wat de schil nog steeds niet ziet: de
padtabel van een blad, en alles van een blad van een andere herkomst. De
dekkingsmeter meet de schermen los; een meting van de schil zelf is ronde 2.

**In de schil heet alles wat uit een blad komt `blad`** (ronde 2). Daar zet
alleen de brug een context in `RTGAdaptief` -- `test/edgedekking-zelf.test.js`
houdt dat lexicaal vast over de scripts van `app.html` -- en die geeft door wat
het blad zei. Context, object en activiteit heten daar dus `blad` en de rail
`blad:rail`, nooit `scherm`. Wat de meter als "het scherm zegt het zelf" telt,
is een gesloten lijst per veld (`ZELF` in `scripts/edgedekking.js`): alleen
`scherm` voor context, object en activiteit, `scherm:data-hoofdactie` en
`scherm:rail`, en voor de wereld niets -- ook niet het pagina-attribuut, want
`data-rtg-world` is een kopie van het MANIFEST en geen publicatie.

### De uitbreiding van de context, en een oud gebrek in de sleutel

Het blikveld leest één contextmodel, en dat is `RTGAdaptief.context()`. Ronde 0
voegt daar twee velden aan toe die een scherm over zichzelf kan zeggen — het
`object` waar je in staat en de `activiteit` die loopt — en de brug neemt ze mee
naar de schil. In de declaratie van een capability komen `herstel` (`exact`,
`compensatie`, `geen`) en `effect` (`lokaal`, `server`) erbij. **Een `gevolg`
komt er met opzet niet bij**: wat een handeling verandert, verklaart een scherm
niet over zichzelf; dat meet `server/kern/stuur/gevolg.js`, en een zelfverklaard
gevolg zou precies de geruststelling zonder grond zijn waar `EXECUTIE.md` blok 4
voor waarschuwt.

Het bedraden vond een gebrek dat al stond: de sleutel waarmee het register
beslist of de context veranderd is, keek in de stand van een handeling alleen
naar `aan`. Een andere ontvanger in de bevestiging ("Gaat naar: onbekend" →
een codenaam) of een andere reden bij een verhindering werd weggegooid als
"niets nieuws", en de balk bleef de oude tekst tonen (gevonden in Bestanden).
De sleutel neemt nu de hele stand mee, met een functie als "er is er een" —
anders is elke nieuwe closure een nieuwe context en tekent de balk bij elke
tik opnieuw. `test/edgecontext.test.js` houdt beide helften vast.

---

## 3. De stand van een handeling

`public/shared/edge/actiestaat.js` zet een handeling in precies één van vier
standen. Dit huis schrijft zijn standen in het Nederlands; de namen uit het
voorstel staan erachter.

| Stand | Voorstel | Betekenis |
|---|---|---|
| `AFWEZIG` | ABSENT | bestaat voor deze principal in deze context niet; niet tonen |
| `GEBLOKKEERD` | BLOCKED | bestaat, kan nu niet; tonen **met** een reden |
| `BESCHIKBAAR` | AVAILABLE | uitvoerbaar |
| `LOPEND` | PENDING | loopt al, of wacht op een andere partij |

Zeven regels, alle zeven over **alle combinaties** getoetst
(`test/edgeactiestaat.test.js`, zeven gewichten × acht oordelen × vier
verhinderingen × vier herstelvormen × twee × twee) en niet over drie voorbeelden:

1. **Alleen de server verleent.** Een oordeel telt alleen als
   `oordeel.bron === 'server'`. Een oordeel van elders wordt genegeerd, als gebrek
   `oordeel-niet-van-server` gemeld, en verandert de stand niet — dezelfde invoer
   zonder dat oordeel geeft exact dezelfde stand.
2. **Geweigerd of afwezig maakt `BESCHIKBAAR` onmogelijk**, en ook `LOPEND`.
3. **`GEBLOKKEERD` draagt altijd een reden** met een bron uit de gesloten lijst
   van `grammatica.js` (beleid, classificatie, bevoegdheid, bewijs, toestand).
   Komt er een verhindering zonder reden binnen, dan krijgt hij de zin van zijn
   bron én het gebrek `redenloos` — het vangnet mag het gebrek niet verbergen.
4. **De bevestiging volgt de vlaggen van de GEWICHT-tabel** en niet een eigen
   lijst: `plechtig` → klaarzetten, nakijken en vasthouden; `zwaar` → reden en
   vasthouden; `bewust` → een lade die zegt wat er gebeurt; `terug` → doen, met
   "Ongedaan maken" erna. De toets verandert de TABEL en eist dat de uitkomst
   meebeweegt; zo is bewezen dat er geen tweede tabel ontstaat.
5. **`terug` zonder weg terug wordt `bewust`**, zichtbaar als gebrek.
6. **Compensatie is nooit "Ongedaan maken"**: een creditnota wist geen factuur
   (`HERSTELPROEF.json`, `EXECUTIE.md`). Dat geldt bij het tonen én in de
   uitvoerder (`gewicht.js`), zodat de Edge nooit iets anders belooft dan er
   gebeurt.
7. **Zonder gewichtstabel faalt alles wat niet licht is dicht**, met de reden
   erbij. Dat was eerst andersom: zonder tabel viel het gewicht terug op `licht`,
   en dan faalde een plechtige handeling juist open. De toets vond het.

**Er is vandaag geen serveroordeel om te tonen.** De vier standen zijn het
contract; wat ze voedt is vandaag de verhindering van het scherm zelf. Het
eerste serveroordeel per principal en capability is ronde 3 (par. 10).

---

## 4. Gewicht is geen voorrang

Twee vragen die op elkaar lijken en het niet zijn:

- **Gewicht** is de zwaarte van een handeling: hoeveel bevestiging hij van een
  mens vraagt. Er is precies één gewichtsschaal (`licht`, `terug`, `bewust`,
  `zwaar`, `plechtig`, in `grammatica.js`), en die blijft de enige. Een tweede
  zou nog een ladder zijn naast de vijf gezagsvocabulaires die dit huis al heeft
  (INT-01, `EXECUTIE.md`).
- **Voorrang** is wat er NU zichtbaar moet zijn als er meer speelt dan de balk
  kan tonen: een betaling die op een handtekening wacht, een rit die aankomt,
  een upload die loopt.

Ze horen niet in één getal. Een plechtige handeling is niet urgenter dan een
lichte; een lichte melding ("je rit staat voor de deur") kan de meest urgente
van de dag zijn. **De voorrang wordt deterministisch** en niet gewogen, in deze
volgorde:

1. veiligheid
2. menselijke actie vereist (een handtekening, een goedkeuring)
3. kritieke toestand (een storing, een weigering)
4. lopende activiteit
5. deadline
6. voortzetting
7. suggestie

Bij gelijke trede wint de oudste, en daarna de regel van het domein. Er komt
geen score en geen gewichtenvector — zodra elke bron een getal levert en de
hoogste wint, is er weer één algoritme dat niemand kan lezen (`CONNECT.md`: de
mixer verdeelt plekken en geen punten). Elke plek draagt zijn trede in woorden.

**Stand: een stap weg (ronde 3).** De volgorde staat hier als contract; de
resolver is niet gebouwd, want vandaag is er maar één bron die iets "lopends"
meldt (de presence van de kern) en een resolver over één bron is een lege
functie. Let op de naam: `VOORRANG` is als code-identifier bezet
(`server/pg/sync.js`, de schrijfstrook van de geldcollecties), dus de module
krijgt een andere naam dan het begrip — `edge/voorgrond.js` is vrij.

---

## 5. Waarom en gevolg

**`shared/adaptief/waarom.js` is de eerste burger van de Edge**, niet een
tooltip. Lang drukken legt uit, overal: wat de handeling is, wat hij weegt, en
als hij niet kan, waarom niet. Wat daar ontbreekt is een gedeelde vorm aan de
serverkant: de inventaris telde **vijf** vormen voor "waarom kan ik dit niet"
(het stuur, de gastbestelling, de concernscope, de service-onderzoeker en de
bronnenlijst van de grammatica), zonder gedeelde woorden. Dat is de naad van
ronde 3, en de richting is de bronnenlijst van de grammatica — die is gesloten,
getoetst en al in gebruik.

**Een gevolg dat niet gemeten is, heet `onbekend`, en nooit "geen gevolgen".**
Drie klassen:

| Klasse | Graad uit `gevolg.js` | Wat de Edge mag zeggen |
|---|---|---|
| bekend | `gemeten`, `geen-effect-gemeten` | wat de meting zag, als voorbeeld vooraf |
| onvolledig | een deel gemeten | wat gemeten is, en dat de rest dat niet is |
| onbekend | `onbekend` | "Wat dit verandert is niet gemeten." |

**Een onbekend gevolg blokkeert vandaag niets.** Van de handelingen die het
AI-stuur mag bedienen is van <!--getal:gevolg.onbekend-->76<!--/getal--> niet
gemeten wat ze veroorzaken; blokkeren op onbekend zou het huis stilzetten. Het
wordt getoond, hardop, en de teller moet dalen.

---

## 6. De grenzen die niet mogen sneuvelen

1. **De Edge verleent nooit bevoegdheid.** Geen `edge.canPay()`, geen stand die
   iets opent. Een oordeel komt van de server; tot die er is, staat er
   `bevoegdheid: null` met de reden. Gehandhaafd: `test/edgeactiestaat.test.js`
   en `test/edgeblikveld.test.js`.
2. **Geen derde contextmodel.** Het blikveld is een projectie over
   `RTGAdaptief.context()`, het casco en de kern. Een nieuwe contextbron wordt
   een veld met een herkomst, geen nieuw object.
3. **De autoritatieve stand wint; de Edge schrijft nooit terug.** Gehandhaafd in
   de bron (unittoets) en in de browser (e2e).
4. **Gewicht blijft de enige gewichtsschaal**, en voorrang is een andere vraag.
5. **Een scherm verklaart zijn eigen gevolg niet.** Wat een handeling
   verandert, komt uit een meting. Gehandhaafd: `test/edgecontext.test.js`.
6. **Decks zijn projecties en geen mini-apps.** Een geld-, reis- of
   goedkeuringsdeck toont wat het domein weet en roept de capability van het
   domein aan; het krijgt geen eigen staat, geen eigen opslag en geen eigen
   route. Een deck dat zijn eigen waarheid gaat bijhouden is de `journeys`-tabel
   van `TRAVELCOMMERCE.md` in het klein.
7. **Rahul komt pas na de deterministische laag**, en antwoordt op "waarom kan
   ik dit niet" uit `waarom.js` en de reden van de server — nooit uit een eigen
   gok. Rahul stelt voor, een mens beslist (`FABRIC.md`), en Rahul stelt alleen
   handelingen voor die het register kent: geen gegenereerde uitvoerbare UI.
8. **Geen samengesteld dekkingscijfer.** Per veld tellen, per scherm vergelijken.
9. **De Edge maakt geen extra identiteit zichtbaar** (besluit 2).

---

## 7. De ratels

- **Bestaande schermen gaan niet achteruit.** `npm run edgedekking` vergelijkt
  per scherm met het ingecheckte register: een veld dat `ja` was en `nee` wordt,
  laat het script zakken, en ook een veld dat `ja` blijft maar niet meer van het
  scherm ZELF komt (het scherm publiceerde zijn context, nu is het de titel van
  het casco). Tenzij het expliciet wordt aanvaard — en dan staat het in het
  register onder `aanvaardAchteruit`, met naam.
- **Nieuwe schermen krijgen het harde contract.** Een scherm dat niet in de
  basislijn van `EDGEDEKKING.json` staat, moet gemeten zijn, een wereld en een
  context hebben, een hoofdactie ZELF aanwijzen (`data-hoofdactie`, niet via de
  padtabel) of met reden verklaren dat die er niet is
  (`data-rtg-edge-nvt-hoofdactie="reden"`), en nul geblokkeerde handelingen
  zonder reden hebben. Een nieuw scherm dat een lid doorstuurt (een kantoor- of zaakscherm
  naar zijn inlog) zakt, tenzij het met reden in `DOORVERWIJZING_MET_REDEN`
  staat: anders haalt het het contract zonder ooit onder zijn eigen rol gemeten
  te zijn. `test/edgenieuwscherm.test.js` houdt dat vast.

  De context-eis is sinds besluit 11 tweeledig. Een nieuw scherm dat een eigen
  hoofdactie aanwijst, heeft handelingen en publiceert zijn context ZELF, via
  `RTGAdaptief.context()` (daarvoor laadt het `shared/adaptief.js`,
  `adaptief/grammatica.js` en `adaptief/register.js`). Een scherm dat met reden
  verklaart dat het geen hoofdactie heeft, mag bij de titel van het casco
  blijven — daar bewijst de context-eis alleen dat er een titel is, en dat staat
  er dan ook zo.

  De noemer voor een bestaand scherm (de schuldlijst van besluit K-reikwijdte,
  een latere stap) is gemeten op 23 september 2026, bij de verse meting van stap
  6 (`EDGEDEKKING.json`, stempel `dbb3c96`). **68 schermen wijzen in de bron
  een eigen hoofdactie aan**: 67 met `data-hoofdactie` in hun HTML en een
  (`klankwerk.html`) via zijn script. Het oude getal 68 klopte toevallig maar
  telde verkeerd: `meet.html` noemt het attribuut alleen in een commentaar dat
  hij het BEWUST niet draagt, en `klankwerk` stond er niet in. Van die 68 staan
  er **51** bij binnenkomst als lid gemeten met herkomst `scherm:data-hoofdactie`;
  de andere **17** tonen hun knop pas later of onder een andere rol (hij staat
  verborgen, zoals het maakblok van `foundation/klusjes.html`) en meten `nee`.
  Daarnaast krijgen **7** schermen hun hoofdactie uit de padtabel van Edge 2, en
  geen van die zeven wijst er zelf een aan. De context publiceert vandaag op
  precies één scherm zichzelf (`reizen-veilig.html`); de tand
  `edgeVeldContextZelf` hieronder staat daarom op 1.
- **Een verklaring hoort bij een veld** (ronde 2). Een scherm verklaart per veld
  op zijn body, en de waarde van het attribuut IS de reden:
  `data-rtg-edge-nvt-<veld>` (dit veld bestaat hier niet) of
  `data-rtg-edge-na-openen-<veld>` (dit veld ontstaat pas als je iets opent,
  zoals een document). De oude vorm, een lijst velden met EEN reden voor
  allemaal, telt niet meer: een reden voor het ene veld dekt het andere niet.
  Zonder reden, of met beide verklaringen voor hetzelfde veld, blijft het `nee`.
  `na-openen` telt nooit als `ja`, en van `ja` naar `na-openen` is achteruit:
  wat er bij binnenkomst stond, staat er niet meer. De meter klikt niets aan,
  dus dat het veld na openen WERKELIJK verschijnt, bewijst een e2e en niet het
  register.
- **Gewijzigde schermen worden niet slechter** — dat is dezelfde vergelijking
  per scherm als de eerste regel.
- **De kaart loopt niet achter.** `npm run edgekaart:controle` zakt als de code
  iets anders zegt dan het register, en elk citaat moet letterlijk staan;
  `test/edgekaart.test.js` doet hetzelfde in de gewone suite.
- **Normtanden** (`NORM.json`): dertien tanden. `edgeGeblokkeerdZonderWaarom` hoort op nul
  te staan en mag alleen dalen; `edgeDubbeleEigenaars` en `rtgDodeKanalen` zijn
  schulden en mogen alleen dalen; en per veld een tand die alleen mag stijgen
  (`edgeVeldIdentiteit` tot en met `edgeVeldTrust`). Negen veldtanden en geen
  som, om dezelfde reden als in par. 0.

  De dertiende is `edgeVeldContextZelf` (ronde 2, stap 6), en die telt de
  schermen die hun context ZELF publiceren in plaats van de `ja`'s. Hij mag
  alleen stijgen, en hij is met opzet **geen CI-handhaver**: de browsermeter
  draait niet in CI, dus het getal beweegt alleen als iemand `npm run
  edgedekking` draait en het register incheckt. Een scherm dat zijn eigen
  context kwijtraakt, houdt `achteruitgang()` al per scherm tegen. De tand bijt
  pas na een bewuste `--aanvaard`, en maakt van die daling dan een besluit met
  reden in `NORM.json` — in plaats van een regel in `aanvaardAchteruit` die bij
  de volgende meting verdwijnt. Die val is echt: zet de context van
  `reizen-veilig` van `scherm` naar `edge-casco` en `edgeVeldContext` blijft
  staan, want het blijft `ja`. Er komen geen zelf-tanden voor object en
  activiteit: die staan op nul en kunnen in ronde 2 niet zakken.

Wat er met opzet **nog niet** is: een strengere eis voor nieuwe kritieke
mutaties dan voor schermen die alleen lezen (besluit 4). Dat vraagt een indeling
van handelingen in kritiek en niet-kritiek die er nog niet is — de
handelingsklassen van `MACHINE.md` (`geld-eenmalig`, `geld-reeks`) zijn de
eerste twee, en ronde 3 sluit daarop aan.

---

## 8. De besluiten van de eigenaar (23 september 2026)

1. **Voortzetting over apparaten heen gaat nog niet via de server.** Het
   contract van een voortzetting heeft wel nu al dezelfde vorm lokaal als later
   gesynchroniseerd, zodat de overstap geen tweede model maakt. Een servervariant
   vraagt een eigen besluit over privacy en bewaartermijn — een lijst van waar
   iemand gisteren was is een gedragslogboek, en dat bestaat hier niet zonder
   grond (`KOSTEN.md`: de meter houdt tellers en geen journaal).
2. **Namen in samenwerking alleen waar de werkcontext die identiteit al
   rechtmatig toont**, anders de codenaam. De Edge maakt nooit extra identiteit
   zichtbaar: een presencerail die toont wie er meekijkt, is een nieuwe leesweg
   naar wie iemand is, en die gaat langs de kluis en niet om de kluis heen.
3. **Lokaal leren mag, als opt-in**, alleen voor ergonomische suggesties (welke
   handeling je vaak neemt, waar je de Ga verder-toets wilt), nooit voor rechten,
   prijzen, de voorrang van mensen of belangrijke besluiten. De gegevens blijven
   op het toestel, met een beperkte bewaartermijn en een zichtbare knop
   **"Vergeet mijn Edge-voorkeuren"**.
4. **De dekkingspoort**: bestaande schermen ratelen, nieuwe schermen krijgen het
   harde contract, en nieuwe kritieke mutaties krijgen een strengere eis dan
   schermen die alleen lezen.
5. **De autoritatieve domein- en serverstand wint altijd.** De Edge duwt nooit
   staat terug naar een domein.

**De tweede ronde besluiten, dezelfde dag**, over de zes punten die in par. 9
een besluit vroegen. De eigenaar koos telkens de aanbevolen optie; ze staan hier
met wat ze betekenen en wat ze uitsluiten.

6. **Urgentie krijgt geen eigen schaal** (punt 9). Urgentie IS de voorgrondtrede
   uit par. 4: "menselijke actie vereist" is wat het voorstel Required noemde,
   veiligheid en kritieke toestand zijn Critical, de rest blijft rustig. De
   standen van de Trust Rail (rustig, aandacht, bezig) blijven over TOESTAND gaan
   en niet over voorrang. Er komen dus geen drie schalen voor één vraag.
7. **Voortzetting wordt eerst lokaal afgemaakt** (punt 10 en 14). Ronde 4 zet
   object, activiteit en selectie als VERWIJZING in de lokale momentopname, in
   de vorm die later kan synchroniseren. Overdracht naar een ander apparaat en de
   servervariant blijven dicht tot een apart besluit over privacy en
   bewaartermijn; punt 14 is daarmee het enige punt dat nog een besluit vraagt.
8. **Een verzoek loopt via het domein** (punt 17). De Edge roept de
   verzoekfunctie van het domein aan (een tweede handtekening, een stuurvoorstel,
   een zaak); er komt geen domeinoverstijgend verzoekobject. Een overzicht van
   "wat wacht op mij" is een deck dat die domeinbronnen LEEST.
9. **Eerst de hoedanigheid, dan pas een rolwisselaar** (punt 34). Hoedanigheid
   wordt een veld van de sessie en van `kern/envelop.js` (een versiesprong van
   een envelop die op acht velden gesloten is) voordat de Edge een wisselaar
   krijgt. Een rolnaam tonen zonder dat de bevoegdheid meewisselt, komt er niet:
   dat is de stille contextwissel die MN-02 verbiedt.
10. **Het werkdeck gaat over het open werkstuk** (punt 21): het document, de
    sheet of de presentatie waar je nu in staat. Office publiceert die context en
    handelingen al, dus er komt geen werkobject naast.
11. **Een nieuw scherm met handelingen publiceert zijn context zelf.** Wie een
    eigen hoofdactie aanwijst, zegt via `RTGAdaptief.context()` ook waar je bent;
    een scherm dat met reden verklaart dat het geen hoofdactie heeft (een lees- of
    infoscherm), mag bij de titel van het casco blijven. Gehandhaafd:
    `contractNieuw` in `scripts/edgedekking.js` en `test/edgenieuwscherm.test.js`.

En de volgorde: **ronde 1 begint nu** (par. 10).

---

## 9. De vijftig punten van het voorstel, per stand

Elk punt is ingedeeld met het bewijs in de code erbij, en met de ronde waarin hij
thuishoort. Uitslag: **8 staan**, **32 zijn een stap weg**, **6 vragen een
besluit** en **4 zijn jaren weg** — en na de besluiten 6 tot en met 11 van
par. 8 zijn er nog **37 een stap weg en vraagt er 1 een besluit** (punt 14). Dat het merendeel een stap weg is, is de
uitkomst die het voorstel verdiende: de onderdelen bestaan bijna allemaal, onder
een andere naam of in één domein, en het werk is aansluiten en niet uitvinden.

| # | Punt | Stand | Ronde | Wat er staat, en wat ontbreekt |
|---|---|---|---|---|
| 1 | Alle signalen aansluiten, 100% dekking | stap weg | 1 | De meter en de ratels staan; aansluiten niet. "100%" wordt een ratel per veld per scherm, geen gemiddelde. |
| 2 | Eén Context Envelope | staat | 1 | Het Edge Blikveld: tien velden met herkomst. Heet niet envelop, want `kern/envelop.js` draagt die naam al. |
| 3 | Object awareness | stap weg | 2 | Veld en brug staan; geen scherm publiceert nog een object. Altijd een verwijzing (soort, id, label), nooit een dossier. |
| 4 | Activity awareness | stap weg | 2 | Veld staat, niemand vult het. Alleen het huidige moment: een bewaarde reeks is een gedragslogboek (besluit 1). |
| 5 | Permission awareness | stap weg | 3 | Het contract om een serveroordeel te tonen staat; geen route geeft het per principal. "Passkey vereist" komt binnen als verhindering met bron `bewijs`. |
| 6 | Reason engine | stap weg | 3 | In de browser draagt elke verhindering een reden (en sinds deze ronde ook buiten de schil); aan de serverkant vijf vormen zonder gedeelde woorden. |
| 7 | Live presence rail | stap weg | 4 | Presence is een label met één producent (de Ga verder-toets). De bronnen bestaan (livestaat van de rit, meet); de ordening wacht op de voorgrondresolver. |
| 8 | Priority arbitration | stap weg | 3 | De volgorde staat als contract (par. 4); de resolver wacht op een tweede bron van lopende zaken. |
| 9 | Urgency zonder manipulatie | stap weg | 3 | Besloten (par. 8, besluit 6): geen eigen schaal; urgentie is de voorgrondtrede. De resolver is ronde 3. |
| 10 | Continuity engine over apparaten | stap weg | 4 | Besloten (besluit 7): eerst lokaal afmaken, in de vorm die later kan synchroniseren. |
| 11 | Continuity snapshot | stap weg | 4 | Positie en veilige UI-staat worden per route bewaard (24 uur, met geheimenfilter); object, activiteit en selectie nog niet. |
| 12 | Cross-app continuity | stap weg | 4 | Het objectprotocol tussen apps bestaat maar heeft nul producenten en draait alleen in de werkruimte. |
| 13 | Task stack | stap weg | 4 | Nu is de context, Hierna de voortzetting; `LOPEND` kan vandaag niet voorkomen omdat het blikveld `loopt` nog niet doorgeeft. Later hoort in een domein, niet in de Edge. |
| 14 | Handoff naar ander apparaat | besluit | 4 | Blijft dicht tot een apart besluit over privacy en bewaartermijn (besluit 7). Een eenmalige RTG-code (LINK.md) is de weg zonder opslag. |
| 15 | Collaboration presence | stap weg | 4 | Office heeft echte aanwezigheid op codenamen; de Edge leest het nog niet als veld. Nooit namen buiten die context (besluit 2). |
| 16 | People context | stap weg | 2 | "Gedeeld met N" staat in Bestanden en Office. Een telling in deze context, geen ranglijst van contacten. |
| 17 | Request attention | stap weg | 3 | Besloten (besluit 8): via de verzoekfunctie van het domein; "wat wacht op mij" is een deck dat domeinbronnen leest. |
| 18 | Approval deck | stap weg | 3 | Bekijken, bewijs en goedkeuren bestaan per domein, met vier ogen. Het deck leest die bronnen; stuurvoorstellen leven in het procesgeheugen. |
| 19 | Money deck | stap weg | 3 | Alle assen staan in het dossier van de geldketen, maar alleen voor de kantoorincasso. Geld verlaat het huis nooit vanzelf. |
| 20 | Travel deck | stap weg | 2 | De reiswacht is al een eerlijke projectie; het deck leest die en krijgt geen eigen reisstaat. |
| 21 | Work deck | stap weg | 2 | Besloten (besluit 10): het open werkstuk; Office is de eerste producent. |
| 22 | Meeting deck | stap weg | 4 | Meet bestaat als domein met een meeleesbaan; de Edge krijgt er alleen een compat-handeling van. |
| 23 | Creation deck | stap weg | 2 | Document, Sheet en Present publiceren al context en handelingen; sinds deze ronde werken hun bewuste handelingen ook in het Edge-blad buiten de schil. |
| 24 | Edge-handelingen als capabilities | stap weg | 1 en 2 | `RTGAdaptief` is al een capabilityregister. Het tweede register (`registerAction`) is in ronde 2 weggehaald; zijn producenten publiceren via `RTGAdaptief.declareer` of vielen weg. |
| 25 | Action contracts | stap weg | 3 | Het contract met vier standen staat, over alle combinaties getoetst. Risico, authenticatie en resultaat ontbreken; gezag, gevolg en herstel staan overal op onbekend. |
| 26 | Risk-aware actions | stap weg | 3 | Gewicht wordt per scherm verklaard, niet uit risico berekend; de frictiemotor die dat per bedrag wel doet, hangt niet aan de Edge. |
| 27 | Preview before commit | staat | 3 | Bewust, zwaar en plechtig laten eerst zien wat er gebeurt; zonder gewichtlaag gaan ze dicht. Het GEMETEN gevolg zit er nog niet in. |
| 28 | Undo, geen nep-undo bij compensatie | stap weg | 3 | Ongedaan maken werkt (Bestanden). Compensatie is sinds deze ronde ook in de UITVOERDER nooit "Ongedaan maken"; geen scherm verklaart nog `herstel`. |
| 29 | Recovery deck | stap weg | 4 | Bewaren en opnieuw proberen met dezelfde sleutel bestaat (`RTGWachtrij`); een betaling wacht nooit in een rij. |
| 30 | Offline awareness | staat | 4 | Offline wordt aan de browser gemeten en getoond in de rail en het blikveld. |
| 31 | Sync state | stap weg | 4 | Office kent opgeslagen, bezig en conflict -- afgeleid uit een ZIN met een reguliere expressie. De bron hoort de stand als woord te leveren. |
| 32 | Trust Rail | stap weg | 3 | Werkt in de schil voor Office en Bestanden; identiteit, goedkeuring, transactie en herstel ontbreken als categorie. |
| 33 | Identity awareness | stap weg | 2 | De vorm bestaat (`setIdentity`), niets vult hem. Alleen waar de context de identiteit al rechtmatig toont (besluit 2). |
| 34 | Role switching | stap weg | 3 | Besloten (besluit 9): eerst hoedanigheid in sessie en envelop, dan pas een wisselaar; nooit alleen een label (MN-02). |
| 35 | Confidentiality indicator | staat | 3 | Strikt zet delen uit met reden en bron, en `mag()` weigert; niet alleen een grijze knop. |
| 36 | Rahul context button | stap weg | 5 | "Wat kan hier" en "waarom niet" bestaan deterministisch. Rahul LEEST het blikveld sinds golf 3 (`edge/rahulzicht.js`): wereld, de titel die het scherm zelf zei en een verwijzing (soort en id), via een positieve veldenlijst (AI-CONTEXT-01) met elk ander veld in `NIET_MEE` met reden; de server saneert het tot PASS zonder weggegooide sleutel (`test/rahulzicht.e2e.js`). Een contextknop die er handelingen uit voorstelt, ontbreekt nog. |
| 37 | Rahul lens | jaren weg | 5 | Vraagt per domein een afwijkingscontract, een positieve veldenlijst naar een model en een gemeten trefzekerheid; geen van drie bestaat buiten de loonstrook. |
| 38 | Explain this | stap weg | 1 | Lang drukken legt uit voor elke handeling uit het register; niet voor het tweede register en de geoogste paginaknoppen. |
| 39 | Why this? | stap weg | 5 | De vorm bestaat in de mixer van Connect (grond en dektNiet, geen score); de Edge heeft nog geen aanbevelingen. |
| 40 | Rahul suggest, human decide | staat | 5 | Orb en stuur stellen voor en een mens beslist; de orb voert sinds deze ronde zonder gewichtlaag niets zwaars uit. |
| 41 | Generative action surface | stap weg | 5 | Aan de serverkant kiest Rahul al uit een versmalde lijst (dekking 100%); wat ontbreekt is voorstellen uit het register van DIT scherm. |
| 42 | Geen AI-gegenereerde uitvoerbare UI | staat | 5 | Uitvoeren kan alleen op het id van een gedeclareerde capability; er is geen tweede weg. Structureel, en nog niet apart getoetst. |
| 43 | Predictive preloading | jaren weg | 6 | Er is geen meting van interactielatentie in de browser en geen voorspeller; zonder die twee is vooruit laden gevoel. |
| 44 | Intent prewarming | jaren weg | 6 | Dezelfde voorspeller plus een harde grens: vooraf mag alleen lezen of klaarzetten zonder effect. |
| 45 | Local-first personalization | stap weg | 6 | Besluit 3 is genomen; het leren, de opt-in en de knop "Vergeet mijn Edge-voorkeuren" ontbreken. |
| 46 | Stable muscle memory | staat | 6 | De geometrie van de balk ligt vast in toetsen; lokaal leren mag kiezen wat er op een plek staat, nooit de plek verplaatsen. |
| 47 | Edge modes 2.0 | stap weg | 1 | Overzicht, Compact, Automatisch en Focus bestaan onder die namen, maar Automatisch kijkt naar scrollen en er draaien vijf standmachines. |
| 48 | Focus contract | stap weg | 3 | Focus bestaat als stand; wat hem mag doorbreken staat nergens. Hoort bij de voorgrondresolver. |
| 49 | Spatial expansion | staat | 1 | Van balk naar blad naar werkmodus bestaat, met dezelfde handelingen op elke trap -- in twee uitvoeringen. |
| 50 | Edge als runtime surface | jaren weg | 6 | Als presentatieoppervlak is de Edge de som van ronde 1 tot 5. Als engine of autoriteit komt hij er niet: dat botst met grens 1 en besluit 5. |

De zes punten die een besluit vroegen (9, 10, 14, 17, 21, 34) zijn op 23
september 2026 beslist (par. 8, besluiten 6 tot en met 10). Alleen punt 14 blijft
een besluit: overdracht tussen apparaten wacht op een eigen besluit over privacy
en bewaartermijn. Punt 34 is groter dan de Edge: hoedanigheid bestaat vandaag
alleen in `kern/vertegenwoordiging/`.

---

## 10. De zes bewijsrondes

Elke ronde eindigt pas als hij iets heeft BEWEZEN dat de vorige niet kon, en
nooit op "de functie staat erin".

| Ronde | Wat hij bewijst | Stand |
|---|---|---|
| 0 — fundament | de kaart, het ene leespad, herkomst per waarde, het actiecontract, de dekkingsmeter en de ratels | **staat** (dit document) |
| 1 — fundament verbreden | de dode kanalen gesloten of verwijderd, het tweede register alleen licht (uitvoering langs `RTGGewicht.voer`), elke hoofdactie in een blad zichtbaar voor de schil; en onderweg een antwoord op "wat weegt dit" en de gebaardrempels op een plek | **staat** (par. 11): 17 dode kanalen naar 0, dubbele eigenaars 12 naar 11; het tweede register is LICHT en nog niet LEEG (ronde 2) |
| 2 — context | volgens besluit K-reikwijdte: een REGEL met een schuldlijst en geen belofte over elk scherm. De wereld telt nooit als "zelf" en moet kloppen met `MAPPEN`; een scherm met een eigen hoofdactie publiceert zijn context zelf, of staat op `CONTEXT_SCHULD` (die alleen krimpt). `RTGWorkspaceContext` leest het blikveld; het tweede register is weg; het open document en bestand zijn een object | **staat** (par. 11): het tweede register is weg en de API kan niet stil terugkomen; context door het scherm zelf 1 naar 11 van 280 schermen (en 17 na golf 3, gemeten in EDGEDEKKING.json); de schuldlijst staat op 47 van 51 (Bestanden en Comm gingen eraf, en in golf 3 Agenda en Notities); object alleen na openen (2 schermen, met reden verklaard); activiteit op 0. De dubbele eigenaars staan op 12, want het samenvoegen van de twee contextmodellen is na ronde 2 (besluit K-casco) |
| 3 — actie en trust | het eerste serveroordeel per principal en capability, één vorm voor "waarom niet", de voorgrondresolver, gewicht afgedwongen in `RTGAdaptief.doe` | een stap weg, deels besluit |
| 4 — voortzetting en realtime | voortzetting als contract (besluit 1), presence met echte producenten, een task stack | een stap weg; de servervariant vraagt een besluit |
| 5 — Rahul | Rahul leest het blikveld en `waarom.js`, stelt handelingen voor uit het register, en beslist niets | een stap weg na ronde 3 |
| 6 — adaptieve prestaties | vooruit laden en lokaal leren (besluit 3), gemeten in plaats van gevoeld | jaren weg tot de meting er is |

---

## 11. Wat de inventaris vond, en wat ermee gebeurd is

Elf lezers liepen de Edge-lagen door en meldden 92 overlappingen en 115
gebreken. Dat zijn **meldingen van lezers**, graad `vermoed`, tot ze
nagetrokken zijn; hieronder staat wat er is nagetrokken en wat er mee gebeurde.

**Gerepareerd, met een toets die op een mutatie zakt:**

- de schil zette het wereldlabel op het `src`-attribuut van een blad, dus na een
  navigatie binnen het blad bleef het op de eerste pagina staan
  (`command/bladstand.js`);
- Home in de balk werd herkend aan zijn TEKST, dus in een andere taal ging Home
  de schil uit (`command.js`);
- een tabtitel ging als markup de schil in (`command/werktafel.js`);
- een opgeslagen blad met een backslash in het pad kwam langs de
  herkomstcontrole van het geheugen (`command/geheugen.js`);
- de contextsleutel zag alleen `aan` (par. 2);
- `allowed: false` zonder reden viel stil uit de balk en is nu een zichtbaar
  gebrek (par. 1);
- zonder gewichtstabel faalde een zware handeling open (par. 3);
- **ronde 1: de 17 dode kanalen zijn gesloten.** Zestien zijn weggehaald: de
  vijf luisteraars in `rtg-adaptive-edge-signals.js` (er komt geen verzonnen
  zender bij; de directe API blijft), de luisteraar op `rtg-edge-ready` (de
  observer op `data-rtg-adaptive-ready` was al de echte trigger), en de zenders
  van `rtg-adaptive-connect`, `rtg-world-start-ready`, `rtg-route-memory-ready`,
  `rtg-volscherm`, `rtg-beweging`, `rtg-wachtrij-leeg`, `rtgdeel`,
  `rtg-workspace-error`, `rtg-storyline-render` en `rtg-platform-role` -- wat die
  meldden, staat al als attribuut, klasse of melding. Een is aangesloten:
  `rtg-palet-open`, zodat de Zoeken-knop van de schil doet wat ⌘K doet
  (`werkruimte.html`). Die knop staat daar in een onderbalk die niet te zien is,
  dus de e2e bewijst de bedrading en niet dat een mens hem bereikt.
  `test/edgekaart.test.js` zakt op elk nieuw dood kanaal, en op een wandeling die
  niets ziet;
- **ronde 1: het tweede register ontloopt de gewichtsgrammatica niet meer.** Een
  handeling via `registerAction` had een eigen uitvoerweg: een eigen `confirm`
  via `window.confirm` ("weet u het zeker?", wat GRAMMATICA.md juist niet wil),
  langs het gewicht heen. `register()` in de Edge-kern weigert nu een eigen
  `confirm` en elk gewicht boven licht (met een waarschuwing, nooit stil licht
  uitgevoerd), en een tik gaat via `K.voer` langs `RTGGewicht.voer`
  (`test/rtg-adaptive-edge.test.js`, en `test/edgeblikveld.e2e.js` stap 8 op een
  echt scherm). In ronde 2 is het register daarna helemaal weggehaald (hieronder);
- **ronde 1: een antwoord op "wat weegt dit".** `directMag()` gaf een onbekende
  trap licht terwijl `effectief()` hem zwaar maakt, en had geen aanroeper: weg.
  Drie plekken liepen daarnaast uiteen met de uitvoerder, en alle drie faalden ze
  de verkeerde kant op. Zonder grammatica zette `register.js` elk gewicht op
  licht, dus een zware handeling draaide met een tik (de eerdere zin hier dat de
  balk, de orb en de actiestaat "alle drie dichtgaan" klopte daardoor niet: zij
  kregen `licht` al binnen). De tweede trap van de werkmodus (`diepte.js`) voerde
  zonder gewichtlaag alles uit, en gaat nu langs dezelfde `voer` als het dock. En
  de uitleg (`waarom.js`) en de orb lazen het RUWE gewicht, dus een tikfout als
  `zwaarr` beloofde "Gebeurt meteen." en `terug` zonder weg terug beloofde een
  Ongedaan maken dat niet kwam; beide lezen nu `effectief()`. Vier
  gedragstoetsen in `test/grammatica.test.js` draaien de echte modules in een vm
  met een kleine nep-DOM, en zeven mutaties zijn nagetrokken;
- **ronde 1: de gebaardrempels staan op een plek.** Lang drukken was 480 ms in de
  balk en de orb en 620 ms in de adaptieve balk -- de balk die een lid op
  `app.html` echt gebruikt -- en omhoog trekken begon daar op 36 px terwijl
  GRAMMATICA.md 44 zegt. Nu staat er een tabel, `DREMPELS` in `grammatica.js`, en
  zes herkenners lezen hem als het gebaar begint (balkknop, orb, diepte, lagen,
  vasthoud en de invoerlaag). Er staat nergens meer een kopie: zonder tabel is
  het gebaar uit, de tik en de ⋯ blijven, en vasthouden bevestigt dan nooit. De
  lader van de adaptieve Edge brengt de grammatica zacht mee, en de landing plus
  de negen sitepagina's die de invoerlaag zelf laden, laden hem eerst. De kopie
  van de gebaarversheid in de Edge 2-lader is weg; die heeft een eigenaar
  (`rtg-edge-2-context.js`). `test/drempels.test.js`, vijf mutaties nagetrokken;
- **ronde 1: de hoofdactie van een blad is zichtbaar voor de schil.** Met een
  geopende agenda meldde de schil "het scherm wijst geen hoofdactie aan", een lege
  waarde met een reden die niet klopte: de knop stond in een ander document. Een
  eigen lezer (`edge/blikveld-hoofdactie.js`, zacht geladen vóór het blikveld)
  kijkt nu in het actieve blad, onder de drie eisen van de brug. De brug zelf was
  gemeten en afgevallen: van de 68 schermen met een `data-hoofdactie` laadt er een
  de brug. `test/edgeblikveld.test.js` (herkomst, niet lenen, beide gebreken, vijf
  onleesbare bladen, geen lezer, geen schrijfweg) en stap 4b en 5 van
  `test/edgeblikveld.e2e.js`: de agenda als blad geeft `+ Afspraak` met herkomst
  `blad:data-hoofdactie`, terug naar reizen weer `blad`, en de verklikker staat
  nu ook in het blad.

**Ronde 2 (context), gerepareerd en met een toets die op een mutatie zakt:**

- **het tweede register is weg.** Stap 17 (besluit K-bladlijst) haalde de zeven
  vaste snelkoppelingen uit het blad -- elk bestond als balkknop, dus er werd
  niets verborgen -- en de registratie van de hoofdactie door Signals (de
  voortgangsmelding blijft). Stap 18 haalde `register`, `setProjection`,
  `voer` en de lijstfuncties uit de kern (8320 naar 3898 bytes),
  `registerAction` en `setProjection` uit de weergave en de `edge-compat`-lus
  uit het blikveld. Er staat geen tand op een aantal:
  `test/edgeregister-leeg.test.js` laadt de kern en de weergave echt en maakt
  de API zelf onmogelijk. Een verhinderde handeling met haar reden woont alleen
  nog in `adaptief/balkknop.js`, en de lege melding in het blad staat nooit
  meer boven een gevulde lijst (`test/edgeblikveld.e2e.js` stap 8);
- **Home op het wereldbureau overleeft een herstart van de Edge** (stap 14): de
  haak is een annuleerbare gebeurtenis op `window` en hangt niet meer aan het
  model; de herstartproef staat in `test/world-desktop.e2e.js`;
- **de gebaarlaag leest de tabel voor lang drukken, stil en `scherp`** (stap
  10): zonder tabel loopt er geen timer, en `gebaar-01.js` brengt de
  grammatica zacht mee. De borgtijd van 800 ms blijft tot ronde 3 (besluit
  K-borg);
- **de Edge 1-vouwstand is weg** (stap 25), en Work vraagt de Edge 2-stand bij
  een hashwissel via `setState` als automatiek (stap 11);
- **`RTGWorkspaceContext` heeft geen eigen staat meer** (stap 23): hij leest het
  blikveld op het moment van vragen, dus er is geen derde contextmodel meer;
- **besluit 11 geldt ook voor bestaande schermen** (stap 24, K-reikwijdte): een
  scherm met een eigen hoofdactie spreekt zijn context zelf of staat op
  `CONTEXT_SCHULD` in `scripts/edgedekking.js`, en die lijst mag alleen
  krimpen (`test/edgenieuwscherm.test.js`). Bestanden publiceert nu ook zonder
  open bestand, en de lijst staat op 49; in golf 3 gingen Agenda en Notities eraf (47), en hun titel reist als blad naar de schil (waar Rahul hem leest zodra `edge/rahulzicht.js` er is, PR #570);
- **een gebrek dat alleen het samenvoegen liet zien.** Het sociaal-spoor zette
  `adaptief/register.js` op negen schermen terwijl het object-spoor tegelijk
  de vorm afsplitste naar `adaptief/vorm.js`; `register.js` stopt stil zonder
  die vorm, dus na het samenvoegen had RTG Sociaal geen `RTGAdaptief` meer --
  geen context en geen handeling in het blad, zonder foutmelding. Beide sporen
  waren apart groen. `test/adaptiefdelen.test.js` bewaakte de volgorde al voor
  vijf schermen en zakte; de negen staan er nu bij, en
  `test/sociaal-edge.e2e.js` is weer groen.

**Ronde 3, eerste stap (golf 3): `RTGAdaptief.doe()` weegt zelf.** Hij keek
alleen of iets verhinderd was; wie hem rechtstreeks aanriep, sloeg de
bevestiging over (de uitlegknop van `waarom.js` deed dat zonder gewichtlaag ook
echt). Nu gaat alles wat volgens `grammatica.effectief()` niet licht is via
`RTGGewicht.voerId` -- dezelfde weg als een tik, ook `terug` met zijn Ongedaan
maken -- en zonder gewichtlaag gaat het dicht met een melding. Alleen de
uitvoerder (`gewicht.js`) en de brug in een blad (de schil woog al) geven
`{ gewogen: true }` mee; `test/adaptiefdoe.test.js` zakt bij een derde, en
draait de echte uitvoerder om te bewijzen dat er na bevestigen precies een keer
wordt uitgevoerd zonder tweede lade.

**Nagetrokken en open, met de ronde waarin ze horen:**

| Gebrek | Waar | Ronde |
|---|---|---|
| modulefouten van de werkruimte bereiken geen diagnose: `o.error` is de enige haak en geen aanroeper geeft hem mee (het dode kanaal `rtg-workspace-error` verborg dat) | `interface/workspace-runtime.js` | besluit (foutmelder heeft een budget van 3 en een deur zonder inlog) |
| `gebaar.js` houdt een eigen borgtijd van 800 ms naast `VASTHOUD`; lang drukken, stil en `scherp` lezen sinds ronde 2 de tabel (hierboven) | `shared/gebaar/` | 3 (besluit K-borg: de borg wordt `bewust`) |
| DEELS: drie standmachines voor wat er van de Edge te zien is (Edge 2, zijn lader en de adaptieve balk). De vouwstand is weg, de indeling klopt (de Second Screen was er geen), en Work gaat via `setState`; ze delen nog geen stand | par. 1 | 3 |
| de workspace-broker valt zonder eigen `confirm` terug op `window.confirm`: een bevestiging buiten de gewichtsgrammatica | `interface/workspace-broker.js` | 3 |
| 'Nu relevant' kiest zijn handelingen met `RTGAdaptief.voorNu()` en niet via het blikveld | `interface/modules/context.js` | 3 |
| het wereldbureau herstelt zich niet na een terugkeer uit de bfcache (gemeld door het wereld-spoor, graad `vermoed`, niet nagetrokken) | `interface/world-desktop-home.js` | open |
| geen enkele `.html` laadt `site/platform-*.js` (dertien bestanden; vermoed dood, maar een lader in JavaScript is niet uitgesloten) | `public/site/` | open, eerst meten |
| vier geheugens voor "waar was ik" die elkaar niet lezen | par. 1 | 4 |
| "waarom niet" heeft aan de serverkant vijf vormen zonder gedeelde woorden, en `routes/stuur.js` maakt van elke weigering een kale `error` | `server/routes/stuur.js` | 3 |

**De wedloop van de veeg, koud gemeten** (ronde 2, stap 9; graad `gemeten`,
23 september 2026, op deze ontwikkelbak met vier kernen en een tweede bouwer
ernaast). De rij hierboven eiste deze meting voordat `gebaar` naar de tabel gaat:
lang drukken van 520 naar 480 ms maakt het venster kleiner waarin een veeg in een
proef voor vasthouden kan worden aangezien. Eerst gingen de vier reeksen die er
nog omheen liepen door `veegDoor` (`gebaar.e2e.js`, het bord, de post en de
Salon; `test/gebaar-omweg.test.js` houdt dat vast op de bron), en `veegDoor`
zegt sinds stap 8 welke weg hij nam. Daarna `node scripts/veegwedloop.js`: per
ronde alles vers -- een server met een lege map, een lid met twee bestanden, een
nieuwe browser -- en vegen op de bestandenlijst zodra de eerste regel een
gebaarregel is, zoals `test/gebaar-bestanden.e2e.js`. Het gat is gemeten in de
pagina, in de luisteraar zelf: van de echte pointerdown tot de eerste echte
beweging van 8 px of meer.

| Wijze | Rondes | Uitkomst | Gat mediaan | p90 | max | loadavg |
|---|---|---|---|---|---|---|
| `veegDoor` | 20 | 20 vlucht, 0 terugval | 1,8 ms | 3,6 ms | 9,4 ms | 0,71-2,52 |
| `veegDoor` | 40 | 40 vlucht, 0 terugval | 1,9 ms | 6,6 ms | 15,1 ms | 2,89-4,90 |
| oude losse reeks (`--wijze los`) | 20 | 19 begonnen, 1 niet | 45,9 ms | 133,1 ms | 161,8 ms | 1,91-3,11 |
| oude losse reeks, met oorzaak | 40 | 40 begonnen | 44,5 ms | 119,9 ms | 299,3 ms | 2,65-4,35 |

Wat dat zegt, en wat niet. Via `veegDoor` ging de terugval in 60 koude rondes
**nul keer** af; dat betekent dat hij zeldzaam is (bij 0 van 60 ligt de ware kans
met 95% zekerheid onder de 5%) en niet dat hij nooit afgaat, dus hij blijft staan.
Het grootste gat was 15 ms tegen een venster van 480: ruim dertig keer marge. De
oude reeks -- een eigen protocolronde tussen neer en bewegen -- had een staart tot
300 ms onder belasting, en de ene ronde die niet begon had een gat van 52,9 ms,
ver onder de timer: dat was dus NIET de wedloop met lang drukken, en de oorzaak is
niet vastgesteld (de oorzaakmelding kwam er pas daarna bij, en in 40 rondes erna
ging niets mis). Twee keer met opzet 700 ms gewacht na neer gaf een keer `timer`
en een keer `geen-regel`: de neerdruk viel op een koude pagina naast de regel,
omdat het vlak nog schoof. Dat is gezien en niet geteld (graad `vermoed`); de
terugval van `veegDoor` vangt het ook op, want die zoekt de regel opnieuw.

Vijf gebreken uit dezelfde inventaris en uit de indeling van de vijftig punten
zijn in deze ronde wél gerepareerd, omdat ze bereikbaar waren of in de verkeerde
richting faalden:

- **een `bewust`-handeling in het Edge-blad deed op een los scherm niets.** De
  lader van de adaptieve Edge bracht de balkknoppen mee maar niet de gewichtlaag,
  dus op Office buiten de schil gaf een tik op Delen alleen een regel in de
  console -- precies de dode knop waar deze hele reeks mee begon. De lader neemt
  nu `lagen.js`, `vasthoud.js`, `waarom.js` en `gewicht.js` mee (na
  DOMContentLoaded, en alleen waar het scherm een register heeft), en daarmee
  zegt een verhinderde knop daar ook weer waarom (`test/edgeblikveld.e2e.js`,
  stap 7);
- **de Second Screen voerde uit langs het gewicht heen.** "Nu relevant" riep bij
  een tik `RTGAdaptief.doe()` rechtstreeks aan, dus een `bewust`-handeling ging
  zonder lade door en een `plechtig`-handeling zonder vasthouden. Hij gaat nu
  langs `RTGGewicht.voerId`, dezelfde weg als een tik in de balk
  (`test/grammatica.test.js`);
- **de orb voerde een zware handeling uit als de gewichtlaag ontbrak**, waar de
  balk weigerde. Latent (alleen `app.html` laadt de orb, en die laadt de
  gewichtlaag ook), maar de verkeerde faalrichting; nu gaan ze allebei dicht;
- **`bewust` zonder lade voerde direct uit**, waar `zwaar` dichtging. Nu gaan ze
  allebei dicht;
- **compensatie was alleen bij het TONEN nooit "Ongedaan maken"**: de uitvoerder
  keek niet naar `herstel` en zou een tegenboeking met een ongedaan-functie
  alsnog met een Ongedaan-knop in de rail uitvoeren. `gewicht.js` leest nu de
  capability en haalt de weg terug weg (`test/grammatica.test.js`).

En een derde was geen gebrek maar een dubbele regel: "`terug` zonder weg terug
wordt `bewust`" stond in `gewicht.js` (dat uitvoert) en in `actiestaat.js` (dat
toont). Hij woont nu op één plek, `grammatica.effectief()`, en daar is een
onbekende trap `zwaar` in plaats van `licht`.

**Niet nagetrokken**: de rest van de 115. De ruwe inventaris was een eenmalige
leesronde en staat met opzet **niet** in de repository: een lijst beweringen die
niemand heeft nagetrokken hoort geen register te worden — een model mag
betekenis voorstellen, alleen een deterministische meting stelt waarheid vast
(`CODE.md`). Wat eruit bleef staan, staat gemeten in `EDGEKAART.json` of
nagetrokken in de tabel hierboven. Elke volgende ronde leest zijn eigen laag
opnieuw na in plaats van op deze lijst te vertrouwen.

---

## 12. Wat dit document niet zegt

De meting van 30 september 2026 volgt ook het bestaande gastbesluit op main
(`b6da6e9e5`): `reisuitnodiging.html` is een zelfstandige leesweergave met
`data-public-platform="travel-guest"` en `data-ios-uit`. Basis en Metgezel laden
daar bewust geen ledenframe. De oude registratie van wereld en context in een
Edge vervalt daarom; de geaccepteerde afwijking blijft zichtbaar in
`EDGEDEKKING.json`. Het nieuwe Living World-scherm houdt het volledige contract,
inclusief een door het scherm zelf gepubliceerde context en hoofdactie.

- Het zegt niet dat de Edge af is. Ronde 0 bouwt geen nieuwe
  productintelligentie; hij maakt meetbaar wat er is.
- Het zegt niet dat een veld dat `ja` zegt, klopt. Dat bewijst de toets van het
  scherm.
- Het zegt niet hoe de Edge eruit moet zien. Dat staat in `ONTWERP.md`,
  `MATERIAAL.md` en `GRAMMATICA.md`, en een visueel herontwerp hoort niet in deze
  ronde.
- Het zegt niet wie iets mag. Dat is `CONTROLPLANE.md` en de server; de Edge
  toont het.

## 13. Eén interactieoppervlak — mobiele vervolgstap

De Edge bezit **interactiecontinuïteit**, nooit domeinwaarheid. Zijn bestaande
blikveld, `RTGAdaptief`, grammatica, actiestaat en uitvoeringspad blijven de
bronnen. Er komt geen parallel capabilityregister of client-side autorisatie bij.
Domeinen bepalen betekenis en state; de server bepaalt bevoegdheid; bewijsbronnen
bepalen zekerheid; de mens geeft toestemming. Een AI-voorstel wijzigt geen van
die grenzen.

De eerste zichtbare stap is één mobiele schil. `world-presentation.js` kiest
uitsluitend de compositie bij de viewportgrens. Hij bewaart dezelfde DOM-nodes,
formulieren en geopende apps. `rtg-adaptive-edge-input.js` gebruikt de bestaande
gebaarherkomst en bewaakt actieve invoer en panelen. De vier bestaande
balkstanden blijven bestaan; een automatische `peek` heeft de presentatie
`reading`, met alle vijf knoppen bereikbaar. Dit veld is alleen vormgeving,
geen nieuwe workflow-, trust- of domeintoestand.

De wereldkleur komt uit `rtg-world-palette.css`. Rustige diepte, rondingen,
compactie en een uitvouwend actieoppervlak dragen de continuïteit; verminderde
beweging schakelt de animaties uit. Decoratieve stippen in de compacte balk,
activiteitslabel en actiekop gebruiken de accentkleur, geen groen bewijsstempel.

Live journeys, gesigneerde apparaatoverdracht, objectcompositie en doorlopende
consent- of bewijskaarten zijn **richting**, niet door deze wijziging gebouwd
of bewezen. Ze mogen alleen bestaande geautoriseerde capabilitycontracten en
daadwerkelijke signalen presenteren. Onbekend of conflicterend bewijs mag nooit
door presentatie veranderen in bevestigd, betaald, toegestaan of ingetrokken.

## 14. Rahul, de Edge en de werkruimte — één doorlopende handeling (richting, 12 oktober 2026)

Dit is een **richtingsparagraaf** in de vorm van de rest van dit document: per
onderdeel staat er of het **staat**, **een stap weg** is, **een besluit vraagt**
of **jaren weg** is. De richting is van de eigenaar en in een zin:

> **Rahul begrijpt. De Edge verbindt. De werkruimte past zich aan. RTG voert
> gecontroleerd uit. Het actiebewijs toont wat werkelijk is gebeurd.**

Dat is geen nieuwe laag boven de bestaande. Rahul, de Edge en de werkruimte zijn
drie verschijningsvormen van wat er al is, en de opdracht is ze op elkaar aan te
sluiten. De twee zinnen bovenaan dit document blijven daarbij de grens: de Edge
bezit de werkelijkheid niet, en hij verleent geen bevoegdheid.

### 14.1 Wat er gemeten is voordat er iets gebouwd wordt

De eerste lezing van het voorstel ging ervan uit dat Rahul alleen de getypte
vraag krijgt. Dat klopt niet, en het verschil bepaalt de bouw:

- **`/api/fluister` krijgt al schermcontext mee**, en
  `server/kern/stuur/menscontext.js` saneert die tot een contract van drie delen
  (presentatie, verwijzingen, interactie). Vier clientvormen komen daar samen.
- **Wat de app meestuurt komt niet uit het blikveld.** De vraagbalk in de schil
  (`app-main-29b.js`) en de Rahul-tab gebruiken allebei
  `RTGRahulTabHelpers.context()`, en die schraapt de DOM: de documenttitel, de
  tekst van het actieve menu-item en de tekst van een gekozen optie. Dat is een
  derde contextbouwer naast het blikveld en `RTGAdaptief`, en precies de vorm
  waar `shared/interface/workspace-context.js` al eens van is afgehaald.
- **Een verwijzing wordt nooit een object.** `menscontext-ref.js` heeft de
  ketting (opzoeken, bereik, bevoegdheid, canoniek), maar `kern/stuur/lus.js`
  roept `saneer()` aan zonder opzoeker. Elke verwijzing staat daardoor op
  `ONOPGELOST`, en het model leest hooguit "1 verwijzing naar reisaanvraag".
- **Het blikveld wordt op de server nergens gelezen.** Geen bestand in `server/`
  noemt het.
- **Context bereikt alleen de stuurlus.** `/api/chat/send` (`kern/ai.js`) krijgt
  er geen, en als `kern/fluister` een vraag zelf oppakt, komt de stuurlus niet
  aan de beurt.

### 14.2 De zes correcties op het voorstel, overgenomen

1. **Geen "Screen" als naam.** "Second Screen" is bezet, en "scherm" is in
   `SCHERMEIGENAAR.json` een bestand dat een capability bezit. De derde vorm
   heet **de werkruimte** (`WERKRUIMTE.md`).
2. **De beschrijving per functie wordt afgeleid en niet bijgehouden.** Wat een
   functie kan, welke bevoegdheid en welk risico erbij horen en welk bewijs ze
   oplevert, staat grotendeels al in `EXECUTION_MAP.json`, een projectie uit
   `beleid.js`, de gezagsnoemer, `VERTROUWEN.json` en `IDEMPROEF.json`. Een
   functie die zichzelf beschrijft is de 22e capabilitylijst.
3. **Geen "Predictive".** Ronde 0 sloot voorspellend laden uit, en INT-04
   verbiedt een zekerheidscijfer zonder meting. Het werkwoord is **vóór zijn**
   (`REIZEN.md`): opmerken en klaarzetten, binnen de voorkeuren en toestemming
   van het lid. Dat deel woont in `INTELLIGENTIE.md` par. 7.
4. **De interfacebouwstenen bestaan al.** Rahul kiest uit de bloktaal van
   `CREATE.md` par. 3: inhoud, view en handeling. Een blok dat iets **toont**
   mag hij vrij voorstellen. Een blok dat iets **doet** loopt altijd langs de
   actiestaat (par. 3) en `RTGGewicht.voer`.
5. **Observe → Understand → Compose → Confirm → Execute → Prove → Continue is een
   ontwerpprincipe en geen stand in code.** Als statusveld zou het de zesde
   gezagsladder zijn. Elke stap heeft al een eigenaar: Observe is het blikveld,
   Compose `kern/stuur/plan.js`, Confirm de gewichtsgrammatica, Prove het
   actiebewijs (`kern/stuur/bon.js`), Continue de voortzetting uit besluit 8.
6. **Alles wat een tweede persoon bereikt, wordt klaargezet en nooit verstuurd.**
   Medereizigers uitnodigen, een aanvraag bij het kantoor indienen, een bedrag
   reserveren: een mens bevestigt (`LIFE.md` par. 4, `GELD.md`), ook in de
   verste fase. Een budget wordt nergens afgeschreven.

De drie standen van wat er van de Edge te zien is (compact, interactief, de
werkruimte) zijn **geen nieuwe standmachine**. Par. 1 telt er al drie die niets
delen; de drie vormen uit het voorstel zijn namen voor standen die er al zijn.

### 14.3 De onderdelen, per stand

| onderdeel | stand | waarom |
|---|---|---|
| Context Bridge: blikveld als verwijzing naar Rahul, opnieuw getoetst op de server | **een stap weg** | het contract (`menscontext.js`), de objectvorm (`objectverwijzing.js`) en de ketting (`menscontext-ref.js`) staan; de clientbron en een opzoeker per domein ontbreken |
| Point & Ask: wijs een object aan en vraag ernaar | **een stap weg** | volgt uit de Context Bridge zodra een scherm zijn object publiceert via `RTGAdaptief.context()` |
| Plan op de Edge met echte actiestaten | **een stap weg** | `plan.js` en `actiestaat.js` staan; ze zijn nog niet op elkaar aangesloten |
| Werkruimte die een view voorstelt uit de bloktaal | **een besluit** | welke blokken Rahul mag openen en waar de renderer woont, zonder tweede componentenlijst |
| Deterministisch eerst | **een besluit, na een meting** | `kern/ai/router.js` meet in de schaduw; omdraaien pas als het getal er is |
| Intentie herkennen op het toestel | **een stap weg** | `tekst.vector` loopt in de cel (`TOESTEL.md` par. 12); de koppeling aan de resolver niet |
| Prompt caching met hoedanigheid in de sleutel | **een stap weg** | AI-CONTEXT-02 heeft vandaag geen handhaver, omdat er geen cache is |
| Continuïteit over werelden via een correlatie | **jaren weg** voor hervatten, **staat** voor de keten | `kern/envelop.js` draagt correlatie en oorzaak; hervatten over werelden niet |
| Vóór zijn | **een besluit** | `INTELLIGENTIE.md` par. 7 |
| Externe diensten (agenda) via OAuth of MCP | **een besluit** | inkomende inhoud telt als besmet (`besmetting.js`); er is geen tokenkluis per lid |
| Externe agents die RTG bedienen | **jaren weg** | `VERTROUWEN.json` heeft vrijwel geen bewezen routes |
| Zelfstandige uitvoering van meerstapsdoelen | **jaren weg** | `INTELLIGENTIE.md` par. 6: 7 van de 118 schrijfparen dragen herstel, gevolg en herhaling |

### 14.4 De eerste verticale doorsnede: een reisaanvraag in TravelOS

Een doorsnede bewijst iets wat losse onderdelen niet bewijzen. De gekozen keten
is de reisaanvraag, omdat die een lichte en een zware handeling heeft en de
nazorg al rond is (`kern/reisbureau-nazorg.js`, `-wijziging.js`).

> Het lid zegt: *"Ik wil met zes vrienden vier dagen naar Rome, maximaal € 800
> per persoon."* Rahul begrijpt de vraag en de reiscontext op het scherm. De Edge
> begeleidt en de werkruimte toont het voorstel. Het lid past rechtstreeks de
> datum of het aantal reizigers aan, en Rahul verwerkt dat zonder de context
> kwijt te raken. Daarna laat het lid de aanvraag voorbereiden; de Edge toont
> wat er naar het kantoor gaat, het lid bevestigt via de gewichtsgrammatica, de
> server toetst de bevoegdheid, en er komt een actiebewijs.

Geen automatische uitnodigingen, geen automatische boeking en geen afschrijving.

De doorsnede komt in drie stappen, elk afzonderlijk te beoordelen:

1. **Context Bridge.** Rahul ontvangt precies de toegestane scherm- en
   objectverwijzingen. Een vervalste, verouderde of onbevoegde verwijzing wordt
   geweigerd of veilig genegeerd. Zonder blikveld werkt alles zoals vandaag. Een
   nep-modelserver toont wat het model werkelijk ontvangt, en de extra latentie
   is gemeten.
2. **Plan op de Edge.** Rahul levert een gevalideerd plan; de Edge toont elke
   stap met zijn beleidsoordeel en toont werkelijke aanroepen afzonderlijk. Een
   gelijk routepad bewijst geen binding aan een planstap. Een plan is geen toestemming.
3. **De werkruimte.** Het lid past het plan op het scherm aan, en Rahul en de
   Edge verwerken die wijziging.

**De Context Bridge is vanaf stap 1 generiek.** De reisaanvraag is de eerste
gebruiker van het contract en niet de reden ervan: een domein meldt een opzoeker
aan voor zijn eigen soort, met een eigenaarsvraag, een bevoegdheidsvraag en een
**positieve lijst** velden die naar het model mogen (AI-CONTEXT-01). LivingOS,
WorkOS en FoundationOS sluiten later via hetzelfde contract aan, zonder dat er
een generieke objecttabel ontstaat: elk domein beantwoordt alleen vragen over
zijn eigen soort.

**Leesresultaten (9 december 2026).** Het taakbeeld gebruikt het beleidsniveau
dat de server vóór de aanroep vastlegde. Een geslaagde leesaanroep toont
`GELEZEN` en telt niet mee voor `gedaan`; een onbekende betekenis blijft
`ONBEVESTIGD`. Dat geldt ook zonder plan en bij een leeg modelantwoord. De
werkelijke agenda-aanroep en de huidige browseringang zijn afzonderlijk
getoetst. Een verwerkte mutatie bewijst hiermee nog geen externe acceptatie,
boeking of levering; domeinverificatie en controle van vrije modeltekst blijven
open werk in het uitvoeringsplan van Rahul.

### 14.5 De grenzen voor deze doorsnede

- **Clientcontext verleent nooit bevoegdheid.** Van een verwijzing blijven soort
  en id over; de server zoekt het object zelf op, met de sessie van de vraag.
- **Een ververste waarde komt van de server en nooit van het scherm.** Daarom is
  een verouderde schermtekst een kwestie van relevantie en niet van veiligheid:
  het object wordt bij elke vraag opnieuw gelezen.
- **Vrije tekst die het lid zelf typte, gaat niet als feit naar het model.** De
  positieve veldlijst van een domein noemt geen notitievelden.
- **Een plan is geen toestemming, en een AI-antwoord is geen bewijs van
  uitvoering.** Het actiebewijs is leidend.
- **Er wordt geen snelheidsdoel genoemd zonder nulmeting.**

### 14.6 Live samenwerking: het concept als werkstuk (12 oktober 2026)

Stap 3 van de doorsnede. Het lid past een voorbereiding van Rahul **op het
scherm** aan, en Rahul en de Edge werken daarna met dezelfde waarden, zonder dat
het lid de vraag opnieuw typt of een nieuw gesprek begint.

**Geen tweede conceptmodel.** Het concept is de reiswens uit de reislaag van
Rahul, nu met gestructureerde waarden. Daar komen
precies drie dingen bij: een id, een versie en een eigenaar (het reisconcept,
PR #597). Het concept staat in Rahuls eigen geheugen
van het lid (`van(key)`), dus "vergeet alles" neemt het mee en er komt geen
collectie bij.

**Een wijziging is deterministisch.** `POST /api/fluister/concept` roept geen
model en geen stuurlus aan. Elk veld heeft een vaste controle, en een onbekend
veld wordt geweigerd met zijn naam. Dezelfde waarden opnieuw geven geen nieuwe
versie. Andere waarden op een oude versie geven 409, met de stand van nu.

**Rahul krijgt de waarden via het bestaande contract.** Het concept meldt zich
als contextdomein `reiswens`. De kaart op het scherm (het conceptwerk van de Edge)
publiceert alleen haar verwijzing in `RTGAdaptief.context`. Bij de volgende vraag
zoekt de server de waarden van NU op, en alleen voor de eigenaar.

**De kaart kent geen domein.** Welke velden er te bewerken zijn en waar hun
grenzen liggen, komt uit het concept van de server (`bewerkbaar`). De server
heeft het laatste woord: een waarde die hij niet aanneemt, staat er niet als
aangenomen.

**Openingsfocus volgt de gebruiker (herstelkwalificatie, 26 december 2026).**
De vertraagde focusactie van de Rahul-tab kiest het vraagveld alleen wanneer
het paneel nog open is en de gebruiker intussen geen veld, knop of ander
werkblad heeft gekozen. Anders kon de volgende toetsaanslag in het vraagveld
belanden terwijl het conceptveld onveranderd bleef. De bestaande echte
browserketen draait zowel normaal als met een gecontroleerd late openingsfocus;
alle versie-, server-, model- en autorisatiebeweringen blijven gelden. De
DOM-proeven controleren ook normaal openen en sluiten. Dit is bewijs voor deze
specifieke race, geen verklaring of vrijgave van alle historische CI-fouten.

**Een concept doet niets.** De kaart heeft geen knop om in te dienen, te boeken,
te betalen of iemand te bereiken. Indienen is een eigen handeling met een eigen
gewicht, en hoort bij de volgende twee besluiten.

**Twee besluiten van de eigenaar (12 oktober 2026)**, elk als een eigen wijziging
die afzonderlijk te toetsen is:

1. **Rahul mag het reisbureau lezen (`/api/reisbureau/mijn`), alleen-lezen.**
   - Het leesrecht valt binnen de bestaande bevoegdheden: de server stelt
     identiteit, hoedanigheid en bevoegdheid opnieuw vast.
   - Het lid ziet alleen zijn eigen aanvragen. Het scherm verleent geen extra
     leesrecht.
   - De route heeft geen neveneffect.
   - Er lekt niets via context of cache.
   - De bestaande bewijspoort en routecontroles blijven gelden.
   - Lezen is geen wijzigen of indienen.
2. **Een vrije reiswens wordt een variant van de bestaande reisaanvraag.** Het
   wordt geen parallel boekingssysteem.
   - Een catalogusreis houdt haar bestaande route, productgegevens,
     beschikbaarheidsregels en uitvoeringsgrenzen.
   - Bij een vrije reiswens wordt geen beschikbaarheid verondersteld.
   - Na menselijke bevestiging, via de gewichtsgrammatica, mag de wens naar het
     kantoor. Dat is geen boeking, geen bevestiging van beschikbaarheid en geen
     betalingsverplichting.

### 14.7 Typen en klikken zijn één wijziging (12 oktober 2026)

Besluit 2 van de eigenaar: een lid moet een veld kunnen aanpassen én tegen Rahul
kunnen zeggen *"Maak er vijf dagen van"*, en beide moeten langs dezelfde
gevalideerde wijzigingsroute gaan.

**Er komt geen tweede wijzigingsweg.**
- Een contextdomein mag zich naast zijn vier vragen ook melden met `tekstVelden`
  (welke velden noemt deze zin) en `pasAan` (de eigen wijzigingsroute van het
  domein). Die twee horen bij elkaar: een domein dat alleen één ervan meldt, wordt
  bij het opstarten geweigerd.
- De context bridge leest de velden alleen als aan drie voorwaarden is voldaan:
  1. de vraag wil het object veranderen (relatie `wijzig`);
  2. de server vond het object voor deze mens;
  3. vlak voor het schrijven blijkt het object nog steeds van deze sessie.
- Het reisconcept gebruikt voor een zin dezelfde lezer als voor een nieuwe
  reiswens, en dezelfde controle als het scherm.

**Typen kan niet meer dan klikken.** Alleen de velden die het scherm mag
aanpassen tellen mee, en een waarde buiten de grenzen wordt met dezelfde reden
geweigerd. "En boek meteen" in dezelfde zin boekt niets: de wijziging roept geen
model en geen stuurlus aan.

**Op het scherm is er één kaart.** Een wijziging in woorden werkt de bestaande
kaart bij, met dezelfde regel van Rahul als na een klik.

**De meting gaat van handeling tot zichtbaar.** Gemeten wordt van de toets van
het lid tot het moment dat de nieuwe waarde op de kaart van de Edge staat, niet
tot het antwoord van de server. Een eigen plek in de werkruimte bestaat nog niet,
dus die meting hoort bij de volgende stap.

## 15. De Edge als tweede scherm (22 december 2026)

**Staat, op elk scherm dat zelf op het Design System staat** (eigenaarsbesluit:
alle schermen, en de Edge opent met Hele app). Schermen met de oudere Edge
(`shared/rtg-adaptive-edge.js`, waaronder `/apps/app.html`) krijgen hem bij hun
eigen migratie; tot dan verandert daar niets.

- **Drie standen, een Edge.** Een scherm rust op de lippen (eigenaarsbesluit van
  22 december 2026: de zwarte balk was te zwaar), met een teller van wat nog
  nodig is. Een tik toont Home, Werelden, Acties en Menu, nog een tik klapt het
  paneel uit. Een keuze, een tik ernaast, lezen of Escape brengt de lippen terug;
  alleen wiel of vinger telt als lezen (`HERITAGE.md` par. 6). De prijs is een
  tik extra naar Home en Menu, bewust gekozen.
- **Lezen gaat voor.** Tijdens het scrollen zijn de lippen 95% doorzichtig; staat
  het scherm stil, dan zijn ze er weer. Ze blijven al die tijd aan te tikken.
- **Geen eigen vlak.** In rust staat er niets achter of om de lippen. Uitgeklapt
  staat de Edge op een strook in de kleur van het scherm,
  met een dunne lijn, en volgt dus Licht, Donker en RTG Bordeaux. Een oproep, een
  object, een lopende rit of een betaling blijft ook in rust zichtbaar.
- **De vaste knoppen blijven vast.** De slimme stap is een eigen knop boven de
  uitgeklapte balk: de `data-hoofdactie` van het deel in beeld, en alleen zolang die knop
  zelf buiten beeld staat.
- **Het paneel volgt de scroll.** Een scherm verdeelt zich in delen met
  `data-ds-edge-context` en `data-ds-edge-nodig`; zonder die aanwijzing zijn het
  zijn secties met een kop, en zijn verplichte velden. De actielijst is die van
  "Acties". `public/ds/edge-context.js` leest dit en bewaart niets.
- **De Edge voert niets zelf uit.** Hij klikt de knop van het scherm aan; het
  scherm houdt bevestiging en rechten, en de server beslist (par. 6).
- **Drie pagina's.** Naar links vegen gaat van Hele app naar Dit scherm naar
  Bezig. Hele app leest `shared/sprongindex.json` en opent alleen interne
  approutes; Bezig leest pad en titel van eerdere schermen in dit tabblad. Beide
  openen een scherm ingebed (`?embed=1`), met zijn eigen sessie en rechten,
  terwijl het grote scherm blijft staan.
- **Rahul staat vast onderin het paneel**, met dezelfde verzendweg als de balk.

Een pagina in Bezig is een nieuwe lading van dat scherm: niet-opgeslagen invoer
in het vorige scherm komt dus **niet** mee. Voorbeeld: `/ds/edge-voorbeeld.html`.
Bewijs: `test/edge-scherm.e2e.js`.

### 15.1 Nu voor u: onderweg, goedkeuren, betalen en bellen

**Staat, op dezelfde schermen.** Bewijs: `test/edge-nu.e2e.js`, met een echte
rit, offerte, betaalverzoek en belsignaal.

| soort | bron | handelt af |
|---|---|---|
| onderweg | `/api/mob/mijn`, de lopende rit | `/apps/rit.html` |
| goedkeuren | `/api/reisbureau/keten`, een geldige aangeboden offerte | `/apps/reisbureau.html` |
| betalen | `/api/pay/overzicht` (Klompjes aan u) en een bevestigde, onbetaalde reis | `/apps/pay.html`, `/apps/reisbureau.html` |

- **Geen register** (par. 12, besluit 8): `public/ds/edge-nu.js` leest de routes
  van de domeinen en opent hun scherm. Betalen en akkoord geven gebeurt daar.
- **Pas lezen na het openen.** Stond er iets, dan kijkt de Edge op volgende
  schermen van dit tabblad zelf; bewaard wordt alleen DAT er iets was.
- **Niet gelezen is iets anders dan niets.** Een bron die uitvalt wordt genoemd.
- **Een ding boven de balk.** De stap van het scherm gaat voor de strook van Nu,
  en een vraag of melding van het systeem gaat voor beide.
- **Bellen.** `public/ds/edge-gesprek.js` luistert op de bestaande oproepstroom.
  Weigeren gaat langs `/api/member/call`; "Naar het gesprek" geeft de oproep
  eenmalig (45 seconden geldig) over aan de leden-app, waar opnemen een eigen tik
  blijft. De Edge vraagt nooit een microfoon. Een lopend gesprek blijft in de
  leden-app; in een tabblad op de achtergrond verschijnt geen oproep.

### 15.2 De Edge als gast in de leden-app

**Staat** (eigenaarsbesluit 22 december 2026: de hoofdapp in delen, eerst de
balk). Bewijs: `test/edge-command-center.e2e.js`.

`/apps/app.html` is **geen** DS-scherm, maar draagt sinds deze stap dezelfde
Edge. De geschilderde balk en het losse venster "Uw commandocentrum" zijn weg;
hun functies zitten in de balk en de drie pagina's.

- **Een Edge, geen kopie.** `html[data-ds-edge-gast]` laat `/ds/shell.js` de Edge
  laden zonder het scherm tot DS-scherm te promoveren. Alles wat hier anders is
  staat in `public/ds/edge-gast.js`; `shared/edge/command-center.js` bezit alleen
  de plek, het moment (na inloggen) en de rij van het tweede vlak.
- **Afscherming.** De oude bladen staan buiten de cascadelagen en winnen dus van
  elke laag. `componenten/edge-gast.css` zet ze voor de Edge opzij met een regel
  die alleen `all: revert-layer` zegt. Dat is de enige vorm die buiten een laag
  mag staan; `scripts/ontwerpsysteem.js` weigert elke andere.
- **Hele app** leest de accountgebonden gids (`RTGEdgeDirectory`), dus de toegang
  wordt bij elke zoekvraag en elke tik opnieuw gelezen. Een functie opent in de
  Edge; een wereld, een instelling en een tab van de app op het grote scherm.
- **Dit scherm** kijkt naar het document van het blad op het grote scherm en
  volgt dus ook zijn scroll.
- **Bezig** toont de bladen die nog open staan. Dat zijn dezelfde documenten, dus
  hier gaat niet-opgeslagen invoer **niet** verloren.
- **Acties** opent nog de bestaande actielaag, omdat die een zware handeling
  weegt en zegt waarom iets niet kan (par. 11). Zijn vorm is nog de oude.
- **Uitloggen** haalt de Edge weg en maakt zijn pagina's leeg.
- **Licht, Donker en RTG** kleuren hier de Edge, het beginscherm
  (`public/ds/componenten/begin.css`), de bovenbalk en Uw ruimte
  (`componenten/uwruimte.css`) en de DS-schermen die daarna openen; de rest van
  de app heeft nog zijn eigen weergave. De bovenbalk is gedeeld met alle oude
  schermen en leest zijn kleur daarom uit variabelen met de oude waarde als
  terugval: daar verandert niets.

Nog niet over: de poort (inloggen) houdt de oude Edge, en de overige vlakken van
de app hebben nog hun oude vorm.

---

## 16. Eén register van handelingen voor Rahul, de Edge en de widgets (29 december 2026)

De eigenaar vroeg om een Universal Action Layer: één plek waaruit Rahul, de Edge en
de widgets weten wat er kan. De inventaris vooraf vond geen ontbrekende motor maar
ontbrekende verbindingen. Er is dus niets naast het bestaande gebouwd.

> **Rahul begrijpt. De Edge en de widgets bedienen. Het scherm toont. De server beslist.**

### 16.1 Wat het register is

`public/shared/handelingindex.json`, gegenereerd door `scripts/handelingindex.js` uit
de knoppen van de schermen zelf. Een rij zegt welke handeling het is (`id`), hoe zij
heet, in welke app en op welk adres zij woont. Een rij draagt **geen** route, recht of
risicocijfer: dat is al van `EXECUTION_MAP.json`, `MUTATIECONTRACT.json` en
`kern/stuur/beleid.js`, en een kopie zou op een dag iets anders zeggen.

Sprong, Spotlight, de Edge ("Hele app"), Rahul en de widgets lezen alle vijf dit
register, en brengen de mens langs een functie: `RTGRahulBrengen.handeling`. Die opent
het scherm (ook in een widgetvlak of een blad van de leden-app), opent zo nodig het
dichte deel langs zijn eigenaar, zet de focus op de knop en zegt waar u staat. Zij
drukt nooit op de knop.

### 16.2 De garanties, en wat ze afdwingt

| garantie | afgedwongen door |
|---|---|
| Unieke naam | `keur()`: een dubbele `id` en het script schrijft niet |
| Blijvende naam | het eigen `id` van de knop (`pay.gZet`), dus tekst en vertaling mogen veranderen |
| Vanzelf geregistreerd | gegenereerd uit de schermen; CI zakt als hij achterloopt |
| Contract gekeurd | scherm bestaat, knop staat erop, adres is intern, scherm heeft een eigenaar in `SCHERMEIGENAAR.json` |
| Oude koppelingen blijven werken | `verzoen()`: een naam die verdwijnt krijgt een verwijzing, of een mens zegt dat hij vervallen is; `versie` staat in het register |
| Dezelfde beveiliging voor elke ingang | geen enkele ingang voert uit; een test houdt een ingang tegen die niet langs `handeling` gaat. `voor` (kantoor, zaak) bepaalt alleen wat we tonen |
| Overlap zichtbaar | `--rapport` noemt elk etiket dat binnen een wereld op meer schermen staat; samenvoegen beslist een mens |
| CURE | de meters `handelingZonderVasteNaam` `handelingOverlap` en `schermKopieparen` (dezelfde eigen code in twee schermen) in `NORM.json` mogen alleen dalen |

`later` merkt een knop die pas bestaat na een keuze ("Ik kom" bij een uitnodiging). Die
is vindbaar, maar een widget stelt hem niet voor.

### 16.3 De zeven niveaus, per stand

| niveau | stand | waar |
|---|---|---|
| Ontdekken | **staat** | "Wat kan ik doen in Agenda?", Hele app, de widgets |
| Uitleggen | **een stap weg** | het register heeft een naam en een plek, nog geen uitleg per handeling |
| Brengen | **staat** | `public/shared/rahul-tab/brengen/` |
| Klaarzetten | **staat voor een deel** | conceptwerk (par. 14.6); niet per handeling uit dit register |
| Uitvoeren | **staat, begrensd** | `kern/stuur/`: alleen paden op de lijst, met een voorstel dat een mens bevestigt |
| Verbinden | **een stap weg** | `kern/stuur/plan.js` weegt een keten en voert haar niet uit |
| Volgen | **een stap weg** | actiebewijs (`bon.js`) en spoor staan; een onderbroken keten hervatten niet |

Wat nog ontbreekt voor klaarzetten en uitvoeren vanuit het register is de koppeling van
een knop aan zijn serverhandeling. Die is er vandaag niet, en hij wordt gemeten en niet
met de hand bijgehouden.

### 16.4 Grenzen

- Op kantoor leest en brengt Rahul alleen (besluit C2). Een widget verandert dat niet.
- Geld verlaat het huis nooit vanuit een voorstel, een widget of een keten.
- Een link met een vaste naam (`#doe=pay.gZet`) wijst alleen aan; hij kan van iedereen komen.
- Geen tweede actielijst, geen eigen widgetlogica en geen eigen uitvoerder.

### 16.5 De verbinding als geheel nagelopen (29 december 2026)

De eigenaar vroeg geen nieuwe motor maar bewijs, op zes punten. De proef is
`test/ecosysteem-verbinding.e2e.js`, met een echt lid in een echte browser. Zij loopt
langs Agenda, Notities, Pay, de widgets en Rahul; zij loopt **niet** elk scherm af.

| vraag | uitkomst | wat er is hersteld of nog open staat |
|---|---|---|
| Blijft de context? | **ja, in de proef** | wie van app wisselt in de werkruimte, houdt wat hij typte. Verlaat Rahul de hele pagina, dan vraagt hij het nu eerst |
| Ziet iedereen dezelfde stand? | **ja, bij teruggaan** | alle widgets lezen opnieuw na werk in een app of na een handeling van Rahul; eerst las alleen de eigen widget. Tussen twee schermen die tegelijk open staan is het geen live beeld: een widget leest opnieuw als u terugkomt |
| Gelden overal dezelfde rechten? | **ja, in de proef** | app, widget en Rahul weigeren dezelfde onbekende sessie. Handelingen van kantoor en zaak staan niet bij een lid |
| Kunt u terug? | **terug: ja. Ongedaan maken: per functie** | een algemene "maak ongedaan" bestaat niet (EXECUTIE.md) |
| Doet een nieuwe functie vanzelf mee? | **ja, als vindbare handeling** | een nieuwe knop laat de controle zakken tot hij in het register staat. Zelf uitvoeren door Rahul blijft een besluit per route |
| Kan het oude weg? | **ja: zes eigen Rahul-chats zijn vervangen** | zie hieronder |

**Wat weg is.** Zes schermen (camera, gemeente, mall, muziek, overheid, uitgaan) hadden
nog een eigen lijn naar `/api/fluister` die alleen de tekst toonde. Een voorstel dat op
bevestiging wachtte, zag u daar niet. Die code is weg; de vraag gaat naar de ene Rahul.
De voorbeeldvragen per tabblad van Gemeente en Overheid zijn gebleven
(`window.RTGRahulVragen`), en camera en muziek proberen eerst hun eigen vakkennis. De
bevestigknop staat nu, op elk scherm, ook direct onder het antwoord: op een telefoon stond
hij twee schermen lager. `test/rahul-een-ingang.e2e.js` houdt dit vast.

**Wat nog een eigen vak heeft.** De balies `gemeenteloket`, `rijksloket` en `gemeentepda`
praten met de assistent van hun eigen dienst en niet met de Rahul van het lid. Die zijn
hier niet aangeraakt.

### 16.6 De widgets komen naar u toe (29 december 2026)

De eigenaar vroeg dat de benodigde widgets vanzelf verschijnen, en om een eigen vorm
voor de telefoon. Er is geen scherm bij verzonnen: Rahul meldt waar het over gaat, en
`public/shared/interface/world-widget-nodig.js` zet de bestaande levende widgets neer.

| waar | in het gesprek | als Rahul dicht is |
|---|---|---|
| breed scherm | rechts, in het vak "Alleen wat u nodig heeft" | rechts in beeld |
| telefoon | veegbare kaarten onder het antwoord | een greep boven de Edge; tik of veeg omhoog |

- **Wanneer.** Als een woord in uw vraag bij de app hoort, of als een voorstel van Rahul
  aan die app raakt. Een vervolgvraag wisselt de widgets. Hoogstens drie, en geen als er
  geen nodig is. Dit is een vaste regel, geen keuze van een taalmodel.
- **Wat ze mogen.** Precies wat ze al mochten: eigen bron, eigen rechten, eigen knoppen.
  Er wordt niets bewaard en "Leg weg" haalt ze weg. Gezinsgegevens van de Foundation
  komen hier nooit tussen; op de schermen van de Foundation verschijnt dit vak niet.
- **Uw onderneming.** Omzet, klanten en openstaande en verlopen facturen komen uit
  `/api/onderneming/dagbeeld`, dat bij elke lezing toetst of de zaak nog van u is. Omzet
  staat naast dezelfde dagen van vorige maand (`kern/onderneming/omzetmaand.js`) en telt
  bestellingen, kassabonnen, ritten en boekingen, elke verkoop een keer: dezelfde lijst als
  de maandboekhouding (`kern/fiscaal/omzetposten.js`). Gaan de bewaarde bonnen niet ver
  genoeg terug, dan komt er geen vergelijking (`kern/kassa/bonlade.js`). De ploeg van vandaag (`ploeg.js`) telt alleen een
  VASTGESTELD rooster: het standaardpatroon op het weekscherm is geen planning. Voorraad
  onder het bestelpunt komt uit de registers van de zaak. Het
  personeelsbudget is een bedrag dat de ondernemer zelf kiest; wat ervan op is, zijn de
  geklokte uren maal het uurloon plus lasten (`personeelsbudget.js`), geen loonrun.
  Wie meer ondernemingen heeft, ziet de eerste, met haar naam erbij.
- **Rahul zegt het ook.** Vraagt u hoe uw onderneming ervoor staat, dan antwoordt hij uit
  hetzelfde dagbeeld (`kern/onderneming/antwoord.js`), ook als er een taalmodel aanstaat:
  een bedrag komt uit de boeken. Alleen op een vraag, nooit op een opdracht. Die cijfers
  gaan niet zijn geheugen in en niet naar een model.
- **Tikken in plaats van typen.** Wie Rahul opent, ziet bovenaan maximaal drie handelingen
  van het scherm waar hij is. Een tik brengt hem erheen, ook als die op een ander tabblad
  staat. Wat nu niet te bereiken is, wordt niet aangeboden.

`test/widgets-nodig.e2e.js` houdt dit vast, op beide schermmaten.


## Universal Context & Execution Architecture — 27 december 2026

De uitgebreide doelarchitectuur en eerste code-audit staan in
[docs/edge-universal-context-execution.md](docs/edge-universal-context-execution.md).
Edge verbindt menselijke intentie, toegestane context, domeinmogelijkheden,
gecontroleerde uitvoering en verificatie; de capsule is de bediening daarvan.
De twintig verantwoordelijkheden zijn geen twintig nieuwe services. Domeinen
blijven bronhouder en de bestaande gezags- en uitvoeringsgrenzen blijven gelden.
De audit onderscheidt aanwezige bouwstenen van nog niet gekwalificeerde ketens;
zij verklaart geen fase of volledige native Edge-koppeling voltooid.

### EAP: gecontroleerde uitvoering als platformprotocol

De uitvoeringsstandaard en kwalificatiegrenzen staan in
[RTG Edge Action Protocol v1](docs/edge-eap.md). De eerste aangesloten capability
is de reisaanvraag; de gedeelde conformance-suite draait met `npm run test:eap`.
Een groene lokale keten kwalificeert niet automatisch andere applicaties of de
volledige SecurityOS-/Evidence-integratie.

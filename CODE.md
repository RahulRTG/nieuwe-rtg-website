# RTG Code Intelligence Plane

*Kan RTG zijn eigen software begrijpen — en waar houdt dat op?*

Dit is een richtingsdocument zoals `PLATFORM.md` en `DEVELOPERCLOUD.md`: per
onderdeel staat erbij of het **staat**, **een stap weg** is, **een besluit
vraagt** of **jaren weg** is. Zodat niemand die vier voor elkaar aanziet.

De vraag die eronder ligt was: *werkt onze interne AI al op onze eigen code?*
Het antwoord is nee, en dat is geen achterstand maar een scheiding die vandaag
gratis bestaat en die je niet moet weggeven.

---

## 0. De meting eerst

De dragende bewering van dit hele plan is dat de registers in de wortel samen
één **Codewereld** vormen: een canonieke waarheid waarin een object zijn
bestand, zijn routes, zijn schrijfdoelen en zijn bewijs bij elkaar draagt. Dat
is exact de vorm waarin `Asset` hier al een keer sneuvelde (`OBJECTMODEL.json`):
een gedeeld type dat van bovenaf werd verklaard in plaats van in de domeinen
gevonden. Dus eerst meten — `npm run codewereld`, uitslag in `CODEWERELD.json`.

| Wat | Uitslag |
|---|---|
| Registers in de wortel | <!--getal:codewereld.registers-->219<!--/getal--> (37 op route, 31 op bestand, 1 op symbool, 9 zonder as) |
| As **route** | 5709 paden, in 42 registers |
| As **bestand** | 1457 bestanden, in 54 registers |
| As **symbool** | <!--getal:codewereld.symboolSleutels-->29911<!--/getal--> symbolen — *stond op 0 tot 3 september 2026, zie §0.2* |
| Ruggengraat | **<!--getal:codewereld.ruggengraat-->6669<!--/getal--> van <!--getal:codewereld.paden-->7261<!--/getal--> paden (<!--getal:codewereld.ruggengraatPct-->91.8<!--/getal-->%) staan in meer dan één register** |
| Brug route → bestand | <!--getal:codewereld.brugPaden-->6082<!--/getal--> paden, uit **2** registers |
| Verschillen in die brug | 1, getoetst op <!--getal:codewereld.brugToetsbaar-->5801<!--/getal--> paden (<!--getal:codewereld.brugDekkingPct-->95.4<!--/getal-->%) — soort: zie §0.3 |
| Bronbereik **structuur** | <!--getal:codewereld.bronGenoemd-->6937<!--/getal--> van <!--getal:codewereld.bronBestanden-->6945<!--/getal--> (<!--getal:codewereld.bronPct-->99.9<!--/getal-->%) — welke functies er wonen, wie ervan afhangt |
| Bronbereik **gedrag** | **<!--getal:codewereld.bronGedrag-->6830<!--/getal--> van 3987 (<!--getal:codewereld.bronGedragPct-->98.3<!--/getal-->%)** — schrijft het, is het bewezen, is het herhaalbaar |
| — gedrag in `server/` | <!--getal:codewereld.bronServerPct-->98.9<!--/getal-->% |
| — gedrag in `public/` | <!--getal:codewereld.bronPublicPct-->96.5<!--/getal-->% |

Vier dingen volgen daaruit, en ze zijn belangrijker dan het plan zelf.

**De Codewereld is te bouwen, maar op de as ROUTE.** <!--getal:codewereld.ruggengraatPct-->91.8<!--/getal-->% van de paden staat in
meer dan één register: er is een echte ruggengraat, geen verzameling losse
lenzen. Dat is de sterkste uitslag hier.

**Het voorbeeldobject uit het voorstel bestond niet — en bestaat nu wel.**
`pay.boeken` met `source.bestand` én `source.symbol` veronderstelt een
symboolas, en die stond op **nul**: geen enkele meter vulde dat veld. Sinds
3 september 2026 vult `SYMBOLEN.json` hem (§0.2). De volgorde is hier het punt:
eerst meten dat de as ontbrak, dan hem bouwen — niet een objectformaat beloven
en er daarna een meter bij zoeken.

**"0 tegenspraken" was geen groen.** De brug tussen route en bestand rustte op
één register (`SCHRIJFANALYSE.json`, met `MUTATIESEMANTIEK.json` voor 35 paden).
Over **0,7%** van de paden viel er iets te vergelijken; over de rest sprak
niemand tegen omdat er niemand tweede was. De meter zei daarom `niet vast te
stellen` en geen `0` — dezelfde regel als in `BESTUUR.md`. Die tweede bron is er
sinds 3 september (§0.3) en de dekking staat nu op <!--getal:codewereld.brugDekkingPct-->95.4<!--/getal-->%.

**De belofte "80–95% zonder bron te beantwoorden" haalt vandaag <!--getal:codewereld.bronGedragPct-->98.3<!--/getal-->%** —
en stond op 33% voordat de schermen erbij kwamen. Over de meerderheid van de
bronbestanden zegt geen enkel register iets over gedrag: `server/accounts/`
vrijwel volledig, de hele `server/ai-*`-familie. Dat is de eerlijke bovengrens
van een Architect die alleen registers leest. Niet omdat de meters slecht zijn,
maar omdat ze vrijwel allemaal op ROUTES kijken en een groot deel van de code
geen route is.

Het getal staat gesplitst omdat het gemengde cijfer een verschil verbergt:
`server/` haalt <!--getal:codewereld.bronServerPct-->98.9<!--/getal-->%, `public/` <!--getal:codewereld.bronPublicPct-->96.5<!--/getal-->%. Dat tweede was **6,6%** tot
`SCHERMGEDRAG.json` er was (§0.5) — over de schermen wisten de registers
toen niets over gedrag, en een Architect die gevraagd wordt waarom een knop niet
werkt, stond daarmee meteen op niveau 3 van de ladder hieronder. Ook nu nog
geldt: wie het gemengde getal aanhoudt, plant voor een dekking die per boom
verschilt.

### 0.1 De symboolas was bouwbaar, en is beproefd vóór hij gebouwd werd

"Bouwbaar" is zelf een bewering, dus die is beproefd en niet beloofd. De eigen
parser in `scripts/ast/` (lexer, recursive-descent parser, walker — geen enkele
dependency) is over de hele serverboom gehaald:

**<!--getal:codewereld.geparsed-->5422<!--/getal--> bestanden geparsed, <!--getal:codewereld.parseFout-->0<!--/getal--> gefaald, <!--getal:codewereld.symbolen-->22239<!--/getal--> benoemde
symbolen, in vijf seconden.**

Nul gefaald telt hier dubbel, want deze parser gooit op wat hij niet begrijpt in
plaats van stil over te slaan (`parser.js`: *"wat de parser NIET begrijpt is een
harde fout"*). Een symboolas met onzichtbare gaten kan hier dus niet ontstaan.
En bij enkele seconden voor de hele boom is de incrementele herbouw uit punt 17 van
het voorstel voorlopig een oplossing voor een probleem dat niemand heeft.

### 0.2 De symboolas staat (3 september 2026)

`scripts/symbolen.js` → `SYMBOLEN.json` (`npm run symbolen`):

**<!--getal:symbolen.gelezen-->7138<!--/getal--> bestanden gelezen, <!--getal:symbolen.totaal-->34988<!--/getal--> benoemde symbolen met een regelnummer,
<!--getal:symbolen.kanten-->11526<!--/getal--> require-kanten** — heen (waar hang ik van af) én terug (wie hangt van
mij af). Die tweede richting is de dure kant om met de hand te zoeken, en precies
wat een impactvraag nodig heeft.

<!--getal:symbolen.nietGelezen-->364<!--/getal--> bestanden zijn **niet** gelezen, en die staan in het register met hun
reden: alle <!--getal:symbolen.bundeldeel-->364<!--/getal--> zijn bundeldelen (`public/apps/<naam>/`), fragmenten die middenin een
functie beginnen en pas samengevoegd een programma vormen. Echte parsefouten:
<!--getal:symbolen.parsefout-->0<!--/getal--> — en elke andere waarde dan nul laat het script met een foutcode
eindigen, want een parsefout búiten een bundeldeel is een bevinding en geen ruis.

Drie dingen doet dit register met opzet niet, en ze staan er ook in:

1. **Het raadt geen aanroeper.** Een naam in aanroeppositie is een naam, geen
   verwijzing — twee bestanden mogen allebei een `bouw()` hebben. De kanten hier
   zijn require-kanten, want die wijzen naar een bestand dat bestaat. De
   symbool-naar-symboolgraaf is een volgende stap en staat er niet als halve
   waarheid.
2. **Het slaat niets stil over.** Zie de 303 hierboven.
3. **Het beweert niets over routes.** Welk symbool ín een bestand een route
   afhandelt, is niet gemeten en wordt dus niet gesuggereerd.

Eén detail dat er bijna stil verkeerd in ging, en dat overal elders net zo geldt:
`module.exports` kent **drie** standen, niet twee. Een bestand dat
`module.exports = (kern) => {...}` doet, exporteert wel degelijk iets maar zonder
namen — dat als een lege lijst noteren leest als "exporteert niets", en dat is
onwaar voor <!--getal:symbolen.uitvoerZonderNamen-->3225<!--/getal--> bestanden hier. Het register draagt daarom de vórm
(`object`, `functie`, `anders`), en `geexporteerd` staat per symbool op
`onbekend` in plaats van op een vals `nee`.

En één ding dat het meten meteen opleverde: toen deze as erbij kwam sprong het
bronbereik van 33% naar 100%, want een index noemt élk bestand. Dat getal mat
toen zichzelf. Het staat daarom gesplitst in **structuur** (welke functies wonen
hier, wie hangt ervan af — nu 100%) en **gedrag** (schrijft het, is het bewezen),
en die tweede bleef bij die ronde onveranderd op 33%. Een index van alles maakt
elke dekkingsvraag triviaal waar; alleen de tweede teller zegt nog iets.

### 0.3 De twee gaten uit §7 zijn dicht (3 september 2026)

**Gat 1 — de brug had één bron.** `scripts/routebron.js` → `ROUTEBRON.json`
(`npm run routebron`) legt er een onafhankelijke afleiding naast: niet de
bronboom aflopen (dat doet `SCHRIJFANALYSE.json`) maar het de **router** vragen —
wat de server werkelijk aanbiedt — en daar de plek in de bron bij zoeken.

<!--getal:routebron.vergeleken-->5025<!--/getal--> routes kennen beide wegen (was 32), <!--getal:routebron.gelijk-->5015<!--/getal--> geven hetzelfde bestand,
**<!--getal:routebron.tegenspraak-->0<!--/getal--> echte tegenspraken** en <!--getal:routebron.verouderd-->10<!--/getal--> verschil dat er geen is.

Dat ene verschil is de opbrengst van de hele oefening. `POST /api/auth/me` staat
volgens de router in `inlog-pas.js` en volgens `SCHRIJFANALYSE.json` in
`inlog.js` — en beide hebben gelijk: dat register draagt het stempel van commit
`55e4a311` (29 augustus) en het bestand is op 1 september gesplitst. Daarom kent
`ROUTEBRON.json` twee soorten verschil en telt het ze nooit bij elkaar op:

| soort | betekenis |
|---|---|
| `verouderd` | een van de bestanden is gewijzigd ná het stempel van het andere register — je vergelijkt twee **momenten** |
| `tegenspraak` | beide bestanden staan stil sinds dat stempel, en toch verschillen de wegen — een **bevinding** |

Wie die twee op één hoop gooit, krijgt een Codewereld die op leeftijdsverschil
alarm slaat en bij een echte tegenspraak niets zegt. `BESTUUR.md` zegt het al
voor bewijs — vervallen bewijs is geen bewijs; voor een samenvoeging geldt het
net zo goed: **registers van verschillende leeftijd zijn niet zonder meer naast
elkaar te leggen.** `CODEWERELD.json` noemt het daarom `verschillen` en niet
`tegenspraken`: het soort wordt in `ROUTEBRON.json` bepaald, en één woord met
twee betekenissen is precies wat `SEMANTIEK.json` hier 99 keer heeft geteld.

**Gat 2 — over de schermen wisten de registers niets** (gedragsdekking 6,6%).
`scripts/schermroutes.js` → `SCHERMROUTES.json` (`npm run schermroutes`) leest
per bestand in `public/` welke API-paden het noemt: <!--getal:schermroutes.schermen-->572<!--/getal--> schermen,
<!--getal:schermroutes.paden-->2021<!--/getal--> exacte paden over <!--getal:schermroutes.verwijzingen-->2387<!--/getal--> verwijzingen, plus <!--getal:schermroutes.voorvoegsels-->101<!--/getal--> voorvoegsels.
Daarmee bestaat de keten **scherm → route** die een impactvraag nodig heeft.

**Correctie op een eerdere versie van deze paragraaf.** Hier stond dat `public/`
daarmee van 6,6% naar 26,6% gedragsdekking ging. Dat was onjuist.
`SCHERMROUTES.json` legt een RELATIE (welk scherm noemt welk pad) en doet geen
uitspraak over gedrag: niet of er geschreven wordt, niet of het klopt, niet of
het bewezen is. De gedragsteller staat onveranderd op
<!--getal:codewereld.bronPublicPct-->96.5<!--/getal-->% voor `public/`; wat er wél bij kwam heeft sinds §0.4 een
eigen teller.

Met de **lexer** en niet de parser, want de 303 bundeldelen parsen niet maar
tokeniseren wel — en een lexer laat commentaar weg, zodat een uitgeschakelde
aanroep niet als levende telt. Drie delen zijn middenin een sjabloon geknipt;
die zijn via hun samengestelde bundel nagelezen, en de uitslag daarvan staat in
het register (nul gevonden — de werkos-bundel noemt geen enkel API-pad).

#### Wat dat gat kostte om eerlijk te krijgen

De eerste versie meldde **118 dode paden**. Vrijwel allemaal onzin, in drie
rondes teruggebracht tot <!--getal:schermroutes.dood-->1<!--/getal--> — en elke ronde is een regel die elders net zo
geldt:

1. **Een pad kan verdergaan.** `'/api/agenda/' + id` is geen route maar een
   stam. Het register kijkt nu of het volgende token een `+` is, of het pad op
   `/` eindigt, of er een `?` in staat.
2. **Een pad kan een gegeven zijn in plaats van een doel.** In
   `String(weg).replace('/api/rtf/social', '')` staat het pad als tekst. Een
   lexer ziet dat verschil niet, dus is er een derde stand: `basis` — er bestaat
   een route die ermee begint, dus het is een stam en geen bevinding. Het
   register beweert *"dit bestand noemt dit pad"*, en een dood-pad-verdict is
   sterker dan die bewering; die spanning is hiermee opgelost.
3. **Vindbaar zijn is niet hetzelfde als bestaan.** Dit is de duurste, want
   `scripts/lib/routes.js` waarschuwt er in zijn eigen kop voor en ik trapte er
   toch in: ik nam de routes *met een gevonden bronbestand* als "welke routes
   bestaan er". Daardoor heette `/api/instant-reality/event` dood terwijl de
   router hem gewoon aanbiedt — zijn routebestand staat op één regel, dus de
   bronindex vond hem niet. `ROUTEBRON.json` draagt daarom **twee** lijsten:
   `alleRoutes` (<!--getal:routebron.routerRoutes-->5878<!--/getal-->, bestaan) en `perRoute` (met bestand), en
   <!--getal:routebron.zonderBestand-->4<!--/getal--> routes zitten wél in de eerste en niet in de tweede.

Nul dode paden is hier geen lege controle: <!--getal:schermroutes.paden-->2021<!--/getal--> exacte paden zijn tegen
<!--getal:routebron.routerRoutes-->5878<!--/getal--> echte routes gehouden.

### 0.4 De aanroepgraaf en de brug route → symbool (3 september 2026)

`scripts/aanroepgraaf.js` → `AANROEPGRAAF.json` (`npm run aanroepgraaf`) legt de
laatste twee schakels: **wie roept wie aan**, en **welk symbool handelt deze
route af**. <!--getal:graaf.kanten-->40311<!--/getal--> kanten, <!--getal:graaf.aanroepers-->16318<!--/getal--> symbolen waarvan bekend is wie ze
aanroept, en <!--getal:graaf.routesMetSymbool-->3557<!--/getal--> routes met minstens één afgehandeld symbool.

Daarmee loopt de keten van scherm tot functie, uit registers alleen:

```
/api/fluister
  → POST /api/fluister            (ROUTEBRON.json)
  → server/routes/member/persoonlijk.js   (ROUTEBRON.json)
  → 13 schermen                   (SCHERMROUTES.json)
  → onthoudGesprek, aiStatus, ai-live-twin.js#maakLiveTwin   (AANROEPGRAAF.json)
```

**De regel die deze meter draagt: liever geen kant dan een verzonnen kant.** Een
aanroepgraaf met gokwerk ziet er even compleet uit en wijst je naar de verkeerde
plek. Een kant ontstaat daarom alleen als de naam lokaal bestaat of aantoonbaar
uit een `require` komt, **én** het doelbestand dat symbool ook echt kent.

#### Een kwart opgelost is hier geen tekort

Van de <!--getal:graaf.aanroepen-->223723<!--/getal--> aanroepen is <!--getal:graaf.opgelostPct-->27.1<!--/getal-->% naar een symbool te herleiden (18,1%
toen deze meter werd gebouwd; §0.7 bracht de rest). Dat getal zonder indeling
nodigt uit tot de verkeerde reparatie — iemand gaat de resolver "verbeteren" tot
hij `res.json` aan een bestand knoopt. Daarom staat de rest ingedeeld:

| soort | aantal | wat het is |
|---|---|---|
| ingebouwd | 25.345 | `String()`, `Object.freeze()`, `JSON.parse()` |
| kader | 10.735 | `res.json()`, `app.post()`, `req.body` |
| contextobject | <!--getal:graaf.contextobject-->22676<!--/getal--> | `k.instantMutate()` — zie hieronder (was 20.961 vóór §0.7) |
| lokale waarde | 20.218 | `uit.push()` op iets dat hier is verklaard |
| methode op waarde | 30.250 | `iets().nogwat()` — geen naam om op te lossen |
| **overig** | **<!--getal:graaf.overig-->1434<!--/getal-->** | de echte restbak: 2,3% van alle aanroepen |

De post `contextobject` is een **architectuurfeit en geen meetfout**. Dit huis
geeft zijn modules vaak niet via `require` door maar via een contextobject dat in
`server/opzet/` wordt samengesteld; `scripts/schrijfanalyse.js` schrijft dat in
zijn eigen kop al op. Toen deze meter werd gebouwd leek die post principieel
onherleidbaar — één op de zes aanroepen. §0.6 en §0.7 hebben dat voor een deel
weerlegd: de zak wordt bij het bedraden gelezen, en wie hem vult is af te leiden.
Wat er nu nog staat is wat ook dan niet te volgen is.

#### Vier fouten die deze meter in zichzelf vond

`doelOnbekend` staat op <!--getal:graaf.doelOnbekend-->0<!--/getal-->, maar begon op 587. Geen van die 587 was een
fout in de code; alle vier de oorzaken zaten in de meter, en alle vier zijn het
lessen die elders net zo gelden:

1. **De parser zet een stringliteraal in `raw`, niet in `value`.** Daardoor
   ontstond geen enkele invoerbinding en leek de graaf 100% lokaal — compleet
   ogend en fout. Precies de faalvorm waartegen deze meter zou moeten
   beschermen.
2. **`module.exports.zin = function zin(…)` is een expressie, geen declaratie.**
   Zulke functies ontbraken volledig in de symbooltabel — ook in
   `SYMBOLEN.json`, dat daarop is bijgewerkt.
3. **Een spread maakt een uitvoerlijst onvolledig.** `module.exports = { a,
   ...users }` exporteert meer dan er staat. Een onvolledige lijst als volledig
   noteren is erger dan geen lijst; er is nu een aparte vorm
   `object-onvolledig`.
4. **Schaduw.** `const wie = require('./wie')` en even verderop
   `([teken, wie]) => wie.includes(mij)` — een array-patroon dat de
   modulebinding overschaduwt. Namen die ergens in het bestand ook een parameter
   of lokale verklaring zijn, vallen daarom uit de bindingen. Grof, en met
   opzet.

Wat na die vier overblijft is <!--getal:graaf.doelOnbekend-->0<!--/getal-->. Dat is hier geen lege controle: <!--getal:graaf.kanten-->40311<!--/getal-->
kanten zijn tegen de symbooltabel van hun doelbestand gehouden.

Sinds 20 september 2026 staat er een **vijfde** soort naast die vier, en die
verklaart waarom dat nul een nul mág zijn: **`bewaakteVooruitwijzing`**
(<!--getal:graaf.bewaakteVooruitwijzing-->0<!--/getal-->). Een aanroep naar een integratie die met opzet nog niet gebouwd
is, waarbij het aanroepende bestand ZELF toetst of de functie bestaat en anders
met een genoemde fout afbreekt. `server/accounts/transactie.js` vraagt op regel
102 of `verzoekcontext.registreerDeelnemer` een functie is en gooit anders
`PG_ACCOUNTS_DEELNEMER_ONTBREEKT`; de rest van `begin()` was daarmee onbereikbaar
tot de PostgreSQL-accountketen bestond. Dat was een gedeclareerd gat en geen
vergissing — de twee gevallen die de meter tot dan kende ("de invoer klopt niet
meer", "het symbool is hernoemd") pasten er allebei niet op. **Op 27 september
2026 is dat gat gesloten** (`server/db/deelnemers.js`, zie `RELEASEKANDIDAAT.md`
A2): de functie bestaat, de aanroep lost gewoon op, en de teller staat daarom op
nul. De soort blijft bestaan voor de volgende integratie die met opzet later
komt.

Twee dingen horen daarbij, en ze zijn belangrijker dan de teller zelf. **Het was
twee weken onzichtbaar**: de code kwam op 6 september, het register was van 3
september, en niemand mat ertussen — hetzelfde patroon als de 27 "dode paden"
hierboven. En **de bak naast een ratel is een vluchtheuvel als niemand hem
controleert**: alles wat erin belandt telt niet meer mee in `doelOnbekend`.
`test/codewereld.test.js` toets 6a rekent daarom elke regel na tegen de echte
bron — de wacht moet op dezelfde naam staan, in hetzelfde bestand, en werkelijk
afbreken. Een wacht die alleen waarschuwt is geen wacht; dat is met een mutatie
nagetrokken, en de aanroep valt dan gewoon terug in `doelOnbekend`.

#### Een derde teller, omdat twee er niet genoeg waren

Toen de aanroepgraaf erbij kwam sprong de gedragsdekking van `server/` van 41,9%
naar 85,5% — zonder dat er iets over gedrag bij was gekomen. Dezelfde val als bij
de symboolas. `CODEWERELD.json` telt daarom nu drie dingen apart, en bepaalt
welk register een **index** is op twee manieren tegelijk: een register mag het
zichzelf noemen (`soort: 'index'`) én het wordt gemeten (noemt hij ≥95% van een
boom, dan is hij het, wat hij ook beweert).

| teller | wat het zegt | stand |
|---|---|---|
| structuur | dit bestand bestaat, en dit woont erin | <!--getal:codewereld.bronPct-->99.9<!--/getal-->% |
| relatie | waar hangt het mee samen, welk scherm gebruikt het | <!--getal:codewereld.relatie-->6906<!--/getal--> bestanden |
| **gedrag** | schrijft het, klopt het, is het bewezen | **<!--getal:codewereld.bronGedragPct-->98.3<!--/getal-->%** |

Alleen die laatste is de bovengrens voor een Architect die over gedrag wordt
bevraagd, en juist die bewoog bij deze ronde niet: hij bleef op 33,4% en ging
pas omhoog toen er in §0.5 een echte gedragsmeting bij kwam.

### 0.5 Gedrag voor `public/` (3 september 2026)

Het grootste gat uit §7 was: over een scherm was geen enkele gedragsuitspraak te
doen (<!--getal:codewereld.bronPublicPct-->96.5<!--/getal-->% — daarvóór 6,6%). `scripts/schermgedrag.js` →
`SCHERMGEDRAG.json` (`npm run schermgedrag`) lost dat op zonder iets nieuws te
meten: het **stelt samen** uit metingen die er al zijn.

```
SCHERMROUTES     welk scherm noemt welk pad
ROUTEBRON        welke routes bestaan er op dat pad
SCHRIJFANALYSE   schrijft die route
EXECUTION_MAP    welke rol vraagt hij, wat is het bewijs waard
IDEMPROEF        wat doet een tweede aanroep
```

<!--getal:schermgedrag.schermen-->538<!--/getal--> schermen, waarvan <!--getal:schermgedrag.metGrond-->450<!--/getal--> met een echte uitspraak:
<!--getal:schermgedrag.schrijftJa-->134<!--/getal--> schermen kunnen via de API iets veranderen, <!--getal:schermgedrag.verzwakt-->373<!--/getal--> raken een route
met verzwakt bewijs, en **<!--getal:schermgedrag.bewezen-->0<!--/getal--> schermen raken uitsluitend bewezen routes** — dat
laatste is geen verrassing (`VERTROUWEN.json` staat huisbreed op 0 bewezen)
maar het staat nu per scherm.

Die nul is trouwens de reden dat het register een **verdeling** publiceert en
geen handvol gekozen bakjes. De eerste versie had een rangorde van vijf
bewijswaarden waarvan er in deze code twee voorkomen — een ladder uit het hoofd
in plaats van uit de data — en dan drukt een `|| 4` stilletijds de uitkomst.
`bewijsGeschorst: 0` leest bovendien als een geruststelling terwijl die waarde
hier nergens bestaat. Nu staat er wat er werkelijk is (`verzwakt` 160,
`ONBEPAALD` 51, `niet vast te stellen` 157), krijgt een onbekende bewijswaarde
de **zwakste** plaats in plaats van een middelmatige, en wordt zij apart
gemeld.

**De grens is scherp en hoort meegelezen:** dit is *afgeleid* gedrag — wat een
scherm via de API kan veroorzaken. Het zegt niets over wat het scherm zelf doet:
localStorage, de DOM, een download. `schrijft: nee` betekent hier "verandert
niets aan de serverkant", niet "verandert niets". Wie dat verwart, leest een
halve meting als een hele.

De samenstelregel is de veto-regel die `scripts/schrijfanalyse.js` al gebruikt:
bij **schrijven** wint de zwaarste uitkomst (één van tien routes schrijft = dit
scherm kan iets veranderen), bij **bewijs** het zwakste (een keten is zo sterk
als zijn zwakste schakel). `onbekend` is in beide gevallen niet de gunstige
uitkomst.

#### Dezelfde val, een derde keer — en nu vooraf gezien

<!--getal:schermgedrag.zonderGrond-->88<!--/getal--> van de 368 schermen krijgen `niet vast te stellen`, elk met een reden:
134 bouwen hun paden op uit een sjabloon of een optelling, 3 noemen een stam.
Die schermen staan wél in het register — dat is de helft van zijn waarde — maar
ze mogen niet als dekking tellen. Anders stijgt de gedragsteller doordat er een
meter bij komt die over een derde van zijn onderwerp zwijgt.

Een register mag daarom nu `zonderUitspraak` declareren, en `CODEWERELD.json`
trekt die bestanden af. Zonder die aftrek stond `public/` op 26,1%; met de
aftrek op <!--getal:codewereld.bronPublicPct-->96.5<!--/getal-->%. Dat verschil van vijf punten is precies het deel waarover
niemand iets weet, en het hoort niet aan onze kant van de streep.

### 0.6 De runtime-meting — en waarom zij mijn eigen voorspelling omkeerde
*(3 september 2026)*

Na §0.4 stond hier dat de toen 20.961 statisch onherleidbare
contextobject-aanroepen "een runtime-meting worden of niets". Die meting staat er
nu, en zij zegt iets anders dan verwacht.

`server/opzet/contextspoor.js` hangt in de **domeingrens-Proxy** — het enige punt
waar elke toegang tot het contextobject langskomt — en noteert welke kernnaam
door welk verzoek wordt opgehaald, met de route uit de async-context van
`opzet/handeling.js`. `scripts/contextproef.js` (`npm run contextproef`) zet een
wegwerpserver op met die stand aan, rijdt elke route één keer en legt het vast in
`CONTEXTPROEF.json`.

| | |
|---|---|
| routes gereden | <!--getal:context.gereden-->4769<!--/getal--> |
| daarvan aan het werk (geen 401/404/405) | <!--getal:context.aanHetWerk-->3214<!--/getal--> |
| **reikt tijdens het verzoek naar de kern** | **<!--getal:context.metSpoor-->213<!--/getal-->** |
| doet werk zonder dat te doen | <!--getal:context.zonderSpoor-->3075<!--/getal--> |
| losse kernnamen tijdens een verzoek | <!--getal:context.namen-->78<!--/getal--> |
| kernnamen opgehaald bij het **bedraden** | <!--getal:context.bedrading-->2222<!--/getal--> |

**Van de routes die werkelijk werk deden, reikt 6,6% tijdens het verzoek naar het
contextobject.** De rest niet — en dat is geen tekort van de proef maar het
antwoord: een module doet één keer `const { app, auth, save } = kern` bij het
ophangen, en werkt daarna met gewone variabelen. Vandaar 2222 namen bij de
bedrading tegenover 78 tijdens een verzoek.

Wat dat betekent voor het gat uit §0.4: die onherleidbare aanroepen zijn
**geen runtime-raadsel**. Het zijn aanroepen op namen die één keer, bij het
bedraden, uit de zak zijn gehaald — statisch zichtbaar, alleen niet met de
resolver zoals die nu werkt. De vraag verschuift daarmee van *"wat gebeurt er
tijdens een verzoek"* naar *"welke module heeft `kern.save` erin gezet"*, en dat
is een andere en waarschijnlijk goedkopere klus dan een runtime-meting.

Ik had dat andersom voorspeld. De meting is er niet voor niets: zonder haar was
de volgende stap een dure runtime-infrastructuur geweest voor een probleem dat
grotendeels statisch is.

**Wat de proef wél ziet en niets anders kan zien** is de late binding: 213 routes
die pas tijdens het verzoek een naam ophalen — `bank.bankLedenAan` (24 routes),
`geld.geldbeleid` (11), `kantoren.hardware` (11). Precies de plekken waar
`routes/supplier/genrepuls.js` in zijn eigen kop over schrijft: *"de motoren
hangen pas NA deze routes aan de kern, dus we pakken ze op aanroepmoment via hun
kern-sleutel"*. Die tak is met geen enkele statische lezer te volgen.

#### Twee garanties in een heet pad

De haak zit in de Proxy waar élke kerntoegang langskomt. `test/contextspoor.test.js`
houdt daarom twee dingen vast, en allebei zijn ze zien zakken op een mutatie:
de stand staat **uit** zonder de vlag (geen bestand, geen geheugen), en met de
vlag aan weigert de grens **precies hetzelfde**. Die tweede is de scherpste: de
haak zit vlak vóór de regel die weigert, dus een meetronde die stilletjes een
grensovertreding doorlaat is één regel verschil.

Nog twee dingen die het bouwen opleverde:

- **Wegschrijven mag niet op afsluiten leunen.** `scripts/lib/wegwerpserver.js`
  ruimt zijn server op met `SIGKILL`, en dat sein is niet af te vangen: de eerste
  ronde verloor haar hele spoor zonder één foutmelding. Het spoor schrijft nu
  tijdens het draaien, hooguit eens per 750 ms.
- **De proef schrijft geen ander register.** De idempotentieproef rijdt dezelfde
  routes en had gratis meegekund — maar dan hangt die meting aan deze, en een
  ronde van de één overschrijft het register van de ander.

### 0.7 Wie heeft `kern.save` erin gezet (3 september 2026)

De runtime-meting van §0.6 wees de weg: het contextobject wordt vooral bij het
**bedraden** gelezen, dus het gat is statisch. `scripts/kernherkomst.js` →
`KERNHERKOMST.json` (`npm run kernherkomst`) beantwoordt de vraag die niemand had
gesteld: welke module legt welke naam in de zak?

<!--getal:kern.namen-->1137<!--/getal--> namen met een herkomst, over <!--getal:kern.vulplekken-->363<!--/getal--> vulplekken, met
<!--getal:kern.onopgelost-->45<!--/getal--> plekken die niet te volgen zijn — elk met een reden, geen daarvan geraden.
Drie vormen vullen de zak:

```
basis        const kern = { app, express, db, save, ... }
toewijzing   kern.zaakBoard = ...
samenvoeging Object.assign(kern, require('../kern/wallet').maakWallet({...}))
```

Die derde is de talrijkste en de enige die werk kost: de namen staan niet op de
aanroepplek maar in wat de fabriek **teruggeeft**. Die wordt gelezen als het
laatste letterlijke `return { … }` op het eigen niveau van die functie — niet in
een geneste functie, want een `return { status: 200 }` in een handler binnenin is
geen uitvoer van de fabriek.

#### Wat het oplevert in de graaf

| | vóór §0.7 | na |
|---|---|---|
| aanroepkanten | 17.596 | <!--getal:graaf.kanten-->40311<!--/getal--> |
| aanroepen herleid | 18,1% | <!--getal:graaf.opgelostPct-->27.1<!--/getal-->% |
| routes met een symbool | 2346 | <!--getal:graaf.routesMetSymbool-->3557<!--/getal--> |
| post `contextobject` | 20.961 | <!--getal:graaf.contextobject-->22676<!--/getal--> |

<!--getal:graaf.viaKern-->5337<!--/getal--> kanten bestaan puur dankzij deze herkomst. Van die kanten wijzen er
<!--getal:graaf.viaKernZonderSymbool-->4793<!--/getal--> alleen het **bestand** aan en niet de functie, en dat is geen slordigheid
maar wat er te weten valt: een fabriek mag `{ walletVoeg: voeg }` teruggeven, en
dan is de zaknaam `walletVoeg` terwijl het symbool `voeg` heet. Een gok naar een
symbool dat er niet is, zou de graaf onbetrouwbaar maken op precies de plek waar
hij nieuw is.

#### Drie vormen van dezelfde zak, en waarom de derde geen heuristiek is

De naam komt op drie manieren bij de code die hem aanroept:

```js
const { save } = kern;                                  // uitgepakt
module.exports = ({ app, save }) => { ... };            // in de parameter
function maakHandelsketen({ db, save }) { ... }         // in een benoemde fabriek
```

Die laatste is de gevaarlijke: een parameter die `save` heet hoeft niet
`kern.save` te zijn. Daarom wordt hij niet op zijn naam herkend maar op zijn
**functie**: `KERNHERKOMST.json` zegt welke fabriek in welk bestand de kern
vult, en alleen de parameters van díé functies gelden als zaknamen. Geen
heuristiek op een woord, een verwijzing uit een register.

Nog niet alles is los: een deel van de aanroepen blijft staan in vormen die dit
register niet aanwijst. Die tellen gewoon door in de post `contextobject` — en
dat is beter dan ze met een aanname te vullen.

#### Een tweede ronde, en een fout die de verbetering zelf maakte

De eerste versie hierboven leverde meteen twee problemen op, allebei van de soort
"een register dat iets beweert wat het niet weet":

**Een lokale variabele die toevallig `kern` heet.** De regel voor het
basisobject was *elke* `const kern = { … }`, en `server/kern/command/journaal.js`
bouwt zo'n object voor iets heel anders. Namen als `id` en `herkomst` kregen
daardoor een tweede, verzonnen oorsprong. De zak wordt op ÉÉN plek gemaakt
(`server/server.js`) en op veel plekken uitgebreid; alleen die ene plek telt nu
als basisobject.

**Doorgeven is geen herkomst.** `maakMobiliteit(state)` doet
`const { db, save } = state` en geeft die via een gedeelde context weer terug.
Zonder tegenmaatregel heet mobiliteit dan de herkomst van `kern.db`. Een naam
telt daarom alleen als zijn **waarde** daar ontstaat, niet als hij er doorheen
reist. Het resultaat van die regel is scherp: het aantal namen met méér dan één
herkomst ging van 16 naar **0** — alle dubbelingen waren doorgeefposten.

### 0.8 De restbak doorgelopen (3 september 2026)

Na §0.7 stond er dat de restbak van de aanroepgraaf — <!--getal:graaf.overig-->1434<!--/getal--> aanroepen — "klein
genoeg is om met de hand door te lopen, en groot genoeg om er iets in te vinden".
Dat is gedaan. Hij begon op **3071** en staat nu op <!--getal:graaf.overig-->1434<!--/getal--> (0,27% van alle
aanroepen).

Er zat geen enkel raadsel in. Wat erin zat waren **vijf bekende vormen die de
meter niet herkende**, en dat is iets anders: een restbak vol bekende vormen laat
je denken dat je code ondoorgrondelijk is, terwijl je meter gewoon te weinig
weet.

| vorm | voorbeeld | wat het nu is |
|---|---|---|
| module van buiten | `path.join()`, `fs.readFileSync()` | soort `externeModule` (<!--getal:graaf.externeModule-->1275<!--/getal-->) |
| eigen zak van een domein | `const { H, heleCenten } = horeca` | soort `uitgepaktObject` (<!--getal:graaf.uitgepaktObject-->1877<!--/getal-->) |
| module die zelf een functie is | `const rem = require('../rem'); rem({…})` | **kant** naar dat bestand (<!--getal:graaf.moduleAlsFunctie-->363<!--/getal-->) |
| methode op iets ingevoerds | `const { log } = require('../log'); log.warn()` | **kant** naar dat bestand (<!--getal:graaf.lidOpInvoer-->403<!--/getal-->) |
| uitgepakt uit een fabriek | `const { publiek } = require('./beeld')({…})` | **kant** naar dat bestand (<!--getal:graaf.uitFabriek-->632<!--/getal-->) |

De laatste drie leveren échte kanten op, geen indeling. De eerste twee niet, en
dat is juist: `path.join` is geen eigen code, en de eigen zak van een domein is
wél dezelfde vórm als het contextobject maar niet de kern — die twee door elkaar
halen zou de post `contextobject` laten groeien met iets waar
`KERNHERKOMST.json` per definitie niets over kan zeggen.

**Eén bijna-bevinding, en waarom het er geen is.** `publiek(…)` wordt in
`kern/muziek-uitgave.js` op vijf plaatsen aangeroepen en staat pas op regel 187
in het bestand — ná al die aanroepen. Dat ziet eruit als een ReferenceError, en
het is het niet: die regels staan in functies die pas draaien nadat de fabriek is
uitgevoerd. Het was geen bug maar een patroon dat de meter niet volgde, en na het
volgen ervan verdwenen 21 aanroepen uit de restbak. Zo'n geval hoort nagetrokken
te worden vóór het "vondst" heet.

En één fout van de verbetering zelf: de nieuwe kanten wijzen bewust alleen een
**bestand** aan (bij `log.warn` is de methode daar geen symbool). Die liepen
eerst door de bestaanscontrole en produceerden **303 "bevindingen"** — de meter
beschuldigde de code van een ontbrekend symbool dat hij zelf niet had ingevuld.
`doelOnbekend` staat weer op <!--getal:graaf.doelOnbekend-->0<!--/getal-->.

Eindstand van de graaf na §0.7 en §0.8: <!--getal:graaf.kanten-->40311<!--/getal--> kanten,
<!--getal:graaf.opgelostPct-->27.1<!--/getal-->% herleid, <!--getal:graaf.routesMetSymbool-->3557<!--/getal--> routes met een symbool.

**Een huisregel die twee keer moest worden geleerd:** zet geen voorbeeld met een
letterlijk modulepad in commentaar. De keuring leest `require('../log')` in een
toelichting als een echte import van dát bestand, en meldt hem als kapot pad —
één keer in `scripts/kernherkomst.js`, één keer in `scripts/aanroepgraaf.js`. De
keuring heeft gelijk: zij kan niet zien dat het een voorbeeld is, en een
uitzondering voor commentaar zou precies de plek openzetten waar iemand een echte
import verstopt.

### 0.9 De eerste bewezen route — en waarom er nul waren (3 september 2026)

Na §0.8 stond er dat gedrag (<!--getal:codewereld.bronGedragPct-->98.3<!--/getal-->%) alleen omhoog gaat met méér bewijs,
en dat `VERTROUWEN.json` huisbreed op **0 bewezen** staat. Dat getal is
nagetrokken, en het bleek geen achterstand maar een **fout in de bewijsketen**.

**De diagnose, in drie stappen.** Van de 4180 routes in het register staat er één
op één schakel van bewezen: `POST /api/pay/oplaad` mist alleen `AUDIT`. Zeventien
routes missen er twee. Tegelijk zegt `AUDITPROEF.json` voor precies die route:
`"audit": "bewezen", "reden": "de handeling staat in het spoor"`.

Beide waar, en dus was er iets stuk tussen de proef en de matrix.

**De oorzaak.** `scripts/bewijsmatrix.js` heeft **drie** takken voor de
AUDIT-cel. De tweede leest de handelingproef en zette de cel op `ongemeten` óók
als die proef niets wist — met een `continue` erachter. Daarmee was de derde tak,
die `AUDITPROEF.json` als lijst leest, **onbereikbaar**. 3635 gemeten routes
werden weggegooid.

Het pijnlijke detail: precies die fout staat in datzelfde bestand al uitgeschreven
als *opgelost*, in een commentaarblok van vijftien regels bij de eerste tak. Hij
was niet opgelost maar **verhuisd**.

**Het gevolg van de reparatie**, gemeten met en zonder:

| | zonder | met |
|---|---|---|
| AUDIT-cellen bewezen | 709 | **1041** |
| cellen bewezen totaal | 25.453 | 25.785 |
| routes `bewezen` (vers gerekend) | 0 | **1** |

Verder beweegt er niets: `verklaard`, `nvt` en `gezakt` zijn identiek. En
`POST /api/pay/oplaad` — de oplaadroute van RTG Pay — draagt nu **elf van de elf
cellen**, van AUTH tot ROLLBACK.

**Wat dit NIET betekent.** Het register zegt nog steeds 0, en dat blijft zo:
`scripts/vertrouwen.js --vastleggen` **weigert** te schrijven omdat alle acht
bronregisters op andere commits zijn gemeten. Die weigering is de meter die zijn
werk doet — een route die ten onrechte `geschorst` heet, zou door de bewijspoort
worden geweigerd, en dan staat er software stil om een meting die niet bij deze
versie hoort. De weg vooruit staat in zijn eigen uitvoer: draai de acht proeven
opnieuw op deze boom, dán vastleggen.

Twee dingen die de verse berekening bovendien laat zien en het register niet:
**44 routes staan op `geschorst`** waar het register er 0 kent (een cel die zegt
dat het bewijs zakt), en de verzwakte groep is 4180 → 4786. Wie het register
citeert zonder zijn stempel te lezen, citeert 20 augustus.

**En waarom 0 óók zonder deze fout laag zou blijven.** `bewezen` eist alle elf
cellen. Twee daarvan — `FAILURE` en `ROLLBACK` — komen alleen uit de ketenronde,
en die dekt **twee routes**: `POST /api/pay/oplaad` en `POST /api/notities/bewaar`.
Voor de overige ~4800 routes is `FAILURE` structureel ongemeten, en geen enkele
hermeting verandert dat. Het getal 0 was dus voor de helft een fout en voor de
helft een **definitie**: zolang er geen per-route failure-instrument is, kan dit
huis er hooguit twee bewijzen.

`test/bewijsmatrix-audit.test.js` bewaakt niet de uitkomst van de kolom (dat is
een meting en die mag bewegen) maar de **bereikbaarheid van de tweede bron**.
Twee van zijn vier toetsen zakken op de oude matrix.

---

## 1. De invariant, en waarom hij in code staat

> **CODE-AI-001** — een runtime-agent verkrijgt nooit rechtstreeks broncode- of
> repositorybevoegdheid.

Handhaver: `test/codegrens.test.js`. Niet dit document — een document houdt
niemand tegen die morgen `readFileSync(__dirname + '/../pay/poort.js')` schrijft.

De grens is scherper dan "geen `fs`", en dat bleek pas bij het meten. De sluiting
van het stuur is klein — vandaag vijftien modules, en de toets rekent hem elke
keer opnieuw uit — en precies één daarvan leest van schijf:
`server/lib/vervalstaat.js` leest `VERTROUWEN.json`. Dat is een **register** —
afgeleide, gepubliceerde waarheid. `server/kern/pay/poort.js` is dat niet. Dát
onderscheid is de invariant:

| Mag de runtime-AI | Nooit |
|---|---|
| een register lezen (`*.json` in de wortel) | een `.js`, `.html` of `.css` lezen |
| API-paden kennen via `beleid.js` | de bronmeters uit `scripts/` importeren |

De toets doet drie dingen, en alle drie zijn ze zien zakken op een mutatie:

1. geen module in de sluiting van het stuur leest bron van schijf;
2. geen module in die sluiting importeert `scripts/` of een codeobservatorium;
3. het model heeft exact drie gereedschappen (`kaart`, `doe`, `plan`).

Regel 3 is een **ratel en geen slot**: een vierde gereedschap mag, maar niet
ongezien. Zonder die regel is de goedkoopste weg naar broncode-in-de-runtime een
vierde tool met een onschuldige beschrijving.

---

## 2. Drie AI's, drie vertrouwensdomeinen

| | Wereld | Taal | Mag | Mag nooit |
|---|---|---|---|---|
| **Operator** *(staat)* | draaiend platform | capabilities, routes | productie bedienen namens een mens | bron lezen |
| **Architect** *(vraagt een besluit)* | Codewereld | objecten, relaties, bewijs | software begrijpen | productie bedienen |
| **Builder** *(jaren weg)* | zandbak | patches, toetsen | een wijziging vóórstellen | productie bedienen, zelf mergen |

De Operator is de bestaande AI (`server/kern/stuur/`). Die wordt **niet
uitgebreid** — dat is de kern van dit ontwerp. Een Architect die de Operator zijn
kaart aanvult, is één systeem dat productie én bron én model bestuurt.

Broncode wordt capability-based, net als al het andere hier:

```
CODE_METADATA        CODE_SYMBOL_READ     CODE_DEPENDENCY_READ
CODE_TEST_READ       CODE_HISTORY_READ    CODE_PATCH_PROPOSE
```

En met opzet niet: `CODE_WRITE`, `CODE_COMMIT`, `CODE_PUSH`, `CODE_DEPLOY`.

`CODE_TEST_EXECUTE` staat in geen van beide lijstjes, en dat is geen vergeetpost:
**een agent die toetsen uitvoert is niet read-only.** Hij voert code uit die hij
zelf koos, op een machine van ons. Dat hoort in de zandbak van `MAGNAATLAB.md`
thuis en niet in een leesrecht — en de vraag wie die zandbak begrenst hoort
beantwoord vóór het recht bestaat, niet erna.

---

## 3. De escalatieladder

Ruwe bron is een **escalatie**, geen standaardcontext. Vijf niveaus, elk duurder
dan het vorige:

| Niveau | Antwoord uit | Vandaag |
|---|---|---|
| 0 | een register | **staat** (77 registers) |
| 1 | de graaf (aanroepers, routes, capabilities) | **een stap weg** |
| 2 | AST / symbool | **een stap weg** (parser bewezen, as leeg) |
| 3 | een bronfragment via een broker | **vraagt een besluit** |
| 4 | een experiment in de zandbak | **jaren weg** |

Niveau 3 loopt nooit langs het bestandssysteem maar langs een **broker** die het
AST-bereik van een symbool teruggeeft en niet het bestand: geen `.env`, geen
sleutels, geen productiegegevens, en een dak op wat er per vraag uit mag.

---

## 4. Wat er van het voorstel al staat, en wat niet

| Onderdeel | Stand |
|---|---|
| Deterministische code-analyse | **staat** — <!--getal:codewereld.registers-->219<!--/getal--> registers, alle uit `scripts/`, geen model |
| Scheiding runtime ↔ bron | **staat**, en afgedwongen (`test/codegrens.test.js`) |
| Ruggengraat op route | **staat** — <!--getal:codewereld.ruggengraatPct-->91.8<!--/getal-->%, gemeten |
| Symboolas | **staat** — `SYMBOLEN.json`, §0.2 |
| Codewereld als één object | **een stap weg** — drie assen, en de brug route→bestand heeft sinds §0.3 twee bronnen |
| Brug scherm → route | **staat** — `SCHERMROUTES.json`, §0.3 |
| Gedrag van een scherm | **staat** — `SCHERMGEDRAG.json`, §0.5 (afgeleid, met de grens erbij) |
| Runtime-meting van het contextobject | **staat** — `CONTEXTPROEF.json`, §0.6 |
| `kern.X` → de module die hem erin zette | **een stap weg** — de echte rest van het contextobject-gat |
| Brug route → symbool | **staat** — `AANROEPGRAAF.json`, §0.4 |
| Aanroepgraaf (wie roept wie) | **staat** — §0.4, met de restbak ingedeeld |
| Impactketen scherm → functie | **staat**, uit registers alleen — §0.4 |
| Code Resolver | **een stap weg** — `kern/stuur/resolver.js` is er het model voor, mét zijn dekkingsmeter |
| Impactmap / blast radius | **een stap weg** — `EXECUTION_MAP.json` plus de omgekeerde require-graaf uit `SYMBOLEN.json` |
| Architect-AI | **besloten, nog niet gebouwd** — read-only, na de twee gaten in §7 |
| Bronfragment-broker | **besloten** — alleen lokaal (`LOCAL_AI_URL`), nog niet gebouwd |
| Hypothese → meter → bewijs | **besloten** — een mens tekent af, zie §7 en hieronder |
| Symbool-naar-symboolgraaf | **een stap weg**, met opzet niet meegenomen — zie §0.2 |
| Testsynthese, patchvoorstellen | **jaren weg** |
| Code-time-travel | **jaren weg**, maar goedkoper dan het lijkt: registers dragen al een `stempel.commit` |
| Content-addressed caching | **niet doen, nog niet** — zie hieronder |

**Hypothese → meter → bewijs** (punt 15 van het voorstel) is de sterkste
gedachte erin: de AI ontdekt, het determinisme beslist. *AI mag betekenis
voorstellen; alleen deterministische systemen mogen waarheid vaststellen.* Dat
sluit naadloos aan op `BEWIJSMACHINE.md`. Er zit één gat in dat benoemd moet
worden: de gegenereerde meter is zelf code, en een meter die zijn eigen
hypothese bevestigt is geen bewijs. Wie tekent die meter af? Zolang dat antwoord
ontbreekt, mag een gegenereerde meter wel draaien maar niets **promoveren**.

**Content-addressed caching** (punt 18) is precies waar `KEURING.md` voor
waarschuwt: 57,1% van de toetsbestanden heeft geen enkele require-kant naar
`server/`. Een cache op een graaf met een blinde vlek maakt van die vlek een
permanente PASS. Eerst de vlek, dan de cache — nooit andersom.

---

## 5. De noemer is een besluit

Elk register telt zijn eigen aantal routes: `DEKKING.json` 4856, `OUTPUTPROEF`
4747, `MUTATIECONTRACT` 4739, `IDEMPROEF` 4733, `EXECUTION_MAP` 4729,
`VERTROUWEN` 4185. Wie ze samenvoegt **kiest** een noemer, en dat is geen
afleiding. Dezelfde vondst als in `MUTATIEINVENTARIS.json`, waar vier getallen
rondliepen die alle vier "het aantal routes" heetten. Een Codewereld die dit
stil oplost, verkoopt een percentage tussen twee verschillende noemers.

---

## 6. De grenzen

1. **De Operator komt nooit aan de bron.** CODE-AI-001, afgedwongen.
2. **De Architect bedient nooit productie.** Geen `doe`, geen route, geen sessie.
3. **Een modelbevinding wordt nooit een register.** Alleen een deterministisch
   gereproduceerd resultaat is registerwaardig. De AI-projectie is tijdelijk.
4. **Er komt geen tweede routelijst.** De Codewereld wordt afgeleid uit de
   bestaande meters; wie hem met de hand kan bijwerken, heeft de 22e
   capabilitylijst gemaakt (`OS.md`).
5. **Waar twee registers elkaar tegenspreken staat `ONBEPAALD`** en nooit stil
   een winnaar — zoals `EXECUTION_MAP.json` het al doet.
6. **Niet-gemeten is nooit in-orde.** `niet vast te stellen` is een eersteklas
   uitslag naast in orde en storing (`BESTUUR.md`).
7. **Een agent die toetsen uitvoert is niet read-only** en hoort in een zandbak.

---

## 7. De besluiten (genomen 3 september 2026)

Vier vragen lagen bij de eigenaar. Alle vier zijn beantwoord.

**1. De symboolas wordt gebouwd.** *Uitgevoerd* — §0.2. Hij draait in `scripts/`,
raakt `server/` niet, en is dus omkeerbaar: een register weggooien kan.

**2. Er komt een Architect, read-only, en pas na de symboolas.** Eigen
vertrouwensdomein: hij leest de Codewereld en bedient nooit productie. Dat "pas
na" is geen volgorde uit netheid — een Architect die tweederde van de code niet
kan zien, vult dat gat met aannames, en grens 3 verbiedt precies dat. Hij is er
dus nog niet: wat er nu staat is de wereld waarin hij straks leest.

**3. Een bronfragment gaat alleen naar een lokaal model.** Eigen code verlaat het
huis niet. De broker mag dus alleen praten met `LOCAL_AI_URL`; zonder lokaal
model werkt de Architect niet, en dat is de bedoelde uitkomst en geen storing.
`RTG_EXTERNE_AI_UIT=1` bestond al voor gebruikersdata — dit is dezelfde regel,
nu over onze bron. Wie hier later een uitzondering op wil, neemt een merkbesluit
en geen technisch besluit: dit is niet terug te draaien nadat het één keer is
gebeurd.

**4. Een gegenereerde meter wordt door een mens afgetekend, en promoveert tot
die tijd niets.** Hij mag draaien en melden; zijn uitslag wordt geen register
voordat iemand hem heeft gelezen. Dat sluit het gat in punt 15: een meter die
zijn eigen hypothese bevestigt is geen bewijs. Het overwogen alternatief — een
meter telt zodra hij eerst rood gaf op de huidige code — is afgevallen omdat de
meter dan zelf zijn tegenvoorbeeld kiest.

### De twee gaten die besluit 2 blokkeerden: dicht

Beide zijn gedicht op 3 september 2026, en de meting staat in §0.3:

1. **De brug route → bestand heeft een tweede bron** (`ROUTEBRON.json`):
   <!--getal:codewereld.brugDekkingPct-->95.4<!--/getal-->% toetsbaar in plaats van 0,7%, met <!--getal:routebron.tegenspraak-->0<!--/getal--> echte tegenspraken.
2. **`public/` heeft gedragsdekking** (`SCHERMROUTES.json`): <!--getal:codewereld.bronPublicPct-->96.5<!--/getal-->% in plaats
   van 6,6%, en de keten scherm → route bestaat.

### Wat daarmee de eerstvolgende stap is

De aanroepgraaf en de brug route → symbool staan sinds §0.4; de impactketen loopt
van scherm tot functie. Wat de Architect nog steeds tegenhoudt is één ding, en
het is niet de graaf: **over gedrag weet dit huis <!--getal:codewereld.bronGedragPct-->98.3<!--/getal-->%** — structuur
100%, relaties compleet, gedrag een derde. Een Architect die daarop wordt losgelaten,
beantwoordt "waar staat het" en "wat hangt ermee samen" uitstekend en "klopt het"
niet.

Drie stappen, in deze volgorde:

1. ~~**Gedragsdekking van `public/`**~~ — gedaan in §0.5: 6,6% → <!--getal:codewereld.bronPublicPct-->96.5<!--/getal-->%.
   Wat er nu nog onder zit zijn de <!--getal:schermgedrag.zonderGrond-->88<!--/getal--> schermen die hun paden opbouwen; die
   zijn statisch niet te volgen en vallen onder punt 2.
2. ~~**De <!--getal:graaf.contextobject-->22676<!--/getal--> contextobject-aanroepen via een runtime-meting**~~ — gemeten in
   §0.6, en de uitkomst keert de stap om: maar <!--getal:context.metSpoor-->213<!--/getal--> routes reiken tijdens een
   verzoek naar de kern. De rest haalt zijn namen bij het BEDRADEN op, en dat is
   statisch zichtbaar. Wat overblijft voor runtime is de late binding, en dat is
   klein.
3. ~~**`kern.save` terugvoeren naar de module die hem erin zette**~~ — gedaan in
   §0.7. Het wás goedkoper dan de runtime-weg: <!--getal:kern.namen-->1137<!--/getal--> namen met een herkomst,
   <!--getal:graaf.viaKern-->5337<!--/getal--> nieuwe kanten, en de graaf van 18,1% naar <!--getal:graaf.opgelostPct-->27.1<!--/getal-->%.
4. **Pas dan de Architect**, met een eerlijke opgave van wat hij niet weet.

Wat er ná deze ronde nog ligt, in volgorde van wat het waard is:

- **De gedragsteller staat op <!--getal:codewereld.bronGedragPct-->98.3<!--/getal-->%** en dat is nog steeds het enige getal dat
  telt voor "klopt het". Structuur en relaties zijn compleet; gedrag is een
  derde. Dat lost geen graaf op — daar is meer BEWIJS voor nodig. §0.9 laat zien
  waar dat op vastzit, en het was niet wat het leek: één helft was een fout in
  de bewijsketen (gerepareerd, eerste bewezen route), de andere helft is een
  **definitie** — `FAILURE` en `ROLLBACK` komen alleen uit de ketenronde, en die
  dekt twee routes. Zonder een per-route failure-instrument blijft `bewezen`
  onbereikbaar voor de overige ~4800, hoe vaak je de proeven ook draait.
- **De acht bronregisters zijn van andere commits**, dus `VERTROUWEN.json` mag
  niet worden bijgewerkt en staat op 20 augustus. Dat is de eerstvolgende
  concrete klus: de acht proeven op deze boom draaien, dán vastleggen. Pas
  daarna zegt het register wat de code van vandaag waard is.
- **De restbak van de aanroepgraaf** is nu <!--getal:graaf.overig-->1434<!--/getal--> aanroepen (2,3%). Dat is klein
  genoeg om met de hand door te lopen, en groot genoeg om er iets in te vinden.
- **De 32 onopgeloste vulplekken** van `KERNHERKOMST.json`: drie spreads en een
  handvol fabrieken zonder letterlijk return-object.

En twee dingen die hier horen te blijven staan, allebei omdat ze iets zeggen over
wat een register waard is:

- De meetronde van §0.3 vond <!--getal:schermroutes.dood-->1<!--/getal--> dode paden, maar begon op 118. Die van §0.4
  vond <!--getal:graaf.doelOnbekend-->0<!--/getal--> onbekende doelen, maar begon op 587. Beide keren zat de fout in
  de meter en niet in de code. Wie een Architect bouwt op een register dat zijn
  eigen zekerheid niet kent, bouwt een machine die 705 fouten met overtuiging
  voorleest.
- Twee keer op rij sprong een dekkingsgetal omhoog zonder dat er iets bij kwam,
  doordat een index alles noemt. Een dekkingspercentage is pas een meting als
  vaststaat wat er NIET onder valt.

---

## 8. De besluiten van 6 oktober 2026

Twee vragen kwamen uit de opzet voor de Architect, en de eigenaar heeft ze
beantwoord. De uitvoering staat als gefaseerde opdracht in `ARCHITECTOPDRACHT.md`.

**5. Dit ís de Architect van §2 en §7, en geen nieuw subsysteem.** Geen
"Engineering Intelligence" (die naam botst bovendien met `INTELLIGENTIE.md`),
geen eigen opslag en geen tweede waarheid. De Architect is de alleen-lezende
projectie over de registers, wetten en metingen die er al zijn. Elke uitspraak
die hij doet verwijst naar het register waar hij vandaan komt; een uitspraak
zonder bron doet hij niet. Grens 4 van §6 geldt onverkort: wie de Architect met
de hand kan bijwerken, heeft een tweede routelijst gemaakt.

**6. Broncode naar een ontwikkelagent mag, onder een eigen grens.** Besluit 3
blijft ongewijzigd staan voor alles wat in de RUNTIME zit: de Architect als
product en elke product-AI krijgen een bronfragment alleen via een lokaal model.
Voor ontwikkelgereedschap (Claude Code, Codex en dergelijke) geldt een aparte
grens, en die heeft vijf delen:

1. **Een mens start het.** Nooit automatisch vanuit de runtime, een geplande
   taak, een webhook of een andere AI.
2. **Alleen bron.** Geen productiegegevens, geen `.env`, geen sleutels uit
   `server/data/`, geen uitvoer van een draaiende productieserver.
3. **Een bewering van een agent is geen bewijs.** Wat hij zegt over veiligheid,
   dekking of correctheid telt nergens mee tot een deterministische poort het
   heeft vastgesteld (grens 3 van §6).
4. **Een besluit van een agent is geen gezag.** Hij merget niet, releaset niet,
   zet geen poort uit en verlaagt geen ratel. De poorten blijven beslissen.
5. **Deze grens is geen weg naar de runtime.** De ontwikkelagent is niet de
   Builder van §2 (die blijft jaren weg), en niets wat voor ontwikkelgereedschap
   mag, mag daardoor ook voor de Operator of de Architect.

```
RTG RUNTIME                          RTG ONTWIKKELING
  Operator    CODE-AI-001,             ontwikkelagent
              nooit de bron              door een mens gestart
  Architect   alleen lezen;              geselecteerde bron naar een
              bronfragment alleen        gekozen agent toegestaan
              naar een lokaal model      bewering = geen bewijs
                                         besluit  = geen gezag
                                         de poorten beslissen
```

Het onderscheid hoort in code te staan en niet alleen hier:
`test/codegrens.test.js` houdt de runtime van de bron weg, en de opdracht voegt
een toets toe die zakt zodra iets onder `server/` de ontwikkelgereedschappen van
de Architect laadt.

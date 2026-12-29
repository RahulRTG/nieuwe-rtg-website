# Keuring — de keten die zichzelf toetst, en de bodem onder versmalling

## Integratievoorbehoud 26 december 2026

De eerdere donorverkenningen hieronder blijven historisch bewijs. In de gezamenlijke
kandidaat behoudt `bewijsAlleenKeten` zijn volledige noemer en grens **21**.
De uitsplitsing 19 lokaliseerbaar +10 keteneigen blijft dus totaal29 en rood.
`bewijsDeelsLokaalRijen` en `bewijsKetenEigen` begrenzen aanvullend; zij wissen
geen werk uit de oorspronkelijke teller. Een bronplan toont geplande routes.
Zonder kandidaatgebonden runbewijs blijven uitvoering en uitkomst onbekend,
ook bij een beschikbaar register of synthetische proef. De daadwerkelijke
kwalificatie op de gezamenlijke kandidaat blijft vereist.

**Besluit van de eigenaar, 27 december 2026.** De grens op `bewijsAlleenKeten`
gaat eenmalig naar de gemeten **30** (20 lokaliseerbaar + 10 keteneigen) en die op
`bewijsDeelsLokaalRijen` naar **53**. Daarna mogen ze alleen omlaag. De noemer
blijft volledig: keteneigen bewijzen tellen gewoon mee. De reden en de einddatum
staan in `NORM.json`; getallen van 21 hieronder zijn van vóór dit besluit.

`LAT.md` gaat over de code, `NORM.md` over de meters, `ONDERHOUD.md` over de
grond die zonder commit verschuift. Dit document gaat over de machine die dat
allemaal draait: de keuringsketen zelf.

De hoofdregel staat vooraan, want alles hieronder volgt eruit:

> **Volledige dekking is de uitgangstoestand. Versmalling is geen optimalisatie
> die achteraf bewezen wordt — het is een recht dat per effect verdiend moet
> worden.**
>
> Of scherper, als mechanische regel: **zekerheid mag snelheid toestaan;
> onzekerheid mag nooit snelheid afdwingen.** Alles hieronder is daar een
> toepassing van — `ongemeten` draagt een volle ring, een ontbrekend
> duurregister valt terug op de oude verdeling, een onzekere
> afhankelijkheidsverzameling maakt een resultaatcache ongeldig.

Dat is dezelfde zin als in `EXECUTIE.md` ("een scherm, een automatisering, de
commandbalk en een AI-agent leveren allemaal intentie — alleen de execution
plane veroorzaakt effecten"), toegepast op een zesde ingang: een commit is
intentie, en rekenwerk is een effect.

## 1. Wat er gemeten is, en waarom de uitslag een alarm was

Op 31 augustus 2026 is de keten doorgemeten op een groene ronde van de
hoofdlijn (run `33404735353`, 29 minuten, 29 jobs, 171 runnerminuten).

Het kritieke pad liep over drie jobs:

| | duur |
|---|---|
| Toetsscherf 1 (traagste van vier) | 1336 s |
| Tests, checks en build (wachtte op alle scherven) | 379 s |
| Waargenomen endpoint-dekking | 32 s |

De vier scherven deden samen 2962 seconden, dus een gelijke verdeling is
~740 s per scherf. De traagste stond op 1,8× dat getal, en hij bepaalde de
klok. Dezelfde scheefheid in de schermtoetsen (1037 tegenover 552) en in de
a11y-ronde (958 tegenover 518). De verdeling in `scripts/lib/delen.js` was om en
om over de ALFABETISCHE lijst — die spreidt naamburen, maar weet niets van duur.

**En hij verschuift.** Bij een verdeling op volgorde schuift elk bestand na een
nieuwe toets een deel op. Toen er op deze tak één toetsbestand bijkwam
(`attributie.test.js`, positie 60), verhuisden 299 van de 314 bestanden van deel
2 — en daarmee de zware staart van scherf 1 naar scherf 2. Run `33454187817`
gaf 419 / **1122** / 626 / 549: dezelfde scheefheid, andere scherf, niemand die
het zag aankomen. Sinds 1 september 2026 weegt de verdeling daarom op de gemeten
duur uit `TOETSDUUR.json` (zwaarste eerst, naar het lichtste deel), met één
harde eis: een bestand dat niet in het register staat krijgt het **zwaarste
bekende gewicht** en wordt nooit overgeslagen. Nul of het gemiddelde gokken zou
de keten sneller laten lijken dan hij is; onbekend telt hier als duur, en dat is
de hoofdregel hierboven in één regel code. Waar de meting vandaan komt staat in
par. 3.

**Dit was er al een keer, en het is bij een verhuizing blijven liggen.**
`scripts/scherf.js` verdeelde op precies deze manier en stond tot 28 augustus
2026 in `ci.yml`; commit `618cfea8` verving hem door `npm run test:deel`, dat de
CI-weg gelijktrok met wat een ontwikkelaar lokaal draait. Bij die verhuizing
ging de weging verloren — de verdeling viel terug op alfabetische volgorde — en
het script bleef met zijn eigen register (`SUITEDUUR.json`) als dode tak achter.
Beide zijn op 1 september 2026 opgeruimd; de weging staat nu in
`scripts/lib/delen.js`, de plek die `test-runner.js`, `e2e.js` én `a11y.js` al
deelden. Twee verdelers met elk een eigen duurregister is `LAT.md` regel 4 op de
plek waar hij het duurst is.

### De impactgraaf versmalt te goed om waar te zijn

De aantrekkelijke gedachte is: laat een commit eerst classificeren en draai
alleen wat hij raakt. Het fundament daarvoor bestaat al — `scripts/lib/
werkelijkheid.js` levert de require-kanten, en `BEDRADING.json` telt er 3730
opgelost, 3 benaderd en 2 onbekend, met een eis van nul onbekend voor identity,
money en security.

De omgekeerde graaf is uitgerekend met `npm run impactbereik`, zodat dit getal
na te rekenen is en niet in dit document blijft hangen:

| gewijzigd bestand | transitief geraakte toetsen |
|---|---|
| `kern/stuur/resolver.js` | 11 (0,6%) |
| `kern/pay/poort.js` | 6 (0,3%) |
| `kern/passen.js` | 7 (0,4%) |
| `kern/fiscaal/tarief.js` | 43 (2,3%) |

Zes toetsen voor de plek waar élke betaling langskomt is geen versmalling maar
een blinde vlek. Nagemeten:

- **<!--getal:veranderbereik.blind-->776<!--/getal--> van de
  <!--getal:veranderbereik.toetsen-->1940<!--/getal--> toetsbestanden hebben geen
  enkele require-kant naar `server/`.**
- **1058 starten de server als apart proces**, 995 praten over HTTP.

**DIT GETAL STOND HIER TWAALF DAGEN VERKEERD, EN DAT IS DE LES.** Er stond 819
van 1434 (57,1%), gemeten op 31 augustus. Dat was juist op de dag dat iemand het
opschreef, en daarna groeide de suite. `impactbereik.js` draait namelijk in geen
enkele workflow en schrijft geen register: het getal dat versmalling tegenhoudt
bestond alleen als proza. Sinds deze ronde staat het tussen merktekens en komt
het uit `VERANDERBEREIK-KENNIS.json` (`npm run getallen`) — een verouderd getal
is dan geen kwestie van oplettendheid meer. Dat register draagt alleen wat uit de
code volgt; wat één uitvoering heeft waargenomen staat in
`VERANDERBEREIK-RONDE.json`, en die twee worden nooit door elkaar gelezen
(`VERANDERING.md` par. 7e).

**Van die blinde vlek bleek 28% de meter zelf te zijn** (16 september 2026). De
statische as vroeg naar een require-kant die in `server/` uitkomt, terwijl de
vraag *als dit bestand verandert, welk bewijs moet dan opnieuw* over elk
wijzigbaar bestand gaat: 224 toetsen hangen aan `scripts/` en 78 aan `public/`,
en die telden allemaal als blind. Met de bronmappen verbreed gaat de statische as
van 833 naar 1135 en de volle ring van 829 naar 530 op dezelfde ronde
(`VERANDERING.md` par. 7f). De getallen hierboven zijn de verse.

De rest raakt de hele oppervlakte via een `spawn`, en een require-graaf
ziet daar niets van. Een planner op deze graaf zou ze overslaan en groen
melden — "de stilste vorm van kapot die dit huis kent" (`scripts/lib/
bedrading.js`). Vandaar de volgorde: **eerst dekking, dan versmalling**, precies
de les van de resolver in `EXECUTIE.md`, waar het succescriterium dekking was
en niet compactheid.

**De tweede as ligt er sinds 15 september 2026, en hij dicht een deel van die
blinde vlek.** Het routejournaal weet WELKE toets welke route raakte
(`test/toetsnaam.js`), en `ROUTEBRON.json` weet in welk bronbestand een route
wordt afgehandeld — die twee waren nooit aan elkaar geknoopt.
`scripts/veranderbereik.js` doet dat en haalt er
<!--getal:veranderbereik.gedicht-->236<!--/getal--> toetsen mee uit de blinde vlek.
Wat overblijft is <!--getal:veranderbereik.zonder-->530<!--/getal--> toetsbestanden
zonder enig vastgesteld bereik, en zolang dat getal niet nul is verandert de
volgorde hierboven niet. `VERANDERING.md` is het document eromheen.

Die twee getallen komen uit een register van een HALVE ronde (769 van 1900). Op
een volledige ronde in de keten (15 september 2026, run `34974276733`) dicht de
waarneming er **734** en blijven er **333** over -- en die 333 zijn dan allemaal
in-proces toetsen, met `nietInDezeRonde` op nul. De volgorde verandert daar niet
van: 333 volle ringen is nog steeds geen impactplan.

## 2. Het CI-contract: vier regels, alle vier uit een vondst

De toetsen bewaken het product; niets bewaakte het systeem dat ze draait.
`scripts/ci-keten.js` doet dat nu, en draait in de job `keuringen`.

| regel | wat er stond |
|---|---|
| elke checkout zonder achtergelaten credential | 21 checkouts lieten een GITHUB_TOKEN in `.git/config` staan terwijl 1058 toetsbestanden en de scripts van elke dependency in diezelfde job draaiden |
| de runtime wordt gedeclareerd, niet overgetypt | negen jobs op node 26, vijf op node 22 — geen matrix, geen besluit; de schermtoetsen draaiden op een andere versie dan productie (`node:26-slim`) |
| niets wordt geïnstalleerd buiten de lockfile om | acht jobs deden `npm i --no-save playwright@^1.49.0` ná `npm ci`, dus zonder integriteitscontrole en op een bereik dat niet meer klopte met de gepinde 1.62.1 |
| elke externe Action op een commit-SHA | de oorspronkelijke regel van dat bestand |

`test/ci-keten.test.js` voert per regel de mutatie uit die hem moet laten
zakken. Een keuring waarvan niemand de rode kant heeft gezien is geen keuring.

## 3. De attributie, en de stand die het belangrijkst is

`RTG_TOETS` bestond al, maar werd op één plek gezet: `test/helper.js`, bij het
starten van een kindserver. Dat dekt 868 van de 1433 toetsbestanden; de rest
schreef zijn sporen weg als `onbekend`. `test/toetsnaam.js` verplaatst dat naar
de UITVOERING van een toets — voorgeladen in elk toetsproces, waarna elk
kindproces de naam via de omgeving erft, welke helper hem ook start.

`scripts/attributie.js` maakt er een register van, met drie standen:

```
waargenomen   deze toets heeft kanten op zijn naam
deels         er is gedrag gezien, maar zonder eigenaar (`onbekend`)
ongemeten     deze toets kwam in geen enkel journaal voor
```

**`ongemeten` is met opzet geen synoniem van "raakt niets aan".** Een toets die
volledig in het proces draait raakt geen route en hoort hier gewoon als
ongemeten te staan. Beide betekenen: hierover is niets bewezen. Daarom draagt
elke toets die niet `waargenomen` is `volleRing: true`, en staat de
veiligheidsrichting in de UITVOER in plaats van in een later hoofd.

De meter blokkeert niets. Hij zou vandaag 1432 van de 1433 toetsen weigeren, en
een poort die alles weigert is geen poort.

Wat hij níét meet staat er even groot bij: welke BRONBESTANDEN een toets raakt.
Node schrijft lcov per groep en niet per toetsbestand, dus die as staat in het
register als `nietGemeten` met de reden — niet als nul.

Diezelfde voorlading levert de tweede meting: **hoe lang elk toetsbestand
erover deed** (`TOETSDUUR.json`, geschreven door `scripts/toetsduur.js`). Dat is
het gewicht onder de scherfverdeling hierboven, en het is nergens anders te
halen: `node --test` draait een hele groep in één aanroep en zijn TAP-uitvoer
noemt het bestand niet. Hier is het gratis — dit proces ís het toetsbestand.
Het register wordt in CI samengesteld en als artefact klaargezet; **een mens
commit hem**, want hij stuurt de bouw en hoort dus in de historie te veranderen
en niet onderweg.

*Waarom niet gewoon uit de Actions-cache?* Dat zou de menselijke stap besparen,
en voor een planningsgetal klinkt dat redelijk. Het antwoord staat in de kop van
het opgeruimde `scherf.js`, en het is de reden dat het register in git hoort:
**de verdeling is deterministisch — zelfde invoer, zelfde uitkomst.** Zou de
weging uit een cache komen, dan kan een herhaalde ronde op dezelfde commit een
ander bestand op een andere scherf zetten, "en dan is *die scherf zakte* geen
bruikbare aanwijzing meer". Een cache maakt de verdeling sneller actueel en de
diagnose onbruikbaar; dat is de verkeerde ruil.

Eén ding is daarbij stil fout gegaan en staat daarom uitgeschreven in
`test/toetsnaam.js`: `node --test a.js b.js` maakt drie soorten processen die er
van binnen bijna hetzelfde uitzien, en de eerste versie liet de **regelaar**
zichzelf de naam van het eerste bestand geven. Omdat de kinderen zijn omgeving
erven, meldde het kind dat `b.js` draaide zich als `a.js` — een hele scherf
sporen op naam van het verkeerde bestand, en het attributieregister zou dat als
*gemeten* hebben opgeschreven. `NODE_TEST_CONTEXT` scheidt de drie.

## 3b. Het gewichtregister, en waarom het een driftcontract heeft

Op 1 september 2026 draaide deze keten een verdeling die op haar eigen projectie
**1,00x** scoorde en in werkelijkheid **1348s tegen 526s** uitliep. Er was niets
rood, en er was ook niets te zien.

De oorzaak was niet de verdeler. `TOETSDUUR.json` was lokaal gemeten — zonder
dekking, op vier kernen, node v22 — en de keten draait op runners **mét**
dekking. De verdeler optimaliseerde correct op een fout kostenmodel, en dat ziet
er van binnen perfect uit. Het register droeg dat feit gewoon in zijn stempel
(`waar: lokaal`); niemand las het. **Een signaal dat niemand leest is geen
signaal.**

Hoe groot dat verschil is, gemeten op het zwaarste bestand: `ast-grens.test.js`
doet **430s zonder dekking** en was **met dekking na vijfentwintig minuten nog
niet klaar**. Dat is geen uitschieter maar een ander kostenmodel — en daarmee is
één universeel gewicht principieel verkeerd. Het register houdt de modi daarom
apart (`normaal`, `dekking`), en gewichten waarvan de modus niet meer te
achterhalen is heten `onbekend` en worden nooit bij een van de twee opgeteld.

### De drie maten, en waarom ze niet hetzelfde zeggen

| maat | wat hij zegt |
|---|---|
| totale kosten | de suite als geheel duurder — een andere machine schaalt alles mee |
| max bestand | het ergste losse verschil; dít had `ast-grens` gevangen |
| **projectiefout** | verdeel met de oude gewichten, weeg met de nieuwe |

Alleen de derde vertaalt drift naar wachttijd. Een register kan er per bestand
flink naast zitten en toch prima verdelen (als alles meeschaalt), en het kan er
gemiddeld dichtbij zitten en toch een scherf laten uitlopen (als juist het
zwaarste bestand verschoof). En hij kijkt naar de **traagste** scherf en niet
naar het gemiddelde: het gemiddelde van de lasten ís het ideaal, dus die maat
zou per definitie nul zijn en eeuwig ACTUEEL melden.

### Drie banden, met een gevolg

| status | projectiefout | wat er gebeurt |
|---|---|---|
| ACTUEEL | < 10% | melden, verder niets |
| VEROUDERD | < 25% | CI stelt een nieuw register voor, als PR |
| ONGELDIG | ≥ 25%, andere modus, of geen meting | de gewogen verdeling is geen bewijs meer |

Dat laatste heeft een gevolg in de code en niet alleen op een scherm.
`scripts/lib/delen.js` draagt een **vertrouwen**: bij `twijfelachtig` weegt hij
nog steeds, maar met een marge — geen scherf krijgt meer bestanden dan zijn
deel. Die marge is met opzet een **telling en geen tijd**: als de gewichten
verdacht zijn, is het enige dat je nog zeker weet hoeveel bestanden er zijn. De
schade van een fout gewicht is daarmee begrensd in plaats van onbeperkt.

### Wat een ongemeten bestand kost, en waar de bodem ligt

De eerste ronde op het CI-gemeten kostenmodel (33518796922) leverde
**1335 / 512 / 516 / 809** seconden. Dat is 13 seconden beter dan de ronde
ervoor — één procent — en het antwoord is niet dat de verdeler tekortschiet.

**`ast-grens.test.js` is de bodem.** Onder dekking duurt hij 1272s: in zijn
eentje **14% van al het werk** (9214s), tegen een p99 van 46s. Zolang dat
bestand in één scherf draait kan geen verdeling onder ~1272s komen. Het
kritieke pad stond op 1335s — vijf procent boven een harde bodem. De
scherfverdeling is daarmee vrijwel optimaal.

**En de lege scherven kwamen door de regel voor onbekend.** Twee nieuwe
toetsbestanden waren ongemeten en kregen elk het *zwaarste bekende* gewicht:
1272s. Scherf 2 en 3 planden daarmee 2732s en deden er 512s en 516s over — voor
een kwart gevuld, terwijl het echte werk in de andere twee werd geperst.

Vandaar de maat: **de p99 in plaats van het maximum**. De regel blijft
"onbekend telt als duur" — de p99 is hoger dan 99 van de 100 bestanden en negen
keer de mediaan. Wat vervalt is dat een enkele uitschieter bepaalt hóé duur.
Let op de rekenkunde: bij een kleine verzameling valt de p99 samen met het
zwaarste bestand, en dat is geen fout maar de definitie.

### De bodem weggehaald: een orakel dat in productiecode woonde

Het kritieke pad stond op 1335s tegen een bodem van 1272s, en die bodem was één
bestand: `ast-grens.test.js` — onder dekking 14% van al het toetswerk, tegen een
p99 van 46s. Zonder dekking doet hij **272s**.

Waarom hij toch onder dekking moest, bleek in de bron te staan. `heeftGrens_`,
de uitputtende variant, stond in `scripts/ast/regels.js` met eigen commentaar:

> hij wordt niet meer aangeroepen — `analyse()` doet hetzelfde in een doorloop —
> maar hij blijft staan … en de toets vergelijkt de twee

Dat is geen productiecode maar het **orakel** van die toets. En het stond daar
niet gratis: `regels.js` wordt onder dekking gemeten, dus telden die regels mee
in de noemer van de vloer, en alleen `ast-grens.test.js` kon ze dekken. Het
orakel hield zijn eigen toets onder dekking.

Het orakel is verhuisd naar de toets, woord voor woord — een orakel dat je bij
het verhuizen "even opschoont" is geen orakel meer. Wat dat kostte aan echte
dekking is gemeten en niet geschat:

| `scripts/ast/regels.js`, zonder ast-grens | regels |
|---|---|
| vóór de verhuizing | 279/325 — **85,8%** |
| ná de verhuizing | 292/302 — **96,7%** |

De noemer is kleiner en de dekking hóger. `parser`, `walk` en `lexer` bleven op
99–100%, want drie andere toetsen laden diezelfde modules.

Daarna kon de toets uit de scherven: `scripts/lib/zwaar.js` met een eigen job in
de keten, zonder dekking. Dat is **niet** de isolatielijst — die gaat over
gedeelde staat, deze over kosten, en twee redenen verdienen twee lijsten. Wat
een toets daar niet zomaar in mag maken: traag alleen is geen reden. Hij hoort
er pas als hij aantoonbaar het kritieke pad zet **én** zijn dekking elders al
gedekt is. Anders verplaats je geen kosten maar dekking.

Vier wachters, want een verplaatste toets verdwijnt stil — hij is niet rood, hij
is er gewoon niet: de matrix in `ci.yml` moet gelijk zijn aan de lijst, de
scherven moeten de vlag écht meegeven (anders draait hij dubbel), het beschermde
eindoordeel moet op de nieuwe job wachten (anders laat een gezakte toets de
merge door), en de lijst mag geen bestand noemen dat niet bestaat.

### Wanneer een gewicht zonder modus mag verdwijnen

`onbekend` is de bak voor metingen van vóór de modi: echt gemeten, maar niemand
weet meer onder welke omstandigheden. Hij is nuttig zolang hij de enige is die
een bestand kent — de terugval leunt erop — en hij hoort niet eeuwig te groeien
naast modi die datzelfde bestand wél gelabeld kennen.

De regel is bewust streng: **een gewicht gaat pas weg als élke gedeclareerde
modus dat bestand kent.** Dan bestaat er voor elke vraag een gelabeld antwoord
en kan `onbekend` per definitie niet meer nodig zijn.

Waarom niet soepeler — "weg zodra `dekking` het kent"? Omdat niemand weet wát
`onbekend` heeft gemeten. Voor een ronde zonder dekking is een onbekende meting
waarschijnlijk een betere schatting dan een dekkingsmeting, die er drie keer
naast kan zitten. Een gewicht weggooien op grond van een aanname over zijn
herkomst is precies de fout die dit register wegneemt.

Hij ruimt dus vanzelf op zodra beide modi vol zijn, en tot die tijd doet hij
niets. **Een opruiming die iemand op het juiste moment moet aanzetten is geen
opruiming** — dat is hoe het register maandenlang lokaal bleef.

### Appels met peren, ook binnen een modus

De modi voorkomen dat een dekkingsmeting en een gewone meting op een hoop
komen. Er blijft een tweede vorm over, en die zit *binnen* een modus: een
register bewaart het gewicht van een bestand dat deze ronde niet draaide — met
opzet, want een scherf mag de andere drie kwarten niet wissen — en zo'n gewicht
houdt zijn oude bron. Een meting van een andere runner, een andere node, soms
een andere machine.

Dat staat per bestand vast (`spreiding.bronnen`), maar zolang niemand het optelt
ziet niemand het. `gewichtdrift.js` telt daarom hoeveel gewichten **niet** van
de nieuwste bron komen. Op het eerste CI-gemeten register:

| modus | van een andere bron |
|---|---|
| `dekking` | 0 van 1259 |
| `onbekend` | 1257 van 1434 |

Die meter verandert met opzet de **status niet**. Een oude bron is geen bewijs
dat het gewicht fout is; hij is een reden om het te weten. Wie hier een grens op
zet, laat een register zakken omdat een toets een ronde niet meedraaide.

En hij neemt de nieuwste bron uit de **jongste meting**, niet uit de grootste
hoop. Dat is de faalvorm die hem anders nutteloos maakt: bij een register vol
oude gewichten wint de oude bron op aantal, heet die "de nieuwste", en meldt de
meter bijna niets vreemds — precies wanneer er het meeste vreemd is.

### CI meet, CI stelt voor, een mens merget

Het register staat in git omdat de verdeling deterministisch hoort te zijn; een
register dat zichzelf in CI bijwerkt verschuift het kritieke pad zonder dat
iemand het in de historie ziet. Dat blijft staan. Wat erbij komt is dat het
voorstel er ook echt kómt: `scripts/gewichtvoorstel.js` opent bij materiële
drift een PR met de nieuwe meting. Boven de oude stap stond al *"een mens commit
hem"* — en sinds die stap bestaat heeft niemand dat gedaan. **Een mens doet het
is geen mechanisme als niemand het onder ogen krijgt.**

Het voorstel schrijft nooit naar main, opent nooit een tweede PR, en laat de
bouw nooit zakken: een mislukt voorstel is geen kapotte keten.

### Wat hier bewust niet staat

Geen poort op traagheid. Een toets die trager wordt is hier geen fout maar een
ander gewicht; daarvoor is `NORM.json`. `gewichtdrift.js` zakt alleen als je hem
dat expliciet vraagt (`--poort`), en dan uitsluitend op ONGELDIG — want dat is
geen trage toets maar een register dat niet over deze keten gaat.

En de **26% winst** die eerder in deze tak is opgeschreven, is geschrapt. Niet
omdat de verdeler slecht was, maar omdat de meting geen geldige weergave van de
uitvoeromgeving was. Wat er over de scherfwinst komt te staan, wordt gemeten op
echte CI-wall-clock of het staat er niet.

## 4. Wat er nu staat, en wat nadrukkelijk niet

**Staat.** Het CI-contract met zijn vier regels; de browserinstallatie uit de
lockfile met een tijd per fase (`scripts/browserinstall.js`); de keuringen
losgeknipt van de scherven (job `keuringen`, `test` wacht er nog wel op en
wordt overgeslagen als hij zakt — fail-closed); één runtime uit `.nvmrc`; de
testidentiteit als runtime-context; het attributieregister met drie standen; en
de scherfverdeling die op gemeten duur weegt in plaats van op alfabet.

Dat laatste is inmiddels gevuld en doorgerekend. Over de 1247 bestanden die de
scherven werkelijk draaien (niet-geïsoleerd, zonder de ijkingen):

| | scherf 1 / 2 / 3 / 4 | traagste |
|---|---|---|
| om en om (op volgorde) | 1578 / **2586** / 1735 / 1755 s | 2586 s |
| gewogen (op duur) | 1913 / 1913 / 1913 / 1913 s | **1913 s** |

**673 seconden van het kritieke pad, 26%** — en vier keer exact het ideaal in
plaats van één scherf op 1,35×. Het register is lokaal gemeten (zie zijn
`stempel`); de absolute getallen van een runner liggen anders, de verhoudingen
niet, en alleen die tellen voor de verdeling.

De 177 schermtoetsen (`*.e2e.js`) staan er nog niet in: `npm test` draait ze
niet. Ze zijn dus ongemeten, krijgen het zwaarste gewicht en worden om en om
verdeeld — precies zoals vroeger. De schermscherven winnen hier dus nog niets;
dat komt met de eerstvolgende ronde die hun meting meeschrijft.

**Staat niet, en dat is een besluit en geen gat.** Er is geen impactgraaf, geen
risicoclassificatie, geen planner en geen resultaatcache. De volgorde waarin ze
mogen komen:

1. attributie over een volle ronde (de bodem — nu meetbaar, nog niet gemeten)
2. de graaf als `bekend = statische kanten ∪ waargenomen kanten`, met de
   onzekerheid ERNAAST en niet erin: onopgeloste statische kanten,
   ongeattribueerde toetsen en niet-waargenomen uitvoeringsklassen zijn geen
   afwezige kanten
3. de planner in de schaduw, met drie onafhankelijke meters — een gezakte
   relevante toets die niet gepland was (moet nul zijn), de recall over
   waargenomen kanten, en het aandeel beslissingen dat niet volledig te
   verklaren viel. Alleen op de eerste sturen is onbruikbaar: gezakte toetsen
   zijn schaars, en maandenlang nul kan bij een structureel verkeerde selectie
   horen
4. historische replay: elke volle ronde bewaart commit, uitgevoerde toetsen,
   waargenomen kanten, plannerselectie en uitslagen, zodat een nieuwe
   plannerversie op honderden oude commits kan worden losgelaten in plaats van
   op de volgende tweehonderd te wachten
5. pas daarna lanes en handhaving voor lage risico's
6. en als sluitstuk de resultaatcache — nooit eerder. Een cache op "de hash van
   de bronnen waarvan deze toets afhangt" is alleen geldig als die verzameling
   compleet is; op een graaf met een blinde vlek verandert hij die vlek in een
   permanente PASS

## 5. Geen enkel samengesteld eindoordeel

De verleiding aan het eind van deze weg is één stempel boven de scorecard —
`PROVEN`. Dat is precies wat `LAT.md` regel 11 en keuringsregel 48 verbieden, en
waarvoor `scripts/zekerheid.js` bestaat: losse eerlijke getallen geven samen een
gevaarlijk gevoel. Een keuringsrapport toont daarom wat door welk getal gedragen
wordt — attributie, veranderingsdekking, de statische graaf, de schaduwmeters en
of handhaving aan of uit staat — en nooit één woord eronder.

Van die getallen is er één dat werkelijk telt: het aantal beslissingen dat
`onbekend` is. Zolang dat niet nul kan worden, is de rest decoratie.

## 6. Wat hierna mag komen — en wat de meting daarover zegt

Er ligt een uitgewerkt eindmodel: een delta-motor die afgeleide toestand
bijwerkt in plaats van herberekent, content-addressable uitvoering, selectie op
bewijsverplichting in plaats van op testbestand, een snelle voorcontrole vóór
GitHub Actions, en warme werkers. Vier van die voorstellen zijn hier gemeten
voordat er iets aan gebouwd wordt, met deze uitkomst:

**De incrementele motor levert vandaag niets.** De volledige graaf over 5899
bestanden staat in **1,8 seconden** (`scripts/lib/werkelijkheid.js`, koud, op
één kern). Een job kost alleen al 13 seconden aan checkout en `setup-node`
voordat er één regel code draait. Incrementeel herberekenen bespaart dus
hooguit 1,8 s tegen een grote hoeveelheid nieuwe toestand die zelf fout kan
staan — precies de vorm van complexiteit die dit document elders afwijst. Hij
wordt pas interessant als de graaf ordes van grootte trager wordt.

**Selectie op bewijsverplichting is het juiste eindmodel en de verkeerde
volgende stap.** Het register bestaat al: `WETTEN.json` draagt 46 wetten, elk
met een bron, met handhavers (29 wijzen naar `test/`) en 43 met een
sabotage-recept — de enige manier waarop een verplichting zich laat natrekken.
Maar omgekeerd gelezen dekt dat register **76 van de 5899 bestanden**:
`kern/pay/poort.js` raakt één wet, `kern/stuur/resolver.js` en `kern/passen.js`
raken er nul. Een selector op verplichtingen zou vandaag over vrijwel elke
wijziging zeggen dat er niets te bewijzen valt, en dat is de gevaarlijkste
uitkomst die deze laag kent.

**Een voorcontrole onder de 20 seconden kan niet op GitHub-hosted runners.** De
vaste kost is 7 s checkout + 6 s `setup-node` (+ 21 s als de job containers
draait), plus wachttijd in de rij — gemeten in run `33454187817`, waar jobs
tussen +2 s en +52 s begonnen. Een snelle baan is haalbaar op ongeveer een
minuut; alles daaronder vraagt eerst warme werkers, en dat is een
infrastructuurbesluit (eigen runners) en geen codebesluit.

**Agressief annuleren staat er al.** De concurrency-groep met
`cancel-in-progress: true` doet precies wat het voorstel vraagt: run
`33452968389` werd afgebroken toen `33454187817` op dezelfde tak startte. Wat
er niet is, is het annuleren van zware banen zodra een goedkope poort al rood
staat — dat is wel een echte toevoeging.

Wat daarmee overblijft als eerstvolgende bouwstap is de **dubbele planner**:
statische graaf ∪ waargenomen attributie, met een derde bron (historische
mede-falers) als hij er is, en de regel dat oneensheid tussen de bronnen de
onzekerheid verhoogt en dus de suite verbreedt. Dat is geen extra laag maar de
directe voortzetting van par. 1 en 3, en het is de enige constructie die de
blinde vlek van 57% structureel onschadelijk maakt in plaats van hem te
omzeilen.

## 7. De bewijsladder — van eenheidstoets tot productieverificatie

Par. 1 tot en met 6 gaan over de MACHINE: hoe snel de keten is, of versmallen
mag, en wat de attributie daarvoor moet dragen. Deze paragraaf stelt de andere
vraag, en die was hier nog niet gesteld: **welke SOORTEN bewijs levert dit huis,
waar draaien ze, en laten ze iets achter dat bij deze commit hoort?** Honderd
poorten die alle honderd hetzelfde soort bewijs leveren, zijn een ladder met één
sport.

`npm run bewijsladder` meet dat (`BEWIJSLADDER.json`). Wat er verklaard is en
wat gemeten, staat in de kop van het script en het hoort hier ook te staan: **de
sporten zijn verklaard** — een taxonomie komt uit een hoofd — maar **welke
mechanismen erop staan is gemeten**, uit de keten (`.github/workflows`, via
`scripts/lib/werkstroom.js`) en uit de Slotsuite. Wat daar niet draait, bestaat
voor deze meter niet.

### De uitslag (10 september 2026)

**56 mechanismen op 12 sporten: 6 staan, 6 zijn een stap weg, 0 ontbreken.**

| sport | stand | waar het op vastloopt |
|---|---|---|
| snelle bewijzen | een stap | draait overal, laat niets gestempelds achter |
| wat kan dit raken | **staat** | maar de bodem eronder niet — zie hieronder |
| eenheid, contract, bevoegdheid | **staat** | `pgtoetsen` alleen in de keten |
| echte reizen per rol | **staat** | |
| tenant, veiligheid, tegenspel | **staat** | |
| storing en herstel | **staat** | |
| prestatiebudgetten | **staat** | 5 van de 6 alleen in de keten |
| scherm, a11y, browser | een stap | het OORDEEL draait alleen in de keten |
| migratie en gegevensintegriteit | een stap | de containerproef alleen in de keten |
| releasebewijs | een stap | 9 mechanismen, geen enkel gestempeld register |
| onveranderlijke kandidaat | een stap | alleen in de keten, en dat is terecht |
| staging, canary, productie | een stap | 3 van de 5 alleen in de keten |

Geen enkele sport staat op **jaren weg**, en dat is de eerlijke kop van dit
verhaal: dit huis levert elk soort bewijs al. Wat eraan mankeert is niet
afwezigheid maar **pariteit en bewijsvoering**.

### Twee getallen die het probleem zijn

**Zestien mechanismen draaien alleen in de keten.** Niet één ervan is
onmisbaar-remote: `attributie`, `dekking`, `dekkingsvloer`, `gewichtdrift`,
`gewichtvoorstel`, `toetsduur`, `a11y-oordeel`, `schermen`, `pgtoetsen`,
`containerproef`, `imageherkomst`, `sonde`, `publieke-tls-proef`, `takken` en de
samengestelde `afbouw:software`. Zeven daarvan lezen een artefact uit een andere
job — die kunnen hier per definitie niet draaien en zeggen dat ook
(`npm run ci:lokaal` meldt ze als NIET GEDRAAID met de reden). De rest kan wél,
en draait hier alleen niet omdat niemand het vroeg.

**Sinds 21 december 2026 zijn het twee getallen met een som** (eigenaarsbesluit
D3). Dat "per definitie" hierboven bleek te ruim: een artefact uit een andere
job van dezelfde run is hier na te bouwen en telt dus als lokaliseerbaar. In
`BEWIJSLADDER.json` telt `telling.alleenKeten` nu alleen wat hier KAN draaien
en het nog niet doet (doel nul, ratel `bewijsAlleenKeten`), en
`telling.ketenEigen` wat van nature alleen in de keten kan (eigen ratel
`bewijsKetenEigen`, alleen omlaag). Hun som staat ernaast als
`telling.alleenKetenTotaal` en is het oude getal, zodat de splitsing nooit als
daling leest. Keten-eigen is een mechanisme alleen als ELKE ketenrij een klasse
uit een gesloten verzameling bewijst (`scripts/lib/ketenklasse.js`): een geheim
dat de rij leest en zonder welk het script niet kan wat de rij vraagt (met een
anker in de code; de droogloop van `takken` kan zonder token in een kleinere
vorm en is dus lokaliseerbaar), een invoer die de werkstroom als run-id
declareert en die de hele waarde van de rij is (overal type string, een naam
op `_run` zonder vlagwoord als `dry` of `skip`, en in de werkstroom de hele
waarde van een `run-id` of van een omgevingsnaam op `RUN_ID`; `${{
inputs.ci_run || github.run_id }}` kan de eigen run zijn en telt niet), of een
macOS-runner zolang het profiel die niet heeft (D8; een ander platform noemde
de eigenaar niet), ook dan met een anker in de code dat het script zonder
macOS niet kan wat de rij vraagt (`ZONDER_MACOS`; een eenheidstoets op een
macOS-runner, zoals `test/native-artifact.test.js`, draait hier in de
Slotsuite en is dus lokaliseerbaar). Dat anker staat per vorm van de rij, met
de grond die de code werkelijk draagt: `native-release build` weigert buiten
macOS, maar `attest` en `verify` vragen zelf geen macOS; zij lezen een
kandidaat met een manifest van darwin/arm64, en dat maakt alleen build
(tegenkeuring D3 ronde 2). Of die tweede grond onder D8 valt, is een vraag
voor de eigenaar. Hij is een lezing van dezelfde soort als de erfregel
hieronder (de invoer bestaat alleen na een keten-eigen producent), en sinds
tegenkeuring D3 ronde 3 geldt hij alleen met dezelfde grendel: het pad van de
kandidaat komt van een build in dezelfde job of van een download van een
andere run, en in de stappen tot de rij staat niets dat het bestand kan maken.
De echte `release-native.yml` haalt die grendel niet: in de native-job staan
`npm ci` en de toetsen voor de build en `bron-release-bewijs` ertussen, en in
de rollback de controles met `[[ ]]` en `test "$( )"` voor de verify. Dus telt
`native-release` nu in `alleenKeten` (20 werd 21, `ketenEigen` 11 werd 10):
bij twijfel dicht. De live productie en de duur van de GitHub-runners staan op
een kleine restlijst, met per doel een controle die zakt als het bewijs uit de
code verdwijnt. Wie alleen leest wat zulke mechanismen in zijn job maken, erft
hun klasse (de triage leest wat de sonde van de productie schrijft, en is dus
`productie`), en het register noemt de producent; dat is geen zesde klasse.
Die erfregel is een lezing van D3 door deze tak, geen besluit van de eigenaar
(tegenkeuring D3 ronde 2): de klasse komt uit de rijen (de rij leest alleen
wat de productierijen in zijn job maken), maar de rij van de triage draagt
zelf niets van de productie. Van de erfregel zelf profiteert alleen de
triage, maar de grond INVOER hierboven is een tweede lezing van dezelfde
soort: de eigenaar beslist over twee lezingen en niet over een. Wat ze
kosten, gemeten met mutanten in een kloon (de vorm van INVOER weg,
`producentVan` geeft null, en beide): voor de grendel op INVOER was
`alleenKeten` 20, zonder INVOER 21, zonder de erfregel 21 en zonder beide 22,
boven het doel van 21. Met de grendel is het 21, zonder INVOER 21, zonder de
erfregel 22 en zonder beide 22: vervalt de erfregel, dan telt ook de triage in
`alleenKeten` en staat het getal boven het doel. Daarna ging de meetronde
terug naar de keten: hij leest het routejournaal dat de suite met dekking in
zijn eigen job schrijft (soort `producent`), en die suite draait hier niet
voor hem. Toen werd het 22, zonder INVOER 22, zonder de erfregel 23 en
zonder beide 23: ook met beide lezingen stond `alleenKeten` boven het doel
van 21. Wat het nu is, staat bij de eindkop hieronder.

**De maat van lokaal is een besluit van de eigenaar** (21 december 2026,
's avonds, via meerkeuze). Gekozen: "Volledige lokale ronde (Aanbevolen)". Een
bewijsmechanisme telt als lokaal als `scripts/ci-lokaal.js --alle` het op het
referentieprofiel (D1) draait, of als de Slotsuite het dekt: de volledige
lokale ronde (zoals de optie het noemde: ongeveer 2,5 uur; gemeten is die duur
niet, zie verderop). Zo telde main het altijd (`plan({ alle: true })`), en zo
stond het in D4: de herspeelde jobs tellen als lokaal en draaien nooit in de
gewone ronde. De opdracht staat op één plek, `VOLLEDIGE_RONDE` in
`scripts/bewijsladder.js`, met `--eis-schoon`: een rij die bij de start op
deze machine zou draaien en niet liep, en een boom die de ronde zelf vuil
maakte, laten de ronde zakken. Een rij die de ladder op het referentieprofiel
telt, maar waarvoor hier een voorziening ontbreekt, staat bij de start niet
als `draait`: hij blijft NIET GEDRAAID, en de ronde eindigt ONBEWEZEN met exit
0. De volledige ronde peilt het profiel niet, zoals de keten-laag van de
Slotsuite dat wel doet (`laagMist`). Een exit 0 van die ronde zegt dus niet
dat alles wat lokaal telt, ook draaide; het scherm van de ronde noemt wat niet
draaide ("niet gedraaid: N -- en dat is geen groen").
Afgewezen: "Alleen wat de Slotsuite draait" en "Slotsuite draait --alle mee".
Eerdere standen van deze tak legden de keten-laag als lezing of als drie
lijnen voor; dat is met dit besluit voorbij.

**Wat alleen onder `--alle` draait, draait NIET in de Slotsuite.** Haar
keten-laag draait `scripts/ci-lokaal.js` zonder `--alle` en met de grens van
elke andere stap (90 minuten), zoals op main; meer dekt "zoals op main" niet.
Verder is de laag strenger dan op main, waar ze kaal `scripts/ci-lokaal.js`
draaide, zonder eisen, met een ci-lokaal die geen `--eis-schoon` kende: hier
draait ze met `--eis-schoon`, ze eist wat haar rijen vragen (browser, docker,
`origin/main`, de node van `.nvmrc` en een schone checkout), en sinds
22c680545 ook `webkit`. Die laatste eis liet het referentieprofiel groeien,
en daardoor tellen de twee WebKit-rijen hieronder lokaal. Alleen onder
`--alle` staan de herspeelde jobs (D4) en de gewone rijen van werkstromen die
niet op een pull request draaien: gepland (ronde.yml, wacht.yml), met de
hand (pages.yml) of op een releasetag (release-image.yml). Die draaien in de
volledige lokale ronde, en niet in de Slotsuite. Daarom staat het strengere
getal ernaast, uit dezelfde meting en zonder normsleutel:
`telling.alleenKetenGewoneRonde` en
`telling.vermeldingenAlleenKetenGewoneRonde` zijn wat `alleenKeten` en zijn
vermeldingen zouden zijn als alleen de keten-stap van de Slotsuite telde. De
grens van het register noemt beide getallen uit zijn eigen meting.

Gemeten bij dat besluit: `alleenKeten` 22, `ketenEigen` 10,
`alleenKetenTotaal` 32 (vermeldingen 23, 10 en 33); als alleen de keten-stap
van de Slotsuite telde, `alleenKeten` 41 (vermeldingen 42). Verder
`deelsLokaal` 33, `deelsLokaalRijen` 49, `deelsLokaalRedenen` 58, `herleid` 1,
en de sporten staan 4 en stap 8. De 34 voor `deelsLokaalRijen` die een
eerdere stand van deze tak noemde, hoorde bij de strengere maat, net als
staat 1 en stap 11; de ratel `bewijsDeelsLokaalRijen` hoort op de eindmeting
op de maat van het besluit (de eindkop hieronder). Wat de twee lezingen toen
kostten, opnieuw gemeten met mutanten in een kloon op deze maat: 22, zonder
INVOER 22, zonder de erfregel 23 en zonder beide 23, alle vier boven het doel
van 21 (in het strengere getal 41, 41, 42 en 42). Er moest dus nog minstens
een mechanisme echt lokaal worden; de twee stappen hieronder deden dat. Het
commitbericht van die stap (a3e663531) zegt dat zijn getallen gelijk zijn aan
een losse meting op deze maat (meet-maatA.js, buiten deze repo). Dat klopt
alleen voor de velden buiten de gewone ronde: die losse meting zet `--alle` in
de keten-stap, en geeft voor `alleenKetenGewoneRonde` en zijn vermeldingen 22
en 23, waar de meter 41 en 42 zegt.

Daarna draait de Slotsuite de storm van `ronde.yml#beproeving` in zijn vorm
(`beproevingVanKeten` in `scripts/slotsuite.js`): dezelfde opdracht met de
omgeving van de job, op de node van setup-node, zonder bouwsel of motor, en
met het merk van die rij. Daarmee telt `scripts/beproeving.js` als lokaal, met
de storm van performance-debt in `lokaalNiet`. De grens van de storm is
`timeout-minutes` van de stap of de job, de kleinste. De grens van de job is
daarbij een bovengrens: in de keten dekt hij de hele job, met de checkout,
setup-node, de binding en `npm ci` erbij, en hier krijgt de storm hem alleen.
Een storm die er net onder blijft, slaagt hier en kan de keten afbreken.
Gemeten na die stap:
`alleenKeten` 21, `ketenEigen` 10, `alleenKetenTotaal` 31 (vermeldingen 22, 10
en 32), strenger 40 (vermeldingen 41); `deelsLokaal` 34, `deelsLokaalRijen` 50,
`deelsLokaalRedenen` 59, `herleid` 1, en de sporten staan 4 en stap 8. De twee
lezingen kostten toen: 21, zonder INVOER 21, zonder de erfregel 22 en zonder
beide 22 (strenger 40, 40, 41 en 41). Met beide lezingen stond `alleenKeten`
op het doel van 21, zonder de erfregel erboven. De storm zelf liep in een
ronde van de Slotsuite op a147bd96f, de stand van voor de rebase: de storm
stond, in 8m 9s. Op 8b5495a99 zelf is hij niet gedraaid, en het commitbericht
noemt die run. Tussen de twee veranderden alleen KEURING.md,
`scripts/lib/ketenklasse.js` en twee toetsen; `scripts/slotsuite.js` en
`scripts/beproeving.js` zijn dezelfde.

Daarna eist de keten-laag van de Slotsuite ook `webkit`: de mobiele inhoud en
de kernroutes in WebKit (`desktop-standard.yml:56` en `:107`) draaien op een
pull request, dus in haar ronde, en zonder webkit meldde `ci-lokaal` ze NIET
GEDRAAID met exit 0. Op een machine zonder WebKit draait de laag nu niet, en
is de ronde niet groen. Daarmee tellen `test/kantoordeur.e2e.js` en
`test/mobile-content.e2e.js` als lokaal, met de ondiepe checkout van hun job
in `lokaalNiet`. Gemeten na die stap: `alleenKeten` 19, `ketenEigen` 10,
`alleenKetenTotaal` 29 (vermeldingen 20, 10 en 30), strenger 38 (vermeldingen
39); `deelsLokaal` 36, `deelsLokaalRijen` 52, `deelsLokaalRedenen` 61,
`herleid` 1, en de sporten staan 4 en stap 8. De twee lezingen kosten na die
stap: 19, zonder INVOER 19, zonder de erfregel 20 en zonder beide 20
(strenger 38, 38, 39 en 39): alle vier onder het doel van 21. Op deze tak zijn
die twee rijen nooit lokaal gedraaid: de WebKit van playwright 1.66.0
(webkit-2405) staat niet op de machine waarop deze tak gebouwd is (voor de
mobiele inhoud ook de Chromium van die versie niet), en de netwerkregels daar
weigerden de download (403 van de proxy, zegt het commitbericht van
22c680545). Ze tellen als
lokaal omdat webkit in het referentieprofiel staat (D1: de keten-laag eist
hem), niet omdat er een groene ronde van is; `scripts/ci-lokaal.js
--eis-schoon --alle --alleen=kantoordeur.e2e,mobile-content.e2e` geeft daar
voor beide NIET GEDRAAID met exit 0. De eigenaar heeft dat op 22 december 2026
zo besloten (via meerkeuze, gekozen: "WebKit eisen, telling 19"): de eis
blijft, de twee WebKit-rijen hebben nog geen groene lokale run, en die run
volgt op een machine met WebKit. Afgewezen: de eis weghalen.

**Drie tussencommits van deze tak staan rood op een eigen toets.** Op
d3aa5c0a8, 0d8e179ad en 559dc4bc8 zakt in `test/beproeving-ci-bewijs.test.js`
de toets "alleen scripts/beproeving-ci-bewijs.js leest
RTG_BEPROEVING_EXPECTED_COMMIT" (10 van 11; op de commit ervoor, 5fe92850f, en
op f8418a36d 11 van 11). d3aa5c0a8 zette de naam van de verwachte commit
letterlijk in `scripts/slotsuite.js`, en zijn commitbericht noemt dat
toetsbestand niet. f8418a36d herstelt het en zegt het: de Slotsuite neemt de
naam sindsdien uit de export van `scripts/beproeving-ci-bewijs.js`, en een
toets in dat bestand bewaakt dat alleen die ene regel de export gebruikt. De
geschiedenis is niet herschreven: wie over die drie commits bisect, ziet daar
een rode toets die niet van zijn eigen wijziging komt. Een poort per commit is
er niet; de werkregel is dat bij elke wijziging aan `scripts/slotsuite.js`
ook dat toetsbestand draait voor het vastleggen.

**Historische donorverkenning op8033d8d**, uit de toenmalige meter (`meet().telling`) na die twee
stappen: `alleenKeten` 19, `ketenEigen` 10, `alleenKetenTotaal` 29
(vermeldingen 20, 10 en 30); als alleen de keten-stap van de Slotsuite telde,
`alleenKeten` 38 (vermeldingen 39). Verder `deelsLokaal` 36,
`deelsLokaalRijen` 52, `deelsLokaalRedenen` 61, `herleid` 1, en de sporten
staan 4 en stap 8; als alleen de keten-stap van de Slotsuite telde, stonden
de sporten 1 en stap 11 (`staatGewoneRonde` en `stapGewoneRonde`, en per
sport `standGewoneRonde`): geraakt, reis en grens staan alleen door rijen die
alleen onder `--alle` draaien, dus door de volledige lokale ronde en niet door
de Slotsuite. Dat `deelsLokaalRijen` van 49 via 50 naar 52 ging, is
eerlijk: elk mechanisme dat lokaal werd, nam de rij mee die hier nog niet zo
draait (`ronde.yml:412`, de storm van performance-debt, en de ondiepe
checkout van `desktop-standard.yml:56` en `:107`, elk soort `checkout`).
Daarom: de ratel `bewijsDeelsLokaalRijen` hoort op 52, niet op de 49 van het
besluit. De twee lezingen kosten hier 19, zonder INVOER 19, zonder de
erfregel 20 en zonder beide 20 (strenger 38, 38, 39 en 39).
Deze alinea bewaart de donorverkenning. `test/bewijsladder.test.js` controleert
de actuele bronplanmeting afzonderlijk; deze historische cijfers zijn geen
uitvoeringsbewijs voor de gezamenlijke kandidaat.

Hoe lang een volle ronde duurt, is hier niet gemeten. De proefdraai van 21
december 2026 duurde samen ongeveer 143 minuten, maar daarvan was 84 de
meetronde, die sinds hij zijn routejournaal uit zijn eigen job leest ook onder
`--alle` niet meer draait (soort `producent`). De rest, ongeveer 58 minuten, is
geen volle ronde: tot-crash, backupcontainerproef en wetwacht zakten binnen
twee minuten, en de herspeelde job norm stopte na de norm, zodat `git diff`
niet draaide. `test/bewijsladder.test.js` rekent het strengere getal
onafhankelijk na en zakt als de grens van het register een ander getal noemt
dan de meter.

Eén lokaliseerbare rij (een artefact uit dezelfde run, een voorziening, een
checkout) houdt het mechanisme in `alleenKeten`, en een onbeslist besluit telt
als lokaliseerbaar. De stand en de
graad van de sporten veranderen er niet door: een keten-eigen mechanisme draait
hier evenmin.

**De ankers van de restlijst dragen de klasse, en niets anders** (tegenkeuring
D3 ronde 1). Voor de productie is dat de rij zelf: hij krijgt
`vars.RTG_LIVE_URL` mee, geeft `"$RTG_LIVE_URL"` door en staat in een job die
alleen draait als die variabele er is; dat de sonde elke URL aanneemt, bewijst
niet dat hij de productie meet. Voor de runner is het de bron van de invoer:
wat `find` in `duurmetingen` aan `.toetsduur` vindt, na de download van de
artefacten `toetsduur-*` die andere jobs van de run uploaden, en de code die
die paden tot de meting maakt; een stempel `ci` zegt niets over waar de invoer
vandaan komt. Sinds tegenkeuring D3 ronde 3 is die `find` de opdracht zoals
`ci.yml` hem schrijft, en de enige voor de rij in zijn stap die `gevonden` een
waarde geeft; daarvoor noemt geen stap `duurmetingen` dan die download en een
`find` die leest, en een geheim, adres of run-id dat dezelfde stap voor de rij
zet, ontzet of exporteert, maakt de rij lokaliseerbaar. Wat een bestand in
`duurmetingen` maakt zonder de map te noemen (een script met een vast pad),
ziet die regel niet. Dat dicht maken haalde ook de echte rijen weg; het is een
open punt, geen bewijs.

**Een andere vorm in de Slotsuite verandert de aard niet** (tegenkeuring D3
ronde 2). Draait de Slotsuite een doel hier in een andere vorm dan zijn rij in
de keten (de sonde tegen `127.0.0.1` in plaats van tegen de live productie),
dan is dat een ander experiment (`BEWIJSMACHINE.md` par. 6a) en meet het hier
niet wat de keten meet. Tot deze ronde haalde zo'n vorm het doel toch uit
`ketenEigen`, maar alleen als een stap van de Slotsuite hem draaide; de
testlaag van de Slotsuite draait `test/sonde-bewaking.test.js`, dat de sonde
tegen een lokale RTG-server start, en dat zag de regel niet. Hem doortrekken
vroeg elke vorm te herkennen waarin een toets een script start, en zette de
live productie in `alleenKeten`, het getal dat volgens D3 alleen telt wat hier
KAN draaien; daar ging de sonde dan alleen nog uit als iemand de lokale toets
weghaalde. D3 noemt een trigger: een rij van de keten die hier draait. Nu laat
een andere vorm in de Slotsuite een bewezen klasse staan, en zegt het
mechanisme het in `ketenEigen.andereVorm`; zonder bewezen klasse blijft die
vorm de reden dat het doel lokaliseerbaar is, zodat de Slotsuite nooit iets
keten-eigen maakt. Vandaag verandert de telling er niet door: geen keten-eigen
doel heeft een stap in de Slotsuite. Dit is een keuze die bij de eigenaar
hoort; de andere lezing (elke vorm hier, ook in de testlaag, houdt een doel in
`alleenKeten`) zette `alleenKeten` op 22 tot 26, naar gelang welke toetsvormen
meetellen. `alleenKetenTotaal` verandert er niet door.

**Zes registers dragen geen stempel, en drie staan hier niet eens.** Een bewijs
zonder stempel hoort bij geen enkele commit; `scripts/lib/stempel.js` bestaat al
en legt vast waartegen er gemeten is (commit, vuile boom). `NORM.json`,
`LADDER.json`, `TOETSDUUR.json`, `ENVELOP.json`, `GEZAG.json` en
`WETBRONNEN.json` missen het. `ATTRIBUTIE.json`, `TRIAGE.json` en het
sabotage-journaal staan alleen als CI-artefact met een bewaartermijn van dagen.

Dat laatste is de scherpste vondst van deze meting, want het raakt par. 3:
**`ATTRIBUTIE.json` is de bodem onder versmalling en hij is geen register maar
een artefact.** `TOETSDUUR.json` staat wél in de repo, met de reden erbij: *het
stuurt de bouw, dus het hoort in een commit te veranderen en niet onderweg.*
Voor attributie geldt dat woord voor woord — sterker, daar hangt niet de
verdeling aan maar de vraag welk bewijs mag worden overgeslagen. Zolang dat
register alleen in een CI-run bestaat, kan geen enkele lokale planner hem lezen
en kan niemand nalopen of de selectie van gisteren klopte.

### Wat dit betekent voor de volgende stap

De volgorde van par. 4 blijft staan; deze meting zet er twee dingen vóór die
allebei een dag kosten in plaats van een kwartaal:

1. **Attributie wordt een register.** Met een stempel, in de repo, bijgewerkt
   door de volle ronde — precies zoals `TOETSDUUR.json`. Zonder die stap is stap
   2 van par. 4 (de dubbele planner) niet lokaal te bouwen en niet na te lopen.
2. **Een bewijsronde laat een gestempeld spoor achter.** Vandaag levert een
   groene lokale ronde niets op wat bij een commit hoort: `.cilokaal` is een
   duurmeting van één machine en draagt met opzet geen gezag. Het mechanisme
   bestaat (`scripts/lib/stempel.js`), de plek bestaat (`BEWIJSLADDER.json`,
   `ATTRIBUTIE.json`), en de keten kan dan onafhankelijk nagaan of het lokale
   bewijs bij exact dezelfde bronboom hoort — `scripts/release-bewijs.js` doet
   dat al voor een release, met een hashmanifest over de hele bronboom en een
   `--controle` die alles opnieuw uitrekent.

### Drie namen die al bezet zijn

Wie deze laag een naam geeft, botst op drie woorden die hier al iets anders
betekenen — dezelfde meting als in `HDI.md` par. 2 en `COMMERCE.md` par. 3:

- **verificatie** is identiteits- en betaalverificatie (83 bestanden in
  `server/`, plus `routes/office/verificaties.js`: een mens die een paspoort
  aftekent). Een "Verification Runtime" zou in dit huis over ID-controle gaan.
- **runtime** is de Node-runtime, en het CI-contract heeft er een eigen regel
  over (`ci-keten.js` regel 2: de runtime wordt gedeclareerd, niet overgetypt).
- **bewijsketen** is de fiscale herkomstketen (`kern/fiscaal/herkomst.js`).

Wat wél vrij was en al gereserveerd stond in `scripts/attributie.js` en
`scripts/impactbereik.js`, is **impactgraaf**. Die naam blijft; de laag eromheen
heet gewoon de keuring, en de meting heet de bewijsladder.

### Wat er niet uit deze meting volgt

**Geen combinatorische matrix over het hele huis.** Het voorstel om elke
capability automatisch te bewijzen over `consument × partner × medewerker ×
manager × support × admin × onbevoegde × andere tenant`, maal
`normaal × timeout × dubbel verzoek × provider weg × DB weg × race × herstart`,
leest als schaal maar botst op een meting die er al ligt: `KETENVORM.json` zegt
**0 van de 13 actoren gedeeld** over drie doorgemeten ketens. Gast/zaal/keuken,
lid/vervoerder/dispatch en aanvrager/kantoor/keurder zijn geen invullingen van
één rollenas — ze zijn drie assen. Eén raster daaroverheen is de `Asset`-fout in
een nieuwe jas. De storingsas is wél gedeeld (dat zijn eigenschappen van de
machine, niet van het domein) en die kan dus wel generiek: `scripts/chaos.js`,
`scripts/aanval.js` en `HERSTELPROEF.json` zijn er de bouwstenen van.

**Geen release-simulatie op elke commit.** Het koppelen van de Simulation Lab
aan een kandidaat vraagt eerst wat `MAGNAATLAB.md` al meet: de simulatielaag
raakt **2 van de 415 kerndomeinen**. De weg erheen is bekend en staat daar — een
simulatie-adapter vervangt de rail, nooit de poort — maar het is geen volgende
stap, het is een richting.

**En geen samengesteld eindoordeel.** Par. 5 geldt onverkort: er komt geen
`PROVEN` boven deze tabel. `npm run bewijsladder` toont daarom twaalf standen en
telt ze op tot een zin met drie getallen, niet tot een cijfer.

## 8. De trap: hoe het recht om te versmallen wordt verdiend, en hoe het vervalt

De hoofdregel bovenaan zegt dat versmalling een recht is dat per effect
verdiend wordt. Deze paragraaf schrijft uit hoe dat gaat, als een trap van vier
treden (`ARCHITECTOPDRACHT.md` fase 8). **Er wordt hier niets aangezet.** Elke
trede is een apart besluit van de eigenaar, per domein; deze paragraaf zegt
alleen wat er voor dat besluit gemeten moet zijn en wat het recht weer
wegneemt.

**Wat hier NIET onder valt.** Het hergebruik in `scripts/plan.js` (REUSED) is
geen versmalling. Daar draait een toets niet opnieuw omdat al zijn invoer
byte voor byte gelijk is aan een vertrouwde groene ronde
(`PROOF-INCREMENTAL.md`): dat is een bewijs dat al geleverd is. De trap
hieronder gaat over iets anders, namelijk een toets overslaan terwijl zijn invoer WEL
veranderde, omdat een voorspelling zegt dat hij er niet toe doet. Daar zit
het risico, en daarom moet dat recht verdiend worden.

**Stand: trede 0.**

| Trede | Mag | Voorwaarde, als meting | Wie het meet |
|---|---|---|---|
| 0 | meten, niets overslaan | vandaag | `codearchitect impact` zegt bij elke wijziging `toetsreductie: niet toegestaan` |
| 1 | een selectie **voorstellen**, die naast de volle ronde wordt vergeleken | `TOETSROUTES.json` vastgelegd met een vol venster (5 rondes), in elke ronde `kantenZonderEigenaar` 0, en de schaduwmeters van par. 4 punt 3 lopen mee | `scripts/toetsroutes.js`, en een schaduwvergelijker die nog niet bestaat |
| 2 | beperkt versmallen binnen **één** domein | de **mutatieproef**: een vaste set mutaties in de gewijzigde bestanden van dat domein wordt door de gekozen set gevangen, zonder er één te missen; en trede 1 heeft in dat domein over een periode nul gemiste relevante toetsen | `scripts/mutatie.js` (de operatoren en `MUTATIES.json`), per domein afgebakend met `GRENZEN.json` |
| 3 | adaptief draaien | trede 2 houdt stand over een periode die de eigenaar bij het besluit vastlegt | dezelfde meters, over die periode |

**Intrekken gaat vanzelf, toekennen nooit.** Het recht vervalt direct, en de
volle ronde draait, zodra een van deze dingen waar is. Daar komt geen besluit
aan te pas:

- de gekozen set mist één mutatie uit de vaste set;
- een relatie waar de selectie op leunt, is `mogelijk-verouderd` (de versheid
  in `scripts/toetsroutes.js`: een toets, servercode, scherm of pakket
  veranderde na de laatste ronde);
- een ronde had kanten zonder eigenaar, zodat niet vast te stellen is welke
  toets een route raakte;
- de impact is onvolledig: een gewijzigd pad staat buiten de graaf (de wet
  `keuring-ontbrekende-meting-is-streng`, uitgeschreven door
  `scripts/lib/keuringreden.js`);
- de bewijsmachine zelf veranderde (`bewijsmachine-gewijzigd` in
  `scripts/plan.js`).

Toekennen vraagt altijd een besluit. Een meter die vindt dat het tijd is,
mag dat zeggen (`codearchitect context` doet dat al in de schaduw), maar
mag het recht niet zelf nemen. Een agent al helemaal niet (`CODE.md` par. 8,
besluit 6 punt 4).

**Wat er voor trede 1 nog ontbreekt.** Op het moment van schrijven:

- **`TOETSROUTES.json` staat niet in de repository.** CI stelt hem per ronde
  samen, maar er is nog geen enkele vastgelegd. Dat is 0 van de 5 rondes. Tot
  dat er is, kan geen enkele relatie `actueel` zijn en is elke selectie een
  gok.
- **De schaduwvergelijker bestaat niet.** De drie meters van par. 4 punt 3 zijn
  hiervoor nodig: een gezakte relevante toets die niet gepland was (moet nul
  zijn), de recall over waargenomen kanten, en het aandeel beslissingen dat
  niet te verklaren viel.
- **De vaste mutatieset per domein is niet afgebakend.** De mutatiemotor meet
  per toets en niet per domein. Trede 2 vraagt een set die bij het besluit
  wordt vastgelegd, zodat hij niet achteraf bij de uitslag kan worden
  aangepast.

`test/versmaltrap.test.js` houdt twee dingen vast: elk instrument dat deze
paragraaf noemt, bestaat; en de stand is trede 0, wat betekent dat geen
selectie- of uitvoeringscode de Architect of de toetsroutekaart leest om iets
over te slaan.

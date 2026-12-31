# RTG Service Choreography OS

*Het diepte-document van de horecakant. Lees dit vóór je aan een horecascherm,
een keukenlaag of de PDA werkt. `CLAUDE.md` gaat over het merk, `LAT.md` over de
code, `ONTWERP.md` over de vorm — dit gaat over wat de horeca eigenlijk is.*

## De kern in één zin

**Een kassa registreert wat besteld is; RTG regisseert wat er nú moet gebeuren
om de hele tafel op het juiste moment een goede ervaring te geven.**

Dat is geen slogan maar een architectuurbesluit met gevolgen. Een systeem dat
registreert, heeft een order nodig. Een systeem dat regisseert, heeft een
*beloofd moment* nodig en rekent daar vanaf terug. Alles hieronder volgt uit dat
verschil.

## Wat dit NIET is

Geen mooiere KDS. Toast, Square en Lightspeed routeren tickets, tonen timers en
sturen wijzigingen realtime naar een keukenscherm; Oracle verbindt kassa,
voorraad, personeel en loyalty; SevenRooms bouwt gastprofielen. Op die lijst
winnen we niet, en we hoeven er ook niet op te staan. `MARKT.md` zegt het al
eerlijk: RTG wint niet op features maar op prijs, op één systeem in plaats van
vier, en op het eigen bestelkanaal tegen vaste prijs. **Dit document voegt daar
de enige categorie aan toe waarop we wél kunnen winnen: de choreografie van
gast, mens, keuken, bar, geld, veiligheid en tijd als één stroom.**

En het is uitdrukkelijk geen zesde losse app. Zie `PLATFORM.md`: samenvoegen is
stap één, niet de bedoeling. Dit is één capability met zes projecties.

## De zes werkstanden

Eén servicestroom, zes vensters erop. Iedereen ziet dezelfde order; alleen de
informatie en de acties die bij zijn rol horen.

| Werkstand | Gebruiker | De centrale vraag |
|---|---|---|
| **TAFEL** | gast | Wat kan ik kiezen, en wat gebeurt er nu? |
| **PDA SERVICE** | bediening, runner, host | Wat is mijn eerstvolgende handeling? |
| **VLOER** | maître, wijkhoofd | Wie heeft ons nú nodig, en hoe verdelen we dat? |
| **VUUR** | keuken | Wat moet op welk moment klaar zijn? |
| **BAR** | barteam | Welke drankgolf moet nu gemaakt worden? |
| **REGIE** | manager, expo | Waar breekt de belofte, en wat is de veiligste ingreep? |

**De PDA is de belangrijkste van de zes, en niet de kleinste.** De vaste
schermen informeren en regisseren; op de PDA wordt de service werkelijk
uitgevoerd — ontvangen, opnemen, gangen sturen, ophalen, oplossen, afrekenen.
Zonder PDA is dit een slim dashboardsysteem. Mét PDA is het een gesloten keten.
Een PDA is dus geen kleine kassa met diepere menu's, maar een persoonlijke
servicecockpit die drie dingen weet: waar deze medewerker verantwoordelijk voor
is, wat nú de belangrijkste actie is, en welke informatie nodig is om die actie
veilig af te ronden.

## Eén gedeelde werkelijkheid

Alle kanalen — kassa, tafel, QR, bar, terras, club, afhaal, bezorging, hotel,
roomservice, event, polsband, online — komen in één operationeel model:

```
bezoek → gezelschap → gast/stoel → bestelling → gang → gerecht/drank
       → bereidingsstappen → station → pass → runner → uitserveren
       → betaling → bewijs
```

Een bestelling is daarmee niet langer alleen een ticket. Het systeem kent ook:
voor wie, op welke stoel, bij welke gang, wanneer de gast het verwacht, wat er
tegelijk moet landen, welke stations eraan werken, welke allergenen gelden,
welke voorraadbatch gebruikt is, wie verantwoordelijk is, en hoe er betaald
wordt.

### Welke schakels er vandaag al zijn — en welke niet

Dit is geen wenslijst; het meeste staat er. Gemeten op 23 augustus 2026 tegen
`server/routes/supplier/horeca/` (92 endpoints) en `server/kern/horeca/`.

| Schakel | Stand | Waar |
|---|---|---|
| bezoek | **staat**, als `rekening` met `kanaal` en `geopendAt` | `kern/horeca.js` |
| gezelschap | **staat**, als `rekening.deelnemers` | `kern/horeca/gezelschap.js` |
| gast/stoel | **staat**, als `deelnemer.nr` ↔ `regel.gastNr` | idem, plus `kern/gast/sessie.js` |
| bestelling → gang | **staat**, met `gang/vrij` als expliciete vrijgave | `horeca/rekening.js` |
| bereidingsstappen | **half**: één norm per gerecht, geen stappen | `keukenlaag.js` |
| station | **staat** | `keuken/bord` |
| pass | **staat**, met claim per gang; geeft niets automatisch uit | `kern/horeca/pas.js` |
| runner | **half**: de claim staat, de rol nog niet | `kern/horeca/pas.js` |
| uitserveren | **staat** als stand `uitgegeven` | `keuken/stand` |
| betaling | **staat**, dertien wijzen, splitsen tot op de cent | `horeca/betalen.js` |
| bewijs | **half**: bon en logboek wel, action receipt niet | `horeca/bonnen.js` |

**De stoel was het ontbrekende scharnier — en hij bleek al te bestaan.** Bij het
bouwen ervan kwam iets anders boven tafel dan verwacht: een rekening kende al
`deelnemers` (nr, handle, lid, leeftijd) en een regel kende al `gastNr`, en
`kern/gast/verdeling.js` splitste daar al mee, inclusief de fles wijn die op
niemands naam staat. Wat ontbrak was niet het model maar **de tweede deur**: je
kwam er uitsluitend bij door zelf de QR te scannen. Wie de bestelling liet
opnemen door de gastvrouw — dus de meerderheid — zat aan een tafel zonder
stoelen.

`kern/horeca/gezelschap.js` is die deur, op dezelfde data. Drie dingen liggen
daar vast, en alle drie komen ze uit een toets die eerst zakte:

- **Een stoel is geen sessie.** Een stoel die de bediening aanmaakt krijgt nooit
  de `hash` waarmee een gastsessie zich legitimeert. Zonder die grens is "voeg
  een stoel toe" een achterdeur naar een vreemde rekening.
- **Een nummer wordt nooit hergebruikt**, ook niet als er iemand is opgestaan —
  daarvoor houdt de rekening een teller bij. Een bon die bij de pas "stoel 2"
  zegt, mag na een wisseling niet naar iemand anders wijzen. De `handle` draagt
  de betekenis ("bij het raam", "de jarige"), het nummer de identiteit.
- **Een stoel weghalen haalt nooit geld weg.** De regels vallen terug op de
  tafel, worden geteld en gemeld. En de invariant wordt hard getoetst: na
  afloop wijst geen enkele regel meer naar een stoel die niet bestaat.

## Wat er al staat en niet opnieuw gebouwd moet worden

Deze lijst bestaat omdat de grootste kostenpost bij een herontwerp is dat iemand
iets bouwt dat er al is:

- **De rekening is al één waarheid over alle kanalen.** `routes/gast.js` zegt
  het met zoveel woorden: de rekening waarop een gast via QR bestelt, is
  dezelfde rij die de bediening op haar scherm ziet. Er is geen tweede
  orderstaat, en die mag er ook niet komen.
- **Gangregie bestaat al.** Een regel draagt zijn gang; de zaal geeft een gang
  vrij; de keuken ziet niets van een gang die nog niet vrij is. Dat is de kiem
  van choreografie en hij is getoetst (`test/horeca-keuken.test.js`).
- **De drukterem toont zijn rekensom en sluit niets.** `openWerk()` in
  `kern/horeca/keukenlaag.js`: openstaande bereidingsminuten gedeeld door het
  aantal koks, navertelbaar, besluit bij de chef.
- **Splitsen en samenvoegen zijn verplaatsingen**, exact tot op de cent, ook bij
  10,00 door drie (`test/horeca-rekening.test.js`).
- **De offline-wachtrij is er aan de serverkant** en is idempotent op
  `clientId` — `POST /api/supplier/horeca/offline/sync`. Er is alleen nog geen
  enkele client die hem gebruikt. De KASSA heeft er sinds 23 augustus 2026 wel
  een (`apps/kassa/wachtrij.js`, op `pos/sale`); de zaal en de bar niet, want
  een rekening leeft over vele aanroepen en dat is meer dan opnieuw versturen.
- **De duwstroom draait**: elke standwijziging stuurt
  `sseToSupplier(code, 'sync', { scope: 'keuken' })` over `/api/supplier/stream`.
  VUUR, de zaal en de pas luisteren mee via `RTGHoreca.luister()`, met een trage
  terugval eronder — een keuken die stilstaat is erger dan een die traag is. De
  overige horecaschermen hangen er nog niet aan.
- **Servicegolf, guest recovery, dish twin, spatial venue, folio, event,
  polsband, HACCP, bezorgzone** — allemaal aanwezig met endpoint en scherm.
- **114 talen** staan in `public/shared/i18n.js`.
- **Een gastprofiel bewaart voorkeuren en géén waarde-per-gast**, en dat is een
  toets en geen belofte (`test/horeca-vloer.test.js`).
- **De werklijst van de PDA is er** (`kern/horeca/werklijst.js`,
  `/apps/horeca-pda.html`): wat is mijn eerstvolgende handeling, geordend op
  minuten over een grens die het huis zelf al had vastgelegd. Zie punt 4
  hieronder voor wat er wel en niet in zit.
- **De wijk bestaat** (`kern/horeca/wijk.js`): welke tafels van wie zijn, met
  als harde regel dat een wijk werk verdeelt en nooit verbergt.
- **De vloer heeft een eigen scherm** (`/apps/horeca-vloer.html`,
  `kern/horeca/wijk-overdracht.js`): de verdeling met de drukte per wijk, en het
  overdragen van een wijk — of een paar tafels — midden in een dienst, als aanbod
  met een antwoord terug. Zie punt 7 hieronder.
- **Een tafel kan uitgeleend zijn** (`kern/horeca/wijk-leen.js`): een derde laag
  boven de kaart en de wijkdienst, zodat een halve wijk overdragen de
  plattegrond niet hertekent.

## Wat er nieuw moet, in volgorde

*Stand op 24 augustus 2026: punt 0 tot en met 7 zijn af. Wat er nog ligt, staat
niet meer als los punt in deze lijst maar in **Wat er hierna ligt** onderaan —
telkens met de reden waarom het een eigen snede is en niet een restje van iets
hierboven.*

**0. Eerst leesbaar en levend, dan pas slim.** *Gedaan.* Op 23 augustus 2026
gemeten op `/apps/horeca.html`: 73% van de zichtbare tekstelementen stond onder
12px, 39% onder 8px, de kleinste tekst was 5px, en 66–70% van de raakvlakken was
lager dan 44px. Het keukenbord ververste zichzelf niet — na twintig seconden met
een nieuw vrijgegeven gerecht stond het er nog niet op. Er valt niets te
choreograferen op een scherm dat een kok niet kan lezen en dat stilstaat.

De hele schil staat nu op de ondergrens uit *Vorm per werkplek* hieronder: 61
lettermaten in `horeca-command.css` opgehoogd van 5–11px naar 12–14px (plus 8 in
`horeca-enterprise-modules.css`), en elk raakvlak minstens 44px. Op dezelfde
schermen, met een echte dienst erin:

| Werkstand | kleinste tekst | onder 12px | raakvlakken onder 44px |
|---|---|---|---|
| VUUR | 5px → **11px** | 39% → **6%** | 66% → **0 van 27** |
| ZAAL / VLOER | 8px → **11px** | 73% → **10%** | 32 van 32 → **0 van 32** |
| journey-toren | 5px → **12px** | 64% → **0%** | — |
| spatial command | 5px → **12px** | 90% → **0%** | 3 van 9 → **0 van 9** |

En tien grijstinten die tussen 2,48:1 en 4,55:1 stonden, zijn opgehoogd tot
minstens 4,6:1 — gerekend tegen `#111`, de lichtste ondoorzichtige grond in de
schil. De eerste poging rekende tegen de donkerste grond en liet er zes staan op
4,36. De merkkleur `--burgundy-on-dark` is niet aangeraakt: die draagt hier een
rand en geen tekst.

  **Wat hier eerst ten onrechte stond, en waarom het hier blijft staan.** Deze
  regel meldde ook dat één tik op een bon de scrollpositie 5.182 pixels weggooit
  doordat het hele bord opnieuw wordt getekend. Dat is bij nameting onjuist
  gebleken: die verschuiving was de `scrollIntoView` van het meetscript zelf, en
  onder een zuivere meting schuift zowel de oude als de nieuwe versie 0 pixels —
  Chrome verankert de scroll zelf bij een DOM-wissel. Het bon-voor-bon bijwerken
  is er toch gekomen, maar op een ander argument: sinds het bord zichzelf
  ververst, zou een volledige `innerHTML`-wissel tachtig DOM-knopen slopen en
  herbouwen bij elke tik van elke collega. De les hoort erbij: een getal uit een
  meetscript is pas een feit als het script zelf ook is nagerekend.

**1. Cadans: terugrekenen vanaf het serveermoment.** *Gedaan.* Vandaag rekent de keuken
vooruit ("deze bon loopt 14 van 12 minuten"). Choreografie rekent terug: doel
19:42 → entrecote starten 19:26, zeebaars 19:31, risotto 19:32, passcontrole
19:40. Dit is de kleinste verandering die het verschil tussen registreren en
regisseren echt maakt, en hij kan bovenop `bereidingsMinuten()` zonder één
bestaand veld te breken.

**2. Stoel en gezelschap.** *Gedaan.* De bediening zet stoelen aan tafel, wijst
regels toe of terug naar de tafel, en de stoel reist mee tot op de bon bij de
pas — de runner leest een naam, geen nummer. De gastendeur en de bedieningsdeur
komen op dezelfde `deelnemers` uit; wie via de QR aanschuift staat op het
zaalscherm, en wat de bediening op zijn naam zet ziet hij op zijn telefoon.
**2b. De verdeling deelt nu één rekensom.** *Gedaan.* Die stond in
`kern/gast/verdeling.js` en was daarmee alleen bereikbaar voor wie zelf de QR
scande; de bediening had één knop (`perPersoon: n` — door drieën en klaar)
terwijl de gast op zijn telefoon al per product, per persoon of op percentage
kon verdelen. Eén tafel, twee antwoorden op "wie betaalt wat". De rekensom staat
nu in `kern/horeca/verdeling.js` en beide deuren gebruiken hem; een toets legt
de twee antwoorden naast elkaar en eist dat ze identiek zijn.

Wat daarbij uit elkaar is gehaald en uit elkaar moet blijven:

- **Splitsen** (`horeca/schuif.js`) knipt één rekening in twee rekeningen — de
  tafel gaat uit elkaar. **Verdelen** laat het er één en spreekt alleen af wie
  welk deel betaalt. Twee handelingen met bijna dezelfde naam; door elkaar halen
  levert een rekening op die twee keer bestaat. Beide blijven bestaan, want ze
  beantwoorden verschillende vragen.
- **Besteld** en **betaalt** zijn twee bedragen per stoel en staan allebei op
  het scherm, elk met hun eigen woord. Wie €46 bestelde kan €80,67 betalen omdat
  de fles voor de tafel over iedereen gaat. Dat door elkaar halen is precies
  waar een tafel ruzie over krijgt.
- **Het spoor draagt wie het deed.** Een verdeling van de bediening staat op
  haar naam en niet als "gast".

**3. Claim op uitgifte.** *Gedaan.* Een complete gang die bij de pas staat, is
een draagtaak met een mens eraan: oppakken, loslaten, overnemen, en de hele gang
in één tik uitgeven. Zonder die claim lopen er twee mensen naar tafel 8, of
geen — precies de fout die de gastverzoeken al eerder hebben opgelost, met
dezelfde twee knoppen. `kern/horeca/pas.js`, en op het scherm boven de
regielijst, want daar loopt de tijd doorheen: eten dat klaar staat wordt koud.

Vijf dingen liggen daar vast:

- **Alleen een complete gang staat op de pas.** Een halve gang is geen taak, en
  hem oppakken wordt geweigerd mét wat er nog in de keuken staat. Dat is de hele
  belofte van gangregie.
- **Een claim is van één mens.** De tweede hoort wie hem heeft en hoe lang al —
  de claim wordt nooit stilzwijgend afgepakt.
- **Claimen vinkt niets af.** De borden blijven op `klaar` tot een mens uitgeeft
  (grens 4 hieronder).
- **Overnemen is een eigen handeling**, met beide namen erin en in het logboek.
  Er staat géén tijdslimiet waarna het systeem een claim zelf laat vallen: dat
  zou een verzonnen getal zijn, en het zou de claim juist wegnemen wanneer het
  druk is. Wat er wél staat is hoe lang hij loopt — een feit waar een collega op
  mag handelen.
- **Loslaten kan alleen wat van jou is**, of door een manager die een tafel moet
  deblokkeren.

*Dat is inmiddels gedaan:* de bar heeft sinds 23 augustus 2026 een eigen
werkstand — zie punt 4b hieronder.

**3b. De rekening kan eindelijk ook terug.** *Gedaan.* Er waren achttien
endpoints zonder scherm; vijf daarvan heeft een bediening elk uur nodig, en het
scherpst was `rekening/regel/weg` — je kon iets op een rekening zetten en er
niets meer af halen. Nu staan `regel/weg`, `verplaats`, `voeg-samen`, `korting`,
`fooi` en `oninbaar` op het zaalscherm (`horeca/rekeningacties.js`), met de
regels van de kern zichtbaar in plaats van verborgen: korting vraagt zijn reden
vóóraf, fooi wordt nooit voorgevuld, samenvoegen zegt het bedrag hardop terug, en
oninbaar staat apart onderaan omdat het geen administratieve handeling is. Van
achttien naar twaalf endpoints zonder scherm.

**4. PDA SERVICE als eigen werkstand — af.**

`/apps/horeca-pda.html` beantwoordt de vraag van deze werkstand: *wat is mijn
eerstvolgende handeling?* Alle andere horecaschermen zijn per TAFEL of per
STATION geordend; dit is het enige dat per HANDELING is geordend, en dat is een
andere vraag — de stand is per tafel, de handeling is per mens.

**De hele kunst zit in de volgorde, en die is geen score.** Een lijst die
"urgentie 82" naast "urgentie 74" zet, verzint een weging tussen dingen die niet
in dezelfde eenheid staan — een mening die eruitziet als een meting (grens 7).
In plaats daarvan wordt elke taak vergeleken met een grens **die al bestond**:

| soort | grens | waar hij vandaan komt |
|---|---|---|
| verzoek | 3 tot 12 min, per soort | `SOORTEN[soort].oudNa` in `kern/gast/verzoek.js` |
| pas | 2 min | `PASMARGE` in `kern/horeca/cadans.js` |
| belofte | het serveermoment zelf | de afspraak met de gast |
| opnemen | **geen** | er is er nergens een |

De lijst is daarom **twee lijsten**, en dat is de belofte zelf. *Nu* bevat alleen
taken die over zo'n grens zijn, geordend op hoeveel minuten eroverheen — dus een
"er is iets niet goed" van tien minuten (grens 3) gaat vóór een "mag dit weg?"
van achttien (grens 12). *Ook open* bevat de rest, op minuten en zonder rangorde,
want daar is niets aan gemeten. Liever twee eerlijke lijsten dan één lijst met
een verzonnen getal erin.

De grenzen worden **geleend en niet nagemaakt**: een tweede tabel met dezelfde
getallen loopt uiteen op de dag dat iemand er een aanpast. `test/horeca-werklijst.test.js`
houdt dat vast, en ook dat er nergens een score op een taak of een telling per
medewerker staat (grenzen 5 en 7).

**De modus is een lens en geen recht.** Bediening, runner en alles filteren welke
soorten je ziet; ze veranderen niets aan wat je mag. Wie de PDA opent is al
ingelogd als medewerker van deze zaak, en daar zitten de rechten. Een modus die
iets zou afschermen, was een tweede rechtenmodel — precies wat `CONCERN.md`
verbiedt. Een onbekende modus valt daarom terug op *alles* en verbergt nooit
stilletjes werk.

**De wijk is een tweede lens, naast de modus** — en met opzet een andere. De
modus filtert op SOORT werk (verzoek, pas, belofte); de wijk op WIENS tafel het
is. Ze samenvoegen zou "runner in mijn wijk" onmogelijk maken, en dat is juist
een bestaande werkstand.

Een wijk mag werk **verdelen** en nooit **verbergen**. Dat is geen slogan maar
vier regels, elk met een toets (`kern/horeca/wijk.js`, `test/horeca-wijk.test.js`):

1. **Een tafel die in geen enkele wijk zit, is van iedereen.** Wie hem vergeet in
   te delen, verliest hem niet — anders zou de eerste vergeten tafel de laatste
   zijn die iemand ziet.
2. **Een wijk die niemand draagt, is van iedereen.** Iemand klokt uit of vergeet
   zijn wijk te nemen: dan valt het werk terug naar de ploeg in plaats van in een
   gat.
3. **Een tafel hoort bij hoogstens één wijk**, en verhuizen gebeurt zichtbaar —
   twee wijken op dezelfde tafel geven twee antwoorden op "van wie is dit".
4. **Een lijst die filtert, zegt hoeveel hij niet toont.** Een filter dat zwijgt
   over wat het wegliet, is een filter waarin werk verdwijnt.

Indelen is manager-werk; **nemen en loslaten doet de bediening zelf**, aan het
begin en het eind van een dienst. Ook een manager pakt een wijk niet
stilzwijgend af — hij kan hem wel vrijmaken. Dat is dezelfde vorm als de claim
op de pas, en om dezelfde reden.

**Het wijkhoofd staat er als blok en niet als vierde knop.** *"Wie heeft ons nú
nodig, en hoe verdelen we dat"* is een andere vraag dan *"wat moet ik nu doen"*,
en een knop die iets heel anders toont dan de drie ernaast leert niemand kennen.
Het wijkbeeld telt per wijk hoeveel open werk er is en wie hem draagt — over
**alle** taken, ook die de wijklens wegfilterde, want anders zou een wijkhoofd de
drukte van een collega niet zien. Het getal hoort bij de **wijk** en niet bij de
mens: er komt geen ranglijst op medewerkers (grens 5); de naam staat erbij zodat
je weet wie je moet aanspreken, niet om te vergelijken.

**De host is de vierde modus, en werkt op een vijfde bron.** De werklijst kende
vier: een gastverzoek, de pas, een gebroken belofte en een tafel zonder
bestelling. Een host werkt op de **aankomststroom** — een Arrival Pass draagt
beloften, en sommige wachten expliciet op een mens: een toegankelijke route, een
allergiebriefing voor de keuken, een bijzonder moment. Die stonden er al jaren;
wat ontbrak is dat ze op een werklijst kwamen.

De grens is het **afgesproken aankomstmoment zelf**, en die is niet verzonnen:
de gast heeft een tijd gekregen en die staat op de pass. Een belofte die nog
openstaat terwijl de gast al binnen is, is een ander soort te laat dan een die
nog twee uur heeft. `wacht` telt vanaf de aanvraag, `grens` is de tijd tussen
aanvraag en aankomst — dus `over` is precies hoeveel minuten geleden de gast er
had moeten zijn terwijl wij nog niets hadden afgetekend.

De open beloften **reizen mee met de taak**: een host die niet ziet wélke belofte
wacht, moet eerst een ander scherm openen, en dan is dit geen werklijst maar een
verwijzing. En er staat **één knop per belofte**, niet één voor alle: "persoonlijk
gecontroleerd" betekent dat iemand het werkelijk heeft gedaan, en een knop die er
drie tegelijk afvinkt maakt van die zin een formaliteit. Wat al berekend is
(operationele capaciteit) wacht op niemand en staat er dus niet bij.

**Twee vensters, één scherm.** De werklijst zegt WAT er moet gebeuren; de tafel
is waar het gebeurt. Ze wisselen elkaar af en staan niet naast elkaar: op een
telefoon in één hand is twee kolommen geen ontwerp maar een compromis. Daarmee
sluit de PDA de hele keten uit de brief — ontvangen, opnemen, gangen sturen,
ophalen, oplossen, afrekenen.

Vier dingen liggen in dat tweede venster vast:

- **De prijs komt van de kaart en niet van het scherm.** Elke bestelling gaat als
  `itemId` naar de server, die naam, prijs en station uit `kern/horeca/kaart.js`
  haalt — dezelfde kaart die de gast leest. Zou de PDA de prijs meesturen, dan
  bepaalt een telefoon wat een biertje kost. Vrij typen blijft kunnen: een
  special is echt werk, geen misbruik.
- **Uitverkocht wordt getoond en niet verborgen.** De gastdeur laat zulke items
  niet kiezen; de bediening hoort te zien dat iets op is en mag na overleg met de
  keuken alsnog aanslaan. Wegfilteren maakt van "op" een geheim.
- **De context wordt één keer gezet en daarna getikt.** Gang, stoel en allergie
  staan bóven de kaart, niet in een dialoog per gerecht. Wie voor elke tik drie
  schermen door moet, typt het straks op een blocnote — en dan weet het systeem
  niets meer.
- **Gang vrijgeven blijft een aparte handeling.** Er wordt niets automatisch
  doorgestuurd; de zaal bepaalt het tempo van het diner, de keuken dat van de
  bereiding.

**Splitsen en verdelen blijven op het zaalscherm.** Dat is een gesprek aan tafel
met meerdere mensen erbij, en dat hoort niet op een telefoon in een broekzak.

**De kaart is verhuisd naar de kern** (`kern/horeca/kaart.js`). Hij stond in
`routes/gast/tafel.js` en werd aan de kern gehangen; toen de bediening hem nodig
had, bleek hij aan de verkeerde kant van de domeingrens te staan. Niet de grens
opgerekt maar het begrip verplaatst: een kaart is een eigenschap van de ZAAK, en
beide deuren zijn lezers (`test/horeca-kaart.test.js`).

**4b. BAR als eigen werkstand — af.** Een drankgang was gewoon een gang met
station `bar`, dus stond hij tussen de gerechten op het keukenbord. Een barman
die soep op zijn bord ziet staan, gaat dat bord niet lezen.

**Een bar is geen keuken met andere gerechten.** Een keuken groepeert op GANG —
een gang gaat samen de deur uit. Een bar groepeert op twee assen tegelijk die
met elkaar vechten:

- **de ronde** — vier mensen proosten samen, dus een ronde moet samen landen;
- **de stapel** — drie gin-tonics over twee tafels zijn één handeling achter de
  bar: één keer de gin pakken, drie glazen naast elkaar.

`kern/horeca/bar.js` lost die botsing **niet** op met een algoritme, want dat zou
een volgorde verzinnen. Het toont ze allebei: de golven (per tafel, oudste eerst)
en de stapel (dezelfde drank over alle open golven, alleen wat nog gemaakt moet
worden). De barman ziet wat er moet en wat er samen kan, en beslist zelf —
dezelfde grens als de drukterem.

Wat er bewust **niet** in zit:

- **Geen grens op hoe lang een drankje mag staan.** IJs smelt en schuim zakt, dus
  die grens is echt — maar hij is nergens vastgelegd, en hem hier verzinnen zou
  een getal maken dat niemand gemeten heeft. Wat er wél staat is hoeveel minuten
  het eerste glas al op de rest van zijn ronde wacht (`staat`). Een complete
  ronde wacht op een drager en niet op zichzelf; die staat op de pas, zodat
  hetzelfde wachten nooit twee keer geteld wordt.
- **Geen alcoholcontrole.** De kaart weet welk item alcohol bevat, de regel niet;
  de leeftijdsregel woont in `kern/gast/beleid.js` en de controle aan tafel is een
  menselijke handeling. Een half vlaggetje op het barbord zou de indruk wekken
  dat de bar het bewaakt, en dat is erger dan niets.
- **Geen tweede orderstaat en geen tweede deur naar "klaar".** Aanzetten en klaar
  melden gaan over `/keuken/stand`, precies zoals bij de keuken.

Eén ding ging hier meteen mis en is de moeite waard om te onthouden: de teller
zei *"glazen te maken"* en telde **regels**. Een regel "2× gin-tonic" is één
regel en twee glazen. Een getal dat iets anders telt dan zijn label zegt, is
precies de fout die grens 7 verbiedt — en geen van de eerste toetsen zag het; de
browsertoets viel erover.

**4c. Bereidingsstappen — af.** De keten in dit document loopt `bestelling →
gang → gerecht → bereidingsstappen → station`, en die ene schakel was er niet.
Een regel droeg één station en één norm, dus rekende de cadans één startmoment
terug. Voor een tournedos die drie minuten koud gemarineerd wordt, acht minuten
grilt en drie minuten saus krijgt aan de warme kant, is dat één moment voor drie
plekken — en dan begint de grill te vroeg of de sauzier te laat.

`kern/horeca/stappen.js` legt per gerecht een geordende lijst stappen vast, elk
met een station en een aantal minuten. Drie dingen liggen daarbij vast:

- **De norm is de som van de stappen**, en er staat geen tweede getal naast. Een
  eigen bereidingstijd naast stappen zou uiteenlopen zodra iemand er één aanpast,
  en dan plant de keuken met het ene getal terwijl het bord het andere toont.
- **Geen stappen is geen fout.** Verreweg de meeste gerechten zijn één handeling;
  wie niets invult houdt exact het oude gedrag — de eigen tijd van de zaak, en
  anders de standaard van het station. Wissen valt terug; het wordt nooit nul.
- **De stappen lopen na elkaar, niet parallel.** Twee dingen tegelijk doen kán in
  een echte keuken, maar dat is een keuze van de kok en niet iets wat een plansom
  mag aannemen — aannemen dat het parallel gaat, maakt de belofte aan de gast
  korter dan hij is.

De cadans geeft elke stap zijn eigen aanzetmoment, teruggerekend vanaf de pas; de
eerste stap begint precies waar het gerecht zonder stappen ook zou zijn begonnen.
Ze staan als genummerde lijst op de keukenbon, met station en tijd
(`test/horeca-stappen.test.js`, en de browsertoets kijkt of ze het scherm halen —
een rekensom die niemand ziet, is geen functie).

**En sinds dezelfde dag stuurt een stap ook het stationsbord.** Een gerecht staat
op het bord van **elk** station dat eraan werkt — een tournedos met een grill-stap
die alleen op het warme bord stond, was precies de fout die de stappen moesten
oplossen: de grill wist niet dat hij hem moest aanzetten. Elk station ziet daarbij
**zijn eigen stap** (wat, hoeveel minuten, de hoeveelste van hoeveel, waar het
vandaan komt en waar het heen gaat), en de belasting van een station is de som
van zijn eigen stap-minuten — de grill draagt acht minuten van een tournedos en
niet veertien.

Eén regel maakt dat veilig: **alleen het laatste station zet de stand.** Daar
verlaat het gerecht de keuken richting de pas. Zou de grill "klaar" mogen melden
terwijl de saus nog moet, dan staat er een bord bij de pas dat niet af is. De
andere stations zien geen knoppen maar wél wie het afmaakt — geen stilte, maar
een antwoord.

Er staat nergens welke stap *nu loopt*. Stappen worden niet afgevinkt: dat zou
een tweede orderstaat zijn naast de stand van de regel. Wat er staat is het plan;
de kok ziet zelf waar hij is.

Twee bestanden gingen bij deze plak over de 10 kB-grens en zijn geknipt op een
echte naad, niet op een regelnummer: `cadans-doel.js` (de pure rekensom: wanneer
hoort een gang op tafel, en in welke baan valt een gerecht) naast `cadans.js` (de
projectie daarvan over de rekeningen), en `keuken-bon.js` (hoe een bon eruitziet)
naast `keuken.js` (hoe het bord zich gedraagt).

**5. Venue Edge** — *af.* De serverkant lag er al; de kassa was de eerste client
(5a), de PDA de tweede (5b), en de zaal en de bar volgden met iets anders dan
een wachtrij (5c).

**5b. De PDA zonder lijn — af, en de keuze is het interessante deel.**

Een kassabon is **één** verzoek; een rekening leeft over tientallen aanroepen —
openen, regel, regel, stoel, gang vrijgeven, betalen. Opnieuw versturen lost daar
niets op. De uitweg is dan ook niet *alles* offline maken maar **kiezen**, en die
keuze volgt uit één vraag: *wat is er kwijt als het misgaat?*

| handeling | zonder lijn |
|---|---|
| **opnemen** | **de bestelling is weg.** De gast heeft besteld, de bediening liep naar het scherm, en er staat niets. Het enige dat een avond werkelijk breekt |
| gang vrijgeven | zinloos: het keukenscherm is óók offline. Zodra de lijn terug is geeft de zaal hem vrij — met de kennis van dát moment, wat beter is |
| standen zetten | idem: de keuken die het bord zou lezen, is er niet |
| verzoeken | de telefoon van de gast is ook offline; er komt niets binnen |
| betalen | raakt geld en een tweede weg waarlangs het beweegt. Een eigen besluit, geen bijvangst |

Dus doet `apps/horeca/edge.js` **één** ding: een bestelling die zonder lijn is
opgenomen, blijft op het toestel en gaat als geheel weg zodra de lijn terug is.
Drie dingen maken dat veilig:

- **De kaart wordt op het toestel bewaard** zodra er wél verbinding is. Zonder
  kaart is een offline-rij een vangnet onder een trapeze die er niet is. Wat je
  ziet kan de kaart van vanochtend zijn, en dat staat er ook bij.
- **De allergie reist mee**, en dáárom kent `offline/sync` nu twee soorten. Een
  *verkochte* bardoos landt als `uitgegeven` (er valt niets meer te maken); een
  *opgenomen* bestelling landt als `besteld`, mét gang, station, stoel en
  allergie. Zou hij als geserveerd binnenkomen, dan is er een bord "geserveerd"
  dat niemand heeft gemaakt — en is de allergie een veld op een bon die niemand
  meer leest.
- **Er wordt niets vrijgegeven en niets betaald.** De bestelling landt op de
  rekening en blijft daar tot de zaal hem doorstuurt.

**De rij zelf is nu gedeeld** (`shared/wachtrij.js`). Toen de horeca er ook een
nodig had waren er twee mogelijkheden: een tweede rij schrijven, of erkennen dat
"werk dat niet weg kon" overal hetzelfde probleem is. Twee rijen lopen uiteen op
de dag dat iemand er één repareert. De kassa draait sindsdien op dezelfde
mechaniek, en beide browsertoetsen bewaken hem.

**5c. De zaal en de bar: samenvoegen in plaats van herhalen.**

De kassa en de PDA sturen een **pakket** opnieuw: een bon, een opgenomen
bestelling. Dat werkt omdat zo'n pakket iets **nieuws** is — het bestond nog
niet, dus het kan niet botsen. De zaal en de bar doen iets anders: daar wordt
niet opgenomen maar **bewerkt** — een gang vrijgeven, een glas op klaar zetten.
Tussen het moment van de handeling en het moment van aankomen kan een collega
hetzelfde bord al verder hebben gezet, en een pakket dat blind wordt afgespeeld
zet dat dan terug.

Dus is de regel niet *herhaal* maar *voeg samen*, en er is precies één regel die
dat veilig maakt (`kern/horeca/samenvoegen.js`):

> **Een stand gaat nooit achteruit.**

De standen vormen een ketting — besteld, gestart, bereid, klaar, uitgegeven — en
die loopt maar één kant op. Een bord dat is uitgeserveerd kan niet weer "klaar"
worden. Komt er een offline-handeling binnen die terug zou zetten, dan gebeurt er
niets **én dat wordt gemeld**: het toestel hoort te weten dat zijn plaatselijke
werkelijkheid het heeft verloren. Stil laten vallen zou betekenen dat een
medewerker denkt iets te hebben gedaan wat nooit is gebeurd — precies de fout
waarvoor een offline-laag bestaat.

Twee handelingen gaan langs deze weg, en beide **altijd**, ook als er gewoon
verbinding is:

- **een glas aanzetten of klaar melden** (bar) — een barman kan niet eerst
  uitzoeken of het netwerk het doet, en een glas dat "klaar" is gemeld maar nooit
  aankwam, is een glas dat niemand komt halen;
- **een gang vrijgeven** (zaal) — een PDA in een dode hoek van de kelder is geen
  storing van de zaak: de keuken kan online staan terwijl het toestel dat niet
  is, en dan hoort de gang aan te komen zodra de bediening weer in bereik loopt.
  Vrijgeven is idempotent: wat al vrij is blijft vrij, en dat is "al-gedaan" en
  geen fout.

Wat er met opzet **niet** in zit: **geld** (korting, fooi, splitsen, betalen) —
niet omdat het moeilijk is, maar omdat een tweede weg waarlangs geld beweegt een
besluit is en geen bijvangst. En **een regel van de rekening halen**: dat mag
alleen zolang de keuken er niet aan begonnen is, en juist dát is wat een offline
toestel niet kan weten — zijn beeld is per definitie oud.

**5a. De kassa zonder lijn — af.** Een bon die niet weg kon ging verloren; nu
staat hij in de wachtrij van dat toestel, zichtbaar in een strook boven het
werkvlak, en gaat hij vanzelf weg zodra de lijn terug is.

Het gevaarlijke deel zat niet in de wachtrij maar in de HERHALING, en dat is
eerst gerepareerd. `pos/sale` gaf de meegestuurde `idem`-sleutel alleen door aan
RTG Pay, en dan nog alleen bij method `rtgpay`: contant en pin kenden helemaal
geen herhaling. Twee keer versturen gaf twee bonnen, twee keer voorraadafboeking
en twee facturen. De kassa stuurde de sleutel al jaren mee en niemand keek ernaar.
Nu staat het HELE verzoek binnen `kern/kassa/herhaling.js`, op dezelfde
machinerie als het geld (`lib/idem.js`), inclusief de binding aan het verzoek:
dezelfde sleutel met een ander bedrag is een 409 en geen stille "gelukt".

Vier regels die de wachtrij dragen, elk met een mutatietoets erachter:

- **De sleutel wordt één keer gemaakt**, bij het afrekenen, en reist mee de rij
  in. Wie hem per poging ververst heeft geen vangnet maar een omzetverdubbelaar.
- **RTG Pay wacht nooit.** Contant ligt in de la en pin gaat buiten ons om; een
  betaalcode moet op het moment zelf gecontroleerd worden.
- **Een geweigerde bon loopt vast en gaat niet rond**, mét de reden in beeld.
  Een 502/503/504 van een tussenlaag telt daarbij als storing, niet als oordeel.
- **`at` blijft de tijd van aankomst.** Het moment van de kassa reist mee als
  `offlineVanaf` en staat op de bon, maar bepaalt niets — anders kiest een client
  op welke dag zijn omzet valt.
- **Een bon hoort bij de zaak waar hij is opgesteld.** De rij staat op het
  toestel, de zaak komt uit het token; wordt er tussendoor bij een andere zaak
  ingelogd, dan blijft de bon staan tot iemand weer bij de eigen zaak inlogt.

Bewezen in een echte browser (`test/kassawachtrij.e2e.js`), inclusief het geval
dat ertoe doet: het verzoek kwam aan, het antwoord verdween onderweg, de
wachtrij stuurde hem opnieuw — en er staat één bon.

**6. Action receipts en de rechtenlaag van Rahul — af.** De horeca kende twee
rechten: `supplierAuth` (bent u van deze zaak) en `managerOnly` (bent u de baas).
Dat is genoeg voor een MENS achter een scherm en veel te grof voor een AI die
handelingen voorstelt. *Mag Rahul dit* is namelijk geen vraag over wie hij is,
maar over **wat de handeling doet**.

`kern/horeca/rahul-register.js` zet elke handeling in een van vier lagen:

| laag | wat het betekent |
|---|---|
| **verboden** | nooit, ook niet als voorstel. Er is geen instelling die dit aanzet en geen knop die het alsnog goedkeurt |
| **mensbevestigt** | Rahul mag het voorbereiden; een mens bevestigt. Het voorstel verandert niets |
| **mag** | Rahul mag het uitvoeren, met een actiebon |
| **onbekend** | valt terug op *mensbevestigt* — nooit op *mag* |

De zes uit de opdracht staan erin, en wáár ze staan is een besluit. *Een
medewerker beoordelen* en *een alcoholbeperking negeren* zijn **verboden**: bij
de eerste omdat grens 5 zegt dat er geen ranglijst op mensen komt en een
AI-oordeel die ranglijst is met één regel, bij de tweede omdat er geen situatie
bestaat waarin het legitiem is — dus ook geen voorstel. *Een allergie aanpassen*,
*een betaling uitvoeren*, *een voorraadverschil wegboeken* en *een hoge korting
toekennen* zijn **mensbevestigt**.

**"Nooit ongemerkt" is geen belofte maar een eigenschap**, en die komt uit één
plek: de enige weg waarlangs Rahul iets doet, loopt door `rahul-recht.js`, en die
weg schrijft **altijd** een actiebon. Ook bij een weigering — juist dan, want een
poging die niemand ziet is de gevaarlijkste. De bon draagt wat er gebeurde, wie
erachter zat, welke laag gold **en waarom die laag gold**; "geweigerd" zonder
waarom is een muur, met waarom is het een regel die iemand kan aanvechten. Hij is
append-only: er is geen functie die een bon wist of herschrijft, alleen een FIFO
die de oudste laat wijken zodat de opslag begrensd blijft — dezelfde vorm als
`kern/geldbeleid/actielog.js`, en om dezelfde reden.

**Er is geen verzonnen kortingsgrens.** Een "hoge" korting vraagt een bedrag, en
dat bedrag zet de zaak zelf. Zolang het niet is ingesteld vraagt **elke** korting
van Rahul een mens — een drempel verzinnen zou hier een getal maken dat niemand
heeft afgesproken (grens 7), en het scherm zegt dat met zoveel woorden in plaats
van een bedrag te tonen.

**De uitvoerders maken de handeling strenger, niet losser.** Het register was
compleet, de uitvoerders niet: alleen `korting.toekennen` deed werkelijk iets.
Wat er nu bij staat (`rahul-doen.js`) voegt geen vrijheid toe maar controle:

- **`allergie.aanpassen`** zet de allergie én zet de regel terug op
  `bevestiging: 'wacht'`. Dat mechanisme bestond al — een wachtende regel haalt
  het keukenbord niet en staat in de wachtrij tot iemand hem aftekent — en het
  is precies wat grens 1 vraagt: een mens bevestigt, en bij de pas nog een keer.
  Alleen de allergie zetten zou betekenen dat een bord doorloopt op informatie
  die een model heeft aangeraakt.
- **`voorraad.wegboeken`** loopt over `keuken.telling()`, de bestaande deur met
  de naam van wie telde. Een eigen afboeking hier zou een tweede weg zijn
  waarlangs voorraad verandert, en dan klopt de dervinghistorie niet meer.
- **`werklijst.samenvatten`** en **`gang.voorstellen`** zijn regelwerk zonder
  model: de samenvatting komt uit de lijst zelf, het gangvoorstel uit het oudste
  niet-vrijgegeven bonnetje. Vrijgeven blijft een tik van de zaal.

**Twee handelingen krijgen met opzet géén uitvoerder.** `betaling.uitvoeren`
nooit: een mens die een betaling bevestigt, **is** de mens die hem uitvoert — op
het scherm waar betalen hoort. Een tweede betaalweg hierlangs zou een tweede
plek zijn waar geld beweegt (LAT-regel 4). De actiebon legt vast dat Rahul het
voorstelde; de handeling gebeurt waar hij altijd al gebeurde.
`mise.adviseren` voorlopig niet: die rekensom zit binnen in de handler van
`/autopilot`, en hem hier namaken zou een tweede mise-berekening geven.

**En de bonnen staan op een scherm.** Een actiebon die niemand leest is geen bon
maar een logregel; "ongemerkt" gaat over wat een mens ziet. Ze staan daarom op
`/apps/horeca-beheer.html`, inclusief de geweigerde, met de reden erbij en met
één bevestigknop per voorstel — er is bewust geen knop die een stapel in één keer
goedkeurt, want dat is precies hoe een bevestiging een formaliteit wordt
(`test/horeca-rahul.test.js`, `test/horeca-rahul.e2e.js`).

**7. VLOER als eigen werkstand — af.** De zesde en laatste werkstand, en de enige
die een andere vraag stelt dan de vijf ernaast. TAFEL, PDA SERVICE, VUUR en BAR
vragen *wat moet ik nu doen*; REGIE vraagt *loopt de avond*. VLOER vraagt **wie
heeft ons nú nodig, en hoe verdelen we dat** — en dat antwoord is geen takenlijst
maar een verdeling.

De halve vraag stond er al: het wijkbeeld telt per wijk hoeveel er open staat en
wie hem draagt. Wat niet kon, was **herverdelen**, en dat is nou juist het moment
waarop een maître iets nodig heeft: iemand gaat pauzeren, iemand raakt achterop,
er komt een groep binnen.

**Het gevaar zit in het gat.** Een wijk loslaten en hopen dat een collega hem
oppakt, is een tafel die tussen twee mensen door valt — en dat merkt niemand tot
de gast het zegt. Een overdracht is daarom geen *loslaten* maar een **aanbod**,
met vijf regels (`server/kern/horeca/wijk-overdracht.js`):

1. **Alleen wie hem draagt, biedt hem aan.** Een collega trekt een wijk niet naar
   zichzelf toe; dat zou de claim zijn die de wijk juist oplost.
2. **Tijdens het aanbod draagt de aanbieder hem nog.** Pas de aanvaarding
   verhuist de verantwoordelijkheid. Zo bestaat er geen moment waarop een wijk
   van niemand is — en dat is de hele reden dat het een aanbod is.
3. **Alleen de gevraagde aanvaardt.** Een aanbod aan Sanne is geen aanbod aan de
   hele ploeg; anders is het alsnog een wedstrijdje wie het eerst drukt.
4. **Intrekken kan, door de aanbieder of door een manager** — ook door een
   aanbieder die geen manager is. Een aanbod dat blijft hangen omdat de gevraagde
   naar huis is, hoort geen grendel te worden.
5. **Een tafel staat hoogstens bij één iemand uit.** Twee aanbiedingen op
   dezelfde tafel geven twee antwoorden op *van wie wordt dit*, en dan gaan er
   twee of geen. Twee halve aanbiedingen op *verschillende* tafels mogen dus wel
   — vier tafels aan Sanne en drie aan Bram is een normale avond.
6. **Weigeren doet de gevraagde, en alleen die.** Niet de aanbieder (die trekt
   in) en niet een manager: wie namens iemand weigert, laat het journaal iets
   zeggen wat die persoon nooit gezegd heeft.
7. **Een nee komt aan.** Een weigering die alleen een stand in de data is, is
   geen antwoord: hij staat op het scherm van de aanbieder tot die hem heeft
   gezien — niet een tijdje, want wie op dat moment met borden liep, mist een
   bericht dat zichzelf opruimt.

**Een halve wijk overdragen hertekent de plattegrond niet.** *"Neem tafel 6 even
van me over"* is de gewone vorm op een drukke avond, geen uitzondering — maar wie
welke tafels heeft is een besluit van de leiding dat de hele dienst vaststaat.
Drie tafels weggeven door ze naar de wijk van een collega te verhuizen, zou een
handeling van een halve seconde de kaart laten veranderen, en die verandering
staat er morgen nog terwijl de reden ervoor allang weg is. Er is daarom een
**derde laag** (`server/kern/horeca/wijk-leen.js`):

| laag | wat het zegt | van wie, hoe lang |
|---|---|---|
| kaart | welke tafels bij welke wijk horen | de leiding, hele dienst |
| wijkdienst | wie draagt welke wijk nu | de mens, halve seconde |
| leen | wie draagt déze ene tafel nu | de mens, halve seconde |

De leen wint van de andere twee, en dat is geen voorrangsspelletje maar precies
wat *"neem tafel 6 even over"* betekent: staat hij bij allebei, dan lopen er twee
mensen heen of geen. De voorrang staat op de ene plek waar *is deze tafel van
mij* wordt uitgerekend (`vanMij` in `wijk.js`, LAT-regel 4), dus volgen de
werklijst, de wijklens en het wijkbeeld hem vanzelf. Een leen eindigt doordat
iemand hem **teruggeeft** — niet vanzelf en niet na een tijd, want een tafel die
stilletjes terugspringt naar iemand die er niet meer op rekent, is dezelfde fout
als een tafel die tussen twee mensen door valt, alleen later op de avond.
Teruggeven kan door alle drie de mensen die er iets mee te maken hebben: wie hem
leende (*klaar*), wie hem uitleende (*ik kan weer*), en een manager (*opruimen*).

En het getal mag daar niet door gaan liegen: een wijk toont naast zijn drukte
hoeveel daarvan op een uitgeleende tafel staat. *"Serre, twaalf open, Ayla draagt
hem"* terwijl er drie bij Sanne staan, is precies de mening die eruitziet als een
meting (grens 7).

Het scherm (`/apps/horeca-vloer.html`) toont de verdeling met de drukte per wijk,
wat aan míj is aangeboden bovenaan, de antwoorden op wat ík aanbood, de tafels
die uitstaan, de open aanbiedingen, en — bij wie er iets mee kan — het indelen
zelf. Aanbieden gaat via één vorm: aan wie, en welke tafels; niets aanvinken is
de hele wijk, en alles aanvinken óók (alle tafels los uitlenen levert hetzelfde
werk op met zeven keer teruggeven erachteraan). Drie dingen die daar zichtbaar blijven: het getal
hoort bij de **wijk** en niet bij de mens (grens 5), er staat **geen grens** op
hoe lang een aanbod mag staan want die is nergens gemeten (grens 7), en wat van
iedereen is — tafels zonder wijk, wijken zonder drager — komt náár voren in
plaats van weg te vallen.

De drukte per wijk komt uit de werklijst en wordt niet tweede keer geteld: het is
dezelfde som die de PDA toont (LAT-regel 4), in één antwoord en dus op één moment
— uit twee aanroepen samengesteld kan een wijk in de ene helft van het scherm van
Sanne zijn en in de andere van Ayla, precies op het moment dat iemand hem
overdraagt. `test/horeca-wijk.test.js` legt de zeven regels vast,
`test/horeca-vloer.e2e.js` bewijst het hele gesprek tussen twee echte schermen —
aanbieden, nee zeggen met een reden, dat antwoord zien en wegklikken, een halve
wijk overdragen en teruggeven — inclusief dat de wijk tijdens het aanbod op naam
van de aanbieder blijft staan.

**En een aanbod komt aan bij wie loopt.** Wie een wijk aangeboden krijgt, staat
op dat moment met een PDA in zijn hand en niet achter een bureau; een aanbod dat
alleen op een vast scherm staat, komt dus niet aan. Het *aantal* reist daarom mee
in de werklijst en staat op het wijkblok van de PDA, met de weg naar de vloer
erbij. Alleen het aantal: de handeling blijft waar de hele verdeling erbij staat
(`test/horeca-pda.e2e.js`).

## De omzetdag loopt tot de sluiting

**Eigenaarsbesluit van 19 oktober 2026.** De omzetdag van een zaak loopt tot
haar sluitingstijd. Is er geen sluitingstijd ingesteld, dan loopt hij tot
05:00 lokale tijd, in de zone van de zaak (`tijdzone.zaakZoneOfHuis`). Een
kasopmaak om 00:30 telt dus de hele avond, en niet alleen het halve uur sinds
middernacht. Daarvoor rekende De Kassa met de UTC-datum van de bon. Daardoor
brak een winteravond om 01:00 lokale tijd in tweeën, en in de zomer om 02:00.

De regel woont op één plek: `omzetdag()` in `server/kern/tijdzone.js`. Het dagrapport (X)
en de kasopmaak in `routes/supplier/kassa/premium.js` lezen hem daar, het Z-rapport en de
shift-samenvatting (`kern/fiscaal/rapporten.js`) sinds 31 december 2026 ook, en de
weektrend en "omzet vandaag" van de backoffice (`routes/supplier/backoffice.js`)
ook, zodat het dashboard om 00:30 dezelfde dag toont als de kasopmaak. De toets
is `test/omzetdag.test.js`: een verkoop om 23:30 en een om 00:30, met een
kasopmaak om 01:00, vallen op dezelfde dag.

Vandaag geldt voor elke zaak 05:00. De enige sluitingstijd die een zaak nu al
heeft, is `vakUren.tot` van een dienstverlener, en die ligt altijd op de dag
van de opening. Als grens zou hij een ontbijtzaak die om 11:00 sluit haar
ochtend bij gisteren laten boeken. Een sluitingstijd na middernacht bestaat nog
nergens. Komt die er, dan wordt hij de grens in `omzetdag()`; er komt
geen tweede regel ernaast, en zonder overleg ook geen nieuw instellingenscherm.

## De grenzen

*Zoals in elk diepte-document van dit huis: waar een functie botst met een
grens, vervalt de functie.*

1. **Generatieve AI bepaalt nooit of iets veilig is om te eten.** Allergenen,
   kruisbesmetting en dieet komen uit beheerde recept- en allergenendata, of ze
   komen er niet. Een model mag een concept opstellen; een mens bevestigt, en
   bij de pas een tweede keer. Spraak maakt een concept, nooit een verzonden
   handeling.
2. **Een gast is een codenaam.** Personalisatie loopt op de codenaam; de echte
   naam staat in de identiteitskluis (`server/accounts.js`). Geen labels als
   "grote spender", geen waarde-per-gast, geen scherm dat een mens rangschikt op
   wat hij uitgeeft. Dat is vandaag een toets en die blijft staan.
3. **Er komt geen ranglijst op medewerkers.** Een schenkafwijking is een signaal
   voor voorraad, training of materiaal — nooit een automatische beschuldiging
   en nooit een publieke score. Zelfde regel als de progressiegrens elders in
   dit huis: meten mag, afrekenen op mensen niet.
4. **Het systeem vinkt niets zelf af.** "Uitgegeven" is een handeling van een
   mens aan de pas. Een systeem dat zelf afvinkt, maakt van dat woord een lege
   huls. Staat al zo in `horeca/expeditie.js` en blijft zo.
5. **Geen betaling zonder bestaande menselijke controle.** De betaalgrens van
   `GELD.md` geldt hier onverkort: geld verlaat het huis nooit vanzelf.
6. **Een rem toont zijn rekensom en sluit niets.** De drukterem, het tijdslot,
   de bezorgzone: elk nee draagt zijn getal en zijn reden. Een rem die alleen
   "nee" zegt, stuurt de klant naar een ander.
7. **Wat niet gemeten is, wordt niet als getal getoond.** De journey-toren toonde
   een voortgangsring van 12/30/48/64/78% die uit een toestandslabel kwam; met
   zes tafels in beeld stond er zes keer 30%. Ernaast stond "course sync", een
   score van 0 tot 100 die via een verzonnen factor 8 uit een spreiding in
   minuten werd gerekend. Allebei weg. Er staat nu wat te tellen valt: hoeveel
   van de bestelde regels zijn uitgegeven (een breuk mét zijn noemer, en bij een
   tafel die niets bestelde een streepje in plaats van 0%), en hoeveel minuten de
   gerechten van een gang uit elkaar lopen. `test/horeca-journey.test.js` houdt
   het vast en weigert elk veld waarvan de naam op een score lijkt. Dezelfde eis
   geldt voor elke toekomstige "score" — en de gastkant (`kern/gast/order-beeld.js`,
   de servicebalk op `gast.html` en `bestellen.html`) draagt hem nog wél.
8. **Rush Mode mag nooit een veiligheidsgrendel verbergen.** Minder tonen
   betekent minder statistiek, minder instellingen, minder tekst — nooit minder
   allergie, minder bevestiging of minder noodbediening.
9. **Rahul verschijnt niet als chatvenster op elk scherm.** Drie vormen:
   voorspellen, adviseren, uitvoeren. Uitvoeren alleen binnen de rechtenlaag:
   laag risico automatisch en terugdraaibaar, middel bevestigt een medewerker,
   hoog vraagt een manager of vier ogen. Allergenen, voedselveiligheid,
   betalingen en arbeidsbesluiten zijn deterministisch en menselijk — nooit
   modelbesluiten.
10. **Elke uitgevoerde AI-actie draagt een bewijs**: wat is er veranderd,
    waarom, op basis van welke gegevens, wie mocht dit, welk effect werd
    verwacht, wat gebeurde er werkelijk, en kan het terug. Het patroon bestaat
    al in `server/kern/geldbeleid/actielog.js` en hoeft niet opnieuw bedacht.

## Vorm per werkplek

Eén stijl over alle zes werkstanden zou juist onprofessioneel zijn. Dezelfde
kern, ergonomie naar de werkplek — binnen de merkregels van `CLAUDE.md` en
`MATERIAAL.md`.

- **Gast (TAFEL)**: Pearl en Bordeaux, ruimte, rust, beeld uit De Salon.
- **Bediening en manager (PDA, VLOER, REGIE)**: Onyx, warme accenten, sterke
  hiërarchie, één-handbediening, informatie die geleidelijk verschijnt.
- **Keuken en bar (VUUR, BAR)**: maximaal functioneel contrast, grote letters en
  raakvlakken, kleur nooit als enige betekenis, handschoen- en vochtbestendig,
  automatische dag-, nacht- en rushweergave.

De harde ondergrenzen voor VUUR en BAR: **operationele tekst niet onder 13px,
bontekst niet onder 16px, elk raakvlak minstens 44px hoog.** WCAG 2.5.8 vraagt
24px; dat is de wet, niet de maat voor een natte vinger tijdens de spits.

## De meetlat

Niet vergelijken op het aantal functies, maar op de uitkomst van een echte
service. Draai dezelfde piekavond twee keer — gelijk menu, gelijke
bestellingen, gelijke bezetting, dezelfde storingen, dezelfde personeelssterkte
— één keer met het huidige scherm en één keer met de choreografielaag.

| Meetpunt | De lat |
|---|---|
| verloren orders bij netwerkverlies | 0 |
| dubbele financiële boekingen na herstel | 0 |
| onbevestigde allergiewijzigingen | 0 |
| kritieke AI-acties zonder geldig bewijs | 0 |
| bedieningshandelingen per bestelling | aantoonbaar lager dan nu |
| tijd tot eerste drank | per servicetype bewaakt |
| spreiding tussen gerechten van dezelfde gang | structureel kleiner |
| beloofde versus werkelijke gereedtijd | meetbare nauwkeurigheid |
| remakes en misroutes | meetbaar lager |
| dubbel geclaimde uitgiftes | 0 |
| herstelproeven offline→online | 100% gereconcilieerd |
| statische "enterprise"-beloften | 0 |

De laatste regel is de belangrijkste. Dit document is pas waar wanneer er een
meting naast staat, en tot die tijd is het een plan.

**Het instrument staat er sinds 23 augustus 2026** (`kern/horeca/dienstmeting.js`,
zichtbaar op `/apps/horeca-beheer.html`). Het meet geen echte avond — dat vraagt
een zaak, een dienst en iemand die meekijkt — maar het zet per regel neer wat er
werkelijk uit de data komt. En de hele kunst zit in wat het **niet** zegt: van de
twaalf regels zijn er maar een handvol te meten, en de verleiding is om de rest
op nul te zetten. Twaalf groene vinkjes staan mooi. Elke regel draagt daarom een
soort:

| soort | wat het betekent |
|---|---|
| **gemeten** | er staat een getal, met zijn eenheid en de rekensom erbij |
| **uit het model** | nul omdat de data het niet anders *kan* weergeven — een eigenschap van het ontwerp, geen prestatie van de dienst |
| **niet gemeten** | geen bron. Met de reden erbij, zodat iemand die bron kan bouwen in plaats van te vergeten dat hij ontbreekt |

Vandaag: **drie gemeten** (dubbele boekingen, onbevestigde allergiewijzigingen,
kritieke AI-acties zonder bewijs — plus tijd tot eerste drank, spreiding en
beloofde gereedtijd zodra er een dienst is gedraaid), **één uit het model**
(dubbel geclaimde uitgiftes: een claim woont per gang in één veld en twee passen
daar niet in), en **acht niet gemeten**. Twee van die acht zijn een besluit en
geen tekort: *bedieningshandelingen per bestelling* wordt niet geteld omdat een
systeem dat handelingen per medewerker telt een halve stap van een ranglijst
staat (grens 5), en *statische "enterprise"-beloften* is een leesoordeel over
deze tekst — een scherm dat er een getal bij zet, liegt.

Er staat met opzet **geen samenvattend cijfer**. "Negen van de twaalf groen" telt
dingen op die niet in dezelfde eenheid staan en verbergt dat er acht helemaal
niet gemeten worden.

**Een lege avond geeft geen nullen.** Nul complete gangen is niet "spreiding 0"
maar "niet gemeten"; een lege avond is geen perfecte avond. Dat is de fout die
een meetlat waardeloos maakt, en `test/horeca-dienstmeting.test.js` houdt hem
tegen.

## Wat er hierna ligt

*De vier punten die hier op 23 augustus 2026 stonden zijn alle vier af: het
stationsbord per stap, de wijk, de uitvoerders achter de rechtenlaag, Venue Edge
(voor de PDA als wachtrij, voor de zaal en de bar als samenvoeging) en de
rolmodus host. Op 24 augustus 2026 kwamen daar de dienstmeting en VLOER bij; alle
zes de werkstanden hebben nu een eigen scherm. Wat er nu ligt staat hieronder —
en de eerlijkste zin van dit document staat nog steeds onderaan de meetlat: dit
is pas waar wanneer er een meting van een echte dienst naast staat.*

**Een dienst draaien.** Het instrument staat er (zie de meetlat hierboven); wat
ontbreekt is een avond om er doorheen te halen. Alles in dit document is met
toetsen bewezen en met geen enkele dienst. Dat is geen bouwwerk maar een proef,
en hij vraagt een zaak, een avond en iemand die meekijkt. Zolang die er niet is
geweest, staat er bij acht van de twaalf meetpunten "niet gemeten" — en dat is de
eerlijkste zin die dit document over zichzelf kan zeggen.

**Wat de vloer nog niet kan.** De twee dingen die hier op 24 augustus 2026
stonden — weigeren, en een halve wijk overdragen — zijn allebei af (punt 7
hierboven). Wat er daarna lag — een leen kende **geen einde van de dienst** — is
op 11 oktober 2026 half gedicht, en met opzet NIET door de tafel vanzelf terug
te laten springen: een leen eindigt nog steeds doordat iemand hem teruggeeft
(`kern/horeca/wijk-leen.js`). De PDA van de drager toont wat hij van een collega
draagt als vaste regel met een knop om het terug te geven, en wie zijn wijk
loslaat terwijl hij nog geleende tafels draagt, krijgt dat te horen (bewezen in
`test/horeca-leen-dienst.test.js`). De andere helft staat er sinds eigenaarsbesluit 1A (11 oktober 2026): de Vloer
ziet per geleende tafel of de drager er nog is, in drie standen (`ingeklokt`,
`uitgeklokt` na het uitlenen, `niet-gemeten` -- veel zaken klokken niet); het
klok-tijdstip ziet alleen een manager, en de server stuurt het een ander niet
mee -- één regel voor in- én uitklokken (eigenaarsbesluit 11 oktober 2026): een
collega ziet de stand, aanwezig of niet, en het tijdstip wordt aan de bron
weggelaten, ook bij het team in `/api/supplier/horeca/missions`. Dezelfde
bestaande grens geldt voor het zaaklogboek en de klokregels zelf: wie aanwezig is
mag iedereen zien, in- en uitkloktijden en klokregels van collega's alleen een
manager. Waar dat wordt beslist staat op één plek,
`server/kern/leverancier/logboekzicht.js` -- `/api/supplier/state` (logboek en
klokregels van vandaag), de logboekroute, het beveiligingsrooster, de Vloer en de
vloeropdrachten gaan er alle vijf langs. Klokschrijvers markeren hun regel met een
soort uit een gesloten lijst (oudere regels worden herkend aan hun vaste tekst),
en er wordt gefilterd vóór het afkappen op 40, zodat aantal en volgorde niets
verraden (`test/supplier-logboekzicht.test.js`). Ook de volgorde van wie er
binnen is zegt niets: een collega krijgt de aanwezigen op naam en niet nieuwste
inklok eerst, op `/state`, de vloeropdrachten en de ruimteweergave, en het
golfvoorstel breekt een gelijke last voor iedere kijker op naam. Twee
vervolgbesluiten van de eigenaar (11 oktober 2026) gaan langs dezelfde functie.
**1A:** `plekIn` van een bewakersdienst (binnen of buiten de post, met `sinds`)
volgt het inkloktijdstip -- de manager en de bewaker zelf zien het, een collega
ziet alleen DAT iemand op een post staat (`DIENSTKLOKVELDEN`, in het rooster en
het commandocentrum). **2A:** "X logde in" is een beschermde klokgebeurtenis
(soort `klok-inlog`): de manager en de medewerker zelf, die zijn eigen regel
terugkrijgt op `staffId` en nooit op naam. Er wordt niets minder geschreven --
logboek en inlogspoor blijven volledig -- alleen minder geleverd, en een
beschermde regel stuurt zijn `team`-signaal over SSE alleen naar de managers en
de medewerker zelf (`alleenVoor` in `kern/sse.js`), omdat een signaal zonder
zichtbare nieuwe regel een collega het tijdstip verraadt. "Zelf" is altijd het
`staffId` en nooit de naam (twee collega's kunnen dezelfde naam dragen), elke weg
die een werksessie munt schrijft een `klok-inlog` (ook binnenkomen met het
RTG-account en wisselen van werkplek), het CDT-bord van een taxibedrijf geeft
een chauffeur alleen zijn eigen dienst, en het logboek bewaart de beschermde
regels per medewerker naast de gewone, zodat ze geen zichtbare regel wegdrukken
(`test/logboekzicht-eigen.test.js`). Drie besluiten later op dezelfde dag gaan langs dezelfde
predicaten, in `server/kern/leverancier/personeelzicht.js`. **A1:** aan- en
afmelden op een kant van de keukenlijn is een klokgebeurtenis; wie er NU aan de
lijn staat ziet iedereen, op naam en niet in aanmeldvolgorde. **B1:** een
ziekmelding is gezondheidsinformatie -- een collega ziet alleen dat iemand
vandaag "afwezig" is (geen soort, geen datum), de melding, de logregel en de
verzuimplanning met wat iemand nog kan gaan alleen naar de manager en de
medewerker zelf, en ook de manager krijgt geen omschrijving (een verlofaanvraag
gaat dezelfde weg). **C1:** er is geen algemene online-stip meer; `online` in de
collegalijst staat alleen aan binnen een bestaand gesprek, en nooit met een tijd.
En sollicitaties horen bij de werving: alleen de manager krijgt ze, ook in de
meldingen (`test/personeelzicht.test.js`). Een derde tegenlezing vond de wegen
eromheen, en die gaan nu langs dezelfde plek: de bel van de zaak dwingt aan de
INGANG af dat een beperkte melding (`beperkt: 'werving'` of `'afwezig'`, of een
oude met zo'n titel) alleen de managers bereikt, met een gelezen-vlag per lezer
en een eigen grens per bak; een sollicitatiegesprek staat niet in de inbox van
een medewerker en zijn realtime-signaal gaat alleen naar de managers (een eigen
gesprek van een medewerker alleen naar hem); het beveiligingsrooster geeft een
collega `afwezig: true` en niet de verlofsoort; loonruns, bevindingen,
contracten en aangiftes zijn van de manager; de verzuimplanning toont van een
collega alleen vandaag; de online-stip staat pas aan als BEIDE in het gesprek
schreven, en een oproep of bericht zegt niet op hoeveel toestellen het aankwam
(`test/personeelzicht-routes.test.js`). De vierde ronde sloot nog vier wegen: de
online-stip in een gesprek tussen collega's volgt dezelfde wederkerigheid, de
sollicitatiepost van RTMail staat verplicht op een LEIDINGSPLEK naast het
zaakpostvak -- een plek en geen adres, dus niemand kan ernaar sturen, er een
team van maken of er met een zaakcode mee botsen, en oude post wordt er bij het
opstarten naartoe verhuisd, en elke lezer van het postvak roept zonder vlag
hetzelfde vangnet aan, zodat ook een latere schrijver niets doorlaat -- die alleen
de inbox en de export van een manager kent, en die onder dezelfde
bewaartermijn en juridische bewaring valt als het postvak, een videobelsignaal
(met zijn IP-adressen) gaat alleen naar wie gebeld wordt en de teamkamer alleen
naar wie erin zit, en een pauze seint alleen de manager en de medewerker zelf. Hij telt
hoeveel TAFELS er nog bij iemand staan die al uitklokte. Dat leest de prikklok
van het personeelsdomein via `klokVan` (`kern/personeel.js`) en verder niets: het
besluit staat in NORM.json (`kernGedeeld` 254 -> 255) met wie levert, wie leest
en de begrenzing, en `test/horeca-klokgrens.test.js` zakt zodra de horecakant
meer uit dat domein haalt dan `open` en `laatsteUitklok`, of op een nieuwe
plek het klokboek rechtstreeks leest (drie oudere lezingen staan er als ratel). Uitklokken in de
personeelsapp zegt het nog niet; dat is de koppeling in de andere richting en
valt buiten dit besluit.

**De tweede keten: bezorging** (11 oktober 2026). De tafelproef noemt
bezorging, hotel en club als eigen naden; `scripts/bezorgproef.js`
(`npm run bezorgproef`, en als gewone toets `test/bezorgproef.test.js`) loopt
de eerste: zaak zet de dienst aan, lid bestelt en betaalt vooraf, keuken zet in
bereiding, inpakker pakt in op het bonnummer, bezorger neemt de rit op eigen
naam, vertrekt, deelt zijn positie en meldt bezorgd -- tien schakels, elk gemeten
bij de ONTVANGER (het volgscherm en de meldingen van het lid, het overzicht van
de bezorger). Hij vond twee gebreken die geen losse routetoets zag, en allebei
zaten ze op twee wegen tegelijk (`bezorg/status` en `order/status`): een
levering kon op **bezorgd** zonder ooit te zijn vertrokken -- het lid las "Eet
smakelijk!" voor eten dat nog in de keuken stond, terwijl het vertrek wel een
poort had -- en **dezelfde stand twee keer** gaf het lid een tweede bericht. Beide
zijn dicht in `kern/horeca/bezorgovergang.js`, een regel die beide routes vragen: de
bezorghelft loopt alleen vooruit, een afgeronde levering is geen vertrekpunt, en
een herhaling verandert niets en meldt niets. Een rit met meerdere leveringen
wordt eerst helemaal gekeurd en dan pas gezet, zodat er geen half vertrek meer is.
In dezelfde ronde bleek de **straalzone** dood: `zoekZone` gaf `haversine` vier
losse getallen in plaats van twee punten en las `zaak.lat` waar een zaak `loc`
draagt, dus elk adres viel door naar "geef een postcode op" -- alleen de
postcodezones waren getoetst (`test/horeca-bezorg-club.test.js` toetst nu ook de
straal). Wat de proef niet bewijst: er wordt niet echt betaald, er komt geen
browser aan te pas, en de bezorgzones en tijdsloten (`kern/horeca/bezorglaag.js`)
worden door de ledenbestelling niet geraadpleegd -- dat is een naad die hier
staat en niet is gelegd. De keten staat nog niet in `scripts/ketenvorm.js`.

## Een tafel vooraf betalen (besluit van de eigenaar, 30 december 2026)

Een zaak met een bedrag per persoon vraagt dat bij het reserveren, via RTG Pay,
tenzij zij het uitzet. Zonder bedrag is er geen betaling vooraf, en het
instelscherm zegt dat. Dit vervangt de oude no-showinstelling, die nooit iets inde.

- **Vooraf op het scherm.** De gast ziet het bedrag en de voorwaarden van de
  server en stemt daarmee in. Betaalt hij niet op tijd, dan komt de tafel vrij.
- **De gast komt:** het bedrag gaat van zijn rekening af; wat overblijft gaat terug.
- **Terug:** bij annuleren binnen de bedenktijd van `kern/reservering/beleid.js`, en
  altijd als de zaak weigert, annuleert of niet reageert.
- **Niet gekomen:** de zaak houdt het bedrag. De gast hoort dat, met de weg naar
  een klacht. Een mens beslist daarover.

De regels staan in `kern/reservering/aanbetaling.js`, het geld in
`kern/ervaring/tafel-*.js`, het bewijs in `test/tafel-vooraf.test.js`.

## De echte wauw

Voor de gast: *"Ze wisten wat wij nodig hadden, zonder dat het onpersoonlijk of
opdringerig werd."*
Voor de medewerker: *"Het scherm vertelde niet alles wat er gebeurde — alleen
wat ik nú moest doen."*
Voor de chef: *"De keuken werkte als één team, ook toen alle kanalen tegelijk
binnenkwamen."*
Voor de eigenaar: *"Ik zag een probleem ontstaan, kon de oplossing simuleren, en
kon achteraf precies bewijzen wat er is besloten."*

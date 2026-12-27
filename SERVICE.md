# RTG Service — de laag die de hulplijnen orkestreert

Dit document hoort bij `server/kern/service/`. Lees het voordat je iets bouwt
waarmee een gebruiker om hulp vraagt, of waarmee een medewerker in het dossier
van iemand anders kijkt.

## 0. Wat het probleem NIET was

Het probleem was niet dat RTG geen klantenservice had. Er waren er vier, en ze
werkten elk:

| lijn | voor wie | waar |
|---|---|---|
| Rahul, de AI | RTG Pass | `kern/ai.js` |
| de menselijke concierge | Lifestyle, Business | `kern/lifestyle/`, `routes/office/concierge.js` |
| de ledenbalie | elk lid, via het kantoor | `kern/ledenbalie*.js` |
| RTG Bijstand | organisaties | `kern/command/bijstand*.js` |

Wat ontbrak was een **gemeenschappelijke envelop**: iets dat over alle vier heen
weet wie eraan werkt, sinds wanneer, met welke bevoegdheid, en wat de melder
ziet. En daardoor ontbraken twee dingen die je van buiten meteen merkt: een lid
kon zelf geen zaak beginnen, en een lid kon zelf niet om een mens vragen.

**Deze laag vervangt die vier niet.** Zij blijven bepalen wat iets BETEKENT; een
klacht blijft een klacht van `ledenbalie-zaken.js`, een conciergeverzoek blijft
van `kern/lifestyle`. Service bepaalt alleen wie, wanneer, waarmee, en wat de
melder ziet.

## 1. Het fundamentele object is een Zaak, geen ticket

Een ticket zegt: *persoon → vraag → medewerker → antwoord*. Te klein voor dit
huis, waar het kan zijn: *lid → betaling → zaak → incident → AI → medewerker →
techniek → bewijs → herstel*. Daarom draagt een Servicezaak een **tijdlijn** in
plaats van een status; stand, eigenaar, prioriteit en de vier klokken zijn er
allemaal uit af te leiden. `kern/service/loop.js` is de enige module die die
tijdlijn schrijft — zodra het er twee zijn, is hij een verslag dat meestal klopt.

**Drie soorten die dezelfde infrastructuur delen en nooit in elkaar overlopen:**

- `ondersteuning` — er is een probleem;
- `opdracht` — er is geen probleem, er moet iets geregeld worden (concierge);
- `klacht` — er is iets misgegaan en daar hoort een oordeel over.

Een servicezaak kan opgelost worden terwijl de klacht nog onderzoek, oordeel en
maatregel voor zich heeft. Wie ze samenvoegt, laat "de medewerker was onbeschoft"
verdwijnen op het moment dat de bestelling alsnog geleverd wordt.

## 2. Context weten is iets anders dan gegevens openen

Dit is de belangrijkste grens van de laag, en hij is structureel afgedwongen.

`betrokken` op een zaak is een **verwijzing**: een soort en een code, meer niet.
`verwijzing()` in `kern/service/zaak.js` gooit al het andere weg — een bedrag,
een IBAN, een adres komt er niet in. Dat een zaak over `PAY-829192` gaat mag de
wachtrij weten; wat er in die betaling staat is een aparte vraag met een eigen
reden, een eigen bevoegdheid en een eigen spoor.

Die tweede helft is de **ServiceMachtiging** (`kern/service/machtiging.js`):
zaakgebonden, tijdgebonden, capability-gebonden, met verval als **berekende
toestand** en niet als opruimactie. Zij is de vorm van `kern/command/bijstand.js`
met de zaak als bereik in plaats van de organisatie — en dat er twee zijn is
bewust: bijstand gaat over de omgeving van een klant, met een klant die
uitnodigt en live meekijkt.

Vier dingen zijn daar structureel, niet afgesproken:

1. **een machtiging versmalt alleen** — de doorsnede met wat het team nodig heeft;
2. **verlopen wordt gerekend**, bij elke lezing, uit de klok;
3. **het bereik is de zaak** — een machtiging bij SUP-1 opent niets bij SUP-2;
4. **zwaar werk vraagt een tweede mens**, en nooit de aanvrager zelf.

Het inzagejournaal krijgt daardoor eindelijk de zin die het altijd miste: niet
"medewerker bekeek lid X", maar "medewerker opende de betaalstand omdat SUP-382
over een ontbrekende uitbetaling ging".

## 3. "Ik wil een mens" is een contract

`kern/ai.js` zette voor de RTG Pass hard `needsConcierge = false`. Dat was geen
bug maar de merkregel, eerlijk uitgevoerd. Het gevolg was wel een gebrek: een
RTG-lid kwam via de chat nergens bij een mens uit, terwijl de ledenbalie elk lid
helpt. Er wás een mens, en de melder was de enige die niet bij hem kon.

`kern/service/mens.js` haalt twee dingen uit elkaar die allebei "een mens" heten:

- **De Rechterhand is uitvoering.** Iemand doet iets vóór u. Gekochte dienst,
  blijft bij Lifestyle en Business.
- **Een mens bij een probleem is service.** Geen product maar een ondergrens,
  voor elk lid met een account.

De norm, mechanisch: *iedere identiteit waarvoor menselijke hulp bestaat, moet
die hulp zelfstandig kunnen aanvragen vanuit een kanaal dat zij al heeft.*
`test/servicemens.test.js` houdt dat per pas vast. En wie drie keer vraagt,
krijgt geen vierde afwerende dialoog — dat is een teller, geen stijlvoorschrift.

## 4. De supportbevestiging, en waarom de vaste steuncode het niet werd

`kern/ledenbalie.js` leidt per lid een vaste steuncode af en het baliescherm zegt
"het lid leest die voor uit de app". Alleen: `steuncodeVan()` werd buiten dat
bestand nergens aangeroepen. Geen enkele route liet een lid zijn eigen code zien.
Een beveiligde werkstroom die niet uitvoerbaar is, is erger dan geen.

De oplossing is niet "toon die code dan" — dan heeft elk lid een vaste geheime
supportcode die over een jaar is doorverteld en gescreenshot, en die niets zegt
over wát er mag. In plaats daarvan vraagt de medewerker om een **bevestiging**:
het lid ziet wie er vraagt, voor welke zaak, en wat die persoon daarmee opent, en
drukt zelf. De code blijft als **terugval**: zes cijfers, vijf minuten, één keer,
gebonden aan deze zaak en deze gevraagde bevoegdheden.

Een bevestiging identificeert niemand. Zij bewijst dat wie de app open heeft
akkoord gaat, meer niet — een scan, een code of een tik is geen mens (LINK.md
par. 3). Alles wat echt om identiteit vraagt, blijft een tweede mens vragen.

## 5. Vier klokken, en de vierde is de belangrijkste

`kern/service/klok.js` leidt ze af uit de tijdlijn en houdt zelf niets bij.

- **eerste reactie** — tot RTG inhoudelijk iets terugzei (een statuswijziging
  telt niet: die is voor de melder niet van stilte te onderscheiden);
- **menselijke reactie** — vanaf het VERZOEK, niet vanaf het begin;
- **hersteltijd** — tot het probleem weg was, niet tot het gesprek stopte;
- **wacht op de melder** — en die wordt van de andere drie afgetrokken.

Zonder de vierde meet je de melder. En er staat nooit een getal waar er geen is:
een zaak zonder gemeten reactietijd draagt `{ nietGemeten: true, waarom }` en geen
nul, want een nul die "nog niet gebeurd" betekent, maakt een gemiddelde beter
naarmate RTG slechter werkt.

## 6. Prioriteit wordt berekend, niet gekozen

Vijf termen met een weging, en de opbouw staat er altijd bij — een cijfer zonder
opbouw is een orakel. `P0` is met opzet niet uit termen bereikbaar: dat is een
menselijk besluit. De overschrijving bestaat en eist een reden; een berekening
die niet te overrulen is, wordt omzeild met verzonnen invoer, en dan liegt de
invoer in plaats van dat het oordeel zichtbaar is.

Wat de melder aanlevert zijn **termen** (er ligt iets stil, er staat geld vast),
nooit een prioriteit. Anders meet de wachtrij binnen een half jaar
welbespraaktheid.

## 7. Het patroon: twintig meldingen die hetzelfde zeggen

Als er een storing is, melden twintig mensen hem, en dan werken twintig
medewerkers aan twintig zaken met dezelfde oorzaak. En als hij verholpen is,
hoort niemand van die twintig dat vanzelf. Daar zit de schaalwinst.

`kern/service/patroon.js` kijkt vanaf de **melders** en groepeert lopende zaken
op onderwerp, de soort van het betrokken object en het scherm, binnen een venster
van zes uur en vanaf drie zaken. Wat eruit komt is een **vermoeden**, geen
incident:

- **Het is geen tweede incident.** `kern/command/incident.js` blijft het incident
  van dit huis; dat hangt aan een *vermogen* uit de gezondheidskaart, en de
  melderskant heeft geen vermogen om aan te wijzen. Er komt dus ook geen tweede
  nummerreeks: `bundel()` weigert zonder incidentnummer, en dat nummer komt uit
  RTG Command.
- **Correlatie is geen oorzaak, en dat staat in de uitslag.** Elk vermoeden zegt
  waaróp de groep is gevormd. Vijf mensen die op maandagochtend over hun factuur
  bellen delen een tijdvenster; dat is geen storing. Zonder die zin is de drempel
  een orakel.
- **De machine bundelt niets uit zichzelf.** Een mens bevestigt.

Daarna is het één technische oplossing en twintig melders die vanzelf worden
bijgewerkt. Maar: **een hersteld incident sluit geen zaken.** Ze gaan naar
`inBehandeling` en niet naar `opgelost` — dat een platformstoring weg is, bewijst
niet dat de bestelling van dit ene lid alsnog is aangekomen. Het scherm wordt er
rustiger van om dat wel te doen, en dat is precies de reden om het niet te doen.

## 8. De persoonlijke stand, zonder groen vinkje

Een gewone statuspagina zegt "Payments: degraded performance", en dat is voor
bijna iedereen onwaar in beide richtingen. `kern/service/persoonlijk.js`
beantwoordt een kleinere en eerlijkere vraag: *raakt er op dit moment een bekende
storing een van uw lopende zaken?*

Wat er met opzet **niet** staat is "RTG werkt normaal voor u". Dat zou een
bewering zijn over beschikbaarheid, en die wordt niet per lid gemeten. Het
antwoord bij geen treffer is "wij zien niets dat uw zaken raakt", met de zin
erbij dat dat iets anders is dan dat alles werkt (BESTUUR.md: `niet vast te
stellen` is een eersteklas uitslag naast in orde en storing).

En het houdt twee bronnen uit elkaar die niet hetzelfde zijn: of een storing
verholpen **is** weet RTG Command; wat Service aan de melders heeft **verteld**
staat hier. Een lid dat "hersteld" leest, leest dat wij dat gemeld hebben — niet
dat een meter het bevestigt. Vandaar drie standen en niet twee, met `onbekend`
als eersteklas uitkomst.

## 9. Foutsignalen: 84.000 gebeurtenissen, geen 84.000 zaken

`routes/fout.js` ving browserfouten op en gooide ze weg. Wat er nu gebeurt is
groeperen op een **vingerafdruk** (`kern/service/foutsignaal.js`) — soort,
melding met de getallen weggestreept, bestand, regel — zodat er één regel staat
waar er tienduizend gebeurtenissen waren.

Twee dingen die daar niet in mogen sneuvelen:

- **De vingerafdruk kent geen mensen.** Geen codenaam, geen sessiesleutel, geen
  token. Deze deur staat met opzet zonder inlog open (een fout die het inloggen
  sloopt komt nooit binnen achter een poort die inloggen vereist), dus alles wat
  binnenkomt is van een onbekende. Er wordt geteld hoe *vaak* iets gebeurde, niet
  wie het overkwam.
- **`gebruikers` is `null` met de reden erbij.** Zonder identiteit is dat niet te
  tellen, en een geschat aantal mensen is precies het getal dat later als feit
  wordt geciteerd.

Wie vanaf een kapot scherm om hulp vraagt, laat de medewerker meteen zien dat dit
geen individueel probleem is: `/api/office/service/zaak` geeft de signalen van
dat scherm mee.

## 10. De cockpit, en waarom er geen zoekbalk op staat

`/apps/service.html` is het bureau van de medewerker. Je komt er via de wachtrij
en opent SUP-xxxxxx; er is **geen veld waarmee je een lid opzoekt**. Dat is het
onderscheid met de ledenbalie: die is vrije inzage, met een reden en een regel in
het inzagejournaal, en die blijft bestaan. Deze is zaakgericht, en die twee horen
zichtbaar naast elkaar en niet door elkaar.

Wat het bord toont: het gesprek als tijdlijn links, de zaak rechts (melder als
codenaam, de verwijzing, de vier klokken, de machtigingen, de foutsignalen van
dat scherm), en de handelingen eronder. Toegang vragen gaat via een keuzelijst
met wat het **team** nodig heeft — geen vrij tekstveld, want dan vraagt iemand
iets dat zijn team niet mag en krijgt hij een weigering waar hij niets aan heeft.

**Alles wat het bord beweert, draagt een waarom.** Achter "Waarom?" staat waarop
de prioriteit is uitgerekend, waarom de zaak bij dit team ligt, en — het
belangrijkste veld — wat er **niet** is gewogen. Een zaak op P4 omdat niemand de
omvang inschatte, is iets anders dan een zaak die aantoonbaar klein is.

En het bord **stelt geen oorzaak vast**. Rahul AI herkent een onderwerp, vat de
zaak samen, noemt een controleerbare volgende stap en kan een antwoordconcept
maken. Dat is advies: de medewerker controleert en verstuurt. De signalen,
versie en medewerker die het advies opvroeg staan in de tijdlijn; gesprekstekst
wordt niet nog eens in een AI-log gekopieerd. Een gok in de vorm van een
diagnose is nog steeds precies de bewering die dit huis nergens accepteert.

Twee dingen die de browsertoets blootlegde en die je nergens anders moet
herhalen. Een functie `open()` op het hoogste niveau van een klassiek script
**overschaduwt `window.open`**, die de gedeelde schil gebruikt. En de schil laadt
met `defer` en verbouwt de header, dus `#titel` kan weg zijn op het moment dat je
erin schrijft — stond dat als eerste regel in de renderfunctie, dan sloeg de
TypeError toe vóórdat het werkblad werd gevuld: een dode klik, zonder
foutmelding, die zich als een willekeurige flake voordeed. Sindsdien loopt elke
handeling door een vangnet dat de reden meldt, en raakt het bord de kop alleen
defensief aan.

## 11. De kant van een zaak

Een leverancier, restaurant, vervoerder, gemeente of ontwikkelpartner kon RTG
**nergens** een hulpvraag stellen. Er was wel een zin — `routes/supplier/
abonnement.js` vertelt of er een vaste contactpersoon is — maar geen kanaal: geen
enkele route waarlangs een zaak iets kon melden, en de enige verbinding met het
kantoor (`sseToOffice`) wordt uitsluitend voor order-sync gebruikt. Wat een gast
aan tafel wél had (`routes/gast/verzoek.js`), had een zaak richting RTG niet.

`server/routes/service-zaak.js` is die ingang. Drie dingen die hem eerlijk
houden:

- **Het systeem vraagt niet wie er meldt.** De zaakcode komt uit de sessie
  (`supplierAuth`); er is geen veld waarin een zaak zijn eigen nummer intikt. Een
  zaak die zijn klantnummer moet opzoeken om hulp te vragen, is een zaak die het
  niet doet.
- **De doelgroep wordt door de route gezet**, niet uit het lichaam gelezen. Een
  melder die zichzelf een organisatie mag noemen, routeert zichzelf naar een
  ander team.
- **Een zaak krijgt een mens, niet De Rechterhand.** Die is een gekochte
  pas-dienst en een zaak heeft geen pas. `kern/service/mens.js` heeft daarvoor
  een eigen tabel, en `loop.mensVraag()` leest welke geldt uit de **doelgroep van
  de zaak** — niet uit een parameter, want dat zou een tweede bron zijn die uit
  de pas kan lopen.

De meldersleutel is `zaak-<code>` en niet de kale code: leden dragen `user-<id>`,
en zonder voorvoegsel zou een zaakcode die op een ledensleutel lijkt bij het
verkeerde dossier uitkomen — precies op de plek waar het telt, het filter dat
bepaalt wiens zaken je ziet.

Aan de kantoorkant staat er een **zaakprofiel** bij: code, naam, soort, stad en
de partnerstand. Vijf velden, en met opzet niet `publicSupplier()` — dat is de
klantweergave met menu's, foto's, kamers en evenementen erin, en een medewerker
die een storing onderzoekt heeft daar niets aan. Alles wat daar binnenkomt, is
meteen ook alles wat er in de wachtrij te zien is.

## 12. Hoe goed is deze service, en waarom niet op afhandeltijd

Een callcenter meet *average handling time* en tickets per medewerker. Die twee
belonen precies het verkeerde: wie een zaak snel sluit scoort beter dan wie hem
oplost, en wie doorverwijst beter dan wie doorbijt. Binnen een half jaar meet je
dan hoe snel mensen van een probleem afkomen.

De maat die hier telt is een andere, en hij staat vooraan:

> Hoeveel problemen zijn opgelost zonder dat de melder zijn verhaal opnieuw
> hoefde te vertellen?

Dat is te meten, het is niet te halen door harder te werken, en het is precies
wat deze laag mogelijk maakt — de zaak draagt zijn context mee, dus een
overdracht hoeft geen herstart te zijn. `kern/service/kwaliteit.js` leest het uit
de tijdlijn, en met opzet streng: waar als de melder ná zijn verzoek om een mens
zélf het eerstvolgende bericht stuurde. Wij meten dus niet of hij woorden
herhaalde — dat is niet vast te stellen zonder zijn tekst te wegen — maar of de
**structuur** hem dwong. Een zaak zonder overdracht krijgt geen oordeel (`null`
en niet `false`), anders telt elke zaak zonder mens mee als een succes.

Daarnaast: heropend binnen zeven dagen (die was dus niet opgelost, afgeleid uit
de tijdlijn en niet uit een vlag die iemand vergeet), hoe vaak er om een mens
werd gevraagd (**geen faalgetal** — soms hoort dat gewoon), en de hersteltijd als
**mediaan**, zodat één zaak van drie weken het beeld niet bepaalt.

Vijf dingen staan er met opzet niet in, en dat staat in het antwoord zelf onder
`nietGemeten` — anders vult een medewerker het gat met zijn eigen indruk en gaat
díé rondzingen:

- **afhandeltijd per medewerker** — dat is een ranglijst op mensen, en die maakt
  dit huis nergens;
- **tevredenheid** — er wordt niets gevraagd, dus er is niets te melden; een
  geschat cijfer is erger dan geen cijfer;
- **een samengesteld rapportcijfer** — zes eerlijke getallen bij elkaar geven een
  zekerheid die geen van de zes draagt (`scripts/zekerheid.js` bestaat daarvoor);
- **een percentage zonder noemer** — elke verhouding draagt zijn `van`, want 100%
  van twee zaken is geen 100%;
- **een getal waar er geen is** — onder tien zaken staat er `nietTeZeggen` met de
  reden, geen nul.

## 13. Bellen naar RTG, binnen de app

Een telefoonkanaal vraagt een provider, een nummer, en een telefoonnummer dat de
identiteitskluis verlaat. Geen van die drie is nodig: dit huis heeft al een
belstack tussen leden (WebRTC met ring/accept/offer/answer/ice). Wat ontbrak was
een kant waar RTG **opneemt**.

En het levert iets op wat een telefooncentrale nooit heeft: de zaak ligt ernaast
open. Wie belt, belt niet "RTG" maar over SUP-xxxxxx — met de tijdlijn, de
klokken en de bevoegdheden erbij. Een gesprek komt daarom ook ín die tijdlijn te
staan; anders is het een half uur werk waar later niets van terugkomt. Is er nog
geen zaak, dan wordt er een geopend.

**Bellen is een dienst van de Lifestyle- en Business Pass** — een besluit van de
eigenaar, en het past op de ladder waar De Rechterhand ook op staat.

> **Maar een mens is geen premium-dienst.** Elk lid met een account kan
> zelfstandig een mens vragen; dat is de ondergrens uit par. 3 en die verandert
> hier met geen enkele regel. Wat premium is, is de **stem**. Een RTG-lid krijgt
> nog steeds een mens, schriftelijk, in zijn zaak — en de weigering om te bellen
> zegt dat er ook bij, want "u mag niet bellen" wordt anders gelezen als "u
> krijgt geen hulp". `test/servicegesprek.test.js` toetst beide helften.

Er wordt niets beloofd wat niet gemeten is: geen wachttijd, geen "u bent nummer
drie". Neemt niemand op, dan is het gesprek **gemist** — en dan blijft de zaak
staan met een regel in de tijdlijn en een bericht aan de melder, zodat hij niet
voor niets heeft gebeld. Een gemiste oproep krijgt `null` seconden en geen nul:
wie daar nul wegschrijft, telt gemiste oproepen mee in een gemiddelde
gespreksduur, en dat gemiddelde wordt dan beter naarmate er minder mensen worden
geholpen.

De signalering is een **doorgeefluik** dat niet in het pakket kijkt — een
WebRTC-onderhandeling is geen inhoud — maar wel de richting bewaakt: alleen de
melder van dit gesprek en de mens die opnam komen erin. Dat geldt voor versturen
én voor ontvangen. De rinkel gaat naar wie een baliezetel heeft, en wat het lid
daarna stuurt alleen naar wie opnam (`alleenVoor` in `kern/sse.js`). Tot
22 december 2026 kreeg elke open kantoorstroom alles binnen, ook een sessie die
deze routes met een 403 weigeren; alleen het scherm gooide het weg.

Draait RTG op meer dan één proces (`RTG_SPREIDING`), dan weet het proces van het
lid pas even later wat er op dat van de medewerker gebeurde, terwijl een sein er
meteen is. Opnemen, ophangen, de belrij en een sein vóór het opnemen lezen de
stand daarom eerst opnieuw uit de gedeelde opslag (`ververs` in
`kern/service/gesprek.js`). Opbellen doet dat nog niet; zie par. 13j.

### De schermen, en de meeleesbaan

Het lid belt op `/apps/service-bel.html` (een eigen scherm en geen laatje: een
gesprek moet een navigatie overleven), de medewerker neemt op in de cockpit. De
WebRTC-dans staat één keer geschreven, in `shared/servicebel.js` — twee kopieën
van dezelfde onderhandeling lopen gegarandeerd uit elkaar. Camera en microfoon
gaan langs de **mediapoort** (`shared/media.js`), die vijf verschillende
oorzaken uit elkaar houdt in plaats van ze op "geen toegang" te gooien.

Een medewerker voert per venster één gesprek tegelijk, en de kaart daarvan staat
in de cockpit **naast** het werkblad en niet erin. Een tweede oproep, "Open de
zaak" en elk ander tabblad schrijven het werkblad opnieuw; de ophangknop en het
beeld blijven dan staan zolang het lid aan de lijn is.

Beide kanten dragen een **meeleesbaan** (`shared/meelezen.js`): een tekstbaan
waarin allebei kan worden meegetypt. Bij een hulplijn weegt die het zwaarst —
wie niet kan bellen, houdt anders geen kanaal over waar de rest er wel een bij
kreeg. De regels rijden mee over hetzelfde doorgeefluik en worden **nergens
bewaard**, net als de stem: dat er gebeld is staat in de tijdlijn, wat er gezegd
is niet.

> **Let op: dit is geen ondertiteling.** Wat in de baan staat, staat er omdat een
> mens het heeft getypt. WCAG 1.2.4 wordt hiermee niet gehaald; wat het doet is
> de afhankelijkheid verplaatsen van "kan niet meedoen" naar "kan meedoen als de
> anderen meetypen".

**En dit gesprek heeft de ratel van `check.js` verhoogd, van 8 naar 10.** Die
teller staat er om te voorkomen dat het aantal live media-elementen zónder weg
naar tekst vanzelf oploopt, en hij mag volgens zijn eigen regel alleen omlaag.
Een live tweerichtingsgesprek is per definitie `open`; er is geen indeling
waarmee dit er geen twee zouden zijn. De verhoging staat daarom **uitgeschreven**
in `scripts/check.js` met de reden, met wat het alternatief was (telefonie, dat
voor wie doof is helemáál geen kanaal is en nooit een tekstbaan draagt), en met
het adres van wat hem weer omlaag brengt: een lokaal spraakmodel via
`LOCAL_AI_URL`, de deur die `meelezen.js` zelf openhoudt. Het is een schuld met
een naam, geen getal dat vanzelf groeit.

## 13b. De derde AI-rol, en de enige die iets kan openen

De AI heeft in deze laag drie rollen, en twee ervan vragen niets. De eerste is
de AI die een lid meteen helpt (`kern/ai.js`), de tweede is de AI die een zaak
samenvat voor een medewerker; allebei lezen ze alleen wat de ZAAK zelf draagt,
en dat is geen inzage in een mens.

De derde is de gevaarlijke. Bij "waarom is mijn boeking niet doorgekomen" is het
antwoord niet te geven zonder in de boeking te kijken -- en dat is iemands
gegeven, niet dat van de zaak. Het besluit van de eigenaar is: **dat mag, maar
alleen na bevestiging door het lid.** Dus geen aparte AI-poort en geen stille
dienstsleutel: de AI vraagt langs dezelfde weg als een medewerker
(`kern/service/onderzoeker.js` -> `bevestiging.js`), en het lid ziet dat er een
machine vraagt.

Dat laatste is niet cosmetisch. `ai:` is een voorvoegsel dat **niemand zelf kan
zetten** -- een sessie levert de sleutel van een mens -- dus wat het draagt is
aantoonbaar een machine, en de app leidt daaruit af wat het lid leest ("RTG AI",
plus "dit is een machine, geen medewerker"). Zonder die regel stond er
`ai:onderzoeker vraagt toegang`: een technische sleutel waar een naam hoort, en
niets dat zegt dat er geen mens meekijkt.

Vier grenzen, en alle vier zakken ze in `test/servicezaak.test.js`:

- **de AI vraagt niet uit zichzelf.** De routes zijn die van een medewerker
  (`/api/office/service/ai/mag` en `/ai/vraag`); een machine die bij elke zaak
  standaard om toegang vraagt, maakt van de bevestigingsknop binnen een maand een
  reflex, en dan is die knop niets meer waard;
- **de AI krijgt nooit zwaar werk.** Dat vraagt een tweede MENS, en een machine
  kan die handtekening niet zetten (`machtiging-grenzen.js`) -- dat vooraf
  weigeren is eerlijker dan hem laten wachten op een tekening die nooit komt;
- **de AI leent niet.** Een machtiging op naam van een mens opent voor de AI
  niets, ook al draagt hij exact dezelfde capability;
- **er gaat niets open voor de bevestiging.** `vraagToegang()` levert een
  openstaand verzoek en geen machtiging.

Dit is meteen de eerste plek in deze laag waar `magNu()` een AANROEPER heeft. Tot
hier legde de machtiging toestemming vást maar opende zij niets -- voor een mens
net zo min als voor een AI, en dat is exact "geen capability zonder caller" uit
CONTROLPLANE.md. De eerste echte poort staat naast deze rol
(`zaakstand()` achter `organisatie.stand`).

En de kale ronde vond hier zijn elfde fout: de bevestiging hergebruikt een lopend
verzoek, maar de tijdlijnregel ernaast deed dat niet en schreef bij elke aanroep
opnieuw. Een tijdlijn die volloopt met een handeling die niet gebeurde. Het
hergebruik draagt daarom nu een **vlag** (`hergebruikt`) en geen zin -- een
gedragsgrens die aan een zin in `let` hangt, sneuvelt bij de eerste
herformulering.

## 13c. RTMail als ingang, en wat die keuze kost

Het kanaal `mail` droeg in `klassen.js` de reden "RTMail heeft geen ingang die
post aan een zaak koppelt". Post kwam wel binnen, maar belandde in een postvak
waar niemand een wachtrij van maakt. Dat gat is gedicht: een bericht aan
`hulp@rahultravelgroup.rtg` wordt een Servicezaak
(`kern/service/post.js`).

Het besluit van de eigenaar was dat de melder wordt teruggevonden **via de
identiteitskluis**. Dat is een echte keuze met een echte prijs, en die prijs
staat in de module uitgeschreven in plaats van in een toelichting: de mailingang
wordt daarmee een **leesweg naar de kluis**. Een adres omzetten naar een codenaam
is precies wat de scheiding uit CLAUDE.md tegenhoudt, dus die weg draagt dezelfde
plichten als elke andere inzage — een reden, een regel in het inzagejournaal, en
een aanroeper die te noemen is. Dat de aanroeper hier een systeem is en geen
mens, maakt de regel niet lichter; het maakt hem alleen makkelijker te vergeten.
De journaalregel hangt daarom aan de **opzoeking** en niet aan de zaak: ook als
er geen zaak uit komt is er in de kluis gekeken, en juist die gevallen zijn de
interessante.

**Maar de scherpste vraag is niet de kluis — het is de afzender.** `From:` is
door iedereen te typen. Wie op een vervalste From vertrouwt, opent een zaak op
naam van een ánder lid; die zaak verschijnt daarna in de app van dat lid, met de
tekst van een vreemde erin, en alles wat de behandelaar erover schrijft gaat naar
de verkeerde. Dat is geen ongemak maar een lek. De kluis wordt daarom pas
geraadpleegd als **DKIM of DMARC** de afzender bevestigt. SPF alleen is niet
genoeg: die spreekt over de envelop-afzender en niet over de From die het lid
ziet en die wij opzoeken. Zonder stempel geen opzoeking en geen zaak — en dat
wordt gemeld, niet stil weggegooid, want post die verdwijnt is erger dan post die
geweigerd wordt.

Kennen wij het adres niet, dan komt er geen zaak. Niet uit strengheid: deze laag
kent geen mensen en kan niemand beantwoorden die zij niet als melder kan noemen.
Een wachtrij vullen waar niemand uit komt is erger dan hem niet vullen — dezelfde
regel als in de hulp-la. Het antwoord wijst de weg die wel werkt.

Twee kleinere dingen die er echt toe doen. Het adres staat op **één plek**, om
dezelfde reden als in `kern/rtmail-wie.js`: zodra een tweede bestand uitrekent
welk adres de servicebus is, kijken twee ingangen in een andere bus. En `hulp`
staat nu op de gereserveerde lijst in `kern/rtmail-adres.js` — zonder die regel
krijgt de eerste medewerker die zo heet dit adres als persoonlijk postvak, of
erger: hij slokt de meldingen op die voor de wachtrij bedoeld waren. Precies waar
die lijst voor bestaat.

Twee bestanden zijn hierdoor over de omvangsgrens gegaan en opgeknipt, allebei
op een naad die er al lag: `kern/service/klassen.js` zegt nu wat een zaak *is*
(soort, doelgroep, kanaal, stand) en `kern/service/teams.js` wie eraan werkt --
wie een stand toevoegt raakt het tweede bestand niet aan, en omgekeerd. En
`kern/mailontvanger.js` draagt de ontvangertoets: dat is een *besluit over dit
huis* (wie hier geen postvak heeft, krijgt geen post) en geen stap in de
aannameketen, en beide deuren -- SMTP en HTTP -- stellen dezelfde vraag.

Wat de toetsen **niet** dekken staat er even hard bij: er gaat geen écht
ondertekend bericht door de hele buitenpoort, want daarvoor zou de proef zelf
DKIM moeten kunnen ondertekenen. De keten tot en met de weigering is wel echt
(`test/servicepost.test.js`, laatste toets, over `/api/mail/binnen`); de rest
staat op moduleniveau.

## 13d. Ondertitelen, en de ratel die daardoor omlaag kon

Regel 48 van `scripts/check.js` telde tien live media-elementen zonder weg naar
tekst, en die ratel ging van 8 naar 10 toen bellen erbij kwam. Dat was een schuld
met een naam, en de notitie erbij noemde geen belofte maar een **adres**: een
lokaal model via `LOCAL_AI_URL` dat spraak naar tekst zet zonder het gesprek naar
buiten te sturen. Dat is er nu.

Drie stukken: `kern/spraaktekst.js` (de laag), `routes/spraaktekst.js` (de deur)
en `shared/meeluister.js` (de browserkant). De knop hangt in de meeleesbaan zelf,
dus alle acht gesprekken in dit huis kregen hem tegelijk — bellen met RTG Service,
het gezinsgesprek, bellen met een vriend, de vergaderkamer, het schoolgesprek, de
teamcall, het videogesprek tussen twee leden en de cockpit. Vijf kopieën van
dezelfde knop zouden binnen een maand vier verschillende teksten dragen.

**Iedereen ondertitelt zichzelf**, en dat is geen implementatiedetail: de spreker
beslist zelf of zijn stem door een model gaat, er hoeft nergens een tweede
geluidsstroom te worden afgetapt, en niemand ondertitelt een ander achter zijn
rug. De herkende regel reist daarna over dezelfde seinweg als een getypte regel.

**Waar het geluid heen gaat, eerlijk gezegd:** naar de server van RTG, en daar
naar een lokaal model. Niet naar een browserleverancier, niet naar een derde, en
het wordt niet bewaard. Dat is iets anders dan "het verlaat uw toestel niet", en
dat verschil staat op de knop. De Web Speech API bestaat hier niet: die stuurt het
geluid van het gesprek naar de leverancier, en dit huis draait op codenamen met de
namen in een aparte kluis. Er is geen instelling die dat goedmaakt. En de laag
**wijkt nooit uit**: `kern/ai.js` heeft een uitwijkketen omdat een tekstantwoord
bij de derde aanbieder net zo goed is — geluid is dat niet, dat is de stem van een
lid.

De ratel staat daarmee op **4**. Twee daarvan zijn het Podium en het
SOS-beeld naar het kantoor: **eenrichting**, dus zichzelf ondertitelen helpt de
kijker niets. Daarvoor is een tweede weg nodig — de zender laten ondertitelen — en
bij SOS betekent dat dat het geluid van iemand in nood door een model gaat. Dat
besluit wordt hier niet stilzwijgend genomen.

De andere twee zijn een **overschatting die binnen het uur boven kwam**, en die
staat er liever dan een mooi getal. De ondertiteldeur hangt aan een LEDENsessie,
en `shared/meeluister.js` leest daarvoor `rtg_member_token`. De teamcall van het
personeel en het schoolgesprek draaien op een personeels- of partnersessie; daar
is dat token er hooguit toevallig, want het huis kóppelt een kantoorrol aan een
RTG-account maar dwingt dat niet af. De knop verschijnt daar dus soms wel en soms
niet, en een register mag geen "soms" als "ja" tellen. Wat het weer omlaag brengt
is opnieuw een adres: een ondertiteldeur die élke sessie van dit huis aanneemt.
Dat raakt de authenticatielaag en hoort een eigen ronde te zijn — niet een
haastige toevoeging aan deze.

**Wat het narekenen onderweg vond, en geen toets zag.** De ankers wezen naar de
AANROEP en niet naar de scripttag, dus `teamcall-01.js` "droeg" de tekstbaan
netjes terwijl `personeel.html` en `leverancier.html` `shared/meelezen.js` nergens
laadden — `if (w.RTGMeelezen)` was daar altijd onwaar en de baan verscheen stil
niet. De toets die dat had moeten vangen bestond al, maar droeg een handgetypte
lijst van zes schermen en miste precies deze twee. Nu wordt die lijst afgeleid uit
wie de baan aanroept, en het anker wijst naar de scripttag. Een anker op een
aanroep bewijst een intentie; een anker op de scripttag bewijst dat het er staat.

Wat het getal **niet** zegt is dat elk huis dat deze code draait ook werkelijk
ondertitelt: dat hangt aan een ingerichte `LOCAL_AI_MODEL_SPRAAK`, net zoals
`ondertiteld` niet zegt dat elke maker cues heeft getypt. Wat de keuring wél
afdwingt: elk gesprek noemt WAAR het de luisteraar aansluit, de gedeelde module
moet bestaan, en de baan moet de **uitleg** dragen voor als het niet kan. Een
ondertitelknop die niets doet is erger dan geen knop — die laat iemand aan een
gesprek beginnen in de veronderstelling dat hij het kan volgen.

## 13e. Wat de capability-telling vond

De teamtabel bepaalt wat een medewerker met een bevestiging kan openen, dus die
hoort door een mens te worden nagekeken. `scripts/servicecaps.js` maakt dat
mogelijk — en stelde meteen de scherpere vraag: **leest er iemand die
toestemming?** (CONTROLPLANE.md: geen capability zonder caller.)

De uitkomst was streng. Van de tien bevoegdheden had er **één** een lezer. En de
eerste bevinding was geen ontbrekende poort maar een bevoegdheid die er niet in
thuishoorde: **`zaak.lezen` stond bij alle zeven teams**, terwijl geen enkele
route hem uitleest — en dat kán ook niet, want een medewerker moet de wachtrij
zien vóórdat er iets te bevestigen valt. Die hangt aan de **zetel**, niet aan een
bevestiging van het lid.

Blind meenemen was niet onschuldig. Het lid las bij élk verzoek "opent:
zaak.lezen" — toestemming geven voor iets dat de medewerker al mocht. Een
bevestiging die vraagt om wat al verleend is, leert mensen doorklikken, en dan is
de knop niets meer waard voor de gevallen waar hij wél telt. Elke bevoegdheid
draagt daarom nu een **grond** (`zetel` of `bevestiging`, `kern/service/teams.js`),
en `router.teVragen()` is wat een scherm aan het lid mag voorleggen. Een naam
zonder grond valt weg in plaats van door.

Wat er **open** bleef stond er even groot bij: **acht van de negen** bevoegdheden
die het lid bevestigde, hadden geen lezer. Op 4 september 2026 is gekozen voor de
tweede uitweg: die acht zijn uit de tabel en de UI gehaald, en alleen
`organisatie.stand` (met een echte lezer) wordt nog aan het lid voorgelegd. Regel
65 van `scripts/check.js` staat daardoor op een harde nulgrens (`npm run
servicecaps`: 0 van 1 zonder lezer, gemeten 11 oktober 2026). Een nieuwe
bevoegdheid komt er alleen bij mét een lezer in dezelfde wijziging -- en elke
poort is een besluit over wat een medewerker werkelijk te zien krijgt.

## 13f. Het kanalenbord: welke deur staat er open?

Twee ingangen van deze laag hangen aan **inrichting** en niet aan code — post aan
`hulp@` komt alleen binnen als de provider die kant op wijst en stempelt, en
ondertitelen werkt alleen met een lokaal model. Allebei falen ze stil en op de
goede manier (een geweigerde zaak met een reden, een knop die niet verschijnt), en
juist daarom ziet niemand van RTG dat een deur dichtstaat. Een weigering die
alleen de melder leest, is voor het huis geen signaal.

`/api/office/service/kanalen` maakt dat zichtbaar, en houdt zich aan de huisregel
van BESTUUR.md: elke bewering draagt een bewijsgraad, en *niet vast te stellen* is
een eersteklas uitslag. Voor de post is dat het belangrijkste veld — of er
werkelijk iets aankomt hangt af van DNS en een provider, en dat kan deze server
niet zien. Wie daar "in orde" zou schrijven omdat de code klopt, meet zijn eigen
bestand in plaats van de werkelijkheid. Bij het ondertitelen staat er ook het
**gevolg** bij: zonder model kan wie doof is een gesprek alleen volgen als de
anderen meetypen, en bij een hulplijn weegt dat het zwaarst.

## 13g. Wat de volledige suite vond, en `npm run check` niet

`npm run check` stond groen terwijl er vier dingen mis waren. Ze staan hier omdat
ze alle vier dezelfde vorm hebben: een REGISTER dat een bewering doet die niemand
naliep, omdat de keuring dat register niet leest.

1. **Drie serviceschermen stonden niet in de wereldcatalogus.** `service.html`,
   `service-bel.html` en `leverancier-service.html` hoorden bij geen van de vier
   werelden — uit de eerdere rondes, en niemand merkte het.
2. **De hele ledenkant van RTG Service stond niet in de schakelkast.** Zestien
   routes waren vanuit de boardroom niet te schakelen: niet uit te zetten, niet
   per stad te sluiten, en de storingswachter greep er nooit op in. Precies het
   gat dat `test/schakelkast-dekking.test.js` beschrijft als *"routes schrijven is
   stap een; de catalogus bijwerken is stap twee, en stap twee wordt vergeten"*.
   Er staan nu drie functies (`service`, `service-bel`, `ondertiteling`) en geen
   één, want ze schakelen verschillende dingen — de stem hoort bij de ladder, een
   mens vragen is een ondergrens.
3. **De hulplijn viel in het Controleregister terug op "Onderzoek & data".** Die
   terugval bestaat juist om te voorkomen dat onbekend werk stilletjes ergens
   belandt; RTG Service heeft nu een eigen regel naar de Klantenservice.
4. **`service.html` laadde het bedieningspaneel zonder de randen**, waardoor dat
   paneel niet te openen was.

En één van mijn eigen toetsen was een valse groene: de opnamefunctie las
`db.json`, en dat bestand bestaat niet meer — de opslag is SQLite. De peiling gaf
dus altijd "onleesbaar" en "er is niets bewaard" was groen omdat er naar niets
werd gekeken. Er staat nu een **positieve controle** omheen: de proef eist eerst
dat een gewone schrijfactie de peiling wél ziet bewegen. Diezelfde toets wachtte
op de klok in plaats van op een toestand; dat is nu een latere schrijfactie zien
landen, wat pas echt bewijst dat de ronde voorbij is.

## 13h. Een antwoord dat nergens aankwam

Bij elk antwoord van een medewerker meldt `kern/service/loop.js` de melder. Tot
11 oktober 2026 ging die melding alleen als PUSH naar een lidaccount, en dat liet
drie melders stil vallen: een **zaak** (`zaak-<code>`, de ingang van par. 11) had
geen account en hoorde dus nooit dat RTG antwoordde; een melder die er per **mail**
kwam stond op zijn codenaam en had evenmin een account-id; en een lid **zonder
pushabonnement** had na een herlaadbeurt niets in zijn meldingen, want de push
schreef niets in de lijst. Daar kwam bij dat de melding `titel` en `tekst` droeg
terwijl de lezer `title` en `body` toont.

Dezelfde regel als in `kern/ontvanger.js`: **een bericht is pas bezorgd als er een
lezer bestaat** (MAATSTAF.md par. 7f). `kern/service/melderpost.js` brengt het
daarom naar de bak die bij de soort melder gelezen wordt -- `meldLid()` voor een
lid (lijst, live en push uit een schrijver, `opzet/meldaan.js`),
`notifySupplier()` voor een zaak, en voor een oude codenaam eerst terug naar de
sleutel via de gids, alleen bij precies een treffer. Hij geeft altijd een uitslag
en zegt het als het niet lukt. En de mailingang zet de melder sindsdien op de
LEDENSLEUTEL en niet op de codenaam (`kern/service/post.js`), want op die sleutel
toont de app een lid zijn eigen zaken: een zaak die per mail ontstond, was voor
wie hem meldde onvindbaar. Zaken van voor die datum houden hun codenaam; hun
melding komt aan via de gids, in de app-lijst staan ze niet. Bewijs:
`test/servicemelder.test.js` leest de bak via de eigen route en sessie van de
melder, ook voor een ander lid en een andere zaak.

## 13i. RTG Direct, Rahul AI en de meekijksessie

De publieke website opent geen mailprogramma meer. Iedere contactknop gaat naar
`#rtg-direct=<onderwerp>` in de eigen app. Het fragment bevat alleen een
onderwerp uit een vaste lijst; de vrije vraag wordt pas na aanmelden geschreven.
De app opent vervolgens een gewone Servicezaak en vraagt expliciet menselijke
overname. Naam, e-mailadres en telefoon worden niet in de zaaktekst gedupliceerd:
de sessie is de identiteit en de zaak blijft de gemeenschappelijke envelop.

Rahul AI triageert bij het openen op een kleine, zichtbare woordenkaart. Een
expliciet gekozen onderwerp wint; bij een gelijkspel valt de zaak terug op
`anders`. De bestaande router blijft de enige bron voor teamtoewijzing en zijn
veiligheidsuitzonderingen. In de cockpit kan een medewerker een samenvatting,
volgende stap of antwoordconcept vragen. Rahul AI verzendt en sluit niets. Elke
opvraag schrijft via `loop.js` een minimale auditregel in de tijdlijn; het
controlebeeld toont handeling, versie, zaak en actor, niet de gesprekstekst.

Vanuit een eigen lopende zaak kan ieder lid een **veilige meekijksessie**
starten. Dit is geen permanent recht en geen stil beheerpad: het lid start de
sessie, de medewerker neemt haar aan en daarna tekent de browser zelf de keuze
voor welk scherm gedeeld wordt. De videotrack loopt rechtstreeks over WebRTC,
RTG biedt geen opnamepad en stoppen sluit de track. Een ander account kan de
sessie niet aan de zaak hangen. De betaalde beldienst blijft apart; schriftelijke
menselijke hulp en zaakgebonden meekijken zijn geen premiumgrendel.

## 13j. Bellen en meekijken betrouwbaar: zes punten, nog te bouwen

Uitgezocht op 27 december 2026 op commit `f4e149bf0`; de regelnummers horen bij
die stand. **Er is nog geen code voor geschreven, en de voorstellen hieronder
zijn niet geprobeerd.** De eigenaar koos de zes punten als één pull request en
beslist zelf over het samenvoegen. Een punt is af als er een gedragstoets bij
hoort die op deze commit zakt en daarna slaagt.

**1. Een gesprek komt altijd tot stand.** Nu stuurt de beller op `accept` meteen
een aanbod (`public/shared/servicebel.js:149`), en `verbinding()` (r. 78) neemt
alleen sporen mee die er dan al zijn. Geeft het lid pas daarna toestemming voor
de microfoon, of weigert het, dan blijft zijn scherm op "Het rinkelt bij RTG."
staan en kan het niets delen. Een medewerker zonder microfoon stuurt helemaal
geen `accept` (`start()`, r. 98). En het lid laat rinkelen voordat zijn eigen
stroom openstaat (`public/apps/service-bel.js:126`).
*Voorstel:* laat de verbinding nooit op de microfoon wachten. Leg vooraf een
vaste plek voor geluid aan (`addTransceiver('audio', { direction: 'sendrecv' })`)
en zet de microfoon er later in met `replaceTrack`, zonder nieuwe
onderhandeling. De opnemer zet zijn richting op `sendrecv` vóór `createAnswer`.
Het lid opent eerst de stroom, laat dan rinkelen en vraagt daarna de microfoon.

**2. Ophangen beëindigt het gesprek echt.** Nu zet `media()`
(`servicebel.js:63`) de microfoon na het wachten klaar zonder te kijken of er
intussen is opgehangen; `stop()` (r. 183) keert dan meteen terug. Op de
belknoppen zit geen slot (`service-bel.js:151-168`), dus een dubbelklik opent
twee microfoons. Stopt het lid met delen, dan hoort de medewerker dat niet
(`servicebel.js:131`) en houdt hij het laatste beeld.
*Voorstel:* kijk na elke wachtstap of het gesprek nog loopt en stop late sporen
meteen, zet sloten op de knoppen, en haal bij stoppen met delen het spoor weg met
een nieuw aanbod. Ook het einde van de toegang van een medewerker hoort een
lopend gesprek te beëindigen. De haak daarvoor is `sluitKantoorVan`
(`server/kern/kantoor/intrekking.js:53`), laat gebonden vanuit
`server/opzet/kernlaag7-eigenaar.js:34`, vóór de stromen dichtgaan.

**3. De server blijft vlot bij duizenden bewaarde gesprekken.** Nu loopt
`ververs()` (`server/kern/service/gesprek.js:84`) via `bewerkCollectie`, en die
leest telkens de hele lijst in. Bij 5000 gesprekken kost dat op SQLite 89 ms per
keer; de bestaande versiecontrole (`pollSqlite`, `server/db/sqlite.js:159`) kost
zonder nieuws 0,02 ms.
*Voorstel:* laat `db.verversVerzoekCollectie` ook op SQLite werken
(`server/db/verzoekbron.js:5`, aangesloten in `server/db/index.js:140`) en zet
`ververs()` daarop. Haal een gesprek na het verversen altijd opnieuw op. Laat ook
`bel()` (`server/kern/service/gesprek-lijn.js:25`) eerst verversen, sorteer
`rij()` en `mijne()` op `at`, en haal bij een volle lijst (r. 60) het oudste
afgelopen gesprek weg in plaats van het laatste uit de lijst. Let op:
`test/werksleutels.test.js:164` eist de regel in `index.js` letterlijk, en dat
bestand is al 10208 van de 10240 bytes van keuringsregel 13. De uitleg boven
`ververs()`, het signaalcontract (`server/lib/mutatiecontracten-service-bel.js`)
en de kop van `test/servicegesprek.test.js` beloven tot dan te veel.

**4. Medewerkers zien elke oproep.** Nu gaat `belLuister()`
(`public/apps/service.html:529`) pas lopen op het blad Bellen, en telt een rinkel
op elk ander blad niet mee (r. 540). `wachtrij()` (r. 187) wisselt van blad vóór
het antwoord er is, een laat antwoord in `belrij()` (r. 546) overschrijft een
nieuwer, en een afgelopen gesprek schrijft zijn stand in de kaart van het
volgende (r. 615).
*Voorstel:* luister vanaf `start()` (r. 657) en zet op elk blad een voorleesbare
oproepbalk met Opnemen, buiten `#main`. Haal de rij opnieuw op als de stroom
herverbindt, want de kantoorstroom speelt niets na, en geef elk verzoek een
volgnummer. `test/servicebel.e2e.js` rekent op twee plekken op het oude gedrag
(r. 88-99 en r. 262-282) en moet mee. Er ontbreekt nog een toets dat twee
vensters van dezelfde medewerker hun gesprekken gescheiden houden.

**5. Eerlijke meldingen voor het lid.** Nu verloopt een oproep na twee minuten op
de server (`gesprek.js:45`), maar het ledenscherm zegt daar niets over. Hangt het
lid daarna op, dan schrijft `eind()` (`gesprek-lijn.js:151`) "beeindigd" in plaats
van "gemist" en blijft het bericht aan het lid uit. Dat een toestel geen scherm
kan delen, blijkt pas na een druk op de knop (`servicebel.js:117`). En een
getypte regel staat als verzonden in de meeleesbaan, ook als hij niet aankwam
(`public/shared/meelezen.js:165`).
*Voorstel:* controleer na twee minuten de stand op de server, zeg dat er niet is
opgenomen, zet de microfoon uit en laat opnieuw bellen toe. Schrijf ook een
verlopen oproep als gemist, met het bericht. Zeg vooraf of scherm delen kan, en
toon een niet aangekomen regel als niet aangekomen.

**6. Bellen werkt op een nieuwe PostgreSQL-database.** Nu legt `G()`
(`gesprek.js:49`) de lijst aan bij elke lezing. PostgreSQL weigert een wijziging
zonder `save()`, dus zolang er nog nooit is gebeld geven de belschermen een 500.
Hetzelfde patroon zit in `boardroomLijst()`
(`server/kern/kantoor/boardroom.js:22`).
*Voorstel:* lees via `kijk` en leg de lijst alleen in `bel()` aan via `bak`; laat
`magBoardroom` (r. 37) ook via `kijk` lezen. Toets het op een lege database in een
nieuwe PostgreSQL-toets voor het servicegesprek.

**Hoort erbij.** `test/appmenu.e2e.js:359-372` schrijft een vastloper toe aan de
browser. Dat klopt niet: de lus zat in onze eigen app (`laadPaspoortInbox`) en is
hersteld in #808. Haal die uitleg en `serviceWorkers: 'block'` weg en draai de
census mét service worker.

**Hoort er niet bij.** Een gesprek hervatten na herladen, het beeld van het lid
bij videobellen, en betere bediening met schermlezer en toetsenbord. Los gevonden
en nog van niemand: de eerste kantooruitnodiging op een nieuwe
PostgreSQL-database geeft een 503 (`server/kern/kantoor/uitnodiging.js:38`).

**Eerstvolgende stap:** punt 3 en 6 op de server, met eerst de zakkende toetsen;
daarna de belmotor (1 en 2) en als laatste de twee schermen (4 en 5).

## 14. Wat er staat, en wat er niet staat

**Staat** (gemeten, met toetsen die zijn zien zakken):

- de Servicezaak met tijdlijn, standen, teams, koppelingen;
- de berekende prioriteit met opbouw en menselijke overschrijving;
- de router (doelgroep vóór onderwerp, met de reden erbij);
- de vier klokken;
- de menselijke overname als contract, ook vanuit de chat van Rahul;
- de ServiceMachtiging met versmalling, zaakbereik, verval en tweede handtekening;
- de supportbevestiging met eenmalige terugvalcode;
- de AI-onderzoeker: dezelfde weg als een medewerker, met de machine als
  zichtbare aanvrager, zonder zwaar werk, zonder lenen, en met de eerste echte
  aanroeper van `magNu()` ernaast (par. 13b);
- Rahul AI voor uitlegbare triage, samenvatting, volgende stap en concept, met
  medewerkerbesluit en tijdlijnaudit (par. 13i);
- RTG Direct als interne contactlijn en de zaakgebonden, expliciet gestarte
  WebRTC-meekijksessie zonder opname (par. 13i);
- de ledenkant in de app-gids-la (Core, op elk scherm) en de kantoorkant achter
  de balie-zetel;
- de klacht van de ledenbalie krijgt een envelop en blijft een klacht;
- patroonherkenning met bundelen en herstellen in één handeling;
- de persoonlijke stand, zonder belofte over beschikbaarheid;
- foutsignalen op vingerafdruk, gevoed door `routes/fout.js`;
- de cockpit op `/apps/service.html`, met de waarom-laag en zonder ledenzoeker;
- de ingang voor een zaak, met het zaakprofiel aan de kantoorkant, en de
  werkplek erbij (`/apps/leverancier-service.html`);
- de kwaliteitsmeting, met vooraan de maat die ertoe doet;
- automatisch ondertitelen in een live gesprek, lokaal (par. 13d) -- alle acht
  gesprekken in dit huis, en de ratel van regel 49 van 10 naar 4;
- het kanalenbord dat zegt welke ingang open staat en wat er niet vast te
  stellen is (par. 13f);
- RTMail als ingang: post aan `hulp@` wordt een zaak, met de melder uit de
  identiteitskluis en alleen op een bevestigde afzender (par. 13c);
- bellen naar RTG binnen de app, voor Lifestyle en Business: de belknop in de
  hulp-la, het belscherm, de belrij en de aanneemkant in de cockpit, met aan
  beide zijden een meeleesbaan.

**Staat niet**, met de reden en niet als lege functie:

- **bellen en meekijken dat onder alle omstandigheden klopt**: de weg staat en is
  getoetst, maar zes punten zijn nog open, waaronder een microfoon die later komt
  en een oproep die niemand aanneemt (par. 13j).
- **kanalen**: telefoon, terugbellen en API staan in `klassen.js` met
  `gebouwd: false` en een reden (mail staat er sinds par. 13c niet meer bij). Een
  zaak uit zo'n kanaal is dezelfde zaak; alleen het transport ontbreekt, en wie er
  een bouwt raakt de zaak niet aan.
- **een koppeling met de incidentstand van RTG Command**: Service weet wat zij
  zelf heeft gemeld, niet wat de gezondheidskaart zegt. Die brug is bewust niet
  gelegd zolang de melderskant geen vermogen kan aanwijzen.
- **de copilot die een oorzaak noemt**: de AI-ONDERZOEKER staat inmiddels wel
  (par. 13b) — het besluit van de eigenaar is gevallen: een AI mag die machtiging
  krijgen, maar alleen na bevestiging door het lid. Wat er niet staat is de stap
  daarna: een copilot die "waarschijnlijk een security hold" zegt, doet een
  uitspraak over een OORZAAK, en de router kiest een team en geen techniek —
  `kern/ai/router.js` loopt in de schaduw en beslist niets. De cockpit zegt daarom
  nog steeds met zoveel woorden dat RTG hier geen oorzaak vaststelt (par. 10). De
  onderzoeker mag met een bevestiging KIJKEN; concluderen is iets anders, en dat
  blijft mensenwerk zolang niemand die conclusie kan onderbouwen.
- **een lezer voor acht van de negen bevoegdheden** die het lid bevestigt
  (par. 13e). Elke poort is een besluit over wat een medewerker werkelijk te zien
  krijgt, en die worden hier niet en passant genomen. Wat er wél staat is de
  meting (`npm run servicecaps`) en de ratel die het getal niet laat groeien.
- **ondertiteling van een UITZENDING**: het Podium en het SOS-beeld zijn
  eenrichting, dus zichzelf ondertitelen helpt de kijker niets. Daarvoor moet de
  ZENDER ondertitelen, en bij SOS betekent dat dat het geluid van iemand in nood
  door een model gaat. Dat is een besluit en geen ontbrekende regel code.
- **telefonie over het telefoonnet**: geen provider en geen nummer. Bellen kán
  wel, binnen de app (par. 13); `klassen.js` draagt `telefoon` daarom als
  `gebouwd: false` met een verwijzing naar het kanaal dat er wél is.
- **RTMail als ingang**: technisch een kleinere stap dan telefonie (de stack
  bestaat), maar hij vraagt eerst een besluit dat hier niet gemaakt kan worden:
  post komt binnen van een adres, en een adres is een persoonsgegeven dat aan een
  codenaam gekoppeld moet worden om er een zaak van te maken. Waar die koppeling
  woont — in de kluis, of als losse mailidentiteit — bepaalt of de envelop een
  achterdeur naar de identiteitskluis wordt. Zolang dat openstaat is de eerlijke
  vorm `gebouwd: false` met de reden, en niet een half kanaal.

## 15. De grenzen

1. **Een zaak opent niets.** `betrokken` is een verwijzing; gegevens vragen een
   machtiging, en die vraagt een bevestiging van het lid.
2. **Een machtiging kan alleen versmallen.** Er is geen pad waarlangs er iets
   bij komt — ook niet via een bevestiging, want die versmalt bij het VRAGEN al.
3. **De tijdlijn wordt door één module geschreven.** Stand, eigenaar en
   prioriteit zijn afgeleiden; wie ze los zet, maakt een tweede waarheid.
4. **De RTG Pass krijgt een mens, niet de concierge.** Die twee uit elkaar
   houden is wat de merkregel heel laat.
5. **Een geweigerde herhaling is geen idempotentie.** Zie de contracten in
   `server/lib/mutatiecontracten-service*.js`; `hooguitEens` is de eerlijke
   klasse voor een bevestiging die één keer werkt.
6. **Er staat nooit een getal waar er geen is.** Klokken die niet gemeten zijn,
   zeggen dat; `gebruikers` bij een foutsignaal is `null` met de reden erbij.
7. **De machine bundelt niet en sluit niet.** Zij levert een vermoeden en licht
   melders in; groeperen en afsluiten blijven een oordeel.
8. **Er komt geen groen vinkje.** De persoonlijke stand zegt nooit dat alles
   werkt, want beschikbaarheid wordt niet per lid gemeten.

## 16. Wat de meting vond, en wat lezen niet vond

De zevenentwintig routes zijn door een **kale ronde** gehaald: twee keer dezelfde
aanroep, met een opname van de servicecollecties (inclusief de tijdlijn) voor en
na. Dat vond vier fouten die geen enkele toets zag, en alle vier zagen ze er bij
het lezen prima uit:

1. **Een bevestiging werd onbruikbaar zodra de zaak van team wisselde** — en dat
   gebeurt juist bij "ik wil een mens". Het lid kreeg een weigering over een team
   waar hij nooit van gehoord had, voor toegang die hij net had goedgekeurd.
2. **Het hergebruik van een lopend verzoek keek naar (zaak, mens) en niet naar
   wat er gevraagd werd.** Een medewerker die om iets anders vroeg kreeg
   stilletjes het oude verzoek terug, en het lid keurde iets anders goed dan er
   gevraagd was.
3. **Twee keer bundelen stuurde elke melder een tweede keer dezelfde
   mededeling.** `koppel()` ving de dubbele koppeling wel af, het bericht
   eronder niet — en juist daar zit de schaal: bij twintig melders is een
   dubbelklik twintig overbodige berichten.
4. **Twee keer "hersteld" stuurde iedereen opnieuw dat de storing verholpen
   was.** Een tweede exemplaar van dat bericht maakt het eerste ongeloofwaardig.

Daarnaast bleek de eerste versie van de meter zelf blind voor de tijdlijn — en
meldde dus "geen effect" bij een route die aantoonbaar schrijft. Dat is de
gevaarlijkste uitslag die een meter kan geven, en de reden dat de opname nu de
tijdlijn meeneemt.

Eén route is niet volledig te meten met de huidige opstelling
(`/machtiging/tekenbij`); die draagt `BLOCKED_BY_TEST_FIXTURE` met het adres van
het werk erbij, en niet "geen effect".

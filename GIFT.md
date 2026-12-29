# Giften aan de RTFoundation — het besluit vóór de knop

Dit document bestaat omdat er een doneerknop gevraagd is en die er met opzet
niet is. `server/kern/rtfos/donateur.js` zegt het in zijn eigen kop:

> **Wat er niet in zit: geen doneerknop en geen incasso.** Geld aannemen loopt
> via RTG Pay en de bank; dit is de verantwoording achteraf.

Dat is geen gat dat iemand vergeten is te vullen. Het is een grens, en er zitten
drie besluiten onder die niemand anders dan de eigenaar kan nemen. Dit document
maakt ze besluitbaar: wat er staat, wat er ontbreekt, wat elk besluit kost, en
welk ontwerp eruit volgt. **Er is nog geen regel code voor geschreven.**

Lees ernaast: `GELD.md` (geld verlaat het huis nooit vanzelf), `WAARDE.md`
(waardeklassen en de betaalpoort), `ECONOMIE.md` (de RTFoundation is een eigen
rechtspersoon met een eigen vermogen, en dat wordt afgedwongen) en
`CONTROLPLANE.md` (geen economische actie zonder bewijs).

---

## 1. Wat er vandaag staat, gemeten

De verantwoordingskant is af, en hij is streng. Dat is belangrijk om te weten
vóór je iets bouwt: de moeilijke helft bestaat al.

| onderdeel | waar | wat het doet |
|---|---|---|
| Het donateursportaal | `kern/rtfos/donateur.js` | Twee vragen: wat gaf ik, en waar ging het heen. Op een eigen code (RTFS-), nooit het bestand van een ander. |
| Het giftbewijs | `donateur.js: bewijsbaar()` | Geeft géén bewijs af waar het geen gift is: bij sponsoring, bij een tegenprestatie, bij goederen, en zolang de herkomst open staat. |
| De herkomstcontrole | `kern/rtfos/herkomst.js` | Boven € 10.000 (of € 500 contant) staat het geld stil tot een mens heeft gekeken. Niet een waarschuwing — geld dat niet beweegt. |
| Gift ≠ sponsoring | `herkomst.js` | Staat er iets tegenover, dan weigert het systeem de donatie en zegt waar hij wel thuishoort. |
| De bron | `kern/rtfos/geld-bron.js` | Een gift is een `bron` met een soort (`donatie`, `maandelijkse_donatie`, `sponsoring`, `goederen`), eventueel geoormerkt op een project. |
| De periodieke gift | `donateur.js: periodiekVast` | Heet alleen periodiek met een vastgelegde overeenkomst van ten minste vijf jaar. |
| De 30%-stroom | `app-main`, factuurregel | Van elke bijdrage gaat 30% naar de RTFoundation. Dit is vandaag de manier waarop de stichting aan geld komt. |

## 2. Wat er niet staat

1. **Geen ontvangende entiteit.** `/api/pay/stuur` stuurt geld naar een
   *codenaam*. Er is geen codenaam, wallet of positie van de RTFoundation om
   naartoe te betalen. Ik heb er geen verzonnen: dan gaat geld nergens heen.
2. **Geen doneerknop en geen incasso** — de regel hierboven.
3. **De ANBI-status is gemodelleerd, maar niet aangesloten — en niet voor
   onszelf.** Dit huis weet wat een ANBI is: `kern/foundationregistratie*.js`
   legt hem vast met een RSIN van negen cijfers en een verwijzing naar de
   voorwaarden van de Belastingdienst, en `kern/rtfos/partners.js` kent
   `anbi`, `rsin` en het documentsoort `anbi-beschikking`. Maar dat gaat over
   **anderen**: partnerstichtingen die zich bij de RTFoundation registreren.

   De giftlaag zelf leest hem nergens. Gemeten: `donateur.js`, `herkomst.js` en
   `geld-bron.js` noemen ANBI **nul keer**, en er is geen plek waar de status
   van de RTFoundation zélf staat — zij registreert anderen, niet zichzelf.
   Ondertussen geeft `donateur.js: bewijs()` wel een *giftbewijs* af. Een gift
   is alleen aftrekbaar als de ontvanger een ANBI is, dus dat bewijs leunt nu
   op een aanname die nergens is vastgelegd.

## 3. De drie besluiten

### Besluit 1 — Waar landt het geld?

`ECONOMIE.md` is hier hard: een rekening landt bij de **entiteit** van een
wereld, nooit bij een gebruiker ervan. Een gift hoort dus bij de RTFoundation
als rechtspersoon, en niet op een wallet die toevallig van een bestuurder is.

**GENOMEN (31 augustus 2026): de RTFoundation krijgt een eigen wallet zoals een
leverancier er een heeft, en betaalt zichzelf daarvandaan uit naar haar eigen
bankrekening.**

Dat is geen vierde optie naast de drie hieronder maar de scherpste vorm van de
eerste, en hij heeft een eigenschap die de andere twee misten: **er komt geen
betaalweg bij.** `kern/pay/partner.js` boekt al van een lid naar
`partner:<code>`, en uitbetalen naar de bank bestaat al als
`/api/supplier/pay/uitbetaal` — met de reserveringen die niet meeverhuizen, een
idempotentiesleutel, een betaalopdracht die opnieuw wordt ingediend met dezelfde
sleutel, en een eerlijke stand "in behandeling" in plaats van "gelukt". De
stichting is daarmee een houder van een wallet, niet een nieuwe geldstroom.

Wat je ervoor accepteert, en het staat op het scherm: **de transactiekosten komen
van de ontvanger af**, precies zoals bij elke andere ontvangst in dit huis. Een
gift van € 25 komt binnen als € 24,65. Een scherm dat "100% gaat naar de buurt"
zou beweren, zou dus liegen.

De drie opties zoals ze voorlagen:

| optie | wat het betekent | prijs |
|---|---|---|
| **A. Een positie in RTG Pay** — gekozen, als partnerwallet | Een gift is een boeking van lid naar de wallet van de stichting. | Blijft binnen het gesloten circuit. Het geld moet er wel weer uit naar de bank, en dat doet de stichting zelf langs de bestaande leveranciersweg. |
| **B. Rechtstreeks naar de bankrekening** | RTG zet de gift klaar; de betaling gaat via de betaalnaad naar de stichting. | Schoonste scheiding, maar vraagt een eigen betaalaanbieder op naam van de stichting. |
| **C. Allebei, met een schakelaar** | Klein bedrag via Pay, groot via de bank. | Twee wegen is twee keer verantwoorden. Afgeraden. |

### Besluit 2 — Neemt RTG online giften aan?

Dit is de knop zelf, en hij is niet los te zien van besluit 1. Drie vormen, en
ze verschillen in wat ze juridisch zijn:

- **eenmalig, ongeoormerkt** — het eenvoudigst; een gift aan de stichting.
- **eenmalig, geoormerkt op een project** — de gever verwacht dat het dáár
  heen gaat. Dat is een verplichting: `WAARDE.md` noemt dat een **oormerk** (u
  zet uw eigen geld apart, en dat blijft), niet een reservering (die vervalt).
  Het portaal moet die belofte dan ook kunnen waarmaken en tonen.
- **periodiek** — alleen met een vastgelegde overeenkomst van ten minste vijf
  jaar, en dat weet `donateur.js` al. Een knop die "maandelijks" zegt zonder die
  overeenkomst, kost de gever geld bij zijn aangifte.

### Besluit 3 — Is de RTFoundation zelf een ANBI, en waar staat dat?

Het model ligt er al (zie par. 2.3); wat ontbreekt is de eigen status én de
aansluiting op het bewijs. Bepalend voor de tekst op het scherm:

**GENOMEN (31 augustus 2026): nog geen ANBI, de aanvraag loopt.** Daarvoor is
`aangevraagd` een eigen stand geworden naast `onbekend`, `nee` en `ja` — vier
knopstanden, vier zinnen die met de knop meebewegen. Wat `aangevraagd` de gever
zegt is wat we weten en niet wat we hopen: *"of deze gift daarmee alsnog
aftrekbaar wordt, hangt af van de beschikking — dat zeggen wij niet toe."* Of een
beschikking terugwerkt, stelt dit systeem niet vast.

- **ja** → het RSIN (negen cijfers, afgedwongen) hoort zichtbaar op de pagina en
  het stuk heet giftbewijs.
- **aangevraagd** → ontvangstbevestiging, met de lopende aanvraag erbij en zonder
  toezegging.
- **nee** → ontvangstbevestiging, en het scherm zegt dat de gift niet aftrekbaar is.
- **onbekend** → ontvangstbevestiging, en het scherm zegt dat het niet vastligt.
  Dat is iets anders dan "nee", en het leest ook anders.

## 4. Het ontwerp dat eruit volgt

Zodra de drie besluiten er zijn, is dit de vorm — en hij leunt volledig op wat
er al staat.

**De schakelaar ís de positie.** Net als de terugstortstand in `CLAUDE.md`
(`WALLET_SALDO` is geen vaste soort maar afhankelijk van een schakelaar in de
boardroom) wordt de giftontvangst een stand die de eigenaar zet, en die stand
is het besluit. Standaard **dicht**. Staat hij dicht, dan bestaat de route wel
en weigert hij *met de reden* — geen grijze knop en geen verdwenen scherm.

**Klaarzetten, bevestigen doet de mens.** `GELD.md` par. 3 en `FABRIC.md`:
alles wat een derde raakt is maximaal klaarzetten. De knop bouwt een
*voorgenomen gift* (bedrag, doel, wel of niet anoniem, wel of niet periodiek) en
de mens bevestigt hem in de betaalstap. De AI beweegt hier geen geld — dat staat
al als grens in `WAARDE.md`.

**Vijf grendels die de bestaande laag al kent en die de knop moet erven:**

1. Een gift met een tegenprestatie is geen gift → `herkomst.js` weigert hem als
   donatie. Het formulier moet die vraag dus stellen vóór het bedrag.
2. Boven de drempel staat het geld stil tot een mens keek. Dat betekent dat het
   *bevestigingsscherm* eerlijk moet zeggen: dit bedrag wordt eerst beoordeeld.
3. Geen bewijs waar het geen bewijs is (`bewijsbaar()`), en bij besluit 3 = nee
   heet het sowieso anders.
4. Geoormerkt geld is een oormerk en geen reservering: het vervalt niet, en het
   portaal laat zien waar het heen ging.
5. Een gever krijgt een code (RTFS-) en ziet daarmee **alleen zijn eigen**
   giften. Nooit wie er nog meer gaf.

**En twee grenzen die de knop zelf moet toevoegen:**

6. **Minderjarigen geven niet online.** De buurtruil heeft die grens al langs de
   band (een eigen RTG-account heeft een beschermd kind niet); voor geld hoort
   hij expliciet te zijn.
7. **Een gift is terug te draaien binnen een termijn**, en dat staat vóór de
   knop op het scherm. `GRAMMATICA.md`: ongedaan vóór bevestigen — twintig keer
   "weet u het zeker?" leert mensen op ja drukken.

## 5. Wat er bewust niet komt

- **Geen thermometer, geen teller, geen "nog € 400 te gaan".** `publiek.js`
  zegt het al over campagnes: een thermometer werkt als aansporing, en dat is
  precies het soort druk dat dit huis niet op mensen zet. Dat geldt voor de
  doneerknop dubbel.
- **Geen incasso zonder overeenkomst**, en geen knop die "maandelijks" zegt
  terwijl het dat fiscaal niet is.
- **Geen ranglijst van gevers**, geen "top-donateurs", geen badge. Er komt geen
  score op een mens.
- **Geen automatische FIU-melding en geen sanctielijst-koppeling.**
  `herkomst.js` is daar expliciet over: een knop die "gecontroleerd" zegt zonder
  iets te controleren is gevaarlijker dan geen knop.

## 6. Wat er inmiddels staat (31 augustus 2026)

De drie besluiten zijn genomen en de keten is af: van klaarzetten tot een gift
die echt op de wallet van de stichting staat.

| bestand | wat het doet |
|---|---|
| `kern/rtfos/gift.js` | De **stand**: dicht of open, de wallet, de vormen, de ANBI-stand. Boardroom-only. Kan niet open zonder wallet en vorm, en de weigering zegt welke ontbreekt. |
| `kern/rtfos/gift-voornemen.js` | Het **voornemen**: wat er zou gebeuren. Gift of sponsoring, wel of niet eerst beoordeeld, en welk stuk je terugkrijgt. Betaalt niets. |
| `kern/rtfos/gift-betalen.js` | De **bevestiging**, en de enige plek in deze laag waar geld beweegt. Rekent het voornemen opnieuw, boekt via `pay.partnerIn`, en maakt daarna de bron. |
| `kern/rtfos/gift-vormen.js` | De drie woordenlijsten, één keer. |
| `kern/rtfos/geld-bron.js: bronUitGift` | De bron die uit een online gift ontstaat — derde naast subsidie en campagne, en met de herkomstcontrole erop, want dit is één gever en één bedrag. |
| `test/rtfos-gift.test.js` | 21 toetsen. Vijf mutaties op de betaalstap geprobeerd, alle vijf gepakt. |

**Nagelopen in het echte grootboek**, niet alleen in een toets: een gift van
€ 25 boekt `lid:… → partner:RTF-WALLET`, daarna `partner:RTF-WALLET →
rtg:betaaldienst` van € 0,35, en de wallet van de stichting staat op € 24,65.
Twee keer bevestigen met dezelfde idempotentiesleutel levert één gift op.

Vier dingen die uit het bouwen zelf kwamen:

- **De uitkomst wordt op de server opnieuw gerekend.** Wat de browser meestuurt
  over aftrekbaarheid of de naam van het stuk, telt niet mee; alleen invoer
  telt (bedrag, vorm, en of er iets tegenover staat).
- **De bron ontstaat ná de boeking.** Een bron zonder geld is een belofte in de
  boekhouding van de stichting; mislukt de registratie wél, dan staat dat in het
  antwoord in plaats van dat het verdwijnt.
- **Sponsoring krijgt een factuur**, geen ontvangstbevestiging — dat belooft
  `donateur.js` al.
- **Zonder betaallaag gebeurt er niets en wordt dat gezegd** (503, "er is niets
  afgeschreven"), in plaats van een lege tak die "ok" antwoordt.

### De periodieke gift (31 augustus 2026)

`kern/rtfos/gift-periodiek.js` maakt er een **plan** van in plaats van een vinkje
op één gift. Dat was de fout eronder: `donateur.js` hing `periodiek` aan één
bron, terwijl de afspraak over vijf jaar en vijf bedragen gaat — de volgende
termijn, de vraag of er al betaald is en wat er gebeurt als iemand stopt,
bestonden domweg niet.

Wat er nu staat: een gever stelt voor (bedrag per jaar, minstens vijf jaar), de
stichting legt de overeenkomst vast met een vindbaar kenmerk, en de termijnen
worden **afgeleid** uit startjaar en looptijd. Elke betaalde termijn wijst terug
naar de bron die eruit ontstond. Stoppen kan de gever zelf; wat dat betekent voor
zijn aangifte staat in de overeenkomst en niet in dit systeem.

Vier dingen die daarbij zijn rechtgezet of vastgelegd:

- **De ondergrens van vijf jaar stond op twee plekken.** Nu één keer, in
  `gift-vormen.js`; `donateur.js` leest hem daar.
- **De oude slotzin beloofde te veel.** `periodiekVast` zei onvoorwaardelijk
  *"aftrekbaar zonder drempel"*. Dat klopt alleen als de stichting een ANBI ís —
  zolang de aanvraag loopt is die zin onwaar op precies het moment dat iemand hem
  in zijn aangifte overneemt. Hij volgt nu de ANBI-stand.
- **Een jaarlijkse termijn heette `maandelijkse_donatie`.** Dat bronsoort loog
  over de frequentie; de periodiciteit hoort bij het plan, de bron is gewoon een
  donatie.
- **Alleen de termijn van dít jaar staat open.** Anders blijft er een knop staan
  terwijl het jaar al voldaan is: dan betaalt iemand wél en wordt er níéts
  afgetekend. Een tweede betaling in hetzelfde jaar gaat gewoon door — het geld
  is echt gegeven — maar meldt eerlijk dat er geen termijn mee is afgetekend.

### Het scherm (31 augustus 2026)

`/apps/foundation/geven.html` — twee stappen, en de eerste is niet decoratief.
Het scherm rekent zelf niets uit: het vraagt de server wat er zou gebeuren, toont
die zinnen letterlijk, en pas daarna kan er bevestigd worden. Dat is de volgorde
uit `GRAMMATICA.md`: een handeling met geld is plechtig, en die maakt een mens af
nadat hij de gevolgen heeft gezien. De transactiekosten staan er vooraf bij en na
afloop met het bedrag erbij dat werkelijk bij de stichting landt.

De schakelaar staat op het RTF-kantoor (`kantoor.html`, deel *Giften*): open of
dicht, de walletcode, en de ANBI-wissel met vier standen. Lezen mag het kantoor,
zetten alleen de boardroom — en dat oordeel valt op de server.

## 7. Wat er nog niet is

- **Het uitbetalen leunt op `/api/supplier/pay/uitbetaal`, en dat pad was stuk
  (gerepareerd 31 augustus 2026).** Ik schreef hier eerder dat het "niet gebouwd
  is en dat ook niet hoeft". Het eerste klopte niet zoals ik het bedoelde en het
  tweede rustte op een pad dat ik nooit had nagelopen. Gemeten met de echte
  modules: `kern/pay/partner.js` maakte de betaalopdracht **zonder
  `bestemming`**, en dat is precies het veld dat naar de rail gaat (`server.js`:
  `iban: o.bestemming`). Bij een lege iban reserveert `server/betaal.js` en
  verstuurt hij niet — terwijl het saldo er al af was. Wallet leeg, opdracht op
  `INGEDIEND`, geen IBAN ooit genoemd. `kern/fonds.js` was de enige plek in het
  hele huis die een bestemming zette.

  Er is nu `kern/pay/zaakrekening.js`: de zaak zet haar eigen rekening (mod-97
  uit `server/iban.js`, niet nagetikt), en uitbetalen **weigert vóórdat er iets
  wordt afgeboekt** als er geen bestemming is. De wachttijd van 24 uur staat op
  het WIJZIGEN en niet op het instellen — dezelfde redenering als bij het lid, en
  het getal komt uit `uitbetaalrekening.js` zodat er geen tweede ontstaat. De
  stichting doet daarmee wat de eigenaar vroeg: zelf naar haar eigen rekening
  storten, langs dezelfde weg als elke zaak. Er komt nog steeds geen tweede
  uitbetaalpad bij.

  Twee toetsen van dit huis heetten "uitbetalen leegt de partnerpot" en stonden
  al die tijd groen over dat kapotte pad — de pot wás leeg, er was alleen nooit
  een rekening genoemd. En let op de route: hij heet `/api/supplier/pay/uitbetaal`
  en niet `/api/pay/zaak/uitbetalen`, zoals ik hem eerder in dit document en in
  drie codecommentaren had staan.
## 8. De SEPA-machtiging (31 augustus 2026)

De eigenaar heeft besloten dat de incasso er komt. Wat dat eerlijk kan betekenen
staat of valt met een feit dat eerst is **gemeten**: **dit huis heeft geen
incasso-rail.** `server/betaal.js` kent `maakUitbetaling` (geld eruit) en
`maakBetaling` (een kaartbetaling die de betaler zelf start). Er is geen functie
die geld van de rekening van een ander haalt, en dat is geen vergeten regel code
— een Europese incasso vraagt een **contract met een bank en een incassant-ID op
naam van de stichting**. Software kan dat niet vervangen, en doen alsof breekt de
huisregel: nooit claimen dat een boeking is verwerkt.

Wat er dus staat, is de **machtiging** plus de **aankondiging**, en elk antwoord
draagt `geindNu: false` met de reden. Dezelfde halve stap die
`server/school/machtiging.js` bewust nam, en om dezelfde reden.

**De regels staan op één plek.** Ze stonden al goed opgeschreven bij School — geen
maximum is een blanco cheque, alleen de laatste vier cijfers, een tweede vervangt
de eerste, intrekken kan altijd. Die zijn verhuisd naar `kern/machtiging.js` en
School draait er nu ook op; anders waren het twee registers met dezelfde betekenis
onder dezelfde naam, wat `SEMANTIEK.json` de duurste vorm van dubbeling noemt.
Het is een **regelmodule**: geen opslag, geen routes, geen sessie. Waar een
machtiging woont verschilt legitiem (bij een leerling, bij een plan); wat een
geldige machtiging *is*, is één ding.

Wat een gift anders maakt dan een schoolnota, staat in `kern/rtfos/gift-machtiging.js`:

1. **De machtiging hangt aan een PLAN en niet aan een mens.** Wie twee periodieke
   giften heeft lopen, tekent twee keer — twee kenmerken, twee maxima, twee
   momenten om te stoppen. Eén machtiging voor "alles van deze gever" is de blanco
   cheque in een andere vorm.
2. **Het maximum mag niet onder het jaarbedrag liggen**, anders tekent iemand voor
   iets dat per definitie stukloopt en merkt hij dat pas bij de eerste incasso.
3. **De aankondiging gaat veertien dagen voor de afschrijving uit.** Een incasso
   komt nooit als verrassing.
4. **Intrekken stopt de incasso en NIET de gift.** Dat zijn twee dingen: de
   overeenkomst loopt door (daar gaat de Belastingdienst over, niet wij), en wat is
   toegezegd kan de gever zelf blijven overmaken. Een knop die stilletjes allebei
   doet, laat iemand denken dat hij van een vijfjarige afspraak af is.
5. **Andersom wél:** een gestopt plan laat geen volmacht achter.

De **acht weken storneringstermijn** staan op het scherm en niet in een voetnoot —
dat is de belangrijkste bescherming die de betaler heeft. Bij een onterechte
incasso is het dertien maanden. RTG stelt die termijnen niet vast en rekt ze niet
op; ze staan in `kern/machtiging.js` zodat er één plek is waar ze staan.

**Wat er nog steeds niet is, en wat het zou vragen:** de afschrijving zelf, het
bestandsformaat (pain.008) en het incassant-ID. Dat komt pas met een bankcontract,
en dán hoort het volledige rekeningnummer daar te liggen en niet hier. De
juridische toets op de machtigingstekst is mensenwerk; die claim ik niet.
- **De derde plek waar ANBI leefde, is gesloten (31 augustus 2026).**
  `kern/rtfos/jaarverslag.js` opende met *"Een ANBI moet publiceren. Dat is geen
  nette gewoonte maar een voorwaarde"*, bouwde die publicatieplicht uit en hing
  het stuk onder `/publiek` — terwijl de giftstand vastlegt dat de aanvraag nog
  loopt. Eén status, twee plekken, en ze lazen elkaar niet. Er is nu één lezer:
  `kern/rtfos/anbi-grondslag.js`, en `/api/rtfos/publiek/jaarverslagen` draagt
  een `grondslag` die zegt op welke grond het stuk openbaar staat —
  `publicatieplicht` alleen bij `anbi: 'ja'`, anders `eigen keus`.

  Drie dingen die daar niet mogen sneuvelen. **De ANBI-stand houdt één
  eigenaar** en dat is `gift.js`, want daar zet de eigenaar hem; het jaarstuk
  leest en verzint niet. **Zonder lezer is de uitkomst `onbekend` en niet
  `ja`** — dezelfde regel als bij de fiscale klassen: wat niemand heeft
  ingedeeld, valt terug op de voorzichtige kant. En **het RSIN verschijnt
  alleen bij `ja`**, want een RSIN naast "aangevraagd" leest als een
  beschikking die er niet is. Vrijwillig publiceren is niet minder waard; doen
  alsof het een plicht is die je vervult, is dat wel.

- **De ANBI-stand staat los van `foundationregistratie`, en dat is nagemeten
  géén dubbeling.** Die laag en `kern/rtfos/partners.js` leggen ANBI en RSIN
  vast van *andere* organisaties: aanvragers en partnerstichtingen. Voor de
  RTFoundation zélf is de giftstand vandaag de enige plek. Er valt dus niets
  samen te voegen; wat er wél staat is een verschil in vórm dat opvalt zodra ze
  ooit bij elkaar komen — daar is ANBI een `boolean` (`anbi: b.anbi === true`)
  en hier een stand met vier waarden, waarvan `onbekend` met opzet iets anders
  is dan `nee`. Een boolean kan die twee niet uit elkaar houden, dus als er ooit
  één plek komt, is het deze vorm en niet die.

---

## 9. De winkel, en waarom hij hier staat (31 augustus 2026)

De RTFoundation heeft een winkel. Hij staat in dit document en niet ergens
anders, omdat de scherpste grens van de giftlaag er precies doorheen loopt:
**een aankoop is geen gift.** `kern/rtfos/herkomst.js` weigert een donatie waar
iets tegenover staat, en de giftlaag geeft dan een factuur in plaats van een
giftbewijs. In een winkel staat er per definitie iets tegenover. De winkel loopt
daarom **niet** langs de giftweg, en er komt nooit een giftbewijs uit — ook niet
als iemand meer betaalt dan het ding kost.

**Een correctie op wat ik eerder zei.** Ik meldde eerst dat een winkel op de
bestaande commerce-laag kon, daarna dat dat niet kon. Nagemeten in de code klopt
de eerste versie, met een grens: `kern/mall/aanbod.js` is een leeslaag die
domeinen op één vorm projecteert, `kern/commerce/mand.js` is de mand en
`kern/commerce/afrekening.js` rekent een afrekening **per verkoper** uit — maar
bevestigen en betalen doet elk domein zelf (`bevestigBij`); RTG bevestigt niets
namens een verkoper. `kern/rtfos/winkel.js` is dus dat laatste stuk voor de
stichting en geen tweede winkel.

Vier grendels: geen voorraad geen verkoop; de prijs komt nooit uit de browser
(een meegestuurd bedrag wordt **gemeld**, niet stil genegeerd); het geld landt in
de wallet van de stichting langs `pay.partnerIn`, dezelfde weg als een gift; en
wat er met een bestelling gebeurt zet een **mens** — software die zelf
"verstuurd" aanvinkt, liegt over de enige stap die telt.

**Afhalen, en daarom geen gegevenspoort.** De poort stond er even wel, met soort
`bestelling` — en die vraagt een telefoonnummer met de reden *"de zaak moet je
kunnen bereiken als er iets verandert aan je TAFEL of je bestelling"*. Een
horecareden onder een webwinkel van een stichting: waar genoeg om door een
keuring te komen, en onwaar op het scherm. Deze winkel verstuurt niets; je haalt
op, en de stichting ziet een codenaam. Komt er bezorging bij, dan hoort de poort
er wél bij (soort `bezorging`) en hoort de vrijstelling in `scripts/check.js`
weg. Dat staat op alle drie de plekken opgeschreven waar iemand het zou raken.

Wat er niet in zit: geen bezorging, geen verzendkosten, geen retour en geen
btw-berekening. De btw hoort in `kern/fiscaal/tarief.js` en nergens anders;
zolang deze winkel geen fiscale behandeling per artikel draagt, staat er geen
btw-bedrag op het scherm — een 0 die niemand heeft gerekend is erger dan een
lege plek.

## 10. De maandgift aan de lokale foundation (22 december 2026)

Besluit van de eigenaar, uitgeschreven in `PRIJZEN.md` §10.3: een vrijwillige
maandgift, het lid kiest zelf het bedrag (minimaal € 10), geoormerkt op de eigen
stad. Hij staat in `kern/rtfos/gift-maand.js`.

**Er komt geen betaalweg bij.** De maandgift roept de betaallaag nergens zelf
aan; hij betaalt alleen langs `gift-betalen.js`, en `test/rtfos-gift.test.js`
bewaakt dat nu ook voor dit bestand. De bron heet `maandelijkse_donatie` — en
alleen deze module kan dat zetten, zodat een losse gift zich via de route niet
als maandgift kan voordoen.

**Twee wegen, en de weg volgt uit wie het is.** Wie een lopende, getekende pas
heeft, geeft samen met zijn pas: de haak `kern/maandgift-haak.js` hangt achter
de afwikkeling van een bevestigde pastermijn en wacht daar niet op — mislukt de
gift, dan is de pas nog steeds betaald. Wie geen pas heeft, tekent een
machtiging volgens `kern/machtiging.js`; die wordt vastgelegd en **niet geïnd**
(par. 8: dit huis heeft geen incasso-rail).

**Een maandgift is geen periodieke gift** (besluit 2). Het scherm zegt dat, belooft
geen aftrek die de ANBI-stand niet draagt, en wijst op het vijfjaarsplan voor wie
aftrek zonder drempel wil.

**Het scherm (22 december 2026).** De maandgift staat op `geven.html`
(`geven-maand.js`). De gever ziet eerst wat er gebeurt en bevestigt daarna; de
zinnen komen van de server (`gift-maand-zinnen.js`), en een ander bedrag intikken
haalt de voorproef weg. Loopt iemands pas af, dan zegt het scherm dat er niets
meer gaat.

**De boardroom kon de stand niet openzetten, en nu wel.** De giftvormen
(besluit 2) waren op het kantoorscherm nergens te kiezen, terwijl "Open zetten"
daarop weigerde. Ze staan er nu als knoppen. Of de stand opengaat, blijft een
besluit van de boardroom.

**Een overgeslagen termijn geeft bericht.** Een keer per termijn, met de reden,
op de sleutel van het lid (`kern/maandgift-haak.js`). Een gelukte gift geeft geen
bericht; die staat in het RTG Pay-overzicht.

**Alleen uit het saldo, en een keer per maand.** De maandgift laadt de wallet
nooit bij van bank of kaart: is het saldo te laag, dan vervalt de termijn. Twee
lopende passen geven samen een keer per maand (`gift-maand-termijn.js`). Er is een
maximum, afgeleid van het RTG Pay-plafond per boeking. Wie zijn jaar al vooruit
betaalde, leest op welke datum de gift begint; tot dan geeft hij niets. Stoppen
kan ook als giften dicht staan, en het wissen van een account stopt de maandgift
en haalt de naam op de rekening weg.

**Het incassocontract heeft een plek** (`gift-incasso.js`): de boardroom legt het
incassant-ID, de bank en het kenmerk vast en ziet welke machtigingen klaarstaan,
op codenaam. **Er wordt ook daarna niets geïnd.** Dat vraagt nog een koppeling
met de gekozen bank, en elke gever moet het volledige rekeningnummer daar opgeven,
want RTG bewaart er vier tekens van.

**Ook RTG Pay zelf moet zijn vrijgegeven.** In productie weigert de vrijgavepoort
elke nieuwe boeking tot `geld.intern_saldo` is vrijgegeven; dat besluit van de
eigenaar staat nog open (`kern/vrijgave/baseline.js`). Staat de giftstand open en
RTG Pay niet, dan vervalt elke termijn van een lid, met bericht en reden, en
beweegt er geen geld. Geef dus eerst RTG Pay vrij en zet daarna pas de giftstand
open. Gemeten op een echte PostgreSQL in `test/maandgift.pg.test.js`, samen met
de duurzame vastlegging, de herhaling, het lage saldo en een SIGKILL.

# RTG voor verzekeraars

*Voorstel, 22 december 2026, tweede versie. Er is niets gebouwd en geen verzekeraar is
benaderd. Hoort bij [De Zorgvraag](zorgvraag.md).*

## 1. De kern

**Een verzekeraar betaalt voor wat stukging. RTG zorgt dat het leven doorgaat.**

Geld uitkeren kan elke verzekeraar. Een lege keuken, hotelkamer of ligplaats vinden op de
dag dat het misgaat, kan er geen alleen. RTG kent 79 soorten zaken. Daarom krijgt elke
verzekeraar hieronder een eigen idee, en geen standaardpakket.

## 2. Het Reservenet: de motor onder alle ideeën

Elke zaak kan aangeven wat er leegstaat: een kamer, een bus, een keuken op een gesloten
dag, een ligplaats of een paar vrije uren. Samen is dat het Reservenet.

1. **De ondernemer kiest** wat hij vrijhoudt, wanneer en voor welke prijs.
2. **De verzekeraar betaalt een klein bedrag voor het vrijhouden** en een vast bedrag bij
   gebruik. Dat geld gaat naar de ondernemer; wat RTG rekent, staat er apart bij.
3. **Er gebeurt iets.** RTG vraagt alleen de zaken die passen en dichtbij zijn.
4. **De zaak zegt ja of nee.** Nee zeggen mag altijd, tenzij hij betaald vrijhoudt.
5. **Bij schaarste gaat nood voor.** Eerst wie vannacht geen veilige plek heeft. Een
   duurdere polis geeft geen voorrang. Gemeente en hulpdiensten houden de leiding.

**Eén gebeurtenis, één dossier.** Een storm raakt bij één gezin het dak, de auto, de hond
en een reis. Dat zijn vier verzekeraars. Het gezin vertelt het één keer, en elke
verzekeraar ziet alleen zijn eigen deel.

**Waarom dit waardevol is:** hoe meer zaken meedoen, hoe sterker het net, voor alle
verzekeraars tegelijk. En ondernemers verdienen aan wat anders leegstaat.

**Wat er al is:** `server/kern/handelsketen.js` stuurt een aanvraag al naar een hele soort
zaken, met offerte, planning, levering en factuur. **Wat ontbreekt:** vrijhouden tegen
betaling, spoed, verdelen bij schaarste en een dossier met meer verzekeraars.

## 3. Twaalf verzekeraars, twaalf ideeën

Hieronder staat elk idee kort. De lus, het geld en de proef staan in
[De doorgeefreis](doorgeefreis.md) en [de elf andere ideeën](verzekeraars-uitwerking.md).

### 1. Reis: De doorgeefreis

Noor wordt ziek, twee weken voor vertrek. Haar vakantiehuis van € 1.200 is betaald. **Nu:** De verzekeraar betaalt € 1.200 en het huis blijft leeg.

1. Noor geeft toestemming om de reis door te geven.
2. RTG vraagt de verhuurder om een nieuwe naam.
3. Een andere reiziger neemt de reis over.
4. Noor krijgt haar volledige vergoeding.

**Wie mag er in haar plaats?**

- *Iemand die € 720 betaalt.* Met € 50 kosten is de verzekeraar € 530 kwijt in plaats van € 1.200.
- *Een gezin dat geen vakantie kan betalen.* De verzekeraar schenkt de reis en betaalt alleen € 50 extra. Noor en het gezin blijven onbekend voor elkaar.

**Waarom het anders is:** Een annulering wordt iemands vakantie.

**De grens:** Alleen als de overdracht op tijd kan. Bij pakketreizen is daar een wettelijk recht voor; losse vliegtickets kunnen vaak niet op een andere naam.

**In RTG:** Reizen, wijzigen en nazorg bestaan.

#### Wat al werkt: antwoord tijdens de verstoring

Dit staat los van de doorgeefreis en is een oefenversie. Er is geen echte verzekeraar aangesloten.

1. De verzekeraar nodigt een lid uit op codenaam. Het lid zegt zelf ja en kan altijd ontkoppelen.
2. Moet de reis anders, dan ziet het lid eerst precies wat er naar de verzekeraar gaat: data, bedragen
   per soort, wat RTG niet weet en of de vlucht is geschrapt. Namen van hotels of zaken gaan niet mee.
3. Een medewerker van de verzekeraar zegt wat gedekt is, tot welk bedrag, en of hij rechtstreeks
   betaalt. Afwijzen kan alleen met een reden.
4. Het lid ziet per vlucht wat het zelf betaalt. Kent RTG van elke vlucht alle kosten, dan staat er ook
   bij welke het goedkoopst is. Verandert een prijs, dan geldt het antwoord niet meer en kan het lid het
   opnieuw vragen.
5. Daarna ziet de verzekeraar welke van die vluchten het lid koos, wat die extra kostte op het moment
   van het akkoord, en dat de reis is veranderd of geannuleerd. Ook dat leest het lid vooraf. Zegt een
   hotel later alsnog nee, dan verandert dat bedrag nog niet.

| Vraag | Antwoord nu |
|---|---|
| Valt de wijziging onder de dekking? | De verzekeraar zegt het; RTG nooit |
| Welke extra kosten worden vergoed? | Vlucht, vervoer en verblijf apart, tot een maximum |
| Is een andere reis goedkoper? | RTG rekent het uit per vlucht |
| Is een claim te voorkomen? | De verzekeraar ziet de extra kosten naast de waarde van de hele reis |
| Kan de verzekeraar rechtstreeks betalen? | Alleen als toezegging; er gaat nog geen geld over |

De waarde van de reis is wat de boekingen kosten, niet wat een claim zou zijn. De code staat in
`server/kern/reispolis*.js`; de proef in `test/reispolis.test.js`.

### 2. Zorg: Het herstelhotel

Meneer Bakker mag het ziekenhuis uit, maar kan thuis de trap niet op. **Nu:** Hij blijft liggen tot er thuis iets geregeld is.

1. Het ziekenhuis meldt dat hij klaar is voor vertrek.
2. RTG zoekt een rustig hotel dichtbij, met lift.
3. Thuiszorg komt daar langs, het hotel kookt.
4. Zijn partner kan blijven slapen.

**Waar mag het herstel plaatsvinden?**

- *In een hotelkamer.* Een lege kamer in het laagseizoen krijgt een doel. De zorg komt van een erkende zorgverlener.
- *Thuis, met een bed beneden.* Een verhuizer zet het bed neer. Een klusser maakt de drempels veilig.

**Waarom het anders is:** Hotel, keuken, vervoer en thuiszorg zitten al in één netwerk.

**De grens:** Een hotel is geen zorginstelling. De arts bepaalt of het veilig kan.

**In RTG:** Hotels en zorg aan huis bestaan.

### 3. Inkomen: Het werk dat wel kan

Kok Samir kan door zijn rug niet meer lang staan. **Nu:** Hij zit thuis tot hij zijn oude werk weer kan, of helemaal uitvalt.

1. Samir kiest zelf wat hij wel kan en leuk vindt.
2. RTG zoekt werk in 79 soorten zaken.
3. Hij probeert het twee weken, zonder druk.
4. Hij beslist zelf of hij verdergaat.

**Wat wil Samir proberen?**

- *Gastheer in een hotel.* Hij kent gasten en eten al. Hij werkt twee ochtenden, afwisselend zittend en staand.
- *Koks opleiden.* Zijn vak blijft. Hij geeft les vanaf een kruk in een keuken in de buurt.

**Waarom het anders is:** Iemand verliest zijn werk, maar niet zijn vak.

**De grens:** Meedoen is vrij. Stoppen heeft nooit gevolgen via RTG, en de zaak ziet nooit een diagnose.

**In RTG:** Roosters en zaken bestaan.

### 4. Bedrijf: Morgen weer open

Er was brand in de keuken van een restaurant. Vrijdag zijn er 60 gasten. **Nu:** Zes weken dicht. Gasten en personeel lopen weg.

1. RTG ziet welke keukens op vrijdag dicht zijn.
2. De eigenaren spreken huur en regels af.
3. Reserveringen en rooster verhuizen mee.
4. Gasten krijgen het nieuwe adres.

**Hoe gaat het restaurant verder?**

- *Te gast in een andere zaak.* Het restaurant draait drie avonden per week. De andere zaak verdient aan een gesloten dag.
- *Koken voor thuis.* De ploeg kookt in een gehuurde keuken en bezorgt bij de vaste gasten.

**Waarom het anders is:** De beste verzekering is een collega met een lege keuken.

**De grens:** Voedselveiligheid, vergunning en aansprakelijkheid moeten eerst kloppen.

**In RTG:** Reserveringen, roosters en keukens bestaan.

### 5. Evenement: Plan B staat klaar

Zaterdag is er een festival. Donderdag dreigt zware wind. **Nu:** Op zaterdagochtend afgelasten en alles terugbetalen.

1. Vooraf spreekt iedereen één windgrens af.
2. RTG houdt een hal en bussen achter de hand.
3. De grens wordt bereikt en een mens besluit.
4. Bezoekers, artiesten en leveranciers krijgen één bericht.

**Wat gebeurt er bij te veel wind?**

- *Verhuizen naar de hal.* Het festival gaat kleiner door. Wie niet mee kan, krijgt zijn geld terug.
- *Een dag opschuiven.* Hotels en vervoer schuiven mee. De verzekeraar betaalt alleen de extra nacht.

**Waarom het anders is:** Je verzekert niet de afgelasting, maar het doorgaan.

**De grens:** De burgemeester en de veiligheid gaan altijd voor.

**In RTG:** Festivals, vervoer en hotels bestaan.

### 6. Wonen: Het gewone leven gaat door

Na een lekkage kan een gezin vijf weken niet thuis wonen. **Nu:** Een hotel ver weg en twintig telefoontjes.

1. Het gezin noemt wat echt moet blijven: school, werk, hond.
2. RTG zoekt een appartement binnen die cirkel.
3. Drogen, schilderen en verhuizen staan in één planning.
4. Loopt een klus uit, dan schuift het verblijf mee.

**Wat is het belangrijkste?**

- *Dicht bij school.* Een kleiner appartement op loopafstand. De kinderen missen geen dag.
- *De hond mag mee.* Een huis met tuin, iets verder weg. Vervoer naar school is geregeld.

**Waarom het anders is:** Niet het huis staat centraal, maar de week van het gezin.

**De grens:** De verzekeraar bepaalt vooraf wat hij betaalt.

**In RTG:** Appartementen, klussers en verhuizers bestaan.

### 7. Auto: Rijden zonder auto

De auto van Esra staat tien dagen in de garage. **Nu:** Een standaard leenauto, ook als zij die niet nodig heeft.

1. Esra zegt welke ritten deze week echt moeten.
2. RTG legt auto, taxi, fiets en ov naast elkaar.
3. Zij kiest per dag wat past.
4. De garage meldt wanneer de auto klaar is.

**Wat gebeurt er met geld dat overblijft?**

- *Esra houdt een deel.* Zuiniger reizen loont. Wie een auto nodig heeft, krijgt die gewoon.
- *Naar ritten voor anderen.* Het gaat naar vervoer voor mensen die naar het ziekenhuis moeten.

**Waarom het anders is:** Je vervangt niet de auto, maar de rit.

**De grens:** Nooit minder dan de dekking belooft, en nooit druk om minder te gebruiken.

**In RTG:** Autoverhuur, taxi en fietsen bestaan.

### 8. Uitvaart: Eén keer vertellen

De vader van Lina is overleden. De familie woont in drie landen. **Nu:** Lina vertelt het slechte nieuws steeds opnieuw, aan de telefoon.

1. Lina of iemand die ze vertrouwt vertelt het één keer.
2. RTG regelt reis en verblijf voor de familie.
3. Abonnementen en afspraken komen op één lijst.
4. Na een maand vraagt een mens hoe het gaat.

**Wat mag RTG uit handen nemen?**

- *Alles rond de familie.* Reis, slapen en eten. Lina hoeft alleen ja te zeggen.
- *Alles rond de papieren.* Brieven liggen klaar. Lina tekent zelf en niets gaat weg zonder haar.

**Waarom het anders is:** Rust is hier de dienst.

**De grens:** Geen verkoop en geen aanbiedingen, ook later niet.

**In RTG:** Reizen en verblijf bestaan; nabestaandenhulp niet.

### 9. Dier: Baasje in het ziekenhuis

Mevrouw De Wit moet worden opgenomen. Haar hond is alleen. **Nu:** Ze stelt de opname uit.

1. Ze legt vooraf vast wie voor haar hond zorgt.
2. Bij opname krijgt de oppas een seintje.
3. Voer, medicijnen en gewoontes zijn bekend.
4. Elke dag komt er een foto.

**Waar gaat de hond heen?**

- *Een oppas aan huis.* De hond blijft in zijn eigen mand.
- *Een klein pension.* Er is dag en nacht iemand, en de dierenarts zit dichtbij.

**Waarom het anders is:** Een dierenpolis helpt een mens op tijd naar de dokter.

**De grens:** De oppas ziet alleen de hond en de data, niet waarom iemand weg is.

**In RTG:** Dierenpensions en dierenartsen bestaan.

### 10. Recht: Eerst de feiten

Een klant en een aannemer hebben ruzie over een badkamer. **Nu:** Twee advocaten en een jaar wachten.

1. Beiden kiezen welke afspraken en foto’s ze delen.
2. RTG zet ze op volgorde, zonder oordeel.
3. Ze strepen aan waarover ze het eens zijn.
4. Een bemiddelaar van buiten bespreekt de rest.

**Wat is er nog nodig?**

- *Een tweede vakman kijkt.* Die beschrijft wat goed en fout is. Meestal wordt de ruzie dan kleiner.
- *Afspraken over herstel.* Het geld blijft apart staan tot het werk is goedgekeurd.

**Waarom het anders is:** Veel ruzie gaat over wat er is afgesproken. Dat ligt dan al klaar.

**De grens:** RTG beslist nooit wie gelijk heeft. Naar de rechter gaan blijft altijd mogelijk.

**In RTG:** Offertes en bewijs van levering bestaan.

### 11. Cyber: Een dag zonder systeem

Een hotel is gehackt. Er staan 40 gasten aan de balie. **Nu:** Niemand weet wie welke kamer heeft.

1. Elke nacht ligt er een kleine noodlijst klaar.
2. Het hotel oefent twee keer per jaar een uur zonder systeem.
3. Bij een hack opent RTG een schone noodbalie.
4. Specialisten herstellen, de gasten slapen.

**Wat moet als eerste werken?**

- *De balie.* Namen, kamers en sleutels. Betalen kan later.
- *De keuken.* Bestellingen en allergieën. Dat is belangrijk voor de veiligheid.

**Waarom het anders is:** Je oefent niet hoe je een hack voorkomt, maar hoe je openblijft.

**De grens:** Ook RTG kan uitvallen. De noodlijst werkt daarom ook zonder RTG.

**In RTG:** Balie en kassa bestaan; de noodbalie niet.

### 12. Boot: Een veilige haven

Er komt storm. Een zeiljacht ligt op een open plek. **Nu:** De schipper belt zelf tien havens.

1. De schipper legt de grens van zijn boot vast.
2. RTG ziet een dag vooraf waar plek is.
3. De haven houdt een ligplaats twee uur vast.
4. De schipper kiest en vaart op tijd.

**Er is maar één plek vrij. Wie krijgt die?**

- *Wie het dichtst bij gevaar ligt.* De havenmeester beslist. Een duurdere polis geeft geen voorrang.
- *Samen delen.* Kleine boten liggen langszij. Zo passen er drie op één plek.

**Waarom het anders is:** De goedkoopste schade is een boot die op tijd binnen ligt.

**De grens:** De schipper blijft altijd zelf verantwoordelijk voor zijn vertrek.

**In RTG:** Havens en jachten bestaan.

## 4. Wat levert het op?

| Verzekeraar | Waar het voordeel zit | Wat je meet |
|---|---|---|
| Reis | De reis heeft nog waarde | Opbrengst min kosten van overdracht |
| Zorg | Kortere wachttijd op vertrek uit het ziekenhuis | Dagen tussen klaar en weg |
| Inkomen | Eerder passend werk | Wie na zes maanden nog werkt, vrijwillig |
| Bedrijf | Minder dagen dicht | Omzet tijdens het herstel |
| Evenement | Minder volledig afgelasten | Deel van de kaarten dat geldig blijft |
| Wonen | Korter en passender verblijf | Dagen en telefoontjes |
| Auto | Alleen vervoer dat nodig is | Kosten per rit |
| Uitvaart | Rust | Wat de familie zelf zegt, geen kosten |
| Dier | Opname niet uitgesteld | Oppas geregeld voor de opname |
| Recht | Kleinere ruzies | Deel dat zonder rechter eindigt |
| Cyber | Openblijven tijdens een hack | Uren tot de balie werkt |
| Boot | Schade voorkomen | Boten die op tijd binnen lagen |

**Rekenvoorbeeld Reis (aannames):** een vakantiehuis van € 1.200 gaat voor € 720 naar iemand
anders. De overdracht kost € 50. De verzekeraar is dan € 530 kwijt, een verschil van € 670.
Bij een pakketreis is het voordeel vaak kleiner. De volledige uitwerking met rekenmodel staat
in [De doorgeefreis](doorgeefreis.md).

**Waarom Reis kansrijk is:** ongeveer
[één op de drie claims](https://www.overstappen.nl/nieuws/een-op-de-drie-reisverzekering-claims-betreft-een-geannuleerde-reis/)
gaat over annuleren, volgens Overstappen.nl. Een pakketreis mag je
[overdragen aan een ander](https://europa.eu/youreurope/citizens/travel/holidays/package-travel/index_nl.htm),
als je dat op tijd meldt; de organisator mag er kosten voor rekenen.

**Waarom Dier serieus is:** een
[Nederlands literatuuroverzicht](https://tvgg.nl/article/download/18095/20142/39965)
meldt dat sommige ouderen een opname uitstellen vanwege hun huisdier. Hoe vaak dat
gebeurt, heb ik niet gevonden.

## 5. Wat betaalt een verzekeraar?

| Onderdeel | Naar wie |
|---|---|
| Zakelijk account, vanaf € 6.500 per maand exclusief btw (Business Pass, `PRIJZEN.md` par. 7.3) | RTG |
| Vrijhouden voor het Reservenet | De ondernemer |
| Gebruik van een kamer, rit, keuken of klus | De ondernemer |

- **RTG krijgt geen deel van de besparing.** Anders verdient RTG aan minder hulp.
- **Een Zorgvraag beantwoorden blijft gratis**, ook zonder account. De Wikkel en De
  Zorgvraag leveren RTG niets op.
- **Kleine verzekeraars kunnen samen vrijhouden**, als een jurist bevestigt dat dit mag.
  Ze wisselen geen premies of klantgegevens uit.

Het tarief van € 0,50 per verzekerde uit de vorige versie is geen uitgangspunt meer. Een
verzekeraar vergelijkt per idee: bij Reis per annulering, bij Bedrijf per dag dicht.

## 6. Grenzen die niet te koop zijn

1. **Niets voor premie of acceptatie.** Een verzekeraar ziet alleen zijn eigen dossier.
2. **Een mens beslist over dekking.** AI zoekt en vat samen, en wijst nooit iemand af.
3. **Meedoen is vrij.** Zonder RTG blijft de dekking gelijk.
4. **Een verzekeraar ziet niet of er een inzameling loopt**, en giften vervangen nooit
   dekking.
5. **Een ziekte, ruzie of overlijden is nooit een reden voor een aanbieding.**
6. **Geen voorrang voor geld.** Ook niet binnen het Reservenet.

## 7. Wat een verzekeraar vooraf wil zien

| Vraag | Stand |
|---|---|
| Onafhankelijk bewijs van beveiliging (ISO 27001 of SOC 2) | **Ontbreekt**; kost volgens `NORM.md` maanden |
| Contract en gegevens voor [DORA](https://www.dnb.nl/dora) | **Ontbreekt** |
| Privacytoets en afspraken over wie waarvoor verantwoordelijk is | **Ontbreekt** |
| Plan voor als RTG uitvalt of stopt | Deels |
| Inschrijven, zorgpas en declaraties | Bestaat als oefenversie (`server/kern/zorgpolis.js`) |

**Laten nakijken door een jurist:** regels voor bemiddeling in verzekeringen, samenwerken
tussen concurrerende verzekeraars, aansprakelijkheid in een geleende keuken, zorg in een
hotel, en proefwerk naast een uitkering.

## 8. Aan de slag

**Praat met alle soorten, en bouw waar iemand ja zegt.** Elke verzekeraar krijgt zijn eigen
verhaal en niet deze hele lijst. Drie ideeën laten samen de breedte zien:

| Idee | Kleinste proef | Stoppen als |
|---|---|---|
| De doorgeefreis | 100 geschikte annuleringen, met de hand | Minder dan 10 worden overgenomen |
| Morgen weer open | 10 restaurants in één stad oefenen een verhuizing | Vergunning of hygiëne lukt niet binnen een week |
| Het werk dat wel kan | 10 mensen, vrijwillig, met een deskundige | Iemand voelt druk om mee te doen |

Deze grenzen zijn voorstellen. Er is geen software nodig om te beginnen.

## 9. Besluiten voor de eigenaar

De eerste optie is steeds het advies.

1. **Welk idee maken we als eerste helemaal af?**
   - **A. De doorgeefreis.** Past bij RTG, is makkelijk uit te leggen en kan een gezin een
     vakantie geven. Werkt alleen als overdragen op tijd kan.
   - B. Morgen weer open. Maakt het Reservenet het sterkst, maar vraagt veel zaken per stad.
   - C. Het werk dat wel kan. Verandert het meest voor iemand, maar vraagt de meeste zorg.
2. **Wat gebeurt er met een doorgegeven reis?**
   - **A. De verzekeraar kiest per reis: verkopen of schenken.**
   - B. Altijd een vast deel schenken. Socialer, maar minder makkelijk te verkopen.

De cijfers en regels komen uit zoekresultaten; de bronnen zelf zijn niet geopend. Personen
en voorbeelden zijn verzonnen. Er is een
[klikbaar ontwerp](https://claude.ai/artifact/YKT13e5HAkkYsAbqzzXwdK) (alleen zichtbaar
voor de eigenaar).

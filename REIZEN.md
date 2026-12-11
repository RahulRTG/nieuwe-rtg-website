# REIZEN.md -- RTG Travel OS

Het diepte-document voor de wereld die vandaag "RTG Reizen" heet. `PLATFORM.md`
beschrijft het wereldpatroon dat elke wereld krijgt, `GELD.md`, `LEVEN.md` en
`LIFE.md` zijn de zusterdocumenten, `LAT.md` zegt hoe er geschreven wordt, en
`ONTWERP.md` hoe het eruitziet. Dit zegt wat deze wereld is, en -- zwaarder
wegend -- wat hij nooit mag worden.

Besluit van de eigenaar, 18 augustus 2026, in twee delen: het Travel OS zelf
(reiziger, medewerker, management) en de handelskant eronder (partners, externe
producten, invoer van bestaande boekingen).

---

## 0. De kern, in twee zinnen

> Een reisbureau verkoopt boekingen. **RTG beheert reizen** -- ook de reis die
> hij niet verkocht heeft.

En daaruit volgt de regel die het hele ontwerp stuurt:

> **Het maakt niet uit waar een onderdeel vandaan komt. Het maakt wel uit dat
> RTG dat weet.** De reiziger ziet één reis; het systeem weet van elk onderdeel
> waar het vandaan komt, hoe zeker het is, en wat het ermee mag.

Dat tweede is geen slag om de arm. Het is het enige verschil tussen een
reismap die je kunt vertrouwen en een verzameling schermafdrukken met een
mooie rand eromheen.

---

## 1. Dit is geen groen veld, en dat is hier het belangrijkste feit

Zeven mechanismen die deze visie vraagt, staan in dit huis al werkend en
getoetst. Ze staan alleen op de verkeerde plek, of ze kijken de andere kant op.

| Wat de visie vraagt | Wat er staat | Waar |
|---|---|---|
| één standaardvorm voor alles wat je kunt kopen of boeken | **het universele aanbod-object**: tien bronnen, één vorm, één zoekmachine; een bron die een half object levert wordt geweigerd en die weigering komt mee terug | `kern/mall/aanbod.js` |
| "waar mag dit product verschijnen" | bereik en plek per aanbod (`plekVan`, `bereikVan`, `MARKT_BEREIK`, `RTG_BEREIK`) | `kern/mall/plek.js` |
| weten waar vraag is zonder mensen te volgen | het **vraagbeeld**: geteld per WOORD, nooit per persoon, pas zichtbaar boven een drempel -- en een tekort is daar een ondernemerskans | `kern/mall/vraagbeeld.js` |
| een scanbare pas die niet te kopiëren is | **dyncode**: ondertekend, 45 seconden geldig, onleesbaar voor een generieke QR-lezer, met `/api/code/scan` erachter | `kern/dyncode.js` |
| één reis over de domeinen heen | de reiswereld: vlucht, verblijf, reisaanvraag en charter op één tijdlijn, met per status een teken, een signaal en waar op gewacht wordt | `kern/reiswereld.js` |
| het reisdossier dat eerlijk is over wat nog niet rond is | Het Huis: per onderdeel bevestigd / wacht op betaling / in aanvraag, en streng gescheiden wat AAN U ligt en wat u alleen kunt AFWACHTEN | `kern/huis.js` |
| bewijs achteraf: wie keek waarin, en waarom | het **inzagejournaal** (van de betrokkene, AVG art. 15) naast het kantoor-auditlog (van het kantoor) -- twee lezers, twee doelen, twee sporen | `server/inzagelog.js`, `afdelingen/inzage.js` |

Daarnaast: de Reiswijzer en de Regelwacht (alle regels van elk land, automatisch
uitgereikt zodra iemand ergens naartoe gaat), de visumtaak die bij een boeking
klaarstaat en bij annulering weer verdwijnt, één leverancier-app over 73 genres
(`kern/pda/modules.js`), de handelsketen die een aanvraag naar een GENRE stuurt
in plaats van naar een adres, de betaalopdracht met idempotentiesleutel en
terugboeking (`kern/betaalopdracht/`), en sinds 18 augustus de Reisbalie: de
kamer waar een mens een reisaanvraag bevestigt.

**Wat er NIET staat, en wat dus echt gebouwd moet worden.** Vier dingen, en het
is eerlijker ze zo klein te noemen als ze zijn:

1. een **Journey-object** -- een reis als ding, met meerdere reizigers, een
   venster, en onderdelen uit meerdere herkomsten;
2. **invoer van bestaande boekingen** (document, beeld, e-mail) met extractie,
   zekerheid per veld en het origineel als bewijsstuk;
3. **bewaking** van een lopende reis, met een bron die zichzelf meldt als hij
   stilvalt;
4. een **partner-productmodel** met voorraad, tijdsloten, voorwaarden en
   afdracht -- de leesbare kant daarvan (aanbod, bereik, vraagbeeld) bestaat al,
   de schrijfkant niet.

Termen die in de opdracht vielen en die hier iets anders heten, zodat niemand
gaat zoeken naar iets dat niet bestaat: een *Applicability Engine* is hier
`middleware/functieschakelaars.js` (zes assen: globaal, pas, land, plaats,
persoon, genre) plus `kern/bevoegdheid.js` (wat RTG **zelf** mag, veertien
handelingen met rang en vergunning). Een *Evidence Graph* is hier het
inzagejournaal plus het auditlog plus `GRENZEN.json`. Een *AI Permission
Engine* bestaat **niet** -- dat is nieuw, en par. 4.5 zegt waar hij mag komen te
hangen: nergens naast die twee, maar erop.

---

## 2. De objectlaag

Niet: Vluchten, Hotels, Excursies, Taxi's. Maar vier objecten.

| Object | Wat het is | Wat het NOOIT is |
|---|---|---|
| **Reis** (journey) | het venster, de reizigers, de tijdlijn, de bewaking | een tweede boekingsadministratie |
| **Onderdeel** (item) | één ding op die tijdlijn, met een **soort** en een **herkomst** | de boeking zelf |
| **Aanbod → Bestelling** | wat er te koop is en wat er besteld werd | van de reiswereld -- dit blijft van het domein |
| **Bewijsstuk** | het origineel plus wat eruit gelezen is, met zekerheid per veld | een verbeterde versie van het origineel |

### 2.1 De belangrijkste zin van dit document

> **De Reis bezit geen boeking. Hij bezit een verwijzing, een voornemen en een
> bewijs.**

Dit is de plek waar de visie en de bestaande architectuur elkaar raken, dus hij
hoort met zoveel woorden opgeschreven. `kern/reiswereld.js` heeft nu geen enkele
knop die boekt, wijzigt of annuleert, en dat is een besluit met een reden:
zodra een tweede plek een reis kan laten ontstaan, is *"waar staat mijn boeking
echt"* binnen een maand niet meer te beantwoorden (LAT-regel 4, en de
super-app-regel in `PLATFORM.md`: een super app orkestreert domeinsoftware, hij
vervangt haar niet).

"Eén reis, één object" mag dat besluit niet omdraaien -- en hoeft dat ook niet.
De reiziger ziet één reis; de vlucht blijft van het vluchtdomein, het verblijf
van logies, de reisaanvraag van het reisbureau. Wat de Reis toevoegt is wat
nergens bestond: het verband, de vooruitblik en het bewijs.

Voor wijzigen betekent dat de vorm die `LIFE.md` al koos, hier met een reden die
zwaarder is dan comfort: **RTG stelt samen en zet klaar; uitvoeren doet het
domein dat de boeking bezit.** Eén knop "los het op" mag alles voorbereiden --
alternatieven zoeken, de gevolgen doorrekenen, de vervolgstappen klaarzetten --
maar de omboeking wordt uitgevoerd door de partij die hem kan waarmaken, en
komt daar in het grootboek en het auditspoor terecht waar hij hoort.

### 2.2 Soort en herkomst zijn twee dingen

Elk onderdeel draagt allebei, en ze worden nooit door elkaar gehaald.

**Soort** (wat de reiziger ziet): vlucht, verblijf, vervoer, transfer,
activiteit, tafel, evenement, spoor, huurauto, verzekering.

**Herkomst** (wat het systeem weet): `rtg` (zelf verkocht), `partner`
(partnerinventaris), `extern` (extern distributiekanaal), `document`
(ingelezen PDF/e-mail), `beeld` (ingelezen schermafdruk/foto), `handmatig`
(door mens ingevoerd) en `gedeeld` (een reisgenoot heeft dit met u gedeeld).

Die laatste is geen variant van `handmatig`: wie een reis van zijn reisgenoot
overneemt, heeft dat hotel niet geboekt en dat document niet. Voor hem is de
bron een ander mens, en dat hoort te blijven staan.

De voorkant kiest op **soort**, en ziet er dus overal hetzelfde uit. Elke regel
die met geld, wijzigen, garanderen of bewaken te maken heeft, kijkt naar
**herkomst** -- en mag daar niet omheen. Een ingelezen hotelbevestiging is geen
verkochte boeking, en RTG mag er niet mee omgaan alsof het dat wel is.

---

## 3. Het werkwoord van deze wereld

`PLATFORM.md` eist dat elke wereld zijn werkwoord kiest en opschrijft vóór er
gebouwd wordt. RTG Geld voert uit binnen regels en binnen eigen tegoed.
RTFoundation voert niets uit en opent alleen. RTG Sociaal stelt samen en zet
klaar. Voor RTG Reizen:

> **VÓÓR ZIJN.** Opmerken en klaarzetten vóórdat de reiziger het merkt -- en
> uitvoeren alleen daar waar het domein dat al mocht.

Dat is het hele verschil tussen deze wereld en een boekingssite. Een
boekingssite is klaar bij de bevestiging. Hier begint het werk daar: de
aansluiting die krap wordt, het document dat verloopt, de transfer die niet meer
past bij de nieuwe aankomsttijd, de bestemming waarvan de regels veranderden.

En de keerzijde, die er even hard bij hoort: **vóór zijn zonder bron is
verzinnen.** Zie 4.2.

---

## 4. DE GRENZEN. Dit deel weegt zwaarder dan par. 1-3

### 4.1 De Reis is geen tweede boekingsadministratie

Zie 2.1. Praktisch: de reislaag heeft geen eigen collectie voor
boekingsgegevens, kopieert geen prijzen, en telt niets op wat een domein al
optelt. Waar hij een projectie deelt, deelt hij de bestaande pure functie --
zoals de Mall dat doet met `reisAanbod(db)` uit het reisbureau. Een reis die bij
het bureau € 2.200 kost en in de reismap € 22, is precies het soort verschil dat
niemand ziet aankomen.

### 4.2 Een wachter zonder bron zegt dat hij niet kijkt

De gevaarlijkste functie in dit hele document is RTG Guardian. Een groen vinkje
"wij houden je vlucht in de gaten" bij een wachter die in werkelijkheid niets
ophaalt, is erger dan geen wachter: dan gaat iemand ontspannen op tijd naar een
vliegveld waar zijn vlucht al drie uur geleden is geschrapt.

Daarom, als harde eis (`LAT.md` regel 3: een meter die zijn invoer mist, hoort
te falen en niet groen te blijven):

- elke bewaking draagt haar **bron** en haar **laatste meting**;
- valt de bron weg of wordt de meting oud, dan zegt het scherm *"RTG kijkt hier
  nu niet mee"* -- niet niets, en zeker geen vinkje;
- zolang er geen echte luchtvaart- of spoorbron is aangesloten, heet de
  bewaking wat ze is: een demonstratie op eigen gegevens.

### 4.3 Nooit een echt merk als bevestigde partner, nooit "geboekt" zeggen

Dit is de merkregel uit `CLAUDE.md`, en hij wordt door de invoerkant zwaarder
belast dan door wat dan ook. Zodra iemand een KLM-ticket inleest, staat er een
echt merk op een RTG-kaart. Dat mag -- als **feit over het document van het
lid**, met de herkomst erbij. Het mag niet als partner, als aanbeveling, of als
iets dat RTG geregeld heeft.

En de tweede helft: RTG zegt nooit dat iets geboekt of bevestigd is omdat een
document dat zegt. Het document zegt het. RTG geeft het door, met de bron erbij.

### 4.4 Een ingelezen waarde wordt nooit stilletjes verbeterd

Wat er in het origineel staat, staat er. RTG mag lezen, structureren en mooier
tonen -- niet corrigeren, aanvullen of gladstrijken.

Concreet, per gelezen veld: **waarde, bron, hoe gelezen, zekerheid, wanneer.**
Onder de drempel is een veld niet "waarschijnlijk goed" maar **te controleren**,
en het wordt niet gebruikt voor een automatische handeling. Het origineel blijft
bewaard en opvraagbaar als bewijsstuk; de RTG-kaart is een weergave en niet de
waarheid.

Dat is dezelfde vorm als de aanbod-normalisator, die een half object weigert en
die weigering meldt in plaats van hem stil over te slaan (LAT-regel 5).

**En de codes blijven van de uitgever.** Een boardingpass, treinticket of
evenementkaart houdt zijn eigen barcode; RTG toont die en maakt er nooit een
eigen code van. De ondertekende RTG-code (`dyncode`) is er voor wat RTG of een
partner zelf levert -- een excursie, een transfer, een tafel -- en vervangt
nooit een extern credential.

### 4.5 Er komt geen derde rechtenmodel bij

Wat de AI mag uitvoeren, is een echte vraag en hij hoort een echt antwoord te
krijgen. Maar niet in een eigen laag naast de twee die er al zijn -- dezelfde
regel als in `CONCERN.md`: toegang verlenen gebeurt waar de rol woont.

Dus: een AI-handeling wordt gewogen op de assen die er al zijn (de zes van
`functieschakelaars.js`, plus `bevoegdheid.js` voor wat RTG zelf mag), met één
toevoeging die er nog niet is: **een drempel per handeling en per bedrag**,
gezet door de mens. Lezen mag altijd. Iets kosteloos verzetten mag binnen
beleid. Geld uitgeven vraagt een mens, en boven een grens een tweede.

Twee dingen die daarbij niet onderhandelbaar zijn: de AI belooft **nooit**
toegang tot Lifestyle of Business (die gaan uitsluitend via menselijke
goedkeuring), en de AI bevestigt **nooit** zelf een reis aan een lid -- dat is
precies de knop die op 18 augustus met opzet aan een mens is gegeven.

### 4.6 Relevant zijn is niet hetzelfde als achtervolgen

"Rahul gaat over twaalf dagen naar Ibiza, verblijft op 800 meter van de haven en
heeft zaterdagmiddag nog niets" is een goede aanbeveling, en hij mag -- omdat
elk woord ervan uit **zijn eigen reis** komt. Wat niet mag is dezelfde zin
opbouwen uit wat andere leden deden zonder dat zij dat wisten, of uit gedrag dat
buiten deze reis is verzameld. Het vraagbeeld van de Mall staat er niet voor
niets zo in: geteld per woord, nooit per persoon, pas zichtbaar boven een
drempel.

En de aanbieding zelf blijft binnen de merkregels: geen kunstmatige urgentie,
geen aflopende klok, geen "nog twee beschikbaar" tenzij dat de waarheid is en
uit de voorraad van de partner komt.

### 4.7 Documenten zijn de zwaarste categorie die dit huis kent

Een reismap wil per definitie precies de dingen bewaren die het meest gevoelig
zijn: paspoortnummers, geboortedata, adressen, betaalgegevens. De bestaande
identiteitslaag (`kern/paspoort.js`) heeft daar al een antwoord op dat niet
opnieuw uitgevonden moet worden: versleuteld op schijf, drie niveaus
(bevestiging / idkaart / volledige scan), toestemming per aanvraag, elke inzage
tijdgebonden en gelogd, en het lid krijgt altijd bericht.

De reisdocumentenmap valt daaronder, niet ernaast. Klantgegevens draaien ook
hier op codenamen; de echte naam komt uit de kluis, per keer, met een reden, en
in het journaal.

### 4.8 Een link is een sleutel, en een klaargezette reis is geen dossier

Het reisbureau kan een reis klaarzetten voor iemand die nog geen lid is, en een
lid kan zijn reisgenoot uitnodigen. Beide lopen over één link. Vier dingen
liggen daarbij vast:

- **Er wordt geen profiel aangemaakt van iemand die geen lid is.** Een
  klaargezette reis bevat de reis en niet de persoon: geen naam, geen
  e-mailadres, geen telefoonnummer, en geen bestanden. De medewerker stuurt de
  link zelf. Wordt hij niet opgeëist, dan verloopt hij en is er niets bewaard
  dat over een mens gaat (LIFE.md par. 4.7).
- **De link laat zien dat het over jou gaat, en verder niets**: bestemming,
  periode, hoeveel onderdelen en van welke soort. Geen titels, geen kenmerken,
  geen datums per onderdeel. Wie de link doorstuurt, lekt geen boekingsnummers.
- **Het slot is de entropie, niet de rem.** De code is 128 bits; de rem op de
  publieke route houdt ruis tegen en is uitdrukkelijk geen slot (LAT-regel 7).
- **Een link geeft nooit een pas.** Opeisen levert de gewone weg naar een RTG
  Pass, met de ballotage die daarbij hoort; Lifestyle en Business blijven
  menselijke goedkeuring. En een reisgenoot komt in de gegevens van een ánder,
  dus die wordt met de bestaande identiteitscontrole gecontroleerd — er komt
  geen tweede manier bij om vast te stellen wie iemand is.

### 4.9 De reiziger mag stoppen zonder alles kwijt te raken

Wie zijn reis bij RTG onderbrengt terwijl hij hem elders kocht, moet hem er ook
weer uit kunnen halen: de originelen zijn van hem. Invoeren is geen val.

---

## 5. Wat er bewust NIET komt

- **Geen eigen ticketvoorraad zonder de papieren die daarbij horen.** RTG
  verkoopt geen vliegtickets alsof het een luchtvaartmaatschappij of een
  geaccrediteerde agent is. Wat er niet is, wordt niet gespeeld.
- **Geen zevenhonderd zoekresultaten.** Drie complete voorstellen met een
  uitleg waarom, of niets. Een filterbalk is geen advies.
- **Geen AI die zelfstandig annuleert.** Zie 4.5.
- **Geen tweede prijs voor hetzelfde ding.** Eén projectie, gedeeld.
- **Geen kunstmatige haast**, in geen enkele vorm. Het aftellen zegt hoeveel
  dagen er nog zijn en verder niets -- zoals Het Huis dat al doet.
- **Geen ranglijst op reizen.** Geen niveaus, geen "je bent een Gold Traveller",
  geen wedstrijd. Dat is dezelfde grens als bij de spellen en bij het leven
  tussen mensen: wie hard reist is niet beter.

---

## 6. Het wereldpatroon, hier ingevuld

| Laag | Bij RTG Reizen | De regel die hem eerlijk houdt |
|---|---|---|
| **graaf** | de Reis: onderdelen uit alle domeinen en alle herkomsten op één tijdlijn, plus de vooruitblik (wat komt er, wat wordt krap) | leest alleen; bezit geen boeking; deelt de projectie van het domein |
| **beleid** | de reisregels van de reiziger zelf: niet vóór 09:00 vliegen, minimaal 90 minuten overstap, deze bank, dit budget, wat de AI mag uitgeven | het systeem handelt binnen beleid, nooit naar eigen inzicht |
| **cockpit** | de Reisbalie, uitzonderingsgestuurd: alleen wat aandacht vraagt -- ontbrekende bevestigingen, krappe aansluitingen, verlopende documenten, mislukte betalingen | rust is een uitkomst, geen leegte |
| **Rahul** | de concierge die de reis kent en bij elk antwoord zegt waaruit hij het weet | rekent met echte gegevens en noemt zijn bronnen; verzint geen inreisregels (Entourage weigert dat al) |
| **actielog** | elke wijziging, elk besluit, elke inzage, elke automatische handeling -- met wie, waarom en waaruit | groeit aan, wordt nooit herschreven |

---

## 7. Faseplan

Elke fase levert iets dat op zichzelf werkt. Geen fase mag een half object
achterlaten dat de volgende moet afmaken.

### Fase 1 -- De Reis bestaat

Het Journey-object: venster, reizigers, onderdelen met **soort** en
**herkomst**, tijdlijn. Gevuld uit wat er al is (`reiswereld.komend()` levert de
regels al; Het Huis levert de standen al). Nog geen invoer, nog geen bewaking.

*Klaar als:* een lid met een vlucht, een verblijf en een reisaanvraag in drie
verschillende domeinen één reis ziet met één naam, en elk onderdeel nog steeds
naar zijn eigen app wijst.

**Waar fase 1 staat: af** (18 augustus 2026). `kern/reizen.js` (de verdeling) en
`kern/reizen-vorm.js` (wat een Reis is als hij af is), `/api/reis/reizen`, en het
register van `/apps/reizen.html` staat per reis in plaats van als één rij. De
laag leest uitsluitend `reiswereld.komend()` en schrijft niets.

De verdeling gaat in twee ronden, en dat is geen elegantie maar een reparatie:
één ronde op datum liet elk geplaatst onderdeel het venster oprekken, waardoor
een vlucht op de 34e twee losse Dubai-reizen (t/m de 33e en vanaf de 35e) aan
elkaar **lijmde**. Nu vormen eerst de onderdelen mét een eigen venster het
geraamte; daarna worden de losse punten tegen die vastgezette vensters gelegd.
Past een punt bij twee reizen, dan wordt het losgelegd met de reden erbij in
plaats van in de eerste de beste geduwd — par. 4.1 in de praktijk.

Twee dingen die bij het bouwen boven water kwamen en die er los van staan:

- **een verblijf had helemaal geen plaats.** De reiswereld las `v.plaats`, en dat
  veld bestaat niet op een verblijfsrecord — de stad staat bij de zaak. Alle
  hotelovernachtingen stonden dus zonder bestemming in RTG Reizen, en De Reis kon
  ze bij geen enkele reis plaatsen. Opgelost in het domein dat het weet
  (`verblijf/gast.js` projecteert de stad van de zaak), niet in de laag erboven.
- **de stand telde regels en noemde ze reizen.** Een vlucht, een hotel en een
  aanvraag naar Dubai lazen als "3 reizen gepland". Nu er reizen zijn, telt hij
  reizen.

Wat deze fase met opzet **niet** doet: een terugvlucht herkennen. Het
vluchtdomein kent geen vertrekpunt (er zijn alleen boekingen op een vertrek vanaf
de eigen luchthaven), dus zou dat raden zijn. Zodra er retourvluchten bestaan,
heeft een onderdeel een **richting** nodig.

### Fase 2 -- De Invoerbalie

Eén ingang voor documenten en beelden, eerst voor het kantoor, daarna voor het
lid. Regelwerk waar het kan (een boardingpass en een e-ticket hebben een vorm),
een model alleen voor de rest, en per veld: waarde, bron, hoe gelezen,
zekerheid. Het origineel blijft, de codes blijven van de uitgever.

*Klaar als:* acht bestanden erin één reis opleveren, met de onzekere velden
zichtbaar gemarkeerd en geen enkel verzonnen veld ertussen.

**Waar fase 2 staat: de eerste helft** (18 augustus 2026). `kern/invoer.js` (de
balie) en `kern/invoer-lezer.js` (de lezers), `/api/reis/invoer/*`, en de balie
zelf op `/apps/reizen.html`. De reiswereld heeft er een vijfde bron bij; De Reis
groepeert een ingevoerd onderdeel zonder er iets van te weten.

**Twee stappen, en die volgorde ís het ontwerp.** `lees` maakt een VOORSTEL en
verandert niets; pas `bevestig` maakt er een onderdeel van. Een extractie die
zichzelf in een reisplan zet, zet daar vroeg of laat een verkeerde datum in.

**Wat er verifieerbaar gelezen wordt.** De boardingpass-strook (IATA BCBP,
formaat M1) heeft vaste posities: op 31 t/m 33 staat het vertrekvliegveld en
nergens anders. Elk veld wordt op zijn eigen vorm gecontroleerd; wat niet klopt
komt niet mee. Geen model, geen sleutel, geen netwerk — precies de
"controleerbare extractie" uit `CLAUDE.md`. En één eerlijke uitzondering die
niet weg te poetsen is: **het jaar staat niet in een boardingpass.** De standaard
kent alleen een dagnummer. Het jaar wordt afgeleid, dat veld draagt de vlag
`afgeleid`, staat onder de drempel en komt op het scherm als *na te kijken*.

Uit vrije tekst wordt weinig beweerd: een bestemming alleen als hij in de
plaatsenlijst van de Reiswijzer staat, een boekingsnummer alleen als er een woord
voor staat dat zegt dat het er een is. Zes hoofdletters op zichzelf zijn geen
boekingsnummer, en die gok zou een verkeerd kenmerk in een reisdossier zetten.

**Drie grenzen die in code staan en niet alleen hier:**

1. het origineel gaat naar de **eigen kluis** van het lid (RTG Bestanden, met
   quotum, virusscan en verwijderknop) en niet naar een tweede opslag; haalt hij
   het onderdeel weg, dan blijft het bewijsstuk van hem (par. 4.9);
2. de zekerheden komen van de lezer en **nooit van de aanvrager**; een mens mag
   corrigeren, en dan staat er `door u ingevuld` bij dat veld — met de lezing
   ernaast bewaard, niet eroverheen;
3. een ingevoerd onderdeel krijgt de stand `ingelezen` en **geen vinkje**: RTG
   bevestigt hier niets, het document zegt het, en van wie dat document is staat
   in de herkomst (par. 4.3). Bleef er een veld onder de drempel, dan is de stand
   `tecontroleren` en vraagt de reis er aandacht voor.

**De keten die daarop volgt: klaarzetten, een link, een nieuw lid, een
reisgenoot.** `kern/reisuitnodiging.js` + `/apps/reisuitnodiging.html` (de enige
pagina van dit huis die opent voor iemand zonder account). Het reisbureau leest
de bevestigingen van een klant voor, zet de reis klaar en krijgt een link; wie
die opent kan lid worden en de reis overnemen; en hij kan daarna zijn reisgenoot
uitnodigen — die eerst langs de identiteitscontrole gaat, want hij komt in de
reisgegevens van een ander. De regels staan in par. 4.8.

Overgenomen onderdelen landen bij de Invoerbalie en niet in een eigen bak van de
uitnodigingen: anders geeft "waar staat mijn reis" twee antwoorden.

**Twee dingen anders dan hierboven gepland, allebei met reden.** De balie is
eerst voor het **lid** gebouwd en niet voor het kantoor: die weg heeft geen
codenaam-opzoeking en geen kluis-inzage nodig, het origineel hoort in de kluis
van het lid zelf, en het is de kant waar de acquisitie zit — RTG hoeft de boeking
niet te winnen om de reisrelatie te winnen. De kantoorkant loopt straks over
dezelfde kern. En hij **leest geen pdf's en geen foto's**: dat vraagt OCR of een
model. Wat als bestand binnenkomt wordt bewaard als bewijsstuk; gelezen wordt de
tekst die u erbij geeft of een tekstbestand. Doen alsof we een pdf lezen en er
dan een lege extractie uit halen, zou de ergste van de twee zijn.

### Fase 3 -- De bewaking

Wat er verandert, en wat dat raakt. Begint bij de bronnen die dit huis echt
heeft: de eigen domeinen, de Regelwacht (landregels), de documenten en hun
vervaldata, de betalingen. Externe vervoersbronnen komen erbij wanneer ze er
zijn -- en tot die tijd zegt de reis dat ze er niet zijn.

*Klaar als:* een verandering in een domein binnen één scherm zichtbaar is als
gevolg voor de rest van de reis, en een weggevallen bron zichzelf meldt.

**Waar fase 3 staat: de eerste helft** (18 augustus 2026). `kern/reiswacht.js`,
`/api/reis/wacht`, en De Reiswacht op `/apps/reizen.html`. De drie
eerlijkheidsregels van par. 4.2 staan in code én in toetsen:

1. **Een momentopname, geen achtergrondwachter.** Alles wordt berekend bij het
   opvragen; het antwoord zegt dat zelf (`momentopname: true` plus de zin "RTG
   waakt niet op de achtergrond door"). Een echte achtergrondwachter met
   meldingen is een eigen stap met een eigen besluit — niet iets dat hier
   stilletjes bij groeit.
2. **Elke bron meldt zichzelf** — gemeten, stil of `ontbreekt`. De externe
   luchtvaart- en spoorbronnen bestaan niet en staan er precies zo bij, met "RTG
   kijkt hier nu niet mee". Een bron die omvalt wordt `stil` en de rest rekent
   door; valt De Reis zelf om, dan is de wacht stuk (503) en niet "rustig". De
   Reiswijzer loopt per reis, dus zijn bronregel wordt pas ná de lus gezet:
   viel hij bij ook maar één reis om, dan heet hij stil.
3. **Niets beweren zonder eigen bron.** Wat de wacht kan zien: onderdelen die
   aandacht vragen (met hun domein als bron), documenten van het gezelschap die
   verlopen vóór het einde van precies díe reis (uit de datums die het lid zelf
   invulde), en het visum — een open taak is een feit, een ontbrekende taak is
   een **vraag** ("Al geregeld? Dan is dit signaal klaar."), want of het
   geregeld is weet alleen het lid.

Op het scherm is rust een zin ("er speelt op dit moment niets") en geen leegte,
en de bronnenregel staat er **altijd** onder — wie "alles rustig" leest, ziet in
dezelfde oogopslag met hoeveel ogen er gekeken is.

**Wat er nog niet is, en waarom dat er zo bij staat:** de externe vervoersbronnen
(daar is niets aan te sluiten dat dit huis heeft), en de achtergrondwacht met
meldingen. Die tweede kan wél — de SSE- en meldingslaag bestaan — maar hij
verandert het karakter van de functie (RTG belooft dan te waken terwijl u weg
bent) en hoort daarom een eigen besluit te zijn.

### Fase 4 -- De partnerkant

Product, variant, voorraad, tijdslot, voorwaarden, media, afdracht -- met
moderatie vóór publicatie. De leeskant bestaat al (aanbod, bereik, vraagbeeld);
dit is de schrijfkant, met dyncode als fulfilment en de betaalopdracht als
afwikkeling.

*Klaar als:* een kleine ondernemer op zijn telefoon een tijdslot kan sluiten en
dat binnen een seconde in de reis van een lid klopt.

**Waar fase 4 staat: verder dan gedacht, en de rest is af** (18 augustus 2026).
Bij het nameten bleek de schrijfkant grotendeels te bestaan: een zaak met de
`tickets`-capability beheert al activiteiten met prijs, capaciteit en
tijdsloten (`routes/supplier/tickets.js`), leden kopen en betalen via de
bestaande boekingstroom, dyncode en de betaalopdracht staan klaar. Wat er echt
ontbrak waren twee dingen, en die zijn gebouwd:

1. **Een gekochte excursie hoorde niet bij de reis.** Tickets stonden in de
   Mall-bestellingen en de reisagenda, maar niet in de reiswereld — een
   snorkeltocht in Ibiza stond los van de reis naar Ibiza. Nu is
   `activiteiten` de vijfde bron: bestemming uit de zaak (dezelfde reparatie
   als bij de verblijven), de tijd van het slot, herkomst `partner`. Alleen
   wat betaald is — `wacht-op-betaling` vervalt na een half uur vanzelf en zou
   als spook blijven staan. En de wachttekst is van de bron: op een betaald
   ticket wacht **de zaak**, geen reisadviseur; het woordenboek houdt het
   signaal, de bron kent zijn wachter.
2. **De sluitdag** (`kern/activiteitendicht.js`): de manager sluit een dag
   (voor één activiteit of de hele zaak, met een reden die de gast leest —
   "gesloten" is iets anders dan "vol"), kopen weigert per direct, en het
   aanbod toont de dag vooraf als dicht. Sluiten raakt bestaande boekingen
   **niet**: die stil annuleren zou geld afpakken zonder dat iemand erop
   drukte. Het antwoord telt ze en zegt dat daar werk ligt.

Eén mutatie sloeg af en dat staat opgeschreven in plaats van weggewerkt: de
statusfilter naast `paid` in de bron is verdedigingsdiepte tegen een
annuleringsweg die `paid` laat staan; de bestaande routes betalen altijd terug,
dus geen enkele toets kan hem vandaag laten bijten.

**Wat er van fase 4 nog open staat:** moderatie vóór publicatie van
partnerproducten (nieuwe activiteiten gaan nu live zoals al het zaakaanbod — of
dat een aparte keuring verdient is een besluit over het hele aanbodmodel, niet
alleen over reizen), en het partner-dashboard uit de opdracht (omzet,
settlement, analytics) — de cijfers bestaan per zaak al in de leverancier-app.

### Fase 5 -- Samenstellen

Dynamische samenstelling en de knop "los het op": alternatieven zoeken, gevolgen
doorrekenen, klaarzetten. Uitvoeren blijft bij het domein; bevestigen bij de
mens, binnen de drempels uit 4.5.

**Waar fase 5 staat: "Los het op" is af; samenstellen niet** (18 augustus 2026).
`kern/reisoplosser.js`, `/api/reis/los` + `/api/reis/los/doe`, en de knop bij
elke reis met signalen in De Reiswacht.

De knop volgt de drempels van par. 4.5 letterlijk, en dat is de architectuur:

- **Lezen mag altijd.** Alternatieven komen uit de eigen catalogus (bij een
  afgewezen reisaanvraag: eerst dezelfde bestemming) en van het eigen
  vluchtbord (bij een vertraagde vlucht: zonder de vertraagde zelf en zonder de
  geannuleerde). Elk alternatief is een **verwijzing** met de prijs van nu erbij
  — "beschikbaar volgens het bord van dit moment" is het maximum; nergens staat
  "geboekt" of "gereserveerd", en `doe` weigert een alternatief uit te voeren
  (409, met de verwijzing naar het domein).
- **De enige uitvoerbare actie is een taak in de eigen agenda** — na een klik
  van de mens, idempotent (twee keer drukken zet geen tweede taak), en een taak
  kost geen geld en bereikt geen tweede persoon. De visumvraag wordt zo met één
  klik een echte visumtaak; een verlopend document wordt "verleng X vóór
  vertrek".
- **Het voorstel-id is een verwijzing, geen inhoud.** `doe` herberekent de
  voorstellen server-side en zoekt het id daarin op; wat de client stuurt
  bepaalt nooit wat er in de agenda belandt — hetzelfde principe als bij de
  Invoerbalie.
- **En de eerlijkste uitkomst bestaat ook:** op een aanvraag die bij de zaak
  ligt valt niets te doen — *"iets afwachten is geen taak"* (de regel van Het
  Huis), gezegd in plaats van een nepknop.

De keten sluit aantoonbaar: wacht → "los het op" → taak → en de wacht toont
daarna de open taak in plaats van de vraag. Een reparatie die de keten-toets
blootlegde: een ingevoerd onderdeel zonder boekingsnummer had geen kenmerk, dus
niets om een visumtaak aan te hangen — het draagt nu zijn eigen id als kenmerk.

**Wat "samenstellen" (dynamische pakketten uit meerdere domeinen tegelijk) nog
niet is:** dat vraagt prijslogica over domeinen heen en hoort pas nadat de
partnerkant moderatie heeft. Het staat hier zodat niemand het voor vergeten
aanziet.

---

## 7b. Het gezelschap: de mensen rond één reis (31 augustus 2026)

Een reis is zelden van één mens. Deze fase voegt daarom niet "sociaal" toe maar
iets kleiners en preciezers: **de kring rond ÉÉN reis**. Niet een tijdlijn van al
uw vrienden -- die woont in De Salon en in de vriendenlaag -- maar wie er bij
deze reis hoort, wat hij ervan ziet, en wat u met hem deelt.

**Twee rollen, en ze zien met opzet niet hetzelfde.** Een *reisgenoot* reist mee
en ziet het draaiboek; een *meekijker* leeft mee en ziet de bestemming, de
periode en wat u zelf deelt. Dat verschil is de hele module.

**De poort is het product, niet het scherm.** `server/kern/reisgezelschap.js`
draagt `zicht()`, en die werkt met een **witte lijst**: per rol staat
opgeschreven welke velden meegaan. Een veld dat morgen aan een reisonderdeel
wordt toegevoegd -- een stoelnummer, een adres, een prijs -- komt er dus niet
vanzelf bij. Dat is de enige richting die veilig is: een zwarte lijst vergeet je
één keer, en dan staat er een boekingsnummer op het scherm van iemands
schoonmoeder. `test/reisgezelschap.test.js` handhaaft die tabel, en is met een
mutatie nagerekend: draai de lijst om en er zakken drie toetsen.

| van uw reis | u | reisgenoot | meekijker |
|---|---|---|---|
| bestemming, periode | ja | ja | ja |
| draaiboek en tijden | ja | ja | nee |
| boekingskenmerk, prijs, documenten | ja | nee | nee |
| aankomstmoment | ja | ja | als u die schakelaar aan heeft |
| wat u deelt (bericht, beeld) | ja | ja | ja |

**Het aankomstmoment is een handeling en geen meting.** RTG heeft geen externe
vluchtbron -- de reiswacht zegt dat zelf -- dus "uw vlucht is geland" zou hier
verzonnen zijn. En met zo'n bron zou een stand die vanzelf doorloopt volgen
worden. De reiziger drukt dus zelf op *ik ben aangekomen*. De schakelaar bepaalt
niet of hij het mág melden maar wie het ziet.

**Beeld is een verwijzing en geen tweede opslag.** Wat op de tijdlijn staat wijst
naar een bestand in de kluis van de reiziger; de deellaag van die kluis regelt de
toegang. Daarmee zijn drie dingen waar in plaats van beloofd: de bewaartermijn is
die van de kluis, delen gebeurt per bestand en per persoon, en **intrekken werkt
echt** -- wie uit het gezelschap gaat, verliest ook de beelden. Zonder die laatste
stap raakt hij de tijdlijn kwijt en houdt hij de foto's, en dat is een halve
waarheid.

**Wat er bewust niet is** (par. 4 en LIFE.md par. 4 gelden hier onverkort):

- **geen live locatie** -- u deelt een moment, geen stip die meeloopt. Het veld
  bestaat niet, en een toets leest de broncode om dat zo te houden;
- **geen cijfer op het leven tussen mensen** -- geen likes, geen teller wie het
  meest kijkt, geen volgorde op betrokkenheid;
- **niemand wordt in een gezelschap gezet** -- een uitnodiging staat op
  `gevraagd` tot de ander hem zelf aanvaardt.

Wat er nog niet is: de **reisregelaar** -- een reisgenoot die iets voor u mag
klaarzetten dat u bevestigt. De rol staat in het ontwerp en niet in de code; dat
staat hier zodat niemand hem voor gebouwd aanziet.

---

## 7b1. Samen beslissen: vijf privé-contexten, een gedeelde uitkomst (12 oktober 2026)

Het gezelschap kreeg er een laag bij waarin de deelnemers samen tot een
reisvoorstel komen zonder elkaars wensen te zien. Vier stappen, elk een eigen
module, en de kop van elk bestand zegt waarom hij zo is:

| Stap | Module | Wat hij doet |
|---|---|---|
| 1 | `kern/reisgezelschap-opgave.js` | ieder geeft privé een plafond, periodes en voorkeuren op; geen route geeft die van een ander terug |
| 2 | `kern/reisgezelschap-opties.js` (+ `-reken.js`) | per optie "past voor iedereen" / "niet voor iedereen" / "nog niet vast te stellen", en per lezer alleen zijn eigen reden |
| 3 | `kern/reisgezelschap-werkruimte.js` | een projectie per lezer: `groep` gelijk voor iedereen, `jij` alleen over de lezer, blokken en handelingen bij de rol; Rahul legt uit met regelwerk |
| 4 | `kern/reisgezelschap-instemming.js` | ieder stemt apart in op een bevroren versie; een wijziging laat de versie en alle instemmingen vervallen; alles of niets |

Op het scherm staat het in het bestaande blad Samen van het reisscherm, zonder
nieuwe ingang (besluit van de eigenaar, 12 oktober 2026). Een meekijker reist
niet mee en krijgt dit deel niet.

**Aangenomen is niet geboekt.** Een versie waar iedereen mee instemde is een
besluit binnen het gezelschap; klaarzetten (stap 5) en uitvoeren zijn aparte
gebeurtenissen, en geld verlaat het huis daar niet vanzelf.

De datumdoorsnede rekent met periodes, zonder alle dagen uit te schrijven.
Overlappende en aangrenzende eigen periodes vormen één venster; gaten blijven
een grens. Nieuwe opgaven en opties accepteren alleen echte kalenderdatums.
Deze berekening verandert geen ontvanger, instemming of toegang tot de eigen
opgave (afbouw van 11 december 2026).

### Resterend risico: het laagste plafond is te benaderen

Dit staat hier als RISICO en niet als opgelost, en dat is een besluit van de
eigenaar (12 oktober 2026): er wordt geen absolute privacygarantie
gecommuniceerd.

Een uitkomst "past voor iedereen" is een orakel over het laagste plafond van
de groep. Drie remmen beperken dat (`kern/reisgezelschap-opties-reken.js`):
vergelijken in stappen van EUR 50 (plafond omlaag, prijs omhoog), hoogstens zes
nieuwe of gewijzigde opties per etmaal per reis, en die teller zichtbaar voor
iedereen. **Wat ze niet dichten:** wie over meerdere dagen blijft toetsen,
benadert het laagste plafond van de groep tot op EUR 50. Hij leert niet van wie
het is. De server van RTG ziet de opgaven op codenaam; er is geen ruis en geen
versleutelde berekening.

Die grens staat niet alleen hier. Hij reist mee in elk antwoord (`groep.grens`)
en staat onder de werkruimte op het scherm, en `test/reisgezelschap-opties.test.js`
toets 4 houdt vast dat hij er staat. Wie hem dichter wil hebben, kiest een
andere techniek (ruis met een privacybudget, of een berekening die de server
zelf niet kan lezen) -- en verandert dan eerst deze paragraaf.

---

## 7c. De weg terug uit een toezegging (10 september 2026)

Fase 1 t/m 5 gaan over hoe een reis ONTSTAAT. Wat eronder ontbrak was de weg
terug: een bevestigde reis kon door niemand meer worden gewijzigd of afgezegd --
niet door het lid, en ook niet door het kantoor. Beide kanten kregen dezelfde
zin: *"Deze aanvraag is al bevestigd."* Wijzigen en afzeggen zijn het dagelijks
werk van een reisbureau, en ze bestonden geen van beide.

`kern/reisbureau-nazorg.js` (afzeggen) en `kern/reisbureau-wijziging.js` (de
wijziging) sluiten die lus. Vier regels liggen daarbij vast, en ze volgen alle
vier uit dit document:

1. **Het lid vraagt, het kantoor beslist.** Een bevestiging is een toezegging;
   die schrijft het lid niet zelf om. Een verzoek zet de reis op
   `wijziging-gevraagd` met de wens ERNAAST, en een mens past hem toe of wijst
   hem af met een reden. Dat is par. 2.1 in het klein: RTG stelt samen en zet
   klaar, een mens maakt het af.
2. **Afzeggen is een andere stand dan intrekken.** `geannuleerd` is een OPEN
   aanvraag die het lid terugtrekt -- er was niets toegezegd. `afgezegd` is een
   reis die rond WAS. Wie die twee samenvoegt, kan achteraf niet meer zien of er
   ooit iets is beloofd.
3. **Het geld beweegt niet.** Er is geen betaalweg voor een reis van het
   reisbureau, dus een afzegging schrijft `geld.stand = nietGeregeld` met de
   reden erbij en verplaatst niets -- de vorm van `kern/horeca/correctie.js`,
   waar een teruggave een RECHT is dat een mens uitvoert.
4. **Elke stap laat een spoor na** dat aangroeit en nooit wordt herschreven, en
   het lid ziet daarin WAT er gebeurde en niet WIE er in het kantoor op de knop
   drukte -- dezelfde zeef als bij het besluit zelf.

En de reiswereld leerde er een grens bij die de andere kant op wijst: een
**afgewezen** aanvraag blijft juist op de tijdlijn staan. Hij draagt daar het
signaal `aandacht`, en `kern/reisoplosser.js` hangt aan precies dat signaal om
alternatieven uit de eigen catalogus te zoeken. Alleen wat niet meer komt --
`geannuleerd` en `afgezegd` -- valt van de tijdlijn. Wat de afgezegde reis
vandaag NIET krijgt zijn die alternatieven, terwijl juist een reis die het
reisbureau zelf afzegt de plek is waar een lid er een wil. Dat is een gat en
geen besluit; het staat in `TRAVELCOMMERCE.md` par. 8.

---

## 8. Wat V1 minimaal moet zijn om "RTG" te mogen heten

Niet de hele tabel uit de opdracht. Wel deze vijf, want zonder één ervan is het
een boekingssite met een mooie voorkant:

1. **Eén reis** met onderdelen uit meerdere herkomsten (fase 1).
2. **Invoer met bewijs**: origineel bewaard, zekerheid per veld, niets verzonnen
   (fase 2).
3. **Eerlijke bewaking**: met bron en laatste meting, en een stilgevallen bron
   die zichzelf meldt (fase 3, eerste bronnen).
4. **Een uitzonderingsgestuurde balie** voor het kantoor -- de vorm die de kamer
   Reisbureau sinds 18 augustus heeft.
5. **Een spoor**: van elke automatische handeling en elke inzage is achteraf te
   zeggen wie, waarom en waaruit.

En de zin die eronder hangt, voor buiten:

> **Het maakt niet uit waar je reis geboekt is. RTG maakt er één reis van --
> en zegt er altijd bij waar elk stuk vandaan komt.**

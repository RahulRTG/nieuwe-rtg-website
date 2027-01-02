# GELD.md -- RTG Geld als financieel besturingssysteem

Opdracht van Rahul (10 augustus 2026), direct na de samenvoeging van de tien
geldpagina's: stop met denken in elf standen, ga denken in **een financieel
besturingssysteem met elf gezichtspunten**. Dit document legt vast wat dat
betekent, wat er al staat, en in welke volgorde de rest komt. PLATFORM.md
blijft gelden (de schil is een, de domeinkernen blijven); dit document gaat
over wat er BOVEN de domeinen bij komt.

## 0. De kern, in een zin

> RTG Geld weet wat er financieel gebeurt, begrijpt wat belangrijk is,
> voorspelt wat eraan komt, voert veilige handelingen uit binnen de regels
> van het lid, en legt uit wanneer een mens moet beslissen.

Vijf werkwoorden: **weten, begrijpen, voorspellen, uitvoeren, uitleggen.**
Elke nieuwe geldfunctie hoort bij precies een van die vijf te horen; een
functie die bij geen enkele hoort, hoort hier niet.

## 1. De geldgraaf (Financial Graph)

Onder alle standen komt een graaf: een projectielaag die de feiten uit alle
gelddomeinen in EEN vorm naast elkaar zet en er als enige overheen mag
redeneren. Het patroon bestaat al in dit huis en heet `kern/levensgraaf`:
bronnen die niets van elkaar weten, elk hun feiten in dezelfde vorm leveren,
en een motor die er vensters en vooruitblikken van maakt. De geldgraaf
(`kern/geldgraaf/`) is de financiele evenknie.

**Wat de graaf NIET is: een tweede boekhouding.** De regel uit
`kern/geldwereld.js` blijft onverkort staan: pay telt zijn eigen saldi, wbw
zijn eigen verrekeningen, mecenaat zijn eigen sommen. De graaf zet die
uitkomsten naast elkaar en kijkt VOORUIT -- de vooruitblik is een afgeleide
met een eigen naam ("verwachting"), nooit een tweede saldo. Zou de graaf
zelf gaan boekhouden, dan bestaan er twee totalen die uit elkaar lopen, en
een geldscherm dat een ander getal toont dan de wallet is erger dan geen
geldscherm (LAT.md regel 4).

Een feit in de graaf heeft altijd dezelfde vorm: soort, titel, centen
(rauw; het scherm maakt er een keer euro's van), richting (in of uit),
wanneer, herhaling (indien herkend), bron en link naar de stand waar het
echte werk gebeurt.

## 2. Het Command Center (de stand Overzicht)

Het overzicht toont niet wat er IS maar wat het BETEKENT. Elke ochtend
antwoord op drie vragen:

1. **Hoe sta ik ervoor?** -- vrij besteedbaar, buffer in maanden.
2. **Wat komt eraan?** -- vaste lasten komende 14 dagen, verwachting einde
   maand.
3. **Moet ik iets doen?** -- alleen de uitzonderingen, niets anders.

Uitzonderingsgestuurd (ONTWERP.md): een gezond huishouden toont EEN regel
("alles in orde") en verder rust. Rust is een uitkomst, geen leegte: "u
hoeft vandaag niets te doen" is de beste zin die dit scherm kan zeggen.
Geen verslavende patronen -- de dagstart is een moment, geen feed.

## 3. De vier niveaus van automatisering

| Niveau | Gedrag | Fase 1 |
|---|---|---|
| **Kijken** | Rahul analyseert en signaleert | ja |
| **Voorstellen** | Rahul stelt een handeling voor | ja |
| **Klaarzetten** | Rahul vult alles in, het lid bevestigt | ja |
| **Automatisch** | Vooraf per regel toegestane handelingen lopen zelf | alleen interne reserveringen |

De grens is hard: **geld verlaat het huis nooit autonoom.** "Automatisch"
geldt in fase 1 uitsluitend voor interne reserveringen (potten binnen het
eigen tegoed), en alleen als het lid de regel daar expliciet op heeft gezet.
Elke handeling van elk niveau komt in het actielog. Betalen, opzeggen en
alles wat een derde raakt blijft maximaal "klaarzetten".

## 4. Beleid: regels zoals een bedrijf ze stelt

Het lid stelt beleid in; Rahul handelt binnen beleid, nooit naar eigen
inzicht. Voorbeelden van regels: minimale liquide buffer; waarschuwen boven
een maandelijkse bestedingsdrempel; jaarlijkse lasten vooraf reserveren;
giften boven een bedrag altijd extra bevestigen. Elke regel heeft een
niveau (zie par. 3) en staat aan of uit. Geen regel, geen handeling.

## 5. Uitlegbaarheid (de Waarom-knop)

Elke bewering, elk signaal en elke handeling van Rahul is uitlegbaar met
drie dingen: de uitleg in gewone taal, de gebruikte gegevens (welke bronnen,
welke feiten), en het actielog (wie deed wat, wanneer). Het actielog is
append-only: er wordt bijgeschreven, nooit herschreven. AI zonder
verantwoording is hier geen AI maar een orakel, en orakels horen niet in
een geldscherm.

## 6. Een tijdlijn

Alle financiele gebeurtenissen -- betalingen, ontvangsten, reserveringen,
toezeggingen, wijzigingen -- in een tijdlijn: het financiele geheugen van
RTG. Niet alleen banktransacties; alles wat de graaf ziet.

## 7. Wat er bewust NIET komt

- **Gereguleerde beslissingen.** Geen beleggingsadvies, geen krediet, geen
  verzekeringsadvies. Dat vraagt vergunningen, menselijke controle en eigen
  compliance-lagen; als het ooit komt, komt het als apart, expliciet
  ontworpen geheel -- niet als sluipende functie van de cockpit.
- **Autonome betalingen.** Zie par. 3 -- en par. 7b, want de eigenaar heeft deze
  grens op 2 september 2026 opengezet onder voorwaarden.
- **Echte merken als partners of in demobeelden.** Huisregel; demo-data
  gebruikt fictieve namen.
- **Verslavende patronen.** Geen kunstmatige urgentie, geen oneindige
  lijsten; de cockpit is klaar als hij rust geeft.
- **Een tweede boekhouding.** Zie par. 1.

## 7b. Een mandaat MAG geld bewegen -- besluit van 2 september 2026

**Wat er verandert.** De regel was absoluut: geld verlaat het huis nooit
vanzelf, en `server/kern/stuur/mandaat.js` schrijft uit dat een mandaat een
bestelling mag laten voorbereiden en zelfs een verplichting mag laten aangaan,
*betalen niet*. De eigenaar heeft besloten dat een agent binnen een grens wél
zelfstandig mag afrekenen.

**Wat er NIET verandert.** De grens verschuift, hij verdwijnt niet. Een mandaat
blijft een VERSMALLING van bestaand, bewezen vermogen -- het kan nooit iets
toevoegen, en leeg blijft dicht. Wat `voorstel` is in `kern/stuur/beleid.js`
blijft een mens vragen; dit besluit gaat over wat een mandaat mag omvatten, niet
over het opheffen van de bevestigingsniveaus.

**De prijs, en die is niet onderhandelbaar.** Deze verruiming maakt de
correctheid van de geldlaag **blokkerend** in plaats van belangrijk. Vandaag laat
`server/db/merge.js` onder twee gelijktijdige schrijvers een BEVESTIGDE boeking
vallen terwijl de idempotentiesleutel overleeft -- de klant die opnieuw probeert
krijgt "al geboekt" voor een boeking die niet bestaat. Een agent op zo'n laag
laten afrekenen is geld laten verdwijnen met een machine ervoor.

**Daarom de volgorde, en niet andersom:**

1. `TAKEN.md` 7.1 af: `pasToe()` schrijft via `bewerkCollectie`, `merge3` weigert
   op elke collectie die `voorcheck.exactNodig()` als geld herkent, en de toets
   die twee instances op een gedeelde Postgres laat boeken is EERST rood gezien.
2. Pas daarna het mandaat verruimen.

Met het topologiebesluit van dezelfde dag (`PLATFORM.md` par. 3b: een schrijver
per domein) is stap 1 klein geworden -- dagen op iets dat er al ligt, in plaats
van een append-only kernel. Dat is precies waarom die twee besluiten bij elkaar
horen.

**Wat een verruimd mandaat nodig heeft bovenop 7.1**, en dit is geen wenslijst
maar de rekening: een bedrag- en looptijdgrens per mandaat, een ontvanger die
vooraf vaststaat, een bewijsregel per betaling die naar het mandaat wijst, en
een uitgang waarmee een mens het kan intrekken zonder de agent te stoppen.
Zolang die vier er niet zijn, blijft `mandaat.js` staan zoals hij staat.

## 7c. De wallet van elk account -- besluiten van 19 oktober 2026

Dezelfde dag besloot de eigenaar eerst dat gebruiken minimaal een gratis
account vraagt (`AGENTS.md`), dat de wallet daarbij hoort (opladen, het
overzicht, betalen bij een zaak) en dat een terugbetaling die de veegronde
escaleert, als "terugbetaling vastgelopen" op de lijst van de betaalkamer
komt. Daarna volgden vier besluiten die de rest van dat beeld afmaken.

1. **Het paspoort voor elk account, ook een gratis account.** De paspoortpoort
   van RTG Pay (`payGate`, `server/kern/onboarding/lid.js`) gold alleen voor de
   RTG Pass; een ongekeurd gratis account laadde zonder paspoort op tot het
   walletplafond. Nu vraagt hij het paspoort van elk account op elk geldmoment.
   Lifestyle en Business deden het al bij de onboarding. Bewijs:
   `test/paspoort-gratisaccount.test.js`.
2. **Een betaling op controle rondt een mens op naam af.** Een geweigerde
   terugbetaling zet de hele betaling op `CONTROLE_NODIG`, met opzet: daarna
   gaat er niets meer terug, ook geen tweede ticket, tot een mens keek. Uit die
   stand bestond geen weg. Nu zet een kantoormens op naam, met een reden, de
   betaling terug op haar laatste ruststand voor de controle (bevestigd,
   gedeeltelijk of geheel terugbetaald); de geweigerde opdracht blijft staan.
   Geen automatische weg: de statenmachine kent nog steeds geen uitgang, de
   handeling staat apart in `server/kern/betaalwaarheid/controle.js`, en een
   betaling die nooit bevestigd was, kan niet worden afgerond. Op dezelfde lijst
   van de betaalkamer, zonder nieuw scherm. Bewijs: `test/controleafronden.test.js`.
3. **Sturen, betaalverzoeken en tikken ook voor een gratis account.** De
   sociale kant was voor leden. Door besluit 1 heeft een account met geld altijd
   zijn paspoort laten zien, en valt die grond weg. Plafond, grens per boeking,
   eigen limieten en blokkades blijven; de afzender komt uit de sessie, nooit uit
   het verzoek. Bewijs: `test/sociaal-gratisaccount.test.js`.
4. **Het tegoed en de terugstorting ook voor een gratis account** (vierde reeks,
   dezelfde dag). Wie geld kan inleggen, moet het ook terug kunnen halen. Met
   dezelfde paspoortpoort, en terugstorten gaat alleen naar de eigen, gekeurde
   rekening: die hangt aan de sessie, een wijziging wacht, alleen het
   beschikbare deel gaat mee, en de vrijgavepoort (B3) bepaalt nog altijd of
   het open staat. Bewijs: `test/tegoedterug-gratisaccount.test.js`.

## 7d. Verblijven bij RTG Thuis -- besluit van 30 december 2026

De eigenaar besliste: via RTG, de klant betaalt, en de verhuurder krijgt het 1 dag na
vertrek als alles goed ging. Zo loopt het (`server/kern/thuis/geld.js` en `geldvrij.js`):

- **Wanneer de gast betaalt.** Zodra de verhuurder ja zegt; bij een huis dat je direct boekt
  meteen. De gast ziet het bedrag en de voorwaarden en bevestigt precies dat bedrag. Tot dan
  staan de dagen voor hem vast: 2 dagen na het ja, 2 uur bij direct boeken. Daarna vervalt het.
- **Tot de vrijgave staat het vast** op een eigen rekening per verblijf. Beide kanten zien het
  bedrag en de datum.
- **Annuleren.** De gast ziet eerst wat hij terugkrijgt volgens de voorwaarden van het huis;
  de rest is voor de verhuurder. Annuleert de verhuurder, dan krijgt de gast alles terug.
- **Klacht.** Een open klacht houdt het geld tegen. Een medewerker van de Ledenbalie kiest
  hoeveel er teruggaat, met uitleg. Sluit hij de klacht zonder bedrag, dan krijgt de verhuurder alles.
- **Niemand doet iets.** Dan geeft de uurronde het geld de dag na vertrek vrij. Lukt dat
  niet, bijvoorbeeld door een volle wallet, dan blijft het staan en probeert de volgende ronde het opnieuw.
- **Geen borg.** RTG int die niet; dat blijft tussen gast en verhuurder.
- **Klacht van de verhuurder.** Die loopt langs dezelfde weg, maar houdt het geld niet vast en
  trekt niets af bij de gast: er is geen borg.
- **Iemand wist zijn account.** Hij hoort eerst wat er nog vaststaat en bevestigt dan opnieuw. Is
  de verhuurder weg, dan krijgt de gast van een komend verblijf alles terug. Is de gast weg, dan
  gelden de voorwaarden en krijgt de verhuurder zijn deel. Een open klacht van een vertrokken gast
  blijft het geld vasthouden tot een medewerker beslist. Het deel van wie weg is blijft staan en
  is een taak in de klachtenrij van de Ledenbalie, met bedrag en nummer en zonder naam. Wat
  ermee gebeurt als niemand zich meldt, is nog een besluit van de eigenaar.
- **De verhuurder kan het verblijf niet door laten gaan, maar kreeg het geld al.** Tot dertig
  dagen na vertrek kan hij dat zelf melden, zolang de gast niet was ingecheckt; anders beslist
  een medewerker bij een klacht. RTG betaalt de gast meteen en houdt dat in op de volgende
  uitbetalingen van de verhuurder (`geldvoorschot.js`). Met de eigen knop kan er een zo'n bedrag
  tegelijk openstaan; wat openstaat is een taak in de klachtenrij van de Ledenbalie.
- **Boven € 5.000 per verblijf** betaalt de gast in delen via RTG Pay (`geldin.js`), met een dag
  de tijd bij direct boeken. Het verblijf gaat door als alles binnen is; betaalt hij niet verder,
  dan krijgt hij terug wat er al was. Boven € 50.000 spreken zij het zelf af, en dat staat vooraf
  op het scherm.

**In productie mag dit pas open via de betaalpartner met uitgestelde uitbetaling.** RTG bewaart
geen geld van derden. De tussenrekening is nu een regel in het grootboek van RTG Pay; bij het
openzetten hoort daar het uitgestelde uitbetalen van de partner onder (`server/betaal/connect/`,
`server/kern/betaalopdracht/`). Dat dwingt de code af met een eigen poort naast die van RTG Pay:
`geld.verblijf_vasthouden` in het vrijgaveregister. Die gaat pas open met een gezonde
Connect-koppeling, een open partnerafrekening en het vastgelegde besluit `verblijf.uitgesteld`
(de afspraak met de betaalpartner). Lokaal en in de toetsen staat hij open.

**Is de poort dicht**, of is hij niet te lezen, dan staat vooraf op het scherm dat betalen via RTG
nog niet kan en dat gast en verhuurder de betaling zelf afspreken. Een boeking vervalt dan niet
om niet-betalen: wat nog op betaling wachtte gaat door, en beide kanten krijgen bericht. Geld dat
al vaststond wordt altijd afgewikkeld, ook met de poort dicht.

## 7e. Een betaling waarvan het antwoord wegviel -- herstel van 31 december 2026

Betaalt een lid en valt het antwoord van RTG Pay weg, dan weet het domein niet of er
geld is afgeschreven. Voor elke betaalweg van een lid geldt nu dezelfde regel:

1. **Eerst de poging, dan de betaling.** Voor er geld beweegt staat er een poging op de
   rij (`server/lib/betaalpoging.js`). Zij gaat er pas af als RTG Pay ja of nee zegt.
2. **Eerst het bewijs, dan het einde.** Bij annuleren, weigeren, verlopen en account
   wissen vraagt het domein eerst aan RTG Pay of er is betaald. Dan gaat het geld terug
   langs de bestaande terugweg, met een vaste sleutel per rij.
3. **Ook later nog.** Zolang de poging openstaat, vraagt een ronde het na. Blijkt er
   alsnog betaald, dan wordt de koop afgemaakt of gaat het geld een keer terug.
4. **Het scherm zegt wat het weet.** Zonder uitsluitsel staat er nooit "niets
   afgeschreven", maar dat RTG Pay het nog niet heeft bevestigd.

Bij een bestelling of rit uit de app bewaart RTG Pay de ontvangst onder de sleutel van de rij.
Daar komt er vooraf geen poging bij, maar zet een onbetaalde rij die stopt `nagaan`
(`server/kern/pay/laatbetaald.js`): een betaling die dat stoppen kruist, gaat zo altijd terug.
Dat de keuken intussen begon of de chauffeur vertrok, maakt een betaling niet ongeldig.

Het geldt voor de tafel, de Mall, RTG Thuis, modebezorging, bestellingen en ritten uit de
app, ritten bij een vervoerder, kaartjes van RTG Podium en de winkel van de Foundation.
RTG Eten had zijn eigen weg al (`server/kern/eten/stoppen.js`, `laatGeld`).

**En wie zijn account wist (1 januari 2027).** Een oplading die pas daarna wordt bevestigd, gaat terug naar de
betaalmethode waar het geld vandaan kwam (`server/kern/pay/oplaadwaarheid.js`). Staat er nog saldo, dan krijgt
het lid voor het wissen een geldcode, waarmee hij het op een nieuw account ophaalt (`server/kern/pay/geldcode.js`).
Wij bewaren alleen de hash van die code en de rekening. Een codenaam met zo'n rekening gaat nooit naar een nieuw lid.
De code is zeven jaar geldig (besluit van de eigenaar, 2 januari 2027), even lang als het grootboek bewaard blijft.
Daarna weigert hij en blijft het geld staan; wat er dan mee gebeurt is nog een besluit, na advies van een jurist.
Ook open: een betaling bij een zaak zonder uitslag,
of een tafel of verblijf, kan na het wissen nog steeds niet vanzelf terug; dat hoort het lid vooraf.

## 7f. Geld naar een bank -- eisen van de eigenaar, 1 januari 2027

Tot die dag kreeg de bank een opdracht binnen het verzoek zelf. Ging dat verzoek daarna niet door,
dan ging onze boeking terug en de opdracht aan de bank niet. Nu is de volgorde vast, op een plek
(`server/kern/betaalopdracht/`) voor elke uitbetaling: lid, zaak, RTG Rekening en Foundation.

**Boeken en opdracht vastleggen → beurt nemen → bank bellen → uitkomst vastleggen.** Elk een eigen vastlegging.

| Eis | Hoe | Bewijs |
|---|---|---|
| Crash tussen boeking en bank | de opdracht ligt in dezelfde vastlegging als de boeking; de ronde pakt hem op (`aanbieden.js`) | proces gedood met `kill -9`, PostgreSQL |
| Nooit dubbel naar buiten | een beurt per opdracht; wat misschien is aangekomen wordt nagevraagd en niet opnieuw verstuurd; na 20 uur gaat het ook met de hand niet meer weg, want een bank vergeet een sleutel (`inzending.js`) | een bank die elke aanroep telt |
| Bank betaalt, antwoord kwijt | de ronde vraagt het na met oplopende tussenpozen en vergelijkt het bedrag (`navraag.js`) | proces gedood nadat de bank betaalde |
| Afstemmen met de bank | camt.053 of MT940 naast de rij: dubbel, ander bedrag, retour, onbekend, ontbrekend (`afschrift.js`, kamer RTG Rekening) | eigen bestand volgens de standaard |
| Meer servers tegelijk | de beurt is van een proces; een botsing raakt alleen die ene opdracht | drie processen op een rij van tien |
| Niets blijft liggen | de ronde loopt elke minuut op elke server; niets hangt aan het geheugen | als hierboven |

Toetsen: `test/uitbetaalvolgorde.test.js`, `.pg.test.js`, `test/uitbetaalinstanties.pg.test.js`, `test/bankafschrift-route.test.js`.
Zonder de beurt ging in die proef elke opdracht drie keer naar de bank.

**Wat dit niet is.** De bank in de proef is nagemaakt. `uitbetaalgate.json` blijft dicht tot het met de
proefomgeving van een echte partner is aangetoond. Afschriften komen nu als bestand binnen; vanzelf ophalen
vraagt die partner. Een bestand sluit niets: overnemen vraagt twee handtekeningen (besluit 24 september 2026).
Met de losse Rust-motor is deze crashproef nog niet gedaan. Wie een rail aansluit, geeft `referentie` mee als
EndToEndId en beantwoordt `haalUitbetaling`. Weigert de bank een opdracht van een werkruimte later
definitief, dan zegt de uitgave dat het geld terug is en kan een ander dan de indiener haar heropenen
(`server/bedrijf/uitgave-teruggekomen.js`).

## 8. De elf gezichtspunten

| Stand | Rol in het systeem |
|---|---|
| Overzicht | het command center; orkestreert, bezit niets |
| Bank | geldinfrastructuur |
| Wallet | passen, toegang, credentials |
| Wie betaalt wat | sociaal geld |
| Metier | inkomen en loopbaan |
| Balans | financiele context en welzijn |
| RTG-code | vertrouwde identificatie |
| Lab-fonds | collectief geld |
| Mecenaat | filantropie |
| Logboek | vermogen en bezit |
| Nalatenschap | lange-termijn continuiteit |

Het lid hoeft niet tussen elf werelden te springen: het overzicht en Rahul
orkestreren, de standen zijn de gespecialiseerde motoren eronder.

## 9. Faseplan

| Fase | Wat | Status |
|---|---|---|
| 1 | geldgraaf (projectie + vooruitblik 7/30/90 + patroonherkenning terugkerende posten), beleid met vier niveaus, reserveringen (potten), actielog, cockpit-herbouw van Overzicht, gegronde Rahul, tijdlijn | in aanbouw |
| 2 | abonnementen-intelligence (prijsstijging, ongebruikt, opzegmoment), scenario-vooruitblik (voorzichtig / met reis / met aankoop) | -- |
| 3 | inkomen via Metier volledig in de graaf (salarisontwikkeling, vrije-ruimte-vergelijking), Balans als financial wellbeing | -- |
| 4 | asset ledger in Logboek (waarde, jaarkosten, verwachting per bezit), Wie betaalt wat automatisch (context herkent de groep) | -- |
| 5 | Wallet als credential/entitlement-laag met verloop-signalen, Nalatenschap-kluisverzwaring (vrijgavevoorwaarden, versiegeschiedenis, inzage-audit) | -- |

Elke fase levert werkende, geteste software op; geen fase begint voordat de
vorige zijn toetsen heeft (LAT.md: een toets die je niet hebt zien zakken
is geen toets).

## 10. RTG Pay als betaalnetwerk -- uitwerking van 1 januari 2027

Uitgangspunt van de eigenaar: niet opnieuw bouwen en geen landelijk netwerk vervangen, maar ze verbinden.
De twaalf uitbreidingen, naast wat de code heeft. Volgorde is afhankelijkheid, geen datum.

| # | Uitbreiding | Wat er al is | Wat erbij komt | Wacht op |
|---|---|---|---|---|
| 7 | Afwikkeling | par. 7f | proef met een echte partner, dan de grendel | partner |
| 10 | Veerkracht | par. 7f, noodstop, CURE | zelfde proef op de Rust-motor; uitval van een hele partner | -- |
| 9 | Bescherming | herstel na een verloren antwoord en na het wissen van een account (7e) | geschillen | wat er na zeven jaar met niet opgehaald geld gebeurt |
| 3 | Meer valuta | opdrachten en Economic Runtime dragen een valuta | beide deelboeken en de motor; zie hieronder | -- |
| 8 | Regels per land | bevoegdheden, vrijgavepoort | KYC en KYB aansluiten, monitoring als signaal voor een mens | vergunning of partner |
| 1 | Een rail-interface | inkomend: Stripe, Mollie, Adyen; uitgaand: een interface | keuze op recht, beschikbaarheid, zekerheid en dan pas prijs | partner |
| 2 | Rekening naar rekening | iDEAL via de provider | betalen zonder eerst op te laden, met naamcontrole | partner |
| 6 | Accepteren buiten RTG | vraagcode, kassacode, App Store | openbare API, betaalpagina, terugbetaling, mandaat | 7 en 8 |
| 5 | Betaaladres | codenaam, RTG-code | koppelen aan nummer of e-mail, alleen als de ontvanger dat wil | privacybesluit |
| 12 | Betaling met context | factuur, bestelling, btw-reservering | per doel afgeschermd delen | -- |
| 4 | Wisselen | niets | via een bevoegde partner; RTG houdt geen valuta aan | 3 en partner |
| 11 | Open netwerk | camt.053 inlezen | pain.001 uit, regels en toelating voor deelnemers | al het bovenstaande |

**Meer valuta zonder tweede waarheid.** Een rekening krijgt een valuta en verandert er nooit van. Een boeking
tussen twee valuta bestaat niet: wisselen is twee boekingen, elk sluitend in hun eigen munt, met een koersbewijs.
Bedragen zijn hele kleinste eenheden; het aantal decimalen komt uit een vaste tabel (JPY 0, EUR 2, KWD 3). Alles wat
er nu staat is EUR. De sluitcontrole telt per valuta en nooit erover heen. JavaScript en Rust gaan samen om, in schaduw.

**Regels die niet sneuvelen.** CURE vindt fouten en stelt voor, maar boekt, corrigeert en opent niets. Geen merk
als partner voordat er een contract is. Routekeuze mag nooit een opdracht die misschien al weg is langs een
tweede rail sturen. Cijfers over Wero en andere netwerken uit het voorstel zijn hier niet nagetrokken.

# Een compleet luchtvaartsysteem in RTG

*Onderzoek en concept, 22 december 2026. Vervolg op
[RTG voor luchtvaartmaatschappijen](luchtvaart.md). De eigenaar koos diezelfde dag voor
allebei tegelijk bouwen. Van de reisinformatie en de orderkern staat nu een eerste oefenversie in de
code (par. 6). Niemand is benaderd.*

## 1. De conclusie

**RTG kan een beter boekingssysteem maken door niet het ticket centraal te zetten, maar de hele
reis.** Dat is ook de richting die IATA zelf kiest, met één order in plaats van losse
boekingen, tickets en bonnen.

Drie keuzes dragen het plan:

1. **RTG spreekt de taal van IATA, maar speelt geen IATA.** IATA is de brancheorganisatie van
   airlines. Een airline moet met andere airlines kunnen blijven werken. Een systeem dat die
   afspraken niet volgt, kan zij niet gebruiken.
2. **De reiziger krijgt één plek voor alles**, met bij elk antwoord de bron en de tijd.
3. **De eerste klant is een nieuwe of kleine airline.** Een grote airline vervangt haar systeem
   niet in één keer.

De belofte aan de airline: **"Zie alles wat er verandert, en bevestig het in één keer."**

## 2. Waarom nu

- De standaarden NDC en ONE Order zijn volgens [IATA](https://www.iata.org/en/iata-repository/pressroom/fact-sheets/fact-sheet-one-order)
  open voor iedere partij, ook zonder lidmaatschap. Er bestaat een keuring voor.
- De markt is in beweging. In mei 2026 startte Riyadh Air
  [met een orderplatform van FLYR](https://www.globenewswire.com/news-release/2026/05/20/3298155/0/en/FLYR-Powers-Riyadh-Air-s-Debut-as-World-s-First-Full-Service-Airline-Built-for-Modern-Retailing.html),
  zonder het traditionele ticket als kern. **Dit idee is dus mogelijk, maar niet nieuw.**
- Grote airlines gaan stap voor stap. IATA noemt een
  [brug tussen oud en nieuw](https://www.iata.org/contentassets/5f381dc8a61e4c8bb90a6323358f2218/mar-offers-orders-transformation-best-practices.pdf)
  gebruikelijk.
- In IATA's [reizigersonderzoek van 2026](https://www.iata.org/en/pressroom/2026-releases/10-28-iata-2026-global-passenger-survey-travelers-biometrics-ai-entry-requirements/)
  wil 82% een telefoon met betalen, paspoort en klantenkaarten samen.

**Waar RTG kan winnen:** FLYR en Amadeus verkopen aan airlines. RTG heeft daarnaast de reiziger,
het hotel, de taxi en het restaurant. Een wijziging kan dus de hele reis meenemen.

## 3. De functies van IATA, één voor één

Drie routes: **maken** (RTG bouwt het), **aansluiten** (RTG gebruikt de officiële bron) en
**niet doen** (hoort bij IATA of de airline).

| Functie | Wat het doet | Wat RTG nu heeft | Route |
|---|---|---|---|
| NDC | Vluchten en extra's aanbieden aan verkopers | Niets | **Maken**, volgens de standaard |
| ONE Order | Eén order voor de hele reis | Een reisketen met offerte, akkoord en levering (`kern/reisbureau-keten.js`) | **Maken**, volgens de standaard |
| Instapkaart (BCBP) | Leesbare barcode voor elke luchthaven | Kan zo'n barcode lezen (`kern/boardingpass-lezer.js`), eigen pas in de oefenversie | **Maken** |
| Timatic | Welke papieren iemand nodig heeft | Reiswijzer, als indicatie voor een Nederlands paspoort (`kern/reis.js`) | **Aansluiten**; een fout betekent niet mee mogen |
| Bagage volgen (Resolutie 753) | Vastleggen waar elke koffer is | Vijf stappen in de oefenversie (`kern/luchthaven/grond.js`) | **Maken**, met scans van de luchthaven |
| One ID | Reizen met één digitale identiteit | Kluis met toestemming per vraag (`kern/paspoort.js`) | **Maken**, zonder gezichtsscan |
| BSP | Geld tussen reisbureaus en airlines | Eigen betalingen en facturen | **Aansluiten** |
| Clearing House | Geld tussen airlines onderling | Niets | **Aansluiten**, via de airline |
| Samen vliegen (interline) | Eén reis met meer airlines | Niets | **Maken**; daarna contracten per airline |
| Extra hulp en maaltijden (SSR-codes) | Rolstoel, dieet, kind alleen | Rolstoel bij vervoer op de grond | **Maken** |
| Dieren (LAR) | Regels voor dieren aan boord | Niets | **Aansluiten** op de regels van de airline |
| Gevaarlijke stoffen (DGR) | Wat er wel en niet mee mag | Niets | **Aansluiten**; simpele uitleg voor reizigers |
| CO2 Connect | Uitstoot per reiziger | Een schatting voor vervoer over land | **Aansluiten** |
| Dienstregeling (SSIM) | Vluchtschema's uitwisselen | Vlucht per vlucht invoeren | **Maken** |
| Start- en landingstijden (slots) | Verdelen van plek op drukke luchthavens | Niets | **Niet doen**; airline regelt dit |
| Codes van airlines en luchthavens | Unieke namen, zoals AMS | Eigen vluchtnummers | **Aansluiten** |
| Erkenning van reisbureaus | Tickets mogen verkopen | Een soort zaak "reisbureau" | **Aansluiten**; apart besluit van RTG |
| Vracht (ONE Record, CASS) | Digitale vrachtbrief en betaling | Niets | Later, als een airline het vraagt |
| Veiligheidskeuring (IOSA) | Controle van een airline | Niets | **Niet doen**; RTG mag alleen tonen dat zij bestaat |
| Opleidingen en cijfers | Cursussen en onderzoek | Leeromgeving | Alleen uitleg over het eigen systeem |

Alleen de functies met een bronlink in dit document zijn opgezocht. De korte uitleg van de andere
is algemene kennis en moet vóór de bouw worden nagekeken.

## 4. Alles weten, voor de reiziger

| Moment | Wat de reiziger ziet |
|---|---|
| Vóór het boeken | Totale prijs, wat er inbegrepen is, papieren, overstaptijd, uitstoot |
| Thuis | Wanneer vertrekken, wat mag er mee, is het vliegtuig al onderweg |
| Luchthaven | Rij bij de controle, looproute, plek van de koffer |
| Gate | Echte instaptijd, reden van vertraging, wie helpt |
| In de lucht | Haal ik mijn overstap, wat staat er klaar na de landing |
| Aankomst | Band, vervoer, laatste scan van de koffer, het bed voor vannacht |
| Bij problemen | Rechten, keuzes en gevolgen, voordat iemand kiest |
| Na de reis | Bonnen, geld terug, klacht, verloren koffer |

### De eerlijkheidsregel

Elk antwoord heeft een van drie standen: **zeker**, **verwachting** of **weten we nog niet**. De
bron en de tijd staan erbij. Is een bron te oud, dan verandert "zeker" vanzelf in "weten we nog
niet". Dit volgt de regel van de Reiswacht: nooit rust beloven zonder bron.

Verder: grote letters en voorlezen, meer talen, werkt zonder internet met de laatste stand, een
vertrouwd persoon mag meekijken als de reiziger dat aanzet, en een mens is altijd te bereiken.

Vanaf 23 oktober 2027 moeten airlines na een storing digitaal uitleggen welke rechten iemand
heeft, aldus [een advocatenkantoor](https://www.eversheds-sutherland.com/en/france/insights/pl-legal-alert-reforma-praw-pasazerow-lotniczych).
**Dit scherm is dus ook iets wat een airline nodig heeft.**

## 5. Het boekingssysteem

### Wat het beter moet doen

"Beter" is pas waar als het gemeten is. Dit zijn de tien proeven. Een airline doet ze op haar
eigen systeem en op dat van RTG.

| # | Klus | RTG slaagt als |
|---:|---|---|
| 1 | Hele reis een dag later | Alle gevolgen op één scherm vóór het bevestigen |
| 2 | Eén van twee reizigers valt af | De ander houdt alles |
| 3 | Hond, rolstoel en extra koffer erbij | Eén keer betalen, alle partijen weten het |
| 4 | Vlucht met 180 mensen geschrapt | Iedereen heeft een keuze, zonder dubbele stoelen |
| 5 | Groep van 40 met losse betalers | Ieder betaalt zelf, de groep blijft samen |
| 6 | Geld terug na gedeeltelijk vliegen | Berekening is na te lezen |
| 7 | Reis met twee airlines | Beide zien dezelfde stand |
| 8 | Medewerker maakt een fout | Vóór bevestigen te stoppen, daarna te herleiden |
| 9 | Internet valt uit | Balie kan verder en werkt later bij |
| 10 | Nieuwe medewerker, eerste dag | Doet klus 1 zonder hulp |

We meten tijd, aantal handelingen, fouten en of een nieuwe medewerker het alleen kan.

### Wat erin zit

| Onderdeel | Voor de airline |
|---|---|
| Aanbod | Eigen prijzen, bundels en regels, met uitleg waarom iemand een prijs ziet |
| Voorraad | Stoelen die nooit dubbel worden verkocht |
| Order | Eén reis met vlucht, stoel, koffer, hulp, hotel en betaling |
| Wijzigen | Voorstel, akkoord en bevestigen als één geheel |
| Storing | Honderden orders tegelijk, met kwetsbare reizigers eerst |
| Balie en telefoon | Snel met toetsenbord, voor wie dit de hele dag doet |
| Verkoop | Eigen website, eigen app, reisbureaus en bedrijven uit dezelfde voorraad |
| Geld | Betaling, terugbetaling en verkoopcijfers die op elkaar aansluiten |
| Groepen en bedrijven | Losse betalers, budget en toestemming |
| Vertrek | Inchecken, stoelen, gate en passagierslijst |
| Koppelingen | Volgens de open standaard, plus een oefenomgeving |

**De belangrijkste belofte is weg kunnen.** De airline krijgt al haar gegevens mee in een open
vorm. Een systeem waar je makkelijk weg kunt, moet elke dag beter zijn.

### De moeilijkste regel

RTG is zelf reisbureau én levert straks het systeem. Een airline vraagt dan terecht of RTG haar
cijfers gebruikt om zelf te verkopen. Daarom:

- Het reisbureau van RTG ziet niets uit het airlinesysteem dat andere reisbureaus niet zien.
- Vluchten staan in een neutrale volgorde. Voor boekingssystemen gelden daar ook EU-regels voor.
- Een onafhankelijke controleur mag dit nakijken.

## 6. Hoe ver is RTG nu?

**Er staat een werkende oefenversie, geen systeem dat een airline kan gebruiken.** De code staat in
`server/kern/luchthaven/`; de proeven in `test/vluchtorder*.test.js`, `test/reis-*.test.js`, `test/heelreis*.test.js`,
`test/reisinfo.test.js` en `test/reisoverzicht.test.js`.

| Werkt nu | Bewezen met |
|---|---|
| Een vlucht verkopen met een aantal stoelen en een prijs | Geen stoel dubbel bij 2.000 orders tegelijk; ook niet met twee servers op één PostgreSQL-database (60 orders) |
| Eén order voor 1 tot 9 reizigers | Een order lukt helemaal of helemaal niet |
| Andere vlucht, reiziger afmelden, annuleren | Eerst een voorstel, dan akkoord; is een prijs, tijd of voorwaarde intussen anders, dan gebeurt er niets |
| Geschrapte vlucht: omboeken zonder meerprijs | Ook als de nieuwe vlucht duurder is |
| De hele reis in één keer: vervoer, vlucht, vervoer | Lukt één onderdeel niet, dan wordt alles teruggedraaid, ook een kaartje dat net betaald was |
| Valt de server uit tijdens het boeken, dan raakt er geen geld kwijt | Op een echte PostgreSQL-database is de server op vier plekken hard gestopt. Er is niets dubbel betaald, en laat het lid de reis los, dan is elke cent terug |
| Alle gevolgen van een andere vlucht in één overzicht | Hotel, tafel, taxi, activiteit, eigen agenda en een gekoppelde reisverzekering |
| Eén reisnummer en één overzicht per reis | Per dienst: vast of niet, wie levert, wat u betaalt en wat u terugkrijgt |
| De verzekeraar antwoordt tijdens de verstoring | Een mens bij de verzekeraar beslist; het lid ziet vooraf wat er wordt gestuurd |
| Zelf een ander hotel of een andere tafel zoeken | De oude boeking blijft tot de nieuwe is bevestigd; na een nee vraagt RTG de volgende |
| Regelen op de bestemming: slapen, eten, clubs, vip-shopping, wellness, activiteiten, huurauto | Alleen wat op die dagen echt vrij is; geen aanbod betekent geen regel |
| Retour en tot zeven overstappen per richting, in één order | Geen stoel dubbel en geen halve order: 300 kopers tegelijk op drie vluchten, en 40 met twee servers op één database |
| Kiezen uit goedkoopst, snelst, comfortabelst en betrouwbaarst | Een route die meer dan drie keer zo lang duurt als de snelste van die dag wordt niet aanbevolen |
| Zes reisvragen met zekerheid, bron en tijd | Een bord dat achterloopt wordt "weten we nog niet" |

| Er ontbreekt nog | Waarom dat telt |
|---|---|
| Betalen, geld terug en een echt ticket | Zonder dit is het geen verkoop |
| Stoelkeuze en kinderen | Zonder dit is het geen gewone reis |
| Cijfers over vertragingen | "Betrouwbaarst" kijkt nu alleen naar bescherming en ruimte bij het overstappen |
| Wisselkoersen | De vervoerder vult de prijs in euro zelf in; RTG rekent niets om |
| Een externe vluchtbron en tickets van elders | De reisinformatie gaat nu alleen over de eigen oefenluchthaven |
| Een eigen, afgesloten omgeving per airline | Nu is er één luchthaven, geen airline als klant |
| De rest annuleren als de reis al begonnen is | Wie onderweg strandt, kan omboeken. Geld terug voor de vluchten die nog komen regelt hij nu zelf met de vervoerder |
| Verder reizen na meer dan een etmaal wachten | RTG zoekt een volgende verbinding tot 24 uur na de landing. Gaat er pas later iets, dan staat er geen keuze en helpt de vervoerder |
| Papieren voor een overstap | De indicatie geldt voor een verblijf. Of een land een apart transitvisum vraagt, weet RTG niet |
| De hele reis met terugreis | Vervoer van deur tot deur kan nu alleen bij een enkele reis vanaf RTG Airport |
| Voorwaarden per tarief | RTG kent per vlucht één percentage voor geld terug; vult de verkoper niets in, dan staat er "nog niet bekend" |
| Aansluiting op NDC en ONE Order | Zonder dit kan een airline niet samenwerken met andere |
| Andere paspoorten dan het Nederlandse | De Reiswijzer geeft nu alleen daarvoor een indicatie |

### De hele reis als één geheel

**De regel: de airline beheert de vlucht, RTG helpt de hele reis te regelen.** Zo werkt het nu:

1. **Boeken.** Het lid kiest vertrekpunt, vlucht en eindpunt, ziet één totaal en tikt één keer. De
   vlucht en de ritten worden eerst vastgelegd, de kaartjes als laatste, want daar beweegt geld.
2. **Aankleden.** RTG laat zien wat er op de bestemming vrij is. Clubs alleen vanaf 18 jaar.
   Vip-shopping is een afspraak die een modehuis of juwelier zelf aanbiedt; RTG verzint die niet.
   Waar vooraf betaald moet worden, gaat het verder in de app die daarbij hoort.
3. **Verschuiven.** Gaat de vlucht een dag later, dan staat per onderdeel wat er gebeurt. Een kamer
   of tafel die niet duurder is, staat al aan. Kost hij meer, dan zet het lid hem zelf aan.
   - RTG rekent in nachten: wie om twee uur 's nachts landt, heeft de kamer van de avond ervoor nodig.
   - Ligt de terugreis vast, dan schuift alleen het begin van het verblijf. Zo ontstaat er geen nacht
     zonder bed en ook geen nacht te veel.
   - Schuift het lid terug naar de eerste vlucht, dan trekt RTG de aanvraag in en blijft de eerste
     boeking staan.
   - Gaat er iemand niet mee, dan annuleert RTG de taxi die over is en noemt het de kaartjes die over
     zijn. Kosten staan er altijd vóór het akkoord.
   - Boekte het lid de extra nachten al zelf, dan vraagt RTG er niets bij. Mist er nog een nacht, dan
     vraagt het alleen die.
   - Verschuift de reis nog eens terwijl er al een aanvraag loopt, dan vervangt RTG die aanvraag door
     een nieuwe. De kosten tellen dan één keer.
4. **Doorzoeken.** Zegt een hotel nee, dan vraagt RTG het volgende in dezelfde plaats, nooit duurder
   dan wat het lid goedkeurde. Lukt niets, dan blijft de oude boeking staan en krijgt het lid bericht.

5. **Overzien.** Alles van een reis staat onder één reisnummer. Per dienst staat er of het vastligt,
   wie verantwoordelijk is, wat er betaald is en wat annuleren kost. Zegt een hotel of restaurant nee,
   dan staan er andere mogelijkheden bij. Kan RTG iets niet lezen, dan zegt het overzicht dat.
   - "Alles samen" is wat echt doorgaat. Een nee telt niet mee, en van een kamer en haar vervanger
     telt er één. Kent RTG een prijs niet, dan staat er van hoeveel onderdelen de prijs ontbreekt.
   - Schoof de reis op en bleef een hotel staan, dan blijft het in de lijst, met wat er niet past.
6. **De verzekeraar vragen.** Heeft het lid zijn reisverzekering gekoppeld, dan kan het een andere
   vlucht voorleggen vóór het akkoord geeft (zie `docs/verzekeraars.md`, paragraaf 3, idee 1).

Wat dit niet doet:

- **Alleen zaken en vervoerders die bij RTG zijn aangesloten.** Treinen, airlines en hotels van buiten
  vragen elk een contract en een koppeling.
- **Een aanvraag is geen bevestiging.** Een taxi is zeker als een chauffeur hem aanneemt, een kamer
  als het hotel ja zegt.
- **Kaartjes voor bus en trein gaan niet mee** als de vlucht verschuift. Dat beslist de vervoerder.
- **Een andere tijd van een restaurant** staat bij de reis als "de zaak stelt deze tijd voor". Een knop
  om daarop te antwoorden is er nog niet. Past die tafel na een
  nieuwe wijziging niet meer, dan trekt RTG de aanvraag kosteloos in.
- **Een rit waarvan de chauffeur al onderweg is, verzet RTG niet.** Dat staat erbij, met wat het lid
  zelf kan doen. Hetzelfde geldt als de nieuwe tijd al voorbij is of de vlucht ergens anders landt.
- **Na een uitval rondt RTG een reis niet vanzelf af.** Bij Mijn reizen staat dan "Niet afgerond". Tikt het
  lid op Afronden, dan laat RTG alles los wat er al lag en gaat het geld terug.
- **Eén reis verkopen kan juridisch een pakketreis zijn.** Dan is de verkoper verantwoordelijk voor
  het geheel en gelden er regels voor garantie. Laat dit nakijken voordat er echt geld loopt.

De code: `server/kern/mobiliteit/heelreis*.js`, `server/kern/luchthaven/` (`verbinding*.js`, `overstap.js`, `order-*.js`, `gevolgen*.js`),
`server/kern/bestemmingsaanbod.js`, `server/kern/reisoverzicht.js`, `server/kern/reispolis.js`, `server/kern/verblijf/vervang.js` en
`server/kern/ervaring/tafel-vervang.js`.

### Overstappen

| Wat | Hoe het nu werkt |
|---|---|
| Minimale overstaptijd | 60 minuten als de overstap beschermd is, 120 als u zelf overstapt, 180 als u naar een andere luchthaven of een ander station moet. Vraagt de vervoerder meer, dan geldt dat. Dit zijn aannames van RTG. Twee luchthavens binnen anderhalve kilometer tellen als dezelfde plek, twee stations binnen 200 meter |
| Beschermd of zelfstandig | Beschermd is dezelfde airline, of airlines met een overstapafspraak. Dan is omboeken gratis. Zelfstandig betekent dat de reiziger een gemiste vlucht zelf betaalt, en dat staat er vóór het boeken. Is die vlucht nog niet weg en geeft de vervoerder er geld voor terug, dan telt dat mee |
| Heen en terug | Staan ze los van elkaar, dan staat dat er voordat de reiziger de terugreis kiest, en ook als hij een van de twee wijzigt. Landt de heenreis te laat, dan heet de terugreis "niet meer te halen" en staat er een andere bij: gratis bij dezelfde airline of afspraak, anders betaalt de reiziger zelf. Schrapt de vervoerder de heenreis en past er geen andere bij de terugreis, dan kiest de reiziger eerst een latere terugreis |
| Bagage | Gaat meestal door bij een beschermde overstap; anders ophalen en opnieuw inleveren. Bij een trein, bus of boot neemt de reiziger hem zelf mee |
| Papieren per tussenland | De indicatie van de Reiswijzer, alleen voor een Nederlands paspoort |
| Andere luchthaven | Staat bij de overstap. Wie een enkele reis vanaf RTG Airport als hele reis boekt, kan de rit ertussen meeboeken als er aanbod is. Met een terugreis erbij, bij los boeken en op de terugweg regelt de reiziger dit zelf |
| Een nacht wachten | Een knop laat zien welke hotels en restaurants daar vrij zijn |
| Gemiste aansluiting | RTG geeft bericht en zoekt verder vanaf waar de reiziger dan is. Hij kiest zelf en geeft akkoord. Dat kan tot een etmaal na de gemiste vlucht. Past de reis later toch weer, dan krijgt hij dat ook te horen |
| Verzekering | De reiziger kan de nieuwe route aan zijn verzekeraar voorleggen; een mens daar beslist |
| Annuleren | Al vóór het boeken staat er wat de reiziger dan terugkrijgt, per vlucht als dat verschilt. Bij omboeken houdt elke betaalde euro de strengste voorwaarde van de oude en de nieuwe vlucht, en het geld blijft bij zijn eigen vlucht. Krijgt hij daardoor straks minder terug, of betaalt hij bij, dan staat in het voorstel wat annuleren daarna oplevert. Werd een reis goedkoper en betaalt hij later weer bij, dan heet dat bedrag "niet bekend", want RTG weet niet wat hij eerder echt terugkreeg. Schrapt de vervoerder een vlucht, dan telt alles wat daarvoor betaald is mee |
| Trein, bus en boot | Kunnen een stuk van de reis zijn. Taxi's horen bij de rit van deur tot deur |
| Tijd en geld | Tijden staan in de tijd ter plaatse. Kent RTG de tijdzone niet, dan staat er "NL-tijd" achter: de Nederlandse tijd. Een eigen munt staat naast de prijs in euro |
| Hoeveel er te zien is | Zoeken toont 24 routes. Wat RTG aanraadt en wat rechtstreeks gaat valt nooit weg, dus het kunnen er meer zijn. Bij omboeken staan de vijf dichtstbijzijnde vluchten en van elke andere dag één, samen hoogstens twaalf |

Alles komt uit wat vervoerders bij RTG zelf te koop zetten. Is er geen aanbod, dan is er geen route.

### De twintig modules

De eigenaar wil het systeem in twintig modules bouwen, en **elke module moet zichzelf apart
bewijzen** voordat zij echt gebruikt wordt. "Oefenversie" betekent: werkt en is getest, maar niet
met echt geld, echte tickets of een echte airline. "Deels" betekent: RTG heeft een onderdeel dat
hierbij past, maar nog niet voor een airline.

| Module | Stand | Volgende bewijs |
|---|---|---|
| Reserveringen en stoelen | Oefenversie | Duizenden boekingen tegelijk met meerdere servers |
| Order per reis | Oefenversie | Echte orders van één airline naast die van RTG leggen |
| Reisinformatie | Oefenversie | Een maand vergelijken met een echte vluchtbron |
| Inchecken | Oefenversie | Een pas die een echte luchthaven leest |
| Bagage | Oefenversie | Labels volgens de standaard |
| Passagiersrechten | Alleen uitleg | Regels nagekeken door een jurist |
| Verkoop en tarieven | Alleen een vaste prijs | Voorwaarden per tarief |
| Hulp bij uitval | Alleen omboeken | Bed, eten en vervoer in één nacht regelen |
| Bestemming (hotel, eten, clubs, winkels, vervoer) | Oefenversie | Een proef met echte zaken in één plaats |
| Zakelijke reizen | Deels | Een bedrijf met eigen reisregels |
| Extra hulp voor reizigers | Deels | Aanvraag die de luchthaven bevestigt |
| Beveiliging en koppelingen | Deels | Keuring van buiten en een proefkoppeling |
| Betaling en afrekening | Niet voor airlines | Via een betaalbedrijf met vergunning |
| Prijs en opbrengst sturen | Niet | Eerst echte verkoopcijfers |
| Verkoopkanalen | Niet | Verbinding met één kanaal |
| Lege stoelen | Niet | Mag gewone verkoop niet verdringen |
| Diensten voor de crew | Niet | Eén hotel, één route |
| Spaarprogramma | Niet | Eerst een besluit over punten |
| Medische en sociale reizen | Niet | Hangt samen met De Zorgvraag |
| Cijfers voor de airline | Niet | Per airline afgesloten |

### Klant worden zonder over te stappen

Een airline vervangt haar boekingssysteem niet na één gesprek. Daarom verkoopt RTG in vier stappen,
en elke stap moet ook los waarde hebben:

1. **Hulp eromheen:** hotel, vervoer en eten. Het eigen systeem blijft.
2. **Samen verkopen:** extra diensten en kaartverkoop.
3. **Aansluiten:** orders en klantenservice lopen mee.
4. **Overstappen:** alleen als RTG aantoonbaar beter werkt.

Een voorbeeld dat de ronde doet, is € 3 waarde per reiziger, dus € 15 miljoen bij vijf miljoen
reizigers. **Gebruik dat getal nog niet in een gesprek.** Het is een aanname, de kosten van RTG en van
de aansluiting gaan er nog af, en stap 1 levert maar een deel ervan.

Ook "goedkoper dan het oude systeem" kan RTG nog niet zeggen. Wel te zeggen en te laten zien is: één
order, één voorstel, geen stoel dubbel.

## 7. De bouwvolgorde

Elke stap moet los iets waard zijn.

| Stap | Wat | Wie gebruikt het | Door als |
|---:|---|---|---|
| 1 | Reisinformatie voor tickets die elders zijn gekocht | Eigen leden | De informatie klopt, ook bij vertraging |
| 2 | Orderkern met stoelen, prijs en wijzigen, in een oefenwereld | Testers | Nul dubbele stoelen bij duizenden gelijktijdige boekingen |
| 3 | De tien proeven, met medewerkers van een airline | Eén kleine airline | Zij kiezen RTG bij minstens zeven van de tien |
| 4 | Meelopen naast het oude systeem, zonder te verkopen | Dezelfde airline | Beide systemen geven dezelfde uitkomst |
| 5 | Eén route echt verkopen, met de brug naar het oude systeem | Reizigers | Een seizoen zonder verlies van een boeking |
| 6 | Keuring van de standaard, reisbureaus en andere airlines | Markt | Contracten per partij |

### Wat dit zwaar maakt

- **Dag en nacht bereikbaar.** Valt het uit, dan staat een luchthaven stil. Daar is een vaste
  ploeg voor nodig.
- **Beveiliging en privacy.** Een ticket heeft een echte naam nodig. Die blijft in de kluis en
  gaat alleen naar partijen die hem voor de vlucht nodig hebben. Overheden kunnen gegevens eisen.
- **Betaalkaarten.** Daar gelden strenge regels voor. Laat een betaalbedrijf dit doen.
- **Kosten.** Ik vond geen openbare prijzen van boekingssystemen of van Timatic. Zonder die
  prijzen kan ik geen eerlijke winstsom maken.

## 8. Besluiten voor de eigenaar

De eerste optie is het advies.

1. **Wat bouwen we eerst?** *Gekozen op 22 december 2026: C, allebei tegelijk.*
   - **A. De reisinformatie.** Leden hebben er meteen iets aan en er is geen airline voor nodig.
   - B. De orderkern. Dit is het hart van het plan, maar levert pas iets op met een airline.
   - C. Allebei tegelijk. Sneller compleet, maar twee keer zoveel werk en risico.
2. **Wie is de eerste airline?**
   - **A. Een nieuwe of heel kleine.** Weinig oud systeem om te vervangen, maar kwetsbaarder.
   - B. Een middelgrote. Meer inkomsten, maar jarenlang twee systemen naast elkaar.
3. **Blijft RTG neutraal?**
   - **A. Ja, met controle van buiten.** Zonder dit zal een airline moeilijk vertrouwen.
   - B. Eigen aanbod voorrang geven. Meer verkoop, maar riskant voor vertrouwen en regels.

De bouw blijft in het bestaande luchthavendeel en gaat niet vanzelf live; dat vraagt volgens
`CONSOLIDATIE.md` een apart besluit. Voor echte verkoop moet `REIZEN.md` par. 5 worden
aangevuld: RTG verkoopt nog steeds geen eigen vliegtickets, maar levert wel het systeem.

De bronnen komen uit zoekresultaten en zijn niet geopend. De schermen staan in het
[klikbare ontwerp](https://claude.ai/artifact/YKT13e5HAkkYsAbqzzXwdK) (alleen zichtbaar voor de
eigenaar).

# RTG voor luchtvaartmaatschappijen

*Onderzoek en concept, 22 december 2026. Er is niets gebouwd en geen airline of luchthaven is
benaderd. Uitgangspunt is het plan "RTG Airline Services" van de eigenaar.*

## 1. De conclusie

**Begin niet met een heel airlinesysteem, maar met de nacht waarin een vlucht uitvalt, op een
kleine luchthaven.** Daar kan RTG iets wat een hotelboeker niet kan: ook het pension, de late
keuken en de chauffeur om de hoek inzetten.

Drie dingen veranderen aan het plan:

1. **Hulp bij uitval is niet uniek.** Er zijn al bedrijven die dit voor airlines doen. RTG moet
   winnen op lokale plekken, niet op het boeken van hotels.
2. **RTG verkoopt geen tickets.** De airline geeft elk ticket uit. Dat past bij `REIZEN.md` par. 5.
3. **De som wordt kleiner.** Het plan komt op € 872.000 voordeel per jaar. Met voorzichtiger
   aannames kom ik op € 316.755.

De belofte wordt: **"Uw vlucht stopt bij de landing. Onze hulp niet."**

## 2. Het plan naast wat RTG al heeft

| Uit het plan | Wat er al is | Wat ontbreekt | Oordeel |
|---|---|---|---|
| Flight Recovery | Bord met vertraging en annulering (`kern/luchthaven/vluchten.js`), "Los het op" (`kern/reisoplosser.js`), aanvraag naar een soort zaken (`kern/handelsketen.js`) | Een hele vlucht tegelijk helpen, plekken vrijhouden, één rekening | **Eerst doen** |
| Seat Recovery | Reisaanbod, etalage in de Mall | Verkoop via de airline | Kleine proef op één route |
| Destination Commerce | Horeca, vervoer, verblijf en reserveren | Meeschuiven met een echte vluchttijd | **Doen**, maar smaller: het eerste uur |
| Crew Services | Hotelkamers, aanvraag met factuur | Kamers per dagdeel | Alleen als extra |
| Airline Loyalty | Punten bij zaken (`kern/lidacties/`) | Afspraak over wat punten waard zijn | Nog niet; punten van een ander zijn een soort geld (`WAARDE.md`) |
| Corporate Travel | Reisbeleid met budget en goedkeuring (`kern/mobiliteit/reisbeleid.js`) | Werkt voor ritten, niet voor vluchten | Later |
| Airline Advertising | Niets | – | **Niet doen** op basis van reisgedrag. Drinkwater betalen kan via [De Wikkel](wikkel.md) |
| Humanitarian Travel | [De Zorgvraag](zorgvraag.md), alleen als ontwerp | Reis van deur tot bed | Klein, zonder verdienste |
| Supplier Network | Aanvraag, offerte, planning, levering en factuur | Airline als soort klant | Basis is er |
| Revenue Intelligence | Overzichten per zaak | Resultaat per idee | Alleen tellen wat bewezen is |
| Passenger Assistance | Assistent die voorstelt en niet zelf uitvoert | Hulp door mensen in de nacht | Mens blijft bereikbaar |
| Integration Center (NDC, ONE Order) | Niets; `TRAVELCOMMERCE.md` par. 6 noemt dit "jaren weg" | Koppeling met een airline | Begin met een lijst of beveiligde link |

**Let op:** wat RTG over luchthavens heeft, werkt met eigen gegevens binnen RTG. Er is geen
koppeling met echte vluchtinformatie. Er is wel een soort zaak "luchthaven", geen
"luchtvaartmaatschappij".

## 3. Zeven ideeën in plaats van twaalf modules

| Idee | Voorzichtig | Midden | Gunstig |
|---|---:|---:|---:|
| Herstel: Vóór middernacht een bed | −€ 44.400 | −€ 10.800 | € 48.000 |
| Later weg: Wie wil er een dag langer? | −€ 49.200 | € 12.000 | € 67.800 |
| Lege stoel: Verras me, ik kan morgen | −€ 54.402 | −€ 19.005 | € 47.856 |
| Bestemming: Het eerste uur na de landing | −€ 49.200 | € 12.000 | € 162.000 |
| Crew: Een thuis tussen twee vluchten | −€ 70.800 | −€ 57.840 | −€ 37.200 |
| Winter: Samen de winterroute redden | −€ 45.600 | −€ 2.400 | € 68.880 |
| Zorgreis: De stoel voor een operatie | −€ 2.400 | −€ 7.200 | −€ 11.400 |

Per jaar voor de airline, telkens met een heel RTG-account van € 78.000. Bij de Zorgreis rekent RTG
niets; meer stoelen geven kost daar dus meer. **Alle aantallen en prijzen zijn aannames**, voor een airline met 1 miljoen reizigers.

Samen leveren ze in het middelste geval € 394.755 op, en na één account **€ 316.755**.

### Waarom lager dan € 872.000?

De som in het plan klopt: € 800.000 + € 150.000 − € 78.000. De aannames zijn alleen gunstig.

| | Plan | Dit document |
|---|---:|---:|
| Reizigers die iets extra's kopen | 10% | 1,5% |
| Bijdrage per aankoop, na hulp en fouten | € 8 | € 6 |
| Gestrande reizigers via RTG | 10.000 | 2.400 |
| Besparing per gestrande reiziger | € 15 | € 28 |

Ter vergelijking: IATA verwacht voor 2026 ongeveer
[$ 4,30 winst per reiziger](https://iata.org/en/pressroom/2026-releases/08-12-airline-margins-will-be-squeezed-in-2027/).
Het plan voegt daar € 0,87 per reiziger aan toe, dus ruwweg een vijfde. Een airline zal daar
hard bewijs voor vragen.

De functies van IATA, de informatie voor reizigers en het boekingssysteem staan in
[Een compleet luchtvaartsysteem](luchtvaart-systeem.md).

## 4. Wat het dieper maakt

1. **Eén reserve voor twee klanten.** Dezelfde vrijgehouden kamer helpt een verzekerde na een
   brand én een gestrande reiziger. Dat is het Reservenet uit
   [RTG voor verzekeraars](verzekeraars.md). Een plek wordt wel maar één keer beloofd.
2. **De ideeën vangen elkaar op.** Valt de vlucht van "Het eerste uur" uit, dan gaat de familie
   vanzelf door naar "Vóór middernacht een bed".
3. **De nieuwe regels zijn een moment.** De herziene EU-regels gelden grotendeels vanaf oktober
   2027. Airlines moeten hun hulp dan toch nakijken.
4. **Ook wie niet betaalt telt mee.** Inwoners die een winterroute nodig hebben, en patiënten die
   ver moeten reizen, zitten in het ontwerp.

### Zo groeit het

| Stap | Wat | Pas door als |
|---:|---|---|
| 1 | Nachtoefening op één kleine luchthaven, zonder airline en zonder nieuwe software | 45 van de 50 mensen hebben binnen een uur een plek |
| 2 | Echte avonden, met één airline en een lijst in plaats van een koppeling | De airline bevestigt de besparing |
| 3 | "Het eerste uur" en "Een dag langer" erbij | Beide verdienen zich apart terug |
| 4 | Winterroute en lege stoel op één route | Gewone verkoop daalt niet |
| 5 | Koppeling met het systeem van een airline | Een airline erom vraagt en meebetaalt |

## 5. Regels die overal gelden

1. De airline blijft verantwoordelijk voor vlucht, ticket, omboeken en geld terug.
2. RTG zegt nooit dat een vlucht gaat of een ticket bevestigd is zonder bericht van de airline.
3. Rechten van reizigers staan altijd naast een aanbod, in gewone taal.
4. De airline ziet geen ander gedrag van haar klanten binnen RTG.
5. Geen aftelklok, geen valse schaarste, geen hogere plek tegen betaling.
6. RTG blijft weg bij vluchtveiligheid en crewplanning.
7. RTG noemt geen airline als partner voordat er een contract is.

## 6. Herstel: Vóór middernacht een bed

**De laatste vlucht gaat niet. In plaats van een rij bij de balie krijgt iedereen een plek die bij hem past.**

### De lus

| Stap | Wie | Wat er gebeurt | Als het anders loopt |
|---:|---|---|---|
| 1 | Airline | De airline zegt wat vaststaat. RTG gokt nooit of een vlucht gaat. | "Vlucht gaat toch": De vlucht gaat toch |
| 2 | Yasmin | Eén vraag, geen formulier. Wie dichtbij woont, wil misschien gewoon een taxi. | "Ik ga naar mijn zus": Naar haar zus |
| 3 | Slaapplek | Bevestigd is bevestigd. Niemand wordt gestuurd naar een deur die dicht is. | "Toch vol": Volgende plek |
| 4 | Chauffeur en keuken | Eten en rit horen bij het bed. Ook na sluitingstijd. | "Geen kinderzitje": Eerst een veilig zitje |
| 5 | Airline | Morgen begint vannacht. Pas slapen als je weet hoe het verdergaat. | "Liever geld terug": Ze kiest geld terug |

**Aan het eind:** Airline: kreeg één rekening en één overzicht; Yasmin: sliep, at en vliegt om 11.15 uur; Slaapplek: verdiende aan twee lege kamers; Chauffeur en keuken: zijn betaald per rit en maaltijd.

### Het geld

**Per keer:** nu € 168, met RTG € 140. Verschil: **€ 28**.
Uitgangspunten: bed, eten en rit nu € 150; losse afhandeling nu € 18; bed, eten en rit via RTG € 135; afhandeling met RTG € 5.

| Per jaar, bij 10.000 gestrande reizigers | Voorzichtig | Midden | Gunstig |
|---|---:|---:|---:|
| Slaapt in een plaats met RTG-plekken | 30% | 40% | 60% |
| Kiest de RTG-plek | 40% | 60% | 75% |
| Aantal keer | 1.200 | 2.400 | 4.500 |
| Voordeel | € 33.600 | € 67.200 | € 126.000 |
| **Resultaat na het account** | **−€ 44.400** | **−€ 10.800** | **€ 48.000** |

**De valkuil:** Dit bestaat al. Grote bedrijven boeken hotels voor duizenden gestrande reizigers. RTG wint alleen met plekken die zij niet hebben, zoals pensions, late keukens en kleine luchthavens.

**Wat ik vond:** [CMAC](https://www.cmacgroup.com/aviation/disruption-management) en [RUBIK](https://www.flightglobal.com/paid-content/2025/07/how-rubik-eases-the-pain-of-passenger-disruption/) regelen dit al voor airlines. De herziene EU-regels staan in [Verordening 2026/2202](https://eur-lex.europa.eu/eli/reg/2026/2202/oj/eng) en gelden volgens [een advocatenkantoor](https://www.burges-salmon.com/articles/102o4ut/evolution-delivered-what-regulation-eu-2026-2202-means-for-eu261-reform/) grotendeels vanaf 23 oktober 2027.

### Grenzen, proef en stand

- De airline blijft verantwoordelijk; RTG neemt die plicht niet over.
- De app legt nooit druk om af te zien van geld terug of een andere vlucht.
- Zonder telefoon of app helpt een mens aan de balie.

| | |
|---|---|
| Kleinste proef | Een nachtoefening: 50 vrijwilligers, één kleine luchthaven, 15 zaken |
| Doorgaan als | Minstens 45 mensen hebben binnen 60 minuten een bevestigde plek |
| Stoppen als | Een plek bevestigd was maar toch dicht bleek |
| Praat eerst met | Een kleine luchthaven, want daar is ’s avonds weinig te vinden |
| Jurist kijkt naar | Wie verantwoordelijk is, de nieuwe EU-regels en gegevens van reizigers |
| Bestaat in RTG | Vertraging en annulering op het bord (`server/kern/luchthaven/vluchten.js`); Aanvraag naar een soort zaken (`server/kern/handelsketen.js`); Los het op (`server/kern/reisoplosser.js`) |
| Ontbreekt | Een hele vlucht tegelijk helpen, plekken vrijhouden en één rekening |

## 7. Later weg: Wie wil er een dag langer?

**Een vlucht is te vol. Niet iemand aanwijzen bij de gate, maar dagen eerder vragen wie graag nog een nacht blijft.**

### De lus

| Stap | Wie | Wat er gebeurt | Als het anders loopt |
|---:|---|---|---|
| 1 | Airline | Eerlijk vragen. Alleen als de airline vier echte plekken op een latere vlucht heeft. | – |
| 2 | Oma en Noor | Een uitnodiging, geen aftelklok. Hun rechten staan ernaast, met de bedragen. | "Nee, we gaan vrijdag": Ze vliegen gewoon vrijdag |
| 3 | Hotel | Kamer eerst. De vlucht wordt pas veranderd als alles vaststaat. | "Vol": Ander hotel |
| 4 | Airline | Nieuwe tickets. Geen oud ticket weg zonder nieuw ticket. | "Lukt niet": Alles blijft zoals het was |
| 5 | Restaurant | De avond. Dit is het cadeau, niet de troostprijs. | – |

**Aan het eind:** Airline: voorkwam ruzie en hogere kosten; Oma en Noor: kregen een avond en € 500 samen; Hotel: verkocht een lege kamer; Restaurant: kreeg twee gasten.

### Het geld

**Per keer:** nu € 520, met RTG € 380. Verschil: **€ 140**.
Uitgangspunten: vergoeding als je iemand weigert € 400; bed en eten dan € 120; geld voor de vrijwilliger € 250; hotel en diner € 130.

| Per jaar, bij 3.000 reizigers te veel op volle vluchten | Voorzichtig | Midden | Gunstig |
|---|---:|---:|---:|
| Vooraf te zien | 30% | 50% | 60% |
| Vindt een vrijwilliger | 30% | 50% | 65% |
| Aantal keer | 270 | 750 | 1.170 |
| Voordeel | € 37.800 | € 105.000 | € 163.800 |
| Eigen werk, € 10 per deelnemer | € 9.000 | € 15.000 | € 18.000 |
| **Resultaat na het account** | **−€ 49.200** | **€ 12.000** | **€ 67.800** |

**De valkuil:** Airlines vragen nu ook al vrijwilligers, soms al dagen vooraf. RTG voegt de avond toe, niet het idee. Het aanbod mag nooit verbergen waar iemand anders recht op heeft.

**Wat ik vond:** EU-regels schrijven al voor dat een airline eerst vrijwilligers zoekt voordat zij iemand weigert. De vaste vergoedingen van € 250, € 400 en € 600 zijn volgens meerdere zoekresultaten ook in de herziene regels gebleven.

### Grenzen, proef en stand

- Geen aftelklok of "nog twee plekken".
- Kinderen, mensen met zorg en overstappers worden niet als eerste gevraagd.
- Akkoord is pas definitief met het nieuwe ticket in handen.

| | |
|---|---|
| Kleinste proef | 20 volle vluchten, met een vast aanbod |
| Doorgaan als | Bij 10 vluchten genoeg vrijwilligers vóór vertrek |
| Stoppen als | Reizigers achteraf hun rechten niet kenden |
| Praat eerst met | Een airline met veel weekendvluchten naar steden |
| Jurist kijkt naar | Uitleg van rechten en geldige toestemming |
| Bestaat in RTG | Hotelkamers (`server/kern/logies.js`); Reserveren bij horeca (`server/routes/supplier/reserveringen.js`) |
| Ontbreekt | Tickets wijzigen; dat kan alleen de airline |

## 8. Lege stoel: Verras me, ik kan morgen

**De airline verkoopt alleen stoelen die anders leeg blijven, aan mensen die niet weten waarheen.**

### De lus

| Stap | Wie | Wat er gebeurt | Als het anders loopt |
|---:|---|---|---|
| 1 | Airline | De airline houdt de knop vast. Het aanbod staat niet openbaar. | "Niets vrijgeven": Geen aanbod |
| 2 | RTG | Alleen wie dit zelf vroeg. Geen bericht aan mensen die er niet om vroegen. | – |
| 3 | Bram | Hij weet genoeg om te kiezen. Hoe warm het is, hoe lang hij vliegt en wat hij nodig heeft. De stad ziet hij vóór hij betaalt. | "Nee, deze niet": Niet deze keer |
| 4 | Bestemming | De rest van de reis. Los ernaast. Vlucht en hotel samen verkopen heeft eigen regels. | "Geen plek": Alleen de vlucht |
| 5 | Airline | Bram koopt bij de airline. Zijn ticket en zijn rechten komen van de airline. | "Net verkocht": Net te laat |

**Aan het eind:** Airline: verdiende aan een lege stoel; Bram: is morgen in Porto; Bestemming: heeft een gast op donderdag; RTG: hield geen geld van het ticket.

### Het geld

**Per keer:** opbrengst per stoel € 60, kosten en gemiste gewone verkoop € 39. Verschil: **€ 21**.
Uitgangspunten: prijs van de stoel € 60; extra kosten per reiziger € 12; had anders gewoon geboekt 35%; dan had hij betaald € 90.

| Per jaar, bij 190.000 stoelen die leeg blijven | Voorzichtig | Midden | Gunstig |
|---|---:|---:|---:|
| Vrijgegeven aan RTG | 3% | 5% | 8% |
| Verkocht | 20% | 30% | 40% |
| Aantal keer | 1.140 | 2.850 | 6.080 |
| Voordeel | € 23.598 | € 58.995 | € 125.856 |
| **Resultaat na het account** | **−€ 54.402** | **−€ 19.005** | **€ 47.856** |

**De valkuil:** De grootste vijand is de vaste klant die leert te wachten op korting. Zou in dit voorbeeld 62% van de kopers anders gewoon hebben geboekt, dan verliest de airline geld.

**Wat ik vond:** IATA verwachtte in juni dat in 2026 [84% van de stoelen](https://www.iata.org/en/pressroom/2026-releases/06-07-middle-east-disruptions-high-fuel-prices-halve-airline-industry-profitability/) gevuld is. Bij 1 miljoen reizigers zijn dat ongeveer 190.000 lege stoelen. [McKinsey](https://www.mckinsey.com/industries/travel/our-insights/how-airlines-can-handle-busier-summers-and-comparatively-quiet-winters) schrijft dat vooral in de winter veel stoelen leeg blijven.

### Grenzen, proef en stand

- De airline geeft het ticket uit; RTG verkoopt geen vliegtickets.
- Geen prijs op basis van gedrag of inkomen.
- Een geannuleerd ticket is nooit van RTG om door te verkopen.

| | |
|---|---|
| Kleinste proef | Eén route, acht rustige weken, vijf stoelen per vlucht |
| Doorgaan als | Minder dan 40% had anders gewoon geboekt |
| Stoppen als | Gewone verkoop op die route daalt |
| Praat eerst met | Een airline met een vaste, rustige doordeweekse route |
| Jurist kijkt naar | Vlucht en hotel samen, garantie bij faillissement en prijsinformatie |
| Bestaat in RTG | Reisaanbod en advies (`server/kern/reisaanbod.js`); Etalage (`server/kern/mall/etalage.js`) |
| Ontbreekt | Een lijst met wie verrast wil worden en verkoop via de airline |

## 9. Bestemming: Het eerste uur na de landing

**Om 23.10 uur landen is lastig: koffer, vervoer, honger en een kamer die dicht kan zijn. RTG maakt dat uur af.**

### De lus

| Stap | Wie | Wat er gebeurt | Als het anders loopt |
|---:|---|---|---|
| 1 | Familie Osman | Eén vraag bij een late vlucht. Niet tien aanbiedingen. | "Nee, dank je": Zelf regelen |
| 2 | Koffers en vervoer | Een naam, geen nummer. De prijs staat vast, ook bij vertraging. | "Geen bus vrij": Niet beloven wat er niet is |
| 3 | Late keuken | De keuken blijft wakker. De familie kiest vooraf. | – |
| 4 | Airline | De vlucht is laat. Alles schuift mee zonder dat iemand belt. | "Vlucht geschrapt": Door naar Herstel |
| 5 | Familie Osman | Klaar. Klopte er iets niet, dan lost RTG het op en niet de familie. | "De chauffeur was er niet": RTG stuurt een andere chauffeur |

**Aan het eind:** Airline: verdient een vast bedrag per aankomst; Familie Osman: begonnen hun vakantie rustig; Koffers en vervoer: is betaald voor rit en wachten; Late keuken: verkocht vier late maaltijden.

### Het geld

**Per keer:** bijdrage per aankoop € 8, hulp en fouten per aankoop € 2. Verschil: **€ 6**.
Uitgangspunten: bijdrage voor de airline € 8; hulp en fouten € 2.

| Per jaar, bij 1.000.000 reizigers per jaar | Voorzichtig | Midden | Gunstig |
|---|---:|---:|---:|
| Krijgt een passend aanbod | 8% | 15% | 20% |
| Koopt het | 6% | 10% | 20% |
| Aantal keer | 4.800 | 15.000 | 40.000 |
| Voordeel | € 28.800 | € 90.000 | € 240.000 |
| **Resultaat na het account** | **−€ 49.200** | **€ 12.000** | **€ 162.000** |

**De valkuil:** Jouw plan rekent met 10% kopers. Ik ga uit van 1,5%, want de meeste reizigers hebben al een hotel en vervoer. Laat een proef het echte cijfer bepalen.

**Wat ik vond:** Ik vond geen betrouwbaar cijfer voor hoeveel reizigers zo’n dienst kopen.

### Grenzen, proef en stand

- De bijdrage aan de airline staat zichtbaar bij de prijs.
- De airline ziet alleen dat er iets is gekocht, niet wat iemand at.
- De zaak betaalt niet voor een hogere plek.

| | |
|---|---|
| Kleinste proef | Eén late vlucht per dag, één stad, zes weken |
| Doorgaan als | Minstens 2% van de reizigers koopt en 95% gaat goed |
| Stoppen als | Reizigers buiten blijven staan |
| Praat eerst met | Tien chauffeurs en late keukens in één stad |
| Jurist kijkt naar | Wie verantwoordelijk is en wanneer dit samen een pakketreis wordt |
| Bestaat in RTG | Vervoer en ritten (`server/kern/mobiliteit/index.js`); Horeca (`server/kern/horeca.js`); Reisketen (`server/kern/reisbureau-keten.js`) |
| Ontbreekt | Meeschuiven met een echte vluchttijd en aanbieden onder de naam van een airline |

## 10. Crew: Een thuis tussen twee vluchten

**Een stewardess landt om vijf uur ’s ochtends. Ze heeft geen ontbijtbuffet nodig, maar stilte, donker en avondeten.**

### De lus

| Stap | Wie | Wat er gebeurt | Als het anders loopt |
|---:|---|---|---|
| 1 | Airline | Eerst de rustregels. De airline plant de crew. RTG komt daar niet aan. | – |
| 2 | Rustig hotel | Het hotel belooft stilte. Geen schoonmaak op de gang vóór twee uur. | "Verbouwing": Dit hotel nu niet |
| 3 | Keuken | Avondeten om zes uur ’s ochtends. Mila kiest zelf. | – |
| 4 | Mila | Mila beoordeelt de rust. Haar naam gaat niet naar de airline. | "Nee, te veel lawaai": Meteen een andere kamer |

**Aan het eind:** Airline: betaalt iets minder voor een betere plek; Mila: kreeg rust en gewoon avondeten; Rustig hotel: verhuurde een kamer overdag; Keuken: kreeg vaste klanten.

### Het geld

**Per keer:** nu € 130, met RTG € 118. Verschil: **€ 12**.
Uitgangspunten: kosten per nacht nu € 130; kosten per nacht via RTG € 118.

| Per jaar, bij 8.000 crewnachten per jaar | Voorzichtig | Midden | Gunstig |
|---|---:|---:|---:|
| Mogelijk bij RTG-zaken | 15% | 30% | 50% |
| Goedgekeurd door de crew | 50% | 70% | 85% |
| Aantal keer | 600 | 1.680 | 3.400 |
| Voordeel | € 7.200 | € 20.160 | € 40.800 |
| **Resultaat na het account** | **−€ 70.800** | **−€ 57.840** | **−€ 37.200** |

**De valkuil:** Airlines hebben al scherpe hotelcontracten. Zelfs in het gunstige geval betaalt dit het account niet. Verkoop het dus als betere rust, naast een ander idee.

**Wat ik vond:** Ik heb hier geen cijfers over gevonden. Prijzen en aantallen zijn aannames.

### Grenzen, proef en stand

- Geen vluchtplanning, rusttijdberekening of andere veiligheidssystemen.
- Adres en kamernummer van crew zijn alleen voor wie ze nodig heeft.
- Klachten over rust gaan zonder naam terug.

| | |
|---|---|
| Kleinste proef | Eén stad, twee hotels, 100 crewnachten |
| Doorgaan als | Crew geeft een hoger cijfer voor rust dan nu |
| Stoppen als | Rusttijd in gevaar komt |
| Praat eerst met | Een vertegenwoordiger van cabinepersoneel |
| Jurist kijkt naar | Arbeidsafspraken over verblijf en veiligheid van crew |
| Bestaat in RTG | Hotelkamers (`server/kern/logies.js`); Aanvraag met offerte en factuur (`server/kern/handelsketen.js`) |
| Ontbreekt | Kamers per dagdeel en eisen voor stilte |

## 11. Winter: Samen de winterroute redden

**Een airline wil in de winter stoppen met een route. Hotels en restaurants op de bestemming vullen samen de laatste stoelen.**

### De lus

| Stap | Wie | Wat er gebeurt | Als het anders loopt |
|---:|---|---|---|
| 1 | Airline | De echte grens. Zonder eerlijk cijfer geen plan. | "Dat houden we geheim": Geen cijfer, geen plan |
| 2 | Ondernemers | Ieder een klein deel. Samen vullen, met een vast maximum per zaak. | "Te weinig zaken": Te weinig zaken |
| 3 | Reiziger | Een reden om nu te gaan. Geen korting, wel iets wat er in de zomer niet is. | "Liever de zomer": Hij komt in de zomer |
| 4 | Inwoners | Inwoners tellen mee. Hun reis mag niet duurder worden. | – |
| 5 | Airline | Halverwege samen kijken. Iedereen ziet hetzelfde cijfer. | "Nee, stoppen": Netjes stoppen |

**Aan het eind:** Airline: verloor veel minder op de route; Ondernemers: bleven open met personeel in dienst; Inwoners: houden hun verbinding; Reiziger: vond een rustige bestemming.

### Het geld

**Per keer:** nu € 4.000, met RTG € 2.200. Verschil: **€ 1.800**.
Uitgangspunten: verlies per vlucht nu € 4.000; extra reizigers per vlucht 20; extra opbrengst per reiziger € 90.

| Per jaar, bij 120 wintervluchten die geld verliezen | Voorzichtig | Midden | Gunstig |
|---|---:|---:|---:|
| Op een route die meedoet | 30% | 50% | 80% |
| Vult de extra stoelen | 50% | 70% | 85% |
| Aantal keer | 18 | 42 | 81,6 |
| Voordeel | € 32.400 | € 75.600 | € 146.880 |
| **Resultaat na het account** | **−€ 45.600** | **−€ 2.400** | **€ 68.880** |

**De valkuil:** Ondernemers mogen niet blind voor de airline betalen. Daarom vullen zij stoelen met gasten, met een vast maximum. In het voorbeeld verliest de vlucht nog steeds geld, alleen minder.

**Wat ik vond:** In Amerikaanse skigebieden [betaalden bestemmingen mee](https://coloradosun.com/?p=137968) als vliegtuigstoelen leeg bleven. Een Europees voorbeeld van samenwerkende hotels vond ik niet.

### Grenzen, proef en stand

- Elke zaak heeft een vast maximum en kan stoppen.
- Zaken spreken onderling geen prijzen af.
- Betaalt een overheid mee, dan gelden er extra regels.

| | |
|---|---|
| Kleinste proef | Eén bestemming, één route, acht winterweken |
| Doorgaan als | Gemiddeld 12 extra reizigers per vlucht |
| Stoppen als | Kleine zaken geld verliezen |
| Praat eerst met | De ondernemers van één wintervakantieplek, vóór de airline |
| Jurist kijkt naar | Afspraken tussen concurrenten, staatssteun en pakketreizen |
| Bestaat in RTG | Reisaanbod van zaken (`server/kern/reisaanbod.js`); Groepsreizen (`server/kern/reisgezelschap.js`) |
| Ontbreekt | Samen stoelen vullen en één gedeeld cijfer |

## 12. Zorgreis: De stoel voor een operatie

**Iemand uit De Zorgvraag moet naar een ziekenhuis ver weg. Een airline geeft de stoel, zonder het verhaal te gebruiken.**

### De lus

| Stap | Wie | Wat er gebeurt | Als het anders loopt |
|---:|---|---|---|
| 1 | Ilse | Ilse vraagt zelf. Ze hoeft haar ziekte niet te vertellen. | "Nee, dat lukt": Geen hulp nodig |
| 2 | Behandelaar | Mag ze veilig vliegen? Dit is een besluit van een arts, niet van RTG. | "Nee, niet vliegen": Vliegen is niet veilig |
| 3 | Airline | De airline geeft, zonder foto. Ze hoort alleen: twee stoelen en rolstoelhulp. | "Deze datum niet": Andere datum of airline |
| 4 | Chauffeur en hotel | De hele weg. Een stoel zonder rit heeft weinig zin. | – |
| 5 | Ilse | De terugreis blijft open. Beter worden houdt zich niet aan een datum. | – |

**Aan het eind:** Ilse: is geopereerd en veilig thuis; Behandelaar: regelt de nazorg; Airline: hielp twee mensen, zonder reclame met hun naam; Chauffeur en hotel: zijn betaald uit de hulp.

### Het geld

**Per keer:** nu € 0, met RTG € 80. Verschil: **−€ 80**.
Uitgangspunten: kosten van de gegeven stoelen € 80.

| Per jaar, bij 500 zorgvragen waarbij reizen nodig is | Voorzichtig | Midden | Gunstig |
|---|---:|---:|---:|
| Kan en wil vliegen | 10% | 20% | 30% |
| Krijgt een stoel | 60% | 90% | 95% |
| Aantal keer | 30 | 90 | 142,5 |
| Voordeel | −€ 2.400 | −€ 7.200 | −€ 11.400 |
| **Resultaat na het account** | **−€ 2.400** | **−€ 7.200** | **−€ 11.400** |

**De valkuil:** Dit kost de airline geld en hoort geen verdienmodel te zijn. RTG rekent er niets voor, net als bij De Zorgvraag.

**Wat ik vond:** Dit bouwt voort op [De Zorgvraag](zorgvraag.md). Hoeveel mensen hiervoor moeten vliegen, weet ik niet.

### Grenzen, proef en stand

- Geen ziekenvervoer: wie medische zorg aan boord nodig heeft, gaat naar een bevoegde dienst.
- De airline krijgt geen diagnose, naam voor reclame of foto.
- Een gift telt niet als reden om een airline hoger te tonen.

| | |
|---|---|
| Kleinste proef | Vijf reizen binnen Europa |
| Doorgaan als | Alle vijf reizen gaan van deur tot deur goed |
| Stoppen als | Een arts twijfelt over de veiligheid |
| Praat eerst met | Een ziekenhuis dat patiënten van ver behandelt |
| Jurist kijkt naar | Medische gegevens, aansprakelijkheid en giften |
| Bestaat in RTG | Zorgpas (oefenversie) (`server/kern/zorgpolis.js`); Vervoer (`server/kern/mobiliteit/index.js`) |
| Ontbreekt | De Zorgvraag zelf; die is nog alleen een ontwerp |

## 13. Besluiten voor de eigenaar

De eerste optie is het advies.

1. **Met wie praten we eerst?**
   - **A. Een kleine luchthaven.** Merkt elke nacht dat iets ontbreekt en is sneller bereikbaar
     dan een grote airline, maar heeft minder geld.
   - B. Een airline. Betaalt de rekening, maar vraagt meteen om bewijs en koppelingen.
   - C. Eerst de zaken eromheen. Dan staat het aanbod klaar, maar niemand betaalt nog.
2. **Wat doen we met punten?**
   - **A. Voorlopig niets.** Eenvoudig en zonder financiële risico's.
   - B. Punten van een airline uitgeven bij RTG-zaken. Aantrekkelijk, maar eerst een jurist.

De bronnen komen uit zoekresultaten en zijn niet geopend. Personen en voorbeelden zijn verzonnen.
Alles is door te klikken in het [klikbare ontwerp](https://claude.ai/artifact/YKT13e5HAkkYsAbqzzXwdK)
(alleen zichtbaar voor de eigenaar).

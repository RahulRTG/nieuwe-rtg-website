# Een compleet luchtvaartsysteem in RTG

*Onderzoek en concept, 22 december 2026. Vervolg op
[RTG voor luchtvaartmaatschappijen](luchtvaart.md). Er is niets gebouwd en niemand is benaderd.*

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

**Vluchten boeken in RTG is een oefenversie, geen boekingssysteem.** In de code
(`kern/luchthaven/boarding-pass.js` en `vluchten.js`) zie ik:

| Er is | Er ontbreekt |
|---|---|
| Vlucht kiezen en boeken | **Een maximum aantal stoelen**; er kan onbeperkt worden geboekt |
| Inchecken met een veilige pas | Prijs, betaling en geld terug |
| Koffers met een label | Stoelkeuze; de stoel volgt de volgorde van inchecken |
| Vertraging en annulering | De eerste vertrektijd; die wordt bij vertraging overschreven |
| Eén vlucht per boeking | Retour, overstap en meer reizigers |
| Een visumtaak in de agenda | Andere paspoorten dan het Nederlandse |

De reisketen van het reisbureau is een betere basis: die kent al offerte, akkoord, leveranciers,
betaling en nazorg.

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

1. **Wat bouwen we eerst?**
   - **A. De reisinformatie.** Leden hebben er meteen iets aan en er is geen airline voor nodig.
   - B. De orderkern. Dit is het hart van het plan, maar levert pas iets op met een airline.
   - C. Allebei tegelijk. Sneller compleet, maar twee keer zoveel werk en risico.
2. **Wie is de eerste airline?**
   - **A. Een nieuwe of heel kleine.** Weinig oud systeem om te vervangen, maar kwetsbaarder.
   - B. Een middelgrote. Meer inkomsten, maar jarenlang twee systemen naast elkaar.
3. **Blijft RTG neutraal?**
   - **A. Ja, met controle van buiten.** Zonder dit zal een airline moeilijk vertrouwen.
   - B. Eigen aanbod voorrang geven. Meer verkoop, maar riskant voor vertrouwen en regels.

Bouwen vraagt volgens `CONSOLIDATIE.md` een apart besluit. Ook moet `REIZEN.md` par. 5 dan worden
aangevuld: RTG verkoopt nog steeds geen eigen vliegtickets, maar levert wel het systeem.

De bronnen komen uit zoekresultaten en zijn niet geopend. De schermen staan in het
[klikbare ontwerp](https://claude.ai/artifact/YKT13e5HAkkYsAbqzzXwdK) (alleen zichtbaar voor de
eigenaar).

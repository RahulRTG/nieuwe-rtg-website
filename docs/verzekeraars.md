# RTG voor verzekeraars

*Voorstel, 22 december 2026. Er is niets gebouwd en geen verzekeraar is benaderd.
Hoort bij [De Zorgvraag](zorgvraag.md).*

## 1. De kern

**Een verzekeraar keert uit. RTG regelt de hulp eromheen.** De verzekeraar beslist
over de dekking, RTG organiseert verblijf, vervoer en ondersteuning in één dossier met
de klant. RTG verzekert zelf niets en draagt geen verzekeringsrisico.

Het advies: **begin bij reisverzekeraars, met één dienst.** Niet met tien modules voor
tien markten.

## 2. Waarom een verzekeraar een account opent

| Belang | Wat RTG biedt | Hoe je het meet |
|---|---|---|
| Lagere kosten | Vooraf een voorstel met prijs; geen losse boekingen achteraf | Kosten per hulpvraag |
| Minder werk | Eén dossier in plaats van bellen tussen partijen | Minuten per hulpvraag |
| Tevreden klanten | Eén plek voor verblijf, vervoer, familie en thuiskomst | Vraag na afloop |
| Klanten behouden | Hulp die je merkt, niet alleen een betaling | Pas na een jaar te zien |
| Grip op risico | Vastgelegd wie wat besloot en waarom | Controle door iemand van buiten |

## 3. Met welke verzekeraars beginnen?

| Volgorde | Markt | Waarom |
|---:|---|---|
| **1** | **Reis** | RTG regelt al reizen. Het resultaat is per hulpvraag direct te zien, en de klant is al een reiziger |
| 2 | Zorg | Sluit aan op De Zorgvraag. Grote groep, maar zware privacy-eisen |
| 3 | Inkomen (arbeidsongeschiktheid) | Rooster en werk zitten al in RTG. Vraagt deskundige begeleiding |
| Later | Wonen, auto, bedrijf, dier, uitvaart, recht, evenement | RTG heeft daar nog geen bewezen netwerk |

**Waarom zorg niet eerst?** De markt telt volgens
[Vektis](https://www.vektis.nl/uploads/Publicaties/Zorgthermometer/Zorgthermometer%20Verzekerden%20in%20Beeld_2026_update.pdf)
tien concerns, dus elk gesprek duurt lang en weegt zwaar. En preventie betaalt zich pas
na jaren terug, terwijl een klant elk jaar mag overstappen; dit jaar deed 6,4% dat.

**RTG vervangt de alarmcentrale niet.** Medische hulp en medisch vervoer blijven daar.
RTG doet wat eromheen ligt: een langer verblijf, een nieuwe terugreis, familie en hulp
bij thuiskomst.

## 4. Wat zit er in het account?

| Onderdeel | Wat het doet | Stand in RTG |
|---|---|---|
| Hulp op reis | Dekking bevestigen, voorstel, akkoord, volgen | Reizen wijzigen en nazorg bestaan; de koppeling met een verzekeraar **ontbreekt** |
| Vergoedingsvragen | Vraag vooraf uit De Zorgvraag beantwoorden, met reden | Declaraties bestaan met dezelfde regel (`server/kern/zorgpolis.js`); de vraag vooraf **ontbreekt** |
| Verzekerden en zorgpas | Inschrijven op codenaam, pas in de wallet | Bestaat, als oefenversie met vaste pakketten |
| Resultaat | Kosten, tijd en tevredenheid, zonder personen | **Ontbreekt** voor verzekeraars |
| Eigen naam en rechten | Eigen merk, eigen inlog en rollen per medewerker | Bestaat voor werkruimtes (`TENANT.md`); een volledig eigen domein wordt bewust geweigerd |
| Meekijken met de klant | Hulp op het scherm, na toestemming | Bestaat in de RTG-service (`SERVICE.md` par. 13i), nog niet voor een verzekeraar |
| Vertrekken | Gegevens meenemen bij het einde | Bestaat voor werkruimtes (`TENANT.md` par. 6b) |

Het huidige accounttype heet "Verzekeringen (advies)". Een verzekeraar en een adviseur
zijn verschillende rollen en horen gescheiden te worden.

## 5. Wat betaalt een verzekeraar?

**Voorstel: € 0,50 per verzekerde per maand, met de Business Pass als ondergrens.** Die
begint bij € 6.500 per maand exclusief btw (`PRIJZEN.md` par. 7.3). Het tarief van
€ 0,50 is een aanname en geen vastgestelde prijs.

| 100.000 verzekerden, per jaar | Bedrag |
|---|---:|
| Verwachte besparing, € 10 per verzekerde (aanname) | € 1.000.000 |
| Kosten RTG | € 600.000 |
| **Voordeel voor de verzekeraar** | **€ 400.000** |

**Het omslagpunt is € 6 per verzekerde per jaar.** Daaronder kost RTG de verzekeraar
geld. Invoering en de kosten van de hulp zelf komen er nog bij. Toon in een gesprek dus
eerst dit omslagpunt en niet het rendement.

- **Vaste prijs, geen deel van de besparing.** Wie verdient aan lagere kosten, krijgt
  belang bij minder hulp. Dat past niet bij RTG.
- **Geen vergoeding van leveranciers voor een opdracht**, tenzij die zichtbaar is voor
  de verzekeraar. Anders lijkt de keuze voor een hotel gekocht.

### En "RTG verdient niets"?

Dat blijft gelden voor De Wikkel en De Zorgvraag. Een vergoedingsvraag beantwoorden is
voor elke verzekeraar **gratis, ook zonder account**. Betaald wordt alleen voor zakelijke
diensten zoals hulp op reis. Betalen geeft nooit voorrang, extra gegevens of invloed op
wie hulp krijgt.

## 6. Grenzen die niet te koop zijn

Zonder deze grenzen openen klanten geen dossier, en dan heeft de verzekeraar er ook
niets aan.

1. **Geen gegevens voor premie of acceptatie.** Een verzekeraar ziet alleen de vraag die
   de klant deelt, nooit gedrag, aankopen of andere RTG-apps.
2. **Een mens beslist over dekking.** AI vat samen, vertaalt en controleert of iets
   ontbreekt.
3. **Een verzekeraar ziet niet of er een inzameling loopt.** Anders kan dat een
   afwijzing beïnvloeden.
4. **Giften vervangen geen dekking.** Wat verzekerd is, betaalt de verzekeraar; pas wat
   overblijft gaat naar helpers of de pot.
5. **Meedoen is vrijwillig.** Wie geen RTG gebruikt, krijgt dezelfde dekking en premie.
6. **Reclame voor andere RTG-apps staat los van een dossier.** Niemand krijgt een
   reisaanbieding omdat hij ziek is.

## 7. Wat ik uit het aangeleverde plan heb overgenomen

| Idee | Keuze | Reden |
|---|---|---|
| Herstel en hulp na een incident | **Nu**, voor reis | Past bij wat RTG al doet |
| Eigen verzekeraarsomgeving | **Nu**, met drie schermen | Tien centra tegelijk levert tien halve producten op |
| Businesscase | **Nu**, met omslagpunt | Eerlijker dan alleen het gunstige geval |
| Verzekeraar als distributiepartner | **Na de proef** | Sterk idee, maar eerst vertrouwen |
| Fonds van een verzekeraar | **Na de proef** | Storten in de gezamenlijke pot, zonder zicht op personen |
| Preventie | **Later** | Zinvol, maar het resultaat is lastig te bewijzen |
| Samen inkopen | **Later, met jurist** | Samen onderhandelen voor concurrenten raakt het mededingingsrecht |
| Fraudecontrole | **Alleen het eigen dossier** | Geen gedeelde lijst van verdachte mensen |
| Vergoeding per besparing | **Niet doen** | Zie par. 5 |

## 8. Wat een verzekeraar vooraf wil zien

| Vraag | Wat RTG nodig heeft | Stand |
|---|---|---|
| Is het veilig? | Onafhankelijk bewijs, zoals ISO 27001 of SOC 2 | **Ontbreekt**; kost volgens `NORM.md` maanden |
| Voldoet het aan DORA? | Contract en gegevens voor het [register van ICT-leveranciers](https://www.dnb.nl/nieuws-voor-de-sector/toezicht-2026/dora-uitvraag-dora-informatieregister-in-maart-2026/) dat verzekeraars bijhouden | **Ontbreekt** |
| Wie is verantwoordelijk voor gegevens? | Privacytoets en verwerkersafspraken | **Ontbreekt** |
| Wat als RTG stopt? | Plan voor overdracht en teruggeven van gegevens | Deels |
| Heeft het gewerkt? | Een proef met een eerlijke vergelijking | **Ontbreekt** |

**Dit is de echte drempel, niet het aantal functies.** Begin met het bewijs voor
beveiliging zodra de eerste verzekeraar serieus interesse heeft. Laat een jurist nagaan
of hulp regelen of klanten doorverwijzen onder de regels voor bemiddeling valt.

## 9. De proef

Eén reisverzekeraar, één product, drie maanden, minstens 100 hulpvragen. Alleen hulp
zonder medische gegevens.

| Vraag | Doorgaan als | Stoppen als |
|---|---|---|
| Kost een hulpvraag minder? | Minstens 5% lager dan vergelijkbare hulpvragen | Duurder |
| Scheelt het werk? | Minder minuten per hulpvraag | Meer werk |
| Is de klant beter geholpen? | Minstens even tevreden als nu | Minder tevreden |
| Wil de verzekeraar betalen? | Tekent voor een vervolg | Alleen als het gratis is |

Deze grenzen zijn voorstellen. Spreek vooraf af wat telt als besparing en laat iemand van
buiten narekenen.

## 10. Besluiten voor de eigenaar

De eerste optie is steeds het advies.

1. **Met welke markt beginnen?**
   - **A. Reis.** Dicht bij RTG en snel te meten; kleiner dan zorg.
   - B. Zorg. Groot en maatschappelijk sterk, maar jaren werk aan vertrouwen en regels.
   - C. Inkomen. Past bij roosters en werk, maar vraagt deskundige begeleiders.
2. **Hoe betaalt een verzekeraar?**
   - **A. Vast bedrag per verzekerde, met een ondergrens.** Voorspelbaar en zonder
     verkeerde prikkel.
   - B. Per afgeronde hulpvraag. Makkelijker om mee te beginnen, maar wisselende inkomsten.
3. **Is de proef gratis?**
   - **A. Betaald tegen kostprijs.** Laat zien of er echt interesse is.
   - B. Gratis. Lagere drempel, maar RTG draagt alle kosten.

De cijfers en regels hierboven komen uit zoekresultaten; de bronnen zelf zijn niet
geopend. Er is een [klikbaar ontwerp](https://claude.ai/artifact/YKT13e5HAkkYsAbqzzXwdK)
(alleen zichtbaar voor de eigenaar).

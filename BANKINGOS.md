# BankingOS: bancaire software die alleen verdient aan een bewezen besparing

Opdracht van de eigenaar van 29 december 2026. Dit is het ene document over BankingOS. De
opdracht noemde tien documenten; dat zijn hier paragrafen, omdat tien bestanden dezelfde
regels tien keer zouden beschrijven.

De opdracht kwam tijdens de V1-periode waarin geen nieuwe domeinen bijkomen
(`AFBOUWPROGRAMMA.md` par. 10). De eigenaar gaf haar rechtstreeks. Zij is daarom uitgevoerd als
uitbreiding van het Werk OS en de facturatie. Ze telt niet mee voor de V1-grens en blokkeert V1 niet.

## 1. Wat het is

Drie niveaus op één architectuur:

| Niveau | Voor wie | Stand |
|---|---|---|
| **Connect** | een instelling die eerst wil meten en afstemmen | eerste keten werkt, met synthetische gegevens beproefd |
| **Enterprise** | een instelling die bedrijfssoftware afneemt | bouwstenen aanwezig, niet als bankproduct verbonden |
| **Core** | een latere RTG Bank | richting; vraagt een vergunning, kapitaal en toezicht |

RTG is geen bank. Software alleen maakt RTG dat ook niet. Er staat niets aan waarvoor een
vergunning of partner nodig is.

## 2. Regels die niet mogen sneuvelen

1. **Geen bewezen besparing is geen vergoeding.** Er bestaat geen veld voor een licentie, startbedrag,
   minimum, prijs per gebruiker of module. `voorwaarden.js` weigert elk onbekend veld.
2. **Het percentage staat in de getekende overeenkomst** en nergens in de code. Er is geen standaard.
3. **RTG meet, controleert en keurt niet.** Dat doen drie verschillende mensen van de instelling. RTG
   kan alleen aanbieden en afrekenen wat zij heeft vastgesteld.
4. **Stilte is geen goedkeuring.** Er is geen termijn waarna iets vanzelf akkoord is.
5. **Eén waarheid per feit.** Wat gefactureerd is staat op de facturen, niet in een eigen teller.
6. **AI beslist en rekent hier niet.** De hele keten werkt zonder model.
7. **Geen tweede motor.** Breid RTG Pay, facturatie, Rahul, Edge, het actieregister, de tenantlaag en
   CURE uit; bouw ze niet na.
8. **De commissieregels van 15, 5 en 0 procent voor RTG-ondernemers staan hier los van.**
9. **Geen echte banknaam als klant of partner**, en testgegevens zijn herkenbaar synthetisch.

## 3. De keten die er nu staat

RTG biedt een overeenkomst aan → de instelling tekent → project → nulmeting, goedgekeurd door een
tweede persoon → twee lijsten per maand afstemmen, elk verschil opgelost op naam → werkelijke kosten
met bewijsstuk → controle → goedkeuring → factuur of creditnota → uitvoer.

| Onderdeel | Plek |
|---|---|
| Rekenwerk, in hele centen | `server/kern/bankingos/rekenen.js` |
| Voorwaarden en handtekening | `voorwaarden.js` |
| Nulmeting en meting inlezen | `invoer.js` |
| Wie wat mag vastleggen | `besluiten.js`, `metingen.js`, `maandafstemming.js` |
| Twee lijsten vergelijken | `lijstafstemming.js` |
| Factuur en creditnota | `afrekening.js`, via `kern/facturatie.js` |
| Uitvoer | `uitvoer.js` |
| Deur van de instelling | `server/bedrijf/bankingos.js`, scherm in Werk OS |
| Deur van RTG | `server/routes/kantoren/geld/bankingos.js`, kamer RTG Rekening |

De standen heten `UNDER_REVIEW`, `VERIFIED`, `APPROVED` en `REJECTED`; een geschil hangt ernaast. De
overige standen uit de opdracht volgen uit wat er ligt (geen bewijs, factuur, creditnota) en worden
niet apart bewaard, want een bewaarde stand kan van het feit gaan afwijken.

## 4. Het cumulatieve recht

    netto     = som(genormaliseerde kosten) − som(werkelijke kosten) − som(bijkomende kosten)
    recht     = max(0, som van alle vastgestelde nettobedragen) × percentage, naar beneden afgerond
    afrekenen = recht − eerder gefactureerd; negatief wordt een creditnota

- **Normaliseren** gaat per kostenpost met een vooraf afgesproken variabel deel en index. Het werkt
  even hard omhoog als omlaag. Vaste kosten schalen niet mee.
- **Een negatieve periode telt mee.** Metingen sluiten op elkaar aan, dus een slechte maand is niet
  over te slaan. Een factuur loopt tot de maand die elk lopend project heeft gemeten.
- **Wat onbeslist is, telt alleen in het nadeel van RTG.** Een open verlies verlaagt het recht meteen;
  een open winst verhoogt het pas na goedkeuring.
- **Betwist** is niet te factureren. Al betaald geld komt terug zodra het geschil is beslist.
- **Een gemiste kwaliteits- of veiligheidsgrens** levert nooit een vergoeding op; een verlies blijft tellen.
- **Dubbel tellen** kan niet: een kostenbron hoort bij één project, een bewijsstuk telt één keer en een
  eenmalige besparing heeft één meting.
- **Een nieuwe nulmeting** vraagt een motivatie en een tweede persoon, en werkt niet terug.

## 5. Scheiding tussen instellingen

Een bank is een organisatie met een eigen Werk OS-werkruimte. Alles van BankingOS staat ín die
werkruimte. De bestaande toegang, uitvoer bij vertrek en vernietiging gelden daardoor vanzelf. De
werkruimte volgt uit de sessie en niet uit wat het scherm stuurt.

Het kantoor ziet bedragen en standen. Kostenposten, bewijsstukken, afstemmingen en namen van
medewerkers ziet het niet. Een latere RTG Bank krijgt een eigen organisatie en dezelfde grens.

**Niet gebouwd:** een eigen database of sleutel per instelling binnen een gedeelde installatie. Wie dat
eist, draait een eigen installatie (par. 7).

## 6. De volledige bank: wat er is en wat niet

Vastgesteld door de code te lezen op 29 december 2026, niet door elk onderdeel te draaien.

| Domein | Aanwezig | Gedeeltelijk | Ontbreekt | Vraagt partner of vergunning |
|---|---|---|---|---|
| Core Banking | rekeningen, blokkade | grootboek, rente, afsluiting, correcties | gezamenlijke rekening | echte IBAN's, deposito's |
| Betalen | interne overboeking, provider-interface | iDEAL, terugbetaling, batch, periodiek | keuze op kosten, valuta | SEPA, instant, passen, uitbetalen |
| Krediet | aanvraag en besluit door een mens | lening, kredietlijn | hypotheek, onderpand, schema, achterstand, herstructurering | consumentenkrediet |
| Treasury | | liquiditeit, balans | kapitaalplanning, rente- en valutarisico, stresstest | |
| Financiële criminaliteit | | limieten; KYC en KYB zijn niet aangesloten | transactiemonitoring, onderzoeksdossier | sanctiescreening |
| Toezicht | controleregister, auditspoor | wetswijziging, alleen fiscaal | toezichtrapportages | |
| Bankproducten | | één spaarrente | zelf producten instellen | |
| Operations | klantenservice, interne goedkeuring, incidenten | klachten, geschillen, documenten | | |
| Open banking, beleggen | | | alles | beide |

**Bekende dubbelingen, nog open:** vier afstemmingen, twee prognoses en twee vormen van periodiek betalen.

### 6a. Eén hoofdboek boven twee deelboeken

RTG Pay (`kern/pay/boeking.js`) en RTG Rekening (`kern/bank/grootboek.js`) blijven deelboeken met eigen
regels. Daarboven staat één hoofdboek per juridische entiteit: `kern/bank/hoofdboek.js`, zichtbaar in de
kamer RTG Rekening. Het boekt en bewaart niets, dus er is niets gemigreerd en er is geen derde saldo.

- Het zet klantgeld, leningen, geld van RTG en geld voor derden uit elkaar, over beide boeken heen.
- Een overgang tussen de boeken heeft in beide helften hetzelfde kenmerk. Een halve overgang valt op, ook
  als beide boeken apart sluiten of twee fouten elkaar in het saldo opheffen.
- Een rekening die niet is ingedeeld houdt het hoofdboek open.
- `nietGedekt` is klantgeld waar volgens de boeken geen geld bij de partner tegenover staat.

**Niet gedaan:** de twee deelboeken in één tabel zetten, een dagafsluiting, en het hoofdboek naast het echte
saldo van een partner leggen. Dat laatste kan pas als er een partner is.

**Leningen, nog te besluiten:** de rente is altijd één maand over het afgeloste deel, ongeacht de tijd,
en één kantoormedewerker beslist. Beide wijzigen vraagt een besluit van de eigenaar.

## 7. Soevereiniteit

Eisen van de eigenaar, met de stand op 29 december 2026 uit de code gelezen.

| Eis | Stand | Wat ontbreekt |
|---|---|---|
| Europese cloud | gedeeltelijk: gewone containers, vrij te kiezen S3-adres | de S3-standaard wijst naar een Amerikaanse regio; geen proef bij een Europese aanbieder |
| Installatie bij de bank | grotendeels: `RTG_EIGEN_INSTELLING` maakt een installatie van één instelling, ook op een intern adres (par. 7a) | een proef met PostgreSQL en de Compose-stack op een echt gesloten netwerk |
| Onafhankelijk van AI-leverancier | grotendeels: vijf aanbieders achter één keten, ook lokaal of helemaal uit | een Europees gehost model kan nog niet via de lokale ingang |
| Open standaarden, dataportabiliteit | grotendeels: camt.053 en MT940 inlezen, JSON met controlegetal, CSV, OIDC, SAML, SCIM | betaalbestanden (pain.001) en camt.053 uitvoeren |
| Geen verplichte afhankelijkheid van RTG | grotendeels: medewerkers loggen in met de identiteit van de instelling (par. 7a) | updates komen van RTG; het noodaccount is een lokaal account |
| Gefaseerd vervangen | gedeeltelijk: afstemmen werkt op afschriften uit bestaande software | een directe koppeling met een bestaand banksysteem |
| Europese opslag, eigen sleutels | gedeeltelijk: de sleutel is van wie installeert | KMS of HSM, sleutel per instelling, regio afdwingen |
| Migratie en exit | gedeeltelijk: uitvoer, bewaartermijn, vernietigingsbewijs | proefimport, en een exit die de instelling zelf uitvoert |

### 7a. Een installatie van één instelling

`RTG_EIGEN_INSTELLING=<organisatiecode>`, met `deploy/instelling.env.example` als begin:

- Inloggen kan alleen via de OIDC- of SAML-provider van die organisatie. Het eigenaarsaccount is het
  noodaccount: zonder die deur is de koppeling niet in te stellen of te herstellen.
- Alleen Werk OS en het beheer staan open; al het andere geeft 403. Het is een lijst van wat mag, dus nieuwe
  routes staan dicht. Ook gast- en leverancierslinks zijn dicht, want die lopen buiten de provider om.
- Er loopt geen geld doorheen: zonder `RTG_BETALEN_UIT=1` start de server niet.
- Een provider op het eigen netwerk staat bij naam in `RTG_SSO_INTERN_HOSTS`. Zonder die lijst wordt elk
  intern adres geweigerd, ook als een gewone naam in DNS naar binnen wijst.

**Inrichten:** start eerst zonder de vlag, koppel provider, werkruimte en groepen, en zet daarna de vlag aan.
**Rolverdeling:** op zo'n installatie speelt de eigenaar ervan ook de kantoorkant. Wie de overeenkomst namens
RTG aanbiedt en factureert, moet dus vooraf zijn afgesproken.

**Afhankelijkheden daaronder.** De server heeft geen npm-pakketten nodig om te draaien. Wel nodig zijn
Node, PostgreSQL, Redis, ClamAV en een certificaatuitgever. Bouwen en uitgeven loopt via GitHub.
Pushberichten gaan via Google, Apple en Mozilla. Hardware, hosting en eigendom van leveranciers zijn
niet onderzocht. "Onafhankelijk van Amerikaanse technologie" is dus nu niet waar en mag niet worden beweerd.

## 8. Volgorde hierna

Gedaan: bankbestanden inlezen, los van RTG draaien, één hoofdboek.

1. KYC, KYB en reserveringen aansluiten; transactiemonitoring als signaal voor een mens.
2. Rahul en Edge op de bestaande keten: uitleggen en klaarzetten, nooit goedkeuren.
3. Krediet, treasury en bankproducten, elk pas met een eigenaar en waar nodig een vergunning.

## 9. Bewijs en grenzen

`test/bankingos.test.js` (regels en de drie rekenvoorbeelden van de eigenaar),
`test/bankingos-http.test.js` (hele keten, twee instellingen naast elkaar, herstart) en
`test/bankingosscherm.e2e.js` (de schermen). `test/bankingos-bestand.test.js` leest de bankbestanden,
`test/eigen-instelling.test.js` en `.e2e.js` de installatie van een instelling met een echte provider op een
intern adres, `test/hoofdboek.test.js` het hoofdboek. Alles draait op synthetische instellingen.

**Niet bewezen of nog niet mogelijk:**

- Er is geen echte instelling, geen echt bankbestand (alleen zelfgemaakte volgens de standaard) en geen juridische of fiscale beoordeling geweest.
- Alleen een Nederlandse koper met 21% btw. Buitenlands factureren vraagt eerst de juiste verleggingstekst.
- De pdf van een factuur met RTG als verkoper: de factuurkop uit PR #838 kent alleen commissiefacturen en moet nog voor BankingOS gelden.
- Bewijsstukken zijn verwijzingen. De bestanden zelf blijven bij de instelling.
- Een onafhankelijke controleur van buiten kan de uitvoer narekenen, maar heeft nog geen eigen inlog.
- DORA, AVG, PSD2 en Wwft zijn niet per product beoordeeld. Software is geen bewijs van naleving.

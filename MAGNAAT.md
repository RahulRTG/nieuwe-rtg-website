# Magnaat — de grondwet

> **Hoe complexer Magnaat onder water wordt, hoe eenvoudiger het boven water moet voelen — en boven water mag niets staan wat onder water niet waar is.**

Dit document is normatief. Het zegt wat economische waarheid in Magnaat is, en per regel wie die afdwingt. `GAMEHALL.md` §12 beschrijft Magnaat als product en `MAGNAATLAB.md` beschrijft Magnaat als testhal. Dit document staat onder die twee: het zijn de regels waar elke nieuwe functie langs moet, en CI bewaakt dat.

Het regeldeel verderop wordt **niet met de hand bijgehouden**. `npm run magnaat:grondwet` leest de verklaring in `scripts/lib/magnaatgrondwet.js`. Van elke handhaver zoekt hij het citaat letterlijk op in de code, van elke toets de naam, en de schendingen telt hij zelf. `-- --document` schrijft het deel tussen de merktekens opnieuw. `test/magnaatgrondwet.test.js` zakt in drie gevallen: als dat deel achterloopt, als een citaat niet meer klopt, en als de stand achteruitgaat.

---

## 0. Waarom nu, en wat de meting vond

Op 24 september 2026 is voor het eerst nagemeten wat Magnaat economisch afdwingt, voordat er verder gebouwd wordt. De uitkomst was gunstiger dan hij klinkt.

**Er zijn twee economische motoren, en de goede zit in het verkeerde deel.**

- **World** (Quick en Campaign, `server/kern/spellen/magnaat/`) heeft **geen grootboek**. Een saldo wordt rechtstreeks gezet: `st.geld[h] += verdeeld.eigenaar`. Omzet uit gesimuleerde vraag, rente en boetes hebben geen tegenboeking. Of er geld uit het niets ontstaat, wordt achteraf gecontroleerd door de geldpompmeter. Die vergelijkt totalen binnen een ruismarge, en alleen voor de scenario's die erin geschreven zijn.
- **Het Oefenkantoor** (sinds ronde A1 `server/kern/magnaat-economische-motor/`, daarvoor één los bestand) heeft **strikt dubbel boekhouden**. Een journaalpost zonder idempotentiesleutel of met debet ≠ credit wordt geweigerd, en er is een motorversie. Precies dit deel gaat volgens het besluit hieronder uit Magnaat.

De bruikbare financiële kern bestaat dus al; alleen gebruikt het vlaggenschip hem niet. Daaruit volgt het belangrijkste besluit van dit document: **er komt geen tweede grootboek.**

## 1. Drie producten, één merk

| Product | Wat het is | Verwachting |
|---|---|---|
| **Magnaat Classic** | het bordspel met veertig velden, dobbelstenen en huizen (`bord.js`, `bordspel.js`) | een gezellige avond aan tafel, binnen een uur |
| **Magnaat World** | de economische simulatie: Quick, Campaign en Living World | een speelbare digitale economie |
| **Het Oefenkantoor** | leren werken met RTG-software op synthetische dossiers | expliciet leren: facturen, planning, dossiers |

Classic valt buiten de stichtingsregels. Het is een bordspel waarin de bank bij "langs Start" geld maakt, en dat hoort zo; een grootboek eisen van Monopoly-regels is een categoriefout. Het Oefenkantoor gaat uit Magnaat: het wordt een eigen product. Het verschil is fundamenteel. In het Oefenkantoor leer je een RTG-functie omdat de opdracht dat zegt. In World heb je die functie nodig omdat je economische probleem erom vraagt.

## 2. Het architectuurbesluit: één economische autoriteit

**Magnaat World krijgt precies één economische autoriteit.** Er komt dus geen grootboek voor Quick naast een voor Campaign naast een voor het Oefenkantoor.

De motor uit het Oefenkantoor (sinds A1 `kern/magnaat-economische-motor/`) wordt niet letterlijk "de game". Uit die motor wordt de economische waarheid gehaald, en die wordt een eigen kern. Daaromheen draaien World (Quick, Campaign, Living World) en het Oefenkantoor. **Het Oefenkantoor mag de kern gebruiken, maar is de kern niet.** Anders draait het vlaggenschip over twee jaar op een trainingsmodule.

**De naam is `economische-motor`** (ronde A1, 24 september 2026): `server/kern/magnaat-economische-motor/`. Gemeten vóór hij bestond: als identifier kwam hij nergens in de code voor, ook niet in `SEMANTIEK.json`; `kern`, `envelop`, `doel` en `SOORTEN` waren bezet. De module heet de economische motor, zijn rol in de architectuur is de **economische autoriteit**. In de grondwet is hij een eigen scope naast de producten: wat daar geldt, geldt voor elke consument die op hem draait.

**Een saldo is een projectie van waarheid, niet de waarheid zelf.** Spelcode verandert geen saldo meer. Ze vraagt de kern om een economische gebeurtenis:

```
Voornemen     VERKOOP
  → Toets     mag deze verkoop plaatsvinden?
  → Gebeurtenis   wat is er economisch gebeurd? (met een gebeurtenis-id)
  → Journaal  wie geeft en wie ontvangt wat? (debet = credit)
  → Projectie nieuw saldo, voorraad, bedrijfstoestand
  → Uitleg    wat ziet de speler, en wat mag Rahul verklaren?
```

Directe saldomutatie (`st.geld[h] += …`) wordt niet alleen weggehaald. Ze wordt **architectonisch onmogelijk**: de telling in M-001 en M-005 gaat naar nul, en daarna bewaakt een toets dat ze daar blijft.

**Rahul creëert nooit economische waarheid.** De server doet `WERELD → GEBEURTENIS → JOURNAAL → TOESTAND`; de AI doet `TOESTAND → UITLEG`, nooit andersom (M-007).

## 3. Hoe een regel eruitziet

Elke regel heeft per productvorm (scope) de volgende velden:

| Veld | Betekenis |
|---|---|
| ID | `M-001`; de negentien stichtingsregels houden hun nummer |
| Invariant | wat altijd waar moet zijn, in één zin |
| Scope | World / Economische motor / Oefenkantoor / Classic, alleen waar de regel vandaag geldt |
| Autoriteit | welk onderdeel de waarheid bezit |
| Handhaver | welke code hem afdwingt, als citaat dat letterlijk in de code staat |
| Toets | welke geautomatiseerde toets hem bewijst, op naam |
| Stand | PASS / PARTIAL / ABSENT / VIOLATION, **berekend**, nergens ingevuld |
| Migratie | wat er nog om moet |
| Faalwijze | wat er gebeurt als de regel breekt |

**NIEMAND is een geldige handhaver.** Het is de eerlijke stand van een regel die bedoeld is maar door niets wordt tegengehouden, en hij telt als ABSENT. Een document hoort niet te doen alsof iets veilig is omdat het de bedoeling is. Om dezelfde reden telt een citaat in commentaar niet: de meter haalt het commentaar weg voordat hij zoekt.

De stand wordt zo berekend:

- **VIOLATION**: er is minstens één schending geteld, wat er verder ook staat.
- **PASS**: handhaver én toets gevonden, niets geschonden, en geen reden waarom de scope maar deels gedekt is.
- **PARTIAL**: een van de twee gevonden, of allebei maar met een uitgeschreven `deels`.
- **ABSENT**: geen van beide.

Een regel krijgt de strengste stand van zijn scopes. PASS in de ene scope naast ABSENT in de andere is PARTIAL.

Daarnaast vier vragen die apart worden geteld en nooit opgeteld: **gedocumenteerd** (staat hier), **geïmplementeerd** (in minstens één scope staat een handhaver), **afgedwongen** (in elke scope een handhaver en nergens een schending) en **getoetst** (in elke scope een toets).

## 4. De families

De negentien stichtingsregels houden hun nummer. Nieuwe regels krijgen een nummer in hun familie, zodat Magnaat niet opnieuw één groot bestand met losse spelregels wordt.

| Familie | Naam | Waarover |
|---|---|---|
| M-0xx | Economische waarheid | geld, grootboek, eigendom, voorraad |
| M-1xx | Marktwaarheid | prijzen, vraag, aanbod, transacties, concurrentie |
| M-2xx | Mens- en werkwaarheid | tijd, arbeid, vaardigheden, beschikbaarheid |
| M-3xx | Informatiewaarheid | kennis, voorspellingen, onzekerheid, oorzaak |
| M-4xx | Wereldwaarheid | tijd, plaatsen, bevolking, voortgang zonder speler |
| M-5xx | Ondernemingswaarheid | bedrijven, contracten, belangen, insolventie |
| M-6xx | Simulatie-integriteit | seed, versie, herhaling, determinisme |
| M-7xx | AI-grens | wat Rahul wel en niet bepaalt |
| M-8xx | Spelzuiverheid | geen verborgen geldinjecties, geen rubber-banding, gelijke regels |
| M-9xx | Privacy en veiligheid | geen woonadressen, synthetische personen, scheiding echt/spel |

Het nummer van een stichtingsregel zegt niet in welke familie hij hoort; dat doet het veld `familie`. M-003 hoort bijvoorbeeld bij informatiewaarheid.

## 5. De ratel: integriteit kan alleen verbeteren

De huidige slechte toestand is geen CI-fout. Dan zou niemand kunnen migreren. De nulstand is **bevroren** in `MAGNAATGRONDWET.json` (`npm run magnaat:grondwet -- --vastleggen`, alleen op een schone boom), en vanaf dat moment geldt:

- het aantal **VIOLATION**-regels mag nooit stijgen, en het aantal getelde schendende plekken ook niet;
- het aantal **PASS**-regels en het aantal **afgedwongen** regels mag nooit dalen;
- **geen enkele regel mag afzakken** (PASS → PARTIAL, PARTIAL → ABSENT, alles → VIOLATION), en een regel mag niet verdwijnen;
- een citaat of toets die niet meer gevonden wordt, laat de toets zakken. De verklaring beweert dan iets wat niet waar is, en die moet worden rechtgezet in plaats van stil te verzwakken.

Achteruitgaan kan alleen door de nulstand opnieuw vast te leggen. Dat is een wijziging van `MAGNAATGRONDWET.json` die in de diff staat, met een reden in de commit: een **constitutionele wijziging**, geen ongeluk.

## 6. Wat deze meting niet bewijst

- **Graad: vermoed.** Handhavers en toetsen worden lexicaal gevonden. Dat een citaat in de code staat, bewijst niet dat het op elk pad zit. Dat een toets zo heet, bewijst niet dat hij groen is; dat beslist `npm test`, waar alle genoemde toetsen in draaien.
- **Een schending is een telling van een patroon**, en dus een ondergrens. Een regel waar geen patroon voor geschreven is, kan nooit VIOLATION zijn. Dat is de reden dat een ABSENT-regel niet "in orde" betekent.
- **De meter kent alleen de regels in de verklaring.** Een economische eigenschap die hier niet staat, bestaat voor hem niet.

## 7. Het traject

**MAGNAAT FINISH (besluit van de eigenaar, 24 september 2026).** De fundering is goed genoeg. Vanaf hier geldt een **harde scopebevriezing**: er komen geen nieuwe invarianten, subsystemen, macro-economische ideeën of onderzoeksfuncties bij, tenzij de migratie op een aantoonbare blocker stuit. Toekomstbestendig is niet hetzelfde als toekomstvolledig. Het doel is een speelbare Magnaat World 1.0:

| Ronde | Wat |
|---|---|
| **A2.2** ✓ | tegenpartijen, minimaal: alleen de vijf macro-actoren die nodig zijn om de 27 gebeurtenissen van de geldkaart sluitend te maken. Geen bankensimulatie en geen huishoudmodel |
| **A2.3–A2.9** ✓ | één migratieprogramma: de zeven categorieën van de geldkaart één voor één door het grootboek. Per categorie migreren, dan toetsen tegen de golden baseline, dan de volgende. Geen architectuurrondes ertussen |
| **A2.10** ✓ | de deur dicht: directe `st.geld`-mutaties op nul, en CI verbiedt voorgoed nieuwe. Daarmee is de financiële migratie af, en daarna zijn er geen A-nummers meer |
| **V1 From Zero** | één speelbare keten van persoon tot eerste onderneming: startpositie, werk, inkomen, tijd, kosten, software, eigen project, klant, offerte, onderhandeling, opdracht, uitvoering, factuur, te late betaling, geldnood, keuzes, gevolgen. Met de schermen Vandaag, Wereld, Werk, Geld, Netwerk en Mijn bedrijf (dat laatste pas wanneer je een onderneming hebt), en de Edge als bediening. RTG-functies verschijnen pas als ze relevant worden |
| **V2 Onderneming** | personeel, planning, leverancier, voorraad, kosten, verkoop, contracten en cashflow |
| **V3 Levende markt** | NPC-bedrijven, concurrentie, synthetische consumenten, vraag en aanbod, locatie, weer en seizoen |
| **V4 Game-afwerking** | onboarding, tempo, moeilijkheid, feedback, beeld en geluid, Edge-interacties, multiplayer, opslaan en hervatten, toegankelijkheid, mobiel, en of het leuk is. Spelers testen |
| **V5 Release hardening** | performance, gelijktijdigheid, crashherstel, exploits en valsspelen, reconnect, oude saves, rollback, belasting, security, geldinvarianten en volledige journeys. Daarna Magnaat World 1.0 |

Na 1.0 pas: de Observatory, een wetenschappelijke modus, individuele huishoudens, complexe banken, grote toeleveringsketens, macrobeleid, een onderzoekers-API en tientallen sectoren. Ook A3 t/m A6 hieronder (fysieke opslag per gebeurtenis, wereld- en versie-identiteit, herhaling, de Academy-scheiding) worden alleen opgepakt als een V-ronde erop vastloopt.

### De oorspronkelijke fundering (C en A)

| Ronde | Wat |
|---|---|
| **C0** | nulstand vastleggen als bewijs (`MAGNAATGRONDWET.json`) |
| **C1** | M-001 t/m M-019 formeel, met families |
| **C2** | machineleesbare verklaring en de meter (`npm run magnaat:grondwet`) |
| **C3** | de ratel (`test/magnaatgrondwet.test.js`) |
| A1 | de economische kern losmaken uit het Oefenkantoor, met een gemeten naam |
| A2 | World op de economische autoriteit: elke euro van Quick en Campaign via een commando met betekenis, geen directe `st.geld` meer |
| A3 | fysieke append-only opslag: een gebeurtenis per rij in plaats van een journaal als één waarde |
| A4 | wereld- en versie-identiteit: wereld-id, seed, regel-, motor- en datasetversie, aanmaakmoment |
| A5 | deterministische herhaling: een wereld opnieuw draaien vanaf zijn journaal |
| A6 | het Oefenkantoor scheiden: eigen product, gedeelde kern |
| V1–V4 | de eerste verticale plak: van een mens met € 63 en een baan, via de eerste klant, een factuur die te laat wordt betaald en geldnood, naar een eerste bedrijf |

Pas daarna komen bevolking, concurrenten die fouten maken, toeleveringsketens, banken en de levende stad. Pas daarna ook de nieuwe schermen, die uit de economische waarheid voortkomen: wie geen bedrijf heeft, krijgt geen tabblad "Bedrijf".

**Ronde C (C0–C3) en A1 staan.** A1 haalde de motor uit het Oefenkantoor zonder één cent gedragsverandering:

- **Gelijkwaardigheid bewezen tegen de oude motor.** Vóór de verhuizing is een gouden referentie geschreven uit de oude code (`test/fixtures/magnaat-economie-gouden.json`, drie scenario's, 267 stappen, 3676 boekingen). De nieuwe motor geeft bij elke stap dezelfde vingerafdruk van saldi, boekingen, antwoord en overzicht. Pas daarna is het oude bestand weggehaald.
- **De motor kent het Oefenkantoor niet.** Bedrijven, beginkas en teksten komen uit een profiel. Het economenlab haakt in via haken. Een missie komt binnen als economisch commando `verricht` (actor, activiteit, kwaliteit, eenheden, context), en welke spelvorm welke activiteit is, zegt het Oefenkantoor (`server/kern/magnaat-oefeneconomie.js`). Een toets leest de bron van de motor en zakt zodra die een bedrijfsnaam, een missie of het lab noemt, of iets anders laadt dan zichzelf, zijn Rust-client, de opslagdeclaratie en de klok.
- **Het journaal is gezaghebbend en wordt alleen aangevuld** (M-018): een eigen collectie `magnaatJournaal`, per wereld volgnummer 1, 2, 3 … zonder gat, sleutels en bevroren gebeurtenissen. De wereld draagt alleen de projectie: saldi, `laatstToegepast`, lopende totalen, een venster van 100 voor het scherm en de posten van vandaag. Een gebeurtenis draagt `wereld`, `volgnummer`, `soort` (wat er gebeurde), `oorzaak`, `regelVersie` en `motorVersie`, met de postings eronder.
- **10.000+ gebeurtenissen beproefd**: 700 dagen, 10.509 gebeurtenissen. De projectie is precies het journaal, geen gebeurtenis is weg, een gewone beslissing leest het journaal nul keer, en een herhaling vanaf volgnummer n geeft exact de saldi van nu.
- **Herstel**: loopt het journaal voor op de projectie, dan wordt alleen het ontbrekende stuk opnieuw toegepast. Loopt het achter, dan weigert de motor te boeken en zegt dat in het overzicht.
- **Een geweigerd besluit laat niets achter**: boekingen op een kopie gaan pas bij bevestigen het journaal in.
- **Een wereld van vóór A1** neemt zijn journaal mee. Wat de oude grens al had weggegooid, wordt als gat benoemd (`ontbrekend`) en niet verzonnen.

Wat A1 met opzet **niet** deed: World migreren (A2), opslag per gebeurtenis (A3) en een wereldkop met seed en datasetversie (A4). In deze opslag is een collectie één waarde, dus het journaal van een wereld wordt bij het wegschrijven nog in zijn geheel geserialiseerd. Dat is een eigenschap van de opslaglaag, geen gedrag van de motor, en archiveren kan later als opslagstrategie zonder de logische historie aan te raken.

**A2, stap 1: de inventaris staat, en World is nog niet aangeraakt.** Voordat er één regel van World verandert, heeft elke geldplek een economische betekenis en een tegenzijde gekregen. De kaart staat in `scripts/lib/magnaatgeldkaart.js`, en `test/magnaatgeldkaart.test.js` zoekt de plekken zelf opnieuw in de code: elke gevonden plek is precies een been van een gebeurtenis, en een nieuwe mutatie zonder classificatie laat de toets zakken. Wat de lezing opleverde:

- **36 plekken, 27 gebeurtenissen, 7 categorieën.** De 32 saldomutaties van M-001 plus 4 in de Foundation-pot, die de grondwetmeter niet ziet omdat ze geen `geld[...]` heten. Bij zes overdrachten staan betalen en ontvangen als twee losse mutaties in de code (vijf keer op twee regels, één keer op dezelfde regel), en één betaalbeen hoort bij twee verschillende gebeurtenissen (een kavel is een gronduitgifte, een vestiging een overname).
- **Eén regel verbergt acht gebeurtenissen.** `st.geld[h] += verdeeld.eigenaar` in `maand.js` is het saldo van omzet min inkoop, lonen, vaste lasten, huur, marketing en onderhoud. De meter telt er één; het zijn er acht. De migratie telt dus gebeurtenissen en geen regels.
- **Bij 18 van de 27 bestaat de tegenzijde niet.** Alleen overdrachten tussen spelers (contracten, aandelen, veiling) hebben twee benen. Bouwen, rente, aflossen, premie en schade laten geld verdwijnen; openen, lenen, sluiten, uitkeren en de Foundation-afdracht laten het ontstaan. Wie het ontvangt of betaalt, bestaat in World niet. De kaart noemt per geval een voorgestelde tegenpartij tussen haken (bank, aannemer, verzekeraar, huishoudens, arbeidsmarkt). Dat is een voorstel en nog geen besluit.
- **De Foundation-pot groeit uit het niets.** De afdracht wordt berekend over de omzet van de stad, maar van niemand afgetrokken.
- **Rood staan is geen lening maar een negatief saldo.** De rekening-courant bestaat alleen als `st.geld[h] < 0`.
- **World rekent in euro's met drijvende komma, de motor in hele eurocenten.** Resultaatdeling en rente op rood worden niet afgerond, en een contractbetaling wordt aan de ene kant wel en aan de andere kant niet afgerond. "Financieel gelijk" kan dus niet byte voor byte zijn; de toegestane afwijking wordt een besluit.
- **De motor moet eerst in tweeën.** A1 leverde de boekhoudautoriteit (commando, boekingen, journaal, projectie) samen met het marktmodel van het Oefenkantoor. World heeft een eigen marktmodel (`stap.js`) en hoort alleen de eerste helft te gebruiken. Die naad komt in A2 vóór de migratie.
- **De grondwetmeter meldde verschoven regelnummers.** Hij haalde commentaar weg en telde daarna de regels. Hij slaat het commentaar nu plat, zoals `scripts/lib/bron.js` daarvoor al een vorm had. De tellingen zijn gelijk gebleven; alleen de adressen kloppen nu.

**De vier besluiten van A2 (24 september 2026).**

1. **Eerst de afronding repareren.** Vóór de migratie komt een eigen stap die de oude afrondingen in World rechtzet: de contractbetaling (aan de ene kant afgerond, aan de andere niet), de resultaatdeling, de rente op rood en de Foundation-afdracht. World gaat daarbij over op hele eurocenten. Dat is een BEWUSTE gedragswijziging met een eigen regelversie. Daarna wordt een gouden referentie van World vastgelegd, en de migratie moet daar exact tegen gelijk blijven.
2. **Macro-actoren per wereld.** Elke wereld krijgt boekbare tegenpartijen: bank, huishoudens (klanten en loon), aannemer, verzekeraar en de stad (huur en grond). Er verdwijnt geen geld meer uit World en er ontstaat niets meer uit het niets. Voor de spelers blijft het financieel gelijk.
3. **De Foundation-afdracht wordt betaald door de stad en de spelers, via RTG naar de RTFoundation, zoals het buiten het spel bedoeld is.** De afdracht wordt dus een echte post naar rato van de omzet, en niet langer geld uit het niets. Ook dit is een bewuste regelwijziging met een eigen regelversie, apart van de pariteit. De opmerking dat RTG in het spel ook zijn big-tech-concurrenten heeft, staat als ontwerpvraag voor de latere ronden; A2 legt alleen vast wie betaalt.
4. **Het grootboek wordt een eigen laag onder de motor.** `magnaat-economische-motor/` splitst in een grootboek (commando's met betekenis, validatie, boekingen, journaal, projectie, herstel) en het marktmodel van het Oefenkantoor erbovenop. World en het Oefenkantoor worden allebei consumenten van het grootboek. De gouden referentie van A1 blijft daarbij ongewijzigd groen, en M-601 geldt voor beide lagen.

**Aanvullingen van de eigenaar op dezelfde dag.**

- **A2 bewijst één ding:** elke economische gebeurtenis in het bestaande World heeft na de migratie een volledige, reproduceerbare en boekhoudkundig sluitende betekenis. RTG wordt in A2 **geen** concurrerende economische speler. In de Foundation-afdracht is RTG alleen de route (stad en spelers → RTG → RTFoundation). Marktaandeel, prijzen, kostenstructuur en big-tech-concurrenten horen bij de marktlaag, na A2.
- **Binnen het grootboek bestaat geen geld met drijvende komma.** Zodra iets monetair wordt, is het een geheel aantal eurocenten. Een percentage of rente mag een decimale parameter zijn, maar het bedrag dat eruit volgt krijgt één expliciete afrondingsregel. Dezelfde gebeurtenis geeft aan beide kanten exact hetzelfde bedrag: nooit meer −€ 10,01 bij de betaler en +€ 10,00 bij de ontvanger.
- **Macro-actoren zijn echte synthetische actoren met een betekenis, geen sluitposten.** Een lening gaat van de bank naar de speler, bouwkosten van de speler naar de aannemer, een premie van de speler naar de verzekeraar en een schade-uitkering van de verzekeraar naar de speler. Ze krijgen een stabiele identiteit per wereld (`world:{id}:macro:bank` …), zodat een wereld nooit tegen de macrorekening van een andere wereld kan boeken.
- **Het grootboek kent alleen economische primitieven:** rekeningen, gebeurtenissen, boekingen, saldi, volgnummer en herhaling. Geen restaurants, toeristen, missies of marktvraag. De lagen worden: Magnaat World → World-economie → grootboek, en Academy-adapter → Academy-economie → grootboek.
- **A2.0 is met opzet saai:** geen nieuwe gameplay, geen macro-actoren, geen afrondingswijziging en geen World-migratie. Het bewijs is: A1 vóór de extractie = A1 na de extractie, op alle 267 gouden stappen. Als er één cent of één macrogetal verandert, is A2.0 niet klaar.
- **A2.1 is de enige toegestane geldgedragswijziging vóór de referentie.** Er komt een grenswaardetoets bij: € 0,00, € 0,01, een halve cent vóór afronding, negatieve waarden waar dat mag, zeer grote bedragen, percentages, rente over meerdere perioden en de contractbedragen die nu asymmetrisch afronden. Daarna wordt het moment expliciet gemarkeerd als **WORLD ECONOMIC GOLDEN BASELINE**. Vanaf dan mogen A2.2 t/m A2.9 de architectuur veranderen, maar de speluitkomst niet, op de vooraf goedgekeurde Foundation-regelwijziging na.
- **A2.10 draait de betekenis van de scanner om.** Hij blijft bestaan en wordt permanent `DIRECT_WORLD_MONEY_MUTATION = FORBIDDEN`. Nul is dan geen nulstand die later naar één kan kruipen, maar een grondwettelijke grens: bij één mutatie gaat CI op rood.

De stappen van A2 zijn daarmee: **A2.0** het grootboek losmaken (pariteit tegen de A1-referentie), **A2.1** de afronding in World repareren en daarna de gouden referentie van World vastleggen, **A2.2** de macro-actoren, **A2.3 t/m A2.9** de migratie per categorie, en **A2.10** de harde CI-fout zodra de teller op nul staat.

De migratievolgorde volgt de categorieën, zodat elke stap apart tegen het oude gedrag te bewijzen is: opening, overdrachten tussen spelers (tegenzijde bestaat al, laagste risico), financiering, verzekering, activa, maandresultaat (het grootste stuk) en de Foundation.

**A2.0 en A2.1 staan.** A2.0 maakte het grootboek een eigen laag onder de motor (`server/kern/magnaat-grootboek/`), zonder één cent gedragsverandering: de gouden referentie van A1 bleef op alle 267 stappen gelijk. A2.1 is de enige toegestane geldgedragswijziging van World, en hij is in vier stappen gelopen:

1. **World vastgelegd vóór de wijziging** (`test/fixtures/magnaat-world-voor-a21.json`). Twee scenario's, "gewoon" en "crisis", raken samen alle 27 gebeurtenissen van de geldkaart. Dat is **gemeten**: een teller op elk been telt wat er echt liep (`test/lib/magnaat-geldkaart-dekking.js`).
2. **Het grootboek rondt nooit af** (grondwetregel M-020). Het accepteert alleen gehele, niet-negatieve eurocenten en weigert de rest met de reden erbij: een breuk, NaN, Infinity, een negatief getal, 2^53, en ook de tekst `"1234"`. Afronden is domeinbeleid. De motor van het Oefenkantoor heeft zijn eigen afrondingsfunctie terug, en de A1-referentie bleef groen: hij gaf al alleen hele centen door.
3. **World rekent in hele eurocenten**, met één canonieke functie (`server/kern/spellen/magnaat/centen.js`). De afrondingsregel is rekenkundig, de helft van nul af, met een grens tegen binaire breuken (1,005 wordt 101 cent).
   - Wat geld **houdt of verplaatst** staat in centen: kassen, de Foundation-pot, het restant van een lening, betaalde rente en aflossing, contractbetalingen, boetes en afkopen, uitkeringen uit belangen, premies en polisuitkeringen.
   - **Afgesproken termen** blijven hele euro's, want die zijn al exact: een hoofdsom, een contractbedrag, een bod, een belangprijs. Ze worden pas geld als ze door `naarCenten` gaan.
   - **De buitenkant blijft in euro's**: wat een speler intikt en wat hij ziet.
   - **Een partij van vóór A2.1** wordt bij het laden één keer omgezet en krijgt `eenheid` en `regelversie` mee. Een tweede keer omzetten gebeurt niet. De lijst monetaire velden is dezelfde als die van de invariant-toets.
   - **`st.geld` heeft met opzet zijn naam gehouden.** Het patroon van M-001 kijkt naar `geld[...]`, dus een nieuwe naam zou de teller laten zakken zonder dat er iets is opgelost.
4. **De WORLD ECONOMIC GOLDEN BASELINE** staat in `test/fixtures/magnaat-world-baseline.json` (regelversie 2). A2.2 t/m A2.9 moeten daar stap voor stap exact aan gelijk blijven, op de vooraf goedgekeurde Foundation-regelwijziging na.

**Wat A2.1 veranderde, gemeten tegen World van ervoor:**
- Elke spelactie kreeg hetzelfde antwoord.
- De kassen schoven na 12 tot 15 maanden hooguit € 2. Het maandresultaat werd vroeger als geheel op hele euro's afgerond. Nu is het de som van **acht gebeurtenissen die elk één keer op centen worden afgerond**: verkoop, contractomzet en zes kostenposten. Dat is met opzet zo, zodat de acht losse boekingen van A2.8 exact hetzelfde resultaat geven als deze baseline. In de eerste versie van A2.1 werd het resultaat nog als één bedrag afgerond. Dat zou in A2.8 de baseline hebben gebroken, en is daarom vóór het bevriezen hersteld.
- **Een contractbetaling draagt aan beide kanten exact hetzelfde bedrag.** Vroeger rondde de leverancier over het totaal van zijn contracten af en betaalde elke afnemer zijn eigen, onafgeronde deel. De toets daarvoor controleert eerst of zijn eigen opstelling gevoelig genoeg is: één keer afronden over het totaal geeft er een andere cent dan afronden per contract. Anders zou hij alleen bij toeval kunnen zakken.
- **Een lening met minder dan één euro restant werd kwijtgescholden** (`if (l.restant < 1)`). In centen is dat hooguit één cent, dus in feite niets meer.
- De geldpomp-meter vindt de lekkende scenario's nu **exact op nul**. Voorheen stond daar een marge van 25 euro afrondingsruis.

**Vondsten die niet in A2.1 zijn opgelost:**
- Wie rood staat en een vestiging met een contract wil sluiten, krijgt de melding "afkopen kost 0", terwijl de reden de negatieve kas is.
- Omzet- en resultaattotalen en het resultatengeheugen van de bank zijn statistieken en geen geld. Die blijven euro's tot ze uit het grootboek worden afgeleid.
- De teller van M-001 en M-005 staat nog op 32. Dat is ook de bedoeling: A2.1 veranderde de precisie en niet de route. De teller zakt vanaf A2.3.

**A2.2 staat: de tegenpartijen, minimaal.** `server/kern/spellen/magnaat/boekhouding.js` voert de vijf tegenpartijen in, en verder niets:
- **bank**: krediet, aflossing en rente;
- **huishoudens**: klanten, loon, werving en afvloeiing;
- **aannemer**: bouwen, uitbreiden, herstel, terugkoop en projecten;
- **verzekeraar**: premie en uitkering;
- **stad**: de rest van de stadseconomie, dus huur, grond, inkoop, vaste lasten, marketing en onderhoud.

Elke rekening draagt de wereld in haar naam (`world:{id}:macro:bank`, `world:{id}:speler:{h}:kas`), dus twee werelden raken elkaar nooit. De geldkaart heeft geen voorstellen tussen haken meer: elke kant van elk van de 27 gebeurtenissen is een besloten partij uit een gesloten lijst, en bij de twee samengestelde gebeurtenissen heeft elk deel een eigen betaler en ontvanger (`test/magnaat-world-boekhouding.test.js`). World boekt er nog niets mee. Dat begint in A2.3, met de opening.

**Het migratieprogramma (A2.3–A2.9).** Een gemigreerde gebeurtenis roept `beweeg(st, { soort, van, naar, bedrag })` aan. Dat boekt de overdracht in het grootboek en werkt het saldo in de partij bij met precies hetzelfde aantal centen. Er is één regel die een saldo schrijft (`pasToe` in `boekhouding.js`), en de grondwetmeter en de geldkaart laten dat bestand met die reden buiten hun telling. Een module krijgt alleen `st` mee. Daarom hangt `koppel` de boekhouding er onder een symbool aan: dat gaat niet mee in JSON, en een ongekoppelde partij faalt hard in plaats van buiten het grootboek om te boeken. Op de geldkaart draagt een gemigreerde gebeurtenis `gemigreerd`, en haar been is dan de `beweeg`-regel in plaats van de mutatie.

*Bevinding, niet gerepareerd (besluit van de eigenaar: de meter blijft zoals hij is).* `scripts/commerce.js` telt elke `beweeg({ … bedrag })` als een koopbare vorm, omdat hij een objectliteraal met een bedrag herkent. `koopbareVormen` stijgt daarom bij elke migratieronde zonder dat er iets verkoopbaars bijkomt: 557→564 in A2.4, →567 in A2.5, →568 in A2.6 en verder in latere rondes. Het register wordt per ronde opnieuw afgeleid. Het getal zegt hier dus iets over de meter en niets over commerce.

| Ronde | Categorie | Gebeurtenissen | M-001 / M-005 | Golden baseline |
|---|---|---|---|---|
| A2.3 | opening | G01 | 35→34 / 32→31 | ongewijzigd groen |
| A2.4 | overdracht | G06–G09, G11, G14, G15 | 34→20 / 31→17 | ongewijzigd groen |
| A2.5 | financiering | G16–G22 | 20→13 / 17→10 | ongewijzigd groen |
| A2.6 | verzekering | G23–G25 | 13→10 / 10→7 | ongewijzigd groen |
| A2.7 | activa | G02, G03, G05 | 10→7 / 7→4 | ongewijzigd groen |
| A2.8 | maandresultaat | G04, G10, G12, G13 | 7→3 / 4→0 (M-005 PARTIAL) | ongewijzigd groen |
| A2.9a | foundation | G26, G27 | World-scope 0 (de 3 van M-001 zijn de Academy) | ongewijzigd groen |
| A2.9b | regelwijziging | G28 (nieuw), G26 | ongewijzigd | v2 ongewijzigd groen; v3 eigen referentie |
| A2.10 | de deur dicht | alle 28 | M-005 PASS; M-001 World-scope PASS | v2 en v3 groen |

**A2.3** boekt het startkapitaal als overdracht van de inleg van de speler naar zijn kas. Een lopende partij van vóór het grootboek krijgt bij het koppelen een overname-opening voor wat er staat, zonder dat het saldo verandert.

**A2.4** boekt de overdrachten tussen spelers: afkoop (drie plekken), vooruitbetaling, boete, aandelenkoop en veilinggunning. Twee overdrachten horen er bewust niet bij. Bij G10 (contractbetaling) en G13 (resultaatdeling) zit het andere been in het maandresultaat (G12), dus die gaan mee met A2.8. Eén blocker is in deze ronde gerepareerd, omdat hij niet sluitend te boeken was: bij de gunning van een vestiging betaalde de winnaar al voordat vaststond dat de zaak nog bestond. Bij `mislukt` verdween de koopsom dan zonder ontvanger. Nu gaat er in dat geval niets over (`test/spelveiling.test.js`).

**A2.5** boekt de bank als tegenpartij: de lening, de aflossingen (extra, per termijn en na opeising), de rente op een lening en de rente op een negatief saldo. De uitwinning (G21) werd netto geboekt en staat nu als de twee delen die de kaart al noemde: de halve bouwsom van de aannemer naar de kas, en daaruit het deel voor de schuld naar de bank. Op de kas is dat hetzelfde bedrag.

**A2.6** boekt de verzekeraar (premie en uitkering) en het herstel na schade (naar de aannemer). In deze ronde kwam een tweede blocker boven, uit `test/spelmagnaat.test.js`: twee partijen met hetzelfde id deelden één journaal, en de tweede werd geweigerd. In productie kan dat ook gebeuren, want een potje wordt opgeruimd maar zijn journaal niet. Een partij krijgt daarom `world:{id}`, en alleen als daar al een journaal staat `world:{id}:2`, `:3` en zo verder. Dat is deterministisch, en voor een gewone partij verandert er niets (`test/magnaat-world-boekhouding.test.js`, toets 7).

**A2.7** boekt bouwen en uitbreiden als investering bij de aannemer, en sluiten als desinvestering (de halve bouwsom terug). Werving en afvloeiing (G04) staan op de kaart onder het maandresultaat en gaan daarom mee met A2.8.

**A2.8** boekt het maandresultaat van een vestiging als de acht gebeurtenissen die A2.1 er al van had gemaakt: verkoop van de huishoudens, lonen naar de huishoudens, en inkoop, vaste lasten, huur, marketing en onderhoud naar de stad. Daarna gaat het resultaat naar rato van de eigenaar naar de aandeelhouders. Werving en afvloeiing gaan naar de huishoudens. Eén ding vroeg een rekening die er nog niet was. Het contractdeel komt bij de leverancier IN de maand binnen, maar de afnemer betaalt pas NA de maand (`wikkelAf`), en daartussen lezen de rood-rente en de bank het saldo. Een directe overdracht zou dat moment verschuiven en de baseline breken. Daarom betaalt de afnemer op een **overlopende rekening per contract** (`world:{id}:contract:{c}:overlopend`), en daaruit is de leverancier betaald. Het is geen actor en geen tegenpartij. Toets 9 in `test/magnaat-world-geld.test.js` eist dat die rekening na elke stap op nul staat; met één cent verschil zakt ook de baseline.

**A2.9a** boekt de Foundation met de regel van vandaag, zodat de migratie apart bewezen is van de regelwijziging. De afdracht gaat van de stad **via RTG** naar de twee potten, en de projecten gaan uit de lokale pot naar de aannemer. RTG is daarbij een route en geen partij: zijn rekening (`world:{id}:rtg:foundation:route`) staat na elke afdracht op nul, en toets 9 eist dat.

**A2.9b** is de goedgekeurde regelwijziging uit besluit 3, als **regelversie 3**. De stad betaalt de afdracht over haar eigen omzet en elke speler over zijn eindverkoop, beide via RTG. De afdracht staat voortaan als regel "Afdracht RTFoundation" op het maandoverzicht van de speler. Een **lopende partij houdt haar versie**: een nieuwe partij krijgt 3, en een partij van vóór A2.1 wordt bij de omzetting naar centen versie 2. Dat maakt twee bewijzen mogelijk. `test/magnaat-world-geld.test.js` toets 2 draait de scenario's als partij op versie 2 en blijft exact gelijk aan de WORLD ECONOMIC GOLDEN BASELINE. Die is bewust niet opnieuw geschreven: opnieuw gedraaid verschilde alleen het commitveld. Toets 10 houdt versie 3 tegen een eigen referentie (`test/fixtures/magnaat-world-baseline-v3.json`). Toets 11 zet de twee versies vanuit dezelfde stand een maand naast elkaar. De pot groeit even hard, op hooguit een cent per deel per betaler na. De spelers betalen samen wat de stad niet meer betaalt. Elke speler betaalt wat zijn overzicht zegt. Op de geldkaart is dit **G28** (speler → Foundation-pot). Dat is de enige gebeurtenis die er in A2 bij kwam, en ze komt uit het besluit en niet uit de migratie.

**A2.10: de deur is dicht.** Alle 28 gebeurtenissen gaan door het grootboek, en nul is geen stand meer maar een grens: `DIRECT_WORLD_MONEY_MUTATION = 'FORBIDDEN'` (`scripts/lib/magnaatgeldkaart.js`). `test/magnaatgeldkaart.test.js` zakt bij de eerste directe geldmutatie in World, op een saldo of op de Foundation-pot, en bewijst met een nagebootste mutatie dat hij bijt. Daarnaast eist `test/magnaat-world-geld.test.js` toets 12 dat na elke stap, op beide regelversies, het saldo van elke speler exact zijn kas in het grootboek is en de pot exact haar twee rekeningen. Het saldo is dus een projectie en geen tweede waarheid. In de grondwet staat M-005 op PASS en de World-scope van M-001 ook. M-001 als geheel blijft VIOLATION om drie plekken in de Academy (`virtueelBudget`), en die liggen buiten A2. De financiële migratie is daarmee af. Hierna zijn er geen A-nummers meer, en het volgende is **V1 From Zero**.

Wat A2 bewust **niet** deed: het grootboek bewaart zijn journaal nog als één waarde per collectie (A3 in de oorspronkelijke fundering), en een partij kent nog geen herhaling uit het journaal (A5). Volgens de scopebevriezing komen die pas als een V-ronde erop vastloopt.

### V1 FROM ZERO: wat er staat (24 september 2026)

**De belofte:** wie niets van RTG of boekhouden weet, opent het, begint zonder uitleg, speelt een paar uur en denkt aan het eind: *ik begon letterlijk met bijna niks, en dit bedrijf heb ík opgebouwd.* V1 doet daarom één ding en geen tien: van persoon → arbeid → eerste kans → klant → opdracht → factuur → cashprobleem → onderneming. Personeel, leveranciers, voorraad en een levende markt horen bij V2 en later.

**Je begint op een maandag** met € 64,32, een baan van 24 uur per week als keukenmedewerker (dinsdag, woensdag en zaterdag; loon op vrijdag), € 41,99 aan vaste betalingen deze week, een telefoon, een eenvoudige laptop, 4u 20m vrij vandaag, en geen onderneming (`server/kern/magnaat-leven/`, regels in `regels.js`).

**Tijd is net zo schaars als geld.** Elke dag heeft vrije minuten naast je diensten. Die plan je in een agenda: aan je eigen project, aan leren, aan een opdracht, of aan de extra dienst die de keuken elke donderdag aanbiedt (€ 145 voor 7 uur). Een uur kan maar één keer op. Dat is opportunity cost, en niemand hoeft het woord te kennen om het te voelen. De agenda wordt uitgevoerd aan het eind van de dag.

**Een kans komt uit wat je doet, niet uit een knop.** Na zes uur aan je eigen project heeft iemand je werk gezien. Een tevreden klant beveelt je aan, en een ingeschreven onderneming wordt gevonden (`klanten.js`, `komt`). Na een half uur gesprek weet je wat de klant wil, hoeveel werk het is en wanneer hij het nodig heeft. Daarna onderhandel je over drie dingen en niet meer: de **prijs**, de **deadline** (meer dagen is minder tijdsdruk, maar een klant wacht niet eindeloos) en de **betaalstructuur** (hoeveel vooraf): *jij € 900, klant € 650, jij € 800 + 25% vooraf, akkoord.* Een klant die iets niet wil, zegt welk van de drie en waarom. Wat eruit komt is een afspraak met een bedrag, een voorschot, uren en een deadline. Voor klantwerk heb je betaalde software nodig, en die kost vanaf die dag € 49 per vier weken.

**Resultaat is geen bank, en dat staat in de boeken en niet alleen op het scherm.** Een voorschot is een schuld aan de klant tot je levert. Een factuur is omzet en een **vordering**, geen geld. Pas als de klant betaalt, wordt de vordering kas. Zo staat er midden in het spel: *op je rekening € 108,35 · nog te ontvangen € 600 · resultaat van je werk € 751.* Het boek (`boek.js`) kent daarvoor echte rekeningsoorten (kas, vordering, vooruit, omzet, kosten, schuld), en privé-uitgaven gaan naar een tegenpartij. Zo gaat het resultaat alleen over je werk.

**Dan het cashprobleem.** De eerste klant betaalt altijd te laat. De huur valt op dag 15. Wie geen extra dienst draaide, kan hem niet betalen: de betaling mislukt, er komen aanmaningskosten bij, en het loon van vrijdag lost het op. Je rekening kan niet rood staan. Wat je dan kunt doen, en elk heeft een prijs:
- extra werken: geld erbij, tijd voor je project eraf;
- een herinnering sturen na de vervaldag: de klant betaalt binnen drie dagen;
- korting bieden voor directe betaling: geld nu, maar minder, en de korting staat als kosten in je resultaat;
- een nieuwe opdracht aannemen: toekomstige omzet, maar meer tijdsdruk;
- een betalingsregeling waar de verplichting die toestaat: telefoon en verzekering een week later tegen € 7,50, of je abonnement een week stilzetten (en dan ligt je software stil). Voor de huur bestaat die regeling niet, en er is geen algemene knop "stel uit";
- financieren: lenen bij je familie, terug van je volgende twee lonen, of als onderneming een factuur laten voorfinancieren (90% nu, de rest is kosten).

**Het spel stelt vast dat je onderneemt.** V1 begint niet met "richt bedrijf op": je kunt economisch actief worden voordat je jezelf als ondernemer ziet. Na twee betaalde opdrachten zegt het spel dat je structureel voor klanten werkt, en vraagt het hoe je verder wilt. **Die regel is van Oudwijk en niet van een echt land.** Wanneer je je inschrijft, wat dat kost en of er btw op een factuur gaat, verschilt per jurisdictie. Daarom noemt elke tekst hem als regel van Oudwijk (`JURISDICTIE` in `regels.js`), staan de spelregels op het Wereld-scherm, en zakt een toets zodra een echte instelling of regeling als wet van deze wereld opduikt. Een nieuwe klant neem je vanaf dan aan als onderneming. Pas na de inschrijving verschijnt **Mijn bedrijf**, met resultaat en balans. Een tevreden klant komt na drie weken terug voor onderhoud, tegen het uurtarief dat je de eerste keer afsprak: wie zich toen goedkoop verkocht, merkt dat opnieuw. Brengt je bedrijf vier weken lang twee keer je loon binnen, en bestaat het al minstens vier weken, dan kun je je baan opzeggen. Dat is het einde van V1: *je begon met € 64,32 en een baan in de keuken, en dit bedrijf heb jij opgebouwd.*

**RTG-functies verschijnen pas als je ze nodig hebt**, met het moment en de reden: Geld, Agenda, Berichten, Offertes, Facturen, Betaalherinneringen, Budget, Zakelijk en Boekhouding. Geen level-up.

**De schermen** staan in de Magnaat-app:
- **Vandaag:** wat aandacht vraagt, je week in een agenda met diensten, loon en betalingen, wat er gebeurde, en je RTG;
- **Werk:** baan, diensten, eigen project en opdrachten;
- **Geld:** rekening, te ontvangen en resultaat naast elkaar, met wat eraan komt;
- **Netwerk:** elk gesprek met zijn biedingen;
- **Wereld** en **Mijn bedrijf**.

De Edge draagt de handeling die nu het meest zin heeft als hoofdactie. Elke handeling staat er met haar reden bij, en een weigering komt van de server, met de reden erbij.

**De klok rekent bij en tikt niet, zoals in World.** Een speldag duurt drie echte minuten, of korter als je hem zelf afsluit.

**Wat de toetsen vastleggen:** de hele keten staat in `test/magnaatleven.test.js`, van € 64,32 tot de onderneming, met de onderhandeling letterlijk zoals hierboven. Zes mutaties zijn nagetrokken en zakken alle zes (onder andere: een factuur als geld boeken, een klant die op tijd betaalt, een voorschot zonder grens, rood kunnen staan). Drie dingen die het bouwen blootlegde en die nu vastliggen:
- de id van een betaling komt uit een teller en nooit uit de lengte van de lijst, want dat id is de grootboeksleutel, en een sleutel die terugkomt boekt niets;
- werk dat vandaag niet kan (software niet betaald), wordt geweigerd met de reden, en niet aan het eind van de dag stil weggegooid;
- het beeld is een kopie, anders veranderde een aanroeper die `rondes.pop()` deed de echte onderhandeling.

### De speelronde: V1 is pas af als iemand hem gespeeld heeft

De vragen die er nu toe doen, beantwoordt geen invariant. Ze worden beantwoord door te spelen:

- Is werken vervelend genoeg dat je wilt ontsnappen, maar nuttig genoeg dat je het soms nodig hebt?
- Is vrije tijd echt schaars?
- Voelt die eerste klant waardevol?
- Doet een late betaling pijn?
- Voelt € 800 ontvangen als iets wat je zelf hebt opgebouwd?
- En de lat van V1: kan iemand die niets van RTG of boekhouden weet het openen, zonder uitleg beginnen, een paar uur spelen, en aan het eind denken dat hij dit bedrijf zelf heeft opgebouwd?

Om die ronde in een uur te kunnen spelen in plaats van in vier, zijn er drie hulpen, en geen van drieën verandert wat er in een dag gebeurt (`speelronde.js`):

- het **tempo**: *rustig* (3 minuten per dag), *vlot* (1 minuut) of *proef* (20 seconden);
- **doorspoelen naar het volgende moment**: de dagen lopen door tot er een kans, een vraag, geldnood of slecht nieuws is, en hooguit twee weken. Wat je plande gebeurt, en ongeplande vrije tijd is weg. Doorspoelen is dus tijd laten liggen, niet gratis tijd;
- **opnieuw beginnen**, met een bevestiging. Het oude leven blijft in het grootboek staan onder een eigen wereld, want een journaal groeit alleen.

Wat V1 bewust **niet** doet: btw (in Oudwijk betaalt een kleine onderneming die niet), belasting op de winst, bewust netwerken als eigen activiteit, personeel, leveranciers, voorraad, meer dan drie aanbodsoorten met zes klanten elk, en een koppeling met World.

### V2 ONDERNEMING: wat er staat (25 september 2026)

**De belofte:** V1 eindigt bij een onderneming die jou draagt. Vanaf dat moment is je eigen tijd de grens: meer klanten betekent meer uren, en die heb je niet. V2 geeft je vier manieren om daaraan te ontsnappen. Elk heeft een prijs die je voelt voordat hij iets oplevert. Alles hangt aan de inschrijving: zonder onderneming geen personeel en geen groothandel, met de reden erbij. De getallen staan in `regels-bedrijf.js`.

**Personeel en planning** (`team.js`, en `tijd.js` met `wie`):
- Je kiest uit drie mensen:
  - **Kim**, junior in dienst: maandag en woensdag, € 16 per uur. Hij werkt op 70% van jouw tempo, dus acht uur van hem is 5u 36m werk.
  - **Daan**, ervaren en in dienst: drie dagen, € 26 per uur.
  - **Ravi**, freelancer: € 40 per uur, alleen voor de uren die hij maakt.
- **In dienst** krijgt iemand elke vrijdag loon over zijn contractdagen, ook in een week waarin je hem niet inplant. Hij heeft een werkplek nodig (€ 150 per vier weken), en je software kost een licentie meer.
- **Een freelancer** stuurt elke vrijdag een factuur over de uren die hij echt maakte. Die factuur is kosten en een schuld, en moet binnen veertien dagen betaald zijn.
- Je plant je team in dezelfde agenda als jezelf, en ieder heeft zijn eigen uren. Een teamlid werkt aan opdrachten en nooit aan je eigen project of aan leren: dat blijft van jou.
- **Opzeggen:** iemand in dienst werkt en krijgt loon nog veertien dagen; een freelancer stopt na vandaag.
- **Loon dat niet betaald kan worden** wordt geen aanmaning. De medewerker legt het werk neer, en na een week gaat hij weg. Het loon blijft verschuldigd.

**Contracten** (`contract.js`):
- Een klant die je al eens betaalde, biedt je onderneming na tien dagen vast werk aan. Dat is twaalf uur per vier weken, tegen het uurtarief dat hij van je kent, drie termijnen lang.
- Je tekent of je bedankt, en het aanbod staat een week open. Onderhandelen deed je de eerste keer: de drie dimensies uit V1 blijven voor projecten.
- Elke termijn is een gewone opdracht met een deadline aan het eind van de vier weken: leveren, factureren, betaald worden.
- Wie een termijn te laat levert, krijgt geen verlenging; wie alles op tijd leverde, krijgt een verlengingsaanbod.
- Opzeggen kan altijd. De termijn die loopt, maak je af.
- Een klant met een contract komt niet ook nog los terug voor onderhoud.

**Leverancier, voorraad en verkoop** (`voorraad.js`):
- Bij elk aanbod hoort iets om te verkopen: een kassatablet met de site erop, een ingelijste print of een ingerichte bonnenscanner.
- **De eerste bestelling betaal je vooraf**, want een leverancier kent je nog niet. Daarna krijg je dertig dagen na levering. Wie een factuur laat openstaan, krijgt niets meer geleverd.
- **Voorraad is geld op de plank, en dat staat in de boeken.** Een vooruitbetaling is een tegoed bij de leverancier. Bij levering wordt het voorraad en een schuld (`crediteur`). Bij verkoop komt er geld en omzet bij, en gaat de inkoopwaarde als kosten van de voorraad af. Je resultaat is dus de marge en niet de omzet.
- **De vraag** volgt uit het aantal klanten dat je betaalde en uit je prijs. Twee keer zo duur verkoopt een kwart, en dezelfde keuzes geven dezelfde verkoop.
- Wat je niet op voorraad hebt, is een **gemiste verkoop**, en die telt. Wat nog nooit te koop lag, mist niemand.

**Kosten en cashflow** (`weergave-bedrijf.js`):
- Mijn bedrijf toont de kosten per soort (loon, freelancers, werkplekken, inkoopwaarde, software, korting, financiering, inschrijving), rechtstreeks uit het grootboek.
- De balans heeft er voorraad en schulden aan leveranciers bij.
- Geld heeft een **prognose voor vier weken**. Die rekent alleen met wat vaststaat:
  - betalingen die klaarstaan;
  - je loon en je boodschappen;
  - het loon en de werkplekken van je team;
  - facturen op hun vervaldag;
  - afgesproken voorschotten.
- **Wat er niet in staat, staat erbij**: nieuwe opdrachten, contracttermijnen en verkoop (die moet je nog verdienen), uren van een freelancer die je nog niet hebt ingepland, en een klant die te laat betaalt. Een prognose die dat verzwijgt, belooft geld dat er niet is.
- Ziet de prognose een tekort, dan staat dat bij wat aandacht vraagt, voordat de betaling mislukt.

**Wat de toetsen vastleggen:** `test/magnaatonderneming.test.js` (twaalf toetsen) en `test/magnaatonderneming.e2e.js`. De e2e-toets speelt via de route tot de inschrijving, en neemt daarna in de browser iemand aan en koopt in. Zes mutaties zijn nagetrokken en zakken alle zes:
- de prognose zonder teamloon;
- verkoop zonder inkoopwaarde;
- loon alleen over ingeplande dagen;
- een junior op vol tempo;
- een eerste bestelling zonder vooruitbetaling;
- onbetaald loon als gewone aanmaning.

Een leven van vóór V2 gaat door, met een leeg bedrijf erbij.

Wat V2 bewust **niet** doet: loonheffing en sociale lasten als aparte posten (in Oudwijk is het uurloon alles), verlof en ziekte, meer dan drie mensen, meer dan één product, voorraad die veroudert, een webwinkel als eigen kanaal, en concurrenten. Dat laatste hoort bij **V3 Levende markt**.

### V3 LEVENDE MARKT: wat er staat (25 september 2026)

**De belofte:** tot V2 was Oudwijk een decor. Klanten kwamen op vaste momenten, en wie iets verkocht, verkocht alleen. V3 zet er een markt omheen die op jou reageert, zonder dat het spel willekeurig wordt. Alles is **deterministisch**: het weer, de fouten van concurrenten en de klanten uit de markt volgen uit de wereld en de dag (`kalender.js`, `lot`). Hetzelfde leven met dezelfde keuzes geeft dus dezelfde markt, en een ander leven een andere. De getallen staan in `regels-markt.js`.

**Seizoen en weer** (`kalender.js`):
- Een maand duurt vier weken, en dag 1 valt begin maart.
- Het weer verschilt per dag en volgt het seizoen: in de zomer is het de helft van de dagen zonnig, in de winter hooguit een op de zes.
- Het weer stuurt hoeveel mensen de deur uit gaan en iets zien liggen: storm is 45%, zon is 115%.
- Het seizoen stuurt de vraag per product. Tablets verkopen bij het terrasseizoen, prints voor de feestdagen, en scanners bij de jaarafsluiting.
- Op Vandaag staat bovenaan de maand, het seizoen en het weer.

**Kopers en marktaandeel** (`markt.js`):
- Wat je verkoopt is geen formule meer, maar je **aandeel** in wat heel Oudwijk koopt.
- Drie soorten kopers kiezen elke dag tussen jou en drie concurrenten: wie op de prijs let (35%), wie op kwaliteit let (40%) en wie koopt wat hij tegenkomt (25%).
- Ze letten op prijs, op naam en op waar je zit.
- Je **reputatie** groeit met elke opdracht die op tijd betaald werd. Een te late levering telt dubbel tegen.

**Concurrenten** (drie per aanbod, elk met een eigen tarief, prijs, reputatie en betrouwbaarheid):
- **Ze reageren elke maandag.** Wie klanten aan jou verliest en duurder is, zakt in prijs, maar nooit onder zijn bodem. Wie ver boven jou zit terwijl jij beter verkoopt, gaat omhoog. Een prijsoorlog kost dus allebei marge.
- **Ze maken fouten.** In de weken dat een concurrent te laat levert, zoekt een van zijn klanten iemand anders.
- **Zo'n klant uit de markt** heeft een **offerte van een andere concurrent** naast zich liggen, en dat hoor je in het gesprek. Hij betaalt je hooguit die offerte plus 3% per goede klant, tot 15%. Onder de prijs van de concurrent zeg je dus ja tegen minder, en erboven heb je een naam nodig.
- Naast de fouten brengt ook het seizoen klanten. Wie zichtbaarder zit, wordt vaker gevonden.
- Hooguit één zo'n klant per week, en nooit als er al twee kansen openstaan.

**Locatie:**
- Je bedrijf kan thuis zitten (geen huur, nauwelijks zichtbaar), in Broedplaats Oost, in het Havenkwartier of in de Winkelstraat Centrum (€ 900 per vier weken, zichtbaarheid 220).
- Verhuizen kost een keer geld plus de eerste huur. Daarna komt de huur elke vier weken terug en staat hij in de prognose.
- Buiten thuis werkt je team in je eigen ruimte, en vervallen de losse werkplekken uit V2.
- Of een dure plek zich terugverdient, zie je op Wereld: daar staan je aandeel, dat van de concurrenten en wat elke plek kost.

**Wat de toetsen vastleggen:**
- `test/magnaatmarkt.test.js` heeft negen toetsen: kalender en weer, determinisme per leven, aandeel naar prijs, plek en naam, seizoen, reactie van concurrenten met bodem, de klant uit de markt met zijn offerte, verhuizen met huur en zonder werkplek, en dezelfde markt voor dezelfde keuzes.
- De e2e-toets van V2 verhuist er via de Edge bij, en kijkt of Wereld de markt toont.
- Acht mutaties zijn nagetrokken, en alle acht zakken: kopers die niet op prijs letten, reputatie zonder effect, concurrenten die niet reageren, een klant die boven zijn offerte betaalt, huur die niet terugkomt, een werkplek die blijft, weer zonder seizoen en vraag zonder seizoen. De weermutatie zakte pas nadat de toets een drempel kreeg: "meer zon in de zomer" haalde een willekeurige reeks ook weleens.
- De vraagtoets van V2 zegt nu dat twee keer zo duur **minder dan de helft** verkoopt, omdat de kopers naar een concurrent gaan. Dat is een nieuwe regel en geen versoepeling.

Wat V3 bewust **niet** doet:
- concurrenten die failliet gaan of erbij komen;
- concurrenten die om jouw vaste klanten of contracten vechten;
- weer dat je eigen dag verandert: de keuken en je boodschappen blijven gelijk;
- per-wijk verschillen in koperssoort.

Dat is werk voor **V4 Game-afwerking**, als spelen laat zien dat het ontbreekt.

### V4 GAME-AFWERKING: wat er staat (25 september 2026)

Gekozen: **afwerking zonder multiplayer**. Een gedeeld Oudwijk raakt het grootboek, de gelijktijdigheid en valsspelen, en hoort daarom na V5. V4 gaat over de speler die Magnaat opent en nergens van weet (`gids.js` en `regels.js`, MOEILIJKHEID).

- **Je eerste uur, zonder uitlegscherm.** De Edge zegt al wat nu zin heeft. Daarnaast staat een gids met de negen stappen van niets naar je eerste betaalde klant, elk met een regel waarom:
  - kies wat je maakt;
  - plan tijd;
  - sluit de dag af;
  - laat iemand je werk zien;
  - praat;
  - maak een afspraak;
  - lever op;
  - factureer;
  - word betaald.

  De gids wordt **afgeleid** uit wat je deed en niet bijgehouden, dus hij kan niet uit de pas lopen met het spel. Na de eerste betaling verdwijnt hij.
- **Drie moeilijkheden.**
  - *Licht*: € 250 om mee te beginnen, klanten betalen twee keer zo snel, de kamer kost 85%.
  - *Normaal*: zoals het bedoeld is.
  - *Zwaar*: € 15, klanten betalen anderhalf keer zo laat, de kamer kost 110%.

  De keten zelf verandert niet, alleen die drie getallen. Kiezen kan op dag 1 voordat je iets koos, want dan gaat er niets verloren. Daarna kan het alleen door opnieuw te beginnen, met bevestiging, en dan kies je de moeilijkheid erbij.
- **Mijlpalen en een slot.** De momenten die er later toe doen worden een keer vastgelegd, met de dag: je eerste klant, je eerste geld, je onderneming, je eerste medewerker, je eerste vaste klant, je eerste verkoop, je eerste bedrijfsruimte, en de dag dat je je baan opzegt. Samen zijn ze *Jouw verhaal* op Wereld. Wie van zijn bedrijf leeft, krijgt daar het slot dat V1 belooft: waarmee je begon, na hoeveel dagen, en wat je hebt (omzet, resultaat, klanten, team).
- **Terwijl je weg was.** Wie na twee dagen of meer terugkomt, ziet eerst wat er in die dagen gebeurde dat ertoe doet, in plaats van alleen de stand van nu. Na de eerste handeling verdwijnt het. Dit is ook het antwoord op *opslaan en hervatten*: de server bewaart elk leven al, en hervatten is dus vooral weten waar je was.
- **Toegankelijk en mobiel.** De nieuwste melding gaat naar een aria-live-regio, zodat een schermlezer hoort wat een ziende speler ziet verschijnen. Op Vandaag staan de laatste acht meldingen, de rest staat achter *Eerder*. De keuzelijsten passen op een telefoon: de browsertoets vond dat Wereld op 390 pixels 718 pixels breed werd door een lange keuzelijst, en meet sindsdien per scherm of er horizontaal gescrold kan worden.
- **Geluid staat uit tot je het aanzet**, en de keuze blijft alleen in je eigen browser. Er worden geen bestanden geladen: twee korte tonen uit de Web Audio API, omhoog bij iets goeds en omlaag bij geldnood. Geen muziek en geen herhaling: dit huis maakt geen verslavende patronen.

**Wat de toetsen vastleggen:**
- `test/magnaatafwerking.test.js` (zes toetsen) dekt de gids stap voor stap, de moeilijkheid (dag 1 via de Edge, daarna alleen opnieuw beginnen), betaaltermijnen van 5, 10 en 15 dagen per stand, mijlpalen die een keer vastgelegd worden, het slot, en *terwijl je weg was*.
- `test/magnaatafwerking.e2e.js` speelt het in een echte browser op 390 pixels.
- Acht mutaties zijn nagetrokken en zakken alle acht. Het vastleggen van een mijlpaal zakte pas na een eigen toets: in een gewone speelronde komt geen mijlpaal twee keer langs.

Wat V4 bewust **niet** doet: multiplayer (na V5), muziek, animaties die om aandacht vragen, en een tutorial die je moet doorklikken.

### V5 RELEASE HARDENING: wat er staat (25 september 2026)

**De belofte:** wat er na een handeling staat, klopt. Klopt het niet, dan merkt het spel dat, zegt het dat, en rekent het niet stil verder op een kapot boek (`bewaking.js`, `index.js`).

**Geldinvarianten na elke handeling:**
- het saldo is precies de rekening `kas` in het grootboek;
- je staat nooit rood;
- het grootboek klopt met zijn eigen journaal;
- elk saldo is een heel aantal centen;
- voorraad in de boeken is precies het aantal stuks tegen inkoopprijs;
- geen twee betalingen delen een sleutel;
- het team is nooit groter dan mag.

**Rollback en bevriezen, en die zijn met opzet verschillend:**
- Breekt een handeling af **voordat** er iets is geboekt, dan gaat het leven terug naar hoe het was, en de speler hoort dat er niets veranderd is.
- Breekt ze af **nadat** er is geboekt, of kloppen de invarianten niet meer, dan **bevriest** het leven, met de reden erbij. Het journaal groeit alleen en gaat niet terug, dus een stille rollback zou de projectie losmaken van het journaal.
- Een bevroren leven kun je bekijken en opnieuw beginnen, maar er gebeurt niets meer.

**Verbroken verbinding:**
- Elke handeling uit het scherm draagt een eigen sleutel (`verzoek`). Valt de verbinding weg, dan verstuurt het scherm dezelfde handeling met dezelfde sleutel nog een keer.
- De server voert een sleutel die hij al kent niet opnieuw uit. Wie op "Sluit de dag af" drukt terwijl de verbinding hapert, sluit dus maar één dag af.
- Een geweigerde handeling mag wel opnieuw, want er gebeurde niets.
- De browsertoets laat het lastigste geval zien: de server voerde de handeling uit en het antwoord ging verloren.

**Invoer:** een handeling zonder lichaam, met een lijst, een getal, of met een object als naam is een weigering en geen crash. De fuzzer vond er één die crashte (`null`) en één die de handeling liet mislukken (`{ actie: { toString: 1 } }`); het vangnet maakte daar nog een nette 500 van.

**Begrensd beeld:** van wat klaar is, krijgt het scherm alleen de laatste dertig contacten en facturen. Alles wat nog loopt, krijgt het altijd. Na twee jaar spelen groeide het beeld anders tot 173 kB per tik; nu blijft het rond de 50 kB. De spelregels lezen `st.deals` zelf en merken hier niets van.

**Oude saves:** `test/fixtures/magnaat-leven-v1.json` is een leven van vóór V2, met het journaal erbij. Het laadt, krijgt een leeg bedrijf, een markt en de moeilijkheid normaal, en speelt door met kloppende boeken.

**Wat de toetsen vastleggen:**
- `test/magnaathardening.test.js` (acht toetsen):
  - een fuzz-speler over 3.200 stappen, waarvan de helft als onderneming met kapitaal, met willekeurige handelingen en rommel als invoer en na elke stap de invarianten;
  - rommel als invoer;
  - een herhaald verzoek;
  - rollback voor een boeking en bevriezen na een boeking;
  - een invariant die breekt;
  - voorraad buiten de boeken om;
  - de oude save.
- `test/magnaatreis.test.js` laat een automatische speler (`test/lib-magnaatspeler.js`) het hele spel uitspelen op licht, normaal en zwaar, tot zijn ontslag bij de keuken. Na elke dag worden de boeken gecontroleerd, en de mijlpalen komen in de volgorde van het verhaal. Daarnaast speelt hij twee jaar door: gemiddeld 7 ms per speldag, 120 dagen bijrekenen in één verzoek in 28 ms, en een begrensd beeld.
- `test/magnaathardening.e2e.js` is de verloren-antwoord-proef.
- Negen mutaties zijn nagetrokken en zakken alle negen. De controle op voorraad in de boeken zakte pas nadat hij een eigen toets kreeg.

**Wat de reis over de balans vertelt, en dat is een vondst en geen bug:**
- De automatische speler wordt zelfstandig op dag 60 (licht) en dag 62 (normaal en zwaar). De moeilijkheid verschuift het begin, maar het einde nauwelijks: na een paar weken bepalen je klanten het verloop, en niet je startgeld.
- Twee maanden van keuken naar eigen bedrijf is voor een speler die zijn uren goed verkoopt ook kort.
- Of dat erg is, beslist een speelronde met mensen, niet deze toets.

Wat V5 bewust **niet** doet:
- **Gelijktijdigheid over meerdere processen.** Een handeling is synchroon binnen één proces. Twee servers op één leven zijn niet beproefd.
- **Een terugdraaibaar journaal.** Dat is een grens en geen gat.
- **Een eigen beveiligingslaag.** De route eist een ledensessie, zoals elke ledenroute.
- **Balansaanpassingen.** Die horen bij de speelronde.

### MAGNAAT WORLD 1.0: balans en afronding (25 september 2026)

**De vondst van V5 is opgelost.** De moeilijkheid bepaalt nu ook het einde, en niet alleen het begin. De automatische speler (`test/lib-magnaatspeler.js`) is de meetlat, en `test/magnaatbalans.test.js` houdt hem daaraan, voor alle drie de aanbiedingen:

| | Licht | Normaal | Zwaar |
|---|---|---|---|
| Je bedrijf bestaat minstens | 5 weken | 9 weken | 15 weken |
| en bracht in die tijd binnen | 1,5 keer je loon | 2 keer je loon | 2,5 keer je loon |
| en je hebt op de bank | 2 weken loon | 4 weken loon | 8 weken loon |
| De speler leeft van zijn bedrijf op dag | 67 | 97 | 139 |
| Huur open tot je kamer wordt opgezegd | nooit | 35 dagen | 21 dagen |

**Je bedrijf draagt je pas als het genoeg binnenbrengt en je een buffer hebt.** De buffer is de maand dat een klant laat betaalt. Wie alle omzet meteen uitgeeft, krijgt de melding "je kunt je baan opzeggen" niet, hoeveel er ook binnenkomt. De melding noemt de termijn, de factor en wat er op de bank staat.

**Op normaal en zwaar kun je verliezen.**
- Staat de huur van je kamer langer open dan je verhuurder accepteert, dan zegt hij je kamer op, en dit leven is **voorbij**.
- Een week ervoor schrijft hij je.
- Alleen de huur van je kamer telt: andere achterstanden zijn duur, maar je woont nog.
- Een leven dat voorbij is, staat stil. De Edge biedt niets meer aan, de klok loopt niet door en een handeling krijgt 409. Het verhaal vertelt hoe het afliep, en onder Wereld begin je opnieuw, ook op een andere moeilijkheid.
- Voorbij is iets anders dan **bevroren** (V5): voorbij is een spelafloop met kloppende boeken, bevroren is een beschermingsstand omdat de boeken niet meer kloppen.

**Wat verliezen is, en wat niet:**
- De toets speelt het slecht: na de inschrijving drie mensen aannemen en daarna niets meer doen. Het loon eet de rekening leeg. Op zwaar is het leven dan voorbij rond dag 90, op normaal rond dag 105, en op licht nooit.
- Wie alleen in de keuken werkt, verliest niet. Tweehonderd dagen niets doen kost je geen kamer. Stilstaan is geen straf; overmoed is dat wel.

**Wat Magnaat World 1.0 is:**
- één leven per lid, van een maandag met bijna niets en een baan in de keuken tot een eigen bedrijf (V1);
- met een team, contracten, voorraad, een prognose en een vestiging (V2);
- in een markt met seizoenen, weer, concurrenten die reageren, en wijken (V3);
- met een gids, drie moeilijkheden, mijlpalen, een slot en een einde (V4 en 1.0);
- en met boeken die na elke handeling worden gecontroleerd, verzoeken die niet dubbel worden uitgevoerd, en oude saves die blijven laden (V5).

Al het geld loopt door één grootboek.

Wat 1.0 bewust **niet** is:
- **Multiplayer.** Een gedeeld Oudwijk raakt de gelijktijdigheid, en die is in V5 alleen binnen één proces beproefd.
- **Een speelronde met mensen.** De balans is afgestemd op een automatische speler, die redelijk speelt maar niet slim. Of dag 97 op normaal goed *voelt*, zegt pas een mens. De getallen staan in één tabel in `regels.js` (MOEILIJKHEID) en zijn daar te verschuiven zonder de keten te raken.
- **Verliezen op licht.** Dat is de bedoeling van licht.
- **Faillissement van de onderneming los van de mens.** Het einde gaat over je kamer, niet over een rechtbank. Een faillissement vraagt een curator en een schuldeisersvolgorde die het spel niet heeft.

### NA 1.0: de speelronde met mensen (25 september 2026)

De balans van 1.0 is afgestemd op een automatische speler. Of dag 97 op normaal goed *voelt*, zegt alleen een mens. Daarom vraagt het spel het nu zelf (`oordeel.js`).

**Wanneer het spel het vraagt:**
- De vraag komt op drie momenten: als je je onderneming inschrijft, als je van je bedrijf kunt leven, en als een leven voorbij is.
- Je kiest te makkelijk, goed zo of te zwaar. Een regel tekst mag erbij, of je slaat de vraag over.
- De vraag staat tussen de handelingen en is nooit de hoofdactie. Een leven dat voorbij is, kan alleen nog deze vraag beantwoorden.
- Een antwoord sluit ook de eerdere momenten die nog openstonden. Wie op het einde zegt hoe het ging, krijgt daarna niet alsnog de vraag van de inschrijving.

**Anoniem, en dat staat in de vorm van wat er bewaard wordt:**
- Een oordeel draagt het niveau, het moment, de speldag op tientallen, de datum, het oordeel en eventueel de regel tekst. Verder niets: geen sessiesleutel, geen codenaam, geen wereld. Tot 22 december 2026 stond de exacte speldag erin en ook in het leven van de speler; daarmee waren die twee bij elkaar te zoeken.
- Dat een moment beantwoord is, weet alleen het eigen leven van de speler. Het kantoor kan een oordeel dus niet terugvoeren op een speler.
- Een regel tekst is hooguit 280 tekens, zonder stuurtekens. Het scherm vraagt er geen namen in te zetten.
- De lijst houdt hooguit 2000 oordelen; de oudste valt eraf.

**Wat het kantoor ziet:**
- Het Magnaat-kantoor (`/apps/magnaat-kantoor.html`, achter de boardroom-poort) heeft het blok "Hoe spelers de balans ervaren".
- Daarin staat een tabel per niveau en moment, plus de laatste twintig regels tekst. Die tekst wordt ge-escaped, want het is invoer van een speler.
- Het blok hangt aan de bestaande route `/api/office/magnaat/status`. Er is geen nieuwe route.
- Er komt geen cijfer per speler en geen ranglijst, want er is geen speler om te rangschikken.

**Wat met opzet niet gemeten wordt, en dat staat ook in het antwoord:**
- wie een oordeel gaf;
- hoe vaak een vraag werd overgeslagen.

**De toetsen:**
- `test/magnaatspeelronde.test.js` (7 toetsen). De toets die het anoniem-zijn vasthoudt, legt de sleutels van een opgeslagen oordeel vast en zoekt de sessiesleutel en de wereld in de opslag.
- `test/magnaatspeelronde.e2e.js`:
  - een kantoormens op naam ziet het blok leeg, en daarna met oordelen;
  - tekst met HTML wordt niet als HTML getekend;
  - een lid komt niet bij de route.

**Wat hiermee nog niet gebeurt:** de balans verschuiven. Dat is een besluit op grond van wat er binnenkomt, en de getallen staan klaar in de tabel MOEILIJKHEID van `regels.js`.

### NA 1.0: waar je begint (27 september 2026)

Niet iedereen begint in de keuken. Op dag 1 kies je, naast de moeilijkheid, ook waar je begint. Later kan dat alleen door opnieuw te beginnen, en dan kies je het onder Wereld. De tabel staat in `regels-start.js` (STARTPOSITIES).

| | De keuken | Student | Een kleine erfenis |
|---|---|---|---|
| Baan | 24 uur, Brasserie De Haven | 20 uur, Supermarkt De Linde | 16 uur, Bakkerij Van Dam |
| Kamer | gewone huur | studentenkamer (€ 420 per vier weken op normaal) | gewone huur |
| Op de bank bovenop het startgeld | niets | niets | € 8.000 van je tante |
| Eigen vaste last | geen | aflossing studieschuld, € 60 per vier weken, een week uit te stellen | geen |

**Wat een startpositie verschuift, en wat niet:**
- Een startpositie verschuift drie dingen: de baan, het geld op de bank en eventueel een eigen vaste last.
- De keten zelf verandert niet.
- De drempel om zelfstandig te worden rekent met het loon van *deze* baan. Wie minder verdient, hoeft minder te vervangen, maar heeft ook minder om op terug te vallen.
- De studieschuld is een echte terugkerende betaling door het grootboek, naar de tegenpartij `financier`.
- Het geld van de erfenis zit in de openingsboeking.
- Een oude save zonder startpositie is de keuken.

**Wat de automatische speler zegt:**
- Het einde ligt voor alle drie op dezelfde dag, rond 97 op normaal. Wat daar bindt, is hoe lang je bedrijf moet bestaan.
- Het verschil zit in het begin en in de fouten: slecht spel op zwaar is in de keuken en als student rond dag 92 voorbij, met een erfenis pas rond dag 120.
- Een eerste versie van de student (12 uur, gewone huur) verloor als hij *niets* deed. Daarmee brak de belofte van 1.0 dat niets doen geen verlies is. Daarom werkt de student nu 20 uur en heeft hij een studentenkamer. `test/magnaatstart.test.js` houdt die belofte per startpositie vast.

**De toetsen:**
- `test/magnaatstart.test.js` (8 toetsen).
- `test/magnaatstart.e2e.js`: op een telefoon kies je een erfenis op dag 1, en daarna begin je onder Wereld opnieuw als student.

### NA 1.0: groeien (27 september 2026)

Wie van zijn eigen bedrijf leeft, krijgt drie nieuwe deuren. Voor die dag zijn ze er niet, en een weigering zegt waarom. De module is `groei.js`, de getallen staan in `regels-groei.js`, en wat de markt ervan merkt staat in `bereik.js`.

| | Wat het kost | Wat het oplevert |
|---|---|---|
| **Krediet** bij de Oudwijkse Bank | 6% rente over het hele bedrag, terug in 6 termijnen van vier weken | geld nu: hooguit twee keer wat klanten de laatste acht weken betaalden, tussen € 1.000 en € 25.000 |
| **Filiaal** in een tweede wijk | inrichten plus huur per vier weken, en iemand van je team die er staat | de helft van de zichtbaarheid van die wijk erbij, en plek voor twee mensen meer |
| **Overname** van een concurrent | € 30 per promille van zijn marktaandeel, minstens € 6.000 | het bedrijf verdwijnt van de markt, een ervaren medewerker komt mee, en zijn vaste klanten zoeken voortaan jou |

**Hoe het in de boeken staat:**
- Een krediet is een schuld aan de `financier`. Een aflossing verlaagt die schuld; alleen de rente is een kostenpost. Zo zie je in je resultaat wat lenen je echt kost.
- De huur van een filiaal is huisvesting, net als de huur van je hoofdplek.
- Een overname is in Magnaat een kostenpost en geen bezit: je koopt klanten en een mens, geen spullen. Dat is een vereenvoudiging.

**Twee grenzen:**
- Er blijft altijd minstens één concurrent over. Een stad met één bedrijf is geen markt.
- Een overname brengt iemand mee. Met een vol team kan het dus niet, en de weigering wijst naar een filiaal.

**Wat de automatische speler zei, en wat daardoor veranderde:**
- De eerste versie maakte een overname slechter dan niets doen. Wie een concurrent kocht, kreeg *minder* klanten, want klanten uit de markt komen van de fouten van concurrenten, en een gekochte concurrent maakt geen fouten meer. Daarom komen zijn vaste klanten nu zelf naar jou.
- Daarna bleek de rem geen vraag maar capaciteit: een speler met een klein team laat 16 tot 28 opdrachten liggen, en meer klanten helpen dan niets. Daarom brengt een overname een mens mee en geeft een filiaal plek voor meer.
- Na 24 weken, bij een speler met twee mensen in dienst:
  - bij websites en foto verdient een overname zijn loon ruim terug, en de koopsom in een tot anderhalf jaar;
  - bij administratie niet, want daar is juist de vraag de rem;
  - een filiaal levert de automatische speler niets op, omdat hij niet handelt en het extra team niet vult.
- Groeien is dus een weddenschap en geen knop die altijd wint. Het basisspel verandert er niet door: alle toetsen van 1.0 en van de startposities blijven groen.

**De toetsen:**
- `test/magnaatgroei.test.js` (7 toetsen).
- `test/magnaatgroei.e2e.js`: op een telefoon toont Mijn bedrijf het blok Groeien, en een overname gaat naar de echte server, die hem met reden weigert.

### NA 1.0: samen in een Oudwijk (27 september 2026)

Twee tot vier spelers delen een stad. Ieder houdt zijn eigen leven en zijn eigen grootboek; wat ze delen is de markt. Dit is de keuze van de eigenaar uit drie vormen:
- **gekozen:** samen in één Oudwijk;
- **niet gekozen:** samen één bedrijf, en handel tussen spelers.

Het tempo is "de volgende dag als iedereen klaar is", en je komt binnen met een code uit je eigen kring. De module is `stad.js`, en de routes staan in `server/routes/magnaatstad.js`.

**Hoe het werkt:**
- **Een stad maken.** Wie een stad maakt, kiest de moeilijkheid en waar iedereen begint, en krijgt een code van zes tekens.
- **Meedoen.** Met die code doe je mee, maar alleen zolang de stad nog wacht. Er kunnen hooguit vier spelers in.
- **Beginnen.** Wie de stad maakte, zet hem in gang, vanaf twee spelers. Dan krijgt iedereen een nieuw leven met hetzelfde begin.
- **De dag.** De echte klok telt niet. Wie zijn dag afsluit, wacht op de rest, en de laatste die klaar is, zet de stad voor iedereen een dag verder. Iedereen krijgt daarvan een seintje; de schermen verversen zichzelf.
- **De markt.** De andere spelers nemen de plekken van verzonnen concurrenten in (`bereik.js`, de kring). Een speler:
  - verkoopt tegen zijn eigen prijs, en alleen als hij handelt;
  - zit waar zijn bedrijf zit;
  - heet bij klanten zoals zijn onderneming;
  - verliest een klant aan jou als hij die week echt te laat leverde.
- **Overnemen.** Een andere speler neem je niet over; met mensen concurreer je.
- **Vertrekken en het einde.**
  - Wie vertrekt, laat de rest niet wachten.
  - Na 112 dagen is de stad afgelopen.
  - Beginnen, versnellen en opnieuw beginnen kunnen in een stad niet.

**De grenzen:**
- Er gaat geen geld tussen spelers, dus het grootboek verandert niet.
- Een sessiesleutel verlaat `stad.js` nooit: een speler heet zijn codenaam, ook in het seintje.
- Er is geen ranglijst. Aan het eind staan de verhalen naast elkaar in de volgorde waarin spelers binnenkwamen, niet op winst.
- Een stad is een potje. 28 dagen na afloop verdwijnt hij, met de levens erin; het journaal blijft staan, want een journaal groeit alleen en kent geen leden. Daarom mag iedereen meespelen, ook onder de 18.

**Een vondst onderweg.** `stad/staat` stond eerst als "zelfde verzoek" in het idempotentieregister. Een speler die ververste nadat een ander de dag afsloot, kreeg dan vijf seconden lang het oude antwoord terug, en dat is in een gedeelde stad juist het moment waarop je ververst. De route verandert niets en heet daarom `leest`.

**Onder een slot (28 september 2026).** Met meer dan een serverproces kunnen twee spelers op precies hetzelfde moment als laatste hun dag afsluiten. Daarom loopt elke zet in een stad door één collectietransactie op `magnaatSteden` (`stad-slot.js`), net als bij de Teamkamers; in PostgreSQL is dat een echt databaseslot. Precies één proces beslist dat de laatste klaar is, en zet de stad dus één dag verder en niet twee.

Twee dingen horen erbij:
- **Een seintje gaat pas uit na de commit.** Wie het krijgt en ververst, vindt de nieuwe stand. Mislukt de commit, dan gaat er niets uit.
- **Een leven bewaart niet binnen het slot.** De transactie schrijft alleen de stad weg, en een gewone `save()` erbinnen opende in SQLite een transactie in de transactie. Dat vond de toets tegen een echte server meteen. Het leven onthoudt daarom tijdens het slot alleen dat er bewaard moet worden, en bewaart één keer erna.

**Wat het slot niet dekt.** De levens zelf (`magnaatLeven`) hebben, zoals in heel Van Nul sinds V5, geen eigen collectietransactie. Het slot maakt het besluit dat de dag verder gaat eenduidig, niet elke schrijfbeweging erna.

**De toetsen:**
- `test/magnaatstad.test.js` (9 toetsen): één tegen een echte server over alle zes routes, en één met een nagemaakte opslag die doet wat PostgreSQL doet. Daarin zijn twee spelers tegelijk als laatste klaar, en gaat de stad precies één dag verder. Een seintje gaat pas na de commit uit, en na een mislukte commit gaat er niets uit.
- `test/magnaatstad.e2e.js`: twee telefoons, een stad maken, meedoen met de code, en samen een dag verder via het seintje van de server.

---

## 8. De regels

<!-- grondwet:begin -- gegenereerd door npm run magnaat:grondwet -- --document; niet met de hand wijzigen -->

### De stand per regel

| Regel | Familie | Stand | Gedocumenteerd | Geimplementeerd | Afgedwongen | Getoetst |
|---|---|---|---|---|---|---|
| M-001 | Economische waarheid | **VIOLATION** | ja | ja | nee | nee |
| M-002 | Mens- en werkwaarheid | **ABSENT** | ja | nee | nee | nee |
| M-003 | Informatiewaarheid | **PARTIAL** | ja | ja | ja | ja |
| M-004 | Economische waarheid | **PASS** | ja | ja | ja | ja |
| M-005 | Economische waarheid | **PASS** | ja | ja | ja | ja |
| M-006 | Spelzuiverheid | **ABSENT** | ja | nee | nee | nee |
| M-007 | AI-grens | **ABSENT** | ja | nee | nee | nee |
| M-008 | Spelzuiverheid | **ABSENT** | ja | nee | nee | nee |
| M-009 | Privacy en veiligheid | **PARTIAL** | ja | ja | ja | nee |
| M-010 | Ondernemingswaarheid | **ABSENT** | ja | nee | nee | nee |
| M-011 | Ondernemingswaarheid | **PASS** | ja | ja | ja | ja |
| M-012 | Informatiewaarheid | **PARTIAL** | ja | ja | nee | nee |
| M-013 | Informatiewaarheid | **ABSENT** | ja | nee | nee | nee |
| M-014 | Wereldwaarheid | **PASS** | ja | ja | ja | ja |
| M-015 | Spelzuiverheid | **VIOLATION** | ja | ja | nee | nee |
| M-016 | Economische waarheid | **PASS** | ja | ja | ja | ja |
| M-017 | Simulatie-integriteit | **PARTIAL** | ja | ja | nee | nee |
| M-018 | Simulatie-integriteit | **PARTIAL** | ja | ja | nee | nee |
| M-019 | Simulatie-integriteit | **PARTIAL** | ja | ja | ja | ja |
| M-020 | Economische waarheid | **PASS** | ja | ja | ja | ja |
| M-601 | Simulatie-integriteit | **PASS** | ja | ja | ja | ja |

21 invarianten: 7 PASS, 6 PARTIAL, 6 ABSENT, 2 VIOLATION; 6 geteld schendende plekken.

### M-001: Economische waarheid

> Geld heeft altijd herkomst: elke verandering van een saldo is terug te voeren op een geboekte gebeurtenis.

Stand: **VIOLATION**

- **World**: PASS
  - Autoriteit: het grootboek; st.geld is sinds A2.10 de projectie van de kas
  - Handhaver: `server/kern/spellen/magnaat/boekhouding.js`, `function beweeg(st, { soort, van, naar, bedrag, omschrijving })`
  - Toets: `test/magnaat-world-geld.test.js`, "12. na elke stap is elk saldo exact zijn rekening in het grootboek"; `test/magnaatgeldkaart.test.js`, "A2.10: DIRECT_WORLD_MONEY_MUTATION = FORBIDDEN, en er is er geen enkele"
  - Schending: 0, een saldo dat rechtstreeks wordt gezet, verhoogd of verlaagd (st.geld[h] += ...), zonder journaalpost
- **Grootboek**: PASS
  - Autoriteit: server/kern/magnaat-grootboek/, het journaal
  - Handhaver: `server/kern/magnaat-grootboek/boeken.js`, `function boek(p, sleutel, soort, omschrijving, regels, labels = [])`
  - Toets: `test/magnaat-economie.test.js`, "de openingsbalans en iedere economische journaalpost zijn exact in balans"
- **Economische motor**: PASS
  - Autoriteit: het grootboek; de motor boekt alleen via zijn functies
  - Handhaver: `server/kern/magnaat-economische-motor/index.js`, `Object.assign(m, grootboek);`
  - Toets: `test/magnaat-grootboek.test.js`, "2. de motor boekt nergens buiten het grootboek om"
- **Oefenkantoor**: VIOLATION
  - Autoriteit: server/kern/magnaatwereld.js (spelerbudget)
  - Handhaver: NIEMAND
  - Toets: NIEMAND
  - Schending: 3, spelgeld dat als beloning wordt bijgeschreven buiten het grootboek van de motor om

**Migratie.** World: gebeurd in ronde A2.3 t/m A2.10, een saldo is de projectie van het journaal. Nog open: in het Oefenkantoor gaat de beloning via een journaalpost of verlaat hij het geldbegrip.

**Faalwijze.** Op de vraag "waar kwam deze 312 vandaan?" is geen antwoord; een fout in een spelregel maakt of vernietigt geld zonder spoor.

### M-002: Mens- en werkwaarheid

> Tijd kan niet dubbel worden besteed: een uur van een actor is op hetzelfde wereldmoment hooguit een keer ingezet.

Stand: **ABSENT**

- **World**: ABSENT
  - Autoriteit: geen: er is geen urenmodel
  - Handhaver: NIEMAND
  - Toets: NIEMAND
- **Economische motor**: ABSENT
  - Autoriteit: geen: er is geen urenmodel
  - Handhaver: NIEMAND
  - Toets: NIEMAND

**Migratie.** Een tijd- en capaciteitsboek in de kern (vertical slice V2); contractcapaciteit wordt bij het tekenen gereserveerd in plaats van achteraf naar rato verdeeld.

**Faalwijze.** Een speler levert aan drie klanten tegelijk met dezelfde uren; tekorten verschijnen pas bij afrekening, verdeeld over iedereen.

### M-003: Informatiewaarheid

> Geen actor bezit informatie die hij niet heeft verkregen: een beslissing gebruikt alleen wat die actor kan weten.

Stand: **PARTIAL**

- **World**: PARTIAL
  - Autoriteit: server/kern/spellen/magnaat/weergave.js
  - Handhaver: `server/kern/spellen/magnaat/weergave.js`, `geld: euroTonen(st.geld[mij] || 0),`; `server/kern/spellen/magnaat/weergave.js`, `return (st.contracten || []).filter(c => partij(c, h))`
  - Toets: `test/spelmagnaat.test.js`, "bij de economie zijn de boeken van een ander niet van jou"; `test/spelveiling.test.js`, "niemand ziet andermans bod, ook niet in de publieke of kijkerweergave"
  - Waarom hooguit PARTIAL: geldt voor wat SPELERS te zien krijgen; er zijn nog geen NPC-bedrijven, dus voor beslissende niet-spelers bestaat er geen informatiemodel

**Migratie.** Een informatiemotor: wat iedere actor weet is toestand, en een NPC beslist alleen daarop (M-3xx).

**Faalwijze.** Een tegenstander reageert op een prijs of kas die hij niet kan kennen; het spel voelt vals.

### M-004: Economische waarheid

> Voorraad kan niet negatief worden.

Stand: **PASS**

- **Economische motor**: PASS
  - Autoriteit: server/kern/magnaat-economische-motor/markt.js, de marktstap
  - Handhaver: `server/kern/magnaat-economische-motor/markt.js`, `Math.min(b.vraagVandaag, b.capaciteitVandaag, b.voorraad)`
  - Toets: `test/magnaat-economische-motor.test.js`, "5. 10.000+ gebeurtenissen: projectie klopt, journaal volledig, beslissen leest niet, herhaling gelijk"

**Migratie.** Een toets die verkopen tegen voorraad afzet (de bestaande toets draagt voorraad in zijn naam maar controleert alleen vraag en capaciteit); World krijgt voorraad pas met de kern.

**Faalwijze.** Er wordt verkocht wat er niet is; omzet zonder goederen.

### M-005: Economische waarheid

> Een transactie heeft minimaal twee economische zijden, en debet is gelijk aan credit.

Stand: **PASS**

- **World**: PASS
  - Autoriteit: het grootboek: elke beweging is een overdracht met een van- en een naarkant
  - Handhaver: `server/kern/spellen/magnaat/boekhouding.js`, `[regel(naar, 'debet'), regel(van, 'credit')]`
  - Toets: `test/magnaatgeldkaart.test.js`, "A2.10: DIRECT_WORLD_MONEY_MUTATION = FORBIDDEN, en er is er geen enkele"
  - Schending: 0, een saldo dat rechtstreeks wordt gezet, verhoogd of verlaagd (st.geld[h] += ...), zonder journaalpost
- **Grootboek**: PASS
  - Autoriteit: server/kern/magnaat-grootboek/, het journaal
  - Handhaver: `server/kern/magnaat-grootboek/boeken.js`, `throw new Error('Ongebalanceerde journaalpost geweigerd: '`
  - Toets: `test/magnaat-economie.test.js`, "de openingsbalans en iedere economische journaalpost zijn exact in balans"; `test/magnaat-grootboek.test.js`, "3. een consument zonder dagen of bedrijven kan boeken, bevestigen, herstellen en verifieren"
- **Economische motor**: PASS
  - Autoriteit: het grootboek; de motor boekt alleen via zijn functies
  - Handhaver: `server/kern/magnaat-economische-motor/index.js`, `Object.assign(m, grootboek);`
  - Toets: `test/magnaat-grootboek.test.js`, "2. de motor boekt nergens buiten het grootboek om"

**Migratie.** Geen voor World: sinds A2.10 boekt World elke beweging als overdracht. De geldpompmeter blijft ernaast staan tot de eigenschapstoetsen er zijn.

**Faalwijze.** Geld verschijnt of verdwijnt aan een kant; de totalen kloppen alleen nog binnen een ruismarge.

### M-006: Spelzuiverheid

> NPC-bedrijven en spelers vallen onder dezelfde economische kernregels.

Stand: **ABSENT**

- **World**: ABSENT
  - Autoriteit: geen: er zijn geen NPC-bedrijven
  - Handhaver: NIEMAND
  - Toets: NIEMAND
- **Economische motor**: ABSENT
  - Autoriteit: server/kern/magnaat-economische-motor/
  - Handhaver: NIEMAND
  - Toets: NIEMAND

**Migratie.** Een NPC is een actor in de kern met een eigen beslisser; de kern kent geen apart pad voor NPC's. Een toets zet een speler en een NPC in dezelfde situatie en eist dezelfde boekingen.

**Faalwijze.** NPC's krijgen stilletjes gratis krediet of voorraad; spelers verliezen van een tegenstander die niet echt concurreert.

### M-007: AI-grens

> AI mag economische toestand verklaren, nooit verzinnen.

Stand: **ABSENT**

- **World**: ABSENT
  - Autoriteit: de motor; er zit vandaag geen model in Magnaat
  - Handhaver: NIEMAND
  - Toets: NIEMAND
- **Oefenkantoor**: ABSENT
  - Autoriteit: de motor; uitleg is vaste tekst
  - Handhaver: NIEMAND
  - Toets: NIEMAND

**Migratie.** Zodra Rahul in Magnaat verschijnt: de AI krijgt alleen leestoegang op toestand (STATE -> UITLEG) en een toets eist dat geen AI-pad een boeking kan maken.

**Faalwijze.** "De AI besluit dat je 5 miljoen verdiend hebt."

### M-008: Spelzuiverheid

> Er bestaat geen verborgen score op een mens: elk cijfer over een speler is voor die speler zichtbaar met zijn opbouw.

Stand: **ABSENT**

- **World**: ABSENT
  - Autoriteit: server/kern/spellen/magnaat/weergave.js (kredietprofiel)
  - Handhaver: NIEMAND
  - Toets: NIEMAND
- **Oefenkantoor**: ABSENT
  - Autoriteit: server/kern/magnaatwereld.js (xp, reputatie)
  - Handhaver: NIEMAND
  - Toets: NIEMAND

**Migratie.** Een toets die elk veld over een speler in de staat afzet tegen wat die speler te zien krijgt.

**Faalwijze.** Een onzichtbaar getal bepaalt kansen, prijzen of tegenstanders.

### M-009: Privacy en veiligheid

> Geen woonadres is speelbaar bezit: alles met een woonfunctie valt uit de kaart.

Stand: **PARTIAL**

- **World**: PARTIAL
  - Autoriteit: scripts/kaart-import.js, de importeur van de kaart
  - Handhaver: `scripts/kaart-import.js`, `if (doelen.includes('woonfunctie')) return { weg: 'woonfunctie' };`
  - Toets: NIEMAND

**Migratie.** Een toets die een woonfunctie-object door de importeur haalt en eist dat het wegvalt.

**Faalwijze.** Iemands huis wordt een kavel in een spel.

### M-010: Ondernemingswaarheid

> Faillissement vernietigt geen geld zonder tegenpost; het is een proces en geen drempel.

Stand: **ABSENT**

- **World**: ABSENT
  - Autoriteit: geen: failliet gaan bestaat in World niet, een negatief saldo kost rente
  - Handhaver: NIEMAND
  - Toets: NIEMAND
- **Economische motor**: ABSENT
  - Autoriteit: geen: bij tekort volgt automatisch een noodlening (geldstromen.js)
  - Handhaver: NIEMAND
  - Toets: NIEMAND

**Migratie.** Een insolventieproces in de kern: liquiditeitsdruk, achterstand, herstructurering, afwikkeling -- elke stap geboekt, verliezen bij schuldeisers volgens de regels.

**Faalwijze.** Een bedrijf verdwijnt en neemt geld mee dat nergens meer staat, of het leeft eeuwig door op nooit aflopende noodleningen.

### M-011: Ondernemingswaarheid

> Een contractverplichting is tijdgebonden toestand: zij begint en eindigt op een wereldmoment.

Stand: **PASS**

- **World**: PASS
  - Autoriteit: server/kern/spellen/magnaat/handel-acties.js en maand-contracten.js
  - Handhaver: `server/kern/spellen/magnaat/handel-acties.js`, `c.eindMaand = st.maand + c.looptijd;`; `server/kern/spellen/magnaat/maand-contracten.js`, `if (st.maand + 1 >= c.eindMaand) c.status = 'afgelopen';`
  - Toets: `test/spelhandel.test.js`, "een contract kan niet langer lopen dan de campagne, en de rondes zijn eindig"; `test/spelhandel.test.js`, "de afkoopsom loopt nooit op tot meer dan de resterende looptijd"

**Migratie.** Contracten verhuizen mee naar de kern; hun begin en eind worden gebeurtenissen in het journaal.

**Faalwijze.** Een verplichting loopt eeuwig door of verdwijnt halverwege.

### M-012: Informatiewaarheid

> Een voorspelling is geen feit: een vooruitblik draagt een andere stand dan een uitkomst tot hij is gerealiseerd.

Stand: **PARTIAL**

- **Oefenkantoor**: PASS
  - Autoriteit: server/kern/magnaat-economenlab-training.js
  - Handhaver: `server/kern/magnaat-economenlab-training.js`, `status: 'wacht-op-realisatie'`
  - Toets: `test/magnaat-economenlab.test.js`, "de volgende dag ijkt de forecast en maakt de trainingsscore definitief"
- **World**: ABSENT
  - Autoriteit: geen: World kent nog geen vooruitblik
  - Handhaver: NIEMAND
  - Toets: NIEMAND

**Migratie.** Een vooruitblik in World wordt een eigen soort toestand naast het journaal, nooit een boeking.

**Faalwijze.** Een verwachting verschijnt als saldo; een speler plant op geld dat er niet is.

### M-013: Informatiewaarheid

> Correlatie is geen causaliteit: een uitleg noemt alleen oorzaken die de motor werkelijk heeft doorgerekend.

Stand: **ABSENT**

- **World**: ABSENT
  - Autoriteit: geen
  - Handhaver: NIEMAND
  - Toets: NIEMAND
- **Oefenkantoor**: ABSENT
  - Autoriteit: server/kern/magnaat-economenlab-rapport.js
  - Handhaver: NIEMAND
  - Toets: NIEMAND

**Migratie.** Elke uitleg verwijst naar gebeurtenis-id's uit de causale keten; een toets eist dat een genoemde oorzaak als gebeurtenis bestaat.

**Faalwijze.** De uitleg klinkt overtuigend en is verzonnen; een speler leert de verkeerde les.

### M-014: Wereldwaarheid

> Een speler die offline is, stopt de wereld niet.

Stand: **PASS**

- **World**: PASS
  - Autoriteit: server/kern/spellen/magnaat/economie.js, het bijrekenen op de klok
  - Handhaver: `server/kern/spellen/magnaat/economie.js`, `let stappen = Math.floor((nu - st.gerekendTot) / st.maandMs);`
  - Toets: `test/spelmagnaat.test.js`, "bijrekenen is deterministisch: tien maanden in een keer of tien los"

**Migratie.** Blijft; de klok verhuist mee naar de kern (Time Engine).

**Faalwijze.** Iedereen wacht op de traagste speler; een permanente wereld staat stil.

### M-015: Spelzuiverheid

> Spelbalans mag het grootboek nooit vervalsen: geen speler of spelregel maakt waarde uit het niets.

Stand: **VIOLATION**

- **World**: PARTIAL
  - Autoriteit: server/kern/spellen/magnaat/handel.js (prijsband) en scripts/magnaat-pomp.js
  - Handhaver: `server/kern/spellen/magnaat/handel.js`, `const PRIJSBAND = [0.4, 2.0];`; `scripts/magnaat-pomp.js`, `RUIS`
  - Toets: `test/spelhandel.test.js`, "geen enkel scenario van de geldpomp-keuring maakt waarde uit het niets"; `test/spelbank.test.js`, "geen van de zes financieringsroutes maakt waarde uit het niets"; `test/magnaat-rtgketen.test.js`, "2. geen enkel pompscenario maakt waarde uit het niets"
  - Waarom hooguit PARTIAL: de pompmeter kent alleen de scenario's die erin geschreven zijn, en vergelijkt totalen binnen een ruismarge; er is nog geen eigenschapstoets over willekeurige reeksen transacties
- **Oefenkantoor**: VIOLATION
  - Autoriteit: server/kern/magnaatwereld.js (spelerbudget)
  - Handhaver: NIEMAND
  - Toets: NIEMAND
  - Schending: 3, spelgeld dat als beloning wordt bijgeschreven buiten het grootboek van de motor om

**Migratie.** Eigenschapstoetsen over duizenden willekeurige transacties (debet = credit, geen onverklaarde creatie, geen dubbele gebeurtenis, herhaling geeft dezelfde eindstaat); de beloning in het Oefenkantoor gaat via het grootboek of verlaat het geldbegrip.

**Faalwijze.** Een volgorde van acties die de speler rijk maakt zonder dat iemand armer wordt.

### M-016: Economische waarheid

> Eigendom is exclusief: een bezit is op hetzelfde wereldmoment van hooguit een eigenaar en wordt niet tweemaal overgedragen.

Stand: **PASS**

- **World**: PASS
  - Autoriteit: server/kern/spellen/magnaat/veiling-acties.js en aandeel.js
  - Handhaver: `server/kern/spellen/magnaat/veiling-acties.js`, `return { status: 409, error: 'Dat kavel staat al in de veiling.' }`; `server/kern/spellen/magnaat/aandeel.js`, `const MAX_DEEL = 49;`
  - Toets: `test/spelveiling.test.js`, "een gewonnen kavel is van de winnaar, en van niemand anders"; `test/spelveiling.test.js`, "een kavel dat in de veiling staat is niet ondertussen te grijpen"; `test/spelaandeel.test.js`, "meer dan de helft van een zaak kun je niet weggeven"

**Migratie.** Eigendom wordt een register in de kern, met overdracht als geboekte gebeurtenis.

**Faalwijze.** Twee spelers bezitten hetzelfde kavel, of een aandeel wordt twee keer verkocht.

### M-017: Simulatie-integriteit

> Iedere economische mutatie heeft een gebeurtenisidentiteit: opnieuw verwerken levert geen tweede economisch resultaat op.

Stand: **PARTIAL**

- **Grootboek**: PASS
  - Autoriteit: server/kern/magnaat-grootboek/, de idempotentiesleutel in het journaal
  - Handhaver: `server/kern/magnaat-grootboek/boeken.js`, `if (!sleutel) throw new Error('Een economische boeking vereist een idempotentiesleutel.');`; `server/kern/magnaat-grootboek/opslag.js`, `throw new Error('Journaal weigert: sleutel '`
  - Toets: `test/magnaat-economie.test.js`, "een herhaald commando verwerkt nooit tweemaal dezelfde economische dag"; `test/magnaat-economische-motor.test.js`, "9. dezelfde wereld en dezelfde handelingen geven dezelfde gebeurtenissen, id voor id"
- **World**: ABSENT
  - Autoriteit: geen: een spelactie draagt geen gebeurtenis-id
  - Handhaver: NIEMAND
  - Toets: NIEMAND

**Migratie.** Elke spelactie wordt een gebeurtenis met een id; ook voorraad, belangen, contracten, loon en eigendom (niet alleen geld).

**Faalwijze.** Een dubbelklik of een herstart na een storing boekt dezelfde verkoop twee keer.

### M-018: Simulatie-integriteit

> Historie is alleen aanvullen: een economische gebeurtenis wordt nooit achteraf herschreven of weggegooid, een correctie is een nieuwe gebeurtenis.

Stand: **PARTIAL**

- **Grootboek**: PASS
  - Autoriteit: server/kern/magnaat-grootboek/opslag.js, het journaal in de eigen collectie magnaatJournaal
  - Handhaver: `server/kern/magnaat-grootboek/opslag.js`, `throw new Error('Journaal weigert: volgnummer '`; `server/kern/magnaat-grootboek/opslag.js`, `Object.freeze(g);`
  - Toets: `test/magnaat-economische-motor.test.js`, "3. het journaal vult alleen aan: geen gat, geen dubbel, geen inkorten, niets herschrijven"; `test/magnaat-economische-motor.test.js`, "5. 10.000+ gebeurtenissen: projectie klopt, journaal volledig, beslissen leest niet, herhaling gelijk"
  - Schending: 0, een journaal dat korter wordt: een afkapping, een ringbuffer of een weggehaalde gebeurtenis
- **World**: ABSENT
  - Autoriteit: geen: er is geen gebeurtenishistorie, alleen maandverslagen
  - Handhaver: NIEMAND
  - Toets: NIEMAND

**Migratie.** Het journaal krijgt opslag die groeit (of een afgesloten periode met een openingsbalans die het verleden samenvat en bewaart), nooit een afkapping.

**Faalwijze.** Een herhaling vanaf het begin kan niet meer: de eerste boekingen zijn weg.

### M-019: Simulatie-integriteit

> Wereldregels zijn versiegebonden: een wereld draagt wereld-id, seed, regelversie, motorversie, datasetversie en aanmaakmoment.

Stand: **PARTIAL**

- **World**: PARTIAL
  - Autoriteit: server/kern/spellen/magnaat/economie.js
  - Handhaver: `server/kern/spellen/magnaat/economie.js`, `seed: 'magnaat-'+potje.id`
  - Toets: `test/spelmagnaat.test.js`, "bijrekenen is deterministisch: tien maanden in een keer of tien los"
  - Waarom hooguit PARTIAL: de seed volgt uit het potje-id, maar er wordt geen regel-, motor- of datasetversie bij de wereld bewaard
- **Grootboek**: PARTIAL
  - Autoriteit: server/kern/magnaat-grootboek/, elke gebeurtenis
  - Handhaver: `server/kern/magnaat-grootboek/boeken.js`, `wereld: g.wereld, volgnummer: p.boekVolgorde, soort, oorzaak,`; `server/kern/magnaat-grootboek/boeken.js`, `regelVersie: g.versies.regel, motorVersie: g.versies.motor,`
  - Toets: `test/magnaat-economie.test.js`, "dezelfde beginsituatie en besluiten geven reproduceerbaar dezelfde economie"; `test/magnaat-economische-motor.test.js`, "9. dezelfde wereld en dezelfde handelingen geven dezelfde gebeurtenissen, id voor id"
  - Waarom hooguit PARTIAL: elke gebeurtenis draagt wereld-id, volgnummer, regel- en motorversie; er is nog geen seed, datasetversie of aanmaakmoment als wereldkop (ronde A4)

**Migratie.** Een wereldkop in de kern met alle zes velden, vastgelegd bij het aanmaken en nooit meer gewijzigd.

**Faalwijze.** Een onderzoeker kan een wereld niet opnieuw draaien, of draait hem op andere regels zonder het te weten.

### M-020: Economische waarheid

> Geld is een geheel aantal eurocenten: het grootboek rondt nooit af en weigert elk ander bedrag, en een economische gebeurtenis wordt een keer afgerond voordat er geboekt wordt, zodat beide kanten exact hetzelfde bedrag dragen.

Stand: **PASS**

- **Grootboek**: PASS
  - Autoriteit: server/kern/magnaat-grootboek/geld.js
  - Handhaver: `server/kern/magnaat-grootboek/geld.js`, `if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0) {`
  - Toets: `test/magnaat-grootboek.test.js`, "5. het grootboek accepteert alleen gehele, niet-negatieve eurocenten en rondt nooit af"
- **World**: PASS
  - Autoriteit: server/kern/spellen/magnaat/centen.js, de ene plek waar World een bedrag tot geld maakt
  - Handhaver: `server/kern/spellen/magnaat/centen.js`, `const uit = Math.round(Number(cent.toFixed(6)));`; `server/kern/spellen/magnaat/maand-contracten.js`, `betaling[c.id] = naarCenten(H.afwikkelen(c,`
  - Toets: `test/magnaat-world-geld.test.js`, "4. na elke stap is elk monetair veld een geheel aantal eurocenten"; `test/magnaat-world-geld.test.js`, "5. een contractbetaling draagt aan beide kanten exact hetzelfde bedrag"

**Migratie.** Geen voor World en het grootboek: sinds ronde A2.1 rekent World in hele eurocenten en wordt een gebeurtenis een keer afgerond. Sinds A2.10 boekt World ook al zijn geld via het grootboek.

**Faalwijze.** De betaler betaalt 10,01 en de ontvanger krijgt 10,00: een cent ontstaat of verdwijnt uit het niets.

### M-601: Simulatie-integriteit

> De economische motor kent geen consument en het grootboek kent geen domein: de afhankelijkheid loopt alleen van consument naar motor naar grootboek.

Stand: **PASS**

- **Economische motor**: PASS
  - Autoriteit: server/kern/magnaat-economische-motor/index.js: wat per wereld verschilt komt binnen via profiel en haken
  - Handhaver: `server/kern/magnaat-economische-motor/index.js`, `const m = { wereld, profiel, wereldState, opslag, save, haken,`; `server/kern/magnaat-economische-motor/index.js`, `keurProfiel(profiel);`
  - Toets: `test/magnaat-economische-motor.test.js`, "2. de motor kent het Oefenkantoor niet, en leunt er ook niet op"
  - Schending: 0, de motor noemt een consument (Oefenkantoor, Academy, missie, spelvorm) of laadt iets buiten zichzelf, het grootboek, zijn Rust-client, de opslagdeclaratie en de klok
- **Grootboek**: PASS
  - Autoriteit: server/kern/magnaat-grootboek/index.js: soorten, versies en periode komen van de consument
  - Handhaver: `server/kern/magnaat-grootboek/index.js`, `if (!soorten || typeof soorten !== 'object') throw new Error('Het grootboek vereist de lijst gebeurtenissoorten.');`
  - Toets: `test/magnaat-grootboek.test.js`, "1. het grootboek kent geen domein en laadt niets buiten zichzelf en de opslag"
  - Schending: 0, het grootboek noemt een domein (Oefenkantoor, markt, bedrijf, spel) of laadt iets buiten zichzelf en de opslagdeclaratie

**Migratie.** Geen: dit is de stand na ronde A1. Bij A2 komt World erbij als tweede consument, via de boekhoudkant van de motor en niet via het marktmodel van het Oefenkantoor.

**Faalwijze.** Een wijziging voor het Oefenkantoor verandert stil de economie van elke wereld die op de motor draait.

<!-- grondwet:eind -->

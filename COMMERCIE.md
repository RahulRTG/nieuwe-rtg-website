# COMMERCIE.md — de Commercial Core

*Besluit van de eigenaar, 20 augustus 2026, direct na de doorlichting die
PRIJZEN.md opleverde. Die doorlichting vond twaalf gaten en de conclusie was
niet "repareer ze een voor een" maar: **prijzen, contracten, voorwaarden,
boekingen en claims zijn nog niet één systeem.** Dit document beschrijft het
subsysteem dat ze één maakt. PRIJZEN.md blijft de prijslijst en de lijst gaten;
dit is de architectuur eronder.*

**Leesstatus, 13 november 2026:** het officiële interne abonnementsbesluit
`abonnementen-2026-11-13.1` staat in `PRIJZEN.md` §7: de actuele basisprijzen en
jaarbetaalkeuze in §7.3, de uitsluitend abonnementgedragen begroting in §7.7.
Na 30% maatschappelijke reservering moeten abonnementen alle begrote RTG-kosten
dragen, inclusief gratis gebruikers. Andere inkomsten staan op nul in de
basisbegroting; gerealiseerde netto extra opbrengsten zijn voor RTG, na hun
eigen kosten en verplichtingen. Het 20%-resultaatdoel is geen winstgarantie.
Dit vervangt de vorige prijsbasis en de eis dat gratis zichzelf moet financieren;
de werkelijke cohortmeting blijft gescheiden. Oudere bedragen, de historische
Lifestyle-bodem en uitvoeringsstanden hieronder zijn architectuur-/runtimehistorie,
geen actueel prijsbeleid. §8 van hetzelfde document werkt de
volledige dienstverlening uit als voorstel op deze bestaande Core, met
menselijke controle, fraudegrenzen en gerichte bronbevindingen. Geen tweede
catalogus, contractmotor of autorisatiebron toevoegen. Prijsbesluit en ontwerp
zijn nog geen runtime-migratie, gewijzigde partnerovereenkomst of releasebewijs.
Ook de publieke HTML en publicatietoetsen dragen nog de vorige beleidsprijzen;
de open publicatiestap staat in `PRIJZEN.md` §7.8. Geen verkoopvrijgave door dit besluit.
Het aanvullende besluit `PRIJZEN.md` §9 opent gratis zakelijke basis voor Salon,
productverkoop en eigen klantenbeheer, met 15% commissie voor die gratis
ondernemer, ook bij een betaald RTG-lid als koper. Betaalde ondernemers betalen
5% bij gratis leden en 0% bij betaalde leden binnen de afgesproken dekking.
Dat beperkt expliciet de eerdere nulcommissiebelofte. §9.3 is op 12 november
2026 definitief vastgesteld als intern commercieel beleid en legt de concrete
nettoverkoopgrondslag, uitsluitingen, btw-routes, Stripe/Connect-kostenverdeling
en correcties bij retour/annulering vast. RTG draagt verantwoordelijkheid voor
zijn eigen aangeboden en samengestelde reizen; zelfstandig bij andere bureaus
gekochte reizen vallen buiten die RTG-verkoop en afrekening. De partnermatrix
is geen commissie op RTG's eigen reissom. Een commerciële regel is nog geen
geaccepteerde partner-/providerovereenkomst of fiscale dossierbeoordeling.
De commissieversie, inwerkingtreding, bescherming van bestaande rechten en
controleerbare voorwaarden voor die commissie staan uitsluitend in die paragraaf;
de afzonderlijke abonnementsversie staat in §7.
De historische betaalde partnerpoort en universele nulcommissie hieronder zijn
daarmee niet het nieuwe beleid, maar blijven runtimebasis tot veilige migratie.
Geen inning vóór afspraken, routegrenzen en bewijs gereed zijn; bestaande
getekende rechten niet automatisch wijzigen.

## 0. De kern, in een zin

> Er is één commerciële bron van waarheid, en catalogusprijs, contractprijs en
> factuurbedrag zijn drie verschillende dingen.

Dat laatste onderscheid is vanaf nu heilig. De meeste gaten in PRIJZEN.md §4
komen uit het vervagen ervan: een lijstprijs die op een factuur belandde, een
bodem die als prijs werd gelezen, een percentage in een voorwaardendocument dat
niets met de code te maken had.

## 1. De zeven lagen

```
Commercial Core
├─ Product Catalog      wat er te koop is        kern/pasladder.js
├─ Pricing Engine       welk bedrag geldt        kern/pasprijs.js
├─ Contract Engine      wat is afgesproken       deels: aanmeldingen/besluit.js
├─ Usage & Bundles      wat is verbruikt         nog niet gebouwd
├─ Ledger / Settlement  wat is geboekt en betaald deels: pay, bank, betaalopdracht
├─ Tax Engine           welke btw geldt          verspreid — nog te centraliseren
└─ Commercial Claims    wat we publiek beweren   nog niet gebouwd
```

`pasladder.js` is de **Product Catalog** en nadrukkelijk niet de plek waar de
commerciële logica ophoudt. Elke laag hierboven mag de laag erboven lezen en
nooit andersom.

## 2. Vijf producten, drie prijsmechanismen

| Product | Catalogusprijs | Mechanisme |
|---|---|---|
| RTG Community | € 0 | free |
| RTG Pass | € 65 p/m | fixed |
| RTG Business Lite | € 150 p/m | fixed + usage |
| RTG Business | vanaf € 5.000 p/m | contract |
| RTG Lifestyle | vanaf € 20.000 p/m | contract |

Vijf producten, maar slechts drie mechanismen — dat is wat het simpel houdt.

**Fixed** — `catalogusprijs + verbruik = factuur`. RTG Pass is € 65 plus
eventuele extra AI. Business Lite is € 150 plus extra AI plus betaaldienst.

**Contract** — de bodem is een commerciële invariant, niet de factuurprijs:

```
minimumprijs → voorstel → onderhandelde prijs → getekende contractprijs → snapshot
```

Business minimaal € 5.000, Lifestyle minimaal € 20.000. Daarboven kan een klant
€ 7.500, € 18.000, € 27.500 of € 100.000 betalen; de bodem weigert alleen wat
eronder ligt.

**Free** — precies één product mag `prijs = 0` en `commercieel = false`. Dat is
technisch aantoonbaar: `pasladder.gratisTreden()` telt de treden op nul, en
`test/pasladder.test.js` toets 1 valt om zodra het er twee worden.

### De vijf prijsbegrippen

```
catalogusprijs   wat er op de prijslijst staat
minimumprijs     de bodem; weigert invoer, toont "vanaf", en is nooit een factuurbedrag
offerteprijs     wat is aangeboden
afgesproken prijs wat is getekend
factuurprijs     wat er in rekening wordt gebracht
```

Voor contractproducten geldt: **factuurprijs = afgesproken prijs.** Er wordt
voor een bestaand contract nooit opnieuw de actuele lijstprijs opgehaald.

## 3. Wat er inmiddels staat

| Onderdeel | Staat |
|---|---|
| Product Catalog met bodems | `kern/pasladder.js`, `test/pasladder.test.js` (9) |
| Bodem ≠ prijs | afgedwongen; toets 5, mutatie-geverifieerd |
| Eén gratis product | afgedwongen; toets 1 |
| Contractprijs bij het besluit | `kern/aanmeldingen/besluit.js`; accepteren weigert zonder bedrag |
| Partnervergoeding = 0 | `kern/commercie/vergoeding.js`, `test/commercie.test.js` (1–4) |
| Ledenvoordeel van de zaak zelf | `kern/ledenvoordeel.js`, `test/ledenvoordeel.test.js` |
| Betaaldienstvergoeding met statussen | `kern/commercie/fee.js`, `test/betaaldienstfee.test.js` (9) |
| Tarief publiek en live in de voorwaarden | `/api/betaaldiensttarief` |

### De partnervergoeding is nul — historische/runtimebasis

De nieuwe commissiematrix voor ondernemers staat in `PRIJZEN.md` §9.3.
De beschrijving hieronder is geen algemeen toekomstig nulcommissiebeleid.
De bestaande Core moet het nieuwe regime expliciet dragen; geen losstaande
commissieknop of tweede afrekening invoeren.

De generieke commissie is verdwenen. Wat RTG een partner in rekening kan
brengen, valt onder vier **benoemde** soorten, en geen ervan neemt een aandeel
in de omzet van de partner:

```
payment_service       het afhandelen van een betaling
marketplace_service   een boeking via het partnerkanaal (over de service, nooit over de netto reissom)
ticketing_service     verkoop en scan van tickets
implementation        eenmalig inrichten, migreren, koppelen
```

Een *payment service fee* is een prijs voor een verleende dienst; een *commissie*
is een aandeel in andermans omzet. Ze kunnen hetzelfde bedrag opleveren en zijn
commercieel het tegenovergestelde. Wie ze allebei "commissie" noemt, kan het
verschil nooit meer uitleggen. `test/commercie.test.js` toets 3 dwingt af dat
geen enkele soort over omzet gaat.

### Het ledenvoordeel is van de zaak

Besluit van de eigenaar, 29 december 2026 (`PRIJZEN.md` par. 4.4): elke zaak
kiest zelf of en hoeveel korting leden krijgen, en draagt die ook. Het voordeel
zit in de prijs waarmee een aankoop ontstaat (`kern/ledenvoordeel.js`), dus er is
geen verplichting van RTG meer en geen tweede bedrag om na te rekenen.

## 3b. Vier besluiten van 20 augustus 2026

Genomen nadat de ladder een gat opende dat er daarvoor niet was.

### De partnerpoort wordt Business Lite

`routes/member/partnerkanaal.js` eist voor een bedrijfscode een **Business
Pass** — en die is sinds de ladder vanaf € 5.000 per maand. Daarmee sloot de
poort precies de klant buiten die MARKT.md als ingang aanwijst: het restaurant
met acht man. De ladder had dat gat zelf gemaakt.

**Besluit:** een zaak wordt partner met **RTG Business Lite** (€ 150 p/m).
Business blijft voor grotere organisaties. Twee gevolgen die erbij horen:

- Business Lite moet gebouwd zijn vóór de poort verandert (§6). Tot dan blijft
  de eis staan zoals hij is; de poort verzetten naar een pas die niet bestaat,
  zou hem helemaal sluiten.
- De **€ 10.000 entree en € 500 contributie** uit de partnervoorwaarden moeten
  worden ingetrokken of herzien. Twee toegangsprijzen naast elkaar (€ 150 p/m
  én € 10.000 eenmalig) is onuitlegbaar, en een eenmalig bedrag van € 10.000
  sluit dezelfde kleine zaak weer buiten. Dit is PRIJZEN.md §4.6, dat daarmee
  van "niet gebouwd" naar "te herzien" gaat.

### Een prijswijziging raakt nooit een lopend contract

`price_lock_until` = einde van de minimumtermijn. Wat een lid tekende, betaalt
het lid. Consumentenrechtelijk het veiligst voor de RTG Pass (twaalf maanden) en
commercieel het duidelijkst.

Dit is nu nog **niet** afgedwongen: `test/pasprijs.test.js` toets 6 bewaakt zelfs
het tegenovergestelde — dat een boardroom-wijziging overal doorkomt, ook op de
factuur van een lid met een jaarcontract. Die toets bewaakt iets echts (de drie
uiteengelopen kopieën van de pasprijs) en mag pas veranderen als de Contract
Engine er is; dan wordt het "een wijziging komt door naar elk contract dat er nog
niet aan vastzit". Prijs: één prijswijziging leeft langer naast de oude, want
lopende contracten volgen pas bij verlenging.

### Het betaaldiensttarief blijft, en komt in de voorwaarden

€ 0,10 + 1% per transactie blijft. De partnervoorwaarden noemen **RTG nu
expliciet als betaaldienstverlener**, met het tarief, met de grondslag ("per
transactie, niet over uw omzet") en met de vaststelling dat afrekenen via RTG
Pay niet verplicht is. Artikel 1 is daarvoor herschreven: het beloofde "geen
transactiekosten" terwijl elke kassabetaling naar `rtg:betaaldienst` boekte.

Het bedrag staat **niet hard** in het document maar komt live uit
`/api/betaaldiensttarief` — de eerste stap van §9. Een bedrag in een juridisch
document dat los kan lopen van wat de code rekent, is precies hoe "0% commissie"
naast een commissieknop kon blijven bestaan.

### RTG Community

Zie §11.

### Kopen op rekening: de verkoper kiest per bedrijf (besluit van 30 december 2026)

Een medewerker kan een kamer of een bestelling op rekening van zijn bedrijf zetten
(`kern/aankoop/`). De verkoper levert dan eerst en wacht op zijn geld, dus hij kiest per
bedrijf of dat mag (`kern/aankoop/oprekening.js`). De medewerker vraagt het bij de eerste
aankoop; de verkoper zegt ja of nee bij Facturen en kan een ja intrekken. Een vraag verloopt
na veertien dagen, na een nee kan het na dertig dagen opnieuw. Een bedrijf dat voor dit
besluit al op rekening kocht, staat aan tot de verkoper anders kiest. Intrekken werkt
vooruit: wat al besteld is, gaat door. Zonder ja koopt de medewerker gewoon prive.

## 4. De volgorde, en waar hij staat

De eigenaar bepaalde de volgorde. Alle tien zijn gebouwd; wat er per punt níét
in zit, staat erbij.

| # | Onderwerp | Staat |
|---|---|---|
| 1 | Commissieconflict weg | af — `commercie/vergoeding.js` |
| 2 | Ledenkorting financieel echt | af — sinds 29 december 2026 van de zaak zelf, in de prijs verwerkt (`kern/ledenvoordeel.js`) |
| 3 | Betaaldienst met ledger en recovery | af — `commercie/fee.js`, inclusief herkansingsronde |
| 4 | Contract Engine + price snapshots | af — `commercie/contract.js` |
| 5 | Business Lite via capabilities | af — `commercie/capaciteiten.js`; de trede is uitgerold |
| 6 | AI Entitlement + bundels + cap | af — `commercie/tegoed.js` + `commercie/bundelprijs.js` + `/api/member/ai/*` |
| 7 | Tax Engine | af — `commercie/btw.js` |
| 8 | Social allocation settlement | af — `commercie/allocatie.js`; uitbetaling wacht op `RTF_IBAN` |
| 9 | Claims uit de kern | af — `commercie/claims.js` + `/api/claims` |
| 10 | Release-gate | af — `claims.poort()` + `/api/office/claims/poort` |

### 4c. De ronde: het werk dat wel gebouwd was en nooit werd gedaan

Vier lagen legden verplichtingen vast en geen ervan werd door iets opgepakt.
Dat is een eigen soort fout — geen ontbrekende functie maar een **functie zonder
beller** — en die is stiller dan een ontbrekende, want de code ziet er compleet
uit en de toetsen staan groen. Een `grep` op de aanroep buiten de eigen module
gaf voor drie van de vier een dikke nul.

`kern/commercie/ronde.js` draait elke vijf minuten (`RTG_COMMERCIE_RONDE_MS`) en
is ook met de hand te trekken via `/api/office/commercie/ronde`:

| Stap | Wat er gebeurt |
|---|---|
| `fees` | mislukte betaaldienstboekingen krijgen hun herkansing |
| `contracten` | een verbintenis die binnen 45 dagen afloopt wordt VERLENGBAAR, met melding |
| `tegoeden` | een AI-tegoed dat tegen zijn plafond loopt wordt één keer gemeld |
| `verrekening` | oud ledenvoordeel afsluiten zonder te boeken, prijsverschil naar het lid, sociale afdracht betaalbaar |

**Twee eigenschappen die de ronde bruikbaar maken.** Ze is *idempotent*: elke
stap zoekt werk aan de hand van een stand en niet van een tijdstip, dus twee keer
draaien betaalt niet twee keer. En ze *valt niet om op een deelstap*: elk
onderdeel zit in zijn eigen try, en wat er misging staat in de uitslag in plaats
van in een log dat niemand leest.

**Wat de ronde niet doet: besluiten nemen.** Ze zet een contract op VERLENGBAAR
maar verlengt hem niet; ze maakt een afdracht betaalbaar maar maakt hem niet
over; ze meldt dat een tegoed op raakt maar koopt niets bij.

### Wat er bewust NIET in zit

- **Een IBAN voor de RTFoundation.** Dat is geen code maar een bankrekening. De
  verdeling, het spoor en de betaalbaarstelling staan; zolang `RTF_IBAN` leeg is
  blijft een afdracht op GERESERVEERD, en de claim staat daarom op GEBOUWD.
- **Het bedrag van de AI-inkoopkosten.** De *som* staat er
  (`inkoopkosten → veiligheidsmarge → platformmarge → verkoopprijs`); wat de
  boardroom moet invullen is wat capaciteit werkelijk kost. Zonder die
  instelling is er geen bundelprijs en is een bundel **niet te koop** — credits
  weggeven omdat een som ontbreekt, is de duurste manier om een gat te
  verbergen.
- **De loonkant van Lifestyle** (PRIJZEN.md §4.12): een menselijke concierge is
  een salaris, en dat is geen som die code kan maken.

## 4b. Wat hierna komt

De eigenaar heeft de volgorde bepaald. 1 tot en met 10 zijn af.

1. ~~Commissieconflict definitief verwijderen~~ — **af**
2. ~~Ledenkorting financieel echt maken~~ — **af** (rekenkundig; de uitbetaalkant
   staat op `te_verrekenen` tot de betaal-naad hem oppakt)
3. ~~Betaaldienst met ledger en recovery~~ — **af**. `if (kb.error) kosten = 0`
   is weg; de vergoeding wordt vastgelegd vóór de boekpoging en blijft bij een
   mislukking verschuldigd (`kern/commercie/fee.js`,
   `test/betaaldienstfee.test.js`). De staten heten in dit huis GEINCASSEERD →
   OPENSTAAND → GEBOEKT / HERKANSING → AFGESTEMD, met de Engelse namen erbij.
   Nog **niet** gebouwd: de automatische herkansingsronde. Een HERKANSING blijft
   nu staan tot iemand kijkt — zichtbaar in `kostenOpen` op het
   partneroverzicht, maar niemand pakt hem op.
4. **Contract Engine met price snapshots.** Zie §5.
5. **Business Lite via capabilities**, niet via pas-id-checks. Zie §6.
6. **AI Entitlement**: bundels, auto-top-up, spend cap. Zie §7.
7. **Tax Engine centraliseren** — nu staat `* 1.21` hard op meerdere plekken.
8. **Foundation / social allocation settlement.** Zie §8.
9. **Publieke claims automatisch uit de Commercial Core.** Zie §9.
10. **Release-gate**: geen financiële claim zonder bewijs.

## 5. De contract lifecycle

Dit lost "maand 13" op de goede manier op. Niet: genereer twaalf termijnen.
Maar een contract met een staat:

```
DRAFT → OFFERED → ACCEPTED → ACTIVE → RENEWAL_DUE → RENEWED → TERMINATING → ENDED
```

Het contract draagt: `start_at`, `minimum_term`, `billing_frequency`,
`renewal_policy`, `notice_period`, `agreed_price`, `price_lock_until`,
`indexation_policy`, `tax_profile`, `service_level`.

De billing engine stelt elke periode één vraag: **is er vandaag een geldige
betalingsverplichting?** en genereert dán pas een termijn. Maand 13 bestaat
vanzelf zodra het contract verlengd is — en bestaat níét als het is opgezegd.

`price_lock_until` is meteen het antwoord op PRIJZEN.md §4.5: een prijswijziging
in de boardroom mag een lopend jaarcontract niet raken.

## 6. Business Lite via capabilities

`beschikbaar: false` blijft staan tot dit er is. Maar de 77 bestanden die een
pas-id noemen moeten Business Lite **niet** leren kennen — dat zou dezelfde
technische fout opnieuw maken. Dit is fout:

```js
if (pas === 'business-lite')
```

In plaats daarvan capabilities, en een productprofiel dat ze toekent:

```
can_use_workos
can_manage_staff
can_use_pos
can_use_ai
can_use_enterprise_governance
can_use_dedicated_support
can_use_lifestyle_service
```

```
Business Lite → WorkOS standard, standaard support, standaard AI-entitlement,
                RTG Pay, géén enterprise-SLA, géén dedicated implementation
Business      → WorkOS full, enterprise governance, integraties, SLA,
                contractfeatures, dedicated implementation
```

Bij een zesde abonnement hoeven er dan geen 77 bestanden open.

### Een zaak draagt een abonnement

De capabilities konden aanvankelijk niets afdwingen, en de reden bleek niet
luiheid maar een **ontbrekend gegeven**: een zaak droeg helemaal geen trede. De
partnerpoort kijkt naar de pas van de *aanvrager* op het moment van aanvragen, en
daarna wist niemand meer waar die zaak op zat. Zo is een productprofiel een
folder — het staat er, en niets houdt zich eraan.

`kern/commercie/zaakabonnement.js` legt die schakel. Bij goedkeuring van een
partneraanvraag wordt de trede vastgelegd; daarna beantwoordt
`mag(zaakCode, cap)` de vraag.

**Wat doet een zaak van vóór de ladder?** Er zijn er honderden. Ze weigeren zou
elke bestaande partner buitensluiten; ze stilzwijgend alles geven maakt de
handhaving zinloos. Dus vallen ze terug op `business`, met
`herkomst: 'voor-de-ladder'` erbij — dat is wat ze feitelijk hadden (ze zijn
toegelaten onder "een partnerplek vraagt een Business Pass"), en het is de
ruimste zakelijke trede, dus de terugval kan nooit iets afpakken. **Een migratie
die rechten intrekt, is een storing met een nette naam.**

En de terugval is **telbaar**: `zonderAbonnement()` en
`/api/office/commercie/zaakabonnementen` laten zien wie erop draait. Een terugval
die je niet kunt tellen, is een gat dat er over een jaar nog is en dat niemand
meer ziet — dezelfde reden dat `toewijzing: 'terugval'` in de kantoorregels als
dekkingsgat telt.

### Een correctie die het opschrijven waard is

In dit profiel stond eerst dat de Business Pass **De Rechterhand niet had** —
"Lifestyle is geen zwaardere Business". Dat was een bewering die hier is
opgeschreven zonder naar de bestaande code te kijken:
`routes/member/lifestyle.js` laat de Business Pass al sinds het begin meeërven
als hoger niveau. Ze afdwingen zou elke Business Pass-houder die suite hebben
afgenomen.

Het profiel hoort het product te **beschrijven**, niet te herontwerpen. De
asymmetrie die er wél is: de bedrijfsvoering (kassa, personeel, Werk OS) zit bij
de zakelijke treden en niet bij Lifestyle, want dat is een persoonlijke pas.

Wat er voor Business Lite bewezen moet zijn vóór `beschikbaar: true`: identity,
entitlement, onboarding, billing, permissions, governance-behandeling,
feature access, cancellation, renewal, invoices, upgrade path.

## 7. AI als verbruiksproduct — gebouwd

*`kern/commercie/tegoed.js`. De vier standen heten hier STOP, VRAAG_MIJ,
AUTO_AANVULLEN en CONTRACT; de bundels AI Extra S/M/L en AI Enterprise. Bereikbaar
via `/api/member/ai/tegoed`, `/api/member/ai/beleid` en `/api/member/ai/bundel`.
Er is met opzet **geen** endpoint dat verbruik boekt: dat gebeurt waar de AI wordt
aangeroepen, na `mag()`. Een los boek-endpoint zou een pad geven om verbruik vast
te leggen dat niemand heeft toegestaan.*

*De verkoopprijs van een bundel wordt GEREKEND en niet gekozen
(`kern/commercie/bundelprijs.js`): inkoopkosten → veiligheidsmarge (25%) →
platformmarge (40%) → afronden omhoog. De inkoopkosten zijn een
boardroom-instelling, want alleen daar is bekend wat capaciteit werkelijk kost;
staat er niets, dan is er geen prijs en is de bundel niet te koop. De
veiligheidsmarge is er om een reden die terugkomt: een klant koopt capaciteit en
geen model, dus RTG mag het model onder een verkochte bundel vervangen — en
draagt dan het verschil als het duurder wordt. De marge is precies die
verzekering.*

### Het ontwerp

Een eigen engine, geen pasfunctie:

```
AI Entitlement
├─ included allowance
├─ consumed / remaining
├─ soft limit / hard limit
├─ top-up policy
├─ auto top-up
└─ spend ceiling
```

Elk abonnement krijgt een policy; Business en Lifestyle contractueel. Bij het
plafond vier standen: `STOP`, `BUY_BUNDLE`, `AUTO_TOPUP`, `CONTRACT_OVERAGE`.

Bundels zijn zelf producten: AI-S, AI-M, AI-L, AI-XL. **Een klant koopt
capaciteit, geen model** — hij koopt bijvoorbeeld 25.000 RTG AI-credits, en de
onderliggende modellen mogen veranderen zonder dat er een contract opengaat.

Extern nooit tokens tonen. Niet *"nog 1.293.582 tokens"* maar *"AI-tegoed deze
maand: 72% gebruikt."*

De verkoopprijs van een bundel wordt gerekend en niet gekozen:
`inkoopkosten → veiligheidsmarge → platformmarge → verkoopprijs`.

Het budget hoort in de bestaande rechtenlaag, niet in een losse meter: per
afdeling een maximum, dure acties na toestemming, automatisch bijkopen tot € X
per maand. Voor Business dieper: organisatie → afdeling → team → gebruiker →
capability, zodat een CFO kan zien wáárom de AI € 1.847 kostte.

## 8. Social Allocation Policy

De 30% wordt losgemaakt van productnamen. Niet "Foundation Pass → Foundation
allocation", maar een economische regel:

```
eligible revenue
→ 30% social allocation
   ├─ 20% local impact
   └─ 10% RTFoundation
```

Elk bedrag draagt: `source`, `amount`, `allocation_rule_version`,
`local_destination`, `foundation_destination`, `reserved_at`, `payable_at`,
`settled_at`. Daarmee is achteraf van elke euro aan te tonen waar hij heen ging —
en dat is precies wat MARKT.md eist zodra de 30% in marketing staat.

`allocation_rule_version` is het veld dat het verschil maakt: verandert de regel
ooit, dan blijven oude bedragen leesbaar onder de regel die toen gold.

## 9. Claims mogen geen bedragen meer bevatten

Het probleem van PRIJZEN.md §4.1 ontstond doordat HTML, code en documenten
onafhankelijk over hetzelfde getal konden praten. Dus worden commerciële claims
machine-leesbaar:

```
claim.partner.commission     = ZERO
claim.business_lite.price    = FROM_150
claim.business.price         = FROM_5000
claim.lifestyle.price        = FROM_20000
claim.community.price        = FREE
```

Website en voorwaarden halen hun commerciële waarden uit dezelfde bron. En
daarna een release-test over de hele keten:

```
publieke claim → commerciële regel → contractgedrag → ledgergedrag → bewijs
```

Kan die keten niet worden bewezen, dan blokkeert de release. Daarmee wordt de
bewijslaag ook commercieel bruikbaar.

## 10. De drie assen

**Toegang** — € 0 → € 65 → € 150 → € 5.000+ → € 20.000+.

**Verbruik** — AI, betalingen, echte externe kosten.

**Verantwoordelijkheid** — zelfbediening → zakelijke software → enterprise
verantwoordelijkheid → menselijke ontzorging.

Daarmee is de ladder geen verzameling willekeurige bedragen meer:

- **€ 0** — maatschappelijke toegang
- **€ 65** — één persoon
- **€ 150** — gestandaardiseerde onderneming
- **€ 5.000+** — enterprise verantwoordelijkheid
- **€ 20.000+** — high-touch menselijke verantwoordelijkheid

## 11. Namen

`RTFoundation` is de stichting die maatschappelijke middelen ontvangt en
beheert. Het gratis product heet **RTG Community**. Twee semantisch totaal
verschillende objecten, twee namen — en die scheiding wordt niet meer opgegeven.
Het interne id van de trede blijft `gratis`: beschrijvend, en het staat in
opgeslagen ledenrijen.

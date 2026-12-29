# CURE 3.0 — Verified Continuous Software Evolution

Ontwikkelprogramma van de eigenaar, inclusief CURE 2.0, consolidatie en code
retirement. **In uitvoering; niet operationeel gekwalificeerd.** Ambities en
acceptatiecriteria zijn geen claims van bestaande capaciteiten.

## Onderzoeksbasis en grens

Basis: `64d5f345cf5815278ad502669db0e8c2b6a7d77b`, main op 28 december 2026.
De Git-inventaris omvat 13.305 gevolgde bestanden. Architectuurdocumenten en de
hieronder genoemde ontwikkelmechanismen zijn onderzocht. Dit is geen
inhoudelijke verificatie van elk bestand en geen volledige ecosysteemaudit.
De commitgeschiedenis is beschikbaar; historische blobs kunnen bij een
partial clone worden opgehaald. Experimenten gebruiken uitsluitend synthetische
gegevens, geen productiegegevens of geheimen.

Dertien open PR's zijn gevonden: #808, #810–#816, #818, #819, #821, #822,
#826. #808 wijzigt ook deltapoort en betrokken tests. #813 bevat breed
consolidatiewerk; de eerste duizend paden zijn bekeken, geen volledige
overlapvrijgave. Eigen branch: `codex/cure-negative-debt`. Geen merge,
deployment, sluiten van bron-PR's of overname van hun werk.

## Vier verantwoordelijkheden binnen bestaande technologie

| Verantwoordelijkheid | Bestaande grondslag |
|---|---|
| Intelligence | CODE, Code Architect, symbolen, aanroepgraaf, impactbereik, Git |
| Evolution | Git-worktrees, herhaalpakket, domeineigen broncode |
| Verification | Bewijsmachine, bewijslus, Evidence DAG, versheid, mutatieproeven |
| Governance | ZERO, LAT, CONSOLIDATIE, NORM, CI-beleidsgrens |

Geen tweede graaf, bewijsmachine, schuldregistratie, database, productieruntime,
agentframework of vier nieuwe systemen. VELOCITY is geen afhankelijkheid.

## Inventaris van de 22 vermogens

`Deels` betekent dat concrete bouwstenen bestaan, maar het volledige vermogen
niet is gekwalificeerd. Historische documentclaims zijn geen nieuwe metingen.

| # | Vermogen | Aangetroffen bron | Stand en ontbrekend werk |
|---|---|---|---|
| 1 | Architectural Intelligence | `scripts/lib/codearchitect.js`, `symbolen.js`, `aanroepgraaf.js`, `impactbereik.js` | Deels: statische relaties en kennisgaten; geen volledig semantisch architectuurbegrip |
| 2 | Causal Debt Analysis | `scripts/lib/tegenvoorbeeld.js`, `divergentie.js`, `herhaalpakket.js` | Deels: zoeken, krimpen en divergentie voor begrensde proefwerelden; algemene oorzaakclusters ontbreken |
| 3 | Counterfactual Architecture Laboratory | `scripts/herhaalpakket.js`, Git-worktrees | Deels: matrix is aan Pay gebonden; algemene gekwalificeerde kandidaatvergelijking ontbreekt |
| 4 | Debt Compiler | Eigen AST-parser, regressietests, patches | Ontbreekt als gekwalificeerde transformatiecyclus met voorwaarden, uitzonderingen, bewijsbinding en herstel |
| 5 | Software Immune System | BEWIJSLUS, regressie-, sabotage- en mutatietests | Deels: bekende gevallen; algemene deterministische immuniteitsstap ontbreekt |
| 6 | Architectural Entropy Control | `keuring.js`, `verstrengeling.js`, `deltapoort.js`, NORM | Deels: meetbare aspecten; geen volledige meting van onnodige complexiteit |
| 7 | Architectural Time Machine | Git, Proof Envelope-regressiehistorie, herhaalmatrix | Deels: aanwijzingen; geen algemeen causaal bisect-/besluitonderzoek |
| 8 | Proof-Carrying Remediation | `proof-envelope.js`, `evidence-dag.js`, `bewijsboek.js`, releasebewijs | Deels: bronbinding en bewijserfenis; geen algemeen complete achtvoudige reparatiekwalificatie |
| 9 | Intelligent Architecture Evolution | Impactgraaf, keuring, normhistorie | Deels: signalen; longitudinaal gekwalificeerde voorstellen ontbreken |
| 10 | Debt Portfolio Optimizer | ZERO-prioriteiten, NORM, BEWIJSSCHULD en producent | Deels: voorraad/prioriteit; causale afhankelijkheidsplanning en opbrengstonderzoek ontbreken |
| 11 | Adversarial Engineering | Tegenvoorbeeld, sabotage, mutatie, verraad, faal- en herstelproeven | Deels: vele bestaande proeven; dekking per reparatie vast te stellen |
| 12 | Recursive Self-Improvement | Meterijking, meetkeuring, CI-contract, brongebonden rapporten | Deels: instrumentproeven; geen bewezen langetermijneffectiviteit van CURE |
| 13 | Autonomous Architectural Consolidation | Keuring-dubbelingen, aanroepgraaf, domeingrenzen | Deels: gelijknamigheid is een signaal, geen semantische gelijkheid of consolidatierecht |
| 14 | Continuous Code Retirement | Keuring-ongebruikte modules, dynamische laaduitzonderingen, Git-diff | Deels: signalen; behoud van dynamiek, historie, compatibiliteit en herstel niet automatisch bewezen |
| 15 | Evolutionary Learning | Git, bron-eigen lessen in ZERO/BEWIJSLUS, regressietests | Deels: modelonafhankelijke kennis; kwalificatie/verval/hergebruik van reparatieregels ontbreken |
| 16 | Longitudinal Verification | `invoerspoor.js`, `versheid.js`, Evidence DAG | Deels: bronwijziging kan bewijs laten vervallen; geen langetermijnmeting van CURE-resultaten |
| 17 | Semantic Integrity | Domeingrenzen, mutatiecontracten, WETTEN, eigenaarschap | Deels: contracten bestaan; gelijkende syntax bewijst geen gelijke bedrijfsregel |
| 18 | Development Efficiency Optimizer | Envelope-budgetvelden, plan/testbatches, toetsduur, CI-tijdgrenzen | Deels: planning; geen complete gezamenlijke reken-, review- en CI-budgethandhaving |
| 19 | Behavioral Evolution Control | `semdiff.js`, `risico.js`, impactbereik, functionele contracten | Deels: classificatie is geen volledig onderscheid tussen bedoeld en onbedoeld gedrag |
| 20 | Engineering Immune Memory | Bron-eigen regressies en sabotagerecepten | Deels: uitbreidbare gevallen; algemene variantgeneralisatie en transformatieverval ontbreken |
| 21 | Independent Intelligence Verification | `ci-beleidsgrens.js`, onafhankelijke bronbinding, ijkingen | Deels: kandidaat kan vertrouwd beleid niet zelf vervangen; onafhankelijk beheerde onbekende CURE-examens ontbreken |
| 22 | Intelligent Restraint | UNKNOWN/fail-closed in bewijsplan en gates, bevoegdheidsgrenzen | Deels: onvoldoende bewijs kan blokkeren; algemene baten-/risicovergelijking met niet-wijzigen ontbreekt |

De twaalf schuldklassen blijven bij bestaande meters/posten: architectuur,
code, beveiliging, data, integratie, tests, bewijs, documentatie, migratie,
dependencies, operatie en AI-geïntroduceerde complexiteit. Ontbrekende meters
blijven onbekend. De vier ZERO-eigenschappen en hun normen blijven apart.

## Verplicht protocol en feitelijke handhaving

Vooraf: actuele bron, eigenaarschap, risico, impact, schuld, hergebruik en
vermoede oorzaken onderzoeken; werkruimte, basis en PR-overlap vastleggen.
Tijdens: bestaande technologie gebruiken, veilige relevante verbetering
uitvoeren, normen behouden en varianten beproeven. Achteraf afzonderlijk:

1. **Technical Debt Reduction:** aanwezige, verwijderde en resterende schuld;
   geen nieuwe schuld/overdracht; nieuw ontdekte oude schuld apart van regressie.
2. **Architectural Consolidation:** hergebruik, semantiek, domeingrenzen,
   alternatieven, onderhoud en voorkomen van onnodige architectuurgroei.
3. **Continuous Code Retirement:** vervangen code, dynamische aanroepen,
   historische data, beveiliging, compatibiliteit, audit en herstel.

`Niet relevant` en `niet veilig bewezen` zijn toegestane uitkomsten met
controleerbare bronnen en reden. Geen geforceerde ongerelateerde refactors,
centralisatie of saldering; een lagere regeltelling is geen bewijs.
Onbekend gedrag wordt niet stil als behouden geclassificeerd.

AGENTS.md verplicht het protocol; instructies alleen zijn geen technische
garantie. De bestaande deltapoort/ratels/CI bewaken hun gemeten eigenschappen.
De Proof Envelope en `codearchitect preflight` vereisen nu drie afzonderlijke,
brongebonden beoordelingen. Zonder invoer of bij ontbrekende beoordeling,
verouderde basis, afwijkende taak/scope of verkeerde Git-blob volgt geen groene
voorcontrole. De volledige kandidaat-CI verplicht nog niet voor iedere opdracht
een aangeleverde Envelope: die integratie en onafhankelijk beleidsbeheer blijven
open. Een geslaagde schemacontrole bewijst geen semantische juistheid.
CURE krijgt geen bevoegdheid om eigen normen, beoordeling of releasepoorten
te versoepelen. AI schrijft niet zijn eigen onafhankelijke examen.

### Brongebonden taakinspectie

Gebruik de bestaande opdracht `node scripts/codearchitect.js preflight` met
`--task=<id> --agent=<naam> --subject=<bestand> --allow=<bestanden>` en
`--cure-review=.release/cure-review.json`. Het reviewbestand is een tijdelijk
onderdeel van de Envelope, geen tweede schuldregister. Het blijft binnen de
repository en mag maximaal 256 KiB groot zijn. De Envelope bevat de invoer zodat
het oordeel later opnieuw kan worden berekend; een zelf ingevulde groene status
is niet doorslaggevend.

De Envelope gebruikt nu `rtg-proof-envelope-v2` en `contractVersion: 2`;
oude v1-envelopes zijn geen geldige taakvoorcontrole. De JSON-reviewinvoer bevat `version: 1`, `taskId`, `baseCommit` (volledige huidige
HEAD), `scope` (exact de toegestane bestanden), `sources` en `assessments`.
Elke bron is `{ "path": "repo-relatief-pad", "blob": "Git-blob-SHA" }`.
De blob komt uit `git rev-parse HEAD:<pad>`; alle bestaande scopebestanden
moeten onderzocht zijn. Extra bronnen voor afnemers, normen en tests mogen
worden toegevoegd. De controle leest de Git-boom en accepteert uitsluitend
reguliere bronbestanden; symlinks zijn geen vervangend bronbewijs.

`assessments` bevat afzonderlijk `debtReduction`, `consolidation` en `retirement`.
Elke beoordeling bevat `decision` (`planned`, `none` of `deferred`), `finding`,
`rationale`, `validationPlan` en een niet-lege lijst `sources` met verwijzingen
naar de gebonden bronnen. `planned` is een onderzoeks-/wijzigingsplan, geen
gekwalificeerde reparatie. `none` en `deferred` vereisen dezelfde bronbinding
en onderbouwing: terughoudendheid is geldig, een leeg vinkje niet.

De grens is maximaal 200 scopepaden en 200 bronnen per taakinspectie. Splits
breder werk in controleerbare taken; dit is een invoerbudget, geen inhoudelijke
kwaliteitsnorm. Ongecontroleerde of ontbrekende bronnen leveren geen groen op.
Een gewijzigde HEAD vereist een nieuwe inspectie. De bestaande voorwaarde van
een schone werkboom blijft gelden. Inhoudelijke waarheid van de beoordeling,
uitgevoerde reductie en gedragsbehoud vragen nog steeds hun bestaande tests,
bewijsmachine en onafhankelijke review. Deze controle verleent geen uitvoer-,
merge- of productierechten en sluit omzeiling buiten de CLI nog niet af.

### Kwalificatie van de taakvoorcontrole (28 december 2026)

De gecombineerde regressiereeks telt 130 geslaagde tests zonder skips, waarvan
25 voor Envelope, CLI en CURE-invoer. Drie geïsoleerde mutaties worden gevangen:
ontbrekende beoordelingen toestaan, blobvergelijking uitschakelen en een oude
basis accepteren. Deze proeven zijn door dezelfde ontwikkelaar toegevoegd en
zijn dus instrumenttests, geen onafhankelijk beheerd CURE-examen. Uitvoering:
Node 26.15.0 op macOS; de repository vraagt 26.15.1. Remote kwalificatie en
onafhankelijke beleidsgoedkeuring blijven vereist.

De drie beoordelingen voor deze wijziging: **schuldreductie** sluit de stille
ontbrekende inspectie in de bestaande preflight; **consolidatie** houdt het oordeel
in de bestaande Envelope en CLI, zonder tweede bewijsmachine; **retirement**
verwijdert geen productcode omdat deze taak geen vervangen productimplementatie
bevat. De invoerhelper is uitsluitend verantwoordelijk voor bronbinding en
beoordelingsvorm. Algemene semantische zekerheid, universele CI-verplichting en
veilig autonoom verwijderen worden hiermee niet geclaimd.

## Eerste probleemklasse: verlies van Git-bestandsidentiteit

Deltapoort splitste Git-presentatietekst op regels en tabs. Git quote bijzondere
namen; het lezen mislukte en werd als null overgeslagen: een werkelijk fout
bestand kreeg groen. Invoerspoor had een eigen parser die gewijzigde
bewijsinvoer niet herkende en actueel kon antwoorden. De fout zit in het
instrument, niet in de inline-stijlnorm. Betere detectie is geen afbouw van
productschuld en rechtvaardigt geen aanpassing van NORM.

De variantproef vond bovendien dat `.` in de padselectie geen nieuwe regel
omvat. Alleen NUL-verwerking was onvoldoende; dotAll bewaart nu de bestaande
JS-/HTML-scope ook bij zulke namen.

| Variant op dezelfde basis | Gevallen | Geslaagd | Gefaald | Besluit |
|---|---:|---:|---:|---|
| Niets wijzigen | 10 | 2 | 8 | Bekende meetfout blijft |
| Alleen core.quotePath=false | 10 | 4 | 6 | Afgewezen: slechts gedeeltelijk herstel |
| Gedeeld NUL-protocol en volledige padselectie | 10 | 10 | 0 | Kandidatenreparatie, geen onafhankelijke releasegoedkeuring |

Drie afzonderlijke worktrees, dezelfde basiscommit en tests, synthetische
Git-repositories, Node 26.15.0. Bron- en loghashes: lokaal
`.release/cure/laboratory-final/comparison.json`. Dit is herhaalbare lokale
bewijsvoering, geen onafhankelijk beheerd onbekend examen. `.nvmrc` vraagt
26.15.1; deze afwijkende patchversie is geen exacte CI-runtimekwalificatie.

De gezamenlijke Git-lezer woont in de bestaande eigenaar `scripts/lib/basis.js`.
Beide oude parsers zijn verwijderd. Deltapoort behoudt de oude basis bij
hernoemen; invoerspoor behoudt juist beide kanten als verwijderen/toevoegen.
Ongevolgde bestanden tellen lokaal mee. Git-fouten en onleesbare actuele
bestanden mogen niet meer groen verdwijnen. Geen nieuwe dependency,
runtime, database, graaf, norm of schuldregister.

Blijvende regressies staan in de bestaande suites `test/deltapoort.test.js` en
`test/invoerspoor.test.js`; zij vallen onder bestaande testontdekking en CI.
De deltapoort zelf staat al in ci.yml. De actuele regressieronde slaagt
105/105 zonder skips, annuleringen of todo's, in zes bestaande suites:
deltapoort, invoerspoor, invoerspoor-takken, invoerspoor-preload-takken,
normverval en agentinstructies. `scripts/check.js` slaagt voor de 79 regels;
de melding van 912 vervallen APPWERKT-bewijzen blijft zichtbaar. De AST-scan
slaagt over 6287 bestanden met nul fouten en twee waarschuwingen op
ongewijzigde bestanden (`scripts/menselijkeuitvoering.js` en
`server/kern/bureau/lus-wens.js`). Dit zijn geen volledige testsuite, remote CI
of releasekwalificatie. BEWIJS.md is met zijn eigen producent bijgewerkt;
zijn lexicale aantallen worden niet verward met uitgevoerde tests.

De eerste bredere ronde wees een te grote AGENTS.md af. Dat is hersteld met
een korte verwijzing naar het verplichte protocol in de bestaande ZERO-bron;
de startupnorm bleef 18.500 bytes. Ook onleesbare gevonden bestanden,
onvolledige/onopgeloste Git-records, ongeldige UTF-8 en een referentie die een
Git-optie probeert te worden, worden nu expliciet beproefd.

- **Schuldreductie:** twee aangetoonde stille meetfouten gerepareerd; normen
  intact. Overige Git-tekstlezers blijven onderzoekssignalen.
- **Consolidatie:** één Git-protocol bij de bestaande eigenaar; verschillende
  betekenissen van hernoemen blijven apart bewezen.
- **Retirement:** twee vervangen parsers en stille leesfallback weg. Geen
  productdata, migratiepad of runtimecontract verwijderd; aanroeper-API's blijven.

Niet-UTF-8-padbytes worden geweigerd, niet vertaald naar een andere identiteit.
Nog niet bewezen: ondersteuning van zulke paden, alle overige Git-lezers,
Windows-padgedrag, een automatische Debt Compiler, universele consolidatie,
onafhankelijk examen, volledige CI en productie-effectiviteit. Een revert
brengt ook de bekende meetfout terug; dat is geen veilige kwaliteitsclaim.
Deze read-only poorten doen geen productmutaties.

## Fasen en acceptatie

1. **Audit:** alle 22 vermogens tegen actuele bron, tests, meters en PR's
   kwalificeren. Bovenstaande inventaris is het begin; ecosysteembrede semantische
   dekking en actuele baselines blijven open.
2. **Negative Debt Engineering:** drie beoordelingen verbinden aan Proof
   Envelope, preflight en bestaande CI; ontbrekende/verouderde/gemanipuleerde
   onderbouwing blokkeren. Geen normversoepeling of cosmetisch verplichte refactor.
3. **Repair Laboratory:** eerste echte probleemklasse door de gehele cyclus:
   detectie, oorzaak, alternatieven, reparatie, onafhankelijke verificatie,
   generalisatie, handhaving en niet-wijzigen. De lokale Git-proef levert
   onderdelen; de volledige cyclus is nog niet gekwalificeerd.
4. **Debt Compiler en Immunity:** uitsluitend regels met toepassingsgebied,
   bevestigde oorzaak, voorwaarden, uitzonderingen, uitvoerbare transformatie,
   positieve/negatieve tests, brongebonden bewijs en herstel. Wijzigingen aan
   invoer of contracten laten kwalificatie vervallen.
5. **Gecontroleerde uitrol:** pas na gekwalificeerde eerste cyclus naar andere
   domeinen. Geld-/gegevenscorrectheid, beveiliging/privacy, onzichtbare fouten,
   ontbrekend bewijs, herstelbaarheid, afhankelijkheden, onderhoud, vereenvoudiging.
6. **Permanente evolutie:** onafhankelijke examens, longitudinale herkwalificatie,
   modelonafhankelijke lessen, budgetten en echte effectmetingen.

Bewijssoorten blijven apart: oorzaak, reparatie, gewenst gedrag, security,
gegevensintegriteit, mutatiegevoeligheid, herstel en immuniteit. Niet-toepasselijkheid
vraagt een brongebonden reden. Iedere afgeronde cyclus levert bewezen verbetering
of gekwalificeerde kennis, nooit alleen activiteit. Niet-wijzigen is een volwaardige
uitkomst als baten, risico of bewijs de wijziging niet rechtvaardigen.

Meet op betrouwbare baselines: inspectiedekking, schuld per klasse, herhaling,
afhankelijkheden, versnippering, menselijke reviewlast, CI-kosten, hergebruik,
gekwalificeerde immuniteit en reparatiebetrouwbaarheid. 100% inspectie en nul
onbewezen automatische reparaties zijn eisen, geen huidige metingen. Geen
numerieke aanvullende doelen zonder meetbetrouwbaarheid, geen absolute nulclaim.

Voltooiing vraagt alle oorspronkelijke criteria plus drie beoordelingen,
veilige consolidatie/retirement, bewijsverval, semantisch behoud, budgethandhaving,
onafhankelijk examen en langetermijneffectiviteit. Een plan, lokale proef of
groene deelsuite vervangt die kwalificatie niet.

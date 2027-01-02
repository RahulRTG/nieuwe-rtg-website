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
| 2 | Causal Debt Analysis | `scripts/lib/tegenvoorbeeld.js`, `divergentie.js`, `herhaalpakket.js` | Deels: zoeken, krimpen en divergentie voor begrensde proefwerelden; gedeelde veranderpatronen en gecontroleerde vier-variantenproeven ondersteunen begrensd hypotheseonderzoek; algemene oorzaakbevestiging ontbreekt |
| 3 | Counterfactual Architecture Laboratory | `scripts/herhaalpakket.js`, Git-worktrees | Deels: algemene vergelijking met gepind instrument, tweevoudige stabiliteitsmeting en terughoudendheid toegevoegd; ecosysteembrede en onafhankelijke kwalificatie blijven open |
| 4 | Debt Compiler | Eigen AST-parser, regressietests, patches | Deels: exacte Git-transformaties met bronvoorwaarden, herbeproeving en optioneel opnieuw uitgevoerd, brongebonden oorzaakonderzoek; AST-generalisatie en onafhankelijke regelkwalificatie ontbreken |
| 5 | Software Immune System | BEWIJSLUS, regressie-, sabotage- en mutatietests | Deels: bekende gevallen; algemene deterministische immuniteitsstap ontbreekt |
| 6 | Architectural Entropy Control | `keuring.js`, `verstrengeling.js`, `deltapoort.js`, NORM | Deels: meetbare aspecten; geen volledige meting van onnodige complexiteit |
| 7 | Architectural Time Machine | Git, Proof Envelope-regressiehistorie, herhaalmatrix | Deels: begrensde lineaire of expliciete alle-ouders-historie met opnieuw gemeten garantie- en maatovergangen en herstelpaden per ouderkant; algemeen causaal besluitonderzoek blijft open |
| 8 | Proof-Carrying Remediation | `proof-envelope.js`, `evidence-dag.js`, `bewijsboek.js`, releasebewijs | Deels: bronbinding en bewijserfenis; geen algemeen complete achtvoudige reparatiekwalificatie |
| 9 | Intelligent Architecture Evolution | Impactgraaf, keuring, normhistorie | Deels: signalen; longitudinaal gekwalificeerde voorstellen ontbreken |
| 10 | Debt Portfolio Optimizer | ZERO-prioriteiten, NORM, BEWIJSSCHULD en producent | Deels: brongebonden voorstelplanning over bestaande posten, prioriteiten en verklaarde afhankelijkheden; causale bevestiging en opbrengstonderzoek ontbreken |
| 11 | Adversarial Engineering | Tegenvoorbeeld, sabotage, mutatie, verraad, faal- en herstelproeven | Deels: vele bestaande proeven; dekking per reparatie vast te stellen |
| 12 | Recursive Self-Improvement | Meterijking, meetkeuring, CI-contract, brongebonden rapporten | Deels: instrumentproeven, harde AST-afwijzing bij defecte controleregels en weigering van gewijzigde geladen meetbronnen; geen bewezen langetermijneffectiviteit van CURE |
| 13 | Autonomous Architectural Consolidation | Keuring-dubbelingen, aanroepgraaf, domeingrenzen | Deels: gelijknamigheid is een signaal, geen semantische gelijkheid of consolidatierecht |
| 14 | Continuous Code Retirement | Keuring-ongebruikte modules, dynamische laaduitzonderingen, Git-diff | Deels: signalen plus verplichte vijfvoudige behoudsproef bij bestandsverwijdering via reparatierecepten; inhoudelijke dekking en algemene veilige verwijdering blijven open |
| 15 | Evolutionary Learning | Git, bron-eigen lessen in ZERO/BEWIJSLUS, regressietests | Deels: exacte recepten en brongebonden herstelverloop en vertakte herstelpaden per garantie zijn modelonafhankelijk herbruikbaar; algemene effectiviteitslessen en onafhankelijke regelkwalificatie ontbreken |
| 16 | Longitudinal Verification | `invoerspoor.js`, `versheid.js`, Evidence DAG | Deels: bronverval en uitvoerbare herkwalificatie tegenover een eerder goede commit, met afzonderlijk behoud en terugkeer langs mergeouders; langdurige effectiviteitsmetingen blijven open |
| 17 | Semantic Integrity | Domeingrenzen, mutatiecontracten, WETTEN, eigenaarschap | Deels: persoonsproef weigert twee kortere maar semantisch onjuiste samenvoegingen; geen algemene semantische gelijkwaardigheid |
| 18 | Development Efficiency Optimizer | Envelope-budgetvelden, plan/testbatches, toetsduur, CI-tijdgrenzen | Deels: planning, monotoon gemeten recept- en proefverbruik en een optioneel totaalbudget voor lokale voorbereiding; geen complete gezamenlijke reken-, review- en CI-budgethandhaving |
| 19 | Behavioral Evolution Control | `semdiff.js`, `risico.js`, impactbereik, functionele contracten | Deels: classificatie is geen volledig onderscheid tussen bedoeld en onbedoeld gedrag |
| 20 | Engineering Immune Memory | Bron-eigen regressies en sabotagerecepten | Deels: acht padgevallen bewaakt, zeven syntactische Git-padvarianten als onderzoekssignaal in de bestaande AST-scan en bronvoorwaarden voor exacte recepten; algemene variantgeneralisatie ontbreekt |
| 21 | Independent Intelligence Verification | `ci-beleidsgrens.js`, onafhankelijke bronbinding, ijkingen | Deels: kandidaat kan vertrouwd beleid niet zelf vervangen; onafhankelijk beheerde onbekende CURE-examens ontbreken |
| 22 | Intelligent Restraint | UNKNOWN/fail-closed in bewijsplan en gates, bevoegdheidsgrenzen | Deels: vergelijking met niet-wijzigen, afzonderlijke garanties en maten; brede semantische baten-/risicoafweging niet gekwalificeerd |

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
voorcontrole. De bestaande kandidaatvoorbereiding vereist daarnaast een gecommitteerde
kandidaat-Envelope met alle gewijzigde paden en drie eindbeoordelingen per taak.
Dezelfde stap draait in GitHub CI. Onafhankelijke beleidsgoedkeuring en de
inhoudelijke kwalificatie blijven afzonderlijke voorwaarden. Een geslaagde
schemacontrole bewijst geen semantische juistheid.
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
merge- of productierechten en verleent ook bij een groene kandidaatcontrole geen onafhankelijke goedkeuring.

### Verplichte kandidaatinspectie in de bestaande CI

`scripts/codearchitect.js verify-candidate` is de eerste verplichte stap van
`pr:ready:voorbereiding`. De bestaande `Bewijs-preflight` voert precies die
voorbereiding uit. De uitvoer is onderdeel van hetzelfde voorbereidingsrapport
en dezelfde loghashcontrole; er is geen extra bewijsmachine of debt-database.

De invoer `docs/proof-envelope.json` is één kandidaatgebonden inspectie-artifact
met formaat `rtg-proof-envelope-candidate-v1`. Het is invoer zonder beleidsbevoegdheid binnen
het bestaande documentgebied, geen beleidsbestand; de gepinde controle blijft
eigenaar van het oordeel. Er is geen nieuwe uitzondering in de beleidsgrens. Het bevat de volledige
`baseCommit`, `changes` en `tasks`. Elke change draagt het exacte Git-pad en
`before`/`after`: `null` bij afwezigheid of de Git-boomvelden `mode`, `type`, `sha`.
De lijst is gesorteerd op pad en omvat ook tests, instructies, documenten en
afgeleide registers. Alleen het inspectie-artifact zelf valt buiten de
inhoudsbinding om een zelfrefererende hash te vermijden. Verwijderingen,
hernoemingen, moduswijzigingen en extra bestanden blijven zichtbaar.

Een taak bevat de bestaande brongebonden reviewvelden plus `results` met
`debtReduction`, `consolidation` en `retirement`. Elk resultaat bevat `outcome`
(`improved`, `unchanged`, `deferred`), `summary`, `remaining`, `verification` en
`sources` met actuele `{path, blob}`-verwijzingen. Dit zijn controleerbare
reviewclaims en verwijzingen, geen automatisch goedgekeurde testuitslagen.
De bronbinding vóór de wijziging blijft bij de basiscommit; resultaatbronnen
moeten bij de kandidaat passen. Alle gewijzigde paden moeten door minimaal één
taak worden afgedekt, zonder onbekende scopepaden of dubbele taakidentiteiten.

De basis komt in PR-CI uit het GitHub-event, op hoofdliniepussen uit `before`,
niet uit het ingediende rapport. Lokaal wordt de opgehaalde `origin/main`
gebruikt; een achterlopende tak moet eerst opnieuw worden gekwalificeerd.
Een herhaling op de hoofdlijn gebruikt de eerste ouder van HEAD, zodat de laatste
integratie opnieuw wordt gecontroleerd. Zonder bruikbare basis stopt de poort.
De poort leest uitsluitend gecommitteerde Git-objecten. Een los lokaal bestand
of een eigen groen statusveld kan ontbrekende inspectie niet vervangen.

Budgetten: maximaal 1 MiB rapport, 100 taken en 2000 gewijzigde paden; de eerdere
200-paden-/200-bronnenlimiet geldt per taak. Onleesbare, niet-reguliere of
onbekende invoer wordt afgewezen. Een nieuwe wijziging vereist nieuwe bindingen.
Het artifact mag na een inspectie expliciet worden samengesteld met
`candidateChanges` uit de bestaande Envelope-helper; die functie genereert
alleen de Git-feiten en geen bevindingen, besluiten of bewijsclaims.

Deze stap controleert aanwezigheid, volledigheid en versheid van de vastgelegde
inspectie. Hij kan niet bewijzen dat een mens/agent werkelijk ieder bestand
heeft begrepen, op welk tijdstip die inspectie plaatsvond, of hoeveel afzonderlijke
agents buiten de geregistreerde taken hebben gewerkt. De eerste CURE-kandidaat
bevat een herleidbare beoordeling van de oorspronkelijke basis; geen achteraf
verzonnen tijdstempel van een voorcontrole. Daadwerkelijke schuldreductie en
semantisch behoud blijven taken van de bestaande meters en tests.

Een kandidaat kan in dezelfde PR de eigen workflow aanpassen. Daarom is deze
integratie op zichzelf geen onafhankelijke organisatiehandhaving: de bestaande
`ci-beleidsgrens` en onafhankelijk gepind beleid moeten wijzigingen aan controles
beoordelen. CURE promoot dat beleid niet en geeft zichzelf geen goedkeuring.

### Kwalificatie van de kandidaatcontrole (28 december 2026)

De gecombineerde reeks voor de kandidaatcontrole, Envelope, voorbereiding,
onafhankelijke beleidsgrens en eerdere Git-padreparatie slaagt voor 174 tests,
zonder skips. Een tegenvoorbeeld met ongeldige UTF-8-padbytes faalt vóór de
reparatie en slaagt daarna: de bestaande Git-boomlezer weigert deze bytes nu
in plaats van hun identiteit te vervangen. Vier geïsoleerde procesmutaties worden gevangen: wijzigingsbinding
uitschakelen, ongedekte scope toelaten, eindbeoordelingen overslaan en de
basisbinding weglaten. De bronboom is bij deze mutaties niet aangepast. Dit zijn
instrumentproeven; onafhankelijk beheerde onbekende examencases blijven open.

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
beoordelingsvorm. Algemene semantische zekerheid, onafhankelijke organisatiehandhaving en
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

## Herhaalmatrix: procesuitkomst is geen tekstclaim

De bestaande `scripts/herhaalpakket.js matrix` accepteerde de laatste JSON-regel
ook wanneer het proefproces daarna faalde. Acht negatieve procesfixtures toonden
dit vóór de reparatie aan. Dit is nieuw ontdekte bestaande bewijsschuld, geen
nieuwe productregressie. De reparatie blijft bij de bestaande matrix; er is geen
tweede laboratorium of register toegevoegd.

De matrix resolveert elke referentie eerst naar een volledige commit en maakt de
worktree op die commit. Een uitslag telt alleen als het proces zonder fout,
signaal of niet-nul-exitcode is geëindigd, de gemelde commit overeenkomt, de
gevolgde proefbron schoon is en dezelfde Node-versie is gebruikt. Onbekende
uitslagen en tegenstrijdige schendingen worden `niet vast te stellen` (exit 2).
De verschillende betekenissen van `houdt`, `breekt` en `breekt-anders` blijven
behouden. Vrije overname van alle kindprocesvelden is verwijderd.

Kwalificatie: 31 tests voor herhaalpakket, divergentie en tegenvoorbeeld slagen,
waaronder 13 nieuwe procesproeven en de bestaande echte worktree-replay.
Drie geïsoleerde mutaties worden gevangen: procesafloop negeren, commitbinding
weglaten en gewijzigde proefbronnen accepteren. Deze instrumenttests zijn geen
onafhankelijk beheerd examen. De taakinspectie staat brongebonden in het lokale
Envelope-werkdossier; de kandidaat bevat de drie eindbeoordelingen.

Dit bewijst geen veilige uitvoering van vijandige code: een worktree is geen
beveiligingssandbox en de bestaande matrix deelt lokale dependencies. De matrix
blijft beperkt tot de synthetische Pay-proefwereld. Algemene reparatievergelijking,
semantische gelijkwaardigheid, budgethandhaving en automatische selectie ten
opzichte van niets wijzigen zijn nog open. Een geslaagde replay is evenmin een
bewijs dat een alternatief architectonisch beter is.

## Vergelijking en herhaalbare transformatie

`herhaalpakket vergelijk PLAN --basis=SHA --instrument=SHA` vergelijkt een
ongewijzigde basis met maximaal drie afgeleide kandidaatcommits. Het plan heeft
formaat `rtg-herhaalvergelijking-v1`, expliciete scope, garanties, afzonderlijke
maten, uitvoeringsbudget en exacte Node-/platform-/architectuurvoorwaarden.
Basis en instrumentcommit komen daarnaast van de aanroeper; de kandidaat kiest
niet zelfstandig zijn beoordelaar. Het vastgelegde instrument is één zelfstandig
Node-script, buiten alle kandidaatworktrees. Het krijgt uitsluitend een worktreepad
als argument. Dependencies worden niet geïnstalleerd of gedeeld.

Elke garantie levert PASS, FAIL of UNKNOWN. Ontbrekende waarden, procesfouten,
gewijzigde proefbron of instrument en budgetuitputting blokkeren een voorstel.
Alle kandidaatgaranties moeten slagen; geen afzonderlijke maat mag verslechteren.
Zonder aantoonbare verbetering volgt NIET_WIJZIGEN. Gelijkwaardige of onderling
onvergelijkbare alternatieven vragen review. Uitvoer is begrensd tot 1 MiB,
proeven tot 60 seconden en het proefbudget tot vijf minuten. Git-operaties en
opruimen hebben afzonderlijke tijdgrenzen; dit is geen harde wandklokgarantie
voor het volledige hostproces. Kindprocessen krijgen geen gekopieerde
productieomgeving; checkout-hooks staan uit. Een worktree is geen sandbox voor
vijandige code: gebruik uitsluitend geautoriseerde, onderzochte instrumenten.

`herhaalpakket transformatie RECEPT --basis=SHA --instrument=SHA` hergebruikt
Git-voor-/nabeelden als exacte, uitvoerbare reparatie. Het recept heeft formaat
`rtg-herhaaltransformatie-v1`: oorzaak, uitzonderingen, herstelbeschrijving,
voor-/nacommit, exacte paden, bronvoorwaarden en het vergelijkingsplan. De
voorwaarden binden ook relevante contracten en afhankelijkheden. Gewijzigde
voorwaarden laten de toepasbaarheid vervallen. Alleen de benoemde verschillen
worden in een tijdelijke worktree toegepast; de resulterende boom wordt volledig
op onverwachte wijzigingen gecontroleerd en opnieuw vergeleken met niets wijzigen.
Een voorstel wordt nooit in de werkboom of branch van de aanroeper toegepast.

Recepten zijn bron-eigen proefmateriaal, geen tweede schuldregister. Ze zijn
modelonafhankelijk herhaalbaar, maar algemene semantische gelijkheid, volledigheid
van opgegeven voorwaarden en onafhankelijke kwalificatie worden niet door hun
JSON-vorm bewezen. De uitvoer zegt daarom altijd `onafhankelijkeGoedkeuring: false`.
Er is geen automatische merge, deployment, normpromotie of productmutatie.

De eerste uitbreiding kwalificeert exacte invoerbeelden. AST-transformaties naar
nieuwe patronen, onbekende foutvarianten, een onafhankelijk beheerd examen en
langdurige effectiviteit blijven afzonderlijk af te bouwen en te bewijzen.

### Eerste herbruikbare reparatierecept

`test/fixtures/cure-git-paden-recept.json` bevat de brongebonden Git-padreparatie;
`test/fixtures/cure-git-paden.cjs` is het apart vastgelegde meetinstrument.
De proef vergelijkt dezelfde acht garanties op dezelfde historische basis:
origineel 2/8, `quotePath=false` 4/8, gedeelde NUL-lezer 8/8. De vergelijking
stelt alleen de laatste kandidaat voor. Het recept verandert twee bestaande
ontwikkelhulpen in isolatie; de oorspronkelijke branch blijft ongemoeid.

Dit is een begrensde kwalificatie op Node 26.15.0/macOS/arm64. Een andere omgeving
vereist expliciete herkwalificatie, geen stil aanpassen van het recept. Windows,
alle andere Git-lezers en productgedrag zijn hiermee niet bewezen. De eerdere
10-testproef en deze 8-garantiesproef hebben verschillende afbakeningen; hun
noemers worden niet gelijkgesteld of opgeteld als totale platformdekking.

Hetzelfde Git-padinstrument draait ook vanuit de gewone testsuite
(`test/herhaalvergelijking.test.js`). Daarmee worden de acht gekwalificeerde
gevallen blijvend bewaakt. Nieuwe varianten moeten afzonderlijk onderzocht en
beproefd worden; gelijkende syntax wordt niet vanzelf onder deze dekking gebracht.

### Onafhankelijke kwalificatie en integratie blijven een externe grens

De GitHub-inspectie tijdens deze bouwronde vond vier vereiste statuscontroles en
`enforce_admins: true`, maar nul verplichte PR-goedkeuringen. De gevonden
repository-ruleset `RTG` was uitgeschakeld. Dat is geen bewijs van onafhankelijk
afgedwongen CURE-goedkeuring. De bestaande beleidslezer is beschikbaar, maar
zijn aanwezigheid in de bron bewijst niet dat een onafhankelijke organisatiepoort
actief is. Deze instellingen zijn niet door CURE gewijzigd of gepromoveerd.

De onafhankelijke beheerder kiest en beheert de beoordelingsgevallen en pint de
instrumentcommit buiten de kandidaat. Het bestaande vergelijkingscommando kan
dat instrument op basis en kandidaten draaien; de kandidaat mag die pin niet
zelf als onafhankelijke goedkeuring opvoeren. Een examen omvat naast bekende
reparaties ook geldige code, oppervlakkige schijnreparaties, afwijkende contracten,
misleidende meetuitvoer, ontbrekend bewijs en gevallen waarin niet wijzigen de
juiste uitkomst is. De bouwer levert geen verborgen examenantwoorden aan.

De eigen positieve, negatieve en mutatieproeven kwalificeren het instrument;
zij vervangen dit onafhankelijke examen niet. Tot de eerste volledige cyclus
onafhankelijk is aanvaard, blijft ecosysteembrede uitrol geblokkeerd volgens de
opdracht van de eigenaar. Algemene AST-generalisatie, causale portfolioplanning,
brede semantische consolidatie en langdurige effectiviteitsmetingen blijven
open; de bestaande proefuitkomsten worden niet als hun voltooiing gepresenteerd.

De vergelijkings- en transformatierapporten binden ook de uitvoerende module via
`uitvoerderHash`. Verandering van die bron tijdens de proef verhindert een
voorstel. Dit is bronintegriteit binnen de lokale proef, geen onafhankelijke
attestatie of toestemming om beleid te wijzigen.

De gecombineerde instrumentreeks voor deze oplevering telt 244 geslaagde tests
zonder skips. Vier aanvullende procesmutaties worden gevangen: garanties
negeren, procesfalen accepteren, bronvoorwaarden overslaan en een gewijzigde
vergelijker laten beslissen. De integrale GitHub-kwalificatie en onafhankelijke
beoordeling blijven afzonderlijke voorwaarden.

## Herkwalificatie en CI-bevindingen (29 december 2026)

Het bestaande `herhaalpakket vergelijk PLAN --basis=SHA --instrument=SHA --behoud`
beproeft een eerder goede basis en latere afstammelingen opnieuw. `--wortel=PAD`
selecteert desgewenst een expliciete Git-werkruimte. Het plan, de scope, het
instrument, de afzonderlijke garanties, maten, omgeving en budget blijven
identiek gebonden. Er wordt geen oud groen rapport als nieuw bewijs ingelezen.

De uitvoer bevat naast het reparatievoorstel een afzonderlijk `behoud`:

- `BEHOUDEN`: de basis en alle latere kandidaten halen elke garantie; geen
  afzonderlijke maat verslechtert tegenover de basis.
- `REGRESSIE`: de basis was goed, maar een latere garantie of maat verslechtert.
- `ONVOLDOENDE_BEWIJS`: de basis was niet goed, een meting is onbekend,
  onvolledig of gemanipuleerd, of het uitvoeringsbudget raakt uitgeput.

Met `--behoud` is alleen BEHOUDEN exit 0. Het eerdere NIET_WIJZIGEN-oordeel
blijft een aparte vraag: een slechte kandidaat niet selecteren betekent niet
dat zijn eerder verworven garanties behouden zijn. Dezelfde tijdelijke worktrees,
broncontrole en opruiming worden hergebruikt; er is geen nieuwe bewijsmachine,
registratie, runtime of automatische planning toegevoegd.

Dit is herkwalificatie binnen de expliciete scope, geen bewijs dat alle
architectuurafhankelijkheden zijn opgegeven. Een andere omgeving of instrumentpin
vraagt een nieuwe kwalificatie. Ook opnieuw groen binnen een dag bewijst geen
verbetering over maanden. Onafhankelijke examens en langetermijnmetingen blijven
open.

De GitHub-ronde op `c042ffcff` ontdekte drie integratiebevindingen:

1. `toetsenNietGemeten` was 250 bij norm 249. De vier nieuwe CURE-testbestanden
   zijn nu daadwerkelijk via de bestaande mutatiemotor beproefd en geregistreerd
   in MUTATIES.json. Zij detecteerden bronmutaties. De norm is niet gewijzigd.
2. `lidfactuur.test.js` vergeleek het UTC-datumdeel van paidAt met de lokale
   factuurdag. De fout is met RTG_KLOK=2026-12-28T23:02:00Z gereproduceerd.
   De test hergebruikt `datumVan` en controleert expliciete verwachte dagen bij
   winter-, zomer- en jaargrenzen. Productbetalingen en facturatie zijn ongewijzigd.
3. `thuis-host.e2e.js` wachtte in CI tevergeefs op een boekingsrij. De ongewijzigde
   test is lokaal met de vastgelegde Playwright-dependency en echte Chromium
   opnieuw geslaagd, zonder skips. De oorzaak van de CI-time-out is niet bewezen;
   dit blijft een remote kwalificatiepunt, geen gerepareerd productdefect.

De bestaande integratie-PR #828 bevat CURE alleen tot `4010660db`; latere
wijzigingen op #827 zijn niet vanzelf meegekwalificeerd. Er wordt niet automatisch
naar die integratietak of main gemerged.

Kwalificatie van deze uitbreiding: 252 gecombineerde CURE-tests, 32 factuur- en
tijdzonetests en de ongewijzigde verhuurdersbrowserproef slagen zonder skips.
Gerichte bronmutaties worden in beide suites gedetecteerd: 34/34 groen, drie
assertiefouten bij foutief behoud, 34/34 na herstel; 15/15 groen, drie fouten bij
UTC-facturatie, 15/15 na herstel. De bestaande mutatiemotor registreert dit bewijs.
De normcontrole slaagt: toetsenNietGemeten is 246 tegenover de ongewijzigde norm
249. Dit zegt alleen iets over de bestaande ratels, niet over alle gedrag.

De echte herkwalificatie vergelijkt `c042ffcff` met `b8c9aec3a` met hetzelfde
vastgepinde Git-padinstrument: beide halen acht van acht garanties en nul
onherkende paden. De uitslagen zijn BEHOUDEN en NIET_WIJZIGEN. Dit is behoud van
de eerdere padreparatie binnen die acht gevallen, geen langdurige of onafhankelijke
platformkwalificatie. Lokale runtime blijft Node 26.15.0/macOS/arm64; de exacte
26.15.1-CI-omgeving vereist haar eigen ronde.


## Volledige budgetbeslissing (29 december 2026)

De vergelijker meet de duur met een monotone klok. Een systeemklokcorrectie kan
het uitvoeringsbudget daardoor niet verlengen. De laatste Git-broncontrole,
worktreeverwijdering en tijdelijke instrumentopruiming tellen mee voordat een
voorstel of BEHOUDEN wordt toegestaan. Op of boven het totaalbudget volgt
ONVOLDOENDE_BEWIJS, ook wanneer alle afzonderlijke metingen groen waren.

Het bestaande rapport bevat nu `budget.perProefMs`, `budget.totaalMs`,
`budget.proevenMs` en `budget.uitgeput`, naast `duurMs`. Zo blijft proefverbruik
onderscheiden van de totale voorbereidings-, controle- en opruimduur. Tijdwinst
compenseert geen verloren garantie. Deze meting is een basis voor efficiëntieanalyse,
geen bewijs van een dalende onderhoudslast of handhaving van agenttokens,
menselijke reviewtijd of het volledige GitHub-accountbudget.

De twee grensgevallen reproduceerden vóór de reparatie een onterecht voorstel.
Vier nieuwe regressieproeven bewaken de exacte budgetgrens, overschrijding,
klokcorrecties en instrumentopruiming. De gedeelde predicate voor bekende
metingen vervangt twee kopieën in keuze en herkwalificatie. Er is geen nieuwe
architectuurlaag of productwijziging. Git-operaties behouden hun afzonderlijke
time-outs: overschrijding blokkeert de bewijsclaim, maar is geen harde
wandklokgarantie voor het volledige hostproces.

Kwalificatie: 51 gerichte vergelijkings- en transformatietests slagen zonder
skips. De bestaande mutatiemotor mat 38/38 groen vóór de budgetmutatie,
drie assertiefouten met de blokkade verwijderd en 38/38 groen na herstel.
Het bewijs is brongebonden in MUTATIES.json; dit is instrumentkwalificatie,
geen onafhankelijk beheerd CURE-examen.


## Historisch gedragsonderzoek (29 december 2026)

`herhaalpakket historie PLAN --basis=SHA --einde=SHA --instrument=SHA`
onderzoekt maximaal 24 opvolgende commits en de basis met hetzelfde vastgezette
instrument. `--wortel=PAD` selecteert een expliciete Git-werkruimte. Het plan heeft
formaat `rtg-herhaalhistorie-v1`, dezelfde omgeving, instrumentpin, scope,
garanties, maten en budgetten als de vergelijking, plus `basis` en `einde`.
Beide grenzen moeten daarnaast afzonderlijk worden aangeleverd.

De bestaande vergelijker voert de proeven in batches van maximaal drie
kandidaten uit. De basis wordt per batch opnieuw gemeten en moet dezelfde
uitkomst geven. Elke commit wordt gemeten: een vroege fout kan later hersteld
zijn en daarna terugkomen. Er wordt dus geen monotone foutgeschiedenis
verondersteld. De totale historie heeft één budget van maximaal vijf minuten,
inclusief de eerder toegevoegde bron- en opruimcontroles.

Het rapport bindt de volledige commitreeks, het plan, de uitvoerende module en
alle vergelijkingsrapporten. Garantieveranderingen en afzonderlijke maatverschillen
worden tussen direct opeenvolgende commits gerapporteerd. De eerste fout staat
niet automatisch gelijk aan de oorzaak; het rapport zet `causaleConclusie` en
`onafhankelijkeGoedkeuring` altijd op false. Een overgang vraagt gericht
tegenvoorbeeld- en oorzakenonderzoek via de bestaande bewijslus.

Alleen een volledig bemeten reeks krijgt GEMETEN en CLI-exit 0. Ook een reeks
met waargenomen fouten kan volledig gemeten zijn; exit 0 verklaart geen
kwaliteitswinst. Onbekende tussenstanden, veranderde beoordelingscode, een
instabiele basis of budgetuitputting leveren ONVOLDOENDE_BEWIJS en geen complete
overgangslijst op. Ongeldige scope of pins worden geweigerd. Merges, niet-lineaire,
ontbrekende en te lange geschiedenissen worden geweigerd, niet stil overgeslagen.
Een gewijzigde buiten-scopebron die later is teruggedraaid blijft een blokkade.

Er is geen nieuwe proefrunner, architectuurgraaf, schuldregistratie of
productruntime. De kleine historiehelper orkestreert het bestaande herhaalpakket;
herstel, procesbeoordeling en bewijsgrenzen blijven bij de vergelijker.
Volledige mergegeschiedenis, architectuurbesluiten en algemene causale kennis
zijn hiermee nog niet gekwalificeerd.

Kwalificatie: 91 gecombineerde historie-, vergelijkings-, transformatie- en
herhaalpakkettests slagen zonder skips. De bestaande mutatiemotor mat 21/21
groen vóór de mutatie, één assertiefout met de stabiliteitscontrole uitgeschakeld
en 21/21 groen na herstel. Dit is instrumentkwalificatie, geen onafhankelijk examen.

De echte proef staat herhaalbaar in `test/fixtures/cure-git-historie.json`:
zes commits van `64d5f345c` tot `4010660db`, 21 bronpaden, dezelfde acht
Git-padgaranties en hetzelfde gepinde instrument. Bij `9a2e258ee` gaan unicode,
tab, newline, quote, retirement en hernoeming van FAIL naar PASS; onherkende
paden dalen van zes naar nul. De latere commits behouden alle acht garanties.
De gemeten ronde duurde 23,88 seconden binnen 300 seconden budget. Runtime:
Node 26.15.0/macOS/arm64; een andere omgeving vereist eigen kwalificatie.
Deze waarneming lokaliseert de eerder gerepareerde probleemklasse en verklaart
niet automatisch waarom andere historische architectuurproblemen ontstonden.

Een extra positief tegenvoorbeeld bewaakt dat dezelfde meetwaarden met anders
geordende JSON-sleutels geldig blijven. Die presentatievariatie veroorzaakte
vóór de correctie ten onrechte ONVOLDOENDE_BEWIJS. De vergelijking gebruikt nu
de afzonderlijke garantie- en maatwaarden; veranderde waarden blijven een
blokkade. De gerichte stabiliteitsmutatie is opnieuw op deze versie gemeten.

## Eenduidige Git-omgeving bij reparaties (29 december 2026)

Een reproduceerbaar tegenvoorbeeld liet zien dat de patchlezer een geerfde
`GIT_DIR` gebruikte, terwijl de bronvoorwaarden uit de expliciete repository
werden gelezen. Daardoor werd een geldig recept ten onrechte geweigerd. De
patch gebruikt nu dezelfde lokale Git-wrapper als de overige transformatiestappen:
geerfde `GIT_*`-variabelen worden verwijderd en hooks zijn uitgeschakeld. De
afzonderlijke procesaanroep is verwijderd; er is geen nieuwe abstractielaag.

De wrapper behoudt binaire uitvoer als Buffer, zonder trimmen of tekstdecodering.
Een tweede repository, afwijkende worktree/index/configuratie en een binaire
patch zijn als regressies getest. De gecombineerde historie-, vergelijkings-,
transformatie- en replayset slaagt met 93/93 tests zonder skips. De oorspronkelijke
implementatie faalde op precies het omgevingsgeval (14/15 groen). Dit kwalificeert
de Git-omgeving van deze uitvoerder, geen sandbox voor willekeurige code en geen
algemene semantische consolidatie of onafhankelijke goedkeuring.

De bestaande mutatiemotor kwalificeerde de omgevingsgrens: 15/15 tests groen,
een assertiefout wanneer de filtering wordt verwijderd, en opnieuw 15/15 groen
na herstel. De meting blijft bij MUTATIES.json en is geen onafhankelijk examen.

## Historische inspecties controleerbaar binden (29 december 2026)

Een taak mag naast de PR-basis een eerdere `inspectionCommit` met
`inspectionSources` vermelden. Voorheen negeerde de kandidaatcontrole deze
velden. Nu moeten beide aanwezig zijn, moet de inspectiecommit tussen de PR-basis
en de kandidaat liggen en moeten de bronnen exact overeenkomen met die commit.
De bestaande scope-, bron- en budgetvalidatie wordt opnieuw gebruikt: ook een
toen al bestaand scopebestand zonder inspectiebron blokkeert. Ontbrekende,
vervalste, te grote en onbereikbare verwijzingen geven geen geldige kandidaat.
Taken zonder afzonderlijke historische verwijzing houden hun bestaande binding
aan de PR-basis; het weglaten van die verplichte basisinspectie blijft ongeldig.

Een Git-commit bewijst niet wanneer een agent de code las of dat een review
inhoudelijk juist of onafhankelijk was. De aangevulde historische bronnen in deze
PR zijn daarom expliciet een retrospectieve bronbinding, geen tijdstempelbewijs.
De aangescherpte controle wees het eigen oude rapport terecht af voordat die
ontbrekende bindingen waren aangevuld. Onafhankelijke goedkeuring blijft false.

Bronlezing, kandidaatlezing en de kandidaat-CLI negeren nu geerfde `GIT_*`-
variabelen. De CLI hergebruikt de kandidaatlezer voor HEAD; de afzonderlijke
procesaanroep is verwijderd. De gewone taakcontextprojectie is hiermee niet
algemeen als omgevingsonafhankelijk gekwalificeerd. Er is geen nieuwe bewijsmachine,
contractlaag of register toegevoegd. Positieve en negatieve fixtures bewaken
beide historiegrenzen en de bronkeuze onder een afwijkende Git-omgeving.

Kwalificatie: 63 Envelope-, kandidaat-, voorbereiding- en beleidstests slagen
zonder skips. De bestaande mutatiemotor mat voor de kandidaatcontrole 25/25
groen, negen assertiefouten zonder historische inspectievalidatie en 25/25 groen
na herstel. De bronlezer mat 8/8 groen, een assertiefout zonder omgevingsfilter
en 8/8 groen na herstel. Dit is instrumentkwalificatie binnen deze scope;
onafhankelijke examencases en brede semantische kwalificatie blijven open.

## Semantische terughoudendheid bij persoonsregels (29 december 2026)

`node --test test/cure-semantiek.test.js` beproeft twee onjuiste consolidaties
met de bestaande worktreevergelijker. De proef kopieert de exacte huidige
`persoonseis.js` en `persoonseis-lijst.js` naar een tijdelijke Git-repository,
pint het instrument en maakt twee afgeleide kandidaatcommits. Er wordt geen
productcode gewijzigd en geen nieuw contractregister gebouwd.

De bestaande regels onderscheiden een werksessie van een beschermde handeling.
Een geverifieerde baliemedewerker mag werken, maar zonder gezien BIG-bewijs
niet voorschrijven. Kinderopvang stelt weer een eigen werk-eis. Twee functies
met vergelijkbare code zijn hier dus geen dubbele bedrijfsregel.

Het instrument `test/fixtures/cure-persoonseis.cjs` bewaakt veertien gevallen:
werk en handelen, identiteit, eigen account, VOG, BIG, farmacie, onbekende
handelingen, ontbrekende aanvullende werkeisen en het respecteren van
bronweigeringen voor ingediende, verlopen en ingetrokken stukken. Antwoorden
van identiteit en vakbewijs zijn synthetisch; de proef kwalificeert niet de
feitelijke geldigheidsberekening, kluis, routes of juridische juistheid. De
bestaande persoonsproeven blijven daarnaast draaien.

Gemeten: de basis van 9330 bytes behoudt alle veertien garanties. De variant
die handelen door werken vervangt is 8215 bytes en verliest zes garanties.
De omgekeerde variant is 8729 bytes en verliest drie garanties. Beide worden
afgewezen: NIET_WIJZIGEN, geen voorstel en geen onafhankelijke goedkeuring.
De bytegrootte maakt alleen de misleidende vereenvoudiging zichtbaar; zij
bewijst geen onderhoudswinst. Garanties krijgen veto, geen compensatie.

Een onleesbare kandidaat en een ontbrekende API leveren ONVOLDOENDE_BEWIJS.
De proefuitvoer bindt bronobjecten, instrument, commits en resultaten en
controleert herstel van de tijdelijke worktrees. De tijdelijke Git-commits
zijn synthetische experimenten met echte broncode, geen productiehistorie.
Alle 52 gerichte persoons-, semantiek- en vergelijkingstests slagen zonder skips.

Dit breidt de geteste CURE-dekking uit met een echte domeingrens en blijvende
regressies in de gewone testsuite. Er is geen veilige productconsolidatie of
codeverwijdering aangetoond en die is daarom niet uitgevoerd. Dit is geen
onafhankelijk beheerd examen en geen algemene oplossing voor semantische
consolidatie, code retirement of Behavioral Evolution Control.

De bestaande mutatiemotor mat vier semantiektoetsen groen, een assertiefout
wanneer het garantieveto uit de vergelijker wordt verwijderd, en opnieuw vier
groen na herstel. Daarmee is gecontroleerd dat de domeinproef werkelijk faalt
als CURE een kortere maar onveilige variant zou voorstellen.


## Bestandsverwijdering vereist behoudsbewijs (29 december 2026)

De bestaande `herhaaltransformatie` kon een bestandsverwijdering voorstellen
met alleen een ongerelateerde groene gedragsproef. Het tegenvoorbeeld is op de
oude code gereproduceerd: de verwachte weigering ontbrak. Bronvoorwaarden en een
correcte Git-patch bewijzen immers niet dat een oude implementatie overbodig is.

Een recept met verwijderingen vereist nu `retirement`, een lijst met exact een
koppeling per verwijderd pad. Het veld `garanties` koppelt vijf gebieden aan vijf
verschillende garantie-ID's in de bestaande `proef.garanties`:

```json
{"pad":"oud.js","garanties":{
  "dynamischeAanroepen":"dynamisch",
  "historischeGegevens":"historisch",
  "beveiliging":"beveiliging",
  "compatibiliteit":"contract",
  "herstel":"herstel"
}}
```

De bestaande gepinde meter moet die garanties op zowel de basis als de
kandidaat als PASS meten. Een ontbrekende, mislukte of onbekende behoudsproef
blokkeert toepassing, ook wanneer de algemene vergelijker een gerepareerde
basisfout of minder bestanden als verbetering ziet. De uitslag rapporteert de
verwijderpaden, de garantie-ID's en BEHOUDEN, ONVOLDOENDE_BEWIJS of
NIET_VAN_TOEPASSING. Een voorstel blijft zonder onafhankelijke goedkeuring;
de callerbranch en bronbestanden blijven intact. Er is geen nieuwe bewijslaag.

`test/herhaalretirement.test.js` kwalificeert uitsluitend deze poort met
synthetische meteruitslagen: iedere as faalt afzonderlijk op basis en kandidaat,
ook UNKNOWN weigert, onvolledige koppelingen weigeren en gewijzigde bron maakt
het recept ongeldig. Een geldig geval meet de Git-verwijdering en het behoud
van de caller. De bestaande transformatietoets bewaakt daarnaast toevoegingen,
binaire wijzigingen en Git-omgevingsisolatie.

Dit is geen bewijs dat een instrument inhoudelijk volledig of onafhankelijk is.
De reviewer moet de betekenis en dekking van iedere genoemde proef beoordelen;
een zelfgekozen PASS-label bewijst geen veiligheid. De poort detecteert volledige
bestandsverwijderingen, inclusief de oude zijde van een hernoeming. Verwijderde
functies binnen behouden bestanden, dynamische onbereikbaarheid, daadwerkelijke
productmigraties en productierollback zijn hiermee niet gekwalificeerd. Geen
productcode is in deze stap verwijderd.


De gecombineerde regressieronde vond tevens een bestaande Git-omgevingsfout
bij het lezen van het gepinde instrument. Die afzonderlijke procesaanroep is
vervangen door de reeds gefilterde Git-wrapper van de vergelijker, met behoud
van de binaire bytes, 1 MiB-limiet en 10 seconden leestijd. De omgevingsproef
maakt nu een gegarandeerd unieke instrumentcommit: identieke fixtures binnen
eenzelfde seconde kunnen de fout niet meer verbergen. Het deterministische
tegenvoorbeeld faalde op de oude instrumentlezer. Dit kwalificeert de bronkeuze
van deze instrumentlezer, niet alle Git-aanroepers van RTG.


Lokale kwalificatie: 106 gecombineerde retirement-, transformatie-, vergelijking-
en historietests slagen zonder skips. Gerichte bronmutaties: 31 groen, vijf
assertiefouten zonder behoudsveto, opnieuw 31 groen; daarnaast 16 groen, een
assertiefout zonder Git-omgevingsfilter, opnieuw 16 groen. Vier gewijzigde
JavaScript-bestanden hebben geen AST-fouten of waarschuwingen. Deze metingen
kwalificeren de genoemde poorten, niet onafhankelijke productverwijdering.

## De Git-padbescherming uitgebreid naar worktree-overlap (29 december 2026)

De bestaande Proof Envelope las lokale en gecommitteerde wijzigingen in andere
worktrees als tekstregels. Dezelfde probleemklasse als de eerste CURE-reparatie
kon daardoor opnieuw optreden: Unicode, tabs, nieuwe regels en quotes konden
bestandsidentiteiten veranderen en overlap tussen ontwikkeltaken verbergen.
Een eerste tegenproef op echte tijdelijke Git-worktrees gaf 14 assertiefouten
in 18 gevallen op de oude implementatie.

De overlapcontrole gebruikt nu de bestaande `gewijzigdePaden` uit `basis.js`.
Er is geen tweede padparser of werkboomregister toegevoegd. De worktree-inventaris
wordt met NUL-scheiding gelezen, zodat ook een mapnaam met een nieuwe regel
intact blijft. Beide kanten van een hernoeming tellen mee. Gecommitteerd werk
op een detached HEAD of op een branch met de naam main/master krijgt geen
vrijstelling. Onleesbare actieve worktrees, onleesbare inventaris en ontbrekende
gemeenschappelijke basis laten de inspectie falen; ze leveren geen lege veilige
uitslag op. Genegeerde bestanden worden niet als ongevolgde bron meegenomen.

De oude statusparser en dubbele tekstprocesaanroep zijn verwijderd. Git-lezing
in deze Envelope en in de gedeelde padlezer gebruikt de expliciete repository,
gefilterde Git-omgevingsvariabelen en fatale UTF-8-decodering. Een mislukte lokale
statuslezing wordt ook niet langer als schone werkboom weergegeven.

Kwalificatie: 122 gerichte tests zonder skips, waaronder 25 nieuwe worktreeproeven,
bestaande taakpreflight/CLI, kandidaatbinding, CURE-inspectie, deltapoort en
invoerspoor. De worktreeproeven omvatten gewijzigde en gecommitteerde paden,
hernoeming, verwijdering, ongevolgde en genegeerde bestanden, onafhankelijke
scope, een losgekoppelde commit, hoofdbranchnamen, leesfalen en een afwijkende
Git-omgeving. Tijdelijke repositories worden na de proef verwijderd; bestaande
productbestanden en lopend werk worden niet aangepast.

Dit is een gekwalificeerde uitbreiding van een bekende probleemklasse, geen
algemene semantische overlapanalyse of volledige repositorybrede Git-audit.
De historische testselectie en tekstuele referentiezoeker vielen buiten deze
worktreeproef; hun aanvullende kwalificatie staat hieronder. Een geslaagde overlapcontrole geeft geen onafhankelijke
reparatiegoedkeuring en maakt beperkte testselectie niet toegestaan.

Gerichte bronmutatie: 25 worktreeproeven groen, vier assertiefouten wanneer de
padverzameling opnieuw op nieuwe regels wordt gesplitst, opnieuw 25 groen na
herstel. De bestaande mutatiemotor registreert dit; de gevallen zijn door de
bouwer gemaakt en vormen geen onafhankelijk examen.


## Exacte paden bij referentie- en testontdekking (29 december 2026)

De referentiezoeker en historische testselectie splitsten Git-uitvoer op nieuwe
regels. De eerste zestien tegenproeven gaven tien fouten op de oude code.
Beide routes lezen nu NUL-gescheiden paden via dezelfde lokale Git-lezer.
Bronpaden met patroonhaken zijn letterlijk; een ontbrekende treffer is alleen
geldig bij de daarvoor bedoelde Git-exitcode zonder foutuitvoer. Leesfalen,
ongeldige UTF-8, afgebroken padrecords en ongeldige commitidentiteiten blokkeren
de inspectie. Git behandelt meerregelige zoekpatronen als losse alternatieven;
deze invoer wordt daarom expliciet geweigerd voor afzonderlijke analyse.
Bestandsnamen met nieuwe regels in zoekresultaten blijven wel behouden.

Gedeelde historische commits worden eenmaal uitgelezen, ook wanneer meerdere
bronbestanden eraan gekoppeld zijn. De bestaande begrenzing tot acht commits
per bron, 25 bronbestanden en maximaal honderd paden per historische wijziging
blijft behouden. De testzoeker is contextinformatie, geen bewijs dat uitsluitend
de gevonden tests hoeven te draaien. Letterlijke referenties bewijzen geen
semantische afhankelijkheid; onbekende dynamische aanroepen blijven open.

De nieuwe proeven gebruiken echte tijdelijke repositories voor Unicode, tabs,
nieuwe regels, quotes, spaties, letterlijke patroonhaken, gedeelde historie en
een afwijkende Git-omgeving. Afzonderlijke foutinjecties toetsen onleesbare en
onvolledige uitvoer. De gedeelde leesroute vervangt de twee regelgebaseerde
padlezingen; er is geen extra register of productcomponent toegevoegd.

Kwalificatie: 148 gerichte tests zonder skips, waaronder 26 nieuwe ontdekkings-
proeven. De twee gewijzigde JavaScript-bestanden geven geen AST-fouten of
waarschuwingen. Gerichte bronmutatie: 26 groen, vier assertiefouten bij opnieuw
splitsen van paden op nieuwe regels, opnieuw 26 groen na herstel. De bestaande
mutatiemotor bewaart de bronbinding en uitslagen. Dit is instrumentkwalificatie
met eigen testgevallen, geen onafhankelijk examen of volledige CURE-oplevering.

## Aansluiting op de vernieuwde hoofdlijn (29 december 2026)

Tijdens de ontdekkingstoetsen is integratie-PR #828 extern gemerged naar
`04c8dae862dc88021a5262930827db455458f019`. Die hoofdlijn bevat een eerdere
CURE-stand en een uitgebreidere bronvoorbereiding. De ontwikkeltak neemt alle
bestaande broncontroles over; CURE-inspectie staat vóór uitvoering in dezelfde
bronfase. Beide CI-basisvariabelen staan in één omgevingsblok. De inmiddels
op main gerepareerde factuurtest blijft eigendom van die hoofdlijn. Historische
mutatiegevallen van beide takken blijven behouden; samenvoegen is geen nieuwe
mutatiemeting. Oudere resultaten in dit document blijven gekoppeld aan hun
oorspronkelijke bron, runtime en scope. Zij kwalificeren deze integratie niet.

Het nieuwe kandidaatrapport beoordeelt het verschil met deze actuele hoofdlijn.
De eerdere taakrapporten blijven in Git bewaard; hun oude inspectiecommits
worden niet voorgesteld als inspecties na de nieuwe basis. Algemene semantische
consolidatie, onafhankelijke examens en langetermijnresultaten blijven open.

Op de samengevoegde bron slagen 195 gerichte tests zonder skips, waaronder
voorbereiding, kandidaatbinding, ontdekking, historie, vergelijking, transformatie,
retirement en semantische weigering. Dit herhaalt het instrumentbewijs op de
nieuwe basis; de volledige bronpoort en remote CI blijven aparte metingen.

Gerichte integratiemutatie: 25 kandidaatproeven groen, één assertiefout wanneer
CURE-inspectie naar de uitvoeringsfase wordt verplaatst, opnieuw 25 groen na
herstel. De eerste verklaring zonder specifieke assertiemelding bleef als
onvolledig bewijs geregistreerd; de herproef benoemt de concrete bronfase-eis.

De uitgebreide registercontrole vond vier afwijkingen: twee afgeleide registers
liepen achter en twee ketenproeven verwachtten de deltapoort nog als losse
uitvoeringsrij. De bronpoort blijft een schone checkout eisen; de ketenproeven
tellen die voorwaarde nu naast de rijvoorwaarden en weigeren expliciet een
profiel zonder die eis. Alle 89 ketenproeven slagen. Geen productvoorwaarde of
uitvoeringscontrole is verwijderd. Registers worden via hun bestaande eigenaar
opnieuw afgeleid; de oorspronkelijke rode ronde blijft bewaard.

De extra CI-only-classificatie bleek te ontstaan doordat de lokale keten de
nieuwe CURE-basisexpressie niet kende. De bestaande gesloten herleidingstabel
ondersteunt nu uitsluitend het exacte veld en de exacte expressie in de
`workflow_dispatch`-vorm. PR- en push-bases worden niet leeggemaakt, voorwaarden
en shelloverschrijvingen blijven blokkeren, en meerdere waarden moeten bij
dezelfde gebeurtenis horen. Dit hergebruikt de bestaande parser en guards.
GitHub documenteert de lege waarde van ontbrekende contextvelden in de
[contextreferentie](https://docs.github.com/en/actions/reference/workflows-and-actions/contexts);
de beperking tot dispatch gebruikt de
[gedocumenteerde gebeurtenis](https://docs.github.com/en/webhooks/webhook-events-and-payloads#workflow_dispatch).

De eerste positieve dispatchproef faalde op de oude tabel. Na herstel slagen
313 gecombineerde CURE-, CI-model- en voorbereidingsproeven zonder skips op
Node 26.15.1, de exacte repositoryversie. Deze runtime is via de officiële
distributie opgehaald en tegen haar gepubliceerde SHA-256 gecontroleerd. De
eerdere Node 26.15.0-resultaten blijven historische, afzonderlijke metingen.

Gerichte mutatie van deze grens: 118 proeven groen, drie assertiefouten wanneer
ook push ten onrechte een lege CURE-basis krijgt, opnieuw 118 groen na herstel.
Het bestaande mutatieregister bewaart de bronbinding en de exacte runtime.

De remote CI van kandidaat `3410f55f4` vond vervolgens een ontbrekende
CURE-expressie in het expliciete corpus van de bestaande jobreplaytoets.
De fout is lokaal gereproduceerd. Het corpus bevat nu die expressie, met
controle van PR-voorrang, push-terugval, lege dispatch en ontbrekende invoer.
De replay blijft echte eventcontext weigeren wanneer die niet beschikbaar is;
grammaticale ondersteuning verleent geen bevoegdheid om waarden te verzinnen.
Alle 153 replay- en CI-modelproeven slagen op Node 26.15.1. De bestaande
registercontrolemarkering neemt deze toets voortaan mee in de lokale
voorbereiding. Dit herstelt de gevonden integratiefout; een nieuwe volledige
voorbereiding en remote CI blijven nodig voor de gewijzigde kandidaat.

## Herstelverloop uit herbeproefde geschiedenis

Het bestaande `herhaalpakket historie` geeft bij een volledig gemeten reeks
ook `herstelverloop` per garantie terug. Elke FAIL-naar-PASS-overgang begint een
herstelperiode: exacte herstelcommit, laatst behouden commit, aantal gemeten
PASS-commits en eventueel de eerste terugkeer naar FAIL. Opeenvolgende fouten
zijn geen nieuwe terugkeren; een fout op de basis blijft als bestaande fout
zichtbaar. Herhaalde basismetingen tussen batches verhogen het behoud niet.

Dit gebruikt dezelfde kolommen, bronbinding, instrumenten en budgetten als de
bestaande historiecontrole, zonder nieuw kennisregister. Bij onbekende,
onvolledige of instabiele metingen, gewijzigd instrument of uitgeput budget
blijft het gehele herstelverloop leeg. Een latere onbekende meting mag eerder
gemeten herstel uit diezelfde reeks niet alsnog als volledige kennis aanbieden.
De ruwe metingen blijven beschikbaar voor onderzoek.

Een terugkerende garantiebreuk is een onderzoekssignaal: dezelfde oorzaak of
foutvariant is daarmee niet bewezen. Gemeten commits zijn geen kalenderduur,
onafhankelijke waarnemingen of voorspelling van toekomstige betrouwbaarheid.
Dit is een begrensde bouwsteen voor evolutionair leren, geen autonome
regelkwalificatie, onafhankelijke goedkeuring of bewezen langetermijneffect.

De eerste 23 historieproeven gaven acht fouten op de oude implementatie.
Na uitbreiding slagen 113 gecombineerde historie-, vergelijkings-,
transformatie-, retirement- en semantiekproeven op Node 26.15.1. Gerichte
mutatie: 24 historieproeven groen, drie assertiefouten wanneer gedeeltelijke
kolommen toch herstelkennis opleveren, opnieuw 24 groen na herstel. De
bronbinding en logs staan bij de bestaande mutatieregistratie.

De extern gemergede registeractualisatie #829 is vervolgens overgenomen van
`cf8fc2ef9cd863528ce81ee273fb938e01c22a0f`. Alleen de gegenereerde lezersstempel
botste met deze ontwikkeltak; de lezersmeting wordt opnieuw afgeleid. De
normadministratie van main blijft ongewijzigd. Deze integratie vereist opnieuw
kandidaatbinding en voorbereiding; eerdere groene rondes gelden niet als
bewijs voor de nieuwe kandidaat.


### Herhaalde metingen vóór een voorstel

De bestaande vergelijker voert iedere basis en kandidaat tweemaal uit, telkens
in een vers proces en opnieuw aangemaakte worktree. `waarnemingen` bewaart de
ruwe uitslagen en procesafloop; `kolommen` blijft de samenvatting per commit.
Alle garanties én afzonderlijke maten moeten overeenkomen. JSON-sleutelvolgorde
is geen inhoudelijk verschil. Een ontbrekende tweede meting, UNKNOWN, crash,
bronwijziging of verschillende uitslag levert `ONVOLDOENDE_BEWIJS` op; een goede
eerste uitslag mag dat niet compenseren. Er is geen meerderheid of gemiddelde.

Dit geldt via dezelfde vergelijker ook voor reparatierecepten, retirement en
historisch herstelverloop. Alle processen, Git-handelingen en opruiming delen
het bestaande totaalbudget. `budget.proevenMs` telt beide uitvoeringen; de
per-proeflimiet en totale limiet worden niet verhoogd. De historische fixture
laat de basis na acht in plaats van vier processen veranderen: twee processen
per kolom houden de bestaande tegenproef op dezelfde batchgrens.

De nieuwe tegenproeven waren rood op de oude vergelijker. Daarna slagen 123
gecombineerde vergelijkings-, historie-, transformatie-, retirement- en
semantiekproeven op Node 26.15.1. Dit kwalificeert de meet- en weigeringslogica,
niet de inhoudelijke dekking van ieder instrument. Twee gelijke metingen zijn
geen statistische betrouwbaarheid, oorzaakbewijs of onafhankelijke goedkeuring.
Worktrees vormen geen beveiligingssandbox; externe toestand kan beide metingen
beïnvloeden. Niet-deterministische meetwaarden worden veilig geweigerd, niet
met zelfgekozen toleranties passend gemaakt.

Gerichte bronmutatie op `ea01bd230350884e95003e0264de0c64799dd643`: 48 tests
groen, acht concrete assertiefouten wanneer de eerste meting de tweede mag
negeren, en opnieuw 48 groen na herstel. Bron, toets, runtime en logs zijn
gebonden in de bestaande mutatieregistratie. Geen onafhankelijke goedkeuring.


### Eén budget voor het volledige reparatierecept

`herhaaltransformatie` meet vanaf de budgetvalidatie ook broninspectie,
patchaanmaak, worktree-aanmaak, patchcontrole en -toepassing, kandidaatopbouw en
opruiming. Voor iedere volgende muterende stap wordt het resterende budget
gecontroleerd; na opruiming krijgt de bestaande vergelijker uitsluitend de
resterende tijd, met zo nodig een kleinere per-proeflimiet. Een ontbrekend of
ongeldig budget start geen Git-stap. De limieten blijven ongewijzigd.

De bestaande vergelijker levert nu één gedeelde budgetvalidatie voor
vergelijking, historie en transformatie; de dubbele historische validatie is
verwijderd. Het reparatierapport toont `duurMs` en het oorspronkelijke `budget`
met `uitgeput`. De geneste vergelijking toont haar resterende budget. Een
overschrijding bij de laatste broncontrole maakt ook een verder groen voorstel
`NIET_TOEPASSEN`. Uitputting vóór de vergelijking geeft een foutmelding en
verwijdert aangemaakte worktrees; de aanroepende branch blijft behouden.

De negen nieuwe tegenproeven waren rood op de oude code. Met de aanvullende
laatste-broncontroleproef slagen 133 gecombineerde instrumenttests op Node
26.15.1. Dit bewijst budgethandhaving op de onderzochte stappen, geen harde
realtime- of CPU-isolatie: een lopende synchrone Git-aanroep heeft nog zijn eigen
begrensde timeout en noodzakelijke opruiming blijft altijd doorgaan. Een
waargenomen overschrijding levert geen reparatievoorstel op. Gezamenlijke
organisatiebrede review- en CI-budgetten blijven open.

Gerichte bronmutatie op `cf77f5b34ba1847de518948479516f62265d63ce`: 26 tests
groen, twee assertiefouten wanneer de vergelijkingsfase een nieuw volledig
budget krijgt, en opnieuw 26 groen na herstel. De bestaande mutatieregistratie
bindt bron, toets, runtime en logs. De eerdere stabiliteitsmutatie 48/8/48 blijft
gebonden aan haar historische vergelijkerbron; de gedeelde budgetvalidatie
wijzigt die bronhash en vormt geen nieuwe uitvoering van die mutatie.


### Gedeelde veranderpatronen als oorzaakonderzoek

Vergelijking en historie leveren `oorzaakSignalen` uit dezelfde gevalideerde
meetkolommen. Twee of meer garanties vormen uitsluitend een groep wanneer hun
PASS/FAIL-patroon over **alle** gemeten commits gelijk is en beide standen bevat.
Een onderscheidende tussenproef verbreekt de groep; alleen begin en einde
vergelijken zou een onjuiste samenhang suggereren. Constante, tegengestelde,
onbekende, instabiele of onvolledige metingen leveren geen groep. Historie
gebruikt iedere commit één keer en trekt groepen in bij later ontbrekend bewijs.

Iedere groep bevat garanties, commitgebonden waarnemingen,
`verband: GELIJK_MEETPATROON` en `causaleConclusie: false`. Gelijk meetgedrag
bewijst geen gemeenschappelijke oorzaak, semantische gelijkwaardigheid of
consolidatiebevoegdheid. De bestaande keuze- en behoudsbeslissingen veranderen
niet. Eén gedeelde functie bedient vergelijking en historie; geen nieuw register,
architectuurgraaf of uitvoerder. Algemene causale bevestiging blijft open.

De nieuwe tegenproeven reproduceerden het ontbreken van deze uitvoer: 54 van
82 tests slaagden vóór implementatie. Daarna slagen 143 gecombineerde vergelijking-,
historie-, transformatie-, retirement- en semantiektests op Node 26.15.1, zonder
skips. Deze dekking betreft instrumentgedrag, geen onafhankelijke kwalificatie
van de volledige CURE-opdracht.

De gerichte mutatiemotor mat op broncommit
`2e4e9d38b5816874ba2d74adcf090c43491b562f`: 56 groen, twee mislukkingen wanneer
alleen begin en einde meetellen, en opnieuw 56 groen na herstel. `MUTATIES.json`
bindt deze tegenproef aan bron en toets; eerdere mutaties blijven historisch.

Een nieuwe, kleine Git-reproductie exporteerde `basis.js` en `invoerspoor.js`
bytegelijk uit de oorspronkelijke commits `64d5f345cf5815278ad502669db0e8c2b6a7d77b`,
`a832b8b252ed7f7f80ce6ff830fdfaafb289491e` en
`7b214945921d952c0d54d895e5dd44c47f2657d9`. Het vastgepinde instrument uit
`aefb1e50b78298df2112d69c33dd36cc8aadcef2` gebruikte uitsluitend synthetische
Git-paden. Iedere kandidaat werd tweemaal gemeten. Basis, quotePath-variant en
NUL-reparatie haalden respectievelijk 2/8, 4/8 en 8/8 garanties.

Zonder tussenvariant vormen zes garanties één groep. De quotePath-variant
splitst die in unicode/hernoeming en newline/quote/retirement/tab (2 en 4).
Dat demonstreert het nut van een onderscheidende proef, niet twee bewezen
oorzaken. Beide vergelijkingen blijven bij hetzelfde reparatievoorstel.
Bronblobs, SHA-256, fixturecommits, plannen en ruwe waarnemingen staan lokaal in
`.release/cure/causal-signals-real.json`; reproduceerscript:
`.release/cure/causal-signals-real.cjs`. Dit is een nieuwe meting van geëxporteerde
functies, geen volledige herkwalificatie van de historische repository. De
schijfruimte laat hier geen volledige extra repositoryworktrees toe.


### Integratie na externe merge #834

Tijdens deze kwalificatie verschoof main naar
`152d98cbaf051a372a3237a26946bea315f765fb`. De eerdere voorbereidingsronde
werd ONGELDIG door de gewijzigde basis en telt niet als geslaagd. De 1052
gewijzigde bestanden zijn geïntegreerd; zes conflicten betroffen uitsluitend
registers. Beide historische mutatiesets zijn behouden, zonder nieuwe meting
te suggereren. De overige afgeleide registers volgen hun bestaande producenten.
De CURE-patroonbronnen en bijbehorende toetsen zijn bytegelijk gebleven.

Na de merge slagen 495 gecombineerde CURE-, Envelope-, voorbereidings-,
workflow- en replaytests op Node 26.15.1 zonder skips
(`.release/cure/causal-signals-integrated.tap`). Een nieuwe volledige
kandidaatvoorbereiding blijft afzonderlijk vereist. Deze integratiedekking is
geen volledige inhoudelijke heraudit van alle productwijzigingen uit #834.


### Geladen meetbron blijft de bron van de uitvoerder

Vergelijking, historie en reparatierecepten legden hun `uitvoerderHash` bij iedere
aanroep opnieuw vast vanaf schijf. CommonJS kan echter de eerder geladen code
blijven uitvoeren. Daardoor kon een gewijzigde bron een nieuwe identiteit in het
rapport krijgen terwijl nog de oude uitvoerder draaide.

De bestaande drie uitvoerders leggen hun identiteit nu bij module-initialisatie
vast en controleren vóór Git-werk of proefuitvoering of de bron nog overeenkomt.
Bij verschil stoppen ze met de opdracht een nieuw proces te starten. De bestaande
eindcontrole tegen wijzigingen tijdens een meting blijft behouden. Een vers
proces kan de nieuwe bron normaal laden en opnieuw kwalificeren. Geen nieuwe
loader, runtime, register of bronveld is toegevoegd; geen productcode verwijderd.

Zes tegenproeven reproduceerden de fout op de vorige bron: 108 groen en zes rood.
Na reparatie slagen 149 gecombineerde vergelijking-, historie-, transformatie-,
retirement- en semantiektests op Node 26.15.1 zonder skips. Ze toetsen wijzigingen
vóór de eerste aanroep en tussen twee aanroepen, weigering vóór Git en een nieuw
proces dat wel de nieuwe bronidentiteit rapporteert. De tests wijzigen uitsluitend
geïsoleerde kopieën van de uitvoerders; de repositorybron blijft tijdens metingen
vast. Bewijs: `.release/cure/loaded-source-before.tap` en `loaded-source-after.tap`.

Dit is een controle op de levensduur van deze drie geladen modules. Het is geen
attestatie tegen een vijandige host, gemanipuleerde moduleloader of wijziging die
tussen controles wordt aangebracht en teruggedraaid. De volledige transitieve
afhankelijkheidssluiting is hiermee niet opnieuw gekwalificeerd. Onafhankelijke
beoordeling en de resterende CURE-vermogens blijven afzonderlijk nodig.


De bestaande mutatiemotor kwalificeerde op broncommit
`ecc587ff1` alle drie de regressies zonder skips: vergelijking 58 groen / 2 rood
onder mutatie / 58 groen na herstel; historie 28/2/28; transformatie 28/2/28.
De mutant herstelt precies de per-aanroep-bronidentiteit. `MUTATIES.json` verwijst
naar deze nieuwe, brongebonden uitslagen. Oudere patroon-, budget- en
herstelmutaties blijven historische metingen in Git; de gewijzigde bronhashes
maken daarvan geen nieuwe kwalificatie van deze bron.


### Eén invoerbeeld per uitvoering

De drie asynchrone uitvoerders lazen het oorspronkelijke plan of recept ook na
het wachten op proefprocessen. Een aanroeper kon daardoor tijdens uitvoering
kandidaten, garanties, budget of metadata wijzigen; zelfs opgeleverde rapporten
deelden nog geneste objecten met die invoer. De rapporthash kon zo een andere
opdracht beschrijven dan de aanvankelijk gevalideerde opdracht.

Vergelijking, historie en transformatie maken nu vóór validatie een diepe kopie
met de bestaande Node-functie `structuredClone`. Validatie, uitvoering en
rapportage gebruiken hetzelfde eigen invoerbeeld. De kopieertijd valt binnen
het oorspronkelijke budget. Het object van de aanroeper wordt niet bevroren;
wijzigingen eraan wijzigen geen lopende proef of opgeleverd rapport. Geen
nieuwe laag, registratie of productrefactor is toegevoegd.

Zes tegenproeven zakken op de vorige bron (114 groen, zes rood). Na reparatie
slagen 155 gecombineerde instrumenttests op Node 26.15.1 zonder skips, inclusief
historie over een batchgrens en veranderingen tijdens en na uitvoering.
Bewijs: `.release/cure/input-snapshot-before.tap` en `input-snapshot-after.tap`.
Dit kwalificeert de bestaande JSON-opdrachten en hun objectlevensduur; geen
vijandige JavaScript-getters, gedeeld geheugen of externe onafhankelijke
beoordeling. De overige open CURE-vermogens blijven open.


Gerichte mutaties op `1c0fc9c97` bewaken vergelijking (60 groen / twee rood /
60 groen) en transformatie (30/1/30). De eerste historiedeclaratie verwachtte
een hashfout, maar de gerepareerde vergelijker weigerde al de gewijzigde omgeving
bij de volgende batch. Die ronde blijft als onvolledig bewijs bewaard. Met de
specifieke rapport-aliasfout als verwacht tegenvoorbeeld kwalificeert dezelfde
historiebron op `59a45b629` met 30/2/30, zonder skips of normwijziging.
`MUTATIES.json` volgt de nieuwe bronbinding; oudere bronmutaties blijven historisch.


### Gecontroleerde oorzaakproef binnen de bestaande vergelijking

Een gezamenlijk foutpatroon is nog geen gecontroleerd experiment. De bestaande
vergelijker accepteert nu optioneel `oorzaakproef` in hetzelfde plan:

```json
{
  "hypothese": "De ingreep herstelt de genoemde garanties in beide gemeten contexten.",
  "ingreep": "kandidaat-a",
  "context": "kandidaat-b",
  "combinatie": "kandidaat-ab",
  "garanties": ["correctheid"]
}
```

De drie rollen verwijzen naar de drie bestaande kandidaat-ID's. De basis is de
vierde variant. De hypothese staat vóór uitvoering vast en gebruikt uitsluitend
geplande garanties. De ingreep en context moeten niet-lege, disjuncte wijzigingen
van Git-objecten zijn. De combinatie moet over de volledige boom exact dezelfde
ingreep plus context zijn, inclusief toevoegingen, verwijderingen en modes.
Overlapping, een ontbrekende rol of verborgen derde wijziging stopt de opzet
vóór proefprocessen. Geen extra werkboomsoort, motor, opslag of nieuw budget.

Alle vier varianten worden tweemaal gemeten met hetzelfde gepinde instrument.
`ONDERSTEUND_BINNEN_PROEF` vereist voor iedere opgegeven garantie FAIL op basis
en context, en PASS op ingreep en combinatie. Een volledig bekend ander patroon
heet `WEERLEGD`; ontbrekend, onbekend, instabiel, verouderd of overbudget bewijs
heet `ONVOLDOENDE_BEWIJS`. Zonder deze optionele opzet is `oorzaakproef` null.
De bestaande kandidaatkeuze en niet-saldeerbare garanties blijven apart gelden.

Dit is een gecontroleerd broncontrast, geen bewijs dat een bestand de enige
werkelijke oorzaak bevat. De twee contexten zijn geen algemene of statistische
dekking. Semantische afhankelijkheid tussen bestanden kan blijven bestaan;
het instrument, de hypothese en de toepassingsgrenzen vragen onafhankelijke
beoordeling. `causaleConclusie: false` blijft daarom expliciet. Het resultaat
geeft geen automatische transformatie-, consolidatie- of mergebevoegdheid.

De eerste veertien tegenproeven waren rood op de oude vergelijker. Twee fixtures
bleken daarna binnen dezelfde seconde identieke commitobjecten te kunnen maken;
unieke fixtureberichten herstellen die opstelling zonder normen te versoepelen.
Daarna slagen 172 gecombineerde instrumenttests op Node 26.15.1 zonder skips,
inclusief rolvolgorde, verwijderde objecten en budgetuitputting na meting.
Bewijs: `.release/cure/causal-contrast-before.tap`, `causal-contrast-after.tap`
(de bewaarde fixturefout) en `causal-contrast-final.tap`.


De echte padreproductie gebruikt bytegelijke `basis.js` en `invoerspoor.js` uit
`64d5f345c` en `7b2149459`, met een gepind afgeleid padinstrument. Alleen de
NUL-reparatie en een afzonderlijk `core.quotePath`-contextbestand verschillen.
Tab/newline/quote/retirement ondersteunen het verwachte contrast in beide
contexten. De Unicode-hypothese wordt weerlegd doordat de contextwijziging alleen
al die garantie kan herstellen. Bronherkomst, plan en alle metingen staan in
`.release/cure/causal-contrast-real.json`; geen volledige productkwalificatie.

De bestaande mutatiemotor kwalificeert op `2f1005e56` de exacte combinatiecontrole:
77 groen, twee fouten wanneer die controle ontbreekt, 77 groen na herstel,
zonder skips. `MUTATIES.json` bindt dit aan de gemeten bron en toets. De
instrument-, budget- en invoercontroles blijven actief; oudere mutatieuitslagen
blijven aan hun historische bron gebonden.


Een aanvullende API-tegenproef vond dat een array met een ontbrekende positie
geen werkelijke garantie bevat, maar door `Array.some` kon worden overgeslagen.
De oorzaakopzet inspecteert nu ook die posities en weigert de invoer. De fout is
apart gereproduceerd (`causal-contrast-sparse-before.tap`); de volledige set telt
nu 173 geslaagde tests zonder skips (`causal-contrast-complete.tap`). Deze
bronwijziging vereist nieuwe gerichte mutatiebinding en een verse padreproductie.


Op de aangescherpte bron `13a13838d` zijn beide historische padcontrasten opnieuw
uitgevoerd met dezelfde uitkomsten. De verse gerichte combinatie-mutatie meet
78 groen / twee rood / 78 groen, zonder skips; dit is de huidige binding in
`MUTATIES.json`. De eerdere 77/2/77-ronde blijft historisch bewaard.


### Bronbinding van de gedeelde Git-boomlezer

De CURE-uitvoerders bewaakten hun eigen geladen bron, maar niet de gedeelde
`ci-beleidsgrens`-lezer die de Git-objecten levert. Een wijziging na laden kon
daardoor onzichtbaar blijven bij de kwalificatie. De bestaande lezer levert nu
zijn bij module-initialisatie vastgelegde hash en actuele bronvaliditeit.
Vergelijking en reparatierecept controleren die binding vóór uitvoering en bij
het eindbesluit. Dit werkt ook wanneer de lezer al vóór de uitvoerder in de
CommonJS-cache stond. Ontbrekende of onleesbare lezerbron is ongeldig.

Rapporten bewaren `bronLezer` met de geladen hash en validiteit. Een gewijzigde
lezer trekt voorstellen, behoudsclaims en oorzaakonderzoek in; de bestaande
historie ontvangt dezelfde ongeldige vergelijking en levert geen herstelkennis.
Een nieuw proces kan het gewijzigde bronbeeld expliciet laden en opnieuw meten.
Dit is geen onafhankelijke goedkeuring, bescherming tegen een vijandige loader
of volledige transitieve attestatie van Node, Git en alle runtimeafhankelijkheden.
Wijziging en herstel tussen de controlepunten worden hiermee niet bewezen.

Zeven nieuwe tegenproeven falen op de oude code. Na de reparatie slagen 195
gecombineerde vergelijkings-, historie-, transformatie-, retirement-, semantiek-
en beleidsgrenstests op Node 26.15.1 zonder skips. De tests gebruiken geïsoleerde
modulekopieën en synthetische repositories; er zijn geen productgegevens of
productcode gewijzigd. Schuldreductie: de onzichtbare lezerwijziging wordt
geweigerd. Consolidatie: dezelfde lezer en dezelfde vergelijking blijven de
bron voor alle drie uitvoerders. Retirement: geen relevante productverwijdering
binnen deze bronbindingsreparatie; geen geforceerde refactor.


Gerichte mutaties op broncommit `7cb7f461b`: de gedeelde lezercontrole uitschakelen
geeft 82 groen / vier rood / 82 groen; de vroege receptcontrole verwijderen geeft
32 groen / twee rood / 32 groen, steeds zonder skips. De bestaande mutatiemotor
registreert beide bron- en testhashes in `MUTATIES.json`; artefacten staan in
`../cure-reader-binding-proof/`. Oudere uitvoerdermutaties blijven historische
metingen en gelden niet automatisch voor deze gewijzigde bronbeelden.


### Van oorzaakproef naar herbruikbaar reparatierecept

Een `rtg-herhaaltransformatie-v1`-recept kan nu in `oorzaakproef` een volledig
bestaand `rtg-herhaalvergelijking-v1`-plan met vier-variantenopzet opnemen.
De uitvoerder vertrouwt geen aangeleverd oud bewijsrapport: hij voert deze proef
opnieuw uit vóór kandidaatopbouw. De basis moet `voor` zijn, de ingreep moet
`na` zijn, de hypothese moet de oorzaakbeschrijving van het recept zijn, en het
gepinde instrument, de garanties en maten moeten overeenkomen. De volledige
bronwijziging van de onderzochte ingreep moet exact de receptpaden omvatten;
een deelpatch erft niet het bewijs voor een grotere reparatie.

Alleen `ONDERSTEUND_BINNEN_PROEF` laat deze extra poort passeren. `WEERLEGD`,
`UNKNOWN`, instabiliteit of uitgeput budget geeft `NIET_TOEPASSEN`, zonder
reparatiekandidaat en met de negatieve meting in `oorzaakbewijs`. Daarna blijft
voor een toegelaten recept de gewone reparatievergelijking verplicht, inclusief
bronvoorwaarden, gedrag, vijfvoudig retirementbehoud waar vereist en veilige
opruiming. De oorzaakproef krijgt het resterende oorspronkelijke receptbudget;
haar eigen planbudget wordt niet als extra budget gebruikt. Ook de latere
reparatievergelijking krijgt uitsluitend de resterende tijd.

Bestaande recepten zonder deze extra proef blijven begrensde voorstellen en
rapporteren expliciet `oorzaakbewijs: null`. Een oorzaakbeschrijving alleen is
geen oorzaakbewijs. De nieuwe koppeling is geen algemene causale kwalificatie,
AST-generalisatie, optimale kandidaatkeuze, onafhankelijke goedkeuring of
bevoegdheid tot toepassing in de aanroepende checkout. Het bewijs geldt voor
het onderzochte broncontrast; gedrag op de actuele receptbasis wordt apart
opnieuw gemeten.

Twaalf nieuwe tegenproeven falen op de oude code. Met aanvullende grensgevallen
slagen 196 vergelijkings-, historie-, transformatie-, retirement- en
semantiektests op Node 26.15.1 zonder skips. De bestaande kleine Git-reproductie
is opnieuw gebruikt met bytegelijke historische RTG-padmodules, geverifieerd
tegen hun oorspronkelijke commits. De ondersteunde NUL-hypothese geeft na
acht oorzaakmetingen en vier reparatiemetingen een voorstel. De strengere,
weerlegde Unicode-hypothese geeft geen reparatiekandidaat. Bronnen, recepten en
uitvoer staan in `.release/cure/causal-recipe-real.json`; geen volledige
historische repositorykwalificatie of productiegegevens.

Schuldreductie: een opgegeven oorzaakproef kan niet meer worden genegeerd.
Consolidatie: bestaande vergelijking en receptuitvoerder vormen één begrensde
cyclus zonder nieuwe motor of registratie. Retirement: geen productverwijdering
binnen deze koppeling; de bestaande verwijdergaranties blijven gelden.


De gerichte mutatie schakelt uitsluitend de oorzaakweigering uit. Op broncommit
`f3bd8f2e3` meet de bestaande mutatiemotor 48 groen / drie rood / 48 groen,
zonder skips: weerlegging, onbekend bewijs en budgetuitputting worden ontdekt.
De brongebonden registratie staat in `MUTATIES.json`, met artefacten in
`../cure-causal-recipe-proof/`. Eerdere transformatie-mutaties blijven
historische kwalificaties van hun eigen bronbeelden.

### Hergebruik van de padreparatie in mutatiebewijs

Dezelfde probleemklasse is aangetroffen in `mutationproof-capture.changes`: twee
lokale Git-aanroepen trimden uitvoer en splitsten bestandsnamen op regeleinden.
Daardoor kon de registratie gewijzigde, verwijderde of ongevolgde bronbestanden
met bijzondere namen verkeerd benoemen. Dit is nieuw ontdekte bestaande schuld,
geen door deze wijziging geïntroduceerde regressie.

De registratie gebruikt nu `basis.gewijzigdePaden`, met ongevolgde paden en
zonder rename-vouwing. Zo blijven beide kanten van hernoeming zichtbaar. De
bestaande capture blijft een verdwenen bron weigeren. Exacte padnamen,
inhoudshashes, symlinkweigering en de uitsluiting van alleen `MUTATIES.json`
blijven behouden. Twee lokale padlezingen verdwijnen; geen nieuwe lezer,
architectuurlaag of schuldregister.

Tien nieuwe toetsen gebruiken echte tijdelijke Git-repositories voor index-,
werkboom- en ongevolgde wijzigingen, beide quotePath-instellingen, tabs,
regeleinden, aanhalingstekens, Unicode, randspaties, pathspec-tekens, hernoeming,
verwijdering, ongewijzigde bron en symlinks. Een grensproef levert ongeldige
UTF-8-padbytes aan de bestaande lezer. Acht toetsen faalden vóór de reparatie;
na de reparatie slagen alle twaalf capture-toetsen. De bestaande VM-protocolproef
laadt de echte gedeelde lezer met een procesfixture; hij simuleert PostgreSQL
en Redis en is geen containerintegratiebewijs. De gecombineerde vijf bestaande suites
slagen met 31 toetsen op Node 26.15.1, zonder skips.

De voorafgaande Envelope-inspectie valideert haar brongebonden beoordelingen,
maar meldt `INSUFFICIENT_CONTEXT`: de algemene architectuurindex dekt de
HTTP-afhankelijkheden niet volledig en een PR-snapshot ontbrak. Deze stand is
behouden in `.release/cure/mutation-path-preflight.json`, niet als groen
gepresenteerd. De huidige open PR-bestanden zijn apart op de geraakte
codepaden gecontroleerd; er was geen overlap. Volledige CI en onafhankelijke
beoordeling blijven afzonderlijk nodig.

Dit is een gekwalificeerde extra variant van de bestaande padreparatie, geen
algemene AST-immuniteit. Onderzoek naar een AST-regel vond ook wrapperaanroepen
waarvan de betekenis niet uit een tekstpatroon vaststaat. Er is daarom geen
onbewezen brede blokkeerregel toegevoegd. Overige Git-padlezers blijven
onderzoekssignalen totdat hun gedrag afzonderlijk is beproefd.

Gerichte mutatie op `b3bf8c87e`: 12 groen / zeven rood / 12 groen, zonder
skips. De mutatie splitst de door de gedeelde lezer ontvangen paden opnieuw
op regeleinden. De echte Git-proeven ontdekken het verlies van padidentiteit;
de canonieke mutatiemotor bindt bron, test, ruwe uitvoer en herstel in
`MUTATIES.json`. Dit bewijst regressiegevoeligheid binnen deze capture-scope,
geen algemene correctheid van alle Git-consumenten.

### Gecontroleerde uitbreiding naar gevolgde bestanden en secret-scan

Het alleen-lezen AST-onderzoek bekeek 920 gevolgde scripts, zonder parsefouten,
en vond drie directe ketens met Git-indexpaden en regelsplitsing: `geheimen`,
`invoerijking` en `schermfunctie`. Dit is begrensde syntactische herkenning,
geen complete alias- of gegevensstroomanalyse. De signalen zijn afzonderlijk
van bewezen schuld vastgelegd in de tijdelijke onderzoeksuitvoer.

Een echte tijdelijke Git-repository bevestigde vervolgens dat de bestaande
geheimenscanner `schoon` meldde bij een synthetisch sleutelpatroon in een
gevolgd bestand met een regeleinde in de naam. Er zijn geen echte geheimen
gebruikt of uitgelezen. Van twintig nieuwe grens- en gedragstoetsen faalden
er veertien vóór de reparatie, waaronder de nog ontbrekende gedeelde API.

`basis.gevolgdePaden` leest nu de Git-index via dezelfde UTF-8-strikte,
NUL-gescheiden procesgrens als `gewijzigdePaden`. Optionele scopes zijn
letterlijke Git-paden; ontbrekende terminators, lege records en onleesbare
padbytes worden geweigerd. De decoder is binnen `basis` gedeeld, zonder
nieuwe laag of dependency. Drie lokale indexlezingen zijn vervangen. De
geheimenscanner behoudt zijn patronen, bestandsuitsluitingen en expliciete
CLI-selectie. De scherminventaris behoudt zijn `public`/`server`-scope en
bestandstypefilter; de invoerijking behoudt haar bestaande selectieregels.

De twintig nieuwe toetsen beproeven synthetische geheimen én veilige inhoud,
beide quotePath-instellingen, acht naamvarianten, gevolgde versus ongevolgde
bestanden, CLI-selectie, uitsluitingen, letterlijke scopes en beschadigde
paduitvoer. Samen met de bestaande invoerspoor-, deltapoort- en capturetoetsen
slagen 96 toetsen op Node 26.15.1 zonder skips. Dit kwalificeert padselectie en
de onderzochte scannergevallen; geen volledige geheime- of semantische dekking.

De eerdere kandidaatvoorbereiding wachtte nog op een ander proces en is door
ons gestopt vóór eigen uitvoering; zij telt niet als groene ronde. De
voorafgaande broninspectie voor deze uitbreiding blijft onvoldoende algemene
context melden. De verse PR-snapshot toont uitsluitend overlap in het
canonieke `MUTATIES.json`, niet in de gewijzigde code; registerhistorie moet
bij integratie behouden blijven. De uiteindelijke kandidaat vraagt opnieuw
volledige voorbereiding, normmeting en GitHub CI.

Gerichte herkwalificatie op `5f5db1eba`: capture 12 groen / zeven rood /
12 groen; geheimenscanner 20 groen / drie rood / 20 groen, zonder skips.
Beide mutaties brengen regelsplitsing terug na de gedeelde padlezer. De
scanner-mutatie wordt door de synthetische lekgevallen gedetecteerd. De
canonieke mutatieregistratie bewaart de nieuwe bronbinding; de vorige
capture-meting blijft historisch beschreven.


## Onvolledige geheimenscan wordt geen schoon bewijs

De scanner sloeg iedere leesfout stil over. Acht nieuwe tegenproeven op
`40caf2971` bevestigen dat ontbrekende invoer, een werkboomverwijdering,
symlinks, een directory en een geïnjecteerde leesfout geen betrouwbaar oordeel
opleveren; een FIFO bleef bovendien wachten tot de testtimeout. De oude ronde
blijft bewaard in `.release/cure/secret-read-before.tap` (spec-uitvoer ondanks
bestandsnaam): twintig groen, acht rood.

De bestaande scanner opent nu een reguliere bron via één descriptor, zonder
de laatste symlink te volgen en zonder op een FIFO te blokkeren. Ongelezen
invoer wordt afzonderlijk gemeld en geeft exit 2, ook wanneer elders een patroon
is gevonden. Een volledig gelezen scan met een patroon behoudt exit 1. De
foutmelding bevat geen inhoud of foutbericht van de bron. Een verwijdering in
de werkboom blijft onbekend zolang het bestand in de Git-index staat; na
vastlegging van de verwijdering behoort het niet meer tot die indexselectie.
De bestaande patroon-, lockfile- en binaire uitsluitingen blijven gelijk.

104 gecombineerde scanner-, pad-, invoerspoor-, delta- en capturetoetsen slagen
zonder skips op Node 26.15.1 (`.release/cure/secret-read-after.tap`). Dit is
begrensde bescherming tegen onterecht schoon verklaarde metingen, geen algemene
geheimendekking, bestandssysteemsandbox of garantie tegen gelijktijdige
inhoudswijziging. De voorafinspectie meldt onvoldoende algemene architectuur-
en HTTP-toetscontext; volledige CI blijft nodig. Geen relevante productlaag
kan door deze reparatie worden samengevoegd of verwijderd; alleen het
misleidende succespad vervalt. Onafhankelijke examens en langetermijneffecten
blijven afzonderlijke, open onderdelen van CURE.

Gerichte terugplaatsing van het stille overslaan op `ff1a7b046` levert 28 groen,
acht rood en opnieuw 28 groen op, zonder skips of timeouts. De bron, toets,
runtime en meting zijn gebonden in `MUTATIES.json` en
`../cure-secret-read-proof/`. Deze meting is een instrumentproef, geen
onafhankelijke goedkeuring van CURE.


## Actuele architectuurinvoer en gecontroleerd niet-verwijderen

De heraudit op `83c0b241c` vond 2124 gewijzigde invoeren voor SYMBOLEN en
3178 voor AANROEPGRAAF. Beide bestaande registers zijn in een geïsoleerde
worktree opnieuw opgebouwd via hun bestaande producenten, met invoersporen;
KERNHERKOMST is vóór de aanroepgraaf opnieuw gemeten. Geen nieuwe graaf,
parser, norm of runtime is toegevoegd. Dezelfde resultaten zijn geïntegreerd
op `e2ab8272e` en daar opnieuw op versheid gecontroleerd: beide actueel.

De symboolmeting leest 6883 van 7224 bestanden: 33612 symbolen en 11038
require-kanten. De 341 niet-gelezen bestanden zijn bundelfragmenten, geen
weggeschreven parsefouten. De aanroepgraaf meet 216810 aanroepen en 38891
kanten in 5673 serverbestanden; 158404 aanroepen blijven niet herleid en
125 doelen zijn niet vast te stellen. Die onbekenden blijven zichtbaar.
Dit is een actuele statische inventaris, geen volledig semantisch begrip.
ROUTEBRON, ontbrekende TOETSROUTES en overige registers met onbekende
versheid zijn hiermee niet gekwalificeerd.

De bestaande keuring meldt nul `stuk`, drie `scheef` en 347 `beter`-signalen.
Twee `scheef`-signalen betreffen de expliciete Care-adapters `health-vault.js`
en `intakecommit.js`. Hun bron, testgebruik en `docs/care.md` tonen een
expliciete aansluiting zonder productiebedrading: geen bewijs dat verwijdering
veilig is. Het derde betreft de omvang van `server/server.js`, door README
bewust ongedeeld gehouden wegens volgordegevoelige bedrading. Geen van deze
signalen leidt daarom automatisch tot codeverwijdering of consolidatie.

53 gecombineerde architectuur-, preflight- en instrumenttoetsen slagen zonder
skips na integratie. Bronnen, aantallen en het niet-wijzigen-oordeel staan in
`.release/cure/intelligence-assessment.json`; de proefuitvoer staat in
`intelligence-integrated-tests.tap`. Dit kwalificeert de gebruikte invoer en
begrensde controles, niet alle 22 CURE-vermogens of onafhankelijke goedkeuring.


De volledige voorbereiding van `3d7cf916b` slaagde op negentien poorten maar
zakte in de registerpoort: 876 van 878 toetsen slaagden, twee Loop Fabric-
projecties liepen achter omdat zij SYMBOLEN lezen. De mislukte ronde
`d0f1628e-d9f5-4e59-a4e5-96f9e7104c61` blijft bewaard. COVERAGE en
EXECUTION-MATRIX zijn daarna via hun bestaande producenten vernieuwd;
alle zes gerichte coverage/execution-toetsen slagen. Geen beleid, norm of
productbron is voor deze correctie veranderd. Deze gerichte ronde vervangt
niet de vereiste volledige voorbereiding van de volgende kandidaat.


## Historisch onderzoek langs echte mergeouders

Een historieplan kan nu expliciet `afstamming: "alle-ouders"` kiezen. Zonder
keuze blijft de bestaande lineaire eis gelden. De bestaande Git-lezer selecteert
maximaal 24 vervolgcommits topologisch tussen de vastgezette basis en het einde.
Iedere ouder moet de basis zijn of een eerder opgenomen commit; een zijouder
vóór/buiten de basis, onvolledige afstamming, dubbele ouderrecords en een
onbekende modus worden geweigerd. Geen nieuwe geschiedenis- of architectuurgraaf
is toegevoegd: het rapport benoemt de al bestaande Git-ouderrelaties.

De bestaande vergelijker meet iedere commit met hetzelfde gepinde instrument,
dezelfde scope, dubbele metingen en hetzelfde totaalbudget. Overgangen worden
per echte ouderkindrelatie gerapporteerd. De volgorde waarin twee zijtakken zijn
opgesomd wordt nooit een verzonnen gedragsovergang. Bij vertakkingen blijft
`herstelverloop` leeg met een expliciete grens: één lineaire behoudsreeks is daar
niet vastgesteld. Onbekend, onstabiel, gewijzigd, buiten scope of onvolledig
bewijs levert ook geen overgangs- of oorzaakkennis op. Dit is gemeten gedrag,
geen bewijs dat een merge of een specifieke ouder de oorzaak is.

Elf nieuwe gevallen falen vóór implementatie; een aanvullende tegenproef vangt
ook dubbel aangeboden ouderrecords. Daarna slagen 208 gecombineerde historie-,
vergelijkings-, transformatie-, retirement- en semantische tests zonder skips.
De echte Git-fixtures toetsen onder meer diamanten, een onbekende/crashende
zijtak, teruggedraaide scopewijziging, ongemeten ouders, behoud van lineair
herstelgedrag en CLI-gebruik. Zie `.release/cure/history-parents-*.tap`.
De voorafinspectie houdt algemene architectuur- en HTTP-toetscontext expliciet
onvoldoende; volledige kandidaatvoorbereiding en CI blijven afzonderlijk nodig.


Een geïsoleerde mergeproef op `734b96530` gebruikt bytegelijke historische
RTG-padmodules uit `64d5f345c` en `7b2149459`, plus het eerder gepinde
quotePath-instrument. Zij meet vier commits, vier echte ouderkanten en acht
proefuitvoeringen. Basis: 2/8 garanties; reparatie: 8/8; contextwijziging: 4/8;
merge: 8/8. Alleen de echte ouderovergangen worden gerapporteerd; er ontstaat
geen lineaire behoudsclaim. De bewijsmap is `../cure-history-parents-fixture/`,
het verslag `.release/cure/history-parents-real.json`. Dit is geen volledige
historische RTG-runtimekwalificatie of onafhankelijk examen.

Gerichte terugplaatsing van de foutieve overgang naar de vorige opgesomde
commit geeft op dezelfde bron 43 groen, één rood en opnieuw 43 groen, zonder
skips of timeouts. `MUTATIES.json` en `../cure-history-parents-proof/` bewaren
de bron-, toets- en runtimebinding. De negatieve proef bewaakt dat een zijtak
niet als ouder van een andere zijtak wordt behandeld.


### Documentprojecties in dezelfde voorbereidingspoort

De volledige remote toets op kandidaat `20029b66ea2bd7ad9d0e33bbdad89e80fc2af70c`
vond 47 achterlopende gemarkeerde getallen in `CODE.md` en
`DOCUMENTENKAART.md`. De architectuurregisters waren vernieuwd, maar hun
proza-projecties nog niet. De eerdere twintig groene lokale poorten bewezen
dat onderdeel dus niet. De fout blijft als mislukte kwalificatie bewaard.

`scripts/getallen.js` vernieuwt uitsluitend de bestaande getalmerktekens.
Een bytevergelijking buiten die merktekens bevestigt dat de overige tekst gelijk
blijft, ook in de documenten die open PR's #826 en #836 raken. De bestaande
`test/getallen.test.js` draagt nu de bestaande registercontrolemarkering,
zodat `registerklopt` hem ook tijdens lokale voorbereiding uitvoert. Geen nieuwe
poort, generator, handmatige telling of versoepelde norm is toegevoegd.

Lokale reproductie: zes getallentoetsen, waarvan één rood op de oude documenten.
Na canonieke regeneratie slagen alle dertien getallen- en registerselectietoetsen,
zonder skips. De geselecteerde voorbereidingslijst bevat de getallentoets.
Deze verbetering bewaakt gemarkeerde getallen; los ingetypte getallen en algemene
documentsemantiek vallen buiten deze dekking. Algemene preflight-context bleef
onvoldoende en onafhankelijke goedkeuring wordt niet geclaimd.


### Schuldportefeuille: brongebonden onderzoeksvolgorde

`node scripts/bewijsschuld.js --plan=BESTAND --json` maakt een alleen-lezen
projectie over `BEWIJSSCHULD.json`. Het plan heeft formaat `rtg-schuldplan-v1`,
de SHA-256 van de exacte registerbytes en 1–100 taken. Iedere taak bevat `id`,
`posten` (bestaande open post-id's), `prioriteit`, `vereist` (taak-id's), `paden`
(letterlijke relatieve paden) en een verklaarde `reden`. De zeven prioriteiten
zijn `geld-data`, `veiligheid-privacy`, `bewijs`, `herstelbaarheid`,
`architectuur`, `onderhoudbaarheid` en `vereenvoudiging`.

Noodzakelijke voorwaarden erven de hoogste prioriteit van afhankelijke taken.
Een topologische volgorde respecteert eerst die voorwaarden en daarna de
prioriteit; id's beslissen gelijke gevallen deterministisch. Een onbekende
telling blokkeert de betrokken taak en afhankelijke taken; het gehele verslag
houdt dan een uitvoervolgorde achter. Niet-geselecteerde posten, nultellingen en
methodegrenzen blijven zichtbaar. De voorraad wordt niet opgeteld of afgelost.
Exacte pad- en postoverlap wordt vermeld; geen overlap bewijst geen isolatie.

Verkeerde bronbinding, cycli, ontbrekende taken, dubbele verwijzingen,
methodegrenzen als reparatiedoel en ongeldige invoer worden geweigerd. Plan en
register zijn maximaal 1 MiB, regulier en leesbaar als UTF-8. De lezer weigert
symlinks, directories en FIFO's. De eigen uitvoerder wordt voor en na de
invoersnapshot gecontroleerd; dit is geen transitieve runtime-attestatie.
`--vastleggen` is niet combineerbaar met deze leesmodus. Registerversheid,
causaliteit, kosten/baten, semantische onafhankelijkheid en onafhankelijke
beoordeling worden niet uit een geldig plan afgeleid. Het verslag geeft nooit
uitvoerings- of parallelle toestemming.

De 33 gerichte planproeven en negen bestaande schuldproeven slagen zonder skips.
Een aparte rode tegenproef bracht een ontbrekende broncontrole ná de
invoersnapshot aan het licht; na herstel wordt die bronverandering geweigerd.
De registerproef gebruikt vier bestaande posten en laat de volledige resterende
voorraad zichtbaar. De afhankelijkheid tussen objectketenonderzoek en een
objectpoorthermeting is daarin een onderzoeksverklaring, geen bevestigd causaal
verband. Zie `.release/cure/portfolio-*.json` en `portfolio-final-tests.tap`.
Er is geen tweede schuldregister, reparatie-uitvoerder of productruntime
bijgekomen. Algemene portfolio-optimalisatie en onafhankelijke kwalificatie
blijven open; lokale toetsuitslagen vervangen geen kandidaatvoorbereiding of CI.


De bestaande gerichte mutatiemotor kwalificeert de prioriteitsbewaking op
`95cb8347c`: 33 proeven groen, twee asserties rood bij het uitschakelen van
prioriteitsovererving, en na herstel opnieuw 33 groen, zonder skips of timeouts.
`MUTATIES.json` en `../cure-portfolio-proof/` bewaren de exacte bron-, toets- en
runtimebinding. Dit bewijst gevoeligheid voor deze fout, niet de juistheid van
de door een gebruiker verklaarde prioriteiten of afhankelijkheden.


### Permanente AST-signalen en zelfcontrole van de scanner

De bestaande AST-scan meldde parserfouten hard, maar verborg een uitzondering
uit een afzonderlijke controleregel met een lege uitslag. Een defect meetinstrument
kon zo bijdragen aan een groene scan. Een crash of ongeldige regeluitvoer geeft nu
één harde `regel-uitvoering`-bevinding per defecte regel en bestand. Andere
regels blijven actief. De diagnose bevat de regel-id, geen foutinhoud uit de
uitvoering. Alleen nul bevindingen (`null`, `undefined` of een lege array) en
arrays met niet-lege tekst zijn geldig; arrays met ontbrekende velden niet.
De bestaande CLI en CI wijzen een onvolledige scan met exit 1 af.

De eerdere losse Git-padanalyse woont nu als regel `git-paden-regelgewijs` in
`scripts/ast/regels.js`. Zij herkent directe aanroepketens met letterlijke
Git-padlijstargumenten en splitsing op LF, twee LF-escapevarianten of de getoetste
LF/CRLF-reguliere expressies. Ook NUL-uitvoer die vervolgens op LF wordt gesplitst
blijft zichtbaar. Variabele gegevensstromen, dynamische argumenten, importbindingen
en de betekenis van wrappers vallen buiten deze detectie. Het is een waarschuwing
en onderzoekssignaal: regelweergave kan legitiem zijn en een functienaam bewijst
geen padgebruik. De regel verklaart dus geen schuld en verleent geen
consolidatie- of reparatierecht. Bestaande padregressies blijven de harde
bescherming van de eerder gerepareerde functies.

Negen van de eerste zeventien nieuwe proeven faalden vóór implementatie. Een
aparte tegenproef bracht daarna de ongeldige array met een ontbrekend veld aan het
licht. Na herstel slagen alle 35 AST-, regel- en grenstests zonder skips. Daarbij
wordt de snelle grensanalyse over echte routes met de uitputtende tegenhanger
vergeleken. De volledige scan omvat 6.594 bestanden: nul fouten en twee bestaande
waarschuwingen voor dubbele objectsleutels; geen nieuwe Git-padsignalen in die
selectie. Dit is geen bewijs dat andere constructies geen onveilige padlezing
bevatten. Zie `.release/cure/immune-*.tap` en `immune-full-scan.log`.

Alle elf andere open PR's zijn met hun volledige beschikbare bestandslijsten op
deze vier bronpaden gecontroleerd; geen overlap aangetroffen in die momentopname.
De voorafgaande Envelope is geldig maar houdt algemene architectuur- en
toetscontext onvoldoende. Onafhankelijke kwalificatie blijft afzonderlijk nodig.


De bestaande mutatiemotor kwalificeert de harde afwijzing op `38d201b78`:
33 groen, twee rode asserties na het terugzetten naar een waarschuwing en opnieuw
33 groen na herstel. Geen skips of timeouts. `MUTATIES.json` en
`../cure-ast-immunity-proof/` bewaren bron-, toets- en runtimebinding. Dit is
gevoeligheid voor deze terugval, geen onafhankelijk examen van CURE.

## Budgetdeclaraties mogen niet stil verdwijnen (30 december 2026)

De bestaande Proof Envelope zette een niet-eindige opgegeven budgetwaarde om
naar `null`, dezelfde waarde als een niet-opgegeven grens. De CLI maakte van een
lege waarde of losse vlag bovendien nul of één. Daardoor kon de opgeslagen
opdracht een andere grens dragen dan de invoer. Dit is instrumentenschuld;
de reparatie blijft bij de bestaande Envelope en CLI.

Ongeldige API-budgetten worden nu vóór brononderzoek geweigerd. De validator
vereist de drie bestaande budgetvelden en weigert onbekende velden, verkeerde
typen, negatieve en niet-eindige waarden en getallen boven de veilige
JavaScript-getalgrens. Tokens moeten gehele getallen zijn. De optionele
`reviewMinutes` houdt menselijke beoordeling gescheiden van `minutes`, `tokens`
en `ciMinutes`; oudere v2-envelopes met de drie oorspronkelijke velden blijven
leesbaar. Null betekent onbekend, nul betekent een expliciete nulgrens.

De bestaande CLI kent `--budget-minutes`, `--budget-tokens`,
`--budget-ci-minutes` en `--budget-review-minutes`, elk met `=<getal>`.
Minuten mogen decimalen zijn, tokens alleen gehele decimale getallen. Lege,
tekstuele, dubbele en onbekende budgetopties stoppen met exit 2. Ook een
tokenfractie die numeriek naar een geheel getal afrondt en een positieve
minuutfractie die naar nul onderloopt worden geweigerd. Dit verandert geen
kwaliteitsnorm en verleent geen uitvoerbevoegdheid.

De eerste tegenproef gebruikte een te brede foutmatch: ook de naam van een
ontbrekende testmap kon het verwachte woord bevatten. Die controle is aangescherpt
tot de exacte budgetfout. Een herproef van de historische bronnen op `a4bee06e3`
geeft vervolgens 33 rode en twee geldige controles in 35 gerichte tests.
Twee aanvullende afrondingsproeven zakken vóór de aangescherpte tekstcontrole.
Na herstel slagen alle 86 Envelope-, kandidaat- en
CLI-tests, inclusief het echte CLI-proces met exit 2; geen skips. De voorafgaande
broninspectie is schema-geldig, maar meldt onvoldoende algemene architectuur-
en toetscontext. De volledige beschikbare lijsten van elf andere open PR's
tonen geen overlap op de vijf bronpaden. Dit zijn afzonderlijke momentopnamen,
geen onafhankelijke inhoudelijke goedkeuring.

**Dekking:** invoerintegriteit van budgetdeclaraties. Er is hiermee nog geen
gezamenlijke verbruiksmeter, reviewtijdmeting, accountbreed CI-budget of
automatische stop van alle ontwikkelactiviteiten bewezen. Die handhaving blijft
open; een geldig budgetobject is geen bewijs dat een opdracht binnen budget bleef.

De volledige CI op de voorafgaande kandidaat `a4bee06e3` faalt afzonderlijk op
de bestaande vooruitkijkvoorwaarde in `test/office-payroll-dekking.test.js`:
de NL-jaargang eindigt op 31 december 2026 zonder opvolger in de proefopstelling.
De drie overige workflows slagen. Geen jaargang, geldigheidsdatum, test of norm
is hiervoor gewijzigd; deze onderhoudsblokkade blijft zichtbaar. Een nieuwe
jaargang vereist eigen bronkwalificatie, geen kalenderverlenging voor groene CI.

De bestaande mutatiemotor kwalificeert de API-afwijzing op `fa5e02f23` met
29 groen, tien rode asserties en 29 groen na herstel. De CLI-tekstcontrole
kwalificeert op `bb6c89df3` met 24 groen, vier rode asserties en 24 groen.
Beide reeksen hebben geen skips of timeouts. De eerste CLI-declaratie verwees
naar een assertie ná de daadwerkelijke eerste fout en leverde daarom terecht
`onvolledig gericht bewijs`; die ronde is bewaard. De nieuwe declaratie bindt
dezelfde bron en tests aan de feitelijke exitcode-assertie. Bewijs blijft bij
`MUTATIES.json`, `../cure-budget-input-proof/` en
`../cure-budget-input-cli-proof/`; dit is geen onafhankelijk CURE-examen.

### Gezamenlijke middelen in de schuldportefeuille

De bestaande `bewijsschuld.js --plan=BESTAND` accepteert ook
`rtg-schuldplan-v2`. Naast de v1-velden bevat dit plan `middelen` met exact
`budget` en `verbruikt`; iedere taak heeft `reservering`. Elk van deze vectoren
bevat exact `rekenMs`, `tokens`, `reviewMs` en `ciMs`: een niet-negatief veilig
geheel getal of `null`. Tijd staat in milliseconden; nul is een echte grens.
Deze verklaring gebruikt geen impliciete conversie uit Envelope-minuten.

Alle taken, inclusief noodzakelijke voorwaarden, tellen mee. Er is geen saldering
tussen middelen of prioriteiten. Overschrijding geeft `BUDGET_OVERSCHREDEN`,
onbekende invoer `ONVOLDOENDE_CONTEXT`; beide leveren geen uitvoeringsvolgorde
en CLI-exit 2. De voorraad, restposten en alle taken blijven zichtbaar. Een reeds
bekende ondergrens boven het budget bewijst overschrijding ook wanneer ander
verbruik onbekend is. Onveilige sommen worden geweigerd. Gelijkheid past precies.

Het rapport noemt dit `VERKLAARD`, met `verbruikGemeten: false` en ongewijzigd
`uitvoeringToegestaan: false`. V1 blijft compatibel en meldt budgetten expliciet
als `NIET_BEOORDEELD`. Deze controle kwalificeert uitsluitend de samenhang van
opgegeven planningswaarden. Werkelijk gedeeld verbruik, betrouwbare token- en
reviewtijdmeters, actualiteit van verbruiksverklaringen en het stoppen van
lopende activiteiten blijven open. V1 is geen ingang voor budgetgoedkeuring;
ook een passend v2-plan verleent geen bevoegdheid en geen onafhankelijke
inhoudelijke goedkeuring. Er is geen nieuwe budgetmotor of schuldregistratie.

De gerichte planner- en schuldtests slagen samen met 63 tests zonder skips.
De tegenproeven vóór deze uitbreiding zijn bewaard in
`.release/cure/portfolio-budget-before.tap`; de herproef staat in
`.release/cure/portfolio-budget-tests.tap`. Dit is geen volledige kwalificatie
van de 22 CURE-vermogens.

De bestaande mutatiemotor kwalificeert de overschrijdingscontrole op `656aaea0b`
met 54 groen, zeven rode asserties en 54 groen na herstel. De onbekendheidscontrole
kwalificeert op `034e5a5f9` met 54 groen, vier rode asserties en 54 groen.
Geen skips of timeouts. Beide brongebonden reeksen blijven bewaard in
`../cure-portfolio-budget-proof/` en `../cure-portfolio-budget-unknown-proof/`.
De eerste gecombineerde declaratie is vóór uitvoering geweigerd omdat dezelfde
toets tweemaal voorkwam; daarop zijn afzonderlijke declaraties gebruikt.
Dit is instrumentkwalificatie, geen onafhankelijk beheerd CURE-examen.

Tijdens deze ronde is main gewijzigd naar `73f3a52c0` (PR #826). De remote
bronvoorbereiding van de vorige CURE-kandidaat faalde doordat de nieuwe hoofdlijn
geen voorouder was van de oude GitHub-mergekandidaat. De branch is lokaal
geïntegreerd; conflicterende afgeleide tellingen zijn via hun bestaande
producenten vernieuwd. De nieuwe hoofdlijn bevat payrollonderhoud, waaronder
een expliciet ongecontroleerde jaargang. Dat is geen door CURE gekwalificeerde
loonbron. Historische CI-uitkomsten blijven bij hun oorspronkelijke kandidaat.

## Bewijshergebruik en gewijzigd zoekpad — 30 december 2026

De voorbereiding bond `NODE_`, `RTG_` en `CI` aan haar omgevingshash, maar
niet `PATH`. Een synthetische subprocessproef toont dat een gewijzigde
opdrachtkeuze daardoor oud groen bewijs kon hergebruiken. Ook bleef een
herstelde opdracht ten onrechte dezelfde mislukte kandidaat. Het bestaande
omgevingshashveld bindt nu tevens het volledige zoekpad; padwaarden worden
niet gepubliceerd. Een wijziging tijdens de ronde maakt die ronde ongeldig.

De gedeelde GitHub-bronpoort roept dezelfde `pr-ready.js` rechtstreeks met
Node aan, zodat meten en controleren dezelfde context houden; `npm run`
voegde voorheen eigen zoekpaden toe. De bestaande workflowcontrole bewaakt
deze ingang en alle verplichte stappen. Er is geen nieuwe poort of runtime.
Oude rapporten met de eerdere omgevingsbinding zijn niet herbruikbaar.

Dekking: een echt subprocess, groen-naar-rood en rood-naar-groen, wijziging
tijdens een ronde en controle vanuit een apart proces. Drie tegenproeven
falen op de oude bron. Dit bindt de zoekpadwaarde, niet alle binaire bestanden
op dat pad, overige omgevingsvariabelen of externe diensten. Onafhankelijke
kwalificatie en algemene runtime-attestatie blijven open; geen productcode
is binnen deze reparatie verwijderd.

Kwalificatie van deze reparatie: 51 gecombineerde voorbereidings-, protocol-
en workflowtests slagen. De gerichte bronmutatie op `99b5ee580` geeft
29 groen / drie rode tegenproeven / 29 groen, zonder overslagen of timeouts.
De aanvankelijke gecombineerde ronde faalde op een verkeerd geplaatste
nieuwe workflowtest; die proef is gecorrigeerd en de mislukte uitvoer bewaard.
Bewijs: `.release/cure/preparation-path-*` en
`../cure-preparation-path-proof/`. Deze lokale proeven zijn geen volledige
CURE-kwalificatie of productiegoedkeuring.

## Gemeten totaalbudget voor de voorbereiding — 30 december 2026

`node scripts/pr-ready.js --voorbereiding --budget-ms=1200000` begrenst nu
expliciet de hele voorbereidingsaanroep via de bestaande annuleringssignalen
en procesgroepen. Dit voorbeeld is geen nieuwe huisbrede norm. De bestaande
limieten per controle blijven gelden; nul start geen voorbereiding. Ongeldige,
dubbele of buiten deze uitvoermodus geplaatste budgetopties worden geweigerd.
Zonder de optie wordt geen totaalbudget of gemeten nulverbruik geclaimd.

De CLI meldt een `rtg-voorbereiding-tijdbudget-v1`-ontvangst met monotone
verbruikte doorlooptijd, de grens, uitputting, rapporthash, oorspronkelijke
rapportstand en expliciet bewijshergebruik. Die ontvangst staat in het gewone
uitvoerlog; er is geen nieuwe schuld- of verbruiksdatabase. Bij hergebruik meet
ze de huidige bewijslezing, niet de historische kosten van de oude ronde.
Een onderbroken ronde is geen geslaagde voorbereiding. Ook als synchrone
arbeid het timersignaal vertraagt, kan een overschreden eindmeting niet groen
worden aangeboden. Een eerder geldig rapport wordt daardoor niet herschreven.

De grens stopt lopende procesgroepen en voorkomt volgende controles via de
bestaande uitvoerder. Opruimen blijft verplicht en kan na de tijdsgrens eindigen;
dit is geen harde realtime- of CPU-grens. De gemeten tijd omvat de aanroep tot
na terugkeer van de uitvoerder, inclusief diens opruiming, niet de volledige
CLI-start of wachttijd in een externe planner. Externe annulering en fouten
blijven zichtbaar. Tokenverbruik, menselijke reviewtijd, gedeeld verbruik over
meerdere processen en automatische koppeling met alle taak-Envelopes blijven
open. Deze optionele CLI-grens kwalificeert die bredere vermogens niet.

De gerichte proef gebruikt achtereenvolgens een geslaagde controle, een
hangende controle en een verboden volgende controle. Bij vier seconden
totaalbudget wordt de tweede afgebroken, de derde niet gestart en het slot
opgeruimd. Ruim budget, bewijshergebruik, nul, ongeldige invoer, externe
annulering en uitvoerfouten zijn afzonderlijk beproefd.

Kwalificatie: 57 gecombineerde voorbereidings-, protocol- en workflowtests
slagen. De bronmutatie op `91752400e` schakelt alleen het stopsignaal uit;
35 tests slagen vooraf, één gerichte tegenproef faalt op het toch starten van
de volgende controle, en na herstel slagen alle 35 weer. Geen skips of
timeouts. Bewijs: `.release/cure/preparation-total-*` en
`../cure-preparation-total-proof/`. Deze ontvangst is geen onafhankelijke
beoordeling van CURE en geen bewijs van alle verbruiksvormen.

Tijdens de volledige voorbereiding op `b41ad3709` faalde de bestaande
Slotsuite-annuleringstest: de procesidentiteitscontrole weigerde veilig een
signaal en hield de fixturelease vast. Het totaalbudget was niet uitgeput.
De oorspronkelijke ronde `11ce3a39-8e9e-4554-aa0f-789ea10934e4` blijft bewaard.
Dezelfde test slaagt afzonderlijk; de oorzaak van dit incidentele verschil is
nog niet bevestigd. Geen identiteitscontrole, norm of timeout is versoepeld.

Een aanvullende tegenproef toonde wél reproduceerbaar dat een vooraf
geannuleerde budgetaanroep groen cachebewijs kon teruggeven. De ingang
behoudt nu de annulering ook na bewijshergebruik, zonder het oorspronkelijke
geldige rapport te herschrijven. Alle 57 gecombineerde tests slagen met deze
extra controle; bewijs: `preparation-total-cache-before.tap` en
`preparation-total-cache-qualified.tap` onder `.release/cure/`.
De stopsignaalmutatie is op de gecorrigeerde bron `3c5338c46` opnieuw
uitgevoerd: 35 groen, één rode tegenproef en 35 groen na herstel, zonder skips
of timeouts. De bron-, toets- en zes loghashes zijn opnieuw gecontroleerd.
De oorspronkelijke mutatieronde blijft historisch bewijs; de nieuwe staat in
`../cure-preparation-total-cache-proof/`.

## Bevestigde procesafloop bij gescheiden metingen — 30 december 2026

Een gerichte modelproef toont een concrete race in de bestaande
procesgroepeigenaar: de proceslijst kan nog een leider bevatten terwijl de
aparte startidentiteitslezing hem niet meer vindt. Ook wanneer de hele groep
inmiddels weg is, bleef de lease daardoor als onzeker staan.

De bestaande `groepsleden`-controle mag bij uitsluitend een ontbrekende
actuele identiteit één verse proceslijst lezen. Alleen als die geen levende
leden van de groep bevat, gaat opruiming verder zonder signaal. Een gewijzigde
identiteit wordt niet herbeproefd. Levende kinderen, een opnieuw onbekende
identiteit, ontbrekende beginidentiteit en onleesbare lijsten blijven rood;
registraties blijven dan staan. Er is geen nieuwe procesmanager, ruimere
signaalbevoegdheid of gewijzigde timeout.

58 gecombineerde hostlease- en voorbereidingstests slagen. De modelproeven
beproeven verdwenen en zombieprocessen plus zeven gesloten foutgevallen.
De bestaande echte Slotsuite-annuleringstest slaagt afzonderlijk. Dit
kwalificeert de begrensde foutklasse; de oorspronkelijke incidentronde had
geen interleavingtrace en is daarom niet achteraf causaal bewezen. Bewijs:
`.release/cure/process-exit-*`. Brede procesattestatie en het volledige
CURE-programma blijven afzonderlijke kwalificaties.
De bronmutatie op `5197d2a5a` verwijdert alleen de verse afwezigheidscontrole:
23 tests slagen vooraf; onder de mutatie falen zes controles, waaronder de
verdwenen-groepproef en vijf controles op de vereiste herlezing. Na herstel
slagen alle 23 weer. Geen skips of timeouts; bron-, toets- en zes
loghashes zijn gecontroleerd. De zeven negatieve modelgevallen blijven groen
onder de reparatie. De mutatie kwalificeert testgevoeligheid, geen
onafhankelijke goedkeuring. Bewijs: `../cure-process-exit-proof/`.
De leesgrenzen zijn daarna op maximale aantallen getoetst, zodat geen exacte
interne aanroepvolgorde wordt voorgeschreven. De herkwalificatie op
`0e4fa79bc` geeft 23 groen / 3 rode controles / 23 groen, zonder skips of
timeouts. De actuele bewijsset is `../cure-process-exit-bounds-proof/`;
de eerdere model- en mutatierondes blijven bewaard.


## Herstelbehoud langs vertakkingen — 30 december 2026

De bestaande historiemeter levert bij een volledig gemeten afstamming ook
`herstelpaden` per garantie. Iedere echte FAIL-naar-PASS-ouderkant begint een
herstelling met `hersteldVan` en `hersteldOp`. `behoudKanten` volgt uitsluitend
bereikbare PASS-ouderkanten; `terugkeerKanten` bewaart de eerste FAIL-kanten op
ieder pad en zet dat pad niet voort. Een later herstel begint opnieuw.
Een groene zijtak of merge wist een rode zijtak dus niet uit. De bestaande
lineaire `herstelverloop`-uitvoer blijft bij vertakkingen leeg met zijn grens.

Een merge kan langs een goede ouder behoud tonen en langs een foute ouder
nieuw herstel. Beide oorsprongen blijven afzonderlijk zichtbaar. Binnen één
herstelling telt een gedeelde ouderkant na samenvoeging eenmaal; kanten uit
verschillende herstellingen mogen niet tot een algemene succesmaat worden
opgeteld. De berekening gebruikt uitsluitend de al gemeten kolommen en echte
Git-ouderrelaties, zonder tweede graaf, opslag of extra subprocessen. Onvolledige,
onbekende, instabiele of verouderde metingen leveren geen herstelpaden op.

Zes nieuwe gevallen faalden op de oude bron. Na implementatie slagen alle 131
gecombineerde historie- en vergelijkingstests zonder skips. De samenvoegproef
is aangescherpt tot één gedeelde herstelling met twee goede zijtakken en een
gezamenlijke vervolgcommit. Fixtures gebruiken echte lokale Git-commits en
synthetische meettoestanden. Zij bewijzen het rapportagegedrag, geen oorzaak,
onafhankelijke goedkeuring, kalenderduur of langdurige producteffectiviteit.
Zie `.release/cure/history-retention-before.tap` en
`.release/cure/history-retention-tests.tap`.

Schuldreductie: ontbrekende vertakte behoudskennis toegevoegd. Consolidatie:
bestaande historiemeter en vergelijker hergebruikt. Code retirement: geen
relevante productverwijdering veilig aantoonbaar binnen deze meetuitbreiding;
compatibele lineaire uitvoer en historische bewijzen blijven behouden.

Gerichte bronmutatie op `05cb30a67`: alle 49 historieproeven groen, twee rode
asserties wanneer behoud ten onrechte door een FAIL-commit loopt, vervolgens
49 groen na bronherstel. Geen skips of timeouts; bron-, test- en zes loghashes
zijn gecontroleerd. De mutatiemotor registreert dit in `MUTATIES.json`;
uitvoer staat in `../cure-history-retention-proof/`.


## Meekijken tussen ontwikkelaars — 2 januari 2027

Het protocol vraagt vooraf PR-overlap vast te leggen. Dat was handwerk: de
voorcontrole kon een momentopname van PR's lezen, maar niets maakte hem.
`npm run codearchitect -- meekijk` haalt nu op wie waaraan werkt en zegt per
paar wat samenvalt. Met `--snapshot` schrijft hij precies de invoer die
`preflight --pr-snapshot` al verwachtte; het oordeel daar is ongewijzigd.

| Vermogen | Wat er nu is | Wat er niet is |
|---|---|---|
| Werk in beeld | Open PR's, vers gepushte takken en werkbomen van deze machine, ook vóór de eerste commit | Niet gepusht werk op een andere machine |
| Botsing | Zelfde oude regels, apart van hetzelfde bestand op een andere plek | Een samenvoegproef; gelijke regels zijn een sterk signaal, geen uitslag |
| Dubbel werk | Overgenomen regels en nieuwe functies met dezelfde naam, ook in andere bestanden | Begrip van betekenis: twee anders geschreven oplossingen vallen niet op |
| Opvolgers | Bijna alles van de een staat in de ander: andere versie van hetzelfde werk | Een oordeel over welke versie de juiste is |
| Samen in één ronde | PR's waarvan de kop al in een andere PR zit: alleen de grootste hoeft door de CI | Een besluit: samenvoegen vraagt akkoord voor elk deel |
| Afgeleide registers | Apart geteld, op gezag van `AFGELEID.json` | — |

`npm run codearchitect -- werkmanifest --toets=test/<naam>.test.js` maakt een
blok voor in de PR-tekst, op besluit van de eigenaar met alleen feiten:
commits, paden, nieuwe functies, directe afnemers volgens `SYMBOLEN.json` en de
uitslag van toetsen die de opdracht zelf draait. Er is geen vrij tekstveld,
want de repository is openbaar. De opdracht plaatst het blok niet zelf.
`meekijk` leest het terug als opgave van de maker. Alleen op de huidige kop
telt de opgave mee, en dan uitsluitend om te tonen wie elkaars werk gebruikt.
Zij is nooit testbewijs en vervangt geen CI.

Nog niet gebouwd: hergebruik van toetsuitslagen, werkverdeling en
automatische meldingen op een PR. Er is geen tweede graaf,
register of agentframework bijgekomen, en de opdracht houdt niets tegen.
Uitgang 2 betekent dat de meting onvolledig is, niet dat er overlap is.

Iedere meting noemt haar eigen duur en het aantal vragen aan GitHub. Eerste
meting op deze repository: 21 stukken werk in 9,6 seconden. Wat dit aan dubbel
werk scheelt is nog niet gemeten en wordt hier dus niet beweerd.

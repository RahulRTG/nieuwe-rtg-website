# RTG Drop / RXP: eerste uitvoerbare proef

Status: gebouwd voor een afgesloten synthetische proef, **geen productievrijgave**.
Bronbasis: online `main` op `8d0d3f9f2ed95d793fd85a51a5e6c63d90884d85`.
Dit is de eerste implementatiestap uit het Drop/RXP-ontwerp. De volledige twintig
capabilityprofielen en de vijf ontwikkelfasen zijn hiermee niet afgerond.

## Wat deze wijziging doet

### CONTINUITY-retrybinding bij de bestaande accounteigenaar

Vanaf basis `87f8d0d7cac5e6b77e859c29dc2c9d77c51d5e5f` vereisen prepare,
offer, accept en revoke een Idempotency-Key van 16–100 toegestane tekens.
De server bindt die aan het account, de geverifieerde sessie, de vaste route
en alle velden en types van de requestbody. Alleen veldvolgorde is irrelevant.
De gesloten, platte pilotschema's gebruiken een gesorteerde veldtuple; dit
is geen claim over algemene JSON-canonicalisatie of RFC 8785-interoperabiliteit.
De client hergebruikt operationId bij prepare en intentId op de overige routes.

Een succesvolle opdracht bewaart uitsluitend sleutel- en bodydigest plus actie
op hetzelfde intentobject, atomair met de domeinwijziging en bestaande bon.
Een andere body onder dezelfde sleutel geeft 409. Een gelijke retry voert
steeds het bestaande contract opnieuw uit: actuele autorisatie, revisie,
verval, vlag en intrekking blijven beslissend. Er is geen antwoordcache,
extra grant, tabel of auditautoriteit. Nieuwe sleutelaliassen op een bestaand
succes maken geen tweede domeinaudit. Mislukte opdrachten reserveren geen
sleutel. Bindingen worden niet gewist of uit een ring verdrongen.

Pilotbudget: maximaal 32 gewone bindingsrecords en twee gereserveerde
intrekkingsrecords per intent. Vol betekent 503 voor een nieuwe binding;
bestaande sleutels blijven bruikbaar. De eerste intrekking houdt ruimte,
ook bij een vol gewoon budget en uitgeschakelde pilot. Status blijft zonder
mutatiesleutel leesbaar. Bestaande intents zonder bindingsrecords blijven
herkenbaar; hun eerste succesvolle HTTP-mutatie legt de binding vast.
Dit wijzigt niet stil het schema of de bevestigingsdigest van oude intenties.

De gerichte service-/HTTP-/controllerketen slaagt 34/34 zonder skips
(`rtg-drop-workspace-retry-boundaries.log`). De echte HTTP-proef herstart het
proces op dezelfde synthetische accountopslag en controleert blijvende
sleutelconflicten, dubbele bevestiging, geen disclosure van drafts, intrekking
en uitloggen. Serviceproeven controleren quota, voorrang van autorisatie,
geen dubbele audit en rollback van de volledige accountstaat bij opslagfout.
De opslagfixture gebruikt nu ook de werkelijke retrybinder binnen de bestaande
PostgreSQL-accounttransactie en slaagt 6/6 zonder skips
(`rtg-drop-workspace-retry-pg-final.log`): de nieuwe binding deelt rollback
en commit met bon, owneraudit en collectie. Na retry staat precies één
acceptatiebinding opgeslagen. Gedeelde HTTP-autorisatie blijft ongekwalificeerd.

De gebouwde browserketen op bron `37e390de52` slaagt 2/2: volledige app,
scannerinspectie, beide bevestigingen, lokale toepassing, mobiele herstelproef
en intrekking. Build `a079b6ff` bevat 977 scripts, worker `rtg-app-de6de345`.
Taalbewijs slaagt 27/27; volledige 114-taalvrijgave blijft false
(`rtg-drop-workspace-retry-build.log`). Service workers, camera en fysieke
apparaten zijn hiermee niet gekwalificeerd.

De aanvullende ronde slaagt eerst 152/153: uitsluitend EXPERIENCEWERKT.json
was na de build niet opnieuw aan de bronhash gebonden
(`rtg-drop-workspace-retry-verification.log`). Na opnieuw afleiden slaagt de
volledige ervaringsregistertoets 17/17; alle statische huisregels en de
deltapoort slagen (`rtg-drop-workspace-retry-verification-final.log`). Alleen
de bronhash is ververst; de bewijsstatus blijft NOT_TESTED. Rondes overlappen
en zijn geen volledige kandidaatkwalificatie.

Online run 52076484620 op eerdere head `87f8d0d7ca`, mergecandidate
`f37c4f767005647daf09fec0dca2ae59cbd2254c`, haalt 18 broncontroles en
760/764 registertests. Open: financiële herkomst 251 tegenover 182,
48 routebewijzen, afhankelijke kantoorweergave en bronbinding van het
ervaringsregister op die oudere kandidaat. De daaropvolgende volledige
suites zijn overgeslagen. Slotsuite-run 52076484384 slaagt afzonderlijk.
De huidige lokale registerreparatie is geen retroactieve CI-vrijgave.

### PostgreSQL-accountgrens voor CONTINUITY: schrijvers en lezers

Vanaf basis `45fc5e144462c23698f0c46255e3392c5bef6054` bindt de bestaande
accountpoort iedere CONTINUITY-operatie in PostgreSQL-stand aan de bestaande
requestparticipant, ook in test/development. Status, intrekking en retries
kunnen daardoor niet via een eerder gepubliceerde lokale werkkopie slagen.
Een leesbinding bewaart de gelezen accountbasis en vergelijkt die onder de
bestaande accountlock bij requestcommit. Bij een mutatie geldt de bestaande
schrijfvergelijking; zonder mutatie volgt alleen vergelijking, geen UPDATE of
NOTIFY. Een afwijkende basis geeft 409 voordat het gebufferde antwoord uitgaat.
Een leesbinding met verschillende basis/eindrij wordt als programmeerfout
geweigerd. Geen nieuwe tabel, store, auditautoriteit of autorisatieroute.

De nieuwe echte PostgreSQL-proef voert het bestaande CONTINUITY-contract uit
via de accounteigenaar en requestcommit. Actorselectie en toegestane capability
zijn in deze opslagfixture expliciet vastgesteld; dit is geen bewijs van de
volledige gedeelde HTTP-/sessieautorisatie. De productroute voor gedeelde
CONTINUITY-uitvoering blijft daarom gesloten. De proef staat wel in de
bestaande algemene PG-toetslijst en kan daar niet stil buiten blijven.

De eerste ronde faalde bij herstel omdat de testfixture geen autoritatieve
collectie had (`rtg-drop-workspace-storage-pg.log`). Na aanvulling van die
fixture vond de tweede ronde een werkelijk gat: een onveranderende
acceptatieretry retourneerde een oude bon zonder schrijf-CAS
(`rtg-drop-workspace-storage-pg-second.log`). De leesbinding sluit dat gat.
De vervolgronde slaagt 6/6 zonder skips
(`rtg-drop-workspace-storage-pg-readbinding.log`): verplichte requestgrens,
backenduitval na accountschrijfzinnen vóór COMMIT, rollback van bon/owneraudit
én collectie, één ontvangstbon/audit bij retry, een leesroute onder een
verbiedende UPDATE-trigger en een oude cache tegenover duurzame intrekking.
Na herbouw blijft lezen geweigerd en status REVOKED. Geen claim over fysieke
stroomuitval, multi-node autorisatie of backupherstel.

De bestaande account-/sessiereferentie-/CONTINUITY-HTTP-regressie slaagt 38/38
(`rtg-drop-workspace-account-regression.log`). De bestaande algemene
PostgreSQL-accountrequestproef slaagt 11/11
(`rtg-drop-workspace-account-existing-pg.log`). Drie gerichte commit-unittests
controleren geen UPDATE/NOTIFY bij lezen, stale-readweigering en ongeldige
leesverklaringen (`rtg-drop-workspace-readbinding-unit.log`). Rondes overlappen
en tellen niet op tot volledige kandidaatkwalificatie. Node 26.15.0 en echte
lokale PostgreSQL 16.16; alleen synthetische gegevens.

De afrondende ronde op bron `6770f9b8c7` slaagt 111/111 gerichte tests,
alle statische huisregels en de deltapoort tegen de gestapelde PR-basis
(`rtg-drop-workspace-readbinding-verification.log`). De strikte PG-inventaris
vond eerst vier bestaande tests buiten de runner (7/8 geslaagd). Alle vier
slagen in echte geïsoleerde PostgreSQL-databases: 39/39 zonder skips
(`rtg-drop-existing-pg-inventory-gaps.log`). Boeking-collectie,
boeking-synchronisatie, factuur-teller en lidbetaling-crash staan nu in de
bestaande toetslijst. De afsluitende inventaris slaagt 8/8
(`rtg-drop-workspace-pg-suite-inventory-final.log`). Dit herstelt suitebereik;
het introduceert geen financiële Drop-capability of productievrijgave.
Na de runneraanpassing slagen opnieuw de statische huisregels en deltapoort
(`rtg-drop-workspace-pg-list-static.log`, `rtg-drop-workspace-pg-list-delta.log`).

De online CI op eerdere head `45fc5e144462c23698f0c46255e3392c5bef6054`
(run 52074895608, mergecandidate `e8c554e945a252d2ca5de2b2006bc06f81c17c55`)
slaagt voor 18 voorbereidende broncontroles en 807/810 registertests.
De drie fouten zijn financiële herkomst (251 tegenover 182), 48 ontbrekende
routebewijzen en de afhankelijke kantoorweergave. De vervolgtests zijn
niet uitgevoerd. Slotsuite-run 52074895486 slaagt afzonderlijk; dit vervangt
de gesloten volledige kandidaatpoort niet.

### CONTINUITY in de volledige app en actuele moduleprojectie

De vervolgproef op basis `6546c08fc7` opent echte app.html-pagina's in twee
zelfstandig ingelogde Chromium-contexten, met de echte module-runtime en
scannerbediening via handmatige code-invoer. Er worden geen app-HTML,
API-antwoorden of modulehosts vervangen. De eerste verkenning stopte op een
testaanname: de zichtbare knop Pas mijn ruimte aan heeft de bestaande
aria-label Aanpassen. De proef gebruikt nu die toegankelijke naam.

De volgende verkenning bereikte inspectie, acceptatie en preview, maar
weigerde lokale toepassing. De daadwerkelijke runtime had na het actuele
rechtenantwoord tien modules; de eerste lokale accountprojectie kende nog
zes. De ontvangstadapter geeft nu de actuele, door runtimebeleid gefilterde
modulelijst mee aan de bestaande lokale opslagpoort. Die controleert nog
steeds sessie, pending writes, conflict, bevestigde lokale snapshot,
checkpointschema en exacte compositie. De adapter weigert nog steeds
ontbrekende modules en veranderingen aan vaste modules. Pas na geslaagde
controle neemt de lokale eigenaar de nieuwe lijst over; er is geen
accountwrite of verruiming van domeintoegang.

De regressieproef demonstreert geweigerde ontvangst vóór modulevrijgave,
geslaagde ontvangst na actuele vrijgave en opnieuw weigering bij verlies van
bevoegdheid. De gerichte controller-/opslag-/browserronde slaagt 29/29
(`rtg-drop-workspace-live-modules.log`). De echte volledige app-keten en de
kleine mobiele conflict-/herstelproef slagen daarna samen 2/2 op de gebouwde
app (`rtg-drop-workspace-fullapp-build.log`). De app-keten controleert geen
checkpointread of acceptatie door scannerinspectie, beide bevestigingen,
afzonderlijke lokale toepassing, ongewijzigde accountrevisie, intrekking en
actueel herstel na herladen. Er zijn geen JavaScript-fouten waargenomen.

Build `dc3db6b3` bevat 977 scripts, worker `rtg-app-6a914168`. Taalbewijs
slaagt 27/27 (`rtg-drop-workspace-fullapp-language.log`), volledige
114-taalvrijgave blijft false. Dit is desktop Chromium met synthetische
SQLite-pilotdata. Service workers zijn in deze proef geblokkeerd; camera,
geïnstalleerde PWA, fysieke apparaten, andere browsers en gedeelde opslag
blijven ongekwalificeerd. De eerdere afgewezen verkenningen staan in
rtg-drop-fullapp-transfer-diagnostic.log, rtg-drop-fullapp-transfer-label.log
en rtg-drop-fullapp-transfer-apply.log; zij worden niet als geslaagd geteld.

De afrondende ronde op bron `865750a6d4` haalt 113/113 gerichte tests,
alle statische huisregels en de deltapoort tegen de gestapelde PR-basis
(`rtg-drop-workspace-fullapp-verification.log`). Registers zijn opnieuw
uit de bestaande bronnen afgeleid. Geen volledige kandidaat-CI of
productievrijgave; de genoemde rondes overlappen en worden niet opgeteld.

### CONTINUITY-herstel na herladen (27 december 2026)

Vanaf basis `84f80f328b38d9c47af211bc54c1757e8af83cff` kan een eigen
inlog bestaande overdrachten terugvinden via de bestaande accounteigenaar.
De nieuwe list-route geeft uitsluitend begrensde, gevalideerde metadata van
intenties voor die exacte sessie; een bronconcept is niet zichtbaar voor de
ontvanger. Deze beheertoegang blijft bij een gesloten uitvoeringsvlag bestaan.
De lijst schrijft niets en geeft geen checkpoint of bronreferentie terug.
Beschadigde opslag of verloren bevoegdheid weigert de hele lezing.

Openen herleest actuele status en bindt dezelfde digest en een niet-teruglopende
versie. Het opent geen checkpoint en accepteert of past niets automatisch toe.
De bron kan een bestaand DRAFT via review opnieuw bekijken met exacte versie
en digest, zonder nieuwe prepare. De ontvanger moet opnieuw een preview halen.
Er is geen nieuwe browseropslag: de server bewaart de referentie, de bestaande
werkruimte-eigenaar bewaart de lokale indeling. Een bestaand opslagconflict
blijft na herladen blokkeren totdat de gebruiker het expliciet oplost.

De eerste eigenaar-/HTTP-ronde haalde 33/35: een te brede negatieve testregex
zag het onschuldige objecttype workspace-composition als een payloadveld.
De test controleert nu JSON-veldnamen. De eerste browserketen haalde 48/49:
zij verwachtte toepassing terwijl het bestaande opslagconflict terecht nog
blokkeerde. De proef controleert nu eerst weigering en behoud van de lokale
indeling, daarna expliciet conflictoplossen en opnieuw bekijken/toepassen.
De definitieve keten slaagt 49/49 zonder skips, inclusief echte page.reload
in beide ingelogde Chromium-contexten en verse HTTP na transportretry
(`rtg-drop-workspace-reload-chain-final.log`).

Build `647f825c` slaagt met 977 scripts en worker `rtg-app-fe2929e5`
(`rtg-drop-workspace-reload-build.log`). De gebouwde browserproef slaagt 1/1
met vergelijking van de acht controllers tegen de minificatie; taalbewijs
slaagt 27/27, volledige 114-taalvrijgave blijft false
(`rtg-drop-workspace-reload-built-language.log`). Dit blijft een kleine
runtimefixture met echte composer, account-HTTP en opslag, geen volledige
app-/scanner-, geïnstalleerde PWA- of fysieke meertoestelkwalificatie.

De aanvullende register-/werkruimte-/cache-/Link-ronde slaagt 170/170 zonder
skips. Ook alle statische huisregels en de deltapoort tegen de PR-basis slagen
(`rtg-drop-workspace-reload-verification.log`). De routekaart telt 5761 routes;
5628 schrijfroutes zijn geclassificeerd. De twee nieuwe leesroutes behouden
expliciet BLOCKED_BY_TEST_FIXTURE voor volledige releasekwalificatie. Deze
registratie maakt geen ontbrekende runtime-routewaarnemingen aan.
Bron van het herstel: `e2c755fab3`.

GitHub-run 52072224477 op de vorige head 84f80f328b (mergecandidate
4c0762051189b0dc83f422f8a29b866537390a88) haalt alle 18 broncontroles en
807/810 registertests. HANDELINGSKLASSE slaagt nu. De drie resterende fouten
zijn financiële herkomst (251 tegenover 182), 46 ontbrekende routebewijzen
en de daarvan afhankelijke kantoorweergave. De vervolgtests zijn overgeslagen.
Dit is geen volledige CI-vrijgave voor deze nieuwe wijziging.

### CONTINUITY-bediening in de werkruimte (27 december 2026)

Vanaf basis `1637ff5034c75e4c574e2ee236d9f61108133fd6` laadt de app de
CONTINUITY-client en het zichtbare paneel in de bestaande composer. De
bestaande accountpoort meldt serverafgeleid of de lokale pilot openstaat;
ontbrekend of false houdt de overdrachtsknop verborgen. Uitvoering herleest
die beschikbaarheid. Bestaande status en intrekking blijven bedienbaar
wanneer uitvoering sluit. De sessiekeuze leest uitsluitend de eigen bestaande
sessieregistratie en noemt een sessie expliciet een inlog, geen fysiek device.

De bron bekijkt de opgeslagen accountcompositie en bevestigt het aanbod
voordat een Link-code wordt getoond. De ontvangende inlog inspecteert de
code, bevestigt ontvangst, bekijkt daarna de aangeboden en lokale indeling
en kiest afzonderlijk voor toepassing. De bestaande scanner krijgt uitsluitend
`continuity.inspectie`; dit opent hetzelfde paneel zonder acceptatie of
checkpointread. Algemene capabilityacceptatie blijft gesloten.

Sluiten bewaart de actieve referentie voor status en intrekking, maar wist
het bekeken checkpoint en de code. Een bronconcept kan via dezelfde
operationId opnieuw worden bekeken. Verbergen van de pagina invalideert
late preview-antwoorden; sessiewisseling verwijdert het paneel. Codes en
checkpoints krijgen geen extra browseropslag. Intrekking draait de reeds
lokaal toegepaste indeling niet terug. De serverbon blijft uitdrukkelijk
`CHECKPOINT_AVAILABLE / appliedOnDevice:false`.

De bestaande conflictkeuze is zonder nieuw opslaggedrag naar
`workspace-recovery.js` verplaatst. De eerste paneelronde haalde 22/24:
het vervolg stond op het verkeerde kaartniveau en een bestaande knopstijl
overstemde het hidden-attribuut. Beide fouten zijn hersteld; een verborgen
wrapper voorkomt ook focusbare verborgen knoppen. De herhaling haalde
24/24. De uitgebreidere lifecycle-/Link-/werkruimtecontractronde haalt
51/51 zonder overslaan (`rtg-drop-workspace-panel-lifecycle.log`).

De echte Chromium-proef bedient nu de paneelknoppen in twee zelfstandig
ingelogde contexten via echte HTTP en SQLite. Zij controleert ook opnieuw
bekijken na sluiten, intrekking vóór toepassing, een serverweigering van
beschikbaarheid, status bij gesloten uitvoering en opruimen bij sessiewissel.
De modulehost/runtime blijft een kleine fixture. Dit is geen volledige
app-/scannerbediening, geïnstalleerde PWA of fysieke meertoestelkwalificatie.
De mobiele preview is op 390 px gecontroleerd op horizontale overloop.

Build `6b1d19d6` slaagt met 977 serveerbare scripts, na opname van de
bestaande appafbeelding (`rtg-drop-workspace-panel-build.log`). De gebouwde
browserproef slaagt 1/1 en vergelijkt alle acht uitgeserveerde controllers
byte-voor-byte met de minificatie. Taalbewijs slaagt 27/27; volledige
114-taalvrijgave blijft false (`rtg-drop-workspace-panel-built-language.log`).
Een aanvullende echte HTTP-ronde slaagt 10/10 en controleert zowel de
open als gesloten beschikbaarheidsmelding en no-store op de accountpoort
(`rtg-drop-workspace-panel-availability.log`). Rondes overlappen en worden
niet opgeteld.

De eerste statische ronde faalde op twee bestanden met verboden typografische
streepjes en op de achterlopende bundelindex
(`rtg-drop-workspace-panel-static.log`). De teksten en index zijn hersteld.
De benodigde werkruimtescripts zijn opgenomen in de bestaande PWA-schil;
API-antwoorden en checkpoints worden daar niet gecachet. De volgende build
`efa4e6cb` slaagt opnieuw met 977 scripts, gevolgd door 1/1 gebouwde
paneelbrowserproef en 27/27 taalproeven
(`rtg-drop-workspace-panel-build-final.log`). Dit is geen volledige
geïnstalleerde PWA- of offlinekwalificatie. Bron van het paneel: `eadcfe601b`.

De vervolgronde stopte vóór de registertests omdat de uitgebreidere
PWA-schil de service-worker op 10607 bytes bracht
(`rtg-drop-workspace-panel-verification.log`). Alleen de toelichtende
commentaren zijn compacter gemaakt, met dezelfde cache- en queryregels;
het bestand is nu 10171 bytes, zonder uitzondering op de limiet. De build
slaagt met dezelfde appstempel `efa4e6cb` en vernieuwde workerhash
`rtg-app-30839b3a` (`rtg-drop-workspace-panel-shell-build.log`).

De eindronde slaagt: 113/113 gerichte tests zonder overslaan, alle statische
huisregels en de deltapoort tegen `593b1309d90de98c9eaaf257f04fcd5d9c2d9e7f`
(`rtg-drop-workspace-panel-verification-final.log`). De twaalf testbestanden
zijn edge-offline, second-screen-personal, handelingsklasse, gastsplitsing,
handlerwacht, scriptbundel, website-source-hash, experience-coverage,
domeingrens, linkkaart, workspace-contract en deelindex. Dit is geen volledige
kandidaat-CI. HANDELINGSKLASSE telt nu de 5648 bestaande POST-paden; 283
risicoclassificaties en 56 bewezen terugwegen blijven ongewijzigd.

Betekenisgrens: beide sessies behoren tot hetzelfde account en behouden de
bestaande accounttoegang tot de opgeslagen werkruimte. Ook de gewone
synchronisatie en beschikbaarheidslezing gebruiken die bestaande bron.
Drop schermt die accountkopie niet af achter een nieuw toestemmingssysteem;
het bindt en bevestigt deze specifieke overdracht en lokale toepassing.
Beheer na een volledige pagina-herlaad, volledige app-/scannerbediening en
opslag-/PWA-kwalificatie blijven vervolgstappen.

De remote preflight op basis `1637ff5034` (run 52069946782, mergecandidate
`906027ca5f1ee50d5305bcd70d12d72f0295d3a1`) slaagt voor de 18
broncontroles en faalt op vier registertoetsen: financiële herkomst,
HANDELINGSKLASSE, daadwerkelijke routedekking en de kantoorprojectie daarvan.
EXECUTION_MAP en MUTATIESEMANTIEK zijn daar hersteld. De actuele routekaart
maakt nu 46 ontbrekende routebewijzen zichtbaar, inclusief de zeven
CONTINUITY-routes; de oudere telling 39 was geen afsluiting. De volledige
vervolgtests zijn overgeslagen. Dit kwalificeert de nieuwe paneelbron niet.

### CONTINUITY-clientflow en lokale ontvangst (27 december 2026)

Vanaf basis `8cf6960690913304c273c00674debce8eb7a7fd6` scheiden drie
clientmodules het gesloten checkpointschema, de HTTP-bevestigingsflow en de
lokale ontvangst door de bestaande werkruimte. De bron krijgt het exacte
servercheckpoint vóór offer. De ontvanger krijgt bij inspectie of acceptatie
geen checkpoint; preview vraagt het afzonderlijk op. Toepassen herleest het
checkpoint, vergelijkt de getoonde betekenis en de lokale indeling en roept
pas daarna de bestaande werkruimteopslag aan. Onzekere prepare hergebruikt
dezelfde operationId met dezelfde betekenis. Sluiten en sessiewisseling
verwerpen late clientantwoorden; sluiten is geen serverintrekking.

De lokale eigenaar weigert ontvangst tijdens opslag, synchronisatie of een
onopgelost conflict, bij gewijzigde lokale inhoud en bij ontbrekende modules.
De runtime weigert ook het verbergen of verplaatsen van vaste modules. De
ontvangen compositie wordt uitsluitend onder de bestaande sessiegebonden
lokale sleutel bewaard, zonder nieuwe accountwrite of tweede opslag. Nieuwe
gebruikersbewerkingen blijven de bestaande server-CAS gebruiken.

De lokale clientstatus kan `APPLIED_LOCALLY` worden; de serverbon blijft
`CHECKPOINT_AVAILABLE / appliedOnDevice:false`. Er is geen nieuwe deviceclaim,
remote apply-bon of herstelregister. Intrekking blokkeert nieuwe lezingen en
toepassingen, maar draait een reeds lokaal gekozen indeling niet terug.

Deze stap is **nog geen vrijgegeven bedieningspaneel**. De drie nieuwe scripts
zijn gebouwd en in de browserfixture geladen, maar nog niet in `app.html`
gemonteerd. De composer leent zijn bestaande lokale eigenaar aan de receiver
wanneer deze geladen is. Zichtbare bron-/doelbevestiging, sessiekeuze en het
scannervervolg in de volledige app blijven de volgende stap. De bestaande
werkruimtebediening blijft functioneren zonder deze optionele receiver.

De eerste clientronde slaagde 7/7; na retry- en betekeniscontroles 9/9. De
gecombineerde client/HTTP/opslagronde slaagde 30/30. Na expliciete bronpreview
slaagden 18/18 client- en echte HTTP-proeven. De eerste browserproef faalde:
de afgevuurde synchronisatietimer bleef als actief geregistreerd en blokkeerde
ontvangst (`rtg-drop-workspace-receiver-browser.log`). De callback maakt de
timer nu vrij; een regressietoets controleert ontvangst na voltooide opslag.
Vervolgens slagen 35/35 gerichte tests zonder overslaan
(`rtg-drop-workspace-receiver-verified.log`), inclusief de echte client via
account-HTTP en de Chromium-proef met twee zelfstandig ingelogde contexten,
de echte composer en lokale opslag. De modulehost/runtime is een kleine
fixture; de transfercontroller wordt rechtstreeks aangeroepen. Dit is geen
toets van toekomstige knoppen, volledige app, geïnstalleerde PWA of fysieke
meertoesteloverdracht.

De eerste build maakte de minificatie maar weigerde de achterhaalde
gebruikersappafbeelding (`rtg-drop-workspace-receiver-build.log`). Na echte
opname slaagt de build: 974 serveerbare scripts, bouwstempel `c66fe7c3`
(`rtg-drop-workspace-receiver-build-final.log`). De gebouwde browserproef
slaagt 1/1 en vergelijkt alle vijf uitgeserveerde controllers byte-voor-byte
met de minificatie (`rtg-drop-workspace-receiver-built-browser.log`). De
taalbewijsronde slaagt 27/27; volledige 114-taalvrijgave blijft false
(`rtg-drop-workspace-receiver-language.log`). Rondes overlappen en worden
niet opgeteld. Geen PostgreSQL- of volledige kandidaatkwalificatieclaim.
Broncommit: `a9ce5a6518`. De vijftien bestaande registerstappen zijn daarna
uitgevoerd (`rtg-drop-workspace-receiver-registers.log`) en de statische
huisregels slagen (`rtg-drop-workspace-receiver-static.log`).

De gelezen remote CI op de vorige head `8cf6960690` (run 52068085048,
mergecandidate `ffb25de84892e7ff0eec6b9affda47f9e298dfcf`) haalt nu de
deltapoort en de overige voorbereidende broncontroles. De registerfase faalt
op vijf toetsen: financiële herkomst, de routebasis van EXECUTION_MAP,
MUTATIESEMANTIEK, routedekking en de kantoorprojectie van die dekking. De
volledige vervolgtests zijn overgeslagen. Deze kandidaat is geen bewijs voor
de later toegevoegde clientflow.
De bestaande generators hebben ROUTEBRON, MUTATIESEMANTIEK en EXECUTION_MAP
vervolgens opnieuw afgeleid, gevolgd door de twee Loop Fabric-projecties
(`rtg-drop-workspace-route-registers.log`,
`rtg-drop-workspace-route-projections.log`). ROUTEBRON telt nu 5759 aangeboden
routes; de executiekaart omvat 5648 POST-paden. De 181 voor AI bereikbare
rol/route-paren zijn ongewijzigd. De semantiekmeting behoudt 77 verklaringen
en 1790 beproefde routes; de zeven toevoegingen zijn in deze algemene meting
onverklaard gebleven, zonder een proefresultaat te verzinnen.
Alle 79 gerichte register-, bundel-, werkruimtecontract- en bronherkomsttests
slagen zonder overslaan (`rtg-drop-workspace-receiver-register-tests.log`).
Financiële herkomst en de daadwerkelijke routedekkingspoorten zijn hiermee
niet gesloten.

### CONTINUITY-inspectie via RTG Link (27 december 2026)

Vanaf basis `e67db34ccf017ddf6aa1bd3516dcbd72178a1f61` registreert de
accounteigenaar `workspace.inspectie` in de bestaande Link-laag. Alleen de
afzendersessie kan bij een actueel OFFERED-aanbod met exacte versie en digest
een code van twee minuten uitgeven. Alleen de geadresseerde tweede sessie van
hetzelfde account krijgt een minimale inspectiekaart. De kaart bevat geen
checkpoint, sessiereferentie, sessie-ID, receipt of token. Iedere scan leest
opnieuw via de bestaande accountservice. De route leent alleen een gebonden
inspectiefunctie; Link krijgt geen algemene accountopdracht of bearer-token.

Scannen verandert geen overdrachtsstaat. Algemene capabilityacceptatie weigert
de code. Acceptatie, intrekking en uitloggen van de bron sluiten oude codes,
ook bij hergebruik van dezelfde HTTP-herhaalsleutel. De scan heeft nog geen
vrijgegeven browservervolgknop; de afzonderlijke accountbevestiging en toepassing
in de werkruimte-UI zijn de volgende stap. Sessies bewijzen geen fysieke devices.
De bestaande lokale pilotbeperking blijft gelden.

De eerste ronde eindigde 8/11: de resolver gaf de nieuwe servercontext nog niet
door, en de unitfixture miste de bestaande Express-headerlezer
(`rtg-drop-continuity-link-first.log`). Na herstel slaagden de nieuwe ketens;
de gecombineerde ronde eindigde 34/35 doordat de bestaande bronvormcontrole de
aanvaarder-lijst op een eigen regel verwacht (`rtg-drop-continuity-link-final.log`).
Die opdracht noemde ook het niet-bestaande `test/grenzen.test.js`; dat bestand
is niet uitgevoerd en levert geen bewijs. Na bronvormherstel en expliciete
selectie van `test/domeingrens.test.js` slagen 63/63 tests zonder overslaan
(`rtg-drop-continuity-link-verified.log`): bestaande Link- en domeingrenzen,
Bestanden-Link, acht echte CONTINUITY-HTTP-ketens en twee adapter/contextproeven.
Geen browser-, PostgreSQL- of volledige CI-claim.

De eerste statische ronde vond zes achterlopende afdrukken: ARCHITECTUUR,
BEWIJS, OBJECTMODEL, HANDLERWACHT, COMMERCE en FUNCTIES
(`rtg-drop-continuity-link-static-first.log`).
De vijftien bestaande registerstappen zijn daarna uitgevoerd op broncommit
`d44856746e` (`rtg-drop-continuity-link-registers.log`).

De online CI op de vorige head `e67db34ccf` (run 52066761602) strandde in de
deltapoort: de bronzoeker herkende de zeven routes niet in de HTTP-test omdat
die prefix en actie samenvoegde. De overige zeventien voorbereidende stappen,
waaronder de huisregels, slaagden; de volledige tests werden overgeslagen.
De daadwerkelijke HTTP-test gebruikt nu een gesloten map van volledige
routepaden, en slaagt opnieuw 8/8 (`rtg-drop-continuity-link-http-literal.log`).
Er zijn geen losse bewijscommentaren of versoepelde normen toegevoegd.
De deltapoort slaagt vervolgens tegen de werkelijke PR-basis `593b1309d90d`
(`rtg-drop-continuity-link-delta.log`). De statische huisregels slagen eveneens
(`rtg-drop-continuity-link-static-final.log`). De vormregisters zijn met hun
bestaande bronherkomst bijgewerkt; hun architectuurconclusie verandert niet.
De gerichte registerronde eindigde 79/80: uitsluitend de Experience-bronhash
liep achter na de wijziging van de HTTP-testpaden. Na hergeneratie veranderde
alleen die hash en slagen alle 17 Experience-tests
(`rtg-drop-continuity-link-register-tests.log`,
`rtg-drop-continuity-link-experience-register.log`,
`rtg-drop-continuity-link-experience-tests-final.log`). Rondes worden niet
opgeteld; dit is geen volledige kandidaatkwalificatie.

### CONTINUITY via de echte leden-HTTP-poort (27 december 2026)

Vanaf `f9883db0b3187421b7a3d55287e740a20f6d922f` sluit
`ik-workspace-continuity.js` de contractkern aan op de bestaande ledenpoort,
sessiereferentie en accounttransactie. De zeven POST-routes onder
`/api/ik/workspace/continuity/` zijn `prepare`, `offer`, `accept`, `inspect`,
`read`, `status` en `revoke`. De uitvoerpilot vereist
`RTG_DROP_CONTINUITY_PILOT=1`, test/development en lokale accountopslag.
Productie en geconfigureerde PostgreSQL-uitvoering blijven gesloten tot hun
eigen kwalificatie. Geautoriseerde status en intrekking blijven bereikbaar
bij een uitgeschakelde uitvoervlag. De latere Link-adapter staat hierboven;
de Drop-UI, apparaatuitvoering en volledige PWA-keten zijn nog niet bewezen.

De server leidt account en bronsessie af uit het echte token. Het bestaande
sessieregister selecteert uitsluitend een andere sessie van hetzelfde account;
de ontvanger moet daarna zelfstandig met precies die sessie inloggen.
De bronreferentie is aan de intentdigest gebonden en wordt niet in de
CONTINUITY-antwoorden getoond. Na asynchrone controle volgt een nieuwe lezing
onder de accounttransactie en een synchrone hercontrole aan de effectgrens.
Uitloggen van de bron sluit acceptatie en checkpointlezing. Status en
intrekking van een bestaande intent blijven voor de geldige deelnemer mogelijk.

De accountschrijver beschermt `interface.continuityIntents`: een gewone
accountmutatie mag die staat niet toevoegen, verwijderen of terugzetten.
Een oud volledig dossier krijgt 409 in plaats van een nieuwere intrekking
te overschrijven. De domeintransactie bewaart intent, bon en de bestaande
workspace-auditregel samen. Een mislukte opslag bevestigt geen acceptatie.
Bij iedere retry beslist de accounteigenaar opnieuw; beide transportcaches
laten deze routes daarom door via de bestaande ontvangstconfiguratie.
De pilot gebruikt `operationId` en bevestigde intent/versie/digest als duurzame
retry-identiteit. Volledige RXP-headerbinding en interoperabiliteit blijven
onderdeel van de nog open protocolkwalificatie.

Bewijs: eerste kern/account/HTTP-ronde 29/29
(`rtg-drop-continuity-http-first.log`), vervolgens 69/69 gerichte
opslag-/account-/servicegrensregressies (`rtg-drop-continuity-http-boundaries.log`).
De aanvullende echte HTTP-retryproef faalde eerst 5/6: een herhaalde
request-sleutel kreeg na intrekking een oud checkpoint uit de transportcache
(`rtg-drop-continuity-http-retry-first.log`). Na aansluiting op de bestaande
domeinontvangstconfiguratie slaagt de gecombineerde ronde 36/36 zonder skips
(`rtg-drop-continuity-http-retry-final.log`). Deze omvat zes echte HTTP-ketens,
SQLite-opslagfoutinjectie, bronlogout vlak na de asynchrone controle en een
vervallen ledenbesluit vóór het effect. Rondes overlappen. Geen PostgreSQL-,
cluster-, browser- of volledige CI-claim voor deze HTTP-stap.
De eerste statische ronde (`rtg-drop-continuity-http-static.log`) meldde
zes achterlopende registers en een lokale headerextractie zonder zichtbare
verifier binnen het analysevenster. De route gebruikt nu de bestaande
`bearerVan`-extractor; de service verifieert nog steeds via de accounteigenaar.
De afsluitende autorisatie-/HTTP-ronde slaagt opnieuw 36/36
(`rtg-drop-continuity-http-auth-final.log`). De registers worden uit deze
bron herleid; geen norm of toegangseis is versoepeld.
Na zestien registerstappen op `3beb682a69` slaagt de statische vervolgcontrole
(`rtg-drop-continuity-http-static-final.log`). Het mutatiecontractregister is
daarna opnieuw met de bestaande invoerspoor-preload gegenereerd, zodat de
bronherkomst behouden blijft (`rtg-drop-continuity-http-mutation-provenance.log`).

De eerdere remote CI op `f9883db0b3`, run `52065059799`, gebruikte mergecandidate
`c2018244daaa636fc39f5d51d1f3cef8fb958f09`. De registerfase faalde op zeven
controles: CAPABILITEIT, EXPERIENCEWERKT, GROEPVORM en PLAATSVORM achterhaald;
financiële herkomst 251 tegenover norm 182; twee routedekkingscontroles met
39/5752 ongedekte routes. De overige voorbereidende fasen slaagden, maar de
volledige vervolgtests zijn overgeslagen. Het opgehaalde voorbereidingsrapport
staat buiten de repository in `rtg-drop-pr811-f9883-preflight`. Dit is geen
kwalificatie van de nieuwe HTTP-bron.
CAPABILITEIT en EXPERIENCEWERKT zijn in de registerronde herleid; GROEPVORM
en PLAATSVORM vervolgens op de schone basis `eb7f9d09a5`, met invoerspoor.
Hun conclusie blijft een domeinprojectie, geen nieuw algemeen groep- of
plaatsobject. De gerichte register-/transport-/bestaande Drop-HTTP-ronde
eindigde 156/157 (`rtg-drop-continuity-http-register-tests.log`): alleen de
mutatie-inventaris telde de zeven nieuwe routes nog niet. Na afzonderlijk
afleiden, vastleggen en inventariseren slaagt de contractregistercontrole
30/30 (`rtg-drop-continuity-http-mutation-tests-final.log`). Dat laatste log
bevat uitsluitend `mutatiecontract.test.js`; een apart bestand
`mutatieinventaris.test.js` bestaat niet en levert geen aanvullend bewijs.
De 3062 afgeleide contracten blijven BLOCKED; hergeneratie actualiseert hun
bronaftekening en de registratie van twee bestaande gastdeuren, zonder hun
route-autorisatie te wijzigen. Geen volledige CI- of routedekkingsvrijgave.

### Accountopslag en sessiereferentie voor CONTINUITY (27 december 2026)

Vanaf bronbasis `73d02c8a14882179686f9aeac2143eb32bc23a1f` leest
`accounts.wijzigMemberState` de bestaande accountstaat strikt. Onleesbare
inhoud of een niet-object wordt geweigerd voordat de callback begint; de
oorspronkelijke opslag blijft behouden. Alleen een ontbrekende member_state
wordt als leeg object opgebouwd. Dit voorkomt dat een voorkeurswijziging
intrekkingen of ontvangstbewijzen vervangt bij een leesfout.

De bestaande accounteigenaar kan daarnaast uit een geverifieerd sessietoken
een interne sessiereferentie maken. Die bevat account, sessie, uitgifte/verval
en de bestaande intrekkingssleutels, geen bearer token. De referentie is geen
credential en mag niet uit clientinvoer als gezag worden overgenomen.
Controle leest opnieuw accountstatus, sessiegrens, token- en sessieintrekking.
Een geconfigureerde PostgreSQL-bron wordt via de bestaande intrekkingsoutbox
opnieuw geraadpleegd; onzekere opslag of Redis-leiding levert geen geldig
oordeel. Er is geen nieuwe tabel, identiteitsroute of cryptografische suite.

Deze eerste functies waren nog niet aangesloten op HTTP of Link. De hierboven
beschreven HTTP-stap bindt de referentie binnen vertrouwde accountopslag en
controleert haar naast de actuele ledenpoort bij de uitvoeringsgrens. Link
blijft open. Een eerder geldig asynchroon oordeel geeft geen blijvend gezag.

Bewijs: `rtg-drop-continuity-storage-strict.log` 26/26, vervolgens
`rtg-drop-continuity-session-reference.log` 47/47. De afsluitende gerichte ronde
`rtg-drop-continuity-storage-session-final.log` slaagt 88/88 zonder skips:
werkelijke SQLite-accountopslag, sessiereferenties, bestaande intrekking/token-
regressies, contractkern, workspace-HTTP en twee bestaande gebruikers van
conditionele accountmutaties. De gerichte gedeelde-bronproef gebruikt een
outbox-double en is geen nieuwe PostgreSQL-runtime- of clusterkwalificatie.
Rondes overlappen; geen volledige CI- of end-to-end-CONTINUITY-claim.
De eerste statische ronde (`rtg-drop-continuity-storage-static.log`) meldt
drie achterlopende afdrukken: ARCHITECTUUR, BEWIJS en FUNCTIES. Dit resultaat
blijft staan naast de vervolgcontrole na hergeneratie.
Na hergeneratie op `971d5300bb` slaagt de statische vervolgcontrole
(`rtg-drop-continuity-storage-static-final.log`). Daarnaast slagen 46/46
accounttransactie-, domeingrens- en FUNCTIES-afdruktests
(`rtg-drop-continuity-storage-boundaries.log`). Dit zijn gerichte controles,
geen volledige remote kandidaatkwalificatie.

### CONTINUITY-contractkern (27 december 2026)

Op basis `55707c7276ef4814e5866b2955a6d7439ebb51ef` is de contractkern
toegevoegd in `workspace-continuity-contract.js` met de gesloten bronprojectie
in `workspace-continuity-schema.js`. Deze eerste kern was nog niet gemonteerd
op HTTP of Link; de huidige HTTP-stap staat hierboven. Hij draait binnen
dezelfde accounttransactie via `accounts.wijzigWorkspaceContinuity`,
met actor/sessie uit de ledenpoort en een verse
autorisatiefunctie. Een ontbrekend, onbekend of falend besluit sluit hem.
De tests gebruiken hiervoor expliciete doubles; zij bewijzen geen nieuwe
authenticatie, opslagduurzaamheid of releasepoort.

Het eerste profiel betreft uitsluitend de opgeslagen standaardwerkruimte van
hetzelfde account. De serverprojectie bevat vaste route-ID `workspace.default`,
schema- en bronrevisie, modulevolgorde, verborgen/actieve module en dichtheid.
Geen vrije URL, formulierinhoud, token, cookie, DOM of chatcontext. Beschadigde
voorkeuren worden geweigerd in plaats van stil als lege werkruimte overgedragen.
De bron- en doelsessie moeten verschillend zijn; de eigenaar en beide sessies
staan in de onveranderlijke intentie. Een wachtwoordsessie bewijst geen fysiek
toestel; aansluiting moet dat onderscheid blijven tonen.

Voorbereiden legt een DRAFT vast bij de accountwerkruimte; afzonderlijke
bronbevestiging maakt OFFERED, afzonderlijke doelbevestiging ACCEPTED.
Inspectie verstrekt geen checkpoint aan het doel. Alleen de exacte doelsessie
mag na acceptatie het checkpoint lezen, onder actuele vlag-/autorisatie-/
bronrevisiecontrole. Geautoriseerde statuslezing houdt de bon beschikbaar na
verval, intrekking of uitschakelen, zonder checkpointinhoud te leveren.
De bon zegt `CHECKPOINT_AVAILABLE` en
`appliedOnDevice: false`: geen voltooide apparaatuitvoering geclaimd.
De vaste pilotgeldigheid is vijf minuten; maximaal honderd intents blijven
bewaard, inclusief intrekkingen en bonnen, zonder stille evictie. Retentiebeleid
en opruimen zijn nog niet geïmplementeerd.

Retries behouden intentie en bon; gewijzigde betekenis van een operationsleutel,
verkeerde sessie, andere eigenaar, oude revisie of afwijkende bevestigingsdigest
worden geweigerd. Intrekken verhoogt de intent-epoch en blijft beschikbaar als
de uitvoervlag uit staat. Intrekking/verval blokkeren oude reads en retries.
Vlag, bron en verval worden opnieuw getoetst aan de effectgrens. Dit is nog het
vaste pilot-hashtuple, geen JCS-/rxp/1-interoperabiliteitsclaim.

Bewijs: de eerste kernronde slaagt 8/8 (`rtg-drop-continuity-contract.log`).
De uitgebreide ronde slaagt 32/32 inclusief bestaande werkruimte-HTTP- en
clientregressies (`rtg-drop-continuity-contract-verified.log`); die HTTP-tests
gaan over de bestaande voorkeurroute, niet over de nieuwe contractkern.
Na aanscherping van vlag/verval aan de effectgrens slagen 13/13 kernproeven
(`rtg-drop-continuity-contract-boundary.log`). De eerste statische ronde meldt
vijf achterlopende registers: ARCHITECTUUR, BEWIJS, OBJECTMODEL, COMMERCE en
FUNCTIES (`rtg-drop-continuity-contract-static.log`). Heropbouw volgt op de
vastgelegde bron; dit is geen geslaagde volledige CI. De vijftien registerstappen
op `e02373904d` slagen (`rtg-drop-continuity-contract-registers.log`). Daarna
zijn statuslezing en de toestand/bon-consistentie aangescherpt; alle vijftien
kernproeven slagen (`rtg-drop-continuity-contract-status.log`). Deze rondes
overlappen en worden niet opgeteld.
De registerheropbouw op `40db94a2f3` slaagt opnieuw; daarna slagen alle
statische huisregels (`rtg-drop-continuity-contract-static-final.log`) en
72/72 gerichte objectmodel-/commerce-/functieregister-, domeingrens- en
contractkerntests (`rtg-drop-continuity-contract-register-tests.log`).
Vijftien van die 72 toetsen betreffen de contractkern; het geheel is geen
end-to-end-CONTINUITY- of volledige CI-kwalificatie.

Open: concrete aansluiting op bestaande sessie-/accountintrekking en duurzame
accounttransactie met audit, HTTP-/Link-inspectie, afzonderlijke UI-bevestigingen,
doelherstel/conflictbediening en proces-/PostgreSQL-/browserbewijs. De kern
vervangt deze controles niet en maakt geen nieuwe identiteit of bewijsautoriteit.

### CONTINUITY-voorwaarde: clientconflicten en herstel (27 december 2026)

Vervolg op `51b728a12fb785bb4a047e7b8bf7e7c204f51b7e`: de bestaande
`RTGWorkspaceContinuity` gebruikt nu altijd `expectedRevision` voor serveropslag.
Het sessiegebonden lokale concept bewaart zijn serverbasis. Een jongere
clienttijdstempel geeft geen voorrang meer. Bij een afwijkende basis verschijnt
de eigen indeling naast de actuele serverindeling: volgorde, verborgen modules,
actieve module en dichtheid. De gebruiker kiest expliciet welke doorgaat.
De lokale keuze schrijft met precies de getoonde serverrevisie; een volgende
wijziging elders levert opnieuw een conflict op. De serverkeuze schrijft niets.
Na een keuze keert toetsenbordfocus terug naar de modulelijst.

Writes worden geserialiseerd. Een nieuwere lokale bewerking overleeft het
antwoord op een eerdere write en gebruikt daarna de ontvangen revisie. Bij
onzekere opslag stopt schrijven; de herstelknop leest eerst de actuele bron.
Een ontbrekende serverrevisie sluit schrijven. Revisie nul is alleen automatisch
bruikbaar voor een werkelijk nieuwe, lege serverwerkruimte zonder lokale basis;
een legacy-indeling of teruggezette revisie vraagt eveneens een keuze.
Logout/accountwisseling sluit ook open conflicten en late antwoorden.

Uitgevoerd: `rtg-drop-continuity-client-final.log` slaagt 23/23, inclusief
unit-/SQLite-HTTP-/sessiecontroles en de nieuwe echte Chromium-proef. De
browser gebruikt twee afzonderlijk ingelogde sessies van hetzelfde account en
de echte account-HTTP-route, met de werkelijke composer/controllerbron in een
kleine host/runtimefixture. De aparte toetsenbordproef slaagt 1/1
(`rtg-drop-continuity-keyboard.log`); na aanscherping van revisie nul slagen de
12 clienttoetsen (`rtg-drop-continuity-zero-revision.log`). Deze rondes overlappen.
De conflicttekst is op 390×844 visueel bekeken in de minimale fixture, zonder
horizontale afsnijding. Geen volledige appvormgeving-, geïnstalleerde PWA-,
fysieke meertoestel- of PostgreSQL-claim voor deze stap.

De eerste statische ronde (`rtg-drop-continuity-client-static.log`) noemt vijf
problemen: twee verboden lange streepjes in de UI-tekst, achterlopende
ARCHITECTUUR/BEWIJS/FUNCTIES en een achterhaald appbeeld. De tekst is gecorrigeerd.
`rtg-drop-continuity-websitebeelden.log` maakt de actuele bouwbytes (971 scripts),
bouwstempel `8d13731c`, en het nieuwe echte gebruikersappbeeld; de twee overige
rolbeelden zijn ongewijzigd hergebruikt. Het gebruikersbeeld is visueel bekeken.
Daarna slaagt `rtg-drop-continuity-built-browser.log` 1/1: beide werkelijk
uitgeserveerde controllers zijn byte-voor-byte met de geminificeerde build
vergeleken en draaien in dezelfde conflict-/toetsenbordproef. Dit kwalificeert
nog steeds de componentfixture, niet de volledige PWA. De vijftien bestaande
registerstappen slagen daarna op broncommit `ff7780bbaa`
(`rtg-drop-continuity-registers.log`). De 33 gerichte register-/bundel-/
websitewaarheidtests slagen zonder skips (`rtg-drop-continuity-register-tests.log`).
De statische vervolgcontrole (`rtg-drop-continuity-static-final.log`) meldt nog
uitsluitend achterhaald taalbewijs. De bestaande taalbewijsronde slaagt 27/27
en herbouwt de drie rapporten (`rtg-drop-continuity-language.log`); de gerichte
actualiteitscontrole slaagt (`rtg-drop-continuity-language-check.log`).
`productionReady114Languages` blijft false. Dit is geen kwalificatie van de
nieuwe conflictteksten in alle talen. Beide rode statische rondes blijven bewaard.

Dit blijft een voorwaarde bij de bestaande accountcompositie. Een expliciet
RXP-checkpointcontract met whitelist, afzender-/doelbevestiging, zelfstandige
doelauthenticatie, doelbinding, verval en intrekking is nog niet end-to-end
aangesloten; de nieuwe contractkern hierboven vormt de volgende stap. Andere
legacyclients van de voorkeurroute blijven zonder revisie kunnen schrijven;
ook hun wijzigingen verhogen de serverrevisie en worden door deze client gezien.

### CONTINUITY-voorwaarde: conditionele werkruimteopslag (27 december 2026)

Op basis `17883c475a30f6caf9a90572a30d100e172f7adc` is de bestaande eigenaar
van werkruimtecompositie onderzocht. `/api/ik/workspace` bewaart uitsluitend
modulevolgorde, zichtbaarheid, actieve module en dichtheid in het eigen account.
De Travel-hervatfunctie bewaart juist tab-/sessiegebonden velden in RTGIntent;
dat is geen servercheckpoint en geen bestaande cross-device-overdracht.

De bestaande werkruimteroute geeft nu een serverafgeleide monotone `revision`
terug. `/api/ik/workspace/zet` accepteert `expectedRevision` en controleert die
binnen `accounts.wijzigMemberState`, dezelfde accountschrijfgrens als bestaande
conditionele voorkeuren. Bij conflict volgt 409 `WORKSPACE_CHANGED` met de
actuele eigen compositie; de toestand blijft ongewijzigd. Een clientrevisie in
de compositie zelf wordt genegeerd. Ongeldige, onleesbare en uitgeputte tellers
worden geweigerd. Revisies zijn gescheiden per werkruimtescope.

Bestaande clients mogen voor compatibiliteit nog zonder `expectedRevision`
schrijven; ook die writes verhogen de teller. Dit is dus **nog geen volledige
bescherming van alle bestaande clients**, en geen RXP CONTINUITY-capability.
De toekomstige checkpointadapter moet de revisie verplicht binden, beide
bevestigingen en zelfstandig ingelogde doelsessie controleren. Bij deze eerste
serverstap ontbrak de clientbediening nog; het vervolg hierboven voegt die toe.
Checkpointwhitelist, doelbinding, verval en duurzame intrekking blijven open.
Er worden geen tokens geëxporteerd.

Gericht bewijs: `rtg-drop-continuity-baseline.log` slaagt 11/11 vóór wijziging.
De eerste CAS-ronde (`rtg-drop-continuity-cas.log`) slaagt 14/15: de test verwachtte
ten onrechte 409 bij een exacte herhaling van het succesvolle verzoek. De
bestaande idempotencypoort retourneert terecht het eerdere 200-antwoord. Na
correctie toetst de ronde expliciet diezelfde uitkomst én ongewijzigde revisie:
`rtg-drop-continuity-cas-verified.log` slaagt 15/15 zonder skips. Daarin krijgen
twee concurrerende HTTP-writes één winnaar en één conflict; verouderde writes,
ongeldige revisies, scope-isolatie en bestaande sessiegrenzen worden getoetst.
Dit is SQLite-HTTP-/unitbewijs, geen PostgreSQL-, multi-process-, fysieke
meertoestel- of volledige PWA-kwalificatie.
De statische ronde (`rtg-drop-continuity-static.log`) meldt uitsluitend een
achterlopend BEWIJS.md. Dat register is opnieuw gegenereerd; de gerichte
`scripts/bewijs.js --controle` slaagt (`rtg-drop-continuity-bewijs-verified.log`).
Geen volledige nieuwe CI- of browserronde voor deze bronwijziging geclaimd.

### REQUEST: verzoek en antwoord afzonderlijk (27 december 2026)

Op basis `bdefd2cee205e3e9edead0eba814251f50c7dd4e` is REQUEST toegevoegd
binnen dezelfde Bestanden-eigenaar en Link-inspectieroute. De afzonderlijke vlag
`RTG_DROP_REQUEST_PILOT=1` is standaard gesloten en werkt alleen naast de
bestaande synthetische ontwikkel-/testpilot. Productie blijft gesloten.

De verzoeker hoeft geen bestand te bezitten. Het verzoek legt de geadresseerde,
het gevraagde antwoordtype SHARE/COPY, de bevestigde digest en vaste deadlines
vast. Aannemen registreert uitsluitend `documents.drop.request`, zonder bytes,
leesrecht of grant-epochverhoging. De aanbieding vervalt na tien minuten; een
antwoord kan tot zestig minuten na voorbereiding worden aangeboden en uitgevoerd.
Het scherm toont deze gevolgen; er verschijnt geen leesknop bij een verzoek.

De antwoordende bronhouder kiest zijn eigen proefdocument en bereidt een nieuw
SHARE/COPY-contract voor. De server bindt dat aan `inReplyTo`, `requestDigest`
en `requestEpoch`; de nieuwe bevestigingsdigest en ontvangstbon dragen die
koppeling. Beide personen bevestigen opnieuw. Sluiten/verlopen van het verzoek
of uitschakelen van REQUEST stopt onafgewerkte antwoorden, ook bij de laatste
controle na COPY-byteopslag. Een voltooid antwoord blijft een afzonderlijk
contract: COPY blijft een eigen bestand; SHARE behoudt zijn eigen verval en
intrekking. Sluiten van het verzoek trekt dat afzonderlijke SHARE-recht niet in.
Meerdere afzonderlijk bevestigde antwoorden zijn mogelijk binnen het bestaande
intentquotum; er is geen automatische vervulling of bundelcommit.

Uitgevoerd bewijs, uitsluitend synthetisch en zonder productieclaim:

- `rtg-drop-request-unit-link.log`: 44 gerichte unit-/Link-regressieproeven geslaagd
  op de eerste backendversie; geen HTTP- of browserbewijs voor die ronde.
- `rtg-drop-request-http.log`: 8/8 REQUEST-unit-/echte SQLite-HTTP-proeven geslaagd.
- `rtg-drop-request-ui.log`: COPY en REQUEST geslaagd, SHARE-fixture gefaald omdat
  de expliciet geladen scripts de afgesplitste voorbereidingsmodule misten.
  De fixture is bijgewerkt; geen timeout of norm verruimd.
- `rtg-drop-request-verified.log`: 13/13 gerichte REQUEST-unit-/HTTP-, drie
  browser- en domeingrenstoetsen geslaagd, zonder overslaan, na fixtureherstel
  en aanscherping van de REQUEST-vlagcontrole bij Link-inspectie van antwoorden.
- `rtg-drop-request-share-visual.log`: 9/9, inclusief zelfstandig SHARE-antwoord
  en opnieuw de echte REQUEST/COPY-antwoordbediening. Twee bevestigingskaarten
  op 390×844 visueel bekeken: kop, ontvanger, profiel en volledige referenties
  leesbaar zonder horizontale afsnijding. De kaart scrolt naar gevolgen/acties.
- `rtg-drop-request-regression.log`: 79/79 bestaande SHARE/COPY-, toelatings-,
  sessie-, Link-, HTTP-, sluitings- en SQLite-herstelproeven geslaagd, geen skips.
- `rtg-drop-request-static.log`: de statische ronde eindigt rood op vijf
  achterlopende afgeleide bestanden: ARCHITECTUUR.md, BEWIJS.md, OBJECTMODEL.json,
  COMMERCE.json en FUNCTIES.md. Heropbouw volgt op de vastgelegde broncommit;
  deze eerste ronde wordt niet als geslaagd gepresenteerd.
- Broncommit `e0ed788f4f`: de vijftien registerstappen zijn geslaagd
  (`rtg-drop-request-registers.log`). Daarna slagen de statische huisregels en
  125/125 geselecteerde proeven, waaronder register-/modulegrens-/websiteproeven, zonder overslaan
  (`rtg-drop-request-register-verification.log`). Geen nieuwe build- of remote
  kandidaatkwalificatie uit deze registerronde afleiden.
- Vervolg op `da88154a3a`: hetzelfde REQUEST-HTTP-scenario draait nu op SQLite
  en een afzonderlijke PostgreSQL-database. `rtg-drop-request-pg-audit.log`
  slaagt 2/2; auditfouten bij verzoekacceptatie en COPY-antwoord rollen beide
  Bestanden-standen terug, concurrerende retries delen dezelfde ontvangstbon.
- `rtg-drop-request-pg-recovery.log`: 11/11 PostgreSQL-proeven geslaagd, geen
  skips. REQUEST en een SHARE-antwoord zijn getest met SIGKILL vóór/na commit,
  herstart en oude snapshot na verzoekintrekking. De verzoekbevestiging houdt
  epoch nul en geeft geen inhoud; expliciete sluiting blijft duurzaam. De
  bestaande PostgreSQL-proef met asynchrone WAL-default meet ook voor REQUEST
  dat de Drop-transacties `synchronous_commit=on` afdwingen. Dit is procesuitval,
  geen fysieke stroomuitval of volledig databasecluster-/backupherstel.
- `rtg-drop-request-build.log`: build geslaagd, 971 serveerbare scripts
  geminificeerd. De drie browserflows slagen daarna opnieuw. De gecombineerde
  ronde `rtg-drop-request-built-browser.log` eindigt 10/11: alleen de algemene
  PG-inventariscontrole faalt op de vier reeds ontbrekende boekings-/factuur-/
  betalingsproeven; de nieuwe REQUEST-proef staat wel in `pg-toetslijst.js`.
- `rtg-drop-request-built-proof.log`: REQUEST-bediening geslaagd met
  `RTG_DROP_REQUIRE_BUILT=1`; de drie werkelijk uitgeserveerde Drop-controllers
  zijn vooraf byte-voor-byte vergeleken met de geminificeerde buildbestanden.
- De eerste statische vervolgcontrole (`rtg-drop-request-pg-static.log`) vond
  twee afgeleide overzichten achterhaald na uitbreiding van de tests:
  ARCHITECTUUR.md en FUNCTIES.md. Beide zijn opnieuw gegenereerd; het oorspronkelijke
  rode resultaat blijft bewaard. De productcode is in deze bewijsstap niet gewijzigd.
- `rtg-drop-request-pg-static-final.log`: na hergeneratie slagen alle statische
  huisregels. De aanvullende ronde `rtg-drop-request-pg-register-tests.log`
  slaagt 18/18, waarvan zes de functieafdruk toetsen. De overige twaalf gaan
  over onderwijsbewijs en geo-kaartparsing: de bestandsnamen `bewijs.test.js`
  en `kaart.test.js` zijn geen registertoetsen en leveren geen Drop-bewijs.
  Diezelfde twaalf zaten ook in de eerdere geselecteerde ronde van 125.

Rondes overlappen; aantallen niet optellen. Node 26.15.0 en de bestaande Chromium
160.0.8195.19-distributie, geen fysiek toestel of geïnstalleerde PWA. De lokale
schijf was tijdelijk niet schrijfbaar; die mislukte starts leveren geen bewijs.
De volledige remote kandidaatkwalificatie, fysieke crash-/cluster-/backup-
en browsermatrixkwalificatie blijven open; de hierboven genoemde gerichte
PostgreSQL- en buildproeven vervangen die niet.
HANDOFF, DELEGATE, CONTINUITY, transport/E2EE, federatie en de volledige twintig
capabilityprofielen zijn hiermee niet afgebouwd.

### SHARE en COPY

Een lid opent in Bestanden het vaste proefdocument, kiest een bestaande codenaam
en bevestigt een exact, bevroren voorstel. De geadresseerde ziet het aanbod in
Bestanden, bekijkt dezelfde intentie en accepteert of weigert. Pas na acceptatie
kan uitsluitend die ontvanger de vaste tekst lezen. Bij SHARE kunnen beide
partijen toegang stoppen; een voltooid ontvangstbewijs blijft zichtbaar. De
afzonderlijke COPY-pilot maakt na beide bevestigingen een zelfstandig bestand
bij de ontvanger. Die ontvangen kopie is niet intrekbaar.

De bestaande RTG Link-bevestigingskaart wordt hergebruikt. Een optionele native
`dialog` gebruikt de bestaande DS-component, houdt toetsenbordfocus binnen de
modal en laat annuleren zonder domeineffect. De Link-koppeling is vervolgens
aangebracht via de bestaande capability-drager en ledenpoort: de code inspecteert
alleen een actueel aanbod voor de exacte ontvanger. De scanner verwijst naar
Bestanden, waar afzonderlijke bevestiging nodig blijft. Details en de grenzen
van het uitgevoerde bewijs staan in `docs/rtg-drop-link-source.md`.

## Eigendom en contract

- `server/kern/bestanden-drop.js` bewaart intents in
  `bestanden['lid:' + eigenaar].dropIntents`. De bestaande kluis is de eigenaar.
- Alle beslissingen lopen door `bewerkCollectie('bestanden', ..., { duurzaam: true })`.
  Ook reads herlezen de autoritatieve stand. Alleen SQLite/PostgreSQL-opslag wordt
  toegelaten. De gerichte PostgreSQL-opslag- en HTTP/auditproeven staan hieronder; dit is nog geen
  volledige PostgreSQL-HTTP- of productiekwalificatie.
- SHARE maakt geen `gedeeldMet`-grant: de ontvanger krijgt geen toegang tot de bestaande
  download-, versie- of mutatiepoorten van Bestanden.
- `rxp/pilot-1`, `documents.drop.synthetic@1`, SHARE/view,
  MANAGED_REFERENCE en doel `synthetic-pilot` zijn vaste waarden.
- `operationId` bindt een voorbereiding aan eigenaar en exacte invoer; gewijzigd
  verzoek met dezelfde sleutel geeft 409. Overgangen gebruiken intent-ID,
  statusversie en bevestigingsdigest. De transportcaches worden omzeild zodat
  herhaling altijd actuele sessie, bron en intrekking controleert.
- De digest gebruikt een vaste geordende tuple met SHA-256, **geen RFC 8785/JCS**.
  De afzenderbevestiging is aan zijn sessie gebonden; acceptatie en herhaling
  binden de ontvangerssessie. Sessietokens worden niet opgeslagen in het contract.
- Het serverbeleid wordt opgeslagen. Een andere beleidsversie blokkeert verdere
  uitvoering; inspectie en intrekking blijven mogelijk.
- DRAFT → OFFERED → COMPLETED; REJECTED is een afwijzing. REVOKED, EXPIRED en
  SOURCE_CHANGED beschrijven actuele beschikbaarheid naast het historische effect.
  Acceptatie legt grant, monotone epoch en ontvangstbewijs in één transactie vast.
- Aanbod: 10 minuten vanaf voorbereiding. Toegang: maximaal 60 minuten vanaf
  voorbereiding. Geen schuivende vervaldatum door acceptatie of retries.
- `PINNED_UNTIL_SOURCE_CHANGE`: wijziging van de bestaande documentVersion, ook
  metadata of bestaande deelrechten, sluit deze toegang. Geen stille nieuwere
  revisie en geen belofte van een blijvend beschikbaar historisch snapshot.
- Intrekking betreft deze intent, blijft duurzaam staan en heropent nooit door
  retries. Reeds gelezen of gekopieerde inhoud kan niet worden teruggeroepen.
  Dit is nog geen domeinoverschrijdende lineage-intrekking.

## Proef uitvoeren

Gebruik een afzonderlijke ontwikkel- of testinstallatie met synthetische accounts:

```sh
NODE_ENV=development RTG_STORE=sqlite RTG_DROP_PILOT=1 npm run single
```

De vlag staat standaard uit. Alleen expliciet `NODE_ENV=development` of `test`
kan de proef openen; ook met vlag 1 blijft `production` gesloten. Bij uitschakelen
blijven geauthenticeerde list/inspect/revoke bereikbaar, read en nieuwe effecten
niet. Gewone autorisatie blijft vereist.

Maak een UTF-8-bestand zonder BOM, met exact deze bytes inclusief afsluitende LF:

```sh
printf 'RTG Drop synthetic pilot\n' > rtg-drop-pilot.txt
```

Upload dit via de bestaande Bestanden-upload. De server controleert `text/plain`
en de daadwerkelijke bytes; een bestandsnaam of clientlabel is geen bewijs dat
inhoud synthetisch is. Open het bestand, vul de codenaam van een tweede
proefaccount in en kies **Proefdocument aanbieden**. Bevestig op de kaart.
Open Bestanden met het tweede account, ververs de status en accepteer het aanbod.
Controleer Lezen, Toegang stoppen en opnieuw lezen/verversen. Annuleren op de
bevestigingskaart laat hoogstens een DRAFT achter, zonder leesrecht.

De acht POST-routes staan onder `/api/bestanden/drop/`: prepare, offer, accept,
reject, revoke, inspect, read en list. Gesloten schemas weigeren extra velden;
actor en sessie komen uit de ledenpoort. Antwoorden dragen `Cache-Control: no-store`.
Een onzekere opslaguitkomst geeft 503 `drop_outcome_unknown`: inspecteer de status
of herhaal dezelfde opdracht; maak niet automatisch een nieuwe opdracht.

## Beheersgrenzen

Geen persoonsgegevens in het proefdocument; wel minimale ledenreferenties en
codenamen in de intentmetadata. Alleen afzonderlijke synthetische accounts gebruiken.
Maximaal 1.000 intents per bronaccount; daarna weigeren zonder oude intrekkingen
stil te verwijderen. De lijst toont maximaal de 100 nieuwste met een expliciete
omitted-telling. Geen automatische retentie/cleanup: definitief beleid en
accountverwijdering over alle ontvangerreferenties zijn nog een releasevoorwaarde.

Het HTTP Consent Center leest alle eigen open Drop-voorstellen en grants rechtstreeks
uit de Bestanden-transactie, ook als de pilotvlag uit staat. Het overzicht wordt
niet afgekapt op de inboxlimiet van honderd. Intrekking per rij en via de bestaande
relatie-firewall gebruikt dezelfde bronpoort; reeds ontvangen inhoud blijft gezien.
Bronstoringen worden als onvolledigheid gemeld; relaties sluiten blokkeert zolang
een bron niet bereikbaar is. Async revocatiefouten tellen als mislukt, niet als succes.
Relaties sluiten werkt op de gelezen rijen, niet als een permanente blokkade van
alle toekomstige aanbiedingen aan die partij.

Synchrone interne projecties (zoals de levensgraaf) lezen nog geen Drop-grants;
`consent-register-grens.js` vermeldt deze grens. De HTTP-projectie verwijdert die
waarschuwing uitsluitend na een geslaagde actuele bronlezing. Ontvangende partijen
beheren hun eigen ontvangen overdrachten in Bestanden; Consent Center toont de
rechten die de broneigenaar heeft aangeboden of verleend.
Het bestaande PostgreSQL-handelingsspoor gaat mee met de broncommit (gerichte
HTTP-proef hieronder). Er is nog geen Drop-outbox-abonnement, notificatie, onbekende-afzender-
filter, apart organisatie-/tenantbeleid, back-uprevocation-reconciliatie of
volledig feature-/releasepolicyprofiel. Geen echte data vrijgeven voordat deze
poorten zijn aangesloten en beproefd. Het mutatieregister markeert de routes
`BLOCKED_BY_TEST_FIXTURE`, niet als vrijgegeven.

## Verificatie

Gerichte commando's:

```sh
node --test --test-concurrency=1 test/bestanden-drop.test.js test/bestanden-drop-storage.test.js test/bestanden-drop-http.test.js test/consent-drop.test.js
node --test test/bestanden-drop-ui.e2e.js
node --test --test-concurrency=1 test/document-capability.test.js test/document-capability-storage.test.js test/linkkaart.test.js test/consent-dekking.test.js test/consent-relaties.test.js test/consent-doel-termijn.test.js
```

De UI-test vereist de bestaande Playwright-ontwikkelafhankelijkheid plus Chromium.
Hij gebruikt de echte nieuwe HTML-controls en JavaScript met de echte HTTP-server,
voor de afzender in een geïsoleerd paginaomhulsel; de ontvanger navigeert via de
werkelijke scannerbediening naar de volledige Bestanden-pagina. Intrekken verloopt
via de echte Consent Center-pagina. Geen bewijs van de volledige geïnstalleerde PWA.

De tests omvatten onbekende/andere actoren, aparte bevestigingen, verouderde bron,
exact synthetische inhoud, sessie-/beleidswisseling, kill switch, onzekere commit,
procesconcurrentie, crash vóór/na commit en accept-versus-revoke. De sabotageproef
verwijdert tijdelijk de intrekkingscontrole: de gerichte tests moeten dan falen.
Geen volledige PostgreSQL-HTTP-, iOS-, Android-, Firefox-, Safari-, load- of CI-claim.
De PR beschrijft de daadwerkelijk uitgevoerde rondes en omgevingsbeperkingen.

## Doorontwikkeling na deze stap

1. Async bronlezing, intrekking in Consent Center en de bestaande PostgreSQL-auditkoppeling
   zijn aangesloten en gericht beproefd. Werk outbox/notificatie, bron-/ontvangerbeleid,
   releaseflags, retentie en accountverwijdering uit. De Link-inspectie
   is gemonteerd; verdere adapters behouden dezelfde domeincommitpoort.
2. Kwalificeer PostgreSQL en herstel na backup naast SQLite. Meet echte platformen,
   taal, toegankelijkheid, afwezige ontvangers en fout-/herstelbediening.
3. Voeg gecontroleerde echte objectprojecties toe met expliciete classificatie,
   scope, lineage en duurzame intrekking per bronadapter. Geen generieke store.
4. Devicecontinuity gebruikt uitsluitend whitelisted checkpoints en zelfstandige
   doeldevice-authenticatie. Daarna pas begrensde handoff/mandaten via bestaande
   domeinpoorten en FABRIC/PROOF.
5. COPY, WebRTC/relay, E2EE en federatie vragen eigen transport-, sleutel-,
   classificatie- en releasebewijs. De overige capabilityprofielen blijven
   ontwerpwerk; Care, identity en financiële acties blijven buiten deze proef.

Geen automatische merge of deployment. De implementatie verandert geen bestaande
norm of productiereleasebesluit.

## Herkomst routewaarnemingen bij PR 809

De registerupdate combineert echte route- en schermjournalen uit
[geslaagde hoofdlijnrun 51923859106](https://github.com/RahulRTG/nieuwe-rtg-website/actions/runs/51923859106)
(op `bd66e53c83732a64d0ca2acbfde2f2327680eb17`) met de gerichte 79-testsronde
op broncommit `1ccaed1` van deze PR. De unie observeert 5712 van 5712 routes;
zij is geen volledige suite-uitvoering op deze kandidaat. DEKKING houdt daarom
`kwalificatie: NIET_VASTGESTELD`. Er zijn geen waarnemingen afgeleid uit alleen
routecode of registers. De bronjournalen zijn de artifacts `routejournaal`
(SHA-256 `5cddca063042577ea8b98e34cf047b4cad6b1f2e0a39ccea82e9ffd55b87fc33`)
en `schermjournaal`
(SHA-256 `9c74d5a28d58d2a54657058a199bf12c3da6d8636ff2ebc4842842a825121639`).

De ledenpoort hergebruikt de `lidAuthority`-binding uit de centrale PR 808
(bron `4276040cfc62890a27728ed3cc86fbf188bcaa9f`). De documentadapter bindt
het oorspronkelijke routepad. De montageproef `bestanden-drop-auth.test.js`
verandert sleutel, account-id, accountaanwezigheid, codenaam, pas en boardroom
in hetzelfde sessieobject tijdens ontvangeropzoeking en collectiewacht.
De oorspronkelijke onveilige controle terugplaatsen laat deze proef falen.
Een afzonderlijke overgangsproef vergelijkt de volledige bestaande bronboard
zonder `dropIntents`: documentvelden, versies, delen en operatiebonnen blijven gelijk.

## Duurzame Drop-relatiesluiting (reviewherstel)

De HTTP-sluitroute bewaart voor een uitsluitend Drop-relatie een vaste opdracht
in de bestaande bron `bestanden['lid:'+actor].documentOperations`. De namespace
`drop-close:` is gescheiden van documentopdrachten. De eerste brontransactie
reserveert actor, ontvanger, capability/policy en een geordende selectie van
intent-ID, versie, epoch en intentdigest. Pas een volgende brontransactie trekt
in en bewaart de uitkomst. Herhalen gebruikt uitsluitend deze selectie, ook na
procesherstart, een verloren antwoord, verlopen aanbod of uitgeschakelde pilot.
Nieuwe toestemmingen vragen een nieuwe expliciete opdracht.

De route vereist hiervoor één `Idempotency-Key`, `idem`,
`idempotentieSleutel` of `idempotencyKey` (16–100 letters/cijfers/underscore/koppelteken).
Tegenstrijdige aliassen en onbekende velden worden geweigerd. Dezelfde sleutel
met een andere ontvanger geeft 409. Het scherm bewaart de sleutel in
sessionStorage tot een bevestigde uitkomst. Actuele sessieautoriteit blijft
verplicht vóór iedere delegatie en iedere herhaalde antwoorduitgifte.

Gedeeltelijke uitvoering bewaart voltooide resultaten en hervat alleen de
resterende oorspronkelijke selectie. Een gewijzigde intentversie wordt als
blijvend conflict vastgelegd, niet alsnog ingetrokken. Bestaande documentbonnen
blijven behouden. De gedeelde capaciteit van 10.000 operatiebewijzen wordt niet
stil geleegd; ontbreken van duurzame opslag of capaciteit blokkeert vóór effecten.

Dit is geen generiek duurzaam Consent-commando. Uitsluitend niet-Drop-relaties
behouden hun bestaande eigenaarroute, zonder nieuwe herhaalgarantie. Gemengde
relaties worden vóór effecten expliciet geweigerd zolang een duurzame adapter
ontbreekt; afzonderlijk intrekken blijft mogelijk. De volledige Consent-keten,
PostgreSQL-herstel, browserherstel en volledige kandidaat-CI blijven open
kwalificatiepunten. De pilot blijft productiegesloten.

### Bestaande niet-Drop-ontvangst behouden

De brede bypass van de voorliggende caches betekende aanvankelijk ook dat een
oude niet-Drop-sluitopdracht nieuwe legacy-toestemming kon intrekken. Dat verschil
met main is hersteld met een expliciete ontvangstinstantie van de bestaande
idem-poort, uitsluitend na authenticatie op de legacy-sluitroute. Header en drie
bodyaliases gebruiken de hieronder vastgelegde procesvensters; actor-, route- en bodybinding
blijven behouden. Autoriteit wordt vóór een cacheantwoord en opnieuw na wachten
op een lopende opdracht gecontroleerd. De standaardinstances zijn niet gewijzigd.

Drop-partijen en actueel gemengde relaties gaan buiten deze instantie om. Er is
geen nieuwe generieke consentmotor, duurzame legacyregistratie of herstartgarantie.
De drie echte HTTP-regressies meten de brontoestemming: A sluiten met K, daarna B
verlenen, K herhalen, B blijft aan. Een afzonderlijke HTTP-montageproef gebruikt het
eigen RTG-webframework en gecontroleerde bronwachttijd voor sessie-intrekking;
zij is geen volledige PWA- of productieproef.


### Volledige legacy-mutatieroutes en vensters

De vijf omgeleide Consent-routes bestaan uit drie lezers en twee mutaties.
De lezers blijven actuele bronnen raadplegen. Zowel `/api/toestemming/intrek`
als `/api/toestemming/relatie/sluit` gebruikt voor legacy-toestemming de bestaande
post-auth-ontvangstinstantie. `laag=rtg-drop`, Drop-partijen en gemengde relaties
blijven buiten deze cache en volgen hun bestaande broncontrole/409-pad.

De geconfigureerde vensters zijn gemeten met de oorspronkelijke drie
transportlagen op main `8d0d3f9f2ed95d793fd85a51a5e6c63d90884d85`:
`Idempotency-Key`, `idem` en `idempotentieSleutel` blijven 24 uur beschermd;
`idempotencyKey` heeft 10 minuten. De laatste alias behoudt de oorspronkelijke
trim- en lengtecontrole van dubbeltik. De beperkte post-auth-instantie gebruikt
de bestaande termijnconstanten; standaardinstances blijven gelijk.

De klokproef maakte ook een historische beperking zichtbaar: zonder expliciete
`veeg` blijft de oude dubbeltikkast antwoorden langer vasthouden, omdat haar
leespad de TTL niet controleert. Dit oude opruimgedrag is niet overgenomen of
huisbreed gewijzigd. De vergelijking mét en zonder de bestaande veeg is apart
bewaard. Er is dus geen claim dat alle effectieve cachegedrag buiten de
geconfigureerde vensters identiek blijft. Na het venster kan een legacy-verzoek
opnieuw uitvoeren; dit is geen duurzame herstelgarantie.

## PostgreSQL-opslag en duurzame bevestiging (27 december 2026)

De echte PostgreSQL-proef vond dat Drop de expliciete duurzaamheidsoptie van de
bestaande collectietransactie nog niet doorgaf. Bij een database-default
`synchronous_commit=off` werden acceptatie en intrekking daardoor met die
instelling uitgevoerd. De proef faalde op twee gemeten `off`-waarden, vastgelegd
in `rtg-drop-pg-red.log` buiten de checkout. Drop gebruikt nu voor alle bronstappen,
inclusief herhaling en beide transacties van relaties sluiten, de bestaande
`duurzaam: true`-optie. De opslageigenaar controleert daarbij zijn WAL-instellingen;
Drop bouwt geen eigen duurzaamheidsmechanisme.

Node 26.15.0 / PostgreSQL 16.16 (Homebrew), eigen tijdelijke loopback-cluster en
unieke synthetische database: de laatste gerichte ronde haalde 24/24 tests, zonder
overslaan (`rtg-drop-pg-confirmed.log`). Zes daarvan gebruiken echte PostgreSQL:

- synchroon schrijven ondanks een asynchrone database-default, gemeten met een
  trigger binnen dezelfde commit, ook bij retry en relaties sluiten;
- twee afzonderlijke processen accepteren met dezelfde blijvende ontvangst;
- procesdood voor commit rolt terug, verloren antwoord na commit herhaalt de ontvangst;
- acceptatie en intrekking serialiseren; een verouderde werkkopie heropent niets;
- een gereserveerde groepsintrekking overleeft procesdood en selecteert geen later aanbod;
- een onbereikbare database geeft 503 zonder inhoud of oude grant uit de werkkopie.

De overige achttien toetsen betreffen SQLite en de bestaande domeincontracten.
De PostgreSQL-proef is opgenomen in `scripts/lib/pg-toetslijst.js`. De test maakt
en verwijdert uitsluitend zijn eigen database; de aangeleverde URL moet een
testserver met een rol met CREATE DATABASE-recht zijn. Geen echte data gebruiken.
De tijdelijke lokale cluster is na de ronde gestopt en verwijderd.

De aparte suitecontrole vond vier reeds aanwezige PostgreSQL-testbestanden buiten
de algemene CI-lijst: `boeking-collectie`, `boeking-synchronisatie`, `factuur-teller`
en `lidbetaling-crash`. Die bevinding blijft open; de Drop-test zelf is ingedeeld.
De tussenronde `rtg-drop-pg-green.log` was niet groen (30/32), mede doordat de
storingstest toen slechts een heropenbare pool sloot. Een volgende proef toonde
dat PostgreSQL geen verbindingen naar zijn eigen huidige database laat uitschakelen.
De definitieve storingstest sluit verbindingen naar uitsluitend de testdatabase
via de aparte beheerverbinding; dat is de daadwerkelijk geslaagde proef.

Niet hiermee bewezen: volledige HTTP/auditketen op PostgreSQL, server-/hostcrash,
backupherstel met revocation-reconciliatie, tenantisolatie of productievrijgave.

Na de duurzaamheidswijziging slaagde de HTTP/auth/Consent/browserronde met 38/38
zonder overslaan (`rtg-drop-durable-http.log`). Na registratie van de gemotiveerde
duurzame bronpoort en regeneratie van de inventarissen slaagden de statische
huisregels (`rtg-drop-house-pg-final.log`) en schermfunctiecontrole
(`rtg-drop-schermfunctie-check-pg.log`). De screen-route-index is statische
broninspectie, geen runtime-routedekking. De grotere indexdiff komt grotendeels
door het meenemen van de bestaande ROUTEBRON-invoermanifestgegevens.

De remote preflight op `9e8bc18a5a` in run
[52046618151](https://github.com/RahulRTG/nieuwe-rtg-website/actions/runs/52046618151)
faalde op het toen achterhaalde schermfunctieregister. Dat specifieke register
is bijgewerkt; dit vervangt geen nieuwe remote beoordeling van de volgende head.

De aanvullende schermeigenaartoets haalde 10/11 (`rtg-drop-screen-register-final.log`).
De verse index toont een nog niet beoordeeld overlap-paar buiten Drop:
`apps/living-world.html` en `apps/werk.html` delen de bestaande Experience-preview-
en uitvoeringspaden. Dat bestaande eigenaarsvraagstuk blijft zichtbaar; er is
geen norm verhoogd of eigenaarsbesluit verzonnen om de ronde groen te maken.

## Gerichte PostgreSQL-HTTP-keten en atomair auditspoor

`test/bestanden-drop-audit.pg.test.js` start de werkelijke server tegen een eigen
PostgreSQL-database en gebruikt de bestaande ledenregistratie, Bestanden-upload,
Link-code-uitgifte en resolver. De geadresseerde ziet uitsluitend inspectie;
lezen blijft geweigerd totdat het voorstel afzonderlijk is geaccepteerd. Dezelfde
Link-herhaling levert na acceptatie geen oude aanbodkaart.

De bestaande request-commitpoort schrijft al een regel `vastgelegd` in
`handelingLog` met de broncollectie. Deze koppeling is hergebruikt, niet vervangen.
Een tijdelijke database-trigger weigert uitsluitend schrijfacties naar het
bestaande auditspoor. Acceptatie en intrekking geven dan 503 en de volledige
bronintent blijft gelijk aan de vooraf gelezen toestand. Na herstel slaagt dezelfde
opdracht met bronmutatie en auditspoor. Het ontvangstbewijs blijft na intrekking
bewaard en lezen geeft 410.

De derde deelproef gebruikt het werkelijke Consent Center via HTTP: lezen van de
Drop-bron, geweigerde relatiesluiting bij auditstoring, herstel en sluiting, daarna
een nieuw voorstel en herhaling van de oude sluitopdracht. Het nieuwe voorstel
blijft DRAFT en wordt niet ingetrokken. Ook deze broncommits hebben het bestaande
handelingsspoor.

Laatste ronde: 4/4 Node-tests (hoofdtest plus drie deelproeven), 0 gefaald en 0
overgeslagen, Node 26.15.0 / PostgreSQL 16.16. Log buiten de checkout:
`rtg-drop-pg-link-consent-audit.log`. De eerste uitvoering had geslaagde
inhoudelijke controles maar faalde op een ongebruikte verwachte-foutregistratie
in de testhulp; die onjuiste verwachting is verwijderd, de strenge foutcontrole
zelf is ongewijzigd. De nieuwe proef staat in de verplichte PostgreSQL-testlijst.

Dit is een enkele echte HTTP-instance met synthetische accounts, geen bewijs
voor een volledige HTTP-cluster, E2EE, fysieke browsermatrix, backupherstel,
tenantfederatie of productie. Outbox/notificatie en de overige beleids- en
levenscycluspoorten blijven open.

Na toevoeging van deze HTTP-proef zijn de bestaande broninventarissen opnieuw
gegenereerd en de statische huisregels geslaagd (`rtg-drop-house-audit.log`).
De eerder genoemde brede CI- en eigenaarsbevindingen blijven afzonderlijk open.

## Bestandsbytes vóór publicatie van metadata

De bestaande Bestanden-eigenaar schrijft nieuwe blobs nu exclusief en bevestigt
eerst de bestandsinhoud en de betrokken directoryvermeldingen met `fsync`.
Pas daarna krijgt de metadataweg de referentie. Een schrijf- of flushfout geeft
503 zonder nieuw bestanditem; een naamconflict overschrijft of verwijdert nooit
de bestaande blob. Upload en nieuwe versies gebruiken dezelfde private bytehelper.
De bestaande kluisconfiguratie blijft leidend; dit introduceert geen E2EE-profiel.
Bij een onbesliste metadata-uitkomst blijft een mogelijk gerefereerde blob bewaard.

De gerichte foutinjectieproef was vóór de reparatie 0/5 en daarna 7/7 geslaagd.
Zij omvat bestands- en directoryflushfouten, een naamconflict, behoud van de oude
versie, een verloren metadata-antwoord en herlezen met de bestaande kluis door
een nieuw proces. Dit bewijst de gevolgde syscall- en foutpaden, geen fysieke
stroomuitval, hostfilesystemgarantie of algemene metadata-duurzaamheid.

De bredere ronde haalde 47/47, 0 overgeslagen: byteopslag, Bestanden, uploadscan,
documentcontracten, echte SQLite-processen en de Drop-HTTP-keten. De eerste
poging brak af op ENOSPC. De tweede haalde 33/40: zeven bestaande opslagfixtures
plaatsten blobs vóór database-initialisatie en werden terecht geweigerd door de
herstelpoort. De fixture initialiseert nu eerst een lege database; de
productieherstelpoort is ongewijzigd. Logs buiten de checkout:
`rtg-drop-bytes-red.log`, `rtg-drop-bytes-green.log`,
`rtg-drop-bytes-regression.log`, `rtg-drop-bytes-regression-retry.log` en
`rtg-drop-bytes-regression-fixed.log`. Node 26.15.0 op macOS; aantallen overlappen.

GitHub-run 52048845302 op c7483726 bleef rood op de bestaande financiële
herkomst- en routedekkingsregisters. De schermfunctie- en huisregelstappen
slaagden daar. Dit deelresultaat sluit die brede kwalificatiepoorten niet.

De byteopslagreparatie staat in `b049a64f3b`. Daarna zijn de bestaande
broninventarissen opnieuw gegenereerd. De statische huisregels en 75/75
inventaris-/contracttests slaagden, zonder overslaan
(`rtg-drop-byte-house-final.log`); de modulegrenstoets haalde 2/2
(`rtg-drop-byte-boundaries.log`). De 912 vervallen APPWERKT-bewijzen blijven
als open hermeting gemeld.

## COPY: geteste serverketen en latere browserbediening

De bestaande Bestanden-poort ondersteunt nu naast de ongewijzigde SHARE-default
het expliciete `verb: COPY` bij voorbereiding. Daarvoor moet naast de bestaande
synthetische pilot ook `RTG_DROP_COPY_PILOT=1` staan. De server vereist bovendien
de eigen byteadapter en quota. Dit is uitsluitend een test-/ontwikkelprofiel;
productie blijft dicht. Activeer dit profiel nog niet als gebruikersfunctie:
de COPY-keuze, aangepaste bevestigingskaart en browserkwalificatie volgen nog.

COPY bindt een afzonderlijk beleid `documents.drop.synthetic-copy@1`, doel,
ontvanger, exacte bronrevisie, verval en kopiebetekenis aan de bevestigingsdigest.
Het blijft uitsluitend het vaste synthetische tekstbestand. Het transportprofiel
heet `MANAGED_COPY`: dit is een serverkopie binnen Bestanden, geen P2P of E2EE.
Oude SHARE-intents behouden hun oorspronkelijke fingerprint en digest.

Pas bij acceptatie na het aanbod ontstaan nieuwe bytes en een zelfstandig
Bestanden-item bij de ontvanger. De ontvangende quota worden onder hetzelfde
collectieslot getoetst, inclusief bestaande versies en prullenbak. Beide
Bestanden-borden, de ontvangstbon en het bestaande requestauditspoor committen
atomair. De bon verwijst naar de ontvangen objectrevisie; retry maakt geen tweede
object. Een voorafgaande bytefout publiceert geen item. Een onbesliste database-
uitkomst bewaart mogelijk gerefereerde bytes; opruiming van ongerefereerde blobs
na definitieve rollback blijft een afzonderlijke open retentietaak.

Een voltooide kopie heeft geen blijvende bron-grant en is niet intrekbaar.
Bronverwijdering of aanbiedingsverval wist haar niet; lezen loopt vervolgens
door de gewone poort van de ontvangende eigenaar. Intrekken geeft een expliciete
weigering om terugroepen te claimen. Consent Center kan lopende kopievoorstellen
sluiten maar telt afgeleverde kopieën niet als intrekbare toegang. Een oude
sluitopdracht raakt geen later voorstel. Link inspecteert alleen; dezelfde code
kan niet via algemene capabilityacceptatie kopiëren.

De eerste zeven COPY-unitproeven faalden op de ontbrekende functie. Na bouw
slaagden de nieuwe en bestaande domeinproeven. De SQLite-HTTP/Link/modulegrens-
ronde haalde 15/15. De eerste PostgreSQL-ronde haalde 10/11: een lege kluis lezen
maakte onbedoeld een nieuw bord zonder opslagcommit (`PG_SAVE_ONTBREEKT`). De
bestaande lijstfunctie leest een lege kluis nu zonder haar aan te leggen.
Daarna slaagde de PostgreSQL-ronde 11/11, inclusief geweigerde audit, rollback
van beide borden, herstel en gelijktijdige acceptatie. De bredere laatste ronde
haalde 75/75, 0 overgeslagen: COPY/SHARE, Bestanden, bytes, SQLite-processen,
HTTP, sessie-/Link-authenticatie en Consent. Logs buiten de checkout:
`rtg-drop-copy-red.log`, `rtg-drop-copy-unit.log`, `rtg-drop-copy-http.log`,
`rtg-drop-copy-pg.log`, `rtg-drop-copy-pg-fixed.log` en
`rtg-drop-copy-final-regression.log`. Aantallen overlappen en worden niet opgeteld.

Op dat moment nog geen COPY-browserbewijs; de volgende paragraaf legt de
latere browserronde vast. Fysieke crash-/herstelproef, multi-instance
uitvoeringskwalificatie, algemene bestandsexport en afgeronde RXP-fase blijven open.

De serverketen staat in `a8ab2e008c`; `1051524d7d` controleert na de byteopslag
opnieuw sessie, schakelaar en verval vóór publicatie van het ontvangende item.
De gerichte foutinjectie-/domeinronde haalde 22/22
(`rtg-drop-copy-effect-boundary-final.log`). De echte PostgreSQL-ronde is op
deze bron opnieuw uitgevoerd: 11/11 (`rtg-drop-copy-pg-boundary.log`). Na
hergeneratie van de broninventarissen slaagden de statische huisregels en
77/77 inventaris-/modulegrenstests (`rtg-drop-copy-house-final.log`). Geen
overslaan; de bredere releasepoorten blijven open.


### COPY-bediening in Bestanden — 27 december 2026

De bestaande Bestanden-pagina biedt achter de afzonderlijke COPY-pilotvlag een
keuze tussen leestoegang en een zelfstandige kopie. Beide deelnemers zien de
serverintentie, volledige revisie en gevolgen in de bestaande Link-dialoog.
Annuleren verstrekt niets. De ontvanger opent de ontvangen kopie via zijn eigen
Bestanden-lijst en bestandspaneel; er verschijnt geen intrekkingsknop voor een
voltooide kopie. Bij een mislukte lijstverversing opent geen oud bestandspaneel.
Een antwoord van vóór een lokale sessiewisseling publiceert geen lijstinhoud.

De echte mobiele Chromium-ronde haalde 46/46, zonder overslaan:
`rtg-drop-copy-browser-final.log` buiten de checkout. Zij omvat COPY-aanbod,
annuleren door beide deelnemers, acceptatie, onafhankelijk lezen, mislukte
lijstverversing en sessiewisseling tijdens bronwacht; daarnaast de bestaande
SHARE/scanner/Consent-keten, Bestanden, gebaren, Link-kaart, buildvolgorde en
ontwerpsysteem. Beelden van bevestiging en ontvangen bestand zijn ingezien.
De centrale dialoog laat lange revisies afbreken en start bovenaan met focus
op de titel, zodat de gevolgen vooraf leesbaar blijven.

De eerdere brede poging `rtg-drop-copy-browser-recovery.log` eindigde met
exitcode 1 zonder volledige TAP-uitslag of vastgestelde oorzaak. De afzonderlijke
Bestanden-diagnose slaagde 1/1; deze herhaling verklaart de eerdere afbreking
niet. De laatste volledige geselecteerde ronde is afzonderlijk bewijs.
Dit is één mobiele Chromium-opstelling met synthetische gegevens, geen fysieke
camera-, geïnstalleerde PWA-, browsermatrix- of volledige taalvrijgave.


COPY-bediening is vastgelegd in `158f6d03d7`; de daaropvolgende build en twee
opnieuw opgenomen websitebeelden in `3f74bab04e`. De eerste build weigerde
achterlopende appbeelden; na echte opname slaagde de build
(`rtg-drop-copy-ui-build.log`, `rtg-drop-copy-ui-websitebeelden.log`,
`rtg-drop-copy-ui-build-final.log`). De laatste ronde op gebouwde bestanden en
vernieuwde registers haalde 127/127 zonder overslaan, naast geslaagde statische
huisregels (`rtg-drop-copy-ui-verification.log`). Deze ronde overlapt eerder
bewijs en wordt daar niet bij opgeteld.

Remote CI op `24772acdf9`, run 52052033776, faalde op financiële herkomst,
39 ontbrekende routebewijzen, achterhaalde kantoorweergave en drie verouderde
bronregisters. De Loop Fabric-coverage/execution en stillezing-adressen zijn
nu uit de bron hergegenereerd en gericht getoetst. De overige brede bevindingen
blijven open; een volgende kandidaat vereist eigen remote beoordeling.


### Toelating van nieuwe aanbiedingen via de sociale eigenaar

Nieuwe voorbereiding, aanbod en acceptatie vereisen nu een actuele geaccepteerde
verbinding, zonder open voogdgoedkeuring, sociale blokkade of Connection-blokkade.
De bestaande sociale eigenaar levert dezelfde actief-/blokkaderegels; Drop
onderhoudt geen eigen contactenlijst. Bestanden leest `connections`, `blocks`
en `connectionBlocks` samen met zijn eigen collectie in één getypeerde duurzame
transactie. Ontbrekend of niet exact waar betekent weigeren. De contactcollecties
worden hierbij niet gewijzigd. Onbekende afzenders kunnen geen voorstel plaatsen;
ontoelaatbare lopende aanbiedingen worden niet in de ontvangende inbox of via
Link-inspectie getoond.

Dit is toelating voor nieuwe effecten, geen automatische grant uit een
vriendschap. Afzonderlijke bevestigingen blijven vereist. Bestaande voltooide
SHARE-grants behouden hun eigen expliciete intrekkingspad; een ontvangen COPY
blijft zelfstandig bestaan. Intrekking, Consent en bestaande domeinreads vragen
geen beschikbare contactbron. Automatische cascade van een sociale blokkade naar
alle reeds verleende domeinrechten is hiermee niet geïmplementeerd.

De eerste twee gerichte proeven faalden op ontbrekende toelating
(`rtg-drop-admission-red.log`). Na implementatie slaagden 49/49 gerichte
domein-/auth-/Link-proeven en 20/20 echte HTTP-/modulegrensproeven, zonder
overslaan (`rtg-drop-admission-unit-final.log`, `rtg-drop-admission-http.log`).
HTTP-fixtures leggen via de bestaande sociale routes een wederzijds akkoord
vast; de COPY-proef controleert eerst dat een onbekende afzender wordt geweigerd.
PostgreSQL- en browserhermeting van deze wijziging zijn nog niet afgerond.


Op bron `55d1d987fd` slaagde de gecombineerde PostgreSQL-/SQLite-/browserronde
22/22 zonder overslaan (`rtg-drop-admission-pg-browser.log`). De echte
HTTP-auditproeven lezen de sociale bron via de nieuwe transactiepoort. De
geïsoleerde proces-/crashproeven injecteren expliciet een toegelaten contact en
bewijzen de Bestanden-duurzaamheid, niet sociale clusterisolatie. De Chromium-
proeven bedienen beide profielen na wederzijdse sociale acceptatie.

De eerste statische ronde na bronhergeneratie vond één registratieprobleem:
`bestanden-drop-admission.test.js` gebruikte de expliciete duurzame optie zonder
vermelding in de bestaande toegestane-aanroepenlijst. Die exacte test is nu met
reden geregistreerd; de productpoort stond al op de lijst. Het mislukte resultaat
blijft in `rtg-drop-admission-verification.log`; de daaropvolgende registertests
waren in die ronde nog niet uitgevoerd.


Na registratie in `b952d6dd44` zijn de bronregisters opnieuw gegenereerd. De
statische huisregels en 125/125 gerichte register-/modulegrens-/websiteproeven
slaagden, zonder overslaan (`rtg-drop-admission-verification-final.log`). De
22 gedragsproeven zijn een afzonderlijke ronde en worden hier niet bij opgeteld.
De bijgewerkte registratie verandert geen uitvoerend Drop-gedrag.

De remote preflight op `2d3398a1a4` (52053764722) bevestigde herstel van de
Loop Fabric- en stillezing-registers. De financiële herkomstratel, 39 ontbrekende
routebewijzen en achterhaalde kantoorweergave bleven rood. Dit is bewijs voor
die eerdere head; de nieuwe kandidaat vereist eigen beoordeling.


### Bestanden: duurzame binding van herhaalde HTTP-opdrachten

SHARE, COPY en REQUEST vereisen op prepare, offer, accept, reject en revoke
nu een Idempotency-Key. De bestaande Bestanden-intent bewaart alleen hashes
van actor, geverifieerde sessie, route, sleutel en volledige gevalideerde body.
De platte pilotprojectie is gedeeld met CONTINUITY; dit is geen JCS- of
algemeen rxp/1-contract. Veldvolgorde verandert de opdracht niet. De ruwe
sleutel en interne bindingslijst verschijnen niet in antwoorden.

Conflicten en capaciteit worden onder de bestaande collectietransactie
gecontroleerd vóór byte-effecten. Dezelfde sleutel met gewijzigde inhoud
levert 409; een identieke retry doorloopt opnieuw de actuele domeinpoort.
Intrekking, actuele bevoegdheid en featurebeleid blijven dus leidend. Er
is geen antwoordcache. Per intent gelden 32 gewone bindingsplaatsen en
twee afzonderlijke plaatsen voor intrekking. Volle gewone capaciteit
blokkeert een eerste intrekking niet. De interne Consent-route blijft de
bestaande eigenaar gebruiken, met een stabiele afgeleide opdrachtcode.

De eerste gecombineerde kernelronde haalde 51/52: één oude COPY-proef
verwachtte de versiecode waar de vroegere bindingscontrole nu terecht
drop_idempotency_conflict oplevert. De aangepaste proef controleert ook
expliciet dat er maar één bestand en één byteschrijfopdracht zijn. Deze
mislukte ronde blijft bewaard in rtg-drop-files-retry-kernel.log.
De HTTP-ronde haalde 28/28; de versterkte retry-/COPY-/REQUEST-ronde daarna
15/15, zonder overslaan (rtg-drop-files-retry-http.log en
rtg-drop-files-retry-binding.log). Dit zijn overlappende proeven.

De afzonderlijke PostgreSQL-ronde haalde 21/21 zonder overslaan
(rtg-drop-files-retry-pg.log): crashherstel, auditrollback, één kopie en
één acceptbinding, REQUEST-antwoord en CONTINUITY-accountreadbinding.
De CONTINUITY-opslagfixture is geen vrijgave van gedeelde sessieautorisatie.
Browser- en volledige kandidaatkwalificatie volgen afzonderlijk.


Op bron 0eae844ad7 slaagt de gebouwde Chromium-ronde 4/4: SHARE, COPY,
REQUEST en de volledige CONTINUITY-app. REQUEST controleert de drie werkelijk
uitgeserveerde controllers tegen de minificatie. Taalbewijs slaagt 27/27;
volledige 114-taalvrijgave blijft false. Build a079b6ff, 977 scripts,
worker rtg-app-de6de345 (rtg-drop-files-retry-build.log). Dit kwalificeert
geen andere browser, camera of geïnstalleerde PWA.

De remote preflight op eerdere head 0ee8b63bcb (run 52078590000,
mergecandidate e98fdfd34a774405dc865dbe6195e2d1ba94eaf4) slaagt voor
18 broncontroles en 807/810 registertests. Experience-bronbinding slaagt.
Financiële herkomst 251 tegenover 182, 48 ontbrekende routebewijzen en
de afhankelijke kantoorweergave blijven rood; vervolgtests zijn overgeslagen.
De afzonderlijke Slotsuite-run 52078589979 slaagt.


### HANDOFF: volledige bevestiging bij de bestaande WorkOS-eigenaar

De bestaande WorkOS-overdracht blijft eigenaar van taak, uitvoerder, historie en
praktijkBonnen. Voor aannemen, herbevestigen, intrekken, teruggeven en afronden
levert de bestaande projectie nu een handelinggebonden confirmationDigest.
Deze bindt werkruimte, taak, bron-/overdrachtversie, huidige kennisinhoud en titel,
beide personen zoals getoond, periode, instructie, indiener en acceptatiegegevens.
De vaste veldvolgorde blijft gelijk na opslag; dit is geen JCS- of algemeen
rxp/1-contract en de digest verleent geen bevoegdheid.

De bestaande mutatiepoort eist deze bevestiging vóór een nieuw effect: ontbrekend
geeft 428, veranderd 409. Het bestaande scherm stuurt de ontvangen digest mee.
Voorstellen verandert de uitvoerder niet; alleen de aangewezen vervanger met
actuele rechten en afzonderlijke verklaringen kan aannemen. De domeinbon blijft
historisch: een exact herhaalde, al voltooide opdracht wordt geen nieuwe mutatie.
Er is geen nieuwe Drop-HANDOFF-route, Link-capability of tweede opslag toegevoegd.
De aansluiting op echte RTG-account-/sessiebinding blijft de volgende stap.

De drie nieuwe negatieve kernproeven faalden eerst alle drie
(rtg-drop-handoff-confirmation-red.log). Na implementatie slagen 19/19 gerichte
kern- en bestaande HTTP-proeven (rtg-drop-handoff-confirmation-kernel.log).
De HTTP-fixture gebruikt de bestaande ontwikkel-lidtokens; dit is geen bewijs
voor de productie-accountpoort of geïnstalleerde PWA.

De eerste PostgreSQL-ronde bewees auditrollback, maar faalde daarna op de te
sterke testverwachting dat beide gelijktijdige verzoeken 200 zouden krijgen.
De bestaande request-CAS weigert het verliezende verzoek terecht met 409.
De verbeterde proef eist minstens één bevestigde commit en controleert dat een
exacte retry van de verliezer dezelfde bon oplevert, met precies één acceptatie,
één extra praktijkbon en één uitvoerder. Die ronde slaagt 1/1 inclusief echte
herstart, auditrollback en bewuste teruggave
(rtg-drop-handoff-confirmation-pg-final.log). De mislukte eerste ronde blijft in
rtg-drop-handoff-confirmation-pg.log. De nieuwe proef staat in de reguliere
PostgreSQL-inventaris.


Op bron 4845fc1823 slaagt de gebouwde vervolgmeting 29/29 zonder overslaan:
19 kern-/HTTP-proeven, twee echte WorkOS-browserketens op 390 en 1440 pixels
en acht PG-runnerinventarisproeven. Beide uitgeserveerde overdrachtcontrollers
zijn byte-voor-byte met de minificatie vergeleken; de browserrequest bevat de
digest uit het getoonde formulier (rtg-drop-handoff-build.log). Het bestaande
websitebeeld van Organisatie en zijn bronbinding zijn opnieuw opgebouwd.
Build a079b6ff, 977 scripts, worker rtg-app-de6de345. Dit bewijst de bestaande
WorkOS-bediening met ontwikkel-lidtokens, geen volledige Drop-HANDOFF-keten,
productie-accountlogin, camera of geïnstalleerde PWA.


### HANDOFF: echte accounts en actuele tenantgrenzen

De bestaande overdrachtpoort bindt nu het oorspronkelijke account, de sessie,
route en bestaande lidAuthority-controle vóór en na het wachten op de duurzame
bewerking. Ontbrekende, ingetrokken of vervangen bevoegdheid weigert met 403;
het serverafgeleide werklid moet bij hetzelfde account horen. Een clientveld
kan die identiteit niet veranderen. De drie negatieve routeproeven faalden
vóór deze reparatie (rtg-drop-handoff-account-red.log).

Een nieuwe volledige productieserverproef gebruikt echte registratie, leden,
rollen, taken, kennis en overdracht via HTTP met een geïsoleerde PostgreSQL.
Zij bewijst afzonderlijk aanbieden en aannemen, weigering van andere accounts,
vervalste actorvelden, andere werkruimtes en oude lidtokens, en een gelijke bon
zonder extra historie na harde herstart. Rollenintrekking, afgesloten of
ambigu gekoppelde tenant en uitloggen sluiten de bestaande poorten. Intrekking
wijzigt een reeds voltooide verantwoordelijkheid niet stilzwijgend.
Alleen de synthetische tenantadministratie wordt via de bestaande typed
PG-collectiepoort ingericht; de beheerdersroute daarvoor is niet gekwalificeerd.
Loopback met forwarded HTTPS bewijst geen echte TLS, fysiek toestel of PWA.

De eerste accountketen zonder tenant slaagde 1/1
(rtg-drop-handoff-account-pg.log). De uitgebreide ronde vond een bestaand
quotumprobleem: de tenantteller veranderde tussen twee opslagvloedlijnen zonder
save-markering binnen de PostgreSQL-requestkopie. De opslagpoort weigerde dit
terecht met PG_SAVE_ONTBREEKT. In die ronde slaagden de bestaande HANDOFF-PG-proef
en de volledige productiecommandobalk-browserproef; totaal 2/3, geen groene
gehele ronde (rtg-drop-handoff-account-pg-final.log).

De bestaande quotumeigenaar markeert nu iedere verandering binnen een open
requestcontext voor de gezamenlijke responsecommit. Buiten die context blijft
de bestaande opslagvloedlijn gelden; de typed collectie-eigenaar bewaart zelf.
Na reparatie slagen 11/11 PostgreSQL-proeven zonder overslaan: de volledige
account-/tenantketen, bestaande zakelijke HTTP-broker en tweeproces-commitproeven
(rtg-drop-handoff-account-tenant-pg.log). De gerichte kern-, HTTP-, quota- en
runnerinventarisronde slaagt 42/42 (rtg-drop-handoff-account-regression.log).
De rondes overlappen en worden niet opgeteld.

De productieconfiguratie van de bestaande commandobalkproef staat nu gedeeld
in test/lib/werkos-productie-env.js; uitsluitend synthetische configuratie, geen
extern mail-, media- of ankerbewijs. De nieuwe account-PG-proef staat in de
reguliere runnerinventaris. Drop-HANDOFF-adapter, Link-inspectie, algemene RXP,
clusterautorisatie en productie-/PWA-vrijgave blijven afzonderlijk open.

De volledige voorbereiding op 0238e37c01 haalde 17 broncontroles en stopte bij
de huisregel voor duurzame aanroepers: de nieuwe synthetische tenantfixture
was nog niet met reden geregistreerd. De fixture staat nu expliciet bij de
bestaande toegestane testaanroepers; de bewaargarantie en de controle blijven
ongewijzigd. De rode ronde blijft bewaard in
rtg-drop-handoff-account-pr-ready.log en het bijbehorende report.json.
Registertests en vervolgtests zijn in die afgebroken ronde niet uitgevoerd.

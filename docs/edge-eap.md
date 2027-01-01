# RTG Edge Action Protocol, versie 1

Intern platformprotocol in ontwikkeling, 27 december 2026. Geen externe
certificering en geen productiekwalificatie. De eerste aansluiting is
`/api/reisbureau/boek`, actiecontract versie 3 (protocol versie 1). Andere capabilities zijn niet automatisch aangesloten.
Het genoemde aantal van 114 applicaties is in deze ronde niet geverifieerd.

De functionele scope is bevroren voor [kwalificatie en afronding van EAP 1.0](eap-1.0-afsluiting.md). Publicatie blijft geblokkeerd totdat de negen afsluitcriteria aantoonbaar zijn afgesloten.

## Verantwoordelijkheden

Edge levert context en intentie. Rahul beheert persoonlijke doelen. EAP bewaakt
het uitvoeringscontract. Rust controleert momenteel uitsluitend de planstructuur.
Bestaande autorisatie, isolatie en domeinroutes blijven de beleidsgrens; dit is
geen bewijs dat heel SecurityOS al geïntegreerd is. De domeinserver bezit de
mutatie en reconciliatie. De bewijslaag moet onafhankelijk controleerbare
ontvangsten kunnen leveren; de huidige EAP-ontvangst is nog geen onafhankelijk
verankerd bewijs tegen een beheerder die de database manipuleert.

EAP maakt geen nieuwe catalogus van alle RTG-acties. Het reisbureau levert zijn
contract in `server/kern/reisbureau-eap.js`; de bestaande stuur-policy bepaalt
bereikbaarheid. De nieuwe protocol-eigenaar bewaart uitsluitend uitvoeringsenveloppen
in `edgeExecutions`, via de bestaande getypeerde collectiepoort. Bestaande
Experience-brokers blijven eigenaar van hun flows. Hun migratie is niet uitgevoerd;
er mag geen tweede uitvoeringsroute voor hetzelfde zakelijke effect worden geopend.

## Zeven normatieve garanties

| Garantie | Norm | Implementatie en resterende grens |
|---|---|---|
| Identity integrity | Eén duurzame identiteit per uitvoering | Server-UUID en accountgebonden envelop; herstel van een oude backup vereist nog een herstelbarrière. |
| Intent integrity | Uitvoering volgt de vastgelegde bedoeling | Domein normaliseert invoer; client controleert het voorstel; server gebruikt alleen de opgeslagen invoer. Semantische intentieherkenning is geen bevoegdheid. |
| Consent integrity | Akkoord bindt actie, invoer, contract, identiteit en geldigheid | Canonieke SHA-256-binding, korte geldigheid, expliciet akkoord en intrekking. Een hash is een binding, geen bewijs tegen volledige opslagcompromittering. |
| Execution integrity | Geen ongecontroleerd dubbel zakelijk effect | Duurzame claim vóór dispatch; domeincontrole in de transactie; geen heruitvoering van een geclaimde identiteit. Geen universele exactly-once-belofte. |
| State integrity | Onbekend blijft onbekend | `uncertain` en `needs_review` zijn echte toestanden; alleen domeinbewijs maakt `succeeded`. |
| Recovery integrity | Herstel geeft geen extra bevoegdheid | Identiteit, actuele policy en contractversie opnieuw controleren; reconciliatie kan uitsluitend lezen en bewijs vastleggen. |
| Evidence integrity | Overgangen en resultaten zijn controleerbaar | Overgangsgeschiedenis, revisie, inputbinding en domeinreferentie worden opgeslagen. Onafhankelijke verankering en bewijsmanipulatietests ontbreken nog. |

Deze normen zijn eisen aan elke aansluiting, niet een verklaring dat alle zeven
al volledig zijn gekwalificeerd.

## Gesloten toestandsmachine

```mermaid
stateDiagram-v2
  [*] --> prepared
  prepared --> authorized: exact akkoord en actuele controles
  prepared --> revoked: intrekking
  prepared --> expired: geldigheid verstreken
  authorized --> executing: duurzame eenmalige claim
  executing --> succeeded: domeinbewijs
  executing --> uncertain: onderbreking
  executing --> needs_review: onvolledig bewijs
  uncertain --> succeeded: reconciliatie met bewijs
  uncertain --> needs_review: geen volledig bewijs
  needs_review --> succeeded: later volledig domeinbewijs
```

`authorized` en `executing` worden samen in één duurzame claimtransactie
vastgelegd; er bestaat geen los in-memory akkoord dat later een effect mag vrijgeven.
De geschiedenis bevat beide overgangen. Er is bewust geen terugkeer naar
`authorized`. Ook als een crash vermoedelijk vóór het effect gebeurde, blijft een
geclaimde uitvoering gesloten voor herhaling. Een toekomstige retry-uitbreiding
vereist bewijs van afwezigheid van het effect, verse autorisatie en passende
hernieuwde toestemming. Dit protocol implementeert die uitbreiding niet.

Een timeout is geen mislukte mutatie. Bij een verloren antwoord leest de client
hetzelfde operation-ID terug. Een oude, vertraagde negatieve nameting kan een
reeds bewezen resultaat niet terugzetten. Wijzigingen aan contractversies blokkeren
uitvoering en herstel; er wordt niet stil gemigreerd tijdens een lopende actie.

## Contract en API

Het domeincontract bevat action ID, protocol- en actieversie, input-/outputschema,
permissions, preconditions, risico, side effects, kosten, reversibility,
confirmation en verification. De eigenaar levert normalisatie, autorisatie,
voorcontrole, uitvoering, resultaatvalidatie en reconciliatie. De runtime-resolver
is een expliciete koppeling naar de bestaande capability, geen algemene HTTP-proxy.

Alle ingangen gebruiken geverifieerde ledenauthenticatie en `protocol: 1`:

| POST onder `/api/member/doe/eap/` | Invoer naast protocol | Effect |
|---|---|---|
| `prepare` | `action`, `input` | Duurzaam voorstel, geen zakelijke mutatie |
| `confirm` | `id`, `binding`, `consent: true` | Eenmalige claim en domeinuitvoering |
| `status` | `id` | Eigen opgeslagen status |
| `list` | geen | Maximaal 100 eigen recente uitvoeringen voor hervatten |
| `reconcile` | `id` | Teruglezen bij domein en resultaat vastleggen; nooit opnieuw uitvoeren |
| `revoke` | `id` | Akkoord intrekken; na claim apart vastleggen, zonder zakelijke annulering te claimen |

Extra invoer op `confirm` wordt geweigerd. Alle routes vallen onder de bestaande
`/doe`-uitsluiting voor modeltools: een model kan zijn eigen akkoord niet leveren.
Identiteit komt uitsluitend uit de geverifieerde sessie. Er gaat geen token of
accountidentiteit naar Rust; alleen plantopologie.

## Transactionele grenzen

1. Voorstel committen via `bewerkCollectie(..., {duurzaam: true})`.
2. Policy en geconfigureerde motor opnieuw toetsen.
3. Akkoord en claim atomair committen onder het collectieslot.
4. Uitvoering via de bestaande stuur- en domeinroute, inclusief actuele route-auth,
   gegevenspoort en domeinvoorwaarden.
5. Het reisbureau leest de claim binnen zijn aanvraagtransactie en schrijft de
   aanvraag met dezelfde EAP-identiteit. De claim moet bij het account, de actie,
   versie, invoer en geldigheid horen. Een buitenlandse of zelfverzonnen claim
   geeft geen toegang.
6. Domeinontvangst teruglezen; pas daarna EAP-resultaat opslaan.

Bij een crash tussen 5 en 6 blijft EAP op `executing`; reconciliatie vindt de
bestaande domeinontvangst. Bij een crash vóór 5 blijft de claim bestaan, maar
ontbreekt het bewijs: `needs_review`, geen retry. De open-aanvraagcontrole en
insert van het reisbureau delen nu hetzelfde slot, ook voor gewone aanvragen.
Ketenaanvragen worden niet overschreven.

SQLite gebruikt zijn transactie-/WAL-poort; PostgreSQL de bestaande rijsloten en
commitpoort. JSON is uitsluitend geschikt voor één schrijverproces: de proeven
bewijzen harde herstarts, geen veilige gelijktijdige JSON-workers. PostgreSQL is
voor de protocolkern nu met echte processen beproefd; de volledige reisbureauketen
met accountdeelnemers heeft aanvullende directe domeinproeven (zie hieronder);
de volledige PostgreSQL-HTTP-keten is nog niet gekwalificeerd.

**Bewijsscope van de reisaanvraag:** duurzame aanvraag bij het reisbureau,
geen definitieve reservering of betaling. Actiecontract v2 bewaart de verwachte
neveneffecten bij de aanvraag. De dossier-eigenaar controleert referentie, reis,
aantal reizigers en vertrekdatum; de agenda-eigenaar leest een vereiste visumtaak
via de duurzame collectiepoort terug. Een onbekende visumcontext is geen bewijs
dat geen taak nodig is. Dit is bewijs van een taak, geen visumgoedkeuring.

De oude `ancillary: returned`-markering is niet langer voldoende of noodzakelijk
voor succes. Bij een crash na dossieropslag maar vóór die markering kan de echte
ontvangst alsnog worden gevonden. Ontbreekt het dossier of de vereiste taak, dan
blijft de uitvoering `needs_review`, zonder heruitvoering. De aanvraag wordt na
de nevenlezingen opnieuw gelezen; een intussen gewijzigde aanvraag geeft geen
succesbewijs. Deze lezingen vormen geen atomaire snapshot over beide databases.

Acht echte procesproeven gebruiken nu de productie-eigenaren voor reisbureau,
dossier en agenda op JSON en SQLite: SIGKILL vóór/na dossieropslag en verdwenen
dossier/visumtaak ondanks een geschreven eindmarkering. De bestaande HTTP- en
browserproeven blijven de autorisatie- en Rust-koppeling meten; de crashfixture
roept de domeinen direct aan en vervangt die HTTP-proeven niet. De volledige
PostgreSQL-HTTP-keten, volledig automatisch herstel en onafhankelijke bewijskwalificatie blijven open.
Er wordt nog geen EAP-3-label toegekend.

Een openstaand v1-voorstel wordt niet stilzwijgend naar v2 omgezet: de bestaande
contractpoort weigert uitvoering/reconciliatie onder een ander contract. De
status blijft leesbaar. Een eerder geclaimde v1-actie vereist onderzoek van het
bestaande effect; geen nieuwe uitvoering om een oude onzekerheid op te lossen.

| Mechanisme | Besluit in deze versie |
|---|---|
| Duurzaam idempotency-register | De EAP-claim en domeinontvangst delen de operation-ID. |
| Uniqueness | Binnen collectieslot gecontroleerd; geen nieuwe SQL UNIQUE-index voorgespiegeld. |
| Optimistic concurrency | Revisies als observatie; claims worden pessimistisch onder opslag-slot beslist. |
| Worker leases/fencing | Geen lease-overname: geclaimd werk wordt nooit opnieuw gedispatcht. Nodig vóór een toekomstige overname-/retryroute. |
| Outbox/inbox | Nog geen algemene outbox/inbox voor alle neveneffecten; vereist bij verdere gedistribueerde domeinketens. |
| Append-only events | Protocol-API voegt overgangen toe; database is nog geen zelfstandig onveranderlijk bewijsarchief. |
| Compensatie | Uitsluitend expliciete domeinactie met eigen rechten en toestemming; geen generieke rollback. |
| Reconciliatie | Read-only domeinhook, bewijs gebonden aan dezelfde operation-ID en invoer. |

## Conformance Suite en kwalificatie

`npm run test:eap` draait protocol-, crash-, HTTP-, Rust-adapter-, client- en
mobiele browsertests. Rust release-binary en Chromium moeten beschikbaar zijn.
De suite gebruikt echte JSON-/SQLite-opslag, SIGKILL, twee afzonderlijke
SQLite-workers, een echte Node-server en Rust-motor, en een afgebroken
browserantwoord. Gerichte klok-, rechten- en opslagfoutinjectie vult dit aan;
zulke componentproeven vervangen geen volledige domeinproef.

Elke volgende aansluiting moet naast de gedeelde suite haar eigen domeinmutatie,
rechtenintrekking, neveneffecten en herstelpad toetsen. Een testledger is geen
bewijs voor een betaling, juridisch contract of externe provider.

| Niveau | Verplicht bewijs |
|---|---|
| EAP-0 Registered | Compleet domeincontract en gevalideerde schema's |
| EAP-1 Functional | Echte volledige gebruikersketen op één benoemde kandidaat |
| EAP-2 Controlled | Exact akkoord, actuele autorisatie, replay en gelijktijdige effecten getoetst |
| EAP-3 Recoverable | Domein inclusief neveneffecten herstelt aantoonbaar na uitval |
| EAP-4 Adversarial | Manipulatie, concurrency, tenantgrenzen en opslagaanvallen doorstaan |
| EAP-5 Production Qualified | Onafhankelijke validatie, schaalproef, monitoring en operationeel herstel |

Geen automatisch niveau op basis van een aantal groene assertions. Het bewijs
moet actieversie, kandidaat-SHA/tree, configuratie, opslagdriver, scenario,
resultaat en beperkingen noemen. De huidige on-gecommitteerde lokale kandidaat
is **kandidaat EAP-1 met onderdelen van EAP-2 en herstelbewijs voor de protocolkern**.
Er is geen niveau toegekend aan alle RTG-applicaties.

## Dertig scenario's: huidige bewijsscope

P = `test/edge-eap-protocol.test.js`, C = `test/edge-eap-crash.test.js`,
H = `test/edge-eap-http.test.js`, B = `test/reisbureau-ds.e2e.js`,
K = `test/edge-reis-uitvoering.test.js`, T = `test/edge-eap-travel-crash.test.js`,
G = `test/edge-eap.pg.test.js`, U = `test/edge-eap-travel.pg.test.js`.

| Nr | Scenario | Proef en grens |
|---|---|---|
| 1 | Invoer wijzigt na toestemming | P, H, K: binding of extra bevestigingsinvoer geweigerd |
| 2 | Verlopen toestemming | P: serverklokinjectie, terminale expiry |
| 3 | Ingetrokken toestemming | H: blijft ingetrokken na harde herstart |
| 4 | Dubbele bevestiging | H: twee gelijktijdige HTTP-clients, één aanvraag |
| 5 | Twee apparaten | H/C: twee clients/workers; geen echte fysieke apparaatoverdracht bewezen |
| 6 | Rust onbereikbaar | H: echte motor gestopt, claim blijft onuitgevoerd |
| 7 | Opslaguitval | P: commitfout; C: crash vóór commit |
| 8 | Verbinding weg na opslag | B: echt antwoord na servercommit afgebroken; K/C aanvullend |
| 9 | Browser afgesloten | B: nieuwe context vindt dezelfde referentie; H: status over serverherstart |
| 10 | Gewijzigde rechten | P: weigering; domeinbrede echte intrekkingsproef nog nodig |
| 11 | Gemanipuleerde aanvraag | H: extra invoer, vreemde binding en publieke claiminjectie geweigerd |
| 12 | Actieversie gewijzigd | P: oud contract weigert; migratie niet ondersteund |
| 13 | Gedeeltelijke workflow | P/C/T/U: ontbrekend dossier of vereiste taak naar review; geen automatische reparatie |
| 14 | Gecompromitteerde client | H: server blijft eigenaar van claim en auth; geen volledige aanvalsaudit |
| 15 | Replay | H/P/C: geen tweede dispatch |
| 16 | Crash vóór commit | C/G: echte SIGKILL binnen claim-/domeintransactie |
| 17 | Crash na commit | C/G: domeinontvangst blijft bestaan |
| 18 | Crash tussen effect en EAP-update | C/T/G: bewijs herstelt status zonder nieuw effect; T met echte dossieropslag, G met testledger |
| 19 | Meerdere workers | C/G: afzonderlijke processen op SQLite en PostgreSQL; G bewijst echte gelijktijdige slotwacht |
| 20 | Verkeerde eventvolgorde | P: late negatieve reconciliatie kan succes niet terugdraaien |
| 21 | ID met afwijkende invoer | P/H: binding en immutable invoer geweigerd |
| 22 | Oude backup terugzetten | Herstelproef: echte oude JSON-snapshot en oud PostgreSQL-journal geblokkeerd; beheerd herstel plaatst quarantaine. Onbeheerde rollbacks en veilige vrijgave blijven open |
| 23 | Sleutelrotatie | H herstart proceskenmerk; echte opslag-/signeringssleutelrotatie nog open |
| 24 | Intrekking tijdens uitvoering | G: vastgelegde weigering blokkeert een wachtende testledger-mutatie in de claimtransactie; echte externe beleidsintrekking in de volledige reisketen nog open |
| 25 | Klokafwijkingen | P: teruglopende serverklok weigert; meerdere scheve serverklokken nog open |
| 26 | Deployment tijdens workflow | H/C harde herstart, P versiebreuk; rolling deployment nog open |
| 27 | Incompatibel protocol | H/P: weigering, geen stilzwijgende upgrade |
| 28 | Cross-tenant manipulatie | H/P accountgrens; geen tenantadapter aangesloten, tenantbewijs nog open |
| 29 | Langdurige partitionering | K/B korte breuk; P begrensde adapterwacht, G echte databaseslotwacht met late uitkomst; langdurige netwerkpartitionering en escalatie nog open |
| 30 | Opgeslagen bewijs manipuleren | P inputcorruptie; onafhankelijk verankerde bewijsbescherming nog open |

Voordat brede vrijgave mogelijk is: bovenstaande gaten sluiten, bewaartermijnen
en gegevensverwijdering ontwerpen zonder replaybescherming te wissen, generieke
opslagcapaciteit meten, HTTP-toegang en operationele limieten laten beoordelen,
en alle rapportage aan één exacte releasekandidaat koppelen. Niet automatisch
publiceren of alle bestaande flows migreren omdat deze eerste suite slaagt.

## Lokale meting van deze werkboom

`npm run test:eap`: 122 controles geslaagd, 0 mislukt, 0 overgeslagen.
Daarbinnen: tien echte browsercontroles, zeven crash-/workerproeven, acht
EAP-HTTP-proeven, twaalf reisbureau-crash-/routeproeven, twaalf herstelproeven, drieëntwintig witness-/vrijgaveproeven, acht Trust Anchor-proeven en aanvullende protocol-,
neveneffect-, native-adapter- en clientproeven.
Dit zijn 122 afzonderlijke toetsen, niet dertig volledig gekwalificeerde
uitvalscenario's. De matrix hierboven bewaart dat onderscheid.

De meetlogs staan lokaal onder `.review/eap-witness-conformance.log`. Dit is een
werkboommeting, geen remote CI-run of onafhankelijk releasebewijs.


## Stabilisatie vóór uitbreiding

De voorbereiding gebruikt één servertijdstip voor identiteit, eerste gebeurtenis
en geldigheid. Voorheen konden opeenvolgende kloklezingen verschillende
milliseconden opleveren, waardoor een geldig voorstel bij teruglezen zijn eigen
integriteitscontrole niet doorstond. De conformance-suite toetst nu expliciet een
klok die bij iedere uitlezing doortikt, van voorbereiding tot duurzaam resultaat.
Dit vervangt niet de nog open proef met meerdere scheve serverklokken.

De ontwerpreview is opgesplitst in scherminteractie, lokale agenda/berichten en
Edge-presentatie. Deze scripts geven geen zakelijke uitvoeringsbevoegdheid.
De browserfoutbewaking gebruikt het gedeelde testhulpje met een eigen strenge
zeef. Websitebeelden zijn met het bestaande gereedschap uit echte schermen in
een wegwerpomgeving opnieuw vastgelegd.

## Onafhankelijke beoordeling en vervolgdomeinen

Een interne succesvolle meetronde is geen onafhankelijke beoordeling. De reviewer
moet de werkboomfingerprint en configuratie vastleggen, de suite zelf uitvoeren,
en per rij van de dertigscenario-matrix bepalen wat het experiment daadwerkelijk
bewijst. Bekijk daarbij vooral de domeintransactie en neveneffecten, niet alleen
de status van de protocolenvelop. Er is nog geen onafhankelijke revieweruitslag.

Reproduceerbare lokale ingang:

```sh
npm run test:eap
node --test test/ds-atelier.e2e.js
cargo test --manifest-path motor/Cargo.toml edge:: --lib
npm run check
```

Voor uitbreiding moet dezelfde uitvoeringslevenscyclus bij zes verschillende
broneigenaren worden bewezen. Deze tabel is een onderzoeksgrens, geen registratie
van zes reeds aangesloten acties:

| Domein | Vereist aanvullend domeinbewijs |
|---|---|
| Reisaanvraag | JSON/SQLite-procesherstel inclusief dossier en visumtaak gemeten; PG en automatische reparatie nog open |
| Reservering | Capaciteitsclaim, verval en gelijktijdige aanspraken |
| Bestelling | Afhankelijke mutaties en expliciete compensatie bij gedeeltelijke uitval |
| Betaling | Providerontvangst, financiële autorisatie en externe reconciliatie |
| Contract | Exacte documentversie, bevoegde ondertekenaar en juridische toestemmingsgrens |
| Personeelsbeheer | Organisatierol, doelbinding en rechtenintrekking tijdens uitvoering |

Bestaande domeinregisters en uitvoeringspoorten blijven bronhouder. SDK, inspector,
simulator en replaygereedschap mogen die grenzen niet dupliceren of omzeilen.
Simulatie en incidentreproductie krijgen geen zakelijke mutatierechten. Automatische
kwalificatie kan bewijs verzamelen en ontbrekend bewijs blokkeren; zij mag geen
onafhankelijke goedkeuring uitgeven namens een reviewer. Federation is nog toekomstwerk.


Vorige stabilisatiemeting: 45 EAP-controles, 123 regressiecontroles, 8 atelier-browserproeven
en 3 Rust-tests geslaagd. `npm run check` eindigt met "Alles in orde";
`git diff --check` meldt geen fouten. De vijf eerdere repositoryproblemen zijn
verholpen. De huisbrede melding over 912 verlopen APPWERKT-bewijzen blijft staan:
de statische check verleent geen go-live en deze ronde vernieuwt die bewijzen niet.
Logs: `.review/eap-*-stabilisatie*.log`; kandidaat en bestandsvingerafdruk:
`.review/eap-candidate.json`. Niet gepubliceerd en niet onafhankelijk gekwalificeerd.


Vervolgmeting voor actiecontract v2: 58 EAP-controles (waaronder acht echte
reisbureau-crashproeven), 93 gerichte regressietests voor reisbureau/agenda/stuur
en 27 taal-/toegangstests geslaagd, zonder overgeslagen toetsen. De taalproeven
zijn opnieuw uitgevoerd omdat de serverbedrading een van hun bronbestanden is;
dit is geen extra EAP-kwalificatie. Logs staan in `.review/eap-effects-*.log`.
De afsluitende repositorycontrole eindigt ook voor v2 met "Alles in orde".
De melding over verlopen huisbrede APPWERKT-bewijzen blijft een releasegrens.


## Adapterdeadlines en PostgreSQL-protocolproeven

De protocolkern begrenst wachten op autorisatie, voorbereiding, uitvoering en
bewijslezing tot 15 seconden per adapterstap. De constructieparameter
`stepTimeoutMs` is uitsluitend serverconfiguratie (1 tot 120000 ms), geen
clientinvoer. Opslagtransacties krijgen hier geen race met een timer: een
terugkerende databasecommit mag niet ongemerkt een tweede claim openen.

Een deadline annuleert geen zakelijk effect en geeft de claim nooit vrij.
Uitvoeringstime-out leidt tot `uncertain`; een latere uitkomst wordt uitsluitend
via reconciliatie vastgesteld. Een late afwijzing wordt opgevangen en verandert
niet in succes. Een voorbereidings-time-out bewaart geen voorstel. Een mislukte
bewijslezing laat de bestaande status staan. De adapter blijft verantwoordelijk
voor eigen resourcebeheer, netwerkafbreking en actuele domeinautorisatie.

`npm run test:eap:pg` vereist een beschikbare PostgreSQL-URL en weigert een
ontbrekende infrastructuur; overgeslagen proeven tellen hier niet als succes.
Zeven proeven draaien in unieke tijdelijke databases: vier SIGKILL-gevallen
vóór/na claim- en effectcommit, twee workers die aantoonbaar tegelijk op het echte
collectieslot wachten, intrekking gezien door een al gestart proces en een
geblokkeerd domeineffect dat na de wachttijd alsnog wordt gereconcilieerd.
Deze suite gebruikt de bestaande PostgreSQL-collectiedriver en een testledger;
zij kwalificeert geen volledige PostgreSQL-reis-, betaal- of accountketen.

Deze ronde is uitgevoerd tegen een eigen tijdelijke lokale PostgreSQL-server,
met zeven geslaagde proeven en zonder skips. De server en testdatabases zijn
na afloop verwijderd. Log: `.review/eap-pg-conformance.log`. Dit sluit de
PG-bewijsleemte voor de protocolkern gedeeltelijk, maar geen onafhankelijke
productiekeuring, oude-backupbarrière of langdurige netwerkpartitionering.


## Bevoegdheden opnieuw toetsen na wachten

Voorbereiding en bevestiging toetsen het huidige actiecontract en de huidige
bevoegdheden opnieuw nadat de adaptercontrole is teruggekeerd. Na het duurzaam
verkrijgen van een uitvoeringsclaim volgt nogmaals deze controle vóór dispatch:
een databaseslot kan immers hebben gewacht terwijl beleid of code veranderde.
Een weigering na de claim behoudt de claim en geeft `uncertain`, zonder dispatch.
Het protocol geeft deze claim nooit vrij voor automatische heruitvoering.

Na het ophalen van domeinbewijs wordt het feitelijke resultaat vastgelegd,
onafhankelijk van de opnieuw gecontroleerde uitvoeringsbevoegdheid. Vier aanvullende protocolproeven meten
wijzigingen tijdens voorbereiding, bevestigingscontrole, na claim en tijdens
bewijslezing. Dit zijn deterministische interleavingproeven, geen bewijs van
atomaire autorisatie over alle domeindatabases. Iedere domeineigenaar blijft
verantwoordelijk voor actuele autorisatie op de eigen mutatiegrens; de open
concurrente intrekkingsproef voor de volledige reisketen blijft noodzakelijk.


## Feitelijke uitvoering en bevoegdheid zijn afzonderlijke feiten

Een geverifieerde domeinontvangst wordt niet gewist of teruggedraaid wanneer de
uitvoeringsbevoegdheid daarna is ingetrokken. `state`, `result` en `evidence`
beschrijven het zakelijke resultaat; `authorization.decision` en `checkedAt`
beschrijven de laatst vastgelegde bevoegdheidswaarneming. Die waarneming is geen
permanente machtiging en geen live beleidsabonnement. `approvedAt` blijft het
historische akkoord. Expliciete intrekking van een nog ongeclaimd voorstel is
iets anders dan het wijzigen van rechten na uitvoering.

Bij een wijziging tijdens bewijslezing blijft een geldige ontvangst bewaard,
maar wordt het antwoord op reconciliatie of bevestiging geweigerd. Een bestaande
geverifieerde uitvoering blijft `succeeded` met haar oorspronkelijke bewijs.
De bestaande eigenaargebonden statusroute blijft historische uitvoeringen tonen;
uitvoeringsbevoegdheid is geen afzonderlijke leesbevoegdheid. Zonder toegestane
bewijslezing wordt geen effect verzonnen: `uncertain` betekent dat het effect nog
niet is vastgesteld, niet dat het afwezig is.

`assertClaim` weigert een vastgelegde bevoegdheidsweigering binnen dezelfde
transactie als de zakelijke mutatie. Een echte PostgreSQL-slotproef toont een
wachtende mutatie, een tussentijds duurzaam vastgelegde weigering en nul effecten
na het vrijgeven van het slot. De proef schrijft de weigering rechtstreeks in de
testopslag; zij bewijst geen atomaire koppeling aan ieder extern beleidssysteem.
Productiekwalificatie vereist per domein een transactionele autorisatiecontrole,
of een aantoonbaar gelijkwaardige versie-/fencingcontrole op het mutatiemoment.
Een API-controle vooraf sluit dat venster niet op zichzelf.

## PostgreSQL-reisketen en duurzame agendataken

Vier aanvullende procesproeven gebruiken de echte reisbureau- en agenda-eigenaar
op PostgreSQL, met het bestaande SQLite-accountdossier. De eerste meting vond
dat een visumtaak buiten een HTTP-verzoek werd geweigerd door de bestaande
antwoordgebonden opslagpoort. De agenda-eigenaar voegt nu toe en verwijdert via
de bestaande getypeerde duurzame collectiepoort wanneer die beschikbaar is.
Bron-idempotentie en de capaciteitscontrole vinden bij toevoegen onder hetzelfde
slot plaats. De bestaande bundelweg blijft beschikbaar voor samenstellingen
zonder collectiepoort; er is geen nieuwe opslagmotor of gegevenskopie toegevoegd.

De proeven stoppen echte processen vóór/na dossieropslag en na de eindmarkering.
Ze bewijzen behoud van aanvraag en visumtaak, herstel door teruglezen wanneer het
dossier compleet is, en `needs_review` wanneer dossier of taak ontbreekt. Een
herhaalde bevestiging produceert geen nieuwe aanvraag. Dit zijn directe
productiedomeinproeven, geen volledige PostgreSQL-HTTP-/Rust- of apparaatoverdracht.

Vorige ronde: 68 EAP-controles, 12 PostgreSQL-proeven (8 protocolkern en 4 reisketen)
en 42 gerichte agenda-/reisbureauregressies geslaagd, zonder skips. De EAP-log
van die ronde staat in `.review/eap-fact-authority-conformance.log` en de
regressies in `.review/eap-agenda-transaction-regression.log`. De PostgreSQL-suite
is sindsdien uitgebreid; de actuele meting staat hieronder. Oude-backupherstel, onafhankelijke
bewijsverankering en productiekwalificatie blijven open.


## Intrekking na claim en blijvende uitvoeringsblokkade

`revoke` blijft eigenaargebonden en legt nu ook na een claim een idempotente
`consentWithdrawal.at` vast. Voor een voorbereid voorstel wordt de status
`revoked`; na claim blijft de feitelijke status behouden. Een onzekere uitkomst
wordt dus niet als geannuleerd voorgesteld, en een geslaagde uitvoering houdt
haar ontvangst, bewijs en historisch akkoord. Herhaalde intrekking verandert het
oorspronkelijke intrekkingstijdstip niet.

Na claim legt intrekking tevens `executionHold` vast. Hetzelfde gebeurt wanneer
EAP een bevoegdheidsweigering observeert voor een al geclaimde actie. Deze
blokkade wordt niet verwijderd wanneer een latere controle weer `allowed` ziet.
Daarmee kan een vertraagde autorisatie of een herstelde rol de oude claim niet
weer uitvoerbaar maken. `assertClaim` controleert zowel blokkade als intrekking
in de transactie van de domeinmutatie. Reconciliatie blijft mogelijk onder de
bestaande autorisatiepoort en kan een al aanwezig effect blijven bewijzen.

Er bestaat geen automatische vrijgave van deze blokkade, geen automatische
compensatie en geen heruitvoering. Een nieuw voorstel is geen veilige oplossing
voor een onzekere oude uitkomst; eerst is domeinonderzoek nodig. De koppeling met
externe beleidswijzigingen blijft een afzonderlijke productievoorwaarde: een
weigering die EAP nog niet heeft waargenomen kan deze blokkade niet activeren.

De nieuwe PostgreSQL-proeven houden een zakelijk effect op een echt slot tegen,
registreren intrekking of een bevoegdheidsweigering, laten een latere controle
weer toegang toestaan en geven daarna het slot vrij. Er ontstaat geen effect;
een nieuwe driver leest dezelfde blokkade terug. De HTTP-proef toont dat
intrekking na succes een harde serverherstart overleeft, inclusief ongewijzigd
resultaat en bewijs; een andere eigenaar mag niet intrekken.

Laatste ronde: 72 EAP-controles en 14 PostgreSQL-proeven geslaagd, zonder skips.
Logs: `.review/eap-withdrawal-conformance.log` en
`.review/eap-withdrawal-pg-conformance.log`. Dit sluit de externe beleidsrace, herstel uit
een oude back-up of onafhankelijke productiekwalificatie niet af.


## Quarantaine bij beheerd back-upherstel

Het beheerde herstelpad stopt eerst de schrijvers. Na validatie en vóór
`dropdb` maakt de backupcontainer een gesynchroniseerde `.eap-restore-block`
aan in de gedeelde app-datamap. De map blijft behouden bij het terugzetten;
ze maakt geen deel uit van de teruggezette uitvoeringsdatabase. Ook een fout
of processtop na het plaatsen laat de blokkade staan. De runtime controleert
haar bij voorbereiding, bevestiging, claim, dispatch en binnen `assertClaim`
op de domeinmutatiegrens. Afwezigheid wordt niet gecachet; een onleesbare grens
wordt geweigerd. Status, intrekking en reconciliatie blijven onder hun bestaande
poorten beschikbaar. Dit herstelt geen ontbrekend historisch bewijs.

De helper zit in het backupimage en wordt bij kandidaatkwalificatie byte voor
byte met de bron vergeleken. Drie aanvullende EAP-proeven gebruiken de echte
shellhelper, een werkelijk teruggezette oude JSON-snapshot en een oude
uitvoeringsclaim; ze bewijzen blokkering en behoud van lees-/reconciliatiepaden.
Een PostgreSQL-proef zet een oud journalrecord terug na een geslaagde mutatie:
een nieuw workerproces weigert uitvoering en de zakelijke ontvangst blijft één.
Deze meting is geen volledige `pg_restore`-containerproef. Die bestaande proef
heeft een extra controle op behoud van de blokkade gekregen, maar Docker was
lokaal niet beschikbaar en de containerproef is deze ronde niet uitgevoerd.

Geen automatische vrijgave: veilige vrijgave vereist beoordeling van oude
claims en externe domeineffecten. Rechtstreeks herstel buiten dit script,
terugzetten/verliezen van de hele datamap, en hosts zonder dezelfde gedeelde
blokkade worden hiermee niet gedetecteerd. Er is geen garantie voor doorlopende
schrijvers tijdens herstel; het stoppen daarvan blijft verplicht. Deze
quarantaine is een gedeeltelijke sluiting van scenario 22, geen universele
herstel-epoch en geen productiekwalificatie.

Lokale ronde: 75 EAP-controles en 15 PostgreSQL-proeven geslaagd. Zie
`.review/eap-restore-conformance.log` en `.review/eap-restore-pg-conformance.log`.


## Offline herstelcontrole en blijvende claimblokkade

`node scripts/eap-herstelcontrole.js inspect` levert een minimaal overzicht van
alle herstelde EAP-enveloppen: actie, versie, feitelijke status en blokkade.
Invoer, eigenaar en zakelijke resultaten worden niet in dit overzicht opgenomen.
De fingerprint bindt de volledige actuele journalinhoud aan de herstelidentiteit
én de huidige blokkademap. Dit is een lokale consistentiecontrole, geen
ondertekend of onafhankelijk verankerd herstelbewijs.

Met `node scripts/eap-herstelcontrole.js seal <fingerprint> <operatorreferentie>`
kan de vertrouwde offline beheerder alle oude enveloppen in één duurzame
collectietransactie blokkeren. Gebruik de normale opslagconfiguratie en stel
`RTG_DATA_DIR` expliciet in op de absolute herstelde datamap. Alle schrijvers
moeten gestopt blijven. De opdracht vereist lokale beheerrechten op de
blokkademap; de aangeleverde operatorreferentie is een administratief label,
geen nieuwe SecurityOS-authenticatie of autorisatie. Er is geen HTTP-route.

Een verouderd overzicht, gewijzigde herstelidentiteit, ongeldige envelop,
symlink naar het herstelkenmerk of teruglopende klok wordt geweigerd. De
blokkade bewaart status, historisch akkoord, resultaat en bewijs. Ook voorstellen
uit een oude snapshot worden geblokkeerd zonder te beweren dat ze destijds
niet zijn uitgevoerd. Bevestiging controleert deze blokkade vóór claimvorming;
een bestaande claim wordt op de domeinmutatiegrens geweigerd. Reconciliatie
blijft mogelijk onder de bestaande bevoegdheden. Voorbereiding controleert de
herstelgrens opnieuw binnen de opslagtransactie, na eventuele langzame checks.

Deze opdracht verwijdert de globale quarantaine **nooit**. Het rapport bevat
altijd `releaseAllowed: false` en vraagt voor iedere uitvoering domeinonderzoek.
Een verse inspectie kan een reeds verzegelde stand opnieuw aanbieden; de eerste
verzegeling voor die herstelidentiteit blijft behouden. Deze voorziening bewijst
geen afwezigheid van externe effecten, maakt geen nieuwe toestemming en
vervangt geen onafhankelijk herstelregister of herstelepoch. Handmatige
verwijdering van de marker is geen ondersteunde vrijgaveprocedure.

Zeven aanvullende EAP-proeven bewijzen o.a. blokkering van oude voorstellen,
behoud van geslaagde uitkomsten, weigering van een verouderde beoordeling,
reconciliatie met bestaand bewijs en SIGKILL vóór/na de seal-commit. Eén extra
PostgreSQL-proef voert het echte beheercommando uit tegen een tijdelijke database
en leest de blokkade met een nieuwe driver terug. De volledige containerherstelketen,
onafhankelijke registratie, externe reconciliatie, hernieuwde autorisatie en
gecontroleerde vrijgave blijven kwalificatiepunten.

Lokale meting van deze uitbreiding: 82 EAP-controles en 16 PostgreSQL-proeven,
zonder skips. Logs: `.review/eap-restore-review-conformance.log` en
`.review/eap-restore-review-pg-conformance.log`. Dit is geen productiekwalificatie.


## Onafhankelijk register, actuele rechten en gecontroleerde activering

De nieuwe optionele aansluiting in `server/kern/stuur/eap/witness.js` registreert
voorstellen en claimt dispatch vóór de zakelijke uitvoering bij een afzonderlijk
proces. De binding omvat dan de herstelepoch. Intrekking en actuele authority-
grants staan ook buiten de applicatieopslag. Een gebruikte of gehouden claim
wordt niet opnieuw uitvoerbaar na een oude back-up of een nieuwe grant.
Een storing in een geconfigureerd register veroorzaakt geen stille terugval.

De afzonderlijke ontvanger, de driebronnenvergelijking, ondertekende besluiten,
beheeropdrachten en lokale activering zijn beschreven in
[`eap-independent-recovery.md`](eap-independent-recovery.md). De oude
`restore-review`-opdracht blijft uitsluitend inspecteren en sealen. Alleen
`restore-activate` kan na onafhankelijk goedgekeurde vrijgave de lokale
quarantaine archiveren; oude claims blijven gehouden. De verplichte
witnessconfiguratie blijft daarna een uitvoeringsvoorwaarde.

Dit is een lokaal beproefde referentieketen. De positieve herstelproef gebruikt
een synthetisch domein met een echte, buiten de applicatieback-up bewaarde
ontvangst. Dit is geen gekwalificeerde externe betalings- of reserveringsprovider.
De ontvangst blijft behouden bij SIGKILL van de witness, en de lokale
activeringsgrens is met SIGKILL vóór en na de echte rename beproefd.
Een vernieuwde lokale beoordeling laat een oude onafhankelijke vrijgave falen.

Zonder geconfigureerde witness blijft de lokale ontwikkel-/migratiemodus bestaan.
Alle 114 applicaties zijn hiermee niet aangesloten. Een onafhankelijk beheerde
host, daadwerkelijke domein- en identiteitsproviders, volledige containerproef,
schaal- en bewaarbeleid, witness-eigen anti-rollback en externe beoordeling
blijven voorwaarden voor productie. De Docker-daemon is deze ronde opnieuw
gecontroleerd en niet beschikbaar; er is geen containerbewijs toegevoegd.


Laatste lokale ronde: 122 EAP-controles, 16 PostgreSQL-proeven en 26 operationele
regressiecontroles geslaagd, zonder skips. Witness-tests staan in
`test/edge-eap-witness.test.js`; de volledige log staat lokaal in
`.review/eap-witness-conformance.log`. De PostgreSQL-proeven bewijzen de eerder
beschreven echte opslaggrenzen; zij zijn geen volledige PostgreSQL-HTTP-keten
met de onafhankelijke ontvanger.


De epochuitbreiding bewaart bij activering een ondertekende minimale generatie.
Een teruggezet, verwijderd of tegenstrijdig register en ontbrekend grensbestand
na activering zijn lokaal beproefd. Gedetecteerde rollback blijft na herstart
geblokkeerd; herstel van het gezonde register heft die blokkade niet op.
De gelijktijdige terugzetproef behoudt de onafhankelijke lokale epochgrens.
Zie de aanvullende acceptatiematrix in het herstelrunbook voor de precieze scope.


De aanvullende Trust Anchor-proeven en het mobiele gebruikerspad staan in
[eap-trust-anchor.md](eap-trust-anchor.md). De definitieve gebruikersmeldingen,
intrekking vóór uitvoering, onzekerheid na uitvoering en toegankelijkheidsgrens
staan in [de Edge-afsluitcriteria](eap-1.0-afsluiting.md#definitieve-functionele-omvang-van-edge).
De dialoog reserveert scroll- en focusruimte wanneer Edge in die werkruimte staat;
de echte mobiele klikproef bewaakt dat de voorbereidingsknop bereikbaar blijft.

## Gezamenlijke Reisboek-grens, 30 december 2026

Versie 3 bindt ook een optionele `reisboekId` aan het exacte akkoord. De aanvraag-eigenaar controleert het actuele aanbod, de eigen bron en de actuele pas onder dezelfde collectiegrendel als de EAP-claim en domeinontvangst. Alleen `{soort, id}` wordt gedeeld; documenten en privénotities blijven bij Reisboek. Een gewijzigd contract vereist nieuwe voorbereiding. Deze integratie verleent geen onafhankelijk EAP-kwalificatieniveau.

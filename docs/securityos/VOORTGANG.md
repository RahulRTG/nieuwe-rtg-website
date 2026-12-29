# SecurityOS RS-5 — voortgang, geen afgeronde releasekandidaat

## Centrale consolidatie P8 — 16 december 2026

P8 bouwt op `d9b20ef5f` en neemt uitsluitend de toegewezen bronbestanden over uit
`a7ec0625cac807000a31ae170bd29d38a4f7faf6`. De bestaande P1-incidentreparatie blijft
de eigenaar; de oudere incidentimplementatie is niet teruggezet. De historische
metingen hieronder gelden uitsluitend voor hun genoemde bronversies.

De SecurityOS-runner gebruikt nu de bestaande `pr-voorbereiding` voor de schone
kandidaat, broncontrole en hercontrole, `voorbereidingsslot` voor de hostlease en
kindprocessen, en `voorbereidingsrapport` voor atomair schrijven. Er is geen tweede
bronvingerafdruk, uitvoeringsslot of kwalificatiemotor. `--controle` leest alleen
de inventaris; `--inventaris` schrijft uitsluitend die afgeleide inventaris.
Geen van beide start proeven. `--toets` mag pas proeven starten na een groene
bronpoort en actuele inventaris. Een bronwijziging maakt de ronde ongeldig.

Het lokale rapport bewaart de volledige centrale kandidaat, verwijzing en hash
van het bronrapport, geselecteerde tests, TAP-hash en uitvoeringsuitslag. Oudere
SecurityOS-rapporten en TAP blijven onder `.release/securityos/historie/` bewaard.
De testomgeving sluit externe databaseverbindingen en externe AI af. Een geërfde
`NODE_TEST_CONTEXT` wordt verwijderd: anders kan een geneste Node-run zonder
uitgevoerde tests eindigen. De bestaande controlmeter weigert nu ook dubbele,
onvolledige en ongeldige TAP-samenvattingen. De onderliggende hostlease beschermt
alleen samenwerkende lokale processen, niet tegen kwaadwillige code onder
hetzelfde gebruikersaccount.

Gericht bewijs: 52 tests op Node 26.15.0, zonder fouten, skips, annuleringen of
todo's. Selectie: `controls`, `securityos-beoordeling`, `securityos-meetgrenzen`,
`securityos-inventaris` en `securityos-uitvoering`. De runnerfixtures gebruiken
echte tijdelijke Git-checkouts, de centrale bronpoort en procesbewaking. Ze tonen
onder meer: rode bron start geen test; vuil werk en gewijzigde bron weigeren;
groene bronrapportage wordt gebonden hergebruikt; een parallelle onafhankelijke
run wordt geweigerd; een afgebroken test ruimt zijn kindgroep op vóór vrijgave;
ontbrekende en overgeslagen proeven worden niet groen. De eerste rode rondes
(geneste testcontext en dubbel TAP) zijn buiten de broncheckout bewaard voor de
centrale overdracht. Dit is geen volledige SecurityOS-, Rust-, PostgreSQL-,
browser- of productiekwalificatie.

Montage door de integrator blijft nodig: package-ingangen, vroege zuivere
inventariscontrole, aansluiting op de bestaande CI-/meet- en productiepoorten,
en regeneratie van `SECURITYOS.json` en overige afgeleide registers. De huidige
`--vrijgave` blijft altijd weigeren wegens ontbrekende onafhankelijke verificatie,
volledige aansluiting en praktijkbewijzen; het pure dossiermodel geeft nooit
productievrijgave. De S-, A-, C-, M-, T- en RS-eisen zijn met deze consolidatie
niet als volledig afgetekend. Eerstvolgende stap: onafhankelijke codebeoordeling,
centrale montage en passend bewijs op de gezamenlijke kandidaat.

## Historische bronoverdracht — geen actuele kandidaatstatus

De volgende tekst is het bewaarde uitvoeringsverslag van de SecurityOS-brontaak.
Daar genoemde package-/CI-/vrijgavekoppelingen en `RESULTATEN.json`/`MUTATIES.json`
horen bij die overdracht, niet automatisch bij P8. Het oorspronkelijke bewijs
blijft via `outputs/overdracht/` van de centrale megataak beschikbaar.

Opdracht: Rahul Imran Ismail, 16 december 2026. De volledige RS-5-opdracht is
leidend. Dit document bewaart een eerste uitvoeringsdeel; alle zes eindbesluiten
zijn geblokkeerd. Geen productie-uitrol, externe melding, sleutelwissel of echte
klantverwerking uitgevoerd.

## Uitgangssituatie

Werkcheckout: `codex/securityos-rs5`, aangemaakt als aparte Git-worktree vanuit
actueel opgehaalde `origin/main`, commit
`5503f2e80c1612eafea5bdb164fb34cae5af85b4`. De startmap was leeg. De gevonden
bestaande checkout op `codex/open-lussen-2026-12-11` bevatte gebruikerswijzigingen;
die zijn niet gewijzigd. De eerdere vindplaats blijkt bij deze fetch ook de
actuele remote main; dit is opnieuw opgehaald, niet uit de opdracht aangenomen.

Eerste runtime: Node 24.18.0, npm 11.16.0, cargo 1.99.1. De repository pint
Node 26.15.0 in `.nvmrc`; lokale Node-24-resultaten vervangen de CI-runtime niet.
Docker CLI aanwezig, daemon niet bereikbaar via `/var/run/docker.sock`.
PostgreSQL- en Redis-programma's aanwezig; geen verbinding met bestaande databases
gebruikt. Een volledige nulmeting vóór wijzigingen is nog niet uitgevoerd.

Gelezen/gericht onderzocht: AGENTS, relevante Documentenkaart-passages, README,
package.json, CI, WEERBAARHEID, CONTROLPLANE, ISOLATIE, BEWIJSLUS, SECURITY,
AUDITBOEK, DATALEK, VERWERKINGSREGISTER, Sentinel- en incidenthandleidingen.
De volledige document- en codeketeninventarisatie is nog niet afgerond.

## Gerealiseerde wijziging

- S02/T03: bestaand incidentpad uitgebreid met vergelijking van de verwachte
  schakelstand. Bij een wijziging door een andere bediening volgt HTTP 409 via
  de bestaande eigenaarroute. Alle standen worden gecontroleerd voordat herstel
  iets terugzet. Hercontrole na de ontsluitpoort voorkomt late overschrijving.
  Herhaalde beperking mag een conflict niet opnieuw als eigen stand vastleggen.
  Het oude API-contract en de onafhankelijke Sentinel blijven bestaan.
- S13/T19: de bestaande controlmeter maakt gedeeltelijk overgeslagen of
  onvolledige toetsuitslagen niet meer groen. Ontbrekende toetsbestanden worden
  niet stil weggefilterd. De TAP-reporter is expliciet vastgelegd.
  De eerdere referentietest die gedeeltelijke skips goedkeurde is inhoudelijk
  aangescherpt wegens RS-5 §7E; geen falende test is verwijderd.
- Gedeeltelijke S13/7E: versiegebonden eisenlijst en pure dossier-vormcontrole,
  met afzonderlijke conclusies voor techniek, implementatie, bestuur en basis.
  Dit is nog GEEN inhoudelijk volledige bewijsverificateur. De productieomgeving
  wordt altijd geblokkeerd zolang onafhankelijke verificatie niet is aangesloten.
  Testfixtures kunnen alleen een synthetisch positief vormpad laten zien.
- Gedeeltelijke M01–M05/T49/T50/T54: pure berekeningen voor tijdgrenzen inclusief
  onzekerheid, evenredig beschikbaarheidsbudget, volledig meetvenster en vergelijking
  van bevestigde transactie-effecten. Geen aansluiting op productie-meetbronnen;
  geen crash- of uitwijkbewijs voor T50.
- Machineleesbare eiseninventaris `SECURITYOS.json`, afgeleid met bestaande
  `wereldregister` en `appcontract`. De 114 canonieke ingangen zijn identiek in
  aantal aan de eerdere opgave. Geen bewijs wordt van één test naar alle apps
  gekopieerd. Gedeelde diensten, LibraryOS- en PersonalOS-bereik blijven expliciete
  noemerhiaten. Deze eiseninventaris vervangt geen bestaand operationeel register.
- `npm run securityos` herhaalt gerichte regressies, controleert de inventaris,
  bewaart TAP plus bron-/diffhash, omgeving, opdracht en duur. CI roept dezelfde
  opdracht aan. Een afzonderlijke administratieve productieblokkade is toegevoegd
  aan `release-gate --productie`, na de technische stappen. Dit is nog niet de
  volledige koppeling met alle promotie- en uitrolpaden.

## Architectuur en grenzen

Bestaand pad: techniek-scherm → `/api/techniek/controle/incident` → `techAuth` +
`eigenaarAlleen` → bestaande incidentcontrole + ontsluitpoort → bestaande
functieschakelaars en incidentaudit. De reparatie voegt geen algemene uitvoerroute
of bevoegdheid toe. Sentinel blijft een afzonderlijke Rust-binary met lokaal
beheer en eigen audit; browser en Node krijgen zijn beheergeheim niet.

Bewijspad in dit uitvoeringsdeel: canonieke appregisters → SecurityOS-eiseninventaris
→ gerichte regressies → lokaal verificatierapport. De dossier-vormcontrole is puur;
zij leest geen geheimen, verandert geen operationele stand en verleent geen
productiestatus. Verlopen administratief bewijs schakelt dienstverlening niet uit.

## Migratie, herstel en terugrol

Nieuwe incidenten slaan `verwacht` op naast de oorspronkelijke stand. De bestaande
opslag bewaart die velden bij herstart. Een oud actief incident zonder die snapshot
wordt bewust NIET blind teruggezet: herstel geeft een conflict. Beoordeel eerst de
huidige en oorspronkelijke waarden via bevoegd lokaal beheer; maak geen automatische
verwachte stand uit de huidige waarde, want dan verdwijnt bewijs van een tussentijdse
wijziging. De veilige migratiebediening voor zo'n ouder actief dossier moet nog
worden gebouwd en getest. Het veld wordt additief opgeslagen, zonder destructieve
schemamigratie. Terugrol van code is mogelijk, maar een oudere versie kent de nieuwe
conflictcontrole niet; herstel van actieve incidenten met oude code is daarom niet
als veilig bewezen. T21 blijft open. Sentinel blijft apart beschikbaar.

Bij een conflict: stop herstel, bewaar het dossier, laat een bevoegde medewerker de
wijziging beoordelen, hercontroleer bereik en audit voordat de oude stand herstelt.
Gebruik bij onbetrouwbare app de bestaande lokale Sentinel-handleiding. Geen echte
bediening is in deze taak uitgevoerd.

## Open werk en eerstvolgende stap

ALLE S01–S13, A1–A5, C01–C20, M01–M12 en RS-1–RS-5 blijven open; S02 en S13 zijn
slechts gedeeltelijk uitgebreid. T01–T54 zijn niet als volledige acceptatiesuite
uitgevoerd. De tests met T-labels vermelden expliciet wanneer zij een deel bewijzen.

Eerstvolgende uitvoerbare stap: maak de eerste volledige keten af met bestaande
Command-incidenten, eigenaarstoewijzing, tijdlijn, besluit en onafhankelijk
herstelbewijs in de interne techniekbediening. Voltooi tegelijk de veilige
conflictafhandeling voor bestaande actieve incidenten en test die over HTTP.
Daarna de overige uitvoeringspaden per S-ID volgen en aan de eiseninventaris
koppelen; geen bronpad als actieve aansluiting accepteren.

Voor S13 ontbreken nog de interne controlekamer, de vijf volledige schermprocessen,
alle promotiepadkoppelingen, onafhankelijke verificatie-adapter en de afzonderlijke
WorkOS Security Passport-keten C20. Geen verborgen lokale vervanger is als gereed
gepresenteerd; `securityos:vrijgave` is een expliciete onafgebouwde blokkade.

Codex kan de technische aansluitingen, tests, migratiebediening en meetadapters
verder bouwen. RTG moet bevoegde eigenaren, kritieke diensten, geldigheidsregels,
bestuursbesluiten en risicotolerantie vaststellen. Onafhankelijke partijen moeten
certificering, praktijkmetingen, Tier-4-beoordeling, alarmontvangst, uitwijk,
privacyclaims en de overige externe eisen verifiëren. Ontbrekende stukken blokkeren
productievrijgave, niet verdere bouw.

## Herhalen

Vanuit deze checkout:

```sh
npm run securityos
```

Uitvoer: `.release/securityos/verificatie.json` en `verificatie.tap`.
Dit is een gerichte lokale controle, geen vervanging van de volledige relevante CI.
`npm run securityos:controle` faalt bij inventarisdrift;
`npm run securityos:inventaris` genereert opnieuw;
`npm run securityos:vrijgave` moet voorlopig met exitcode 1 blokkeren.

Exacte laatste resultaten en bronbinding staan in `RESULTATEN.json` naast dit
bestand. Er zijn geen GitHub-runs op deze werkversie geverifieerd, geen commits
gepusht en geen PR of uitrol gemaakt.

## Laatste gecontroleerde tussenstand

Werkcode staat lokaal op `52798a8af9a3b4678e51d1e2f6e38f4e408152ed`.
Het vernieuwde mutatiebewijs in `MUTATIES.json` is afzonderlijke meetuitvoer
en wordt samen met dit voortgangsverslag in de overdrachtscommit bewaard. De bronhash en diff-hash van de gerichte eindronde
staan in `RESULTATEN.json`; de bron is vóór en ná die ronde gelijk.

Op Node 26.15.0 slagen 89 gerichte tests zonder skips, evenals de eindrondes
`check` en `norm`. Vier nieuwe testbestanden detecteren elk een aangebrachte
bronfout. De M01-M05-rekenregels zijn aangesloten op de dossierbeoordeling;
ontbrekende meetobjecten, onvoldoende effectcontrole en overschreden grenzen
houden de synthetische dossierbeoordeling tegen. De aansluiting op onafhankelijke
operationele meetbronnen ontbreekt nog.

In deze uitvoeringsronde slagen ook 99 Rust-tests en 28 releaseregressies; die
runs dateren van vóór de laatste Node-wijzigingen. De tafelketen sluit. De
isolatieproef houdt haar expliciete infrastructurele onzekerheden. De bewijsmatrix
faalt en de containerherstelproef kan zonder Docker-daemon niet uitvoeren.
Alle zes eindbesluiten blijven daarom geblokkeerd; dit is geen afgeronde opdracht.

De eerdere opslagtestfout is in de latere eindronde niet meer opgetreden. De
vroegere groene testtellingen met veranderde bron zijn terecht afgekeurd en in de
lokale bewijshistorie bewaard. Geen GitHub-run op deze werkcode is geverifieerd.

## Overdracht aan centrale megataak

De ontwikkeling is gestopt voor consolidatie in de centrale RTG-megataak.
De overdrachtscommit bevat alleen meetuitvoer en verslaglegging; de hierboven
genoemde verificatie blijft gekoppeld aan de vermelde bronversie en diff-hash,
niet aan een nieuwe test op de overdrachtscommit. Geen eigen processen of
subagenten blijven actief. Alle open werkzaamheden blijven open.

# Productie-draaiboek (RTG / RTFoundation)

Dit document beschrijft hoe je de server veilig live zet, wat er in de code al
voor productie is geregeld, en, net zo belangrijk, **wat er nog buiten de code
moet gebeuren voordat je echt open mag**. Wees hier eerlijk over: de code is
bijna productiekwaliteit, maar "live met echt geld en echte (soms
minderjarige) gebruikers" vraagt meer dan code alleen.

---

## 0. Alles automatisch afbouwen en bewijzen

```bash
npm run afbouw:snel       # releasepoort + volledige geïsoleerde stagingrepetitie
npm run afbouw:software   # alle Node-tests + releasepoort + stagingrepetitie
npm run afbouw:alles      # software + CI-kandidaatkeuring + productiestatus
```

`afbouw:software` is de lokale softwarepoort. De definitieve productieronde kan
alleen op een schone, gecommitte bron en gebruikt vervolgens de unieke,
ondertekende kandidaat uit de GitHub-workflow `Release-imagekandidaat`.
`afbouw:alles` bouwt of publiceert geen lokaal image: `live:golive` trekt de
CI-kandidaat op, verifieert digest, SBOM en herkomst en keurt hem tegen een
volledig afgescheiden, vluchtige omgeving. De stagingrepetitie bindt alleen aan
loopback, gebruikt synthetische data en verwijdert de tijdelijke omgeving.

De knop voert bewust geen echte uitrol uit. Ook READY is nog geen toestemming:
`npm run deploy:productie` eist daarnaast een afzonderlijke Ed25519-getekende
promotie door de release-authority, gebonden aan dezelfde commit, twee image-
digests en alle bewijsbytes. Een domein, mailroute, betaalrail, juridische
vrijgave of persoonsgegevens worden nooit door software verzonnen.

## 1. Lokaal starten (Docker, nooit de productieroute)

Deze opdrachten zijn uitsluitend voor een lokale, afgeschermde installatie.
Een image dat met `docker compose ... --build` is gemaakt, mag nooit worden
gepromoveerd naar productie:

```bash
npm run selfhost:init -- --eigenaar=jij@domein.nl
npm run motor:init
npm run selfhost:check
docker compose up -d --build
docker compose ps
```

Open `http://127.0.0.1:3000`. Docker publiceert de app bewust alleen op de
loopback; PostgreSQL, Redis en de Rust-motor hebben helemaal geen hostpoort.
De containers draaien met een read-only root, zonder extra Linux-capabilities
en met begrensde, roterende logs. Geheimen komen uit `.env.productie`,
`.rtg-secrets/postgres_password` en de aparte
`.rtg-secrets/motor_state_key` als Docker secrets en staan niet als losse
waarden in `docker inspect`.

`motor:init` is een bewuste, eenmalige operatorhandeling vóór de eerste start.
Hij legt eerst `RTG_MOTOR_EXPECT_GENESIS` atomair vast en maakt daarna precies
één authenticated-encrypted geldsnapshot. Een gewone start of restart maakt
nooit een sleutel, genesis of leeg vervangingsvolume; bij verlies blijft de
motor onready totdat herstel de oorspronkelijke waarheid terugzet.

`selfhost:init` overschrijft bestaande sleutels nooit. Voor een publieke
livegang stap je vanaf hier over op de kandidaat- en promotieketen in
`LIVEGANG.md`; je zet deze lokale build niet open aan het internet.

Afgeschermd zonder AI en zonder betalen, bijvoorbeeld voor een acceptatieproef:

```bash
npm run sleutels -- --docker --schrijf --zonder-ai --zonder-betalen \
  --eigenaar=jij@domein.nl --url=https://jouw-domein.nl
npm run motor:init
npm run selfhost:check
docker compose up -d --build
npm run golive
```

In deze stand is “zonder betalen” geen demo: starten, bevestigen, terugbetalen,
uitbetalen en betaalwebhooks weigeren allemaal fail-closed. Zonder AI draait de
app in handmatige werkmodus; navigatie, regels en overige kernprocessen blijven
beschikbaar. Deze stand is geen `PRODUCTION_STATUS=READY` voor de volledige
B2B2C-operatie.

- Liveness: `GET /api/health` (proces leeft)
- Readiness: `GET /api/ready` (mag verkeer krijgen; 503 als de datalaag nog niet klaar is)
- Sentinel: `GET /__sentinel/live` en `GET /__sentinel/ready`

De app heeft in Compose bewust geen hostpoort. Alleen Sentinel publiceert de
voordeur, standaard op host-loopback zodat een TLS-proxy/tunnel ervoor moet.
Status, gerichte blokkade, volledige isolatie en auditbediening staan in
`docs/sentinel.md`. De losse `.sentinel-token` wordt alleen in Sentinel gemount;
de app krijgt hem nooit.

Voor de eerste capability-canary zet je in `.env.productie`
`RTG_CAPABILITY_RUST_MODE=canary`, een percentage en een stabiele, niet-geheime
instance-sleutel. Het percentage selecteert instances deterministisch; op een
enkele Compose-instance is die instance dus geheel wel of niet geselecteerd.
De actuele bron, pariteit, terugvalreden en centrale noodstop zijn zichtbaar in
Magnaat Boardroom bij `capabilityGraph.motor`. Zet bij twijfel direct
`RTG_RUST_ALLES_UIT=1` en herstart alleen `app`; Sentinel blijft dan actief.

## 2. Zonder Docker

```bash
npm ci --omit=dev
NODE_ENV=production RTG_ENC_KEY=... node server/server.js
```

De server **weigert te starten** als productie onveilig is ingesteld (demo aan,
geen versleutelingssleutel, standaard-geheimen). Dat is bewust, zie
`server/config.js`.

### Vloot-modus: elke app zijn eigen proces (foutisolatie)

```bash
DATABASE_URL=postgres://... REDIS_URL=redis://... npm run vloot
```

`server/vloot.js` start het platform als losse processen achter de
poortwachter: **leden** (auth, member, social, zakelijk), **partners**
(supplier, staff), **kantoor** (office, techniek) en **rtf** (kern +
foundation). Crasht een groep, dan geeft de gateway alleen voor dat domein
een 502 en herstart de vloot hem automatisch met oplopende wachttijd; de
andere apps merken er niets van. Indeling aanpassen kan met
`RTG_VLOOT_GROEPEN`. Voor productie zijn PostgreSQL en de Redis-bus
verplicht (anders heeft elk proces zijn eigen data-snapshot). Daarnaast is
elke route-handler omhuld: een (async) bug in een route geeft die ene
aanvraag een nette 500 en raakt de rest van het proces nooit.

### Op een Mac (Mac mini als thuisserver)

```bash
mv ~/Desktop/nieuwe-rtg-website ~/rtg        # niet in een map die macOS afschermt
cd ~/rtg
sudo scripts/mac/installeer.sh --eigenaar=jij@voorbeeld.nl --slaap-uit
```

Zolang mail en betalingen nog niet aangesloten zijn, voeg je bewust
`--private-beta` toe. Die stand werkt alleen met localhost, `.local` of een
privaat LAN-adres en wordt door `npm run golive` altijd afgekeurd.

Dit zet RTG als **launchd-daemon** neer: hij start bij het aanzetten van de
machine (zonder dat er iemand inlogt), komt terug na een crash en na een
stroomstoring. Het installatiescript maakt de geheimen met `npm run sleutels`,
zet ze in `/usr/local/etc/rtg/rtg.env` met rechten 600, keurt de configuratie
vóórdat het de dienst laadt, en overschrijft een bestaand geheimenbestand
**nooit** (daar zit `RTG_VAULT_KEY` in). In het plist staan geen sleutels:
alles in `/Library/LaunchDaemons` is voor iedereen leesbaar.

Details, achtergrond en het dagelijks gebruik (`launchctl print`, `kickstart`,
logboeken, energie-instellingen): `scripts/mac/LEESMIJ.md`. Weghalen kan met
`sudo scripts/mac/verwijder.sh`.

---

## 3. Verplichte configuratie in productie

| Variabele | Waarom |
|---|---|
| `NODE_ENV=production` | Zet demo uit, https-redirect + HSTS aan |
| `RTG_ENC_KEY` | Versleuteling-at-rest. 64 hex-tekens (`openssl rand -hex 32`). **Zonder dit weigert iedere productiestart; er is geen plaintext-override.** |
| `RTG_VAULT_KEY` | De sleutel van de identiteitskluis (echte naam, e-mail, telefoon). 64 hex-tekens. **Zonder dit weigert de start.** Staat hij niet in de omgeving, dan maakt de server hem als bestand `vault.key` in de datamap — naast `rtg.db`. Wie die map steelt heeft dan de data én de sleutel, en zijn de codenamen weer namen. Hoort uit een secrets manager te komen |
| `RTG_SECRET_KEY` | Ondertekent de sessietokens. 64 hex-tekens. **Zonder dit weigert de start**, om dezelfde reden: anders komt `secret.key` naast de database te liggen, en kan wie hem heeft zelf geldige sessies maken |
| `OFFICE_CODE` | **Niet meer nodig** (4 oktober 2026): in productie opent de gedeelde kantoorcode niets (B10) en koppelen vraagt een eigen passkey (B24). Gezet = genegeerd, met een regel in het opstartlog |
| `DATABASE_URL` | PostgreSQL voor gedeelde, multi-instance data. De app kan lokaal op SQLite proefdraaien, maar **go-live weigert zonder PostgreSQL** |
| `APP_URL` | Vast publiek HTTPS-adres voor herstel-, uitnodigings- en bevestigingslinks. **Zonder dit weigert productie; de Host-kop is nooit een veilige bron.** |
| `REDIS_URL` | Gedeelde realtime-bus, intrekking en atomische RTG-PIN-antifraudegrenzen. **Go-live weigert zonder Redis** |
| `ERR_WEBHOOK_URL` | Beproefde externe alarmering voor fouten, SLO, journaalketen en canary. **Publieke productie weigert zonder deze uitgang.** |
| `RTG_PIN_ENTERPRISE=1` | Laat productie fail-closed weigeren wanneer `REDIS_URL` ontbreekt; aanbevolen voor iedere publieke livegang |
| `RTG_TLS=1` | De app termineert **zelf** TLS/HTTPS op Node's tls-stack (HTTP/2 + HTTP/1.1-terugval via ALPN, TLS 1.2 als vloer, harde ciphers) — een aparte reverse proxy voor TLS is dan niet meer nodig. Zonder cert maakt ze een self-signed voor local |
| `RTG_ACME=1` + `RTG_TLS_DOMAIN` + `RTG_TLS_EMAIL` | Met `RTG_TLS=1`: de app haalt en vernieuwt **zelf** een echt Let's Encrypt-certificaat (eigen ACME-client, HTTP-01 op poort 80, live cert-herlaad zonder herstart). `RTG_ACME_STAGING=1` om eerst tegen de staging-CA te oefenen |

Aanbevolen: `ERR_WEBHOOK_URL` (externe alarmering) en SMTP (`SMTP_URL`). Voor
echte betalingen: `STRIPE_SECRET_KEY` + `STRIPE_WEBHOOK_SECRET` of een andere
provider; anders `RTG_BETALEN_UIT=1`. Voor AI: `ANTHROPIC_API_KEY` of een andere
provider; anders `RTG_AI_UIT=1`.

Het productiekantoor gebruikt geen `OFFICE_CODE` en geen losse
`OFFICE_TOTP_SECRET`. Iedere medewerker logt in met het eigen RTG-account,
start de kantoorrol op naam en bevestigt die deur met een verse passkey. De
gedeelde code/TOTP-deur wordt in productie geweigerd vóórdat een code wordt
vergeleken. `OFFICE_CODE` en `OFFICE_TOTP_SECRET` blijven alleen beschikbaar
buiten productie voor afgeschermde demo's en geautomatiseerde toetsen.

Veilige tussenstand: er is nog geen externe herstel-SMS en geen geactiveerde
uitgaande Stripe-rail. Productie start daarom alleen wanneer
`RTG_HERSTEL_SMS_UIT_BEWUST=1` expliciet bevestigt dat herstel voor accounts met
telefoon fail-closed geblokkeerd blijft. Met `STRIPE_UITGAAND_UIT_BEWUST=1`
bevestigt de beheerder dat partner- en RTFoundation-uitbetalingen gereserveerd
blijven en niet via de onjuiste Payout-met-IBAN-route worden verstuurd.

Voor lokale integratieproeven bestaan vier afgeschermde providerstanden. Met
`SMS_SANDBOX=1` wordt het E.164-nummer gevalideerd en komt de herstelcode alleen
in de beveiligde outbox. Met `STRIPE_CONNECT_SANDBOX=1` en `SEPA_SANDBOX=1`
worden providerachtige opdrachten met status `processing` gemaakt; ze doen geen
netwerkverkeer en verplaatsen geen geld. `SMS_SANDBOX_RESULT=failed` simuleert
een geweigerde SMS. Een lokale SMTP-catcher kan met `SMTP_SANDBOX=1` worden
gebruikt; de host in `SMTP_URL` moet dan localhost/loopback zijn. De
productiekeuring weigert al deze sandboxvlaggen expliciet.

De vier runtime-zekeringen staan in het RTG-kantoor onder **Integratiekamer**
(`/apps/kantoren.html?kamer=integraties`). Boardroomleden mogen een lokale
contractproef uitvoeren en een schakelverzoek indienen; alleen de eigenaar kan
dat verzoek goedkeuren. De noodstop zet alle lokale rails direct uit en iedere
handeling komt in het auditlog. Dit scherm kan geen live provider activeren.

Volledige lijst met uitleg: `.env.example`.

### Native TLS + eigen ACME (reverse proxy optioneel)

De app kan HTTPS zelf termineren, zonder nginx/Caddy ervoor:

- **Snel, met een echt certificaat:** `RTG_TLS=1 RTG_ACME=1 RTG_TLS_DOMAIN=rahultravelgroup.example RTG_TLS_EMAIL=… npm start`. De app luistert HTTPS op `PORT`, start een kleine HTTP-responder op poort 80 (die de ACME-challenge serveert én al het overige verkeer naar HTTPS 301'ert), haalt bij Let's Encrypt een certificaat op via HTTP-01, laadt het live in en vernieuwt het automatisch ~30 dagen voor het verloopt. Dit vereist dat poort 80 én 443 vanaf internet bereikbaar zijn voor het domein. Oefen eerst met `RTG_ACME_STAGING=1` (geen rate-limits).
- **Alleen TLS, cert regel je zelf:** `RTG_TLS=1` met `RTG_TLS_CERT`/`RTG_TLS_KEY` naar je eigen PEM-bestanden.
- **Local/dev:** alleen `RTG_TLS=1` — de app genereert een self-signed cert (in `<datamap>/tls/`, gitignore) en spreekt meteen HTTPS.

Het sleutelmateriaal (self-signed cert, ACME-accountsleutel, opgehaalde certificaten) staat onder `<datamap>/tls/` en wordt nooit gecommit. Een reverse proxy/CDN (Cloudflare) ervoor mag nog steeds — dan laat je `RTG_TLS` uit en blijft `trust proxy` de bron van waarheid voor `X-Forwarded-Proto`.

### Backup en herstel (oefen dit, geloof het niet)

De server maakt elke dag een backup in `<datamap>/backups/<datum>/`, en met
`RTG_BACKUP_DIR` ook een kopie op een tweede schijf. Meegekopieerd worden
`db.json`, `rtg.db`, `store.db`, `grootboek.db` en de overige bestanden uit
`server/opzet/backup-lijst.js`. SQLite maakt per database een zelfstandige
snapshot via zijn online backup-API, met een integriteitscontrole. Er staat
geen eigen leestransactie open over de asynchrone kopie: die kon de normale
duurzame checkpoint tegenhouden. De levende WAL wordt niet apart gekopieerd: een checkpoint
tijdens twee losse bestandskopieën kon eerder stil gegevens verliezen. De
`.complete`-marker benoemt de gemaakte SQLite-snapshots. Oude dagsets blijven
hun meegekopieerde WAL nodig hebben.

De back-up is afwachtbaar; gelijktijdige aanroepen in hetzelfde proces delen
dezelfde ronde. Een defecte database of verloren leiderschap publiceert de
nieuwe dag niet. Dit is consistentie per SQLite-database, geen gezamenlijke
transactie over alle databases, PostgreSQL en bestandsopslag.

**De sleutels zitten NIET in de backup, en dat hoort zo.** `vault.key` en
`secret.key` staan er bewust buiten: zou de sleutel in dezelfde backup zitten,
dan opent een gestolen backup zichzelf. Dat betekent wel dat de backup in zijn
eentje waardeloos is. Bewaar `RTG_VAULT_KEY` en `RTG_SECRET_KEY` in een
secrets manager, met een tweede kopie ergens waar je erbij kunt als die
secrets manager onbereikbaar is. Zonder die sleutels krijg je na een herstel
wel alle accounts terug, maar geen enkele naam: die blijven versleuteld.

In Docker draait daarnaast een onafhankelijke `backup`-container. Die maakt:

- een PostgreSQL-dump in custom format en laat `pg_restore --list` hem direct
  valideren;
- een archief van de laatst atomisch afgeronde app-/mediaback-up;
- SHA-256-controlesommen over beide artefacten;
- retentie van standaard 30 dagen.

De hostbestanden staan standaard in `./backups`. Zet
`RTG_BACKUP_HOST_DIR=/Volumes/RTG-Backup` (of een andere afzonderlijke schijf)
voordat je Compose start; een back-up op dezelfde fysieke schijf beschermt
niet tegen schijfverlies.

Herstellen gebeurt naar een **lege, afzonderlijke datamap**. Kopieer nooit een
nieuwe SQLite-snapshot over een oude database met achtergebleven `-wal`- of
`-shm`-bestanden. Bewaar de oude datamap voor diagnose en stel het nieuwe pad als
`RTG_DATA_DIR` in de serviceconfiguratie in voordat de service opnieuw start:

```bash
systemctl stop rtg                      # of: docker compose down
install -d -m 700 <lege-herstelmap>
cp -a <datamap>/backups/<datum>/. <lege-herstelmap>/
export RTG_VAULT_KEY=...  RTG_SECRET_KEY=...   # uit de secrets manager
# Configureer RTG_DATA_DIR=<lege-herstelmap> in de gestopte service.
systemctl start rtg
```

Controleer daarna dat een bestaand lid kan inloggen én dat zijn echte naam
zichtbaar is -- dat tweede bewijst dat de kluis het weer doet.

`test/backup-sqlite-snapshot.test.js` doorloopt aanmaken, back-uppen, de
oorspronkelijke datamap verwijderen, terugzetten, een nieuwe app starten en
login plus documentinhoud controleren. Dezelfde proef lokt een gelijktijdig
checkpoint uit op alle drie SQLite-databases. `test/securitylog-backup-herstel.test.js`
controleert daarnaast de versleutelde auditrijen en keten na herstel, ook
wanneer een oude lezer het checkpoint blokkeert.

#### Hoe lang duurt het? (gemeten, niet aangenomen)

`scripts/hersteltijd.js` doet dezelfde ronde maar met een stopwatch, op een
database van een opgegeven omvang. Draai: `node
scripts/hersteltijd.js 250000`.

Gemeten op **2 augustus 2026**, op de ontwikkelmachine:

| Leden | Back-up | Terugzetten | Server op | **RTO** |
|---|---|---|---|---|
| 25.000 (13,8 MB) | 14 ms | 14 ms | 7,6 s | **7,7 s** |
| 250.000 (144,1 MB) | 210 ms | 166 ms | 8,7 s | **8,9 s** |

RTO = van "de schijf is weg" tot "een lid is ingelogd en zijn naam is weer
leesbaar". Tienmaal zoveel leden kost maar ruim een seconde extra, omdat het
grootste deel de serverstart is en niet de gegevens -- dat is goed nieuws voor
de schaalbaarheid en slecht nieuws als je de RTO omlaag wilt: dan moet de
opstarttijd omlaag, niet de back-up.

<sub>Ter vergelijking, dezelfde meting op 29 juli 2026: 9,8 s (25.000) en 13,1 s
(250.000). Het verschil zit vrijwel helemaal in de serverstart en in het
kopieren; de winst op het kopieren komt van het werk aan de opslaglaag van deze
week. De rij van 250.000 werd 4,2 seconden sneller. Oude cijfers blijven hier
staan omdat een RTO zonder trend niet te beoordelen is: een enkel getal kan een
toevallig rustige machine zijn.</sub>

**Twee dingen die deze cijfers NIET zeggen.** Ze zijn gemeten op een lokale
schijf; een back-up van een tweede locatie ophalen telt daar de overdracht bij
op. En de echte tijd tot dienstverlening begint bij het OPMERKEN en het besluit
om te herstellen -- meestal het langste deel van de keten. Zie `SLO.md`.

**RPO** (hoeveel werk je kwijt bent) volgt uit het back-upritme, niet uit een
meting: bij een dagelijkse back-up is dat tot 24 uur. Wil je daaronder, dan is
er vaker back-uppen nodig, of Postgres met point-in-time recovery.

### Van PostgreSQL 16 naar 19

De database draait sinds december 2026 op PostgreSQL 19. Een nieuwe
installatie merkt daar niets van. Een installatie met gegevens van 16 moet één
keer worden overgezet, en dat gaat niet vanzelf: PostgreSQL 19 kan de
gegevensmap van 16 niet lezen, en het image bewaart zijn gegevens sinds 18 op
een andere plek. De database staat daarom op een nieuw volume (`rtg-pgdata`);
het oude (`rtg-pg`) wordt alleen nog gelezen en blijft liggen als terugweg.

Zonder verdere maatregel zou `docker compose up` na de upgrade een **lege**
database starten naast de volle oude, en de app zou daar gewoon op opkomen.
Daarom draait vóór de database de overgangswacht (`pg-overgang`). Liggen er nog
gegevens van 16 en is het overzetten niet afgerond, dan weigert hij en start
PostgreSQL 19 niet. Hij leest alleen.

**Met de live-route** (`scripts/docker/live.sh`):

1. `npm run live:backup`, en controleer dat de back-up op de externe schijf
   staat. Deze is nog met 16 gemaakt; `pg_restore` 19 kan hem lezen. Dat werkt
   ook vanuit de nieuwe checkout: een back-up leest de database die er draait
   en vervangt haar nooit.
2. `npm run live:pg-migratie` in plaats van `npm run live:deploy`. Het is
   dezelfde uitrol, met alle controles ervoor, en één stap ertussen. Een gewone
   `live:deploy` weigert op zo'n installatie vóór er iets stilligt en wijst
   hierheen. Een weggevallen verbinding telt als afbreken; draai dit op een
   server op afstand dus in `tmux` of `screen`.

Ook `live:rollback`, `live:restore` en `live:owner` weigeren daar vooraf, want
ze zouden de draaiende database vervangen. Moet er vóór de overgang nog iets
worden teruggedraaid of teruggezet, doe dat dan vanuit de checkout van de
release die draait.

Wat `live:pg-migratie` doet, in deze volgorde: alle controles van een uitrol,
dan app, motor, sentinel, back-up en de oude database stoppen, de inhoud in één
stroom van 16 naar 19 brengen, beide kanten vergelijken (per tabel het aantal
rijen en een controlesom over de inhoud, en verder de reeksen en het schema), en
pas bij gelijkheid de markering schrijven waar de wacht op let. Daarna komt de
nieuwe release op, op PostgreSQL 19. **De site ligt stil
vanaf het stoppen tot de nieuwe release klaar is.** Hoe lang dat duurt hangt
af van de omvang van de database en is niet op productievolume gemeten: oefen
het eerst op een kopie.

Loopt het anders:

- **Het overzetten mislukt of weigert.** De gegevens van 16 zijn niet gewijzigd
  en er is niets gewisseld. Het script zet precies de gestopte containers weer
  aan; de vorige release draait dan weer op 16. Opnieuw proberen mag altijd:
  wat een afgebroken poging in het nieuwe volume achterliet, wordt overschreven.
- **Je breekt het af, of de verbinding valt weg.** Het script haalt eerst zijn
  hulpdiensten weg en zet dan de vorige release terug, net als bij een
  mislukking. Laat het uitlopen. Was het overzetten op dat moment al afgerond,
  dan gaat 16 niet meer aan: wat daar nog wordt geschreven zou zoekraken. De
  site blijft dan stil en het script zegt dat `npm run live:deploy` de rest doet.
- **Het overzetten slaagt, maar de nieuwe release wordt niet klaar.** Het
  script zet de vorige app terug, maar de database is dan al 19. De vorige app
  werkt daarop; het vorige back-upimage niet. Zie "Zonder back-up na een
  terugval" hieronder.

**Na een onderbreking.** Is het script hard afgebroken (`kill -9`, of de host
viel uit), dan staat alles stil en komt er niets vanzelf terug. Draai dan
`npm run live:pg-migratie` opnieuw. Het vindt de stilstaande containers en het
rollbackdoel terug, en zijn antwoord zegt wat er nog moet:

- `er loopt al een overzetting`: de container werkt zonder het script door.
  Wacht tot `docker ps` geen `pg-migratie` meer noemt en herhaal de opdracht.
- `er valt niets over te zetten`: het overzetten was af. Rol uit met
  `npm run live:deploy`.
- `in het oude volume ligt een postmaster.pid`: de oude server was niet netjes
  gestopt. Het script zet de vorige release dan weer aan, en die herstelt
  zichzelf. Draait de site weer, herhaal de opdracht dan een keer.

Eindigt het script met `incidentingreep vereist`, dan kwam de vorige release
niet terug. Haal eerst de hulpdiensten weg en vraag dan de wacht welke database
de bron is; dit raakt geen gegevens:

```bash
docker compose --profile pg-migratie rm --stop --force postgres16
docker ps --filter name=rtg-pg-migratie-run     # leeg; anders: docker stop <naam>
docker compose run --rm --no-deps pg-overgang; echo "code $?"
docker ps --filter volume=rtg_rtg-pg            # hooguit rtg-postgres-1
docker ps --all --filter name=rtg-postgres-1    # hoort postgres:16 te noemen
```

Alleen bij code 78, en als de lijsten kloppen, mag de oude database weer aan. De
rest volgt als zij gezond is. Noemt de laatste regel postgres:19, start die
container dan niet: `docker start` gaat langs de wacht heen en geeft de app een
lege database.

```bash
docker start rtg-postgres-1
docker start rtg-motor-1 rtg-app-1 rtg-sentinel-1 rtg-backup-1
```

Bij code 0 is de database overgezet en is `npm run live:deploy` de volgende
stap. Bij code 79 heeft 16 na de overgang nog gedraaid; zie "Terug naar 16".
Elke andere code betekent dat de wacht zelf niet kon draaien; start dan niets.

**Zonder back-up na een terugval.** Komt er na de overgang een release terug van
ervóór, vanzelf of met `npm run live:rollback`, dan draait de database op 19 en
heeft het back-upimage nog `pg_dump` 16. Dat weigert een nieuwere server. De
back-upcontainer blijft dan herstarten, er komen **geen nieuwe back-ups**, en
`live:restore` weigert voordat het iets stillegt. Het script zegt dit na elke
wissel waar het speelt. Het is voorbij zodra een release met het nieuwe
back-upimage live staat. Tot dan kan het met dat image alleen. De site blijft
draaien. De herstartende back-upcontainer gaat er eerst voor uit: bij elke start
ruimt hij tijdelijke back-upbestanden op, ook die van deze ronde. Hij blijft uit
tot de volgende uitrol; hier kon hij toch niets.

```bash
live() { docker compose --env-file deploy/live.env -f docker-compose.yml -f docker-compose.live.yml "$@"; }
nieuw="$(sed -n 's/^RTG_CANDIDATE_BACKUP_IMAGE=//p' deploy/live.env)"
live stop backup
RTG_BACKUP_IMAGE="$nieuw" live run --rm --no-deps -e RTG_BACKUP_ONCE=1 backup
```

Een back-up terugzetten in die toestand gaat in hetzelfde venster, met de offline
privésleutel aangesloten. De laatste regel hoort er ook bij als het terugzetten
weigert:

```bash
stempel=<timestamp van de set>
live stop app motor backup
RTG_BACKUP_IMAGE="$nieuw" RTG_BACKUP_PRIVATE_KEY_FILE=<pad naar de sleutel> \
  RTG_RESTORE_STAMP="$stempel" RTG_RESTORE_CONFIRM="HERSTEL-$stempel" \
  live --profile ops run --rm herstel
docker start rtg-motor-1 rtg-app-1
```

Weigeringen, en wat ze vragen:

| Melding | Wat te doen |
| --- | --- |
| `postgres16-1 exited (78)` | De oude server weigerde zelf te starten. De live-route drukt de reden af, in de regels die met `[postgres16]` beginnen. Zonder die route staan ze in `docker compose --profile pg-migratie logs postgres16`. Wat ze vragen staat hieronder. |
| `nog iemand met de oude database verbonden` | Er schrijft nog iets. Stop app, motor en back-up en begin opnieuw. |
| `er loopt al een overzetting` | Een andere container zet al over naar hetzelfde volume, bijvoorbeeld omdat je verbinding wegviel en hij doorwerkt. `docker ps --filter name=rtg-pg-migratie-run` laat hem zien. Wacht tot hij klaar is, of stop hem met `docker stop` en begin opnieuw. |
| `extra rollen` | Die gaan met dit pad niet mee; verzwijgen doet het script niet. Noteer ze met hun rechten (`\du` en `\dp`), haal ze een voor een uit de oude database met `reassign owned by NAAM to rtg; drop owned by NAAM; drop role NAAM`, zet over, en maak rol en rechten daarna op 19 opnieuw aan. In de oude database kom je na de live-route met `docker compose exec postgres psql -U rtg`, en anders met `docker compose --profile pg-migratie exec postgres16 psql -U rtg`. |
| `instelling(en) per database of rol` | Idem. Noteer ze (`\drds`), haal ze weg met `alter database rtg reset all` of `alter role rtg reset all`, en zet ze op 19 opnieuw. |
| `andere databases` of `in de database postgres ... eigen tabellen` | Alleen de database `rtg` gaat mee. Bewaar de rest met `pg_dump`, haal hem uit de oude server en zet hem na de overgang op 19 terug. |
| `geen enkele tabel` | De oude database is leeg; er valt niets over te zetten. Verwachtte je gegevens, dan kijk je naar het verkeerde volume. Hoort hij leeg te zijn, haal dan het oude volume weg; 19 begint dan vers. |
| `in het oude volume staan geen PostgreSQL 16-gegevens` | Deze installatie is op 19 begonnen: je hoeft niets te doen. Zegt de overgangswacht dat de gegevens in de wortel van het volume staan (de indeling van voor 14 augustus 2026), zet ze dan met de gestopte database op hun plek: `docker compose --profile pg-migratie run --rm --no-deps --entrypoint sh postgres16 -c 'cd /var/lib/postgresql/data && mkdir -m 700 pgdata && chown postgres: pgdata && find . -mindepth 1 -maxdepth 1 ! -name pgdata -exec mv {} pgdata/ \;'` |
| `in het oude volume ligt een postmaster.pid` | De oude PostgreSQL 16 draait nog, of is niet netjes gestopt. Twee servers op één gegevensmap beschadigen haar, en in containers zien ze elkaar niet. Stop de oude database. Geeft `docker ps --filter volume=rtg_rtg-pg` daarna niets terug, dan is het slot een overblijfsel en mag het opnieuw met `RTG_PG16_SLOT_IS_VERLATEN=ja`. |
| `in het nieuwe volume staat al een PostgreSQL 19-database` of `er zijn twee databases` | Er zijn twee databases, en die op 19 komt niet van een eerdere poging. Het script wist haar niet. Kies zelf welke van de twee de bron is, zoals onder "Terug naar 16", met één verschil: hier draait 16 niet, dus `live:backup` zou 19 bewaren. Houd je 19, bewaar 16 dan zoals hieronder. |
| `de inhoud verschilt` of `het schema verschilt tussen 16 en 19` | De regels erboven zeggen wat er verschilt. Er is niets gemarkeerd; 16 blijft de bron. Is er tijdens het overzetten geschreven, stop dan wat er schreef en begin opnieuw. Is er niet geschreven, dan is dit een fout die eerst moet worden uitgezocht. |
| `kwam niet op`, `geen toegang tot PostgreSQL 19` of `sloot niet netjes af` | Er is iets met de nieuwe server zelf: een vol volume, of een databasegeheim dat niet klopt. Er is niets gemarkeerd; los dat op en begin opnieuw. |
| `al gemigreerd` | PostgreSQL 19 is nu de bron. Opnieuw overzetten zou nieuwere gegevens overschrijven en gebeurt daarom niet. |
| `PostgreSQL 16 heeft daarna nog gedraaid` | Na de overgang is er weer op 16 gewerkt. Er zijn twee databases, en alleen jij weet welke de bron is: zie "Terug naar 16". Tot je gekozen hebt start er niets en wordt er niets overgezet. |
| `LET OP: ... ALTER SYSTEM` | Geen weigering. Deze instellingen gaan niet mee; het script noemt aan het eind de namen, zonder de waarden. Zet ze op 19 opnieuw als je ze nog wilt. |

Draait 16 niet meer en wil je hem bewaren voor zijn volume weggaat, start hem dan
los en laat het back-upimage van de draaiende release hem lezen. Het oude volume
mag pas weg na `[backup] compleet`:

```bash
docker compose --profile pg-migratie up -d --wait postgres16 &&
RTG_BACKUP_IMAGE="$(sed -n 2p .rtg-live-release)" docker compose --env-file deploy/live.env \
  -f docker-compose.yml -f docker-compose.live.yml \
  run --rm --no-deps -e PGHOST=postgres16 -e RTG_BACKUP_ONCE=1 backup
docker compose --profile pg-migratie rm --stop --force postgres16
```

**Zonder de live-route** (de lokale Docker-installatie uit paragraaf 1). De
back-up en de bouw gaan eerst, want die kunnen terwijl alles nog draait. De
Dockerfile bouwt alleen met de commit erbij; zonder die regel zou de bouw pas
weigeren als de site al stilligt. Elke stap wacht op de vorige (`&&`).

```bash
docker compose run --rm --no-deps -e RTG_BACKUP_ONCE=1 backup &&
RTG_RELEASE_COMMIT="$(git rev-parse HEAD)" docker compose build &&
docker compose stop app motor sentinel backup postgres &&
docker compose --profile pg-migratie run --rm pg-migratie &&
docker compose --profile pg-migratie rm --stop --force postgres16 &&
docker compose up -d
```

Weigert of mislukt het overzetten, of breek je het af, volg dan de stappen onder
`incidentingreep vereist` bij "Na een onderbreking". `docker compose start` helpt
daar niet: dat eist de wacht van de nieuwe database.

**Terug naar 16** kan zolang het oude volume er ligt, en kost alles wat sinds
de overgang is geschreven. Het is een noodgreep. Een onderbroken overzetting kan
de hulpserver `postgres16` hebben achtergelaten. `docker compose stop` slaat die
over, en twee servers op één gegevensmap beschadigen haar. Dus eerst:

```bash
docker compose --profile pg-migratie rm --stop --force postgres16
docker compose stop
docker ps --filter volume=rtg_rtg-pg
```

Ga pas verder als die laatste lijst leeg is. Zet dan de checkout op de laatste
release van vóór de overgang en start daar: `npm run live:rollback
sha256:<digest>`, of zonder de live-route
`RTG_RELEASE_COMMIT="$(git rev-parse HEAD)" docker compose up -d --build`. Die
Compose kent het nieuwe volume niet en start 16 op het oude.

Vanaf dan zijn er twee standen, en de wacht kan niet zien welke de goede is. Elke
uitrol vanuit een nieuwe checkout weigert daarom met code 79. Kies in die nieuwe
checkout zelf wat blijft:

- **De stand van 16 blijft**, en wat tussendoor op 19 is geschreven vervalt. Haal
  het nieuwe volume weg en zet opnieuw over:

  ```bash
  docker rm rtg-pg-overgang-1
  docker volume rm rtg_rtg-pgdata
  npm run live:pg-migratie
  ```

- **De stand van 19 blijft**, en wat daarna op 16 is geschreven vervalt. Bewaar
  dat eerst met `npm run live:backup`, zolang 16 nog draait. Eindigt die met
  `[backup] compleet`, haal dan het oude volume weg:

  ```bash
  docker compose stop
  docker rm rtg-postgres-1 rtg-pg-overgang-1
  docker volume rm rtg_rtg-pg
  npm run live:deploy
  ```

Een volume gaat pas weg als geen container het meer vasthoudt, ook geen
stilstaande; `docker volume rm` noemt anders welke dat nog doet. Zonder de
live-route horen op de plaats van `live:pg-migratie`, `live:backup` en
`live:deploy` de opdrachten uit "Zonder de live-route".

**Opruimen.** Haal het oude volume pas weg als er op 19 een back-up is gemaakt
én teruggezet. Tot dan is het de enige kopie van de toestand van vóór de
overgang. De stilstaande container van de wacht houdt het nog vast en gaat dus
eerst; de volgende uitrol maakt hem opnieuw aan. De site draait gewoon door.

```bash
docker rm rtg-pg-overgang-1
docker volume rm rtg_rtg-pg
```

Wat hiervan is bewezen, en wat niet. `scripts/pgmigratieproef.js` draait de
overgang in CI door de echte Compose heen, met de echte images, op een database
met het schema van de app zelf (door de servercode aangemaakt) en verzonnen
rijen. Hij doet voor:

- een draaiende installatie, een verse installatie, en een die na de overgang nog
  op 16 heeft gedraaid;
- elke weigering uit de tabel hierboven. De opdracht die een cluster uit de
  wortel van het volume haalt, is alleen met de hand beproefd;
- een verschil dat onderweg ontstaat: een rij weg, een waarde anders, een rij
  dubbel, een index, trigger, functie, standaardwaarde of voorwaarde anders. Elk
  daarvan houdt de markering tegen;
- twee pogingen tegelijk, en een poging die met SIGKILL eindigt;
- het terugzetten van een back-up van 16 op 19.

`test/release-hardening.test.js` voert het uitrolscript uit tegen opnemers en
controleert welke opdrachten het geeft en in welke volgorde.

Met de hand, op 22 december 2026, en niet in CI: een tabel van 1,1 GB gaat over in
44 seconden. En het uitrolscript draaide door de echte Compose heen op echte
databases, met stand-ins voor de app, de motor, de cache, de virusscanner en de
vrijgavescripts: een overgang die slaagt, een die wordt afgebroken (Ctrl-C, een
weggevallen terminal, `kill`), de terugkeer naar 16 en beide keuzes daarna. De
opdrachtblokken uit deze paragraaf zijn daarbij uitgevoerd, op de bouw van de
images na.

**Niet** bewezen: het uitrolscript op een echte host met een echte release, en de
duur op productievolume. De mutatieproef (`scripts/mutationproof.Dockerfile`)
draait bewust nog op 16; dat is een meetomgeving en geen productie.

### Laat de log door een PIJP lopen, niet naar een bestand

Node kiest zijn stdout-stroom op wat eraan hangt, en dat bepaalt of het loggen de
server ophoudt:

```
node server.js | logger        ->  Socket           asynchroon   (systemd, docker)
node server.js > /var/log/rtg  ->  SyncWriteStream  SYNCHROON
```

Met `LOG_LEVEL=info` — de standaard — schrijft **elk verzoek** een regel. Op een
bestand is dat dus per verzoek een synchrone schrijfactie, midden op de
event-loop, terwijl er een verzoek wordt afgehandeld.

Gemeten op 24 augustus 2026, dezelfde last, alleen de bestemming van stdout
verschilt (zie `PRESTATIES.md` voor de opstelling):

| Meter | naar een bestand | door een pijp |
|---|---:|---:|
| Event-loop p99 | 26,7 ms | **19,8 ms** |
| Event-loop max | 114,3 ms | **68,0 ms** |

Draai je onder **systemd of Docker**, dan zit je goed: die hangen er allebei een
pijp aan en je hoeft niets te doen. Alleen wie zelf `> bestand` schrijft — of dat
in een start-script heeft staan — betaalt de prijs. Twee uitwegen:

- laat de uitvoer door een pijp lopen (`| logger`, `| rotatelogs`, een
  logverzamelaar), of
- zet `LOG_LEVEL=warn`, dan verdwijnt de regel per verzoek en blijft alleen wat
  misgaat.

Techniekcontrole **LOG-01** op het backoffice-statusbord kijkt hiernaar en zegt in
welke stand je staat, dus je hoeft het niet te onthouden.

### Zet een proxy ervoor? Strip dan `token` uit zijn access log

De live-verbindingen (SSE) kunnen geen `Authorization`-header meesturen —
`EventSource` in de browser kan dat simpelweg niet — dus daar reist het
sessietoken mee als `?token=…` in de URL.

De app zelf logt dat niet: `server/log.js` schrijft `req.path`, en dat is het
pad **zonder** querystring (`test/loghygiene.test.js` bewaakt dat). Ook stuurt
de app `Referrer-Policy: strict-origin-when-cross-origin`, zodat een externe
partij hooguit onze origin ziet en nooit de volledige URL met het token erin.

Maar een reverse proxy of CDN logt standaard de **hele** URL. Doe je dat niet
uit, dan staan er geldige sessietokens in de access log van nginx/Caddy/
Cloudflare — en logs gaan naar plekken waar de kluis niet geldt. Dus:

```nginx
# nginx: log het pad, niet de querystring
log_format rtg '$remote_addr "$request_method $uri" $status $body_bytes_sent';
access_log /var/log/nginx/rtg.log rtg;
```

Bij Cloudflare: zet in de Logpush-configuratie het veld `ClientRequestURI` uit
(of gebruik `ClientRequestPath`). Draai je met `RTG_TLS=1` zonder proxy, dan
speelt dit niet.

Let op: niet elk token staat in de querystring. Een ondertekende medialink
(`/media/t/<token>`, AUTHORITY.md B4) draagt zijn token in het **pad** en is
vijftien minuten een bearer: wie hem heeft, krijgt het privébeeld. `$uri` en
`ClientRequestPath` loggen dat pad dus wel. Maskeer `/media/t/…` in het
proxylog (bijv. nginx `map $uri $rtg_uri { ~^/media/t/ /media/t/:ticket; default $uri; }`
en log `$rtg_uri`), of log dat pad niet. De app zelf schrijft het als
`/media/t/:ticket` (`kern/journaalvorm.js`, `kern/schild.js`).

### Eigen interne CA + mTLS (intern verkeer)

Naast ACME (publieke domeinen) is er een **eigen interne certificaat-autoriteit**
(`server/lib/ca.js`) voor het EIGEN verkeer: mTLS tussen de RTG-servers onderling,
de zaakdoos, de noodserver en losse instances. Een intern component vertrouwt
alleen ons CA-cert (de trust anchor) en accepteert dan elk certificaat dat wij
ondertekenden — en niets anders.

```js
const { maakCA } = require('./server/lib/ca');
const ca = maakCA({ dataDir });                       // root-CA (10 jr), gepersisteerd in <datamap>/tls/ca/
const srv = ca.geefUitServer({ names: ['zaakdoos.intern'] });   // { certPem, keyPem, chainPem, serial }
const cli = ca.geefUitClient({ cn: 'instance-2' });             // clientcert voor mTLS
```

De TLS-server zet mTLS aan met `maakServer(app, { cert, key, ca: ca.bundelPem(), requestCert: true })`:
dan vraagt hij het clientcertificaat op en verifieert het tegen onze CA. Intrekken
kan op serial (`ca.trekIn(serial)`); `ca.crlPem()` geeft de door de CA ondertekende
CRL die interne clients ophalen. De CA-sleutel en de intrekkingslijst staan onder
`<datamap>/tls/ca/` en worden NOOIT gecommit.

---

## 4. Wat er in de code al productie-klaar is

- **Observability** — gestructureerde JSON-logs (`server/log.js`), per verzoek
  een correlatie-id (`X-Request-Id`, altijd door de server gemaakt; een
  meegestuurde `X-Request-Id` staat alleen als begrensd `extern` in de logregel,
  zie `server/lib/correlatie.js`), duur en status; centrale foutafhandeling
  met stack; een eigen in-memory fout-aggregatie op het techniekbord (ERR-01 +
  de storingslijst); optionele EXTERNE alarmering erbovenop via
  `ERR_WEBHOOK_URL` (een webhook-POST naar Slack/Discord/eigen endpoint, met
  SSRF-keuring op het doel en tempering per vingerafdruk). Geen Sentry: dit huis
  heeft geen externe pakketten, dus `SENTRY_DSN` wordt door niets gelezen.
- **Fail-fast configuratie** — `server/config.js` stopt de start bij een
  onveilige productie-instelling.
- **Opslag** — zowel de gedeelde data als de **accounts** draaien op
  **PostgreSQL** (`DATABASE_URL`): transacties, row-locks en `LISTEN/NOTIFY` voor
  live cross-instance-updates, met dezelfde 3-weg-merge zodat gelijktijdige
  schrijvers elkaar niet overschrijven. Accounts krijgen globaal-unieke id's uit
  een Postgres-reeks (blokken per instance), en SQLite blijft als lokale
  synchrone cache. Een lokale snapshot dient als warme cache en fallback als
  Postgres even wegvalt. Zonder `DATABASE_URL` valt de app terug op een lokaal
  bestand (of `RTG_STORE=sqlite`).
  Zet bij een PostgreSQL-installatie geen afwijkende `RTG_STORE`: de
  productiekeuring blokkeert een combinatie waarin de ingestelde database wel
  wordt beproefd maar de runtime door een override toch lokaal draait.
  **Let op bij meerdere instances:** zet `RTG_VAULT_KEY` en `RTG_SECRET_KEY`
  (gedeeld en gelijk), anders kan de ene instance de versleutelde naam/e-mail van
  de andere niet lezen en kloppen de e-mail-login-hash en sessietokens niet.
- **Data-duurzaamheid** — lokaal wegschrijven gaat atomisch (tmp + rename) én
  duurzaam (`fsync` op bestand en map), plus dagelijkse back-ups met retentie en
  een tweede-schijf-kopie (`RTG_BACKUP_DIR`). Herstelt automatisch uit de
  nieuwste back-up als het hoofdbestand corrupt is.
- **Betaal-naad** — `server/betaal.js`: idempotente betalingen (geen
  dubbele afschrijving bij herhaling) en webhook-verificatie met handtekening.
  Zonder Stripe-key draait de demo-provider.
- **Auditspoor** — `server/opzet/auditspoor.js` schrijft elke GESLAAGDE
  schrijfhandeling weg in een hash-geketend journaal (wie, wat, wanneer, welke
  status; nooit het verzoeklijf, want een auditlog met alle lijven is zelf het
  datalek). Wie er een regel in wijzigt of uit knipt, breekt de keten, en
  `POST /api/command/apispoor` (backoffice) laat die controle draaien. Gemeten
  met `npm run auditproef`: **860 schrijfroutes laten aantoonbaar een spoor na,
  0 niet**, keten heel. Wat het NIET dekt: wie de nieuwste regels weggooit houdt
  een kloppende keten over -- daarvoor moet het kopzegel buiten deze database
  worden vastgelegd (`server/lib/keten-anker.js`, bewust nog niet in bedrijf;
  `TAKEN.md` 3.7).
- **Dubbeltik** — `server/lib/dubbeltik.js` staat vóór alle routers: een
  schrijfverzoek met een idem-sleutel (`idem` in het lijf of de kop
  `Idempotency-Key`) wordt één keer uitgevoerd; de herhaling krijgt het bewaarde
  antwoord met `herhaald: true`. Gemeten met `npm run idemproef`: van 15
  beschermde en 100 onbeschermde routes naar **842 beschermd en 3 onbeschermd**
  (die drie zijn geldroutes; die gaan bewust langs deze laag omdat ze hun eigen,
  duurzame idempotentie hebben -- zie `TAKEN.md` 3.8).
  Drie grenzen staan in de kop van dat bestand en horen erbij: hij doet niets
  zonder sleutel (twee keer hetzelfde toevoegen zonder sleutel MAG twee items
  zijn), hij leeft in het geheugen van één proces (voor geld blijft
  `server/lib/idem.js` staan, mét duurzame commit), en een ander lijf onder
  dezelfde sleutel wordt doorgelaten in plaats van geweigerd. De kast is
  begrensd op aantal (5000) én op omvang (32 MB, gemeten aan de content-length
  die de server toch al berekent): loopt hij vol, dan valt de oudste eraf, zodat
  bescherming geleidelijk aan de achterkant verdwijnt in plaats van dat het
  geheugen oploopt.
- **Security** — https-redirect + HSTS, strikte CSP (met per-antwoord nonce voor
  scripts), `nosniff`/`DENY`/referrer/permissions-headers, token-hashing,
  sessieverloop, rate-limits, AVG-rechten (inzage + verwijderen).
- **Archiefkast** - afgeronde tickets ouder dan `RTG_ARCHIEF_DAGEN`
  (standaard 92, een afgesloten kwartaal) verhuizen automatisch naar
  append-only maandbestanden in `RTG_DATA_DIR/archief`. De levende kast
  blijft daardoor klein en snel; de boekhoud-export en de backoffice-totalen
  tellen het archief gewoon mee, en er raakt nooit iets zoek (eerst duurzaam
  naar schijf, dan pas uit de levende kast).
- **Inlogpieken** - wachtwoord-hashing (scrypt) rekent asynchroon in de
  libuv-threadpool naast de server; server.js zet `UV_THREADPOOL_SIZE`
  standaard op het aantal CPU-kernen (minimaal 4). Gemeten op een
  miljoen-leden database met 100 gelijktijdige logins: de site blijft vlot
  terwijl de logins doorstromen. scrypt is puur rekenwerk, dus de
  piekcapaciteit per instance schaalt met de kernen van de machine;
  meer draden dan kernen levert niets op. Meer capaciteit = zwaardere
  machine of meer instances (vloot/trio).
- **Herkomst van het image** — de release-workflow maakt na de push een
  stuklijst (SBOM, CycloneDX 1.5) UIT het gepubliceerde image en bindt die met
  een Ed25519-handtekening aan het image-digest, het releasebewijs en de commit
  (`scripts/imageherkomst.js`). Waarom dat nodig was naast `release-bewijs.json`:
  dat bewijs hasht de BRON van dit huis, maar een image is meer dan deze
  repository -- uit `node:22-slim` komen ruim honderd deb-pakketten mee die wij
  niet schrijven. Op "zit die kwetsbaarheid in wat jullie draaien?" gaf een
  bronhash geen antwoord. Controleren op de machine:
  `npm run imageherkomst:controle -- --draait=<digest van wat er draait>`; zonder
  dat laatste toets je alleen de handtekening en niet wat er staat te draaien.
  **Twee eerlijke grenzen.** (1) Dit is geen Sigstore: geen transparantielogboek,
  geen keyless-OIDC, geen derde die meekijkt -- wie sigstore-verificatie eist
  krijgt dat hier niet (`TAKEN.md` 3.6). (2) Zolang de drie publieke ankers uit
  `deploy/TRUST.md` niet bestaan, bouwt de imageworkflow niets: hij weigert bij
  de eerste sleutelcontrole, voor de bouw. Een waarschuwingsuitweg is er niet meer.
- **Graceful shutdown** — `SIGTERM`/`SIGINT` schrijven data weg en sluiten netjes.
- **Failover** — drie-server-cluster met poortwachter (`server/trio.js`).
- **Toegankelijkheid** — alle vlaggenschip-schermen axe-schoon (CI bewaakt dit).

## 5. Schalen naar miljoenen

Eerlijk over de plafonds en hoe je eroverheen komt. De kern van het advies:
**één proces schaal je verticaal tot een grens; daarna schaal je horizontaal
achter de poortwachter, met Postgres en Redis overal aan.**

### Bekende plafonds van één proces
- **Doorvoer** — een enkel Node-proces haalt in de praktijk ~1.400–1.700
  req/s voor de gewone JSON-endpoints (afhankelijk van de machine). Dat is
  ruim voor een enkele zaak of stad, maar niet voor miljoenen gelijktijdige
  gebruikers op één proces.
- **Geheugen-snapshot** — de lokale-bestand-modus houdt de levende data in
  het geheugen. Dat plafond is bewust gemitigeerd: afgeronde tickets verhuizen
  naar het **archief** (append-only maandbestanden, zie §4) en de bulk-zaken
  staan in het **Postgres-grootboek**, zodat de levende kast klein blijft en de
  totalen tóch eerlijk over alles tellen. Voor echte schaal is de
  lokale-bestand-modus echter niet bedoeld: zet `DATABASE_URL`.
- **Rekenpieken (login)** — scrypt is puur rekenwerk; de piekcapaciteit per
  instance schaalt met de CPU-kernen (zie §4). Meer capaciteit = meer/zwaardere
  instances.

### Horizontaal uitschalen (de route naar miljoenen)
1. **Postgres overal aan.** Zet `DATABASE_URL`; gedeelde data én accounts
   draaien dan op PostgreSQL met transacties, row-locks, `LISTEN/NOTIFY` en de
   3-weg-merge tegen gelijktijdige schrijvers. Zonder dit heeft elke instance
   zijn eigen snapshot en lopen de instances uit elkaar.
2. **Redis-bus en PIN-frauderem overal aan.** Zet `REDIS_URL` en
   `RTG_PIN_ENTERPRISE=1`. Realtime-events (SSE) gaan dan over Redis pub/sub,
   zodat een gebruiker op instance A een event ziet dat op instance B is
   veroorzaakt. De RTG-PIN-opzoekdeur telt per account, netwerkbron en globale
   missers atomisch over hetzelfde cluster. Ook het eenmalige bewijs tussen
   "bekijken" en "verbinden" wordt clusterbreed geclaimd, zodat load balancing
   geen bevestiging breekt en een replay niet via een tweede instance kan
   winnen. Uitval van geconfigureerde Redis laat nieuwe PIN-opzoekingen
   fail-closed stoppen zonder login of bestaande relaties stil te leggen.
3. **Deel de gedeelde geheimen.** Bij meerdere instances moeten
   `RTG_VAULT_KEY`, `RTG_SECRET_KEY` (en `RTG_ENC_KEY`) op alle instances
   gelijk zijn, anders kan de ene instance de versleutelde naam/e-mail van de
   andere niet lezen en kloppen e-mail-login-hash en sessietokens niet (zie §4).
   **Ook de mediastore moet gedeeld zijn:** zet `RTG_MEDIA_BACKEND=s3` met
   `RTG_MEDIA_S3_*` (AWS S3, Cloudflare R2, MinIO, Backblaze). Salon-foto's en
   snaps staan dan als losse, versleutelde objecten in gedeelde objectopslag i.p.v.
   base64 in de database of op de lokale schijf van één instance; een lokale
   warme cache houdt veelgevraagde foto's snel. Alleen `/media/:naam` mag achter
   een gedeelde cache, en die levert uitsluitend beeld van een verklaarde openbare
   plek (`public, max-age=3600`, niet meer `immutable`). Privébeeld komt via
   `/media/t/<token>` met `private, no-store`: laat een CDN dat pad NOOIT cachen
   en nooit met het volledige pad loggen (zie hierboven, en
   `server/media/toegang.js`). De S3-bucket zelf blijft privé. Zonder S3 op meerdere instances ziet
   alleen de instance die de foto ontving hem — de config-check waarschuwt hiervoor.
4. **Zet er meer instances achter een load balancer, en laat een gebruiker aan
   één instance kleven.** De app is stateless tussen requests (de sessie staat in
   de gedeelde opslag en de Redis-bus houdt alle instances in de pas), dus je
   kunt naar believen instances bijzetten. TLS-termination vóór de app (reverse
   proxy met `trust proxy`) **of** native in de app (`RTG_TLS=1`, zie §3).

   **Hier stond dat sticky sessions niet nodig zijn. Dat is nagemeten en het
   klopt niet.** De sessie loopt inderdaad over de bus — die is meteen geldig op
   elke instance, 0 ms — maar de DATA loopt over de kruisprocespoll. Een lid dat
   een notitie opslaat op instance A en zijn lijst opvraagt bij instance B, ziet
   zijn eigen notitie niet staan: mediaan 733 ms op SQLite, 139–141 ms op
   Postgres, en in beide gevallen 0 van de 10 meteen zichtbaar. De meting staat
   in `docs/meerkernig.md`. Een bug die willekeurig lijkt en niet te reproduceren
   is, want of je hem ziet hangt af van welke instance je verzoek ving.

   Kleef dus op de sessie. Bij een externe load balancer: op de
   `Authorization`-kop of een cookie, met consistent hashing en niet met
   round-robin. Draait u het trio, dan zit het er al in — zie punt 5.
5. **Kies de procesindeling die past.**
   - **Vloot-modus** (`npm run vloot`, §2): één machine, per domein een proces,
     foutisolatie + herstart per groep. Goede eerste stap.
   - **Trio/failover** (`server/trio.js`, §4): drie servers met poortwachter en
     automatische overname voor beschikbaarheid. Standaard neemt één van de drie
     verkeer aan; met `RTG_SPREIDING=1` (plus `REDIS_URL`, anders weigert hij mét
     de reden) nemen ze alle drie verkeer aan en stuurt de poortwachter een lid
     steeds naar hetzelfde proces — kleefroutering op het token, met
     rendezvous-hashing zodat bij een uitval alleen de leden van díé server
     verhuizen. De backup, de zelfzorgautomaat en het roerwerk van de RTG-AI
     blijven bij één server (`db.leider`, zichtbaar in `/api/health`).

     **Zet er dan ook `RTG_POORTWACHTERS=N` bij.** De poortwachter is zelf één
     Node-proces en was gemeten het plafond: 90% van één kern terwijl de servers
     op de helft stonden. Met N voordeurprocessen op dezelfde poort
     (`SO_REUSEPORT`) ging de doorvoer 29% omhoog en de p50 28% omlaag. Zonder
     deze schakelaar levert spreiding vrijwel niets op — 1,4% gemeten. Werkt niet
     samen met `RTG_LOKAAL_TLS`; zet TLS er dan vóór.
   - **Kubernetes/containers**: het Docker-image (§1) draait ongewijzigd;
     schaal per domein-deployment met de Redis-bus en Postgres als gedeelde laag.

### Wat hierna nog rest (bewuste keuzes, geen code-blokkade)
- **Load-tests op productievolume** en het afstemmen van Postgres pool-/
  connectielimieten en een read-replica-/backup-strategie voor Postgres zelf
  (zie ook §7).
- **Lijst-virtualisatie in de backoffice.** De API's zijn al gepagineerd en
  geven eerlijke totalen los van de paginagrootte, dus de server schaalt. Voor
  extreem lange lijsten in het kantoorscherm is client-side virtualisatie
  (alleen de zichtbare rijen in de DOM) nog een open, puur front-end
  verbetering; functioneel is er geen blokkade.
- **CDN voor statische assets.** De build hasht bestandsnamen en de
  service-worker cachet ze al; een CDN vóór de app haalt die last verder weg.

---

## 6. Go-live checklist

De eerste twee stappen zijn geautomatiseerd:

```bash
npm run sleutels -- --schrijf --stil # schrijft .env.productie; --stil houdt de geheimen uit de terminal
npm run golive     # keurt de omgeving: exitcode 0 = klaar om live te gaan
```

De keuring beoordeelt de configuratie op productieniveau, probeert PostgreSQL
echt te bereiken, prikt een geconfigureerde Rust-sidecar aan en voert de native
Magnaat-capabilityscan uit. De testsuite bevat bovendien
een generale repetitie (`test/golive.test.js`) die de server echt in
productiestand start en bewijst: onveilige start geweigerd, demo dicht, geen
dev-lekken, registratie/eigenaar/backoffice werken.

**De enige productieroute:**

1. Volg `LIVEGANG.md`: bereid host, geheimen, externe backup en echte providers
   voor; vul het compliancebestand met `npm run papierwerk -- --live` en lees
   het na invullen met `npm run papierwerk -- --live --lees` terug; rond code
   en gegenereerde registers af en commit een schone bron.
2. Laat op die exacte commit eerst de vier prereleasepoorten uit `LIVEGANG.md`
   groen eindigen: handmatige volledige CI met `verwachte_commit`, de Node
   26/4k/17g-Beproeving, Desktop 1440/390 en CodeQL met een nul-resultaten-SARIF-
   verdict op exact dezelfde commit. Start pas daarna
   `Release-imagekandidaat`. Die workflow weigert zelf iedere ontbrekende,
   oudere, rode of anders gecommitte prerelease-uitspraak voordat hij bouwt of
   publiceert, en bindt het resulterende dossier met BUILD aan de herkomst.
   Download het artefact `herkomst` ongewijzigd naar `.release/` en vul de twee
   unieke kandidaat-tags in `deploy/live.env` in.
3. Verzamel de echte onafhankelijke bewijsbestanden, vul het commitgebonden
   externe dossier en laat de vaste releasebeoordelaar het ondertekenen.
4. Draai `npm run live:check`, `npm run live:golive` en daarna
   `npm run productie:status`. Stop tenzij de laatste opdracht exact
   `PRODUCTION_STATUS=READY` en nul blokkades meldt.
5. Laat een afzonderlijke release-authority `npm run promotie:teken` uitvoeren
   met de bij deze commit horende bevestiging en besluitreferentie. Controleer
   met `npm run promotie:controle`.
6. Pas nu mag `npm run live:deploy` draaien (op een installatie die nog
   gegevens van PostgreSQL 16 heeft: `npm run live:pg-migratie`, zie "Van
   PostgreSQL 16 naar 19"). Deze opdracht bouwt niets, gebruikt
   alleen de bewezen digestrefs en zet bij mislukte readiness de volledige
   vorige immutable app- en backupset terug. Readiness accepteert geen
   self-signed certificaat: ook bij de lokale loopbackproef blijven APP_URL,
   SNI, hostnamecontrole en de publieke trustketen leidend. `npm run live:probe`
   meet daarna via echte DNS de certificaatketen/SAN/looptijd, HSTS en de
   padbehoudende HTTP→HTTPS-redirect en bewaart
   `.release/publieke-tls-bewijs.json`; vervolgens lopen veiligheidsrand en SLO.

- [ ] `npm run live:golive` geeft exitcode 0 in de productiecontainer. Op een
      verse host mag de eerste ronde uitsluitend op `RTG_OWNER_BOOTSTRAP`
      blokkeren; draai dan `npm run live:owner` en herhaal `live:golive`
- [ ] `npm run papierwerk -- --live --lees` heeft alle 18 echte antwoorden in
      exact `.rtg-compliance/papieren.json` vastgelegd; onbekende feiten zijn
      niet ingevuld om de poort kunstmatig groen te maken
- [ ] `RTG_OWNER_EMAIL` is het echte adres van de eigenaar, en er hoort al een
      RTG-account bij. De eerste eigenaar is vóór de publieke wissel uit exact
      het begrensd gekeurde kandidaatimage aangemaakt én door een tweede proces
      uit PostgreSQL teruggelezen. `RTG_OWNER_BOOTSTRAP` is daarna volledig uit
      de productieomgeving verwijderd. Overdragen kan later op de technische
      pagina onder "Eigenaarschap"
- [ ] Ook na de eerste installatie heeft deze release een vers
      `rtg-owner-readback-bewijs-v2`: `live:golive` heeft de effectieve eigenaar
      opnieuw met alleen `SELECT` uit de echte productie-PostgreSQL gelezen en
      het bewijs aan current DB snapshot, nonce, commit en immutable image
      gebonden. `ownerproof` heeft geen productie- of releasevolume;
      `keurgolive` ontvangt alleen het gehashte bewijs. Na vier uur of na
      restore/drift moet de ronde opnieuw
- [ ] `.env` ingevuld; `NODE_ENV=production`; `RTG_ENC_KEY` gezet
- [ ] Versleuteling in rust bewezen op de echte machine: `node --test test/rust.test.js` is groen. Die test zet gegevens via de gewone endpoints in een server en zoekt daarna de hele datamap byte voor byte af; hij vertrouwt niet op de belofte
- [ ] De sleutels (`RTG_ENC_KEY`, `RTG_VAULT_KEY`, `RTG_SECRET_KEY`) staan als omgevingsvariabele, **niet** in de datamap. Zonder deze regel schrijft de server ze als bestand naast de data, en dan opent een gestolen schijf zichzelf
- [ ] Weet dat de outbox met een sleutel versleuteld is: mislukte verzendingen teruglezen gaat met `npm run outbox` (met dezelfde `RTG_ENC_KEY`)
- [ ] `DATABASE_URL` gezet, PostgreSQL draait; back-up/restore van de database één keer geoefend
- [ ] TLS geregeld: in de lokale-eerst live-route native in de app (`RTG_TLS=1`, `RTG_ACME=1`, nooit `RTG_ACME_STAGING=1`) met poort 80 + 443 bereikbaar; `npm run live:probe` is op een onafhankelijke machine groen en het rode/groene TLS-bewijs is bij de releasecommit bewaard; een reverse proxy is alleen een bewuste alternatieve architectuur
- [ ] Redis draait; `REDIS_URL` en `RTG_PIN_ENTERPRISE=1` zijn gezet, en een
      startproef zonder Redis is aantoonbaar geblokkeerd
- [ ] `ERR_WEBHOOK_URL` gezet, en de **zelfproef** op het techniekbord komt
      echt aan (`POST /api/techniek/alarm/proef`, alleen de eigenaar). Dit
      vinkje was niet af te vinken zolang het naar `SENTRY_DSN` wees: die
      variabele wordt door niets gelezen, dus er kwam nooit een testfout
      binnen. Vink dit pas af als de proef `ok: true` teruggeeft.
- [ ] SMTP getest (herstel-link komt echt aan)
- [ ] B2B2C-geld: `RTG_BETALEN_UIT` staat niet aan; een echte inkomende provider
      én echte uitbetaalprovider zijn geconfigureerd. Ondertekend bewijs dekt
      authorization/capture, dubbele en verkeerd geordende webhooks, timeout en
      retry, volledige en gedeeltelijke refund, payout, settlement,
      reconciliatie en herstel na een lokale opslagfout. Een providerkey of
      clientcallback alleen telt nooit als geldwaarheid
- [ ] Beschermde Foundation-/minderjarigenroutes blijven voor de eerste
      volwassen release server-side gesloten: de runtimevlag ontbreekt en het
      ondertekende dossier vermeldt `vrijgave: GESLOTEN` met leeftijdscontrole
      en moderatie `NIET_VRIJGEGEVEN`. Alleen een aparte latere release mag alle
      drie naar OPEN/PASS brengen
- [ ] Back-up-volume gemount; herstel-uit-back-up één keer geoefend
- [ ] `npm run check` en `npm test` groen in CI; image bouwt
- [ ] De volledige Node-suite, volledige schermsuite en verplichte
      PostgreSQL/Redis-suite zijn zonder fail, skip of todo groen op exact de
      releasecommit; de CI-herkomst bindt deze bewijzen aan beide image-digests
- [ ] `npm run release:gate:productie` is groen; het CI-imagebewijs, SBOM en de
      Ed25519-herkomst zijn ongewijzigd en volledig verifieerbaar
- [ ] `npm run productie:status` meldt exact `PRODUCTION_STATUS=READY` met nul
      blokkades; daarna is een afzonderlijk getekend promotiebesluit gemaakt en
      `npm run promotie:controle` is groen
- [ ] Op het techniekbord is **Controleer alle code nu** groen en staat het releasebewijs als **extern verankerd**. `npm run deploy:productie` leest de bewijs-SHA uit het gebouwde image, geeft hem als runtime-pin terug en bewaart hem in de uitrolbon. Zie `docs/incidentcontrole.md`
- [ ] Een rollback is op de echte host geoefend met een uitrolbon; volumes zijn daarbij niet teruggezet
- [ ] Logs komen ergens terecht (Loki/CloudWatch/Datadog)
- [ ] GitHub repository variables `RTG_LIVE_URL` én `RTG_LIVE_COMMIT` gezet; de publieke sonde prikt elke vijf minuten van buitenaf door DNS en TLS heen en bindt het bewijs aan de werkelijk uitgerolde commit
- [ ] `OFFICE_CODE` en `OFFICE_TOTP_SECRET` NIET gezet: sinds 4 oktober 2026 geen eis meer (besluit van de eigenaar). In productie opent de gedeelde code niets (B10, `kern/kantoor/productiedeur.js`) en gebruikt het koppelen van een uitnodiging de TOTP niet (B24, `kern/eenaccount/koppelen.js`); het kantoor gaat open op naam, met een passkey. Staan ze toch gezet, dan negeert de server ze en zegt hij dat in een regel van het opstartlog; `npm run golive` waarschuwt
- [ ] Inlog-auditlog gecontroleerd na de eerste inlog (RTG HQ, kaart "Inlogactiviteit")
- [ ] Rate-limiter bevestigd: in productie geeft de API boven 300 verzoeken/minuut/IP een 429 (test/livegang.test.js bewijst dit)
- [ ] Schone start bevestigd: elke echte omgeving heeft `RTG_MAGNAAT_TEST` uit en bevat geen voorbeeldzaken, testpersoneel of voorbeeldposts; ook een database die eerder als testomgeving begon wordt bij de start opgeschoond (test/livegang.test.js)
- [ ] Schild getest: de applicatie-WAF blokkeert sondes (wp-admin, .env, pad-klimmen) en de DDoS-rem zet een stormend IP 15 minuten op de banlijst; meldingen komen op het beveiligingsbord binnen (test/schild.test.js)
- [ ] Rand-DDoS geregeld via een aantoonbaar passende EU/self-hosted of bewust
      geaccepteerde randdienst, zodat volumetrische golven de server niet
      bereiken; Cloudflare is een mogelijke externe afhankelijkheid, nooit een
      verplichte of impliciet soevereine keuze. De app-WAF en -rem zijn de
      tweede linie
- [ ] TURN draait: coturn met publiek vertrouwd TLS, uitsluitend een volledige
      `turns:`-URL met expliciete poort, `use-auth-secret` en
      `static-auth-secret` gelijk aan een sterk willekeurig `TURN_SECRET`;
      `/api/ice` geeft kortlevende inloggegevens en geen lege URL-items terug en
      een echte tweennetwerkproef bewijst voice én video vanaf 4G en een streng
      firewallnetwerk. Het getekende releasebewijs eist verschillende
      netwerk-AS'en, relay-only en echte bytes in beide richtingen. Alleen een
      bereikbare ICE-route is geen bewijs. Zonder deze keten blokkeert publieke productie

---

## 7. Wat code NIET oplost, en vóór een echte lancering moet (eerlijk)

Dit is het deel dat je niet in dit repo kunt afvinken:

1. **Externe security-audit / pentest.** De basis is verstandig, maar niet door
   een derde geverifieerd. Doe dit vóór je echt geld en persoonsgegevens raakt.
2. **Echte betaalcertificering.** De naad staat klaar, maar PCI-scope,
   terugboekingen, refunds, boekhouding en reconciliatie zijn nog werk.
3. **Database onder last.** De gedeelde data én de accounts draaien nu op
   PostgreSQL (transacties, row-locks, LISTEN/NOTIFY, item-merge bij gelijktijdige
   schrijvers, globaal-unieke id's), met tests voor correctheid en multi-writer.
   Wat nog rest: load-tests op productievolume, afstemmen van pool/connlimits, en
   een read-replica-/backup-strategie voor Postgres zelf.
4. **Kinderen en moderatie (het zwaarst).** Foundation blijft in de beperkte
   volwassen release gesloten. Openstelling voor minderjarigen vereist vooraf
   echte moderatie (mensen + tooling, niet alleen block/report),
   leeftijdsverificatie, een DPIA, meldroutes en toezicht. Dit is een
   voorwaarde voor het openen van Foundation, niet voor een release waarin de
   productpolicy Foundation aantoonbaar dicht houdt.
5. **Juridisch.** Voorwaarden, verwerkersovereenkomsten, cookie-/privacybeleid
   en aansprakelijkheid moeten door een jurist zijn getoetst voor de doelgroepen
   en landen waarin je draait.
6. **Breder testen.** De testsuite dekt de kritieke paden (veiligheid, realtime,
   betaal-naad, config, opslag). UI-flows en edge-cases verdienen meer dekking.

Kort: **de bron kan pas releaseklaar worden genoemd wanneer de commitgebonden
poorten groen zijn. Het product kan pas starten wanneer daarnaast alle gekozen
host-, provider-, juridische en operationele voorwaarden aantoonbaar zijn
gesloten. Ontbrekend bewijs blijft `UNKNOWN`.**

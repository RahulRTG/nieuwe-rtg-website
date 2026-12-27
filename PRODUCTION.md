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
`npm run deploy:productie` eist daarnaast een afzonderlijk getekende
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
| `RTG_ENC_KEY` | Versleuteling-at-rest. 64 hex-tekens (`openssl rand -hex 32`). **Zonder dit weigert iedere productiestart, en korter dan 32 tekens ook; er is geen plaintext-override.** Vervangen kan alleen met de oude sleutel in `RTG_ENC_RING`, en overzetten gaat met `npm run opslagsleutel`: zie `DATALEK.md`, stap 1 |
| `RTG_VAULT_KEY` | De sleutel van de identiteitskluis (echte naam, e-mail, telefoon). 64 hex-tekens. **Zonder dit weigert de start.** Staat hij niet in de omgeving, dan maakt de server hem als bestand `vault.key` in de datamap — naast `rtg.db`. Wie die map steelt heeft dan de data én de sleutel, en zijn de codenamen weer namen. Hoort uit een secrets manager te komen. **Vervang deze waarde nooit**: inloggen op e-mail en telefoon hangt eraan. Een nieuwe sleutel komt ernaast met `npm run kluisbeheer -- --roteer` |
| `RTG_SECRET_KEY` | Ondertekent de sessietokens. 64 hex-tekens. **Zonder dit weigert de start**, om dezelfde reden: anders komt `secret.key` naast de database te liggen, en kan wie hem heeft zelf geldige sessies maken. Na een andere sleutel moet `npm run sessiesleutel -- --afronden` draaien, anders staan nieuwe aanvragen dicht en lopen kantoorsessies door: zie `DATALEK.md`, stap 1 |
| `OFFICE_CODE` | **Niet meer nodig** (4 oktober 2026): in productie opent de gedeelde kantoorcode niets (B10) en koppelen vraagt een eigen passkey (B24). Gezet = genegeerd, met een regel in het opstartlog |
| `DATABASE_URL` | PostgreSQL voor gedeelde, multi-instance data. De app kan lokaal op SQLite proefdraaien, maar **go-live weigert zonder PostgreSQL**. Op een andere machine hoort `sslmode=verify-full&sslrootcert=/pad/ca.pem` erbij; `&tlsbeleid=hybride` weigert elke verbinding zonder hybride sleuteluitwisseling. Zonder die laatste kiest de driver hybride als de server het kan en meldt hij een klassieke lijn in het log (de meegeleverde `postgres:16` kan het niet; hij staat op het interne netwerk). De driver logt in productie alleen in met SCRAM-SHA-256 en laat zich niet naar md5 of klare tekst sturen; een rol met een md5-wachtwoord krijgt eerst een nieuw wachtwoord (`password_encryption=scram-sha-256`), of staat met `&require_auth=md5` in de URL en in het opstartlog |
| `APP_URL` | Vast publiek HTTPS-adres voor herstel-, uitnodigings- en bevestigingslinks. **Zonder dit weigert productie; de Host-kop is nooit een veilige bron.** |
| `REDIS_URL` | Gedeelde realtime-bus, intrekking en atomische RTG-PIN-antifraudegrenzen. **Go-live weigert zonder Redis.** Op een andere machine hoort `rediss://` met een wachtwoord; productie start anders niet |
| `ERR_WEBHOOK_URL` | Beproefde externe alarmering voor fouten, SLO, journaalketen en canary. **Publieke productie weigert zonder deze uitgang.** |
| `RTG_PIN_ENTERPRISE=1` | Laat productie fail-closed weigeren wanneer `REDIS_URL` ontbreekt; aanbevolen voor iedere publieke livegang |
| `RTG_TLS=1` | De app termineert **zelf** TLS/HTTPS op Node's tls-stack (HTTP/2 + HTTP/1.1-terugval via ALPN, TLS 1.3 als vloer, een hybride sleuteluitwisseling voor elke client die dat kan) — een aparte reverse proxy voor TLS is dan niet meer nodig. Zonder cert maakt ze een self-signed voor local |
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

**Welke sleutels er worden uitgewisseld.** Het beleid staat op één plek
(`server/lib/tls-beleid.js`, instellingen in `.env.example`). Standaard is TLS 1.3
de vloer en krijgt elke client die het kan de hybride groep X25519MLKEM768: wie
dat verkeer nu opneemt, moet later zowel de kromme als ML-KEM breken om het te
lezen. In productie start de server niet op een Node die die groep niet kent,
tenzij iemand bewust `RTG_TLS_BELEID=klassiek` heeft gezet.

Twee grenzen, en die staan hier omdat het beleid ze niet kan oplossen:

- **Het geldt alleen waar de app zelf TLS spreekt.** Handelt een tunnel, een CDN of
  een eigen proxy de TLS af, dan bepaalt die wat een bezoeker krijgt en zegt
  `RTG_TLS_BELEID` niets. Dan is alleen de publieke proef een antwoord:
  `node scripts/publieke-tls-proef.js https://jouwdomein`.
- **Het certificaat blijft klassiek.** Het bewijs dat een bezoeker met deze server
  praat, is een gewone WebPKI-handtekening. Die houdt vandaag een vervalser tegen,
  niet een toekomstige aanvaller met een kwantumcomputer. Voor opgenomen verkeer
  maakt dat niet uit; daar beslist de sleuteluitwisseling.

De proef doet daarom twee handdrukken: een gewone, en een die alleen hybride
groepen aanbiedt. Lukt de tweede niet, dan zakt hij op `RTG_TLS_KWANTUM`. Kan de
Node waarop hij draait het zelf niet, dan op `RTG_TLS_KWANTUM_ONMEETBAAR`: werk
dan die Node bij (OpenSSL 3.5 of nieuwer), want over de rand is er dan niets
gezegd. `live:deploy` draait hem na de wissel met de Node van de host, en
`live:check` kijkt vooraf of die het kan.

Techniekcontrole **TLS-01** op het backoffice-statusbord laat zien wat er is
ingesteld: het beleid, de vloer en of deze Node de groep kent. Een versoepeling
blijft daar staan, ook als het opstartlog al weg is. Staat TLS voor de app, dan zegt
hij dat hij de voordeur niet kent; dat is dus geen meting van de rand.

### Backup en herstel (oefen dit, geloof het niet)

De server maakt elke drie kwartier een backup in `<datamap>/backups/<datum>/`, en met
`RTG_BACKUP_DIR` ook een kopie op een tweede schijf (zie de waarschuwing
hieronder). Er is een map per dag. De eerste ronde van een dag kopieert alles, de rondes
daarna alleen wat er aan uploads en media veranderde. De vorige versie van de dag blijft
twee uur opzij staan (`.weg-…`), zodat de back-upcontainer rustig kan inpakken. Meegekopieerd worden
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
eentje waardeloos is. Bewaar `RTG_ENC_KEY`, `RTG_VAULT_KEY` (met de kluisring
`vault.ring`, als er ooit geroteerd is) en `RTG_SECRET_KEY` in een
secrets manager, met een tweede kopie ergens waar je erbij kunt als die
secrets manager onbereikbaar is. Zonder die sleutels krijg je na een herstel
wel alle accounts terug, maar geen enkele naam: die blijven versleuteld. In de
Docker-livegang maakt `npm run live:sleutelset` een verzegelde kopie van alles
wat een nieuwe server nodig heeft; die hoort nooit bij de back-ups te liggen.
**Bewaar ook elke vervangen sleutel, offline.** Een back-up houdt de sleutel van
zijn dag. Een back-up van voor een wissel zet je terug met de oude opslagsleutel
in `RTG_ENC_RING`.

**`RTG_BACKUP_DIR` is geen kopie voor buiten de deur.** De dagmap gaat er bestand
voor bestand heen, zonder envelop eromheen. Wat door de kluis gaat blijft
versleuteld; de rest is leesbaar voor wie de schijf heeft, zoals codenamen,
gebruikersnamen en wachtwoordhashes (README, "Wat leesbaar op schijf blijft"). RTG
ruimt die kopieën ook nooit op. Gebruik hem dus alleen op een schijf die zelf
versleuteld is (FileVault, LUKS) en ruim zelf op. De productiestart zegt dit ook in
het log. Voor een kopie buiten de deur is er de back-upcontainer hieronder, met de
hybride envelop om de hele set. De native route (`deploy/NATIVE.md`) draait die
container niet en heeft dus nog geen verzegelde kopie buiten de deur.

In Docker draait daarnaast een onafhankelijke `backup`-container. Die maakt:

- een PostgreSQL-dump in custom format en laat `pg_restore --list` hem direct
  valideren;
- een archief van de laatst atomisch afgeronde app-/mediaback-up;
- een kopie van het grootboek van de geldmotor;
- SHA-256-controlesommen over alle artefacten;
- elke drie uur een nieuwe set, 30 dagen bewaard: van de laatste twee dagen alle sets,
  van elke dag daarvoor de laatste die heel en volledig is.

In de publieke livegang is elke set daarnaast hybride versleuteld en ondertekend
(klassiek én post-quantum), controleert elke ronde de kopie op de andere locatie,
en weigert het herstel alles wat niet onder de vertrouwenskaart van de eigenaar
valt. Een mislukte of te oude back-up kleurt BAK-02 op het techniekbord rood en
gaat langs het alarm van RTG Command. De sleutels, de sleutelhouders en de kit
waarmee een vreemde beheerder zonder RTG kan herstellen, staan in
`deploy/HERSTELKIT.md`.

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
export RTG_ENC_KEY=...  RTG_VAULT_KEY=...  RTG_SECRET_KEY=...   # uit de secrets manager
# Back-up van voor een sleutelwissel: ook RTG_ENC_RING en RTG_VAULT_RING.
# Configureer RTG_DATA_DIR=<lege-herstelmap> in de gestopte service.
systemctl start rtg
```

Controleer daarna dat een bestaand lid kan inloggen én dat zijn echte naam
zichtbaar is -- dat tweede bewijst dat de kluis het weer doet.

**De kopie van vóór een upgrade.** De upgradeknop in het kantoor (de zelfzorg)
zet eerst de hele kast weg als `<datamap>/backups/pre-upgrade-v<schema>-<tijd>.json`,
met `RTG_ENC_KEY` verzegeld zoals `db.json`. Hij verdwijnt samen met de
dagback-ups van die dag. Lezen gaat met
`npm run archief --silent -- <pad van de kopie> > kast.json`; dat bestand is
leesbaar, dus ruim het daarna op. Terugzetten: volg de stappen hierboven met de
dagback-up van die dag, haal `store.db` weer uit de herstelmap en zet de kopie
daar neer als `db.json`. Draai dan met dezelfde sleutels en
`RTG_DATA_DIR=<lege-herstelmap>` eerst `npm run store:uit-json`, en start de app
met `RTG_STORE=sqlite`. Zonder dat commando weigert de start: een datamap zonder
`store.db` kan ook een verloren opslag zijn. Met PostgreSQL is de database de
waarheid en is de kopie er alleen om in te kijken.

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
meting. Afgesproken is hooguit vier uur. In de Docker-livegang loopt de back-up elke
drie uur (`RTG_BACKUP_INTERVAL=10800`) en neemt hij een kopie van de app mee die hooguit
drie kwartier oud is. `RTG_BACKUP_RPO_SECONDS` is de grens waarboven het alarm gaat; leeg
is dat het interval plus een uur. Wil je onder de vier uur, dan is er Postgres met
point-in-time recovery nodig.

Staat in een bestaande `deploy/live.env` nog `RTG_BACKUP_INTERVAL=86400`, zet daar dan
10800. Een uitrol verandert die regel niet; BAK-02 meldt het zolang hij er staat. Reken op
de tweede locatie op acht sets per dag: daar ruimt RTG niets op, dus kies bij die opslag
zelf hoe lang ze blijven.

Voor die livegang is er ook een eigen stopwatch. `npm run live:herstelproef` zet een
echte set met de echte sleutelhouders terug in een losse database en noteert de duur in
`.release/herstelproeven.txt`; BAK-02 waarschuwt als de laatste proef te oud is.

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

De TLS-server zet mTLS aan met `maakServer(app, { cert, key, ca: ca.bundelPem(), crl: ca.crlPem(), requestCert: true })`:
dan vraagt hij het clientcertificaat op en verifieert het tegen onze CA. Intrekken
kan op serial (`ca.trekIn(serial)`); `ca.crlPem()` geeft de door de CA ondertekende
CRL. De server leest haar bij de start; na een intrekking begint hij pas met de
nieuwe lijst als hij opnieuw wordt opgezet. Een herladen certificaat houdt anker,
lijst en TLS-beleid (`server/lib/tls.js`). De CA-sleutel en de intrekkingslijst staan onder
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
  een kopie op een tweede, zelf versleutelde schijf (`RTG_BACKUP_DIR`, zonder
  envelop en zonder retentie; zie §3). Herstelt automatisch uit de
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
  een handtekening van de bouwrol aan het image-digest, het releasebewijs en de
  commit (`scripts/imageherkomst.js`). Dat is Ed25519, en Ed25519 én ML-DSA-87
  zodra die rol een tweede anker heeft (`deploy/TRUST.md`). Waarom dat nodig was
  naast `release-bewijs.json`:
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
   Dat geldt ook voor `RTG_ENC_RING`, `RTG_VAULT_RING` en `RTG_BEARER_RING`.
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
6. Pas nu mag `npm run live:deploy` draaien. Deze opdracht bouwt niets, gebruikt
   alleen de bewezen digestrefs en zet bij mislukte readiness de volledige
   vorige immutable app- en backupset terug. Readiness accepteert geen
   self-signed certificaat: ook bij de lokale loopbackproef blijven APP_URL,
   SNI, hostnamecontrole en de publieke trustketen leidend. `npm run live:probe`
   meet daarna via echte DNS de certificaatketen/SAN/looptijd, TLS 1.3 met een
   hybride sleuteluitwisseling, HSTS en de padbehoudende HTTP→HTTPS-redirect en
   bewaart `.release/publieke-tls-bewijs.json`; vervolgens lopen veiligheidsrand
   en SLO.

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
- [ ] Versleuteling in rust bewezen op de echte machine: `node --test test/rust.test.js test/rust-naast.test.js` is groen. Die tests zetten gegevens via de gewone endpoints in een server en zoeken daarna de hele datamap byte voor byte af; ze vertrouwen niet op de belofte. Wat met opzet leesbaar blijft staat in README, "Wat leesbaar op schijf blijft"; versleutel daarom ook de schijf zelf
- [ ] De sleutels (`RTG_ENC_KEY`, `RTG_VAULT_KEY`, `RTG_SECRET_KEY`) staan als omgevingsvariabele, **niet** in de datamap. Zonder deze regel schrijft de server ze als bestand naast de data, en dan opent een gestolen schijf zichzelf
- [ ] Weet dat de outbox met een sleutel versleuteld is: mislukte verzendingen teruglezen gaat met `npm run outbox` (met dezelfde `RTG_ENC_KEY`)
- [ ] Weet dat het archief van afgeronde tickets met een sleutel per regel verzegeld is: teruglezen gaat met `npm run archief` (met dezelfde `RTG_ENC_KEY`). Wat er nog van vóór de sleutel leesbaar lag, wordt bij de eerste dagback-up omgezet; wat niet opengaat staat in het log en in de boekhoud-export
- [ ] `npm run kluisbeheer` meldt dat de kluis rond is. Staat er nog iets open (een installatie van vóór december 2026 heeft de namen van personeel en de SAML-adressen leesbaar in de database), draai dan `npm run kluisbeheer -- --migreer`, op elke machine waar de app draait. Dat ruimt ook de oude waarden uit de bestanden op; zie SECURITY.md
- [ ] `DATABASE_URL` gezet, PostgreSQL draait; back-up/restore van de database één keer geoefend
- [ ] TLS geregeld: in de lokale-eerst live-route native in de app (`RTG_TLS=1`, `RTG_ACME=1`, nooit `RTG_ACME_STAGING=1`) met poort 80 + 443 bereikbaar; `npm run live:probe` is op een onafhankelijke machine groen en het rode/groene TLS-bewijs is bij de releasecommit bewaard; een reverse proxy is alleen een bewuste alternatieve architectuur, en moet dan zelf TLS 1.3 met X25519MLKEM768 geven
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
      ondertekende herkomst zijn ongewijzigd en volledig verifieerbaar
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

# Het runbook

Eén pagina voor iemand die dit huis moet **draaien** in plaats van bouwen: wat is
het commando, en waar staat het volledige verhaal.

Dit bestand is met opzet een **index en geen tweede handleiding**. De uitvoerige
uitleg staat in `PRODUCTION.md` (productie, TLS, backup, schalen) en `README.md`
(hoe de code werkt); die zijn de bron. Zou het hier ook voluit staan, dan lopen de
twee binnen een maand uiteen -- precies de dubbele boekhouding waar `LAT.md`
regel 4 over gaat. Wat hier wél staat en nergens anders: de volgorde waarin je
dingen doet, en wat er gebeurt als het misgaat.

Voor de kaart van de code: `ARCHITECTUUR.md`. Voor wat de toetsen bewijzen:
`BEWIJS.md`. Voor wat er nog open staat: `TAKEN.md`.

---

## 1. Installeren en starten

**Vereisten:** Node 22.13 of hoger (de app draait op de ingebouwde `node:sqlite`, die is
Node's eigen SQLite -- er zit geen enkele externe dependency in dit project).

```bash
git clone <repo> && cd nieuwe-rtg-website
npm start                       # http://localhost:3000
```

Er is geen `npm install`-stap nodig omdat er niets te installeren is. De datamap
(`server/data/`) en de sleutels (`secret.key`, `vault.key`) maakt de app zelf aan
bij de eerste start. `server/data/` staat in `.gitignore` en hoort daar te blijven.

| Wil je | Commando |
|---|---|
| gewoon draaien | `npm start` |
| één proces, geen poortwachter | `npm run single` |
| drie servers achter een poortwachter | `npm run gateway` |
| elke app zijn eigen proces (foutisolatie) | `npm run vloot` |
| met Docker | `docker compose up` (zie `PRODUCTION.md` §1) |
| terug naar de seed-data | `rm server/data/db.json` en opnieuw starten |

**Met een telefoon erbij: zet TLS aan.** Buiten https (en localhost) geeft een
browser camera, microfoon en locatie niet vrij, dus op `http://192.168.x.x` doet
geen enkel camerascherm iets. `npm run telefoon` start de lokale drielaag met
een self-signed certificaat; op het toestel accepteer je eenmalig de
waarschuwing. Voor één los serverproces blijft `RTG_TLS=1 npm run single`
beschikbaar. De server noemt zelf het adres waar de telefoon heen moet
(`server/opzet/veiligadres.js`).

## 2. Voor je live gaat

In deze volgorde, want de eerste stap kan de rest overbodig maken:

```bash
npm run sleutels -- --schrijf # maakt alle productiegeheimen en schrijft .env.productie
npm run release:gate         # build + Rust + security + audit + echte herstelproef + hashbewijs
npm run golive        # de eigen go-live keuring: exitcode 1 zolang er iets open staat
npm run keuring       # 41 binaire regels over de bron
npm test              # de servertoetsen (duurt lang)
npm run e2e           # de schermtoetsen (heeft een browser nodig)
npm run norm          # de ratel: is er iets slechter geworden?
npm run papierwerk    # de juridische vragen (AVG art. 30, datalek-draaiboek)
```

`npm run golive` is de poort. Wat hij noemt staat ook in `TAKEN.md` §1 met per
regel waarom het blokkeert. De vijf productiegeheimen en de achttien juridische
vragen kan code niet voor je oplossen; die staan daar met naam.

**Begin productie op een lege database met nieuwe sleutels.** Draaide dezelfde
database eerst als demo (Magnaat Test), dan ruimt de eerste productiestart de
demozaken, het demopersoneel en de meegeleverde demoleden op. In een demo kan iedereen
als eigenaar binnen. Het eigenaarsaccount gaat daarom helemaal dicht, ook als er later
een ander wachtwoord op is gezet: zet een nieuw via "wachtwoord vergeten" (daar is
werkende e-mail voor nodig) en richt passkeys, telefoonnummer en herstelpaar opnieuw
in. Alle rechten op het kantoor, de boardroom, de ledenbalie en de technische pagina
vervallen, net als de zaak van RTG zelf; deel ze opnieuw uit. Bedrijfslogins (SSO)
staan uit en hun SCIM-sleutels zijn weg. Zaken en leden die zich zelf hebben aangemeld
blijven staan, met de pas en de goedkeuring die zij in de demo kregen, en ook
schakelaars en instellingen blijven: kijk die na, of begin leeg.

Voor de volledige checklist: `PRODUCTION.md` §6.

Een echte Compose-uitrol loopt via `npm run deploy:productie`. De uitrol raakt
Docker pas nadat `release:gate:productie` groen is, wacht op de healthchecks en
herstelt bij falen automatisch de twee vorige image-ID's. De bon staat onder
`.release/`; handmatig: `npm run deploy:terug -- .release/uitrol-...json`.

## 3. Backup en herstel

De server maakt elke dag zelf een backup in `<datamap>/backups/<datum>/`.

**De sleutels zitten er bewust NIET in.** Een backup met de sleutel erin opent
zichzelf. Gevolg: zonder `RTG_ENC_KEY`, `RTG_VAULT_KEY` en `RTG_SECRET_KEY` uit je secrets
manager krijg je na een herstel alle accounts terug maar geen enkele naam.

```bash
systemctl stop rtg                              # of: docker compose down
cp <datamap>/backups/<datum>/* <datamap>/
export RTG_ENC_KEY=... RTG_VAULT_KEY=... RTG_SECRET_KEY=...     # uit de secrets manager
systemctl start rtg
```

Controleer daarna twee dingen, en het tweede is het echte bewijs: een bestaand lid
kan inloggen, **en** zijn echte naam is zichtbaar. Dat laatste bewijst dat de kluis
het weer doet.

**Oefen dit, geloof het niet.** `test/herstelproef.test.js` loopt de hele ronde
automatisch: aanmaken, backuppen, datamap wissen, terugzetten, opstarten,
controleren.

```bash
npm test -- test/herstelproef.test.js                    # doet de ronde echt
node scripts/hersteltijd.js 250000  # met een stopwatch
```

Gemeten RTO, RPO, en de twee dingen die die cijfers níet zeggen: `PRODUCTION.md`
§3 "Backup en herstel". Doelstellingen: `SLO.md`.

## 4. Als er iets stuk is

| Symptoom | Eerste stap |
|---|---|
| de site is traag of geeft 503 | `curl /api/health` en `/api/ready`; De Wacht doet aan load shedding, dus 503 kan een bewuste weigering zijn |
| leden of zaken krijgen "laad opnieuw" (409) | twee mensen wijzigden op hetzelfde moment hetzelfde. Op PostgreSQL begint de server zo'n verzoek zelf opnieuw, tot vijf keer. `/api/ready` toont onder `tweedeKans` hoe vaak dat gebeurde (`gegeven`), hoe vaak het lukte (`gelukt`) en per reden hoe vaak het niet kon (`niet`). Loopt `niet` op, zoek dan in het serverlog op `[opslagpoort] PG_REQUEST_CONFLICT`: daar staat welk adres het is |
| camera/microfoon doet niks op een toestel | is het adres https? Zo niet, dat is het (zie §1). De app zegt het zelf in beeld |
| een lid kan inloggen maar heeft geen naam | de kluissleutel (`RTG_VAULT_KEY`) klopt niet of ontbreekt |
| de server start niet en noemt `RTG_ENC_RING` | er ontbreekt een oude opslagsleutel. Zet hem terug in `RTG_ENC_RING`; de volgorde staat in `DATALEK.md`, stap 1 |
| e-mail komt niet aan | zonder `SMTP_URL` of `MAIL_DIRECT=1` gaat alles naar de outbox: `npm run outbox` |
| betalingen gaan door zonder af te rekenen | dan draait de demo-provider: `STRIPE_SECRET_KEY` ontbreekt. `TAKEN.md` 1.5 |
| een storing en niemand merkt het | er is geen externe alarmering zolang `ERR_WEBHOOK_URL` leeg is. `TAKEN.md` 2.1 |
| na een uitrol is een pagina lelijk of stil | `npm run build` vergeten? De bundels in `public/apps/*.js` worden uit de delen-map gebouwd |

Voor een datalek is er een eigen draaiboek met de 72-uursklok: `DATALEK.md`.

### Betalen staat stil: "Betalen kan op dit moment niet. Er is niets afgeschreven"

Elke betaling laat bewijs achter, en dat heeft een vaste grens (na ongeveer 20.000 betalingen).
`/api/ready` zegt onder `betaalbewijs` hoe het staat:

- `ruim`: niets te doen.
- `bijna-vol`: nog een vijfde over. Maak nu ruimte, voordat het betalen stopt.
- `vol`: er begint geen nieuwe betaling meer. Wat al liep kan nog af; daar is twee procent voor vrijgehouden.
- `dicht`: het bewijs kon na een storing niet worden weggeschreven. Zoek die storing uit en herstart de server.

Ouder bewijs opbergen kan nog niet met een opdracht: dat vraagt eerst een besluit over hoe lang het bewaard blijft.

## 5. Meten en onderhouden

| Vraag | Commando |
|---|---|
| is er iets slechter geworden? | `npm run norm` |
| wat is de architectuur nu? | `npm run kaart` (schrijft `ARCHITECTUUR.md`) |
| wat bewijst welke toets? | `npm run bewijs` (schrijft `BEWIJS.md`) |
| kan een toets eigenlijk zakken? | `npm run mutatie` (schrijft `MUTATIES.json`; het serverdeel duurt uren en is hervatbaar) |
| hoe breed reikt een domein in de kern? | `npm run grenzen` |
| welke endpointgroepen kunnen liegen zonder dat een toets omvalt? | `npm run leugens` (lang: een volle suite per groep) |
| hoe houdt hij het onder last? | `npm run beproeving` |
| waar breekt hij? | `npm run tot-crash` (escalerende druk tot iets echt stukgaat) |
| houdt hij geheugen vast? | `npm run heapproef` (schrijft `HEAPPROEF.json`) -- eerst `npm run heapproef:ijk`: een meter die een bekend lek niet vindt, meet niets |
| welke endpoints raakt niemand aan? | `npm run dekking` |
| toegankelijkheid | `npm run a11y` |
| klopt het gebouwde releasepakket nog byte voor byte? | `npm run release:controle` |
| draait hier het image dat wij gebouwd hebben? | `npm run imageherkomst:controle -- --draait=<digest>` (zonder `--draait` toets je alleen de handtekening) |
| wat zit er in dat image? | `.release/sbom.json` uit de release-run, of `npm run sbom -- --image=<verwijzing>` |
| meten vanaf een andere machine | `node scripts/sonde.js https://jouwdomein --melden --token=...` |

Na een wijziging aan de code horen `ARCHITECTUUR.md` en `BEWIJS.md` mee te
verschuiven; regel 40 en 41 van `npm run keuring` maken de keuring rood zolang dat
niet is gebeurd. Bijwerken is een commando, geen schrijfwerk.

### Een collectie wissen uit de gedeelde opslag

**Doe dit nooit met `DELETE FROM kv`.** Dat werkt niet zoals je denkt, en het
faalt stil.

Elke node houdt een lokale snapshot als warme cache. Bij het opstarten wint
Postgres alleen *voor elke collectie die hij heeft*. Een rij die je met de hand
hebt verwijderd, heeft hij niet — dus wint de verouderde snapshot van de eerste
de beste node die opstart, en die schrijft hem daarna gewoon terug. De collectie
herrijst. Dat is geen theorie: het is gereproduceerd (`TAKEN.md` 4.38), en het
is precies zo een keer gebeurd met een automatische lastafworp.

| Wat je wilt | Hoe |
|---|---|
| een collectie **weg** | `npm run kvwis -- <collectie>` |
| zien wat er staat | `npm run kvwis -- --lijst` |
| een collectie **leegmaken** maar houden | via de applicatie; een lege collectie flusht en wint gewoon |

`npm run kvwis` laat een **grafsteen** achter: de rij blijft staan met
`weg = true`. Elke node past dat verwijderen alsnog toe — draaiende instances
binnen enkele seconden via NOTIFY, en een node die later opstart bij het
opstarten. Ook een node die maanden uit heeft gestaan.

Een grafsteen is geen verbod op de naam: vult de applicatie de collectie later
opnieuw, dan wordt hij gewoon weer geschreven en is de grafsteen opgeheven.

Wist iemand toch met de hand, dan kan de server dat niet ongedaan maken — zonder
rij is er geen spoor. Wat hij wél doet is het **luid melden** bij het opstarten:
welke collecties de snapshot wel heeft en Postgres niet, met naam en aantal
items. Zie je die melding, dan staan er twee waarheden naast elkaar; draai
alsnog `npm run kvwis` voor de collectie die weg moest.

### Grote geldlijsten en logboeken in blokken opslaan (`RTG_OPSLAG_BLOKKEN`)

Facturen en betaalontvangsten zijn lange lijsten, en op PostgreSQL ook het
`handelingLog` en het `apiSpoor`. Standaard gaat zo'n lijst bij elke boeking (en
een logboek bij elke handeling) in haar geheel naar de database. Met `RTG_OPSLAG_BLOKKEN=1` staat ze
in blokken van 64 kB in `kv_blok`, met de volgorde in `kv`, en gaan alleen de
gewijzigde blokken mee. De app ziet geen verschil; `npm run kvwis` en de back-up
nemen de blokken mee.

| Stap | Wat |
|---|---|
| 1. **Eerst overal deze versie** | een oudere versie herkent de blokken niet en stopt dan bij het starten, zonder iets te overschrijven |
| 2. Aanzetten | `RTG_OPSLAG_BLOKKEN=1` op alle servers; de volgende boeking of handeling zet de lijst om |
| 3. Uitzetten | de schakelaar weg; de volgende boeking of handeling zet de lijst weer als een geheel neer |

**Terug naar een oudere versie** mag pas als `SELECT count(*) FROM kv_blok` nul is.

## 6. Wat code nog steeds niet alleen kan

- **De domein- en serverkeuze.** De uitrolpijplijn, automatische rollback,
  native HTTPS, externe sonde en het herstelpad staan nu in `LIVEGANG.md`, maar
  DNS en de echte productiemachine moet de eigenaar aanwijzen.
- **Externe meldingen activeren.** De app meet zichzelf (`/api/health`) en de
  GitHub-sonde meet van buitenaf. Zet repository variable `RTG_LIVE_URL`,
  Actions-meldingen en bij voorkeur `ERR_WEBHOOK_URL` aan; code kan niet kiezen
  wie een storing om 03:00 uur ontvangt.
- **Een tweede persoon die dit kan.** De bus factor is één, en geen document
  verandert dat. Wat deze pagina wel doet: het verkleint wat iemand moet weten
  voordat hij begint. Wat er nog moet: iemand die het één keer echt doet, met dit
  runbook ernaast, en opschrijft waar hij vastliep.


## Care: voorbereiding van historische intake-opslag

`server/kern/care/intakemigratie.js` levert `inventariseer(rijen)` en
`voorbereiden(rijen, kluisje)` voor een expliciet aangeleverde snapshot van de
Care-eigenaar. Geen CLI, route, opstartmigratie, database-import of automatische
sleutelaanmaak. De kluis is de bestaande `care/intakesleutel` met expliciet
beschikbaar gesteld sleutelbeheer; geen nieuwe cryptografie.

Inventarisatie geeft uitsluitend aantallen: legacy-inhoud, gemarkeerde inhoud,
kluisverwijzingen, lege velden, ongeldige en dubbele records. Een markering is
nog geen bewijs van geldige versleuteling. Voorbereiding controleert bestaande
versleutelde velden en vergelijkt elke omzetting met de oorspronkelijke tekst.
Een fout blokkeert de gehele kandidaat; providerfouten en medische inhoud
verschijnen niet in het rapport. Log uitsluitend het rapport, nooit de kandidaat.
De kandidaat blijft een gevoelige kopie, ook met versleutelde medische velden.

Alleen het veld `medisch` van legacy-intakes wordt omgezet. Identiteit, status,
revisie, vervaldatum en intrekkingsstatus blijven gelijk. Geconverteerde records
krijgen `migratieGeblokkeerd`: de Care-lezer en actieve-delingselectie weigeren
ze, ook bij een foutieve vlagwaarde. Een nieuwe expliciete deelhandeling maakt
een nieuwe deling; de historische inhoud wordt daarbij niet hergebruikt.
Onbevestigde intrekkingen blijven zichtbaar. Oude boekingskopieën, algemene
zorgprofielen, back-ups en andere velden vallen buiten deze omzetting.

De voorbereiding past niets toe. `care/intakecommit.js` levert nu daarnaast een
expliciete proceslokale `plan(snapshot)` / `toepassen()`-stap via de bestaande
getypeerde collectiepoort. De opslagsoort moet expliciet JSON of SQLite zijn;
PostgreSQL en geheugenopslag worden geweigerd. Geen route of automatische
bedrading. De kandidaat blijft intern in de sluiting en kan niet via het
teruggegeven rapport worden aangepast.

Binnen de transactie moet de volledige actuele collectie gelijk zijn aan de
bron of aan dezelfde al toegepaste kandidaat. Iedere tussentijdse wijziging,
ook een intrekking, geeft een conflict zonder overschrijven. Een ontbrekende
collectie wordt niet hersteld als leeg. Commit en tweede autoritatieve herlezing
vragen beide `duurzaam:true`. Een schrijf- of controlefout geeft geen succes;
een reeds zichtbare commit wordt niet met oude toestemming teruggedraaid.
Herhalen van hetzelfde proceslokale plan bevestigt opnieuw de opslag. Een
gewijzigde collectie na de commit blijft staan, ook als de nacontrole dan faalt.

Getest met synthetische gegevens: echte JSON- en SQLite-opslag, SIGKILL en
herstart, verloren JSON-write en een tweede SQLite-proces dat de toestemming
intrekt na voorbereiding. JSON blijft een eenprocesmodel. Dit bewijst geen
volledige productiemigratie: oude back-ups, beheer en verwijdering van bronkopieën,
bewaarplichten, onafhankelijke beoordeling en PostgreSQL blijven open. Een
proceslokale kandidaat is geen zelfstandig herstelplan. Wel wordt een interne
ontvangst met een willekeurige id, formaatversie, kandidaatdigest en aantal
omgezette rijen in `careIntakeMigraties` opgeslagen, in dezelfde collectie-
transactie als `careIntake`. Geen brontekst, patiënt-id of oude toestemming wordt
in de ontvangst gekopieerd. `plan().ontvangstId` is de interne herstelreferentie.

`herstel(ontvangstId)` leest ontvangst en actuele collectie via dezelfde duurzame
poort. Alleen een exact overeenkomende actuele collectie wordt bevestigd. Een
intrekking, verwijdering, gewijzigde ontvangst of ontbrekende bron geeft geen
bevestiging. Er wordt nooit een oude kandidaat teruggezet. De ontvangst is geen
toestemmingsbewijs, onafhankelijk auditbewijs of bewijs tegen beheerdermisbruik.
Bij een onzekere zichtbare commit blijft de ontvangst bij de kandidaat; opnieuw
bevestigen vereist opnieuw geslaagde duurzaamheid. Dit is voor JSON en SQLite
met procesverlies en intrekking in een volgend proces getoetst.

Rollback van een volledige back-up mag geen oude toestemming opnieuw actief
maken en is nog niet gekwalificeerd. Ontvangst en gegevens samen terugzetten
wordt door deze ontvangst niet gedetecteerd. Onafhankelijke stopautoriteit,
retentie van ontvangsten en operationele toegang vergen verdere kwalificatie.


### Care-kluis: afzonderlijke intrekkingen en expliciete herstelgebieden

Bij `health-vault` met afzonderlijke `intrekkingen` is nu naast `map` en `id`
ook `herstelMappen` verplicht: de volledige absolute mappen die de installatie
bij herstel kan terugzetten, waaronder de database-/app-datamap indien van
toepassing. Minstens een gebied moet de payload omvatten. De autoriteit mag
niet in een gebied liggen, ermee samenvallen of een gebied omvatten. De controle
gebruikt de echte paden en weigert ontbrekende mappen en symlinks op de grens;
zij wordt bij iedere bewaar-, lees- en stopactie herhaald. De configuratie wordt
bij aanleg gekopieerd, zodat later wijzigen van het aanroepobject een bestaande
kluis niet naar een andere autoriteit verplaatst. De identiteit wordt niet
vanuit een payload-back-up aangemaakt of gerepareerd.

Dit is een aangescherpt intern aansluitcontract, geen automatische migratie:
bestaande expliciete aansluitingen zonder herstelgebieden worden geweigerd.
De modus zonder afzonderlijke intrekkingsopslag blijft ongeschikt voor herstel
van oude payload en lokale stopmarkers samen. Geen productiebedrading toegevoegd.

`test/care-vault-backupketen.test.js` gebruikt de bestaande dagbackup, echte
JSON- en SQLite-opslag, een synthetische intake/boeking en medische payload onder
`bestanden/health-vault`. Na intrekking en SIGKILL worden database en payload
uit de eerdere voltooide dagset teruggezet. Een vers proces kan de oude actieve
metadata lezen, maar de intakebron blijft gesloten. Nieuwe afzonderlijke deling
blijft mogelijk; verkeerde organisatie en ontbrekende autoriteitsidentiteit
blijven gesloten. De externe markers blijven bytegelijk.

Dit kwalificeert uitsluitend deze Care-keten in een wegwerpomgeving met stabiele
schrijvers tijdens de back-up. Geen volledige platform-DR, PostgreSQL/Compose-
herstel, gelijktijdige multi-store-snapshot, onafhankelijke beheerderisolatie of
rollbackdetectie bij herstel van de autoriteit zelf. De installatie moet alle
werkelijke herstelgebieden aangeven; een onvolledige verklaring kan niet door
een lokale padcontrole worden ontdekt. Productieactivatie vereist beoordeling
van de echte mounts, beheertoegang, herstelprocedure en retentie.

### Care: actuele persoonlijke bevoegdheid en eenduidige casustoewijzing

De medische bevoegdheidsgrens vereist een niet-lege aanbieder-id en
behandelaar-id, een behandelaarslijst en precies een overeenkomstige
behandelaar met het persoonlijke lidnummer van de sessieactor. Ontbrekende,
lege, niet-tekstuele of dubbele ids bewijzen geen eenduidige toewijzing en
worden geweigerd. Corrigeer zulke brongegevens met de verantwoordelijke
organisatie; de lezer kiest nooit automatisch een van de dubbele records.

De bestaande leverancierspoort blijft eigenaar van de actuele relatie
sessie/personeelsplek/account en organisatieafsluiting. De bestaande
persoonseislaag blijft eigenaar van identiteit en geregistreerd, afgetekend
BIG-bewijs. Geen tweede rollenmodel of eigen BIG-verificatie toegevoegd.

`test/care-bevoegdheid-keten.test.js` bedient de vijf bestaande leveranciers-
Care-routes over echte HTTP via `server/web`, `supplierAuth`, de echte
staff-sessiecontrole, persoonseis en Care-kern. Synthetische account- en
bewijsbronnen worden tijdens een sessie gewijzigd: BIG of identiteit weg,
casus herverdeeld/verwijderd/dubbel, uit dienst, andere organisatie, account uit,
sessies ingetrokken of organisatie gesloten. Hetzelfde token verliest de
betreffende toegang. Een actor/lid/staffId uit de body verleent geen gezag.
Geweigerde handelingen veranderen de Care-opslag niet en sturen geen Care-
melding, meting of SSE-signaal. Een geldige professional behoudt de schrijfroute.

Dit is ketenbewijs met gecontroleerde bronnen, geen kwalificatie van het live
BIG-register, een volledige HTTP/SQL-identiteitsketen, meerdere instances of
klinische beroepsgeschiktheid. Toegang die al eerder is geëxporteerd of op een
scherm staat wordt hiermee niet teruggehaald. Onafhankelijke beoordeling en
productievrijgave blijven afzonderlijke voorwaarden.

### Private kwalificatie: algemeen dagplan zonder gezondheidsprofiel

Het algemene Rahul-dagplan leest het gezondheidsprofiel niet meer. Het
antwoord wordt immers ook gespreksgeschiedenis en kan bij een volgende
vraag naar een model gaan. Doelgebonden gegevensdeling bij een daadwerkelijke
reservering blijft bij de bestaande gegevenspoort en domeinhandeling.
Een dagvoorstel is geen bewijs dat gezondheidsgegevens gedeeld zijn.

`test/care-rahul-dagplan.test.js` bedient de bestaande Fluister-kern, intent,
antwoordopslag en modelprojectie. Een synthetisch geheim blijft buiten het
antwoord, geheugen en de onderschepte volgende modelaanroep. De modeladapter
is een lokale testdubbel; er wordt geen externe AI aangeroepen. Alleen de
ongerelateerde orderbron is leeg gesimuleerd. Bestaande lunch- en dinerregels
blijven beschikbaar. De eerdere bron faalt op alle drie controles.

Dit herstelt een specifieke automatische doorgifte, geen volledige medische
AI-isolatie. Eerder opgeslagen gesprekken worden niet automatisch verwijderd;
herkomstvaste, gecontroleerde opschoning daarvan blijft een afzonderlijke taak.
Vrije gebruikersinvoer, andere contextbronnen, leveranciersbeleid en een aparte
medische geheugenruimte vereisen verdere kwalificatie. QH-007 blijft open;
geen klinische activatie of productievrijgave.

### Private kwalificatie: reisadvies en boekbevestiging zonder deelclaims

Algemene reistips en de afronding van een reisvoorstel lezen geen
gezondheidsprofiel meer. Ook de aanwezigheid van allergenen is medische context;
het niet noemen van de afzonderlijke allergenen is onvoldoende isolatie.
Een storing van die onnodige bron mag evenmin een reeds uitgevoerde
reservering veranderen in een fout zonder bevestiging.

De Care-boekdialoog beweert niet meer dat het zorgprofiel automatisch meegaat
of al is gedeeld. De boekactie bevestigt de boeking; afzonderlijke doelgebonden
deling blijft onder de bestaande domeinpoort. Het aanbod van apart intake delen
bij een medische afspraak en de bevestigingsstap voor boeken blijven behouden.

`test/care-rahul-reisgrens.test.js` test twee echte gespreksroutes, hun geheugen,
de volgende modelprojectie en een falende synthetische gezondheidsbron.
`test/care-rahul-deelclaim.test.js` test voorstel en bevestiging voor medische
en wellness-afspraken zonder bewijs van gegevensdeling. Domeinboekacties en
modelaanroepen zijn lokale testdubbels; geen externe zorg, betalingen of AI.
De bestaande echte reis- en Care-ketentests blijven afzonderlijk nodig.

Historische gesprekken en andere modelroutes zijn hiermee niet opgeschoond
of volledig geïsoleerd. Geen privacygarantie voor vrije invoer of klinische
AI-vrijgave. De gedeelde kwaliteitspoorten blijven van toepassing.

### Private kwalificatie: historische gesprekscontext

Algemene Fluister-beurten zonder de actuele interne `contextGeneratie` gaan
niet meer automatisch naar het model. De correctie wist geen records en kent
oude records niet achteraf een generatie toe. De bestaande bewaarlimiet van
vijf beurten blijft gelden: normale nieuwe gesprekken schuiven oude beurten
uiteindelijk uit dat venster, zoals daarvoor ook gebeurde.

Alleen nieuwe serverbeurten krijgen de huidige generatie. Modelprojectie leest
hoogstens de vijf nieuwste aaneengesloten geldige beurten. Een ontbrekende,
onbekende, verkeerd getypeerde of beschadigde beurt onderbreekt de context;
ook de oudere beurten daarachter gaan niet mee. De actuele vraag blijft apart.
Het geheugenoverzicht vertelt hoeveel opgeslagen beurten voor deze projectie
bruikbaar zijn. Daardoor kan een bestaande gebruiker tijdelijk minder
vervolgcontext ervaren; expliciete weetjes en overige bronnen veranderen niet.

`test/care-rahul-historie.test.js` test de echte Fluister-kern en modelprojectie
met een lokaal onderschepte modeladapter en lege orderbron. Oude inhoud blijft
ongewijzigd terwijl de adapter die niet ontvangt. Nieuwe beurten blijven na
JSON-serialisatie en opnieuw bouwen van de kern bruikbaar. Dit is geen fysieke
opslag-, crash-, multi-instance- of volledige migratiekwalificatie. De projectie
is ook begrensd, niet-muterend en weigert overgeerfde of onvolledige records.

De generatie is uitsluitend een code-/schemamarkering: geen toestemming,
medische classificatie, cryptografische herkomst of bescherming tegen een
beheerder die de opslag herschrijft. Vrije invoer, expliciete weetjes, andere
modelroutes, exports en back-ups vragen afzonderlijke controles. Geen
historische gegevensverwijdering of volledige medische AI-isolatie geclaimd.

Deze generatie hoort bij de gezamenlijke private kandidaat inclusief de eerdere
correcties van dagplan, reistips en reisafronding. De markering los integreren
zonder die broncorrecties kwalificeert de medische overgang niet. Bij een
herstel waarbij oude data terugkomt, blijven ongemarkeerde records uitgesloten;
het terugzetten van oude uitvoerbare code wordt hiermee niet afgedwongen.

### Private kwalificatie: wissen tijdens een modelbeurt

De wisfunctie van Fluister vervangt de weetjeslijst en wist ook de korte
Gespreksgeschiedenis. Dit geldt ook bij het wissen van één weetje: er is geen
betrouwbare herkomst per antwoord, zodat tekstherkenning onvoldoende is om
alle afgeleide verwijzingen te verwijderen. Andere weetjes blijven behouden.
Een ongeldige wisopdracht verandert niets.

De modelroute vergelijkt de gebruikte geheugenbron vóór en na de asynchrone
modelaanroep met het actuele profiel. Na wissen of verdwijnen van het profiel
wordt het antwoord niet teruggegeven of opgeslagen; de route geeft HTTP 409
met het verzoek de vraag opnieuw te stellen. Opnieuw onthouden van dezelfde
tekst maakt een oude modelbeurt niet geldig. Andere profielen blijven werken.

Dit is een proceslokale controle op de gedeelde collectie, geen bewijs voor
cross-process intrekking, duurzame verwijdering, back-ups of verwijdering bij
een externe modelleverancier. Reeds verzonden modelinput kan niet worden
teruggehaald. Andere asynchrone actiehandlers en andere modelroutes zijn hiermee
niet gekwalificeerd. Synthetische regressies: `test/care-rahul-vergeten.test.js`.

### Private kwalificatie: vergeten sparonderwerpen

`fluisterVergeet(key, 'alles')` ruimt de weetjes, korte gesprekscontext,
gebruikstellers, open voorstellen, gegevensvragen, concepten en open/besproken
sparonderwerpen op. Het gesprekscommando gebruikt deze gedeelde functie. Zo kan
de latere sparronde niet meer terugkomen op onderwerpen die de gebruiker met
'alles' heeft gewist. Een los weetje wissen behoudt onafhankelijke sparonderwerpen.

De acht regressies in `test/care-rahul-sparwissen.test.js` toetsen beide ingangen,
de opgeslagen JSON-projectie en herladen daarvan, geen oude melding na wissen,
andere profielen en bewust nieuw geparkeerde onderwerpen. Dit is geen fysieke
verwijderingsproef. Reeds bezorgde meldingen, queues, externe leveranciers en
back-ups vallen buiten deze correctie. De interpretatie van vrije wisopdrachten
vereist nog afzonderlijke toetsing. Geen volledige medische AI-isolatieclaim.

### Private kwalificatie: expliciete wisopdracht

De gesprekslaag laat `wisopdracht.js` de volledige oorspronkelijke invoer
beoordelen. Alleen de losse opdracht 'vergeet alles' wist het korte Rahul-geheugen;
hoofdletters, omliggende witruimte, spaties/tabs tussen de woorden en één
optionele punt of uitroepteken zijn toegestaan. Een vraagteken, citaat of langere
zin met deze woorden geeft een vast antwoord dat niets is gewist. Daarbij
wordt niets opgeslagen en geen model of verdere uitvoeringslaag aangeroepen.
De bestaande gedeelde wisfunctie blijft eigenaar van het opruimen.

De invoer wordt voor deze beslissing niet tot 600 tekens afgekapt: een ontkenning
achteraan mag niet verdwijnen. Niet-tekstuele invoer bij de commandopoort geeft
400. `test/care-rahul-wisintentie.test.js` toetst dit met 18 regressies. Dit is een
beperkte Nederlandstalige commandogrammatica, geen algemene intentieherkenning
of garantie over andere commando's, routes of volledige gegevensverwijdering.

### Private kwalificatie: inhoudsarme sparherinnering

De sparronde stuurt alleen een algemene uitnodiging om Rahul te openen. De
geparkeerde tekst, bron en afgeleide persoonlijke context gaan niet meer mee
naar de meldingenopslag, SSE of push. De eigen sparlijst behoudt het onderwerp.
De bestaande signalen (geen actieve reis/open agendapunten) worden niet als
bewijs van thuis zijn of rust gepresenteerd. Koeling en meldingsvoorkeur blijven
via de bestaande infrastructuur werken.

`test/care-rahul-sparmelding.test.js` verbindt de volledige Fluister-kern aan de
echte meldingen- en pushadapters met uitsluitend synthetische ontvangers.
De acht proeven controleren minimale inhoud in drie kanalen, onafhankelijkheid
van onderwerptekst, behoud van de eigen lijst, gebruikersscheiding, koeling,
uitgeschakelde meldingen en bestaande agendaremming. De sparwisregressie toetst
het nieuwe onderwerp in de eigen lijst en juist niet meer in de melding.
Geen echte pushdienst, apparaat of lockscreen is hiermee gekwalificeerd.
Historische meldingen, queues en back-ups worden niet opgeschoond; andere
meldingenproducenten en volledige medische AI-isolatie blijven afzonderlijke
werkpakketten. Geen merge, deployment of productiegeschiktheidsclaim.

### Private kwalificatie: historische meldingen en afgeleid seingeheugen

De gedeelde `lib/meldingsprojectie.js` begrenst Care- en Fluister-meldingen tot
algemene inhoud. Beide bestaande schrijvers gebruiken deze vóór opslag en
bezorging. De persoonlijke meldingenlezer past dezelfde inhoudsgrens opnieuw
toe op oudere records, met alleen bestaande bezorgmetadata. De SSE-laag doet
dit vóór bufferen en opnieuw vóór schrijven van notify/veilig/hello-unread;
ook de pushadapter projecteert vlak vóór het samenstellen van de payload.
Andere events en domeinen behouden hun inhoud. Dit vervangt geen autorisatie.

De persoonlijke seintjes blijven in Rahul raadpleegbaar. Alleen hun algemene
melding wordt inhoudsarm. `fluisterVergeet` wist tevens `geseind`, omdat de
sleutels van dit deduperegister volledige afgeleide herinneringsteksten dragen.
Ook bij een los weetje wordt het register geleegd: er zijn geen betrouwbare
bronverwijzingen om slechts de afgeleide sleutel te verwijderen. Hierdoor kan
een nog geldige, andere herinnering later opnieuw worden aangeboden. De
originele agenda, boeking of een ander profiel wordt niet gewist.

`care-meldingen-historie` en `care-rahul-seingeheugen` toetsen leesprojectie,
demo, SSE-buffer/replay/hello, beide pushdeuren, beide schrijvers, behoud van
andere domeinen, individuele en volledige wisacties, ongeldige invoer en
gebruikersscheiding. Bronopslag van oude notificaties blijft intact; ook de
persoonlijke export blijft daarom historische gegevens bevatten. Reeds
bezorgde berichten, externe queues, back-ups, crashbestendige fysieke verwijdering
en echte apparaten/providers zijn niet gekwalificeerd. Geen productievrijgave.

### Private kwalificatie: opgeslagen Rahul-meldingen wissen

De bestaande meldingenlaag biedt `notify.wisFluister` voor haar eigen records.
Alleen scope `fluister` in de persoonlijke bak wordt verwijderd. Zonder
betrouwbare bronverwijzingen geldt dit ook bij een individueel weetje: geen
tekstzoekfilter en geen verwijdering van zorgmeldingen, betalingen, gedeelde
pasbakken of andere gebruikers. Ontbrekende bakken worden niet aangemaakt;
onleesbare bakken en een gekoppelde melder zonder wisfunctie geven een fout
vóór geheugenmutatie. De kern zonder melder blijft bruikbaar als geïsoleerde
fixture; dat is geen kwalificatie van productieopslag.

De productiebedrading in kernlaag5 omsluit de synchrone wisfunctie met de
bestaande duurzame antwoordwrapper. Ledenroute, personeelsroute en expliciete
chatopdracht wachten op haar uitkomst. Geheugen en meldingen gebruiken dezelfde
opslagafronding; er is geen nieuwe writer. De toelating in check-regel 47 noemt
deze reden en de synthetische opslagproef expliciet.

`care-rahul-meldingenwissen` toetst selectie, andere profielen/domeinen,
idempotentie, foutgevallen en wachten in de personeelsroute.
`care-rahul-meldingenwissen-opslag` gebruikt echte JSON/SQLite-processen: na
normale afronding en na SIGKILL volgend op een succesantwoord blijven geheugen
en meldingen gewist. Een geïnjecteerde verloren write geeft 503; herstart en
herhaling worden afzonderlijk gecontroleerd. De sparwisfixture verklaart haar
meldingsdubbel expliciet als een afleverlog zonder opgeslagen meldingenbak.

Geen claim over PostgreSQL, echte apparaten/providers, externe queues, oude
SSE-buffers of teruggezette back-ups. Na een opslagfout kan de werkkopie al
gewijzigd zijn; deze stap bewijst geen rollback of gelijktijdige wisacties.
Ook geen forensische overschrijving van schijf/WAL of intrekking van reeds
bezorgde bytes. Productievrijgave blijft geblokkeerd.

### Private kwalificatie — Rahul-wisselectie (ronde 22)

Een individueel weetje wissen vereist nu `wisVersie` uit het eigen actuele
Fluister-profiel. Leden- en personeelsroute geven deze door; de bestaande
verwijderknop gebruikt de versie van de getoonde lijst. Ontbrekende of
verouderde versies leveren 409 vóór geheugen- en meldingenmutatie. Open het
geheugen opnieuw en kies bewust opnieuw; automatiseer geen retry met een
stil vernieuwde versie. Oude clients zonder versie mogen niet blijven wissen.
Het expliciete commando `vergeet alles` behoudt zijn eigen betekenis.

De bestaande duurzame schrijver is niet vervangen: bij 503 kan de werkversie
al gewijzigd zijn. Een versieconflict voorkomt dan een tweede positionele
verwijdering; het bewijst geen rollback of voltooide eerste verwijdering.
Na een opslagincident blijft verificatie uit de duurzame bron noodzakelijk.
JSON/SQLite-proeven dekken dezelfde procesinstantie en herstart; PostgreSQL,
meerdere processen, onzekere commits en volledige herstelketens zijn niet
gekwalificeerd. Geen productieactivatie of klinische vrijgave.

### Private kwalificatie — opslaguitkomst bij geheugenwissen (ronde 23)

De bestaande duurzame wrapper controleert bij Rahul-wissen nu de schrijfpoort
vóór uitvoering van de wisfunctie. Een gesloten of onbekende poort geeft 503
met `opslagUitkomst: niet-uitgevoerd`; er wordt geen wisopdracht ingepland voor
later. Na herstel is een nieuwe, expliciete gebruikersopdracht nodig. Sluit de
opslag nadat een bundel al is gemarkeerd, dan geeft de duurzame opslaglaag een
expliciete afwijzing in plaats van een schijnbevestiging.

Een fout na het begin van de commit geeft `opslagUitkomst: onzeker`. Dat is
geen bewijs van rollback of afwezigheid van de wijziging. Leden- en
personeelsroutes behouden deze beperkte uitkomst bij afzonderlijk wissen en
het chatcommando. Herhaal een onzekere opdracht niet automatisch en zet geen
oude snapshot over latere wijzigingen. De lijstversie uit ronde 22 blijft de
individuele selectie bewaken. Een profiel uit de werkversie is geen
onafhankelijk bewijs van de duurzame stand.

De gedeelde wrapper en JSON-snapshotlogger loggen een beperkte foutcode in
plaats van ruwe drivertekst. Storingen blijven gelogd; onbekende codes worden
niet als vrije tekst overgenomen. Dit is geen kwalificatie van alle RTG-logs.
JSON/SQLite-herlezing en synthetische fouten na schrijven zijn getest;
PostgreSQL, meerdere processen, fysieke stroomuitval en automatische
herstelorkestratie blijven open. Geen productie- of klinische vrijgave.

### Rahul-wisontvangst herbevestigen (private kwalificatie, ronde 24)

Een afgeronde wisbewerking krijgt één willekeurige `wisOntvangst` in het eigen
Fluister-profiel. De gewone profielprojectie publiceert deze niet. Succes en
onzekere uitvoering kunnen haar aan de aanroeper teruggeven; een geweigerde
start heeft geen nieuwe ontvangst. De volgende wisbewerking vervangt haar.
Geen inhoud, lijstnummer, medische reden of oude snapshot wordt in deze
ontvangst gekopieerd. Zij is geen autorisatiegeheim of onafhankelijk auditbewijs.

De bestaande eigen POST `fluister/vergeet` (ook personeel) accepteert expliciet
`wat: "bevestig"` met de oorspronkelijke `wisOntvangst`. Het sessiedoel blijft
leidend. De gedeelde productiebedrading controleert de ontvangst via de bestaande
getypeerde collectiepoort voor `fluister` en `notifications` en vraagt een
nieuwe duurzame bevestiging van de ACTUELE toestand. De wisfunctie draait
niet opnieuw; ook nieuwe meldingen blijven bestaan. Dit is een muterende
bevestigingshandeling, geen loutere schijflezing of terugzetactie.

JSON/SQLite zijn gericht getoetst. PostgreSQL weigert deze herbevestiging.
Onbekende/vervangen ontvangst: 409 zonder alsnog wissen. Onbevestigde opslag:
503 zonder succes. Een verloren write met verloren RAM-ontvangst na herstart
kan niet worden herbevestigd. Er wordt geen ontvangst uit een oude snapshot
hersteld. Bij verdwenen ontvangst moet de gebruiker het actuele geheugen
beoordelen; nooit stil een nieuwe wisopdracht maken.

`herbevestigd: true` bevestigt de historische bewerking plus de actuele commit,
niet dat het geheugen nu leeg is. Geen garantie voor backupverwijdering,
meerdere processen, externe kopieën of onafhankelijke beoordeling. Het
gebruikersscherm heeft nog geen herstelknop; deze ronde kwalificeert de server
op bestaande routes. Geen automatische retry of klinische productieactivatie.

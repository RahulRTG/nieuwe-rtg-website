# VELOCITY — Edge werkvlakken

Status: verplicht aansluitcontract, gedeeltelijk geïmplementeerd; geen platformkwalificatie.

Vier zichtbare werelden zijn geen vier permanent actieve applicaties. Zichtbaarheid,
interactie, opslag en achtergrondwerk worden afzonderlijk beheerd. Het contract geldt
voor LivingOS, TravelOS, WorkOS en FoundationOS en iedere toekomstige aansluiting.

## Toestanden

| Toestand | Verplicht gedrag |
| --- | --- |
| Actief | Eén interactief werkvlak; volledige bediening binnen apparaatbudget. |
| Zichtbaar | Geen start door zichtbaarheid alleen. Een al geladen owner mag uitsluitend aantoonbaar noodzakelijke achtergrondtaken uitvoeren. |
| Ingeklapt | Owner bevestigt dat timers, polling, observers en niet-noodzakelijke netwerkstromen gepauzeerd zijn. Invoer en navigatie blijven behouden. |
| Langdurig inactief | Na 120 seconden kan de host vrijgeven, uitsluitend na een bevestigd checkpoint bij de appowner. |
| Gesloten | Checkpoint bevestigd, owner opgeruimd, resources vrijgegeven. Een mislukte checkpoint blokkeert opruimen. Uitloggen wist de sessie zonder status naar een volgend account over te dragen. |

`public/ds/edge-levensloop.js` beheert deze overgangen. Het maximum aan geladen
owners is conservatief 1 bij maximaal 4 GB of 2 cores, 2 bij maximaal 8 GB of
4 cores, anders 4. Ontbrekende browserinformatie valt terug op het kleinste budget.
Dit is een **capaciteitsheuristiek**, geen gemeten CPU- of heaplimiet. Voor werkelijke
afdwingbare CPU/geheugengrenzen zijn aanvullende metingen en runtimegrenzen nodig.

## Aansluiting

Een app wordt niet automatisch geschikt doordat ze een URL heeft. De wereldcatalogus
bepaalt navigatie; een expliciete `RTGDs.edgeAansluitingen[appId]` owneradapter bepaalt
of de app beheerd kan pauzeren en hervatten. Notities & Taken heeft nu de eerste
productieaansluiting (`public/ds/edge-notities.js`). Alleen het bevestigde standaardbord
kan worden ontladen en opnieuw uit de bestaande bron worden gelezen. Een open editor,
zoekopdracht, archief, terugdraaimogelijkheid, lopend verzoek of onbekende mutatieuitkomst
weigert het checkpoint; het document en de invoer blijven bestaan. Dit is geen
synchronisatie van concepten tussen apparaten. Het bordreceipt is een navigatieverwijzing
naar al opgeslagen domeingegevens; er wordt geen nieuwe conceptopslag aangelegd.

Op aanvullend gebruikersverzoek opent een bestaande app zonder adapter
nu ook binnen Edge, uitsluitend na een klik op Open in Edge. Apart openen blijft
optioneel. Deze legacy-insluiting houdt het document bij wisselen intact om invoer
te behouden; zij levert geen suspend-ack en valt niet onder de apparaatbudgetten
van de beheerde owners. Onbeheerde achtergrondprocessen zijn dus nog een open
kwalificatieblokkade. Een gesloten werkruimte start niet automatisch vier apps.

Een versie-1 adapter heeft `create(surface, receipt)` en geeft een owner terug met:

- `resume({mode, background})`: bevestigt met `{ok:true}`; zichtbaar betekent essential-only.
- `suspend()`: bevestigt pas na daadwerkelijk pauzeren met `{ok:true}`.
- `checkpoint()`: bewaart invoer, route, selectie en werkstatus bij de bevoegde appowner;
  geeft `{saved:true,id}` terug. Edge bewaart alleen de opaque receipt, geen appinhoud.
- `dispose()`: verwijdert timers, listeners, workers, streams, DOM en netwerkhandles;
  bevestigt met `{ok:true}`. Opruimen moet herhaalbaar zijn.

`test/edge-notities.e2e.js` toetst de echte app en opslag: conceptbehoud, hervatten,
twintig ontlaadcycli, mislukte mount, onbekende uitkomst en sessiewissel. Dezelfde proef
kan met `RTG_TEST_MOTOR=webkit` draaien. Nul overblijvende appframes bewijst nog geen
heap-, batterij- of volledig platformbudget.

Een adapterverklaring is geen bewijs. Een onvolledig contract wordt geweigerd.
Een trage create na sessiewissel wordt opgeruimd zonder hervatten. Overgangen zijn
serieel. Alleen de betreffende owner krijgt een overgang; andere vlakken worden niet
opnieuw getekend. Leesverzoeken kunnen via `read(appKey, requestId, read)` gelijktijdig
worden samengevoegd. Dat gebeurt uitsluitend binnen dezelfde app en sessie; geen
mutaties, blijvende cache of cross-app deling. Requests moeten ook parameters en
rechtencontext in hun requestId onderscheiden.

## Harde kwalificatievoorwaarden

CURE 3.0 bewaakt functionaliteit, compatibiliteit en regressies. VELOCITY bewaakt
processen, netwerk, rendergedrag en resources. RTG ONE bewaakt identiteit, capabilities,
app-/tenantgrenzen en sessiewissels. Deze namen zijn verantwoordelijkheden; de lokale
Edge-proeven zijn **geen** bewijs dat deze platformprogramma's volledig zijn doorlopen.

Iedere aansluiting moet op dezelfde candidate aantonen:

1. Actief → zichtbaar → ingeklapt → inactief → hervat → gesloten, inclusief foutpaden.
2. Invoer, focus, selectie en navigatie intact; geen verlies na mislukte opslag.
3. Geen polling/workeractiviteit na suspend; alleen benoemde, noodzakelijke achtergrondtaken.
4. Eén gelijk leesverzoek per app/rechtencontext; geen onnodige renders in andere vlakken.
5. P95-responstijd, long tasks, requests en heap vóór/na twintig cycli op klein, midden
   en ruim apparaatprofiel; geen oplopende resources. Meetdrempels moeten per profiel
   worden gekalibreerd en vastgelegd vóór vrijgave, niet achteraf aangepast aan de uitslag.
6. Negatieve proeven voor andere app, account, tenant en ingetrokken rechten.
7. Statusherstel op een ander apparaat alleen via expliciete, bevoegde opslag van de owner.
8. Een wijziging aan app, gedeelde runtime, API of Edge maakt eerder bewijs ongeldig.

De automatische Edge-workflow draait contract- en browserproeven bij wijzigingen aan
apps, gedeelde code, server en DS. Dit is een regressiepoort, nog geen volledige
per-app prestatieronde. De kwalificatie van productieaansluitingen blijft geblokkeerd totdat de bovenstaande
bewijzen bestaan voor die aansluiting. Vier gelijktijdig werkende apps, volledige
gegevensisolatie en ecosysteembrede VELOCITY-kwalificatie zijn nog niet opgeleverd.

## Veiligheidsgrens

Gelijke-origin scripts/iframes zijn geen harde veiligheidsisolatie. De nieuwe host leest
geen app-DOM voor Rahul; contextdelen blijft expliciet. Bestaande serverautorisatie
blijft verplicht, maar bewijst op zichzelf geen browserisolatie tussen apps. Cross-app
capabilities, afgescheiden origins/sandbox en negatieve toegangsproeven moeten zijn
gekwalificeerd voordat volledige isolatie mag worden geclaimd. Geen tokens of
appinhoud in de werkruimtevoorkeuren; nieuwe sessie krijgt nooit oude context.

## Lokale controle

`node --test test/edge-velocity.test.js test/edge-vier-standen.e2e.js test/edge-mobiel.e2e.js test/edge-werkblad.e2e.js test/edge-werkruimte.e2e.js test/workspace-voorkeur.test.js test/ds-shell-laden.test.js`

De lifecycleproeven gebruiken gecontroleerde owners. Ze bewijzen het hostcontract,
niet dat alle bestaande apps hun timers, opslag of rechten al correct aansluiten.


## Werkbladpresentatie

De standaardpresentatie toont geen vier gelijktijdige appvlakken meer. Het gezamenlijke
widgetwerkblad laadt geen wereldapp. Eén wereld is de primaire werkplek; een tweede
is een expliciete keuze. Mobiel toont altijd één wereld. Het verbergen van een
legacy-iframe blijft geen suspend-bewijs. Het activiteitenoverzicht beschrijft alleen
echte taakwijzigingen in deze sessie en geeft geen autonome cross-app-uitvoering aan.
De gedeelde statische catalogus gebruikt één promise voor widgets en navigatie;
bij terugkeer naar het werkblad lopen vernieuwingen via de bestaande widgetbron.

## Afbouwcontrole van PR #852

De lifecyclehost controleert na wachten op suspend, checkpoint en vrijgave opnieuw
of de owner nog bij de huidige sessie hoort. Een accountwisseling tijdens zo'n
wachtpunt mag geen volgende owner uit de oude sessie starten. Twee regressieproeven
faalden vóór de reparatie en slagen erna. Deze proeven meten het hostcontract;
zij maken een legacy-iframe niet automatisch pauzeerbaar.

De wereldnavigatie herstelt het opgeslagen actieve, zichtbare onderdeel zonder de
app zelf te starten. Een volledig verborgen indeling laat geen standaardonderdeel
zichtbaar staan. Een late voorkeurrespons overschrijft geen inmiddels gemaakte
navigatiekeuze. Deze drie situaties zijn in Chromium getoetst.

De uitgebreide Edge-reeks op Node 26.15.1 slaagt met 77 tests, nul fouten en nul
skips. De veertien bestanden staan in `edge-velocity.yml`, inclusief
`test/ds-edge-appmenu.test.js`, `test/ds-edge-rahul.test.js` en
`test/ds-schermen-edge.e2e.js`. Build en AST-scan zijn uitgevoerd; het bewijsregister
is opnieuw uit de toetsbron gegenereerd. Dit is lokale regressievalidatie.

De volledige `npm test`-ronde is diagnostisch gestart en afgebroken na fouten,
onder meer drie dossierproeven in `test/werkobject-entry.test.js` door een ontbrekende
navigatieowner in de testomgeving, en PostgreSQL-proeven zonder databaseconfiguratie.
Zij heeft geen volledige uitslag. De dossierbestanden zijn ongewijzigd ten opzichte
van de basis van deze PR. De lokale CI-ronde is evenmin een volledige platformvrijgave;
onder andere de containerinfrastructuur ontbreekt. Basis-PR #821, remote CI,
legacy-lifecycleaansluitingen en de eerder genoemde productievoorwaarden blijven open.

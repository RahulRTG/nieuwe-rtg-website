# Toren 4: RTG Care (zorg & welzijn)

Spa's, wellness en klinieken in het ecosysteem. Een lid boekt een
behandeling bij een behandelaar in een tijdslot en rekent af via RTG Pay.
De motor is `server/kern/care.js`; de routes wonen in
`routes/member/persoonlijk.js` (de persoonlijke laag), en De Butler boekt
het in gewone taal via de acties-registry.

## Model

- **Aanbieder** (`careAanbieders`): een spa, wellness of kliniek met
  behandelaars en behandelingen.
- **Behandeling**: naam, soort (`wellness` of `medisch`), duur, prijs, de
  behandelaar die hem doet, en de vrije tijdsloten.
- **Boeking** (`careBoekingen`): een lid, een behandeling, een dag en een
  slot. De agenda van de behandelaar is de schaarste: **een behandeling
  per behandelaar per tijdslot**. Betalen loopt via `careBetaal`
  zonder commerciële loyaliteitspunten. De financiële boekingen blijven bestaan.

## De zorgvolle keten (waarom deze toren bij het ecosysteem hoort)

1. **Het zorgprofiel reist mee.** Allergenen, dieet en aandachtspunten die
   het lid al deelt (met toestemming, `zorgVoor`), gaan automatisch mee
   naar de behandelaar — een aromamassage met een notenallergie hoort de
   spa te weten.

2. **Aparte, veilige intake-deling.** Voor een kliniek is het algemene
   zorgprofiel niet genoeg. Daar deelt het lid *apart en uitdrukkelijk*
   een intake (medische context) met precies die ene aanbieder, met een
   einddatum (90 dagen), en het lid kan het altijd stoppen. Exact hetzelfde
   toestemmingsmodel als het live meekijken met de locatie: niets zonder
   een "ja", en niet langer dan nodig. Een boeking draagt de intake alleen
   mee zolang de deling actief is.

## De leden-tab

Care heeft een eigen tab in de leden-app (`public/apps/app-main/20-navigatie-genres.js`,
`laadCare`): mijn afspraken (met betalen/annuleren), mijn lopende
intake-delingen (met stoppen), de herstel- & verblijfpakketten, en het aanbod
van spa's, wellness en klinieken. Boeken kiest een dag en tijdslot en rekent
in één keer af; bij een kliniek staat de aparte, uitdrukkelijke intake-deling
in de kaart.

## Verzorging staat ernaast, niet ertussen

De kapper, de barbier en de nagelstudio staan in dezelfde tab, maar het is een
eigen blok met een eigen kop en een eigen kern
(`server/kern/verzorging/beautyleden.js`, routes `/api/verzorging*`). Dat is
geen indeling maar een grens: cosmetische verzorging draagt **geen** zorgprofiel
mee en kent **geen** intake-deling. Een kapper hoort geen medisch dossier te
zien, en de enige manier om dat zeker te weten is dat die laag er niet bij kan.

De salonagenda blijft daarbij één waarheid. De ledenlaag leest dezelfde bak als
de zaak zelf (`db.data.beauty[code]`) en laat het boeken door `beautyBoek` doen,
dus de botsingscontrole staat op één plek. Een lid boekt op codenaam; de salon
ziet dus precies wat elke andere partner ziet. `test/verzorging-leden.test.js`
en `test/verzorging-scherm.e2e.js` houden dat vast.

De salon zet zijn eigen openingstijden via `/api/supplier/beauty/uren`, en de
ledenkant leest ze daar. Hier stond eerder een constante met een briefje erbij
dat dat een gat was; dat is gedicht. Wat blijft staan is een terugval voor een
salon die nog geen uren heeft -- die moet niet onzichtbaar worden maar gewoon
open zijn.

## De aanbieder-kant (De Zorgbalie)

Een zorgaanbieder is een echte leverancier: het `zorg`-sectortype in
`seed.js`, met demo-accounts `ZENITH` en `CLARA`, gekoppeld aan de
`careAanbieders` via `supplierCode`. `public/apps/zorgbalie.html` is de
werkbalie van de behandelaar: de dagagenda per behandelaar, met de zorgcontext
die met toestemming meereist — een notenallergie of bloedverdunner staat vóór
de behandeling op het scherm — en een knop om een afspraak af te ronden.

## Herstel- & verblijfpakketten

Een behandeling gekoppeld aan een hotelverblijf, als één pakket met één prijs
(voordeliger dan los; het voordeel wordt berekend tegen de echte nachtprijs van
het hotel). Het pakket boekt de behandeling gewoon in de agenda — met dezelfde
schaarste en zorgcontext — en legt het verblijf erbij vast. Betalen via RTG Pay.

## Routes

| route | doet |
| --- | --- |
| `POST /api/care` | overzicht: aanbieders, behandelingen, mijn lopende intakes |
| `POST /api/care/boek` | een behandeling boeken (wacht-op-betaling) |
| `POST /api/care/betaal` | de boeking afrekenen |
| `POST /api/care/annuleer` | annuleren |
| `POST /api/care/mijn` | mijn boekingen |
| `POST /api/care/intake/deel` | een intake delen met een aanbieder |
| `POST /api/care/intake/stop` | de deling intrekken |
| `POST /api/care/pakketten` | de herstel- & verblijfpakketten |
| `POST /api/care/pakket/boek` | een pakket boeken |
| `POST /api/care/pakket/betaal` | een pakket afrekenen |
| `POST /api/care/pakket/mijn` | mijn pakketten |
| `POST /api/supplier/care/agenda` | (aanbieder) de dagagenda per behandelaar |
| `POST /api/supplier/care/afronden` | (aanbieder) een afspraak afronden |

## De Butler

"Boek een hot stone massage bij Zenith morgen om 11:00" wordt een voorstel
met behandeling, tijd, duur en prijs; na "ja" is het geboekt en betaald,
met de referentie terug. Voor een medisch consult wijst hij op de
intake-deling. Alles met geld wacht op de gelddrempel, precies als bij de
andere torens. De actie staat in `kern.butlerActies.boekBehandeling`,
volgens het contract `(session, body) -> { ok, ... } | { status, error }`.

## Testdekking

`test/care.test.js`: het overzicht, boeken en betalen met agenda-schaarste,
het zorgprofiel dat meereist, de intake-deling (uitdrukkelijk, per
aanbieder, met einddatum en stopbaar), de gasten-grens, en de
Butler-boeking end-to-end.

## Private kwaliteitscorrecties — 26 december 2026

Deze kandidaat is technisch getest, niet vrijgegeven voor klinisch productiegebruik.
De bestaande intakecorrectie bindt kopieën aan de actuele toestemming en revisie.
De agenda projecteert ook het algemene zorgprofiel opnieuw via `zorgVoor`.
Een ingetrokken intake bleef in de HTTP-proef ingetrokken na een harde processtop
en herstart met dezelfde geïsoleerde testopslag. Dit bewijst geen PostgreSQL-failover.

Medische agenda-inhoud en verslaglegging vragen buiten de expliciete lokale demo
om de toegewezen persoonlijke actor, een actueel identiteitsstuk en een actueel
BIG-stuk via de bestaande `persoonseis`. Een manager- of eigenaarsrol volstaat niet.
Dit is geen externe BIG-registercontrole. Andere beroepsprofielen, onafhankelijke
controle van toewijzingen en volledige casusautorisatie moeten nog worden beoordeeld.
De administratieve agenda houdt haar bestaande leveranciersautorisatie.

Voorbeeldcapaciteit wordt alleen aangemaakt bij `demoAanbod === true`, aangesloten
op de bestaande demo-instelling. Aanbod en pakketten dragen `demonstratie: true`.
Dit migreert geen oude voorbeeldrecords en voltooit de zichtbare demo-aanduidingen
nog niet. Klinisch gebruik blijft geblokkeerd.

Care-betalingen leveren geen commerciële loyaliteitsregistratie meer op.
Historische kopieën en financiële metadata vragen nog een bewaarbeoordeling.
Notificaties en betaalomschrijvingen volgen de afzonderlijk geteste minimale inhoud.
Een verwijderfout in identiteitsbestanden mag accountverwijdering niet als voltooid
laten doorgaan; de bestaande strikte wisplanner wordt hiervoor hergebruikt.

De bestaande releasepoort vereist nu `Zorggrenzen`. De suite controleert actuele
intaketoestemming, persoonlijke bevoegdheid, expliciete demo-capaciteit,
commerciële scheiding, verwijderfouten en de serviceworker-cachegrens.
Dit is een eerste afdwingbare deelverzameling, geen volledige implementatie van
het vijftienartikelenhandvest, RS-5, Health Vault of klinische veiligheidsvalidatie.

## Bewijs en resterende blokkades

Op Node 26.15.0 met uitsluitend synthetische gegevens: 237 gecombineerde tests
slagen zonder failures of skips; daarnaast slagen 34 tests van de releasebeoordeling.
`node scripts/check.js` slaagt voor statische regels en gegenereerde registers.
Deze controles vervangen de volledige CI-, prestatie- en productieproeven niet.
De twee historische CI-fouten blijven open: een reproduceerbare conceptinvoerrace
is afzonderlijk hersteld, maar de historische timeout is daarmee niet bewezen verklaard.
De endpointproef kreeg diagnostiek zonder ruimere criteria. Parallelle stresspogingen
leverden onvolledige runs op en gelden niet als geslaagd bewijs.

Nog niet bewezen: integrale medische AI-isolatie, tenant isolation, onafhankelijk
sleutelbeheer, complete bewaartermijnen/verwijdering, alle offline opslag, volledige
herstelbaarheid en auditdekking. Klinische, juridische en onafhankelijke security-
beoordeling ontbreken. Er is geen merge, deployment of productieactivatie uitgevoerd.

## Medische bron in plaats van boekingskopieën

De volgende private stap bewaart bij nieuwe boekingen alleen `intakeId`,
`intakeVersie` en `zorgGedeeld`. Medische tekst blijft in de oorspronkelijke
versleutelde intake; het algemene profiel blijft bij zijn bestaande eigenaar.
`care/intakebron.js` controleert de exacte actuele toestemming en revisie vóór
het openen. Persoonlijke bevoegdheid blijft daarvoor in de agendalaag vereist.
Legacy platte intake-inhoud wordt via deze bron niet gepubliceerd. Bestaande
boekingskopieën blijven behouden voor een afzonderlijk beoordeelde migratie,
maar zijn geen raadpleegbron meer. Na bijwerken is een oude revisie niet geldig.
Een komende afspraak zonder intake krijgt een later gedeelde intake er wel bij.
Draagt zij al een oudere revisie, dan schuift zij niet mee; het lid krijgt te
lezen dat het de wijziging zelf moet vertellen. Of een nieuwe revisie wel mee
hoort te gaan, is een klinisch besluit dat nog openstaat.

Intrekken antwoordt pas met "gestopt" als de opslag dat bevestigt. Blijft de
bevestiging uit, dan is de deling hier dicht en blijft zij zichtbaar als "nog
niet bevestigd", zodat het lid haar opnieuw kan intrekken.

Dit verkleint duplicatie binnen de bestaande Care-opslag. Het realiseert geen
fysiek gescheiden Health Vault, onafhankelijk sleutelbeheer of beheerdersisolatie.
De eigen boekingsrespons mag het lid zijn actuele gedeelde gegevens tonen;
de bewaarde boeking bevat die inhoud niet. Voor legacy platte gegevens is geen
automatische omzetting of vernietiging uitgevoerd. Herstel vraagt gecontroleerde
migratie of opnieuw delen door het lid; er is geen leesbare terugval.

Betaalantwoorden (ook gebruikt door de Rahul-boekactie) projecteren uitsluitend
administratieve boekingsvelden: medische inhoud en intakeverwijzingen worden
ook uit historische boekingen niet doorgegeven. De bron wordt niet gewist.
Dit beschermt dit antwoordpad, niet het volledige algemene AI-geheugen.

## Casusgrens en expliciete Health Vault-adapter

De medische agenda, gemiste afspraken, afronden en niet-verschenenregistratie
vereisen nu dezelfde actuele persoonlijke toewijzing als medische inhoud.
`care/casus.js` bewaakt deze grens; alle vijf leveranciersroutes geven uitsluitend
de sessieactor door. Een managerrol is geen medische casusbevoegdheid.
Expliciete wellnessboekingen bij spa/wellness behouden hun administratieve gedrag.
Onbekende classificaties krijgen geen wellnessuitzondering.

De optioneel geïnjecteerde `healthVault` bewaart intake-inhoud buiten de algemene
Care-collecties. Die collecties dragen alleen `vaultRef` en de toestemmingsmetadata.
`bewaar({key, aanbiederId, intakeId, versie}, tekst)` bevestigt een verwijzing;
`lees(ref, scope)` levert inhoud uitsluitend binnen die exacte context.
De bestaande bron controleert bovendien de actuele toestemming en boekingsrevisie.
Een bestaande kluisverwijzing kent geen terugval naar een achtergebleven kopie;
provideruitval levert geen medische inhoud en geen nieuwe deling op.

`care/health-vault.js` biedt hiervoor een expliciete bestandsadapter met bestaande
AES-GCM-veldversleuteling en `schrijfDuurzaam`, opaque bestandsnamen en private
bestandsrechten. De adapter vereist een aparte map en expliciet sleutelobject.
Er is GEEN productiebedrading of automatische migratie. De regressies gebruiken
uitsluitend synthetische gegevens en een afzonderlijke tijdelijke map/sleutel.

Grenzen: afzonderlijke bestanden zijn geen onafhankelijke beheerder- of
procesgrens. De metadata-save en kluiswrite vormen geen gezamenlijke transactie;
eenzijdige fouten kunnen een niet-gerefereerd versleuteld bestand achterlaten.
Oude revisies blijven bewaard; opschoning, retentie, verwijdering, audit, back-up,
herstel, sleutelrotatie en multi-instance toestemming vragen volgende werkpakketten.
Andere medische collecties en het algemene AI-geheugen zijn hiermee niet geïsoleerd.
Deze adapter mag niet als productiegeschikte Health Vault worden gepresenteerd.

`test/care-casusgrens.test.js` en `test/care-vault.test.js` maken deel uit van de
verplichte bestaande `Zorggrenzen`-poort. Beide controleren positieve en geweigerde
paden; falende kwalificatie kan niet door een totaalscore worden gecompenseerd.

## Duurzame intrekking in de expliciete kluisadapter

Een intrekking schrijft eerst een duurzame, inhoudsarme stopmarkering voor de
volledige deling (persoon, aanbieder en intake-id), dus voor alle revisies.
Elke kluislezing controleert die markering opnieuw; een herstelde oude
Care-metadataregel of nieuwe procesinstantie opent de oude payload niet opnieuw.
Een nieuwe write onder dezelfde ingetrokken deling wordt geweigerd. Nieuw,
uitdrukkelijk delen krijgt via de bestaande ledenlaag een nieuwe intake-id.

`healthVault.stop(ref, scope)` controleert de oorspronkelijke payloadcontext en
bevestigt pas na duurzaam schrijven en teruglezen van de marker. Bij een
provider- of metadata-opslagfout blijft de lokale status gestopt, maar krijgt het
lid 503 met een expliciete melding dat duurzame bevestiging ontbreekt. Dezelfde
intrekking is herhaalbaar; nooit terugzetten naar actief als foutafhandeling.
Een reeds geschreven marker blijft ook bij een latere metadata-savefout leidend.

Dit is geen garantie bij terugzetten of verlies van de volledige kluisopslag,
inclusief stopmarkeringen. Back-up/restore moet die markeringen behouden; dat
kwalificatiepakket staat nog open. Losse kluismappen op meerdere servers zijn
geen gedeelde intrekkingsautoriteit. Reeds uitgeleverde gegevens kunnen niet
worden teruggehaald. Oudere revisies blijven versleuteld aanwezig; intrekken is
geen gegevenswissing. Legacy zonder kluisprovider krijgt hiermee geen nieuwe
duurzaamheidsgarantie. Productiebedrading en onafhankelijke beoordeling ontbreken.

`test/care-vault-intrekking.test.js` test oude revisies/metadata, een nieuw
Node-proces, andere identiteiten, provider- en metadatafouten, een ontbrekende
write, onzekere directorysync en herhaald intrekken. Deze proef is verplicht
onder de bestaande Zorggrenzen-releasepoort.


## Afzonderlijke intrekkingsstand bij herstel

De expliciete adapter accepteert optioneel `intrekkingen: { map, id }` naast de
payloadmap. De operator moet deze afzonderlijke absolute map vooraf inrichten
met modus 0700 en een regulier bestand `.identiteit` (0600) met exact het
geconfigureerde id. Beide mappen moeten ook na canonicalisatie los van elkaar
staan. De adapter maakt deze intrekkingsopslag nooit automatisch aan. Iedere
lees-, schrijf- en stopactie controleert opnieuw de map, identiteit en rechten.
Ontbrekende, verwisselde, te ruim toegankelijke of via symlinks aangesloten
opslag sluit de kluis; lezen levert null, schrijven en intrekken falen expliciet.

De identiteit bevestigt de gekozen opslaglocatie, niet de versheid van de
inhoud. Dit is geen cryptografische anti-rollbackgarantie of bescherming tegen
een beheerder met schrijftoegang tot beide locaties. De bestaande, niet expliciet
uitgebreide adapter blijft stopmarkers naast de payload gebruiken.

Alleen payloadherstel mag de actuele intrekkingsstand niet vervangen. De nieuwe
herstelproef neemt een oude payloadkopie, trekt in, zet de oude payload terug en
controleert weigering via een nieuwe adapterinstantie. Twee instanties op dezelfde
opslag zien dezelfde stopmarker. Dit kwalificeert geen gedistribueerd bestandssysteem,
volledige disaster recovery of herstel van de intrekkingsopslag zelf.

Bij overgang worden bestaande lokale markers óók geraadpleegd; zij worden niet
stil genegeerd. Er is geen automatische migratie of productieaansluiting. Een
productiemigratie vereist gecontroleerde overdracht van alle bestaande markers,
verificatie tegen het toestemmingsregister en een apart goedgekeurd herstelplan.
Zolang de actuele intrekkingsstand niet aantoonbaar beschikbaar is, blijft toegang
gesloten. De algemene dagback-up is hiermee geen medische back-upvoorziening.

`test/care-vault-herstelgrens.test.js` is verplicht in de bestaande Zorggrenzen-poort.


De bestaande gedeelde dagback-up weigert nu niet-reguliere bronitems, waaronder
symlinks op bestands-, map- en onderliggend niveau. Een fout houdt de vorige
volledige dagkopie intact; er wordt geen nieuwe `.complete` gepubliceerd. Dit is
getest via de echte back-upfunctie, niet een nagebouwde kopieerlus. De controle
beschermt niet tegen een aanvaller die bronpaden tijdens de kopieeroperatie kan
verwisselen; daarvoor blijft een afzonderlijke proces-/opslaggrens nodig.
`test/backup-brongrens.test.js` is verplicht onder Backup en herstel.

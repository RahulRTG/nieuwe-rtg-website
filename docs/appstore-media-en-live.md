# Eigen foto’s en live appinhoud

De App Store-runtime ondersteunt eigen PNG/JPEG-foto’s en live verversen van
bijdragen. De bron en inhoud blijven van de maker. Deze uitbreiding sluit aan
op dezelfde app, de bestaande mediaopslag, de bestaande scanner, uitgevers,
moderatie en eigen uitgang. Er ontstaat geen tweede sociaal netwerk.

## De volledige fotolus

1. De app vraagt `media.eigen` met doel `media-maken`; het lid verleent dit zelf.
2. `media.kies` opent de vertrouwde RTG-bestandskeuze buiten de cel. De app kan
   geen bestandsnaam, bibliotheek of vooraf gekozen upload doordrukken. Het lid
   kiest een foto, schrijft een beeldbeschrijving en kiest Bewaren.
3. De upload loopt door de bestaande quarantaine/scanner en de gedeelde
   PNG/JPEG-structuurcontrole. Afmetingen zijn begrensd; EXIF, GPS en overige
   verwijderbare camerametadata gaan niet mee. De oorspronkelijke bestandsnaam
   wordt niet bewaard. De scanner moet aangesloten zijn; uitval is een weigering.
4. De opslagverwijzing wordt vóór het schrijven bevestigd in de bestaande
   collectietransactie. Een
   onderbroken schrijfstap blijft daardoor vindbaar. Rechten, installatie,
   versie en private toegang worden na de asynchrone stappen opnieuw getoetst.
5. Een foto is eerst alleen van de eigenaar. `samen.voorstel` mag één eigen,
   gereed bestand bijvoegen. RTG toont de exacte tekst, foto, beschrijving en
   doelgroep voordat de mens publicatie bevestigt. Het onveranderlijke voorstel
   blijft gebonden aan de actuele toegang. Een nieuwe versie of een intrekking
   vraagt een nieuw voorstel.
6. Lezen gebeurt via `media.lees`. De interne opslagnaam wordt nooit een
   openbare URL. De app moet toegang hebben; een andere gebruiker moet ook de
   bijbehorende bijdrage mogen zien. Blokkeren, verbergen en private distributie
   gelden ook voor het beeld. De moderator gebruikt de bestaande bevoegdheid
   en krijgt uitsluitend beelden die daadwerkelijk aan een bijdrage hangen.
7. De bestaande meld-, besluit-, bezwaar- en herbeoordelingslus geldt voor de
   hele bijdrage. Eigen inhoud en foto’s blijven via de App Store bereikbaar
   na verwijderen van de installatie of verlies van toegang.
8. Een deelnemer kan de gecontroleerde foto downloaden en definitief wissen.
   Het JSON-export bevat de media-inventaris; afzonderlijke fotodownloads leveren
   de bytes. Wissen maakt een foto direct onleesbaar. Pas na gecontroleerde
   verwijdering uit de aangesloten opslag en lokale cache heet de stand
   `gewist`. Een storing blijft zichtbaar en wordt op de achtergrond herhaald.

Een foto losmaken van een voorstel of een tekstbijdrage wissen laat het eigen
fotobestand bestaan. Dat blijft bereikbaar bij Mijn foto’s. De aparte fotowisactie
of Alle eigen inhoud wissen verwijdert ook dat bestand. Ontvangers kunnen eerder
al een kopie hebben gemaakt; die kopieën kan RTG niet terugroepen.

## SDK, grenzen en werkelijk achtergrondwerk

De naslag en `rtg sdk` lezen het uitvoerende contract. `rtg new <map> --samen`
en Samenwerkingsapp bouwen gebruiken hetzelfde voorbeeld. `rtg dev` gebruikt de
werkelijke scanner, beeldcontrole en tijdelijke diskopslag; ontwikkelidentiteit
en opslag zijn uitdrukkelijk lokaal. De gekozen externe scannerconfiguratie is
ook daar bepalend, geen ingebouwde succesfixture.

| Methode | Uitkomst |
|---|---|
| `media.kies` | Vertrouwde keuze, controle en eigen opslag; maximaal één foto per handeling |
| `media.mijn` | Eigen foto-inventaris en verwerkings-/wisstand |
| `media.lees({id})` | Foto na actuele toegangscontrole; geen permanente openbare link |
| `media.wis({id})` | Vertrouwde bevestiging, direct onleesbaar en gecontroleerd wissen |
| `samen.voorstel({tekst, verzoekId, mediaIds})` | Tekst met maximaal één gereed eigen beeld, apart te bevestigen |
| `samen.wacht({na})` | Volledig nieuw leesbeeld bij wijziging of een ongewijzigd antwoord |

De pilotgrenzen zijn 4 MB per foto, vijf niet-gewiste foto’s per lid per app,
twintig per app en duizend minimale uploadontvangsten per app. De bestaande
beeldcontrole begrenst de dimensies op 8192 per zijde en 24 megapixel. Een gewist
uploadverzoek kan bij herhaling geen nieuwe foto maken. Een nieuwe bewuste upload
krijgt een nieuwe verzoeksleutel.

Het duurzame achtergrondwerk is hier concreet mediaherstel en wissen, geen
uitvoering van willekeurige code van derden. Iedere dertig seconden worden
maximaal twintig wisgevallen behandeld. Oudste pogingen komen eerst, zodat één
falende opslagopdracht andere gevallen niet blijvend verdringt. Een onderbroken
controle of schrijfstap van meer dan vijf minuten wordt opgeruimd. De eigen stand
blijft leesbaar en opnieuw controleren kan ook handmatig. Er zijn maximaal
zestien uploads gelijktijdig in deze procesinstantie.

Alle mediaovergangen gebruiken `bewerkCollectie({appstore: 'kaart'})`. Er staat
geen bestands-I/O in de transactiebewerker. Het achtergrondherstel gebruikt
hetzelfde bevestigende pad als de upload. Productie vereist hiervoor SQLite of
PostgreSQL; een ontbrekende transactiepoort of een andere store weigert de
upload. De tijdelijke ontwikkelstore is uitdrukkelijk geen productieopslag.
De interne bestandsverwijzing blijft op een gewiste ontvangst aanwezig. Een
dagelijkse hercontrole ruimt een eventueel vertraagd teruggekomen object op;
de verwijzing wordt niet aan een gebruiker of app uitgeleverd.

## Live lezen en terugnemen

Live volgen gebruikt begrensde long polling via dezelfde brug: maximaal vier
seconden per verzoek, één wachter per lid/app en 128 in deze procesinstantie.
Elke lezing herberekent de rechten en zichtbaarheid. De cursor is gebonden aan
het leesbeeld, versie, distributie en actuele verlening. De app vervangt de
zichtbare pagina; een verwijdering of blokkade verdwijnt dus ook uit de lijst.
Bij een fout wist het voorbeeld het gedeelde beeld en stopt het volgen.

Live volgen is aan/uit te zetten en stopt als het document verborgen wordt.
Oudere pagina’s en de eigen geschiedenis zetten volgen ook stop, zodat een
nieuwe bijdrage de gekozen leesplek niet overschrijft. Reeds ingevoerde
meldingsredenen worden bij verversen behouden. Er is geen telefoonpush,
onbeperkte stream of garantie dat een eerder gedownloade foto verdwijnt.

## Bewijs en grenzen van oplevering

`test/appstore-media.test.js` beproeft de echte lokale scanner, metadatareiniging,
diskopslag, bevestiging, isolatie, quota, blokkade, moderatie, export, gelijktijdig
intrekken/lezen/wissen en herstel na herstart. Een afzonderlijke storingsproef
controleert dat een stil falende delete en een achtergebleven cache geen
wisontvangst opleveren.

`test/appstore-media-opslag.test.js` gebruikt de echte SQLite- en PostgreSQL-
collectiepoort in afzonderlijke processen. SIGKILL direct na de bestandswrite
laat een bevestigde verwijzing achter; SQL-triggers weigeren afzonderlijk de
reservering, de eindontvangst en de wisontvangst. Een verse procesinstantie leest
de stand, herstelt buiten HTTP en een volgende herstart bevestigt die ontvangst.
Dit bewijst procescrashherstel, geen stroomuitval of herstel van back-ups. De
scanneradministratie is in deze opslagproef een afzonderlijk testregister.

`test/appstore-samen.e2e.js` loopt in de echte browser van kiezen via weigeren en
bevestigen naar een andere live kijker, moderatorinzage, uitinstalleren,
fotodownload en wissen. `test/rtg-dev.e2e.js` toetst dezelfde foto- en
bevestigingsroute in de lokale SDK-omgeving. Een vertraagde echte FileReader
controleert ook annuleren: een late callback van de eerste vraag mag een
volgende geopende vraag niet vrijgeven voor een derde dialoog. Dit zijn lokale proeven;
geen benoeming van een echte beoordelaar of productievrijgave. De extra
regressieproef controleert fotohergebruik bij een privé-naar-openbare release: een
nieuwe openbare bijdrage maakt de eerdere private bijdrage niet openbaar.

De doelomgeving moet haar scanner, encryptiesleutel, opslag, back-up en herstel
zelf kwalificeren. De wisontvangst betreft de aangesloten backend en de lokale
warme cache; andere servercaches, back-ups en bewaartermijnen vragen een
operationele verwijderprocedure. De proceslimieten zijn geen clusterlimieten.
Video, willekeurige servercode, geplande taken van derden en externe
providerkoppelingen zijn niet met deze fotovoorziening opgeleverd.

De afsluitende selectie op 11 december 2026 bevat 338 geslaagde kern-, route-,
contract-, SQL-crash- en SDK-tests en negen geslaagde browserproeven, zonder overslagen.
Daarboven zijn de bestaande media- en Connection-beeldproeven uitgevoerd.
De registers en build zijn vernieuwd. De huiscontrole meldt nog verouderde
APPWERKT-bewijzen; die repositorybrede releasekwalificatie wordt hiermee niet
als vernieuwd voorgesteld.

De elf mediaproeven zijn bovendien herhaald met de aangesloten ClamAV op
127.0.0.1:3310 (`RTG_MEDIA_CLAM_PROEF=1`, `RTG_CLAMD_HOST` en
`RTG_CLAMD_PORT`). Ook die selectie slaagt. Dit bevestigt de lokale aansluiting;
het vervangt geen controle van de uiteindelijke productie-installatie.
De fotodialoog en celknoppen gebruiken de centrale dialoog-, veld- en
knopcomponenten. De mobiele controle op 390 px heeft geen horizontale overloop.

De PostgreSQL-proef staat ook in `scripts/lib/pg-toetslijst.js`. Zonder een
expliciete `RTG_APP_MEDIA_PG_URL` maakt de proef met `DATABASE_URL` of `PG_URL`
een eigen wegwerpdatabase en verwijdert die weer. De voor deze oplevering
aangeleverde aparte proefdatabase is na de laatste meting verwijderd.

De lokale algemene norm is nog niet gehaald: er blijven ongedekte routebewijzen,
bestaande dubbele functienamen, niet gemuteerde tests en registers uit een nog
niet vastgelegde werkboom. Deze werklijn introduceert geen nieuwe groep dubbele
functienamen (HEAD en werkboom beide 189). De megataak verwerkt deze uitbreiding
in de gezamenlijke kandidaat en moet de route-, mutatie- en releasebewijzen
op die exacte bron vernieuwen. De norm is hiervoor niet verlaagd.

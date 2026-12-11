# Gedeelde inhoud in een RTG-app

Uitwerking van de vervolgstap van 11 december 2026: een app van een deelnemer
of externe uitgever kan nu een eigen ruimte met gedeelde tekst hebben. De
App Store blijft eigenaar van deze gegevens; de Salon, het Leerhuis en de
identiteitskluis worden niet als opslag voor derdencode gebruikt.

## Wat een gebruiker werkelijk kan doen

1. De beoordeelde app installeren en `samen.deelnemen` voor `samen-bouwen`
   verlenen. Zonder dit recht werkt een app met haar overige rechten verder.
2. Een tekstvoorstel maken. Het voorstel is nog niet zichtbaar voor anderen.
3. In de RTG-gastheer de exacte tekst, doelgroep en kopieerbaarheid bekijken.
   Annuleren verwijdert het eigen voorstel en maakt de gereserveerde ruimte
   vrij. Bevestigen publiceert exact het opgeslagen voorstel.
4. Bijdragen lezen, melden en auteurs binnen deze app blokkeren. Melden,
   blokkeren en wissen vragen ook een bevestiging buiten de cel. De app kan
   die bevestiging niet zelf geven of overslaan.
5. Een moderator geeft een gemotiveerd besluit. De melder krijgt de uitkomst;
   de auteur ziet de reden en kan tegen verbergen bezwaar maken.
6. Een andere bevoegde persoon behandelt het bezwaar. Een persoonlijke maker
   zonder tweede moderator kan daardoor via het bestaande RTG-kantoor verder.
7. Via Mijn gedeelde inhoud de eigen historie volgen, exporteren en wissen,
   ook na intrekking van de app, toegangsverlies of het verwijderen van de
   installatie. Wissen van alle appinhoud omvat ook de eigen gedeelde bijdragen.
   Ook alleen een achtergebleven voorstel of blokkade houdt die uitgang vindbaar.
   Niet bevestigde voorstellen zijn uitsluitend voor de auteur zichtbaar en
   kunnen daar worden verwijderd.

Het publiek ziet een willekeurig auteurshandvat binnen één app, geen account-
sleutel. De uitgever ziet geen melderidentiteiten of privéopslag. Een naam die
een gebruiker zelf in zijn tekst schrijft is wel gedeelde inhoud; het ontbreken
van toegang tot de identiteitskluis maakt zulke zelf geschreven tekst niet anoniem.

## Private distributie en actuele bevoegdheid

Iedere lees- en schrijfaanroep controleert opnieuw de live app, installatie,
geverifieerde verlening en private toegang. Een voorstel is tien minuten geldig
en gebonden aan de auteur, release, installatie, versie van de toestemming en
uitnodiging. Andere inhoud met dezelfde verzoeksleutel wordt geweigerd.
Een verlopen of gewijzigde binding vraagt een nieuw voorstel; een bevestiging
met de oude binding publiceert niets. Bewust herhalen vindt dezelfde bijdrage.
Wissen laat een minimale herhaalmarkering achter, zodat een oude aanvraag geen
gewiste inhoud terugbrengt.

Een private bijdrage blijft private inhoud wanneer een latere apprelease
openbaar wordt: zij verdwijnt uit de gedeelde lijst en blijft via de eigen
uitgang bereikbaar. Bij private distributie is de groep de huidige en toekomstige
toegelaten gebruikers van die app; dat staat in de bevestiging. Deze eerste
voorziening maakt geen subgroepen of privésessies binnen een openbare app.

Blokkeren werkt in beide richtingen binnen dezelfde app. Een moderator kan
verborgen inhoud beoordelen, maar nooit een gewiste tekst terughalen. Het
herstellen van inhoud verandert geen private uitnodiging of appmachtiging.

## Contract voor bouwers

Het uitgeversbureau biedt **Samenwerkingsapp bouwen**. Hetzelfde voorbeeld is
beschikbaar via `rtg new mijn-app --samen`. `rtg dev` gebruikt de werkelijke
gedeelde-inhoudmotor met een duidelijk synthetisch lid en tijdelijke opslag.
Het is geen proef met twee onafhankelijke mensen; daarvoor dient de echte
App Store-route. Het voorbeeld vraagt geen netwerktoegang of eigen server.

| Methode | Resultaat |
|---|---|
| `samen.lijst` | Begrensde lijst; `id` voor één zichtbare bijdrage, `voor` voor oudere pagina's en `na` voor een wijzigingscontrole |
| `samen.voorstel` | Exact tekstvoorstel met vaste `verzoekId`; de gastheer vraagt bevestiging en geeft `geplaatst` terug |
| `samen.mijn` | Eigen bijdragen, niet bevestigde voorstellen, meldingsuitkomsten en blokkades |
| `samen.meld` | Een melding per gebruiker per bijdrage, met een concrete reden |
| `samen.blokkeer` | Blokkade van een appgebonden auteur zetten of opheffen |
| `samen.wis` | Alleen de eigen bijdrage wissen |

De apart geauthenticeerde RTG-bevestiging is geen SDK-methode. Een zelf
meegestuurde `rtgBevestigd` in een celbericht omzeilt de gastheer niet. De
rechtstreekse HTTP-API vraagt een eigen ledensessie; de cel heeft geen toegang
tot die sessie en kan deze deur niet rechtstreeks benaderen.

`rtg sdk` en de naslag lezen hetzelfde contract. `samen.voorstel` staat voor
automatische herhaling op `hooguitEens`: een time-out is geen toestemming om
opnieuw een dialoog te openen. Een bouwer kan de eigen uitkomst opvragen en
daarna bewust met dezelfde verzoeksleutel hervatten.

De lijst is een actuele pagina, geen append-only stroom. Na een wijziging moet
de app haar zichtbare lijst vervangen, zodat gewiste of verborgen tekst
verdwijnt. `samen.wacht` voegt begrensd live volgen toe. Het voorbeeld heeft daarnaast een
verversknop en oudere pagina’s. Zie `docs/appstore-media-en-live.md` voor foto’s,
het volledige wisproces en de afgedwongen livegrenzen.

## Opslag, grenzen en herstel

De afgedwongen grenzen komen uit `server/kern/appstore/samen.js`: 4096 bytes
per tekst, 30 bijdragen per pagina, 100 bijdragen per lid en 2000 per app,
100 open voorstellen waarvan maximaal vijf per lid, 1000 meldingen waarvan
maximaal vijftig per lid, en 100 blokkades per lid. Herhaalmarkeringen tellen
mee in het bijdragebudget. Dit zijn pilotgrenzen, geen schaalclaim.

De gegevens staan bij dezelfde app in de bestaande database. De lokale
herstartproef schrijft die staat naar disk, bouwt een nieuwe motor uit de
opgeslagen bytes en leest dezelfde inhoud terug. Zij bewijst geen productie-
back-up, herstel van meerdere servers of beschikbaarheid van een objectstore.

Wissen maakt de tekst en bijbehorende inhoudelijke behandeling onleesbaar in
de app. Minimale identifiers, herhaalhashes en besluitgegevens blijven bestaan
voor consistentie en bewijs. Een zelf gedownloade export en kopieën die andere
mensen al maakten verdwijnen hierdoor niet. Het inkoopdossier zegt dat nu
expliciet; het belooft niet langer dat gedeelde inhoud onmogelijk een tweede
kopie kan hebben.

## Lokale verificatie op 11 december 2026

338 kern-, route-, contract- en SDK-tests slagen in de selectie
`test/appstore*.test.js`, `test/leerhuis*.test.js`, `test/mutatiecontract.test.js`,
`test/rtg.test.js`, `test/naslag.test.js` en `test/brugklant.test.js`.
De SQL-proeven draaiden daarbij met een apart beschikbare PostgreSQL-database;
zonder die aansluiting wordt de PG-proef zichtbaar overgeslagen. De aanvullende
privacyregressie is na de hoofdselectie afzonderlijk groen gemeten.
De tien gedeelde-inhoudproeven omvatten gewijzigde toestemming, vervallen
voorstellen, versie- en installatiebinding, appisolatie, private inhoud,
moderatie, onafhankelijk bezwaar, quota, herstart, export en wissen.

Negen browserproeven slagen in `test/appstore.e2e.js`,
`test/appstore-prive.e2e.js`, `test/appstore-samen.e2e.js`,
`test/leerhuis-scherm.e2e.js`, `test/leerhuis-werk.e2e.js` en
`test/rtg-dev.e2e.js`. De gedeelde-inhoudproef gebruikt de echte cel, afzonderlijke
gebruikers, het uitgeversbureau en het kantoor. Zij controleert weigeren en
bevestigen, melden, verbergen, bezwaar, herstel, een werkelijk gedownloade export
en wissen na het verwijderen van de installatie. Een door de app vervalste
bevestigingsvlag slaat de RTG-dialoog niet over.

Deze selecties hebben geen overgeslagen toetsen. Dit is geen uitslag van de
hele repositorysuite of een onafhankelijke kwalificatie van de productieomgeving.
De build en statische huiscontrole slagen. De huiscontrole meldt nog 912
vervallen APPWERKT-bewijzen in de repository; deze lokale uitbreiding vernieuwt
die brede productie- en releasekwalificatie niet.

## Wat nog niet is opgeleverd

- Videobijdragen. PNG/JPEG-foto’s, controle, eigen export en gecontroleerd wissen
  zijn inmiddels gebouwd; zie `docs/appstore-media-en-live.md`.
- Willekeurige servercode, geplande taken van derden en externe koppelingen.
  Het duurzame achtergrondwerk voor mediaherstel en wissen is wel gebouwd.
- Onbeperkte realtime kanalen, gedeelde documentbewerking en onbeperkte opslag.
  Begrensd live volgen via long polling is wel gebouwd.
- Productiecapaciteit, onafhankelijke operationele beoordeling, deployment en
  de eerste echte externe maker. De bestaande releasepoorten blijven gelden.

Dit is de eerste werkende gedeelde runtimevoorziening uit het grotere plan.
De lokale proeven gebruiken testidentiteiten en een testscanner. Zij zijn geen
bewijs voor een live opleiding of een sociaal platform op Instagram-schaal.

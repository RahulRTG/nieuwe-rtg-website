'use strict';
/* WAARVOOR gebruikt dit huis cryptografie die een kwantumcomputer breekt, of die
   nu al verouderd is? Dit deel wordt met de hand bijgehouden.

   scripts/lib/crypto-inventaris.js ziet DAT er ergens RSA staat. Wat dat
   betekent ziet een lezer van broncode niet: een RSA-sleutel om een back-up open
   te maken en een RSA-sleutel om een DKIM-kop te tekenen zijn voor een migratie
   twee verschillende dingen. Dat oordeel staat hier, en alleen hier.
   scripts/cryptografie.js legt het naast wat de inventaris vindt en schrijft
   CRYPTOGRAFIE.json. Dat bestand wordt overschreven, dit bestand nooit.

   EEN REGEL
     id          korte naam, uniek
     doel        waar het voor is, en wat er stukgaat als het breekt
     paden       bestanden, zonder extensie. Een pad dekt ook wat ervan is
                 afgesplitst: `server/lib/tls` is tls.js, tls-beleid.js en een map
                 tls/. Zo blijft de regel staan als een bestand wordt geknipt.
                 Een map vol bronnen is geen pad (zie de poort); met extensie is
                 het alleen dat bestand, zoals `public/apps/app-main.js` naast een
                 map app-main/ met meer dan honderd bronnen.
     dekt        precies welke algoritmen, eindpunten of niet opgeloste
                 aanroepen. Een ander algoritme in hetzelfde bestand is niet
                 gedekt, en dat is de bedoeling.
     dreiging    uit DREIGINGEN; meer dan een mag
     fase        uit FASEN
     gebondenAan welk protocol van buiten het vastlegt (verplicht bij GEBONDEN)
     naast       de post-kwantumhelft die er dan ook moet staan (bij hybride)
     bewijs      de proef die laat zien dat beide helften verplicht zijn (idem)
     actie       wat er moet gebeuren, of waarom niets

   EEN REGEL TOEVOEGEN IS EEN BESLUIT. Hij zegt: dit gebruik kennen we, en we
   weten wat ermee moet. Er is geen regel voor "alles onder scripts" en er komt er
   geen: dan zegt de poort niets meer. Verdwijnt een gebruik, dan zakt de poort
   ook, tot de regel mee verdwijnt; anders is de volgende keer onzichtbaar.

   WIE DIT SCHREEF. De eerste versie (22 december 2026) is door een AI-agent
   opgesteld, uit een audit en met elke regel naast de code gelegd. Een mens met
   verstand van cryptografie heeft hem nog niet beoordeeld. */

/* Een aanroep met een asymmetrische sleutel waarvan het type niet in de bron
   staat. Hij telt mee, want anders is `crypto.sign(null, data, sleutel)` met een
   RSA-sleutel uit een bestand de weg om de poort heen. */
const ONBEKEND = 'asymmetrisch, type niet opgelost';

const DREIGINGEN = Object.freeze({
  HNDL: 'nu opnemen, later ontsleutelen: wat vandaag wordt onderschept of gekopieerd, is leesbaar zodra de bescherming eromheen breekt',
  VERVALSING: 'later namaken: wie de geheime sleutel uit de publieke berekent, tekent alsof hij RTG, een lid of een leverancier is',
  GEBONDEN: 'een protocol van buiten bepaalt het algoritme; RTG kan het niet in zijn eentje vervangen',
  GEEN: 'geen beveiliging: een cachesleutel, een naam of een kenmerk'
});

const FASEN = Object.freeze({
  hybride: 'naast de klassieke helft staat een post-kwantumhelft, en beide zijn verplicht',
  gepland: 'klassiek of verouderd, of een hybride die klassiek ook nog toelaat; `actie` zegt wat er moet gebeuren',
  gebonden: 'blijft zoals het is tot het protocol verandert; `actie` zegt wat RTG er wel aan doet',
  uitgefaseerd: 'wordt niet gebruikt en mag niet terugkomen; een treffer laat de poort zakken'
});

const INDELING = [
  { id: 'eap-herstel-ondertekening', fase: 'gepland', dreiging: ['VERVALSING'],
    doel: 'Afzonderlijke gepinde rollen tekenen EAP-herstelberichten en checkpoints; de toepassing mag zichzelf geen herstelvrijgave geven.',
    paden: ['scripts/eap-witness.js', 'scripts/lib/eap-trust-anchor-store.js', 'scripts/lib/eap-witness-store.js',
      'server/kern/stuur/eap/trust-anchor.js', 'server/lib/eap-recovery-signature.js'],
    dekt: ['Ed25519', ONBEKEND],
    actie: 'Bestaande Node/OpenSSL-handtekeningen behouden. Onafhankelijke sleutelbewaring en productiekwalificatie zijn nog vereist; geen hybride of post-kwantumgarantie. Een toekomstige standaardmigratie vereist versiebeheer en interoperabiliteitsproeven.' },

  /* ------------------------------------------------------------- de back-up */
  { id: 'backup-envelop', fase: 'hybride', dreiging: ['HNDL'],
    doel: 'De versleutelde back-up. De RSA-omslag zit in een ML-KEM-1024-omslag, met de bedoeling dat wie een kopie wil lezen beide moet breken.',
    paden: ['scripts/docker/backup'],
    dekt: ['RSA', 'RSA-OAEP', ONBEKEND], naast: ['ML-KEM-1024'], bewijs: 'scripts/backupcontainerproef.js',
    actie: 'De samenstelling laten beoordelen door een onafhankelijke cryptograaf; dat is nog niet gebeurd.' },
  { id: 'backup-handtekening', fase: 'hybride', dreiging: ['VERVALSING'],
    doel: 'De handtekening onder het manifest (Ed25519 en ML-DSA-87) en onder het sleutelregister (Ed25519 en SLH-DSA-SHA2-256s).',
    paden: ['scripts/docker/backup', 'scripts/backupcontainerproef'],
    dekt: ['Ed25519', ONBEKEND], naast: ['ML-DSA-87', 'SLH-DSA-SHA2-256s'], bewijs: 'scripts/backupcontainerproef.js',
    actie: 'Geen wijziging in de code. De sleutelceremonie is een handeling van de eigenaar.' },
  { id: 'backup-klassiek', fase: 'gepland', dreiging: ['HNDL'],
    doel: 'De envelop van voor de hybride: alleen RSA. backup.sh maakt hem nog bij RTG_BACKUP_ENVELOP=klassiek en herstel.sh opent hem op uitdrukkelijk verzoek.',
    paden: ['scripts/docker/backup', 'scripts/docker/herstel', 'scripts/docker/controle'],
    dekt: ['RSA', ONBEKEND],
    actie: 'Na de sleutelceremonie het maken uitzetten. Openen moet blijven kunnen zolang er zulke sets zijn. Een kopie die al buiten ligt, is niet meer te redden en telt als opgenomen.' },

  /* ------------------------------------------------------ TLS: luisteraars */
  { id: 'tls-beleid', fase: 'gepland', dreiging: ['HNDL'],
    doel: 'Het beleid dat bepaalt welke sleuteluitwisseling elke eigen deur en elke eigen client spreekt: X25519MLKEM768 en zijn zusters voorop, met de klassieke krommen erachter voor wie het niet anders kan.',
    paden: ['server/lib/tls-beleid', 'server/lib/tls-uitkomst'],
    dekt: ['TLS (rol niet opgelost)', 'X25519', 'P-256', 'P-384', 'ECDH', 'DH', 'TLS 1.2 met (EC)DHE'],
    actie: 'RTG_TLS_BELEID=eis op de voordeur zodra bijna elke bezoeker hybride kan; dat is een besluit van de eigenaar, want oudere toestellen komen er dan niet meer in. De klassieke lijst en RTG_TLS_MIN=1.2 vervallen daarna. Lijnen tussen eigen diensten staan nu al op alleen hybride.' },
  { id: 'tls-voordeur', fase: 'gepland', dreiging: ['HNDL'],
    doel: 'De HTTPS-voordeur, de aparte HTTP/2-server en de lokale deur voor telefoons. Hier gaan wachtwoorden, sessies en identiteitsbewijzen doorheen.',
    paden: ['server/lib/tls', 'server/lib/http2', 'server/trio'],
    dekt: ['TLS-server', 'TLS (rol niet opgelost)'],
    actie: 'Alle drie volgen server/lib/tls-beleid.js: TLS 1.3 als vloer en hybride voor elke client die het kan. Een server ziet in Node niet wat er is afgesproken; wie wil weten hoeveel bezoekers nog klassiek binnenkomen, meet dat aan de rand.' },
  { id: 'tls-zonder-voorwaartse-geheimhouding', fase: 'uitgefaseerd', dreiging: ['HNDL'],
    doel: 'TLS 1.2 waarbij de sessiesleutel met de RSA-sleutel van de server wordt verstuurd: wie die sleutel later heeft, leest alles terug.',
    paden: ['server/lib/tls'],
    dekt: ['TLS 1.2 met RSA-sleuteltransport'],
    actie: 'Geen: geen enkele suitelijst in server/lib/tls-beleid.js laat dit toe, en hij hoort het niet terug te krijgen voor een oude client.' },
  { id: 'post-ontvangen', fase: 'gepland', dreiging: ['HNDL'],
    doel: 'De eigen IMAP-poort en de poort waarop andere mailservers post afleveren.',
    paden: ['server/imap-server', 'server/smtp-in-server'],
    dekt: ['TLS-server'],
    actie: 'Beide volgen het TLS-beleid, met hybride als voorkeur. Op poort 25 nooit eisen: een server die het niet kan, levert dan niet of onversleuteld af. De mailpoort (server/kern/mailpoort.js) krijgt haar geheim in een kop mee; een handtekening per bericht laat van een opgenomen sessie niets bruikbaars over.' },
  { id: 'turn-relay', fase: 'gepland', dreiging: ['HNDL'],
    doel: 'De TURN-relay (coturn) over TLS, en de proefclient die hem narekent.',
    paden: ['docker-compose.turn', 'scripts/turn/maak-config', 'scripts/mac/turn', 'server/kern/rtc/turnclient'],
    dekt: ['TLS door coturn', 'TLS-client'],
    actie: 'TLS 1.2 uitzetten en een hybride groep vooraan zetten via de OpenSSL-instelling van het image. Eerst nagaan of het vastgezette image dat kan. Nooit alleen hybride: dan vallen browsers uit.' },
  { id: 'anker-ontvanger', fase: 'hybride', dreiging: ['HNDL'],
    doel: 'De ankerontvanger op de tweede machine, als hij de TLS zelf doet. De enige beller is de app.',
    paden: ['scripts/ankerontvanger'],
    dekt: ['TLS-server'],
    naast: ['X25519MLKEM768'],
    bewijs: 'test/turn-anker.test.js',
    actie: 'Zo laten: de ontvanger weigert elke lijn zonder hybride groep, en de app belt ook niet anders.' },
  { id: 'cloudflare-tunnel', fase: 'gepland', dreiging: ['HNDL'],
    doel: 'De tunnel van de Mac-opstelling. Al het verkeer van buiten loopt erdoor; de sleuteluitwisseling is van cloudflared.',
    paden: ['scripts/mac/tunnel'],
    dekt: ['TLS door cloudflared'],
    actie: 'De post-kwantumstand van cloudflared aanzetten en na de installatie in zijn logboek nakijken welke groep hij gebruikt. Wat een bezoeker met Cloudflare afspreekt, bepaalt RTG hier niet.' },

  /* ----------------------------------------------------- TLS: uitgaand */
  { id: 'eigen-client', fase: 'gepland', dreiging: ['HNDL', 'VERVALSING'],
    doel: 'De ene client achter bijna alles wat RTG zelf opbelt. Met `intern`: zaakdoos naar cloud, ankers naar hun bewaarplek, de motor, de sonde, de Rust-plancontrole en de EAP-herstelgetuige; die lijn is hybride of er is geen lijn. Met `extern`: identiteitsproviders, KVK, regelbronnen, spraakmodel en gereedschap; daar beslist de ander mee en meldt het log een klassieke lijn.',
    paden: ['server/lib/haal'],
    dekt: ['TLS-client'],
    actie: 'Houd RTG_TLS_INTERN_VOORKEUR leeg: elke host daarin mag terugvallen. Een opdracht aan de zaakdoos en een regeltabel van RTG zelf horen daarnaast getekend te zijn, zodat hun echtheid niet aan het certificaat hangt.' },
  { id: 'noodserver', fase: 'gepland', dreiging: ['HNDL'],
    doel: 'De noodserver die verkeer naar de hoofdserver doorgeeft: beide kanten zijn van RTG.',
    paden: ['server/nood'],
    dekt: ['TLS-client'],
    actie: 'De lijn is alleen hybride, tenzij de host in RTG_TLS_INTERN_VOORKEUR staat. Die uitzondering leeg houden.' },
  { id: 'beheerde-operationele-sleutels', fase: 'gepland', dreiging: ['HNDL'],
    doel: 'Bestaande operationele sleutels uitsluitend via geverifieerde TLS uit OpenBao Transit laden.',
    paden: ['scripts/lib/beheerde-sleutels'], dekt: ['TLS-client'],
    actie: 'TLS 1.3 en certificaatcontrole zijn verplicht. Productiehost, workload identity en herstel blijven te kwalificeren; geen claim van hybride kanaalbescherming.' },
  { id: 'database-en-redis', fase: 'gepland', dreiging: ['HNDL'],
    doel: 'De verbinding met PostgreSQL en Redis over TLS, en de keuring van het CA-bestand daarvoor.',
    paden: ['server/pgwire/tls-verbinding', 'server/pgwire/transport', 'server/redis'],
    dekt: ['TLS-client', ONBEKEND],
    actie: 'Voor PostgreSQL `tlsbeleid=hybride` in DATABASE_URL zetten zodra de databaseserver een hybride groep kent; de meegeleverde postgres:16 kan het niet en hoort op het interne netwerk te blijven. Redis kiest hybride als de server het kan; eisen kan daar nog niet.' },
  { id: 'leveranciers', fase: 'gepland', dreiging: ['HNDL'],
    doel: 'Verbindingen naar diensten van anderen met een eigen client: betalen, adressen, taalmodellen, objectopslag, schoolkoppelingen, storingsmeldingen, de identiteitsprovider en de pushdienst.',
    paden: ['server/lib/http', 'server/sso/haal', 'server/media/s3', 'server/school/webhook', 'server/storingen/bezorg', 'server/webpush'],
    dekt: ['TLS-client'],
    actie: 'Hybride staat voorop en een klassieke lijn komt per host in het log; de dienst bepaalt of hij het kan. Wat jaren geheim moet blijven, hoort niet naar een dienst die het niet kan.' },
  { id: 'pqc-meting', fase: 'gepland', dreiging: ['GEEN'],
    doel: 'De prestatiemeting zet klassiek met opzet naast hybride, met wegwerpsleutels op de eigen machine. Er gaat niets van RTG overheen.',
    paden: ['scripts/pqc-meting'],
    dekt: ['TLS-server', 'TLS-client', 'Ed25519', 'RSA', 'RSA-OAEP'],
    actie: 'Weghalen als er geen klassieke kant meer is om mee te vergelijken.' },
  { id: 'eigenaar-claim', fase: 'gepland', dreiging: ['HNDL'],
    doel: 'De eerste aanmelding van de eigenaar, tegen de server op dezelfde machine.',
    paden: ['scripts/eigenaar-claim'],
    dekt: ['TLS-client'],
    actie: 'Binnen een host is dit geen lek. Draait het ooit tegen een andere host, dan hoort het de eigen client met `intern` te gebruiken.' },
  { id: 'post-versturen', fase: 'gepland', dreiging: ['HNDL'],
    doel: 'Uitgaande post, naar de smarthost of rechtstreeks naar de ontvangende server, en de brug die inkomende post van SES aan RTG doorgeeft.',
    paden: ['server/smtp', 'infra/aws-ses/template'],
    dekt: ['TLS-client'],
    actie: 'TLS bij de smarthost is in productie verplicht, met hybride voorop. De ontvangende server beslist mee, en MTA-STS en DANE ontbreken nog. Daarom geen geheimen of identiteitsgegevens in de tekst van een mail.' },
  { id: 'tls-meting', fase: 'gepland', dreiging: ['HNDL'],
    doel: 'De proeven die de eigen voordeur van buiten meten, ook met een handdruk die alleen hybride groepen aanbiedt.',
    paden: ['scripts/lib/publieke-tls-proef', 'scripts/lib/hybride-handdruk', 'scripts/rand', 'scripts/sonde'],
    dekt: ['TLS-client'],
    actie: 'De proef tegen het echte domein draaien na elke wijziging aan tunnel, CDN of proxy: daar geldt het beleid van de code niet. Niet in de gezondheidscontrole van de container: dan wordt een beleidsfout een storing.' },

  /* ------------------------------------------------ protocollen van buiten */
  { id: 'webrtc', fase: 'gebonden', dreiging: ['HNDL', 'GEBONDEN'],
    doel: 'Bellen, meekijken, noodbeeld en bestanden van toestel naar toestel. De browsers spreken de sleutel onderling af (DTLS-SRTP).',
    paden: ['public/apps/app-main.js', 'public/apps/backoffice.js', 'public/apps/foundation/gezin-rt', 'public/apps/foundation/vrienden',
      'public/apps/meet/kamer', 'public/apps/podium', 'public/apps/theater', 'public/shared/clipdeler', 'public/shared/connection-communication',
      'public/shared/schoolbel', 'public/shared/servicebel', 'public/shared/teamcall', 'scripts/lib/relaygesprek'],
    dekt: ['WebRTC'], gebondenAan: 'WebRTC (DTLS-SRTP, RFC 8827) en de browser van beide deelnemers',
    actie: 'Per browserversie nameten welke groep DTLS afspreekt. Een extra laag met WebCrypto kan, maar is een apart ontwerp en een besluit; er komt geen zelfbedachte versleuteling bovenop.' },
  { id: 'passkeys', fase: 'gebonden', dreiging: ['VERVALSING', 'GEBONDEN'],
    doel: 'Inloggen en een zware handeling bevestigen met een passkey. De authenticator kiest de handtekening: ES256, EdDSA of RS256.',
    paden: ['public/apps/app-main.js', 'public/shared/accountdeur', 'public/shared/kantoordeur',
      'public/shared/passkey', 'public/shared/passkeymaak', 'server/webauthn/cbor'],
    dekt: ['WebAuthn', 'P-256', 'EC', 'RSA', 'Ed25519', 'OKP', ONBEKEND],
    gebondenAan: 'WebAuthn en wat authenticators uitgeven',
    actie: 'De controle klaarzetten voor ML-DSA en bij elke opgeslagen sleutel vastleggen welk algoritme hij is. Tot authenticators het uitgeven, kan een zware handeling een tweede factor naast de passkey vragen.' },
  { id: 'webpush', fase: 'gebonden', dreiging: ['HNDL', 'GEBONDEN'],
    doel: 'Pushmeldingen: de tekst wordt voor het toestel versleuteld (ECDH P-256) en de afzender bewijst zich met ES256 (VAPID).',
    paden: ['server/webpush', 'public/apps/app-main.js', 'public/shared/realtime'],
    dekt: ['Web Push', 'ECDH', 'P-256', 'EC', 'ES256', 'ECDSA', ONBEKEND],
    gebondenAan: 'RFC 8291 (versleuteling) en RFC 8292 (VAPID)',
    actie: 'De tekst van een melding arm houden; het bericht zelf staat in de app. De inhoud is de enige knop die RTG hier heeft.' },
  { id: 'publieke-ca', fase: 'gebonden', dreiging: ['VERVALSING', 'GEBONDEN'],
    doel: 'Certificaten van een publieke CA voor de voordeur en de relay: de accountsleutel, de aanvraag en de sleutel van het certificaat.',
    paden: ['server/lib/acme', 'server/lib/tls-acme', 'server/lib/jws', 'scripts/turn/cloudinit', 'scripts/turn/anker-init', 'scripts/mac/turn'],
    dekt: ['EC', 'RSA', 'ES256', 'RS256', 'ECDSA', 'TLS door certbot', ONBEKEND],
    gebondenAan: 'ACME (RFC 8555) en wat een publieke CA ondertekent',
    actie: 'Kort geldige certificaten en bij elke uitgifte een nieuwe sleutel. De keuze van het algoritme op een plek zetten, zodat een nieuw type een gegeven is zodra een publieke CA het uitgeeft. Dit raakt de echtheid van de server en niet de geheimhouding van het verkeer.' },
  { id: 'inloggen-via-provider', fase: 'gebonden', dreiging: ['VERVALSING', 'GEBONDEN'],
    doel: 'Inloggen met het account van de eigen organisatie. RTG controleert de handtekening van de identiteitsprovider (OpenID Connect en SAML).',
    paden: ['server/sso/jwt', 'server/sso/saml/handtekening', 'server/routes/techniek/sso'],
    dekt: ['RSA', 'EC', 'P-256', 'RS256', 'ES256', 'RSA-SHA256', 'RSA-SHA384', 'RSA-SHA512', 'RSA-PSS', 'ECDSA-SHA256', 'ECDSA-SHA384', ONBEKEND],
    gebondenAan: 'de identiteitsprovider van de klant (OpenID Connect, SAML 2.0)',
    actie: 'Per koppeling vastleggen welke algoritmen mogen, zodat een overstap niet met een vervalst antwoord is terug te draaien. OpenID Connect krijgt ML-DSA erbij zodra providers het gebruiken; voor SAML is ons nog geen vastgelegde naam bekend.' },
  { id: 'saml-met-sha1', fase: 'uitgefaseerd', dreiging: ['VERVALSING'],
    doel: 'SAML-handtekeningen op SHA-1, zoals oudere providers ze sturen.',
    paden: ['server/sso/saml'],
    dekt: ['SHA-1', 'RSA-SHA1', 'ECDSA-SHA1', 'DSA'],
    actie: 'Geen. De lijst in server/sso/saml/handtekening.js weigert ze, ook voor een provider die erom vraagt.' },
  { id: 'dkim', fase: 'gebonden', dreiging: ['VERVALSING', 'GEBONDEN'],
    doel: 'De DKIM-handtekening onder uitgaande post, van RTG zelf en van SES.',
    paden: ['server/dkim', 'infra/aws-ses/template'],
    dekt: ['RSA', 'RSA-SHA256'],
    gebondenAan: 'DKIM (RFC 6376) en wat ontvangende servers controleren',
    actie: 'De ondergrens naar 2048 bits en de sleutel periodiek vervangen onder een nieuwe selector. Een DKIM-oordeel is nooit het enige bewijs van herkomst.' },

  /* ----------------------------------------------------------- handtekeningen */
  { id: 'hybride-handtekening', fase: 'hybride', dreiging: ['VERVALSING'],
    doel: 'De ene plek waar Ed25519 en ML-DSA-87 samen onder een stuk staan. Het auditanker tekent alleen zo; de releaserollen doen het zodra hun tweede anker er is.',
    paden: ['server/lib/hybride-handtekening'],
    dekt: ['Ed25519', ONBEKEND], naast: ['ML-DSA-87'], bewijs: 'test/hybride-handtekening.test.js',
    actie: 'De samenstelling laten beoordelen door een onafhankelijke cryptograaf. De sleutels van het auditanker maakt de eigenaar (deploy/TRUST.md); tot dan weigert productie op PostgreSQL te starten.' },
  { id: 'releaseketen', fase: 'gepland', dreiging: ['VERVALSING'],
    doel: 'De drie vaste sleutels waarmee een build, een bewijsstuk en een promotie worden getekend, en die van de externe meetpartij. Wie ze namaakt, brengt eigen code als RTG-release naar buiten.',
    paden: ['deploy/release-sleutel', 'deploy/evidence-sleutel', 'deploy/promotie-sleutel', 'server/config/release-trust',
      'scripts/imageherkomst', 'scripts/lib/artefactketen', 'scripts/lib/extern-meter'],
    dekt: ['Ed25519', ONBEKEND],
    actie: 'De code is klaar, de sleutels niet: geen rol heeft een tweede anker, dus alle drie tekenen nog met Ed25519 alleen. De eigenaar maakt per rol een ML-DSA-87-paar en commit de publieke helften samen, voor de eerste uitrol (deploy/TRUST.md). Vanaf dan telt Ed25519 alleen niet meer en is er geen weg terug.' },
  { id: 'code-ophalen', fase: 'gepland', dreiging: ['VERVALSING'],
    doel: 'Nieuwe code ophalen met git, ook voor een Mac in productie. Of die code van RTG is, hangt aan de verbinding (TLS of SSH) en niet aan een handtekening.',
    paden: ['scripts/mac/bijwerken', 'start.sh'],
    dekt: ['TLS of SSH door git'],
    actie: 'Een Mac in productie bijwerken met de ondertekende uitlevering, of voor het samenvoegen de handtekening controleren met de sleutels en de code van de versie die al draait. start.sh is alleen voor de demo.' },
  { id: 'ankerblok', fase: 'gepland', dreiging: ['VERVALSING'],
    doel: 'Het anker van de oudere journalen, de herzegeling na een AVG-wissing en de herstelverklaring, met de ontvanger die ze bewaart.',
    paden: ['server/lib/ankerzegel', 'server/lib/ankerdienst', 'server/lib/ankerherzegelopslag', 'server/lib/ankerherstel',
      'scripts/ankerherstel', 'scripts/ankerontvanger', 'scripts/lib/ankerherstel-ontvanger'],
    dekt: ['Ed25519', ONBEKEND],
    actie: 'Liefst ook deze journalen via het auditanker laten lopen: een uitvoering in plaats van twee. Blijft het blok, dan een tweede handtekening met een eigen zaad en beide sleutels vast bij de ontvanger.' },
  { id: 'zegel', fase: 'gepland', dreiging: ['VERVALSING'],
    doel: 'De RTG Zegel (18+, lidmaatschap, pas), die ook zonder verbinding te controleren is, en de bewijzen tussen eigen diensten met dezelfde sleutel.',
    paden: ['server/lib/zegel', 'server/opzet/zegelroutes', 'public/shared/zegelcheck'],
    dekt: ['Ed25519', ONBEKEND],
    actie: 'Een post-kwantumhandtekening (bij ML-DSA-44 al 2.420 bytes) is te groot voor een QR die een telefoon vlot leest. Daarom de server laten beslissen of hij de zegel zelf uitgaf, en een controle zonder verbinding klassiek noemen. De bewijzen tussen diensten krijgen een eigen sleutel.' },
  { id: 'modelmanifest', fase: 'gepland', dreiging: ['VERVALSING'],
    doel: 'De lijst modellen die op het toestel van een lid mogen draaien.',
    paden: ['public/shared/toestel/manifest', 'scripts/lib/toestelteken', 'scripts/toestel-artefact'],
    dekt: ['Ed25519', ONBEKEND],
    actie: 'Voor de eerste sleutel erbij komt: het algoritme in de getekende velden zetten en modellen die met een release meegaan op hun hash in het releasebewijs opnemen. De lijst met sleutels is nog leeg.' },
  { id: 'naamdeling-publieke-sleutel', fase: 'gepland', dreiging: ['HNDL'],
    doel: 'Afzonderlijke ECDH-naamdecryptiesleutels, aan een toestelchallenge gebonden. Sociale namen gebruiken WebCrypto ECDH/HKDF/AES-GCM; versleutelde herstelbundels blijven bij het lid. Private sleutels blijven buiten de server.',
    paden: ['server/kern/identiteit/toestelsleutels', 'public/shared/toestelsleutel'], dekt: ['ECDH'],
    actie: 'Functionele binding en naamketen worden beproefd; onafhankelijke protocolreview, productieherstel en platformbrede sleutelkwalificatie blijven vereist.' },
  { id: 'sociale-naam-envelopes', fase: 'gepland', dreiging: ['HNDL'],
    doel: 'Sociale namen lokaal versleutelen met aparte accountgebonden WebCrypto-sleutels; herstelbundels verlaten het toestel alleen op verzoek van het lid.',
    paden: ['public/shared/naamdeling'], dekt: ['ECDH', 'P-256', 'EC'],
    actie: 'Bestaande cryptografiemigratie en onafhankelijke protocolreview voor productie. Functionele tests van contextbinding en herstel zijn geen volledige protocolkwalificatie.' },
  { id: 'toestelsleutel', fase: 'gepland', dreiging: ['VERVALSING'],
    doel: 'De sleutel waarmee een toestel bewijst dat een sessie van hem is, en de proefclients die dat nadoen.',
    paden: ['public/shared/toestelsleutel', 'server/kern/identiteit/toestelsleutels', 'scripts/ladder', 'scripts/lib/proeftoestel',
      'scripts/lib/voltooiwereld', 'scripts/lib/voltooi/sessies'],
    dekt: ['ECDSA', 'P-256', 'EC'],
    actie: 'Het algoritme bij de binding vastleggen. Eerste stap is een symmetrisch tweede bewijs, uitgedeeld bij het binden en pas na het beleid op de voordeur; ML-DSA volgt als de browsers het in WebCrypto hebben.' },
  { id: 'interne-ca', fase: 'gepland', dreiging: ['VERVALSING'],
    doel: 'De eigen certificaatautoriteit, nu gebruikt om telefoons de lokale deur te laten vertrouwen, en de bouwer van certificaten.',
    paden: ['server/lib/ca', 'server/lib/x509'],
    dekt: ['EC', 'RSA', 'P-256', 'ECDSA-SHA256', 'RSA-SHA256', ONBEKEND],
    actie: 'De wortel korter laten leven dan de tien jaar van nu en een vervanging kunnen uitrollen. Een ML-DSA-wortel heeft pas zin als het vertrouwende toestel hem kan controleren; tussen eigen diensten kan dat eerder.' },

  /* ------------------------------------------------------- verouderde hashes */
  { id: 'relay-inlog', fase: 'gebonden', dreiging: ['GEBONDEN'],
    doel: 'De tijdelijke inlog voor de TURN-relay en de echtheid van STUN-berichten (HMAC-SHA1), en de sleutel van de proefclient (MD5).',
    paden: ['server/config/turn-credential', 'server/kern/rtc/stunbericht', 'server/kern/rtc/turnclient'],
    dekt: ['SHA-1', 'MD5'],
    gebondenAan: 'STUN en TURN (RFC 5389, RFC 5766) en use-auth-secret van coturn',
    actie: 'Geen. Beide steunen op een geheim en niet op botsingsvrijheid; de inlog geldt hooguit vier uur.' },
  { id: 'totp', fase: 'gebonden', dreiging: ['GEBONDEN'],
    doel: 'De tweede factor met zes cijfers uit een authenticator-app (HMAC-SHA1).',
    paden: ['server/kern/totp'],
    dekt: ['SHA-1'],
    gebondenAan: 'TOTP (RFC 6238) en wat authenticator-apps ondersteunen',
    actie: 'Geen. Een botsing in SHA-1 helpt hier niet; de veiligheid hangt aan het geheim en aan het aantal pogingen.' },
  { id: 'database-md5', fase: 'gepland', dreiging: ['HNDL'],
    doel: 'De md5-aanmelding van PostgreSQL. Een opgenomen antwoord is offline te raden, ook zonder kwantumcomputer.',
    paden: ['server/pgwire/client-auth', 'server/pgwire/transport'],
    dekt: ['MD5'],
    actie: 'De client weigert md5 tenzij require_auth in de verbinding hem noemt, voor een rol die nog een oud wachtwoord heeft. Weghalen zodra geen enkele installatie dat meer nodig heeft.' },
  { id: 'database-kanaalbinding', fase: 'gebonden', dreiging: ['GEBONDEN'],
    doel: 'De tabel die bij het certificaat van de databaseserver de hash voor de SCRAM-kanaalbinding zoekt. Hier wordt niets getekend of gecontroleerd; MD5 en SHA-1 worden SHA-256.',
    paden: ['server/pgwire/scram'],
    dekt: ['RSA-MD5', 'RSA-SHA1', 'RSA-SHA256', 'RSA-SHA384', 'RSA-SHA512', 'ECDSA-SHA256', 'ECDSA-SHA384', 'ECDSA-SHA512', 'Ed25519'],
    gebondenAan: 'tls-server-end-point (RFC 5929) en het certificaat van de databaseserver',
    actie: 'Een regel voor ML-DSA erbij zodra vastligt welke hash PostgreSQL daar gebruikt. Een onbekend algoritme valt nu terug op SHA-256.' },
  { id: 'git-nummers', fase: 'gebonden', dreiging: ['VERVALSING', 'GEBONDEN'],
    doel: 'Een bestand herkennen aan zijn git-nummer (SHA-1) in de bewijsregisters. Ook een commit- of boomnummer waar een bewijsstuk aan hangt, is die SHA-1.',
    paden: ['scripts/lib/bewijsraakvlak'],
    dekt: ['SHA-1'],
    gebondenAan: 'het objectformaat van git',
    actie: 'Waar alleen git-nummers worden vergeleken, ook de SHA-256 vergelijken die het releasebewijs al over de bronbestanden berekent. Wat wordt uitgeleverd, ligt al op SHA-256 vast.' },
  { id: 'kenmerk-met-sha1', fase: 'gepland', dreiging: ['GEEN'],
    doel: 'ETags, namen van brokken op schijf, een afdruk in de meetkop X-RTG-Staat en in het rondeverslag, en het sleutelkenmerk in een certificaat. Een botsing geeft een verkeerde cache of naam en nooit toegang.',
    paden: ['server/db/geheugen', 'server/middleware/blokafsplitsing', 'server/middleware/scriptbundel', 'server/middleware/stijlbundel',
      'server/staatlog', 'server/lib/x509', 'scripts/meetronde'],
    dekt: ['SHA-1'],
    actie: 'Niet los migreren. SHA-256 nemen als het bestand toch verandert; bij server/db/geheugen.js horen de bestaande bestandsnamen dan mee te verhuizen.' }
];

module.exports = { INDELING, DREIGINGEN, FASEN, ONBEKEND };

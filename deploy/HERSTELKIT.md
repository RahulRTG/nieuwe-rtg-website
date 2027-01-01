# Back-upsleutels, sleutelhouders en de herstelkit

Voor de eigenaar en voor wie de server beheert. Hoe de back-up zelf werkt staat in
`PRODUCTION.md`; dit gaat over de sleutels, de mensen, en de kit waarmee een
vreemde beheerder kan herstellen zonder RTG.

In een zin: **de server maakt en ondertekent back-ups, maar kan ze niet openen.**
Openen kan alleen een afgesproken aantal mensen samen. Of een back-up echt is,
bewijst een kaart op papier.

`live:check`, `live:golive` en `live:deploy` weigeren zolang de ceremonie
hieronder niet is gedaan. Er komt nooit stil een klassieke back-up voor in de
plaats.

## 1. Wie wat bewaart

| Wat | Waar | Nooit |
|---|---|---|
| De wortel: twee privesleutels met een wachtzin | offline bij de eigenaar, een tweede exemplaar op een andere locatie | op de server, in de kit, bij de back-ups |
| Een houdersleutel met een wachtzin | op een eigen medium bij die ene persoon | bij een andere houder, op de server |
| De ondertekensleutels (`teken/`) | op de server | bij de back-ups |
| De sleutelmap (`sleutelmap/`) en `backup_public_cert.pem` | op de server, in elke kit, en een kopie bij de wortel | niet geheim |
| De vertrouwenskaart | op papier, bij meer dan een persoon | in de kit of op de server |
| De sleutelset | een eigen medium | bij de back-ups |
| De herstelkit | twee exemplaren, los van de server en van de back-ups | alleen op de server |

Kies minstens drie houders waarvan er twee nodig zijn; zeven is het maximum. Neem
geen twee houders die hetzelfde gebouw, dezelfde baas of dezelfde wachtwoordkluis
delen. Zijn alle houders nodig, dan is een verloren medium het einde van elke
back-up; het gereedschap waarschuwt daarvoor.

## 2. De sleutelceremonie, een keer

Doe dit op een laptop met Docker, niet op de server. Haal eerst het back-upimage op
en trek daarna het netwerk eruit.

```sh
IMAGE='<het back-upimage van de release, met @sha256:...>'
docker pull "$IMAGE"
docker run --rm --network none --entrypoint /usr/local/bin/rtg-backup-controle "$IMAGE" zelftest
```

Werk in een map op het medium waar de wortel gaat wonen. `sleutel` hieronder draait
het gereedschap uit het image, zonder netwerk, met die map als werkmap.

```sh
cd /media/wortel
sleutel() { docker run --rm -it --network none --user "$(id -u):$(id -g)" --tmpfs /tmp:rw,noexec,nosuid \
  -v "$PWD:/werk" -w /werk --entrypoint /usr/local/bin/rtg-backup-sleutel "$IMAGE" "$@"; }
```

**Elke houder** doet dit zelf, op het eigen medium (`cd` daarheen) en met een wachtzin die
alleen hij kent. De twee bestanden met `prive` in de naam verlaten dat medium
nooit.

```sh
sleutel houder anna rtg-houder
```

Van elke houder gaan alleen `naam`, `houder.cert.pem` en `houder.kem.pub` naar het
medium van de ceremonie, bijvoorbeeld in `publiek/anna/`. Dan:

```sh
sleutel ceremonie uit 2 publiek/anna publiek/bob publiek/carla
```

Controleer **meteen** dat de back-ups open kunnen, met een map waarin de media van
twee houders staan. Doe het voor elk tweetal. Dit is het enige moment waarop een
fout nog niets kost.

```sh
sleutel proef-pakket uit/sleutelmap houders
```

Daarna:

1. Druk `uit/VERTROUWENSKAART.txt` af, voor de eigenaar en voor elke houder.
   Vergelijk op elke afdruk de twee getallen met het scherm. Vul er met de hand in waar
   de tweede kit en de tweede back-up liggen en hoe u te bereiken bent. Wie een vervalste
   kit in handen krijgt, heeft dat op dat moment nodig en mag het niet uit de kit halen.
2. Kopieer `uit/wortel/`, `uit/sleutelmap/` en `uit/backup_public_cert.pem` naar het
   tweede exemplaar van het wortelmedium.
3. Breng `uit/sleutelmap/`, `uit/teken/` en `uit/backup_public_cert.pem` naar de
   server, en wis `uit/teken/` op het wortelmedium.

Op de server, in de map van RTG:

```sh
sudo install -d -o 1000 -g 1000 -m 700 .rtg-secrets/backup
sudo cp -R /media/overdracht/sleutelmap /media/overdracht/teken .rtg-secrets/backup/
sudo cp /media/overdracht/backup_public_cert.pem .rtg-secrets/backup_public_cert.pem
sudo chown -R 1000:1000 .rtg-secrets/backup .rtg-secrets/backup_public_cert.pem
```

en in `deploy/live.env`:

```
RTG_BACKUP_KEYS_HOST_DIR=./.rtg-secrets/backup/sleutelmap
RTG_BACKUP_SIGN_HOST_DIR=./.rtg-secrets/backup/teken
RTG_BACKUP_ROOT_IDS=<de regel van de vertrouwenskaart>
RTG_BACKUP_REGISTER_MIN=1
```

`npm run live:check` zegt wat er nog mist, ook als een houder- of wortelsleutel per
ongeluk op de server is beland.

## 3. De eerste keer, en daarna vast ritme

| Wanneer | Wat | Hoe |
|---|---|---|
| Direct na de eerste uitrol | een sleutelset: wat een nieuwe server nodig heeft en met opzet niet in de back-up zit | `npm run live:sleutelset -- /media/sleutelset` (een lege map van gebruiker 1000) |
| Direct daarna, en elk kwartaal | een herstelproef op de eigen gegevens; er stopt niets en er wordt niets overschreven | `RTG_RESTORE_HOLDERS_HOST_DIR=/media/houders npm run live:herstelproef -- <stempel>` |
| Direct daarna, en elk jaar | dezelfde proef met de herstelkit, op een vreemde machine, door iemand die dit nooit deed | hoofdstuk 4 |
| Na elke wissel van appsleutels, sleutelhouders of envelopsleutels | een nieuwe sleutelset | als hierboven; na een wissel van een appsleutel meldt het techniekbord dat de set verouderd is, na een wissel van houders of envelopsleutels niet |
| Na elke wijziging van de sleutelmap, een nieuw back-upimage of een nieuwe PostgreSQL | een nieuwe herstelkit | hoofdstuk 4 |

De back-up loopt elke drie uur en controleert zichzelf: elke ronde de handtekeningen van
alle sets en elke byte van de nieuwste, en de eerste ronde van de dag elke byte van alle
sets hier, van de sets op de andere locatie die hier ook nog staan of de laatste van
hun dag zijn, en de keten van bewijsstukken. Een
mislukte of afwijkende ronde kleurt BAK-02 op het techniekbord rood en gaat via het
alarm van RTG Command naar buiten. De laatste ronde staat in `rtg-backup.stand` naast de
back-ups, en elke ronde in `uitvoeringen/`: een ondertekend stuk dat naar het vorige
verwijst, zodat er niet stil een uit te halen is. Zo leest u de meldingen:

| De ronde meldt | Dat betekent | Wat u doet |
|---|---|---|
| `AFGEKEURD`, met een bestand erbij | dat bestand is beschadigd, weg of veranderd | haal het van de andere locatie; gebeurt het vaker, vervang dan de schijf |
| `heeft geen handtekening en is van NA de sleutelceremonie` | iemand zette een back-up neer die de server niet heeft ondertekend, of er is met opzet een klassieke gemaakt | zoek uit wie dat was; weet niemand het, behandel het dan als een inbraak |
| `INGETROKKEN` | de back-up hoort bij een ingetrokken ondertekensleutel | niets; een herstel weigert hem |
| `off-site-wisproef=wissen-lukte` | de server kan op de tweede locatie wissen, en wie op de server inbreekt dus ook | zet bij die opslag een bewaarslot aan |
| `sleutelset=verouderd` of `sleutelset=ontbreekt` | een nieuwe server kan een deel van de gegevens straks niet lezen | maak een nieuwe sleutelset |
| `een nieuw bewijsstuk komt niet door zijn eigen controle` | de ondertekensleutels en de sleutelmap op de server horen niet bij elkaar | zet ze samen over (hoofdstuk 5) |

De back-up kent `RTG_ENC_KEY`, `RTG_VAULT_KEY`, hun ringen en `RTG_SECRET_KEY` niet; die
staan alleen in de omgeving van de app. `sleutelset=gedekt` gaat dus niet over die sleutels.
De app vergelijkt ze zelf, met controlegetallen die bij het maken van de sleutelset zijn
vastgelegd, en zet de uitslag bij BAK-02. Een sleutelset van voor deze controle heeft die
getallen niet. BAK-02 zegt dan dat er niet vergeleken is; maak een nieuwe. De getallen verraden
een willekeurige sleutel niet. Een zelfbedachte wachtzin is ermee te raden: gebruik altijd
`openssl rand -hex 32`.

Iedereen kan de sets zelf nalopen, met alleen publiek materiaal en zonder iets te
kunnen openen:

```sh
docker run --rm --network none --user 1000:1000 --tmpfs /tmp:rw,noexec,nosuid \
  -v /mnt/rtg-backups:/backups:ro -v "$PWD/.rtg-secrets/backup/sleutelmap:/run/rtg-sleutelmap:ro" \
  -e RTG_BACKUP_KEYS_DIR=/run/rtg-sleutelmap -e RTG_BACKUP_ROOT_IDS='<de regel van de kaart>' \
  --entrypoint /usr/local/bin/rtg-backup-controle "$IMAGE" sets
```

## 4. De herstelkit

De kit is een map met alles om een back-up terug te zetten op een kale
Linux-machine: OpenSSL, PostgreSQL met de extensies, het herstelscript, de publieke
sleutelmap en een handleiding voor iemand die RTG niet kent (`LEESMIJ.md`). Geen
netwerk, geen Docker, geen register.

Maak hem op de laptop van de ceremonie en niet op de server: een gekraakte server
zou u een vervalste kit kunnen laten ondertekenen.

```sh
npm run herstelkit -- --image="$IMAGE" --sleutelmap=/media/wortel/uit/sleutelmap \
  --wortel='<de regel van de kaart>' --uit=/media/kit/rtg-herstelkit
```

De opdracht om hem met de wortel te ondertekenen staat onderaan de uitvoer. Reken de
kit daarna na met de kaart, zoals `LEESMIJ.md` in de kit beschrijft. De kit bevat
**niet**: de vertrouwenskaart (een vervalste kit zou zichzelf dan goedkeuren), een
back-up, de sleutelset of een open privesleutel.

- **Versies.** Elke kit heeft een versie: het tijdstip en het begin van het
  image-ID. Een kit leest alle oudere back-ups, ook de klassieke, maar geen back-up
  uit een nieuwere PostgreSQL. Bewaar elke kit zolang er back-ups uit zijn tijd zijn;
  een oude kit is de terugval als een nieuwe niet blijkt te werken.
- **Keuren kan altijd.** `sudo sh herstel-offline.sh keur` zegt van elke back-up op een
  schijf of hij echt en heel is. Daar is geen sleutelhouder voor nodig.
- **Naar een andere PostgreSQL.** `exporteer` maakt na een herstel een gewoon
  exportbestand. Dat bestand is pas klaar als het is teruggelezen en elke tabel evenveel
  rijen heeft als de database.
- **De kit past niet bij de kaart?** Gebruik hem niet. In elke back-up zit een eigen kopie
  van de sleutelmap, en die zegt wie er gelijk heeft. In de map van de back-ups:

  ```sh
  for s in ed25519 slhdsa256s; do tar -xOf sleutels/<stempel>.sleutels.tar wortel.$s.pub |
    grep -v -e ----- | base64 -d | sha256sum; done
  ```

  Zijn het de getallen van de kaart, dan is de kit vals. Zijn het die van de kit, dan is
  de kaart van een oudere ceremonie of zijn de kit en de back-up allebei vals. Alleen een
  ander exemplaar van de kaart geeft dan uitsluitsel.
- **De proef door een onbekende.** Geef iemand die RTG niet kent alleen de kit, de
  kaart, een back-up, de sleutelset en de houders. Geen uitleg erbij. Wat niet lukt
  of onduidelijk is, is een fout in de handleiding en niet in die persoon.
- **Vastleggen.** Een geslaagde proef met de kit drukt een regel af voor
  `.release/herstelproeven.txt` op de server. Zet hem erin; het techniekbord ziet dan
  dat herstel zonder deze server is bewezen, en hoe lang geleden.

**Wat er niet in zit is de software van RTG zelf.** Is ook GitHub weg, dan is er
zonder eigen kopie geen app om de gegevens in te draaien. Bewaar bij elke release op
hetzelfde soort medium:

```sh
git bundle create rtg-broncode.bundle --all
docker save "$APP_IMAGE" "$IMAGE" -o rtg-images.tar
```

## 5. Wisselen, intrekken en verliezen

Alle opdrachten draaien op het wortelmedium (`cd /media/wortel`), maken een nieuwe map
en laten de oude staan. Zet daarna de nieuwe `sleutelmap/` op de server, met wat er
verder nieuw is, en maak een nieuwe kit. In de nieuwe map staat ook een nieuwe
vertrouwenskaart. De kaart noemt de houders en het minimale registernummer: verandert er
een van die twee, vervang dan alle afdrukken.

**Een houder vertrekt of verliest zijn medium.** De overige houders openen elk pakket
en het wordt verzegeld naar de nieuwe groep:

```sh
sleutel herverpak uit2 uit/sleutelmap uit/wortel houders 2 publiek/bob publiek/carla publiek/dirk
```

De oude groep kan de **oude** sets hiermee nog steeds openen, want bij elke set zit de
sleutelmap van toen. Kan een medium in verkeerde handen zijn, neem dan ook nieuwe
envelopsleutels en laat de oude sets niet langer staan dan nodig:

```sh
sleutel roteer-envelop uit3 uit2/sleutelmap uit/wortel 2 publiek/bob publiek/carla publiek/dirk
```

Nieuw zijn dan `sleutelmap/` en `backup_public_cert.pem`. Doe opnieuw `proef-pakket` en
maak een nieuwe sleutelset.

**De ondertekensleutels** lagen op de server. Vervang ze elk jaar, en altijd na een
inbraak of als de server is vervangen. **Stop eerst de back-up op de server**: wat hij na de
wissel nog met de oude sleutel tekent, geldt straks niet meer, en dan breekt de keten van
bewijsstukken.

```sh
docker stop $(docker ps -q --filter label=com.docker.compose.service=backup)   # op de server
sleutel roteer-teken uit4 uit3/sleutelmap uit/wortel                           # op het wortelmedium
```

Nieuw zijn dan `sleutelmap/` en `teken/`. Zet ze allebei over, met de rechten uit hoofdstuk
2, en pas daarna de back-up weer aan (`docker start` met hetzelfde nummer, of `npm run
live:deploy`). Kijk of de eerstvolgende ronde lukt. Oude sets blijven geldig.

Heeft de klok van de server een keer voorgelopen, dan waarschuwt de back-up dat het vorige
bewijsstuk in de toekomst ligt. Zet de klok goed en laat eerst een ronde lopen; wissel daarna pas.
Dat ene stuk legt vast wanneer de stukken ervoor zijn gemaakt. Zonder zo'n ronde breekt de keten
bij de wissel, en begint u een nieuwe zoals hieronder.

**De keten is gebroken** (`de keten van bewijsstukken breekt` of een afgekeurd stuk in
`uitvoeringen/`). Zoek eerst uit waarom: een wissel zonder te stoppen, of direct na een
klok die voorliep, is onschuldig; een verdwenen stuk kan een inbraak zijn. Een gebroken keten
wordt niet vanzelf heel. Begin een nieuwe en gooi de oude niet weg; hij is het bewijs van wat
er is gebeurd:

1. Stop de back-up, zoals hierboven.
2. Hernoem `uitvoeringen/` in `RTG_BACKUP_HOST_DIR` naar `uitvoeringen-tot-<datum>/`. Doe dat
   ook op de andere locatie. Staat het bewaarslot dat niet toe, dan blijft de controle van
   de keten daar de breuk noemen.
3. Start de back-up. De eerste ronde begint een nieuwe keten.
4. Maak een nieuwe sleutelset. De back-up leest uit de keten welke sleutelset er is, en in de
   nieuwe keten staat er nog geen.

**Een gestolen ondertekensleutel** trekt u daarna in. Zijn ID staat als regel
`teken-klassiek` of `teken-postquantum` in `sleutelmap/sleutelregister`; doe het voor
allebei.

```sh
sleutel trek-in <het hele sleutel-ID> uit5 uit4/sleutelmap uit/wortel
```

Alle sets onder die sleutel worden dan geweigerd, ook die van voor de diefstal: wie de
sleutel had, kon er elke datum op zetten. Het minimale registernummer gaat omhoog.
Vervang alle vertrouwenskaarten en pas `RTG_BACKUP_REGISTER_MIN` aan; zonder dat
nummer telt een oud register, waarin de gestolen sleutel nog meedoet.

**De wortel zelf is weg of gestolen.** Er is dan geen intrekking mogelijk, want de wortel
is wat intrekt. Doe een nieuwe ceremonie, maak een nieuwe kaart en kit, en bewaar de oude
kaart bij de oude back-ups zolang die bestaan.

## 6. Een nieuwe server

De oude is weg. Er is een back-up, de sleutelset, de kaart, genoeg houders, de
broncode en de images.

1. Richt de server in volgens `LIVEGANG.md`, maar sla `live:init`, `motor:init` en de
   ceremonie over: die waarden komen uit de sleutelset. Is het register er nog, haal
   dan de images van de laatste release op, en anders uit uw eigen kopie:

   ```sh
   docker load -i /media/kopie/rtg-images.tar
   docker tag "$APP_IMAGE" rtg-app:live
   docker tag "$IMAGE" rtg-backup:live
   ```

2. Open de sleutelset, met de kit (`geheimen`, zie `LEESMIJ.md`) of met het image. Zet
   `env.productie` neer als `.env.productie`, `live.env` als `deploy/live.env` en de
   overige bestanden in `.rtg-secrets/`. Zet `sleutelmap/` en `backup_public_cert.pem`
   terug vanaf het wortelmedium.
3. Maak nieuwe ondertekensleutels (`roteer-teken`): de oude lagen op de verloren server.
4. Kopieer de set naar `RTG_BACKUP_HOST_DIR`. Op de andere locatie heeft elke set een
   eigen map; de inhoud daarvan hoort bovenin.
5. Zet terug:

   ```sh
   RTG_RESTORE_HOLDERS_HOST_DIR=/media/houders RTG_RESTORE_SLEUTELSET_HOST_DIR=/media/sleutelset \
     npm run live:restore -- <stempel>
   ```

   De geopende set staat tijdens het herstel in 512 MiB werkgeheugen. Is hij groter, dan
   stopt het herstel voordat er iets is aangeraakt en zegt het hoeveel ruimte er nodig is.
   Wijs dan een lege map van gebruiker 1000 aan met `RTG_RESTORE_WORK_HOST_DIR=/pad/op/schijf`.
   Daar staat tijdens het herstel klaartekst, en na afloop niets meer. Gebruik een
   versleutelde schijf: wissen maakt een gewone schijf niet echt leeg.

6. De app heeft `papieren.json` teruggekregen in zijn eigen map; kopieer hem naar
   `RTG_PAPIEREN_HOST_DIR`.
7. Log in als een bestaand lid en kijk of de echte naam zichtbaar is. Alleen dat bewijst
   dat de kluissleutel bij de gegevens hoort.
8. Vervang de wachtwoorden en sleutels van buitendiensten: ze stonden op de verloren
   server.

De stappen zijn los van elkaar beproefd. De hele weg, op een echte tweede server met de
echte images, is nog niet gelopen; doe dat voor de eerste livegang.

Bij herstel op een server die nog bestaat wordt er niets weggegooid. De oude database
blijft staan als `rtg_voor_herstel_<datum>_<tijd>`, elk bestand van de app dat is vervangen of
niet in de set zit gaat naar `voor-herstel-<tijd>.<naam>`, en een grootboek dat nieuwer is
blijft liggen tenzij u `RTG_RESTORE_GELD=vervang` zegt. Was het de verkeerde back-up, dan is
de stand van net ervoor er dus nog.

**Ruim dat op zodra het herstel is goedgekeurd.** Het zijn volledige persoonsgegevens en ze
nemen evenveel ruimte in als de gegevens zelf; een tweede herstel zet er nog een kopie naast.
Niets ruimt ze vanzelf op. Het herstel noemt aan het eind elke database en elk bestand, de
grootte, de vrije ruimte en de twee opdrachten waarmee ze weggaan. Oude sleutels en een oud
grootboek staan daar met opzet niet in: die zijn niet opnieuw te maken.

Het herstel vergelijkt ook de sleutels in `.env.productie` met de laatste sleutelset van voor
de back-up die u terugzet. Het kijkt naar de bewijsstukken bij de back-ups en naar de sleutelset
van `RTG_RESTORE_SLEUTELSET_HOST_DIR`. Ontbreekt er een sleutel, dan zegt het welke en uit welke
sleutelset. Wat u dan doet:

- **`RTG_ENC` of `RTG_VAULT`:** haal de oude waarde uit die sleutelset en zet hem in
  `RTG_ENC_RING` of `RTG_VAULT_RING`. Bewaar daarom ook oude sleutelsets, zolang er back-ups uit
  hun tijd zijn.
- **`RTG_SECRET_KEY`:** daar is geen ring voor. Zet de oude waarde terug, of houd de nieuwe en
  draai met de app stil `npm run sessiesleutel -- --afronden`, met de oude waarde in
  `RTG_SECRET_KEY_OUD`. Kan de oude zijn gelekt, houd dan altijd de nieuwe. De stappen staan in
  `DATALEK.md`.

Is er alleen een sleutelset van na de back-up en ontbreekt daar niets uit, of valt er niets te
vergelijken, dan staat er `niet-vergeleken`; stap 7 hierboven is dan het enige bewijs. Een sleutel die tussen de sleutelset
en de back-up is gewisseld, ziet deze vergelijking niet.

## 7. Back-ups van voor de ceremonie

Die zijn alleen met RSA versleuteld en niet ondertekend. Ze blijven te openen, maar
alleen op uitdrukkelijk verzoek:

```sh
RTG_RESTORE_ENVELOP=klassiek RTG_BACKUP_PRIVATE_KEY_FILE=/media/offline/rtg-backup-private.pem \
  npm run live:restore -- <stempel>
```

Bewaar de oude privesleutel zolang ze bestaan. Bewaar ze zelf niet langer dan nodig: wie
nu een kopie heeft, kan die openen zodra een quantumcomputer RSA breekt. Dat geldt ook
voor kopieen op een plek waar niets te wissen is.

## 8. Een nieuw back-upimage

Elke bouw haalt de Alpine-pakketten vers op, OpenSSL en zijn bibliotheek mee. Daar is
dus geen nieuwe digest voor nodig, wel een nieuwe release. PostgreSQL zelf komt binnen
als een nieuwe digest in de `Dockerfile`; Dependabot stelt die wekelijks voor. De sidecar
heeft geen internet en werkt zichzelf nooit bij: BAK-02 waarschuwt zodra het draaiende
image ouder is dan 45 dagen. Een ernstig lek in OpenSSL wacht daar niet op; breng dan
meteen een release uit.

CI bouwt het image en draait de volledige herstelproef erop
(`scripts/backupcontainerproef.js`). De beeldscan van `LIVEGANG.md` eist dat ook dit
image geen kwetsbaarheden van niveau HIGH of CRITICAL heeft, en zonder die scan is er
geen vrijgave. `live:golive` controleert herkomst en digest, en
`live:deploy` laat het nieuwe image eerst met de echte sleutels keuren voordat er iets
wisselt. Het image start niet met een OpenSSL die niet is gevalideerd.

## 9. Wat dit niet bewijst

- **Onveranderbare en gescheiden opslag.** De back-up meet of hij op de tweede locatie
  zijn eigen proefbestand kan wissen, en zegt het als dat lukt. Of die locatie echt in een
  ander gebouw staat en of de beheerder daar niets kan wissen, ziet geen script. Bewaar
  daarvan het contract of de instelling van de opslagdienst.
- **Een HSM.** De sleutels zijn bestanden met een wachtzin. Het register legt per sleutel
  vast wat hij is en waar hij voor dient, dus een sleutel kan later in een HSM wonen
  zonder dat oude back-ups veranderen. Vandaag is dat niet zo.
- **De cryptografie als geheel.** De algoritmen zijn standaarden (ML-KEM, ML-DSA, SLH-DSA,
  RSA, Ed25519, AES-256-GCM) uit OpenSSL. Dat ze goed zijn samengevoegd is door RTG zelf
  getoetst en door niemand anders. Dat vraagt een externe beoordeling.

  Wel vastgesteld: OpenSSL is niet nodig om erbij te kunnen. Op 22 en 27 december 2026
  zijn twee lezers geschreven op kyber-py, dilithium-py, slh-dsa en pycryptodome, zonder
  code van OpenSSL te gebruiken (de modules daarvoor stonden in Python uit). De tweede
  kende alleen `LEESMIJ.md`, de kaart en de media. Hij opende drie back-ups, een
  sleutelset en het grootboek; alle vijftien bestanden waren byte voor byte gelijk aan wat
  het image eruit haalt. Een hernoemde oude back-up, een set zonder handtekening en elke
  wijziging die ertoe deed gingen niet open. De lezers staan niet in deze repository, want
  ze zouden vijf pakketten van derden meebrengen.
- **Een mens die het zonder hulp doet.** Op 22 en 27 december 2026 deden telkens vier
  AI-agenten zonder voorkennis het herstel, met alleen de kit, de kaart en de media. Op 27
  december zetten drie de juiste back-up terug, een ervan nadat hij een valse kit had
  afgekeurd; hun exports waren rij voor rij gelijk aan de bron. De vierde kreeg een
  vervalste kit zonder reserve en stopte terecht, voordat er een wachtzin was getypt.
  Dat zegt iets over de tekst en niets over mensen onder druk, of over hoe lang het duurt
  om kaart, kit en houders bij elkaar te krijgen. Laat dat minstens een keer per jaar doen door iemand die RTG niet kent.
  Bewaar de tweede kit op een plek waar u ook in het weekend bij kunt: in de proef lag hij
  bij een notaris die dagen dicht was, en dan staat het herstel stil.
- **Mensen.** Genoeg houders die samenspannen openen elke back-up. Daar is de keuze van de
  houders voor.

## Beheerde operationele sleutels via OpenBao Transit

De startup-adapter `scripts/lib/beheerde-sleutels.js` ondersteunt OpenBao Transit.
Dit is afzonderlijk sleutelbeheer voor de bestaande opslag- en accountsleutels;
het vervangt de back-upceremonie hierboven niet en is geen end-to-end encryptie.
De app houdt na openen nog steeds de noodzakelijke datasleutels in procesgeheugen.

Gebruik voor productie een afzonderlijke host/beheergrens, TLS en duurzame
OpenBao-opslag. Een container op dezelfde apphost bewijst die scheiding niet.
De in-memory server en één herstelhouder in de integratietoets zijn uitsluitend
synthetische testvoorzieningen. Productie vraagt afzonderlijke sleutelhouders,
een quorum, herstel van de OpenBao-opslag en een onafhankelijk beproefde
herstelprocedure. Er is door deze codewijziging geen productiedienst geactiveerd.

De beheerder maakt in de bestaande `transit`-mount zes niet-exporteerbare,
afgeleide `aes256-gcm96`-sleutels: `rtg-identiteit`, `rtg-opslag`, `rtg-sessies`,
`rtg-foundation`, `rtg-lifestyle` en `rtg-care-intake`.
De runtime krijgt uitsluitend de rechten uit `deploy/openbao-runtime.hcl` via
een korte workload-token, vernieuwd door OpenBao Agent. Beheer-, encryptie-,
rotatie-, export- en verwijderrechten horen niet bij de applicatie.

De startconfiguratie bevat:

- `RTG_KEY_PROVIDER=openbao`.
- `RTG_OPENBAO_URL`: uitsluitend een HTTPS-origin, zonder credentials of pad.
- `RTG_KEY_CONTEXT`: een vaste, afzonderlijke omgevingsnaam, bijvoorbeeld `rtg-productie`.
- `RTG_OPENBAO_TOKEN_FILE`: de tokenfile van de agent, rechten 0600.
- `RTG_KEY_ENVELOPE_FILE`: de versleutelde envelop, rechten 0600.
- Optioneel `RTG_OPENBAO_CA_FILE` voor de eigen CA; certificaatcontrole blijft verplicht.

De envelop heeft `version: 2`, `omgeving` gelijk aan `RTG_KEY_CONTEXT` en
`velden` met exact `RTG_VAULT_KEY`, `RTG_VAULT_RING`, `RTG_ENC_KEY`,
`RTG_ENC_RING`, `RTG_SECRET_KEY`, `RTG_FOUNDATION_KEY`, `RTG_LIFESTYLE_KEY`
en `RTG_CARE_INTAKE_KEY`. Iedere waarde is de `ciphertext` uit
`transit/encrypt/<sleutel>`. De plaintext bij encryptie is base64 van UTF-8 JSON
`{"version":1,"waarde":"de bestaande sleutel of ring"}`. Een lege ring krijgt
dus een lege `waarde`, geen ontbrekend veld. De context is base64 van
`rtg-sleutels-v1|<omgeving>|<veldnaam>`. Identiteitsvelden gebruiken
`rtg-identiteit`, opslagvelden `rtg-opslag` en de sessiesleutel `rtg-sessies`.
De drie veldsleutels gebruiken respectievelijk `rtg-foundation`, `rtg-lifestyle`
en `rtg-care-intake` en bevatten exact 64 hextekens van de bestaande 32 bytes.
Deze vorm bindt ook twee velden onder dezelfde omsluitende sleutel afzonderlijk.

Bij migratie moeten de **bestaande** sleutels en de volledige bestaande ringen
worden verpakt. Nieuwe sleutels genereren in plaats van migreren maakt bestaande
gegevens onleesbaar. Controleer eerst op een geïsoleerde kopie dat alle gegevens
met de remote envelop openen. Archiveer het oude sleutelmateriaal volgens de
bestaande offline herstelceremonie; verwijder pas daarna de lokale `vault.key`,
`secret.key`, `vault.ring`, `foundation.key`, `lifestyle.key` en `care-intake.key`
uit de appdatamap. Een bestaande `geheugen.key` moet eerst met de bestaande
opslagmigratie in `RTG_ENC_KEY`/`RTG_ENC_RING` zijn opgenomen en daarna eveneens
uit de appdatamap verwijderd worden. Geheugen behoudt de bestaande opslagring;
deze wijziging introduceert daarvoor geen tweede ring. De beheerde stand weigert te
starten zolang zulke lokale kopieën aanwezig zijn. Plaintext sleutelwaarden
mogen ook niet meer in het geladen env-bestand staan.

Omsluitende sleutelrotatie gebruikt OpenBao `rotate` gevolgd door `rewrap` met
dezelfde context, onder een afzonderlijke beheeridentiteit. Datasleutelrotatie
blijft de bestaande RTG-migratie: oude datasleutels moeten in de versleutelde ring
behouden blijven zolang gegevens of back-ups ze nodig hebben. De lokale
ring-schrijfroute weigert in beheerde stand. Verlaag geen decryptiegrens en wis
geen oude sleutelversie voordat alle relevante herstelpunten zijn bewezen.

`npm start` en de Docker-startwikkel laden eerst alle acht velden en starten pas
na een volledig geldige uitkomst. Onbereikbaarheid, sealing, verkeerde context,
foutieve rechten en onvolledige antwoorden stoppen de start zonder lokale
terugval. Directe starts buiten deze wikkels krijgen geen automatische
remote-lading; in beheerde stand maken zij geen vervangende sleutelbestanden.

Versie 1 van de beheerde envelop wordt geweigerd: die mist de drie
veldsleutelcompartimenten. Controleer de nieuwe envelop eerst op een afzonderlijke
kopie. KEK-rotatie en herverzegeling veranderen de bestaande datasleutels niet.
Een nieuwe Foundation-, Lifestyle- of Care-datasleutel vraagt nog een afzonderlijk
beproefde gegevensmigratie; zomaar de waarde vervangen is geen rotatieprocedure.
De bestaande controlegetallen in app, backupmanifest en herstelvergelijking
omvatten ook de drie veldsleutels. Daarvoor bestaat geen ring: een verschil
mag niet met een fictieve `_RING` worden opgelost. Deze vergelijking haalt geen
sleutels uit OpenBao op en bewijst geen herstel van de beheerde dienst. Een
legacy sleutelset zonder deze waarden kwalificeert de nieuwe veldsleutels niet.
Dezelfde applicatieruntime kan alle acht velden openen. Dit is afzonderlijk
sleutelmateriaal, geen isolatie tegen volledige overname van die runtime.

De aparte CI-workflow `identity-key-service.yml` pint OpenBao 2.7.4 met SHA-256
en voert de echte TLS/Transit-proef uit. Die proef verifieert runtime-rechten,
rotatie, herverzegeling, sealing en heropening. De dienstproef gebruikt Raft,
maakt een echte snapshot en herstelt die in nieuwe tijdelijke opslag. Twee
verschillende delen van een 2-uit-3 testquorum zijn vereist; een dubbel aangeboden
deel telt niet opnieuw. Na snapshotrestore wordt OpenBao opnieuw gestart.
Daarna blijven vóór de snapshot ingetrokken runtime-tokens geweigerd, komen
alle acht bestaande sleutelwaarden terug en leest RTG eerder opgeslagen
Foundation-gegevens. Dit is een lokale één-nodeproef met synthetische gegevens,
geen productieceremonie met onafhankelijke menselijke sleutelhouders.
Een snapshot van vóór intrekking bevat die intrekking niet: actuele
intrekkingen en verwijderingen moeten vóór heropening afzonderlijk worden
toegepast. Deze proef kwalificeert dat platformbrede herstelpad nog niet.
Zie [Raft](https://openbao.org/docs/configuration/storage/raft/) en
[snapshotbeheer](https://openbao.org/docs/commands/operator/raft/).
Herstel van een vernietigde
productiehost of verloren quorum is daarmee nog niet bewezen.

Bronnen: [Transit](https://openbao.org/docs/secrets/transit/) en de
[OpenBao-release](https://github.com/openbao/openbao/releases/tag/v2.7.4).

# Herstelkit van RTG

Met deze map zet u een back-up van Rahul Travel Group (RTG) terug op een gewone
Linux-machine. Daar is geen internet voor nodig, geen Docker, geen account en
geen bestaande RTG-server. OpenSSL en PostgreSQL zitten in de kit. U hoeft RTG
niet te kennen.

**Vertrouw deze pagina nog niet.** Wie een kit vervalst, vervalst ook deze tekst.
Wat telt is de vertrouwenskaart op papier. Stap 1 laat zien of de kit echt is.
Klopt daar iets niet, dan houdt het op.

**Schrijf nu op hoe laat het is**, en vraag de eigenaar wanneer RTG voor het laatst
werkte. Dan is straks te zeggen hoe lang het herstel duurde en wat er kwijt is. Vergelijk
zijn antwoord met `date`: een tijdstip dat nog moet komen klopt niet, of de klok niet.

## Wat u nodig hebt

| Wat | Waar het hoort te liggen | Zonder dit |
|---|---|---|
| Deze kit | los van de back-ups en los van de server | hebt u geen gereedschap |
| De vertrouwenskaart, op papier | een kluis, een notaris of bij een sleutelhouder; nooit in de kit | stop: u kunt niet zien of iets echt is |
| De back-up | op twee plekken: de back-upschijf van de server, en een kopie op een andere locatie | is er niets om terug te zetten |
| Genoeg sleutelhouders | mensen met elk een eigen medium en een eigen wachtzin; op de kaart staat hoeveel er nodig zijn en wie het zijn | gaat de back-up niet open, voor niemand |
| De sleutelset | een eigen medium, los van de back-up | blijven namen en het grootboek onleesbaar |
| Een Linux-machine om op te herstellen | zie hieronder | |
| Een tweede computer met OpenSSL 3.0 of nieuwer | alleen nodig als de Linux-machine dat niet heeft; `openssl version` zegt het | kunt u stap 1 niet doen |

De Linux-machine:

- Een gewone server of virtuele machine. In een container werkt het vaak niet, op
  macOS en Windows nooit; neem daar een virtuele machine. Twijfelt u, doe dan de
  oefening van stap 4: die zegt wat er mist en laat niets achter.
- Dezelfde processorsoort als de kit. `grep architectuur KIT.manifest` en
  `uname -m` geven hetzelfde woord.
- Beheerdersrechten. Daarom staat er `sudo` voor de opdrachten. Bent u al ingelogd
  als root, laat dat woord dan overal weg.
- Schijfruimte: reken op 1 GB plus tien keer de grootte van de back-up. Dat is
  een vuistregel. Is de schijf te klein, dan stopt het herstel en blijft er
  niets achter. Het moet een gewone Linux-schijf zijn en geen USB-stick met FAT
  of exFAT.
- Na afloop staat de hele inhoud **onversleuteld** op die schijf. Neem een
  versleutelde schijf, of een machine die u daarna wist. Haal het netwerk los.

Een back-up heet naar het moment waarop hij is gemaakt, in UTC:
`20261222T142209Z` is 22 december 2026, 14:22:09. Het script zet de Nederlandse
tijd erbij.

## Stap 1. Is deze kit echt?

Doe dit voordat u iets uit de kit start, op een computer met OpenSSL 3.0 of nieuwer.
Dezelfde drie controles staan op de kaart. **Typ ze over van de kaart en niet van
hier. Zegt deze pagina iets anders dan de kaart, dan geldt de kaart.**

```sh
cd /media/kit        # de map met deze pagina

# 1. De twee wortelgetallen. Vergelijk elk groepje met de kaart.
for s in ed25519 slhdsa256s; do grep -v -e ----- sleutelmap/wortel.$s.pub | base64 -d | sha256sum | sed 's/......../& /g'; done

# 2. De handtekening. Er moet "Signature Verified Successfully" komen.
openssl pkeyutl -verify -pubin -inkey sleutelmap/wortel.ed25519.pub -rawin \
  -in KIT.manifest -sigfile KIT.manifest.sig.ed25519

# 3. Elk bestand. Er moet overal OK achter staan.
sed -n 's/^bestand=\([0-9a-f]*\) /\1  /p' KIT.manifest | sha256sum -c
```

**Mislukt er een, om welke reden ook: stop.** Start niets uit de kit en laat niemand
een wachtzin typen. Op de kaart staat wat u dan doet.

Zijn ze alle drie gelukt, zet dan een keer klaar wat op de kaart achter
`RTG_BACKUP_ROOT_IDS=` staat:

```sh
W='<eerste getal>:<tweede getal>'
sh herstel-offline.sh controleer --wortel "$W"
```

`W` bestaat alleen in dit venster. Opent u een nieuw venster of gaat u naar een andere
machine, ga dan weer naar de map van de kit en zet `W` opnieuw.

**Heeft de Linux-machine zelf geen OpenSSL 3.0?** Doe stap 1 dan op de tweede computer.
Ga daarna op de Linux-machine na dat daar dezelfde kit ligt:

```sh
cd /media/kit
sha256sum KIT.manifest        # hetzelfde getal als op de tweede computer?
sed -n 's/^bestand=\([0-9a-f]*\) /\1  /p' KIT.manifest | sha256sum -c
```

Is het getal gelijk en staat er overal OK, zet dan achter **elke** opdracht hieronder
`--nagerekend <dat getal>`.

## Stap 2. Welke back-up neemt u?

Er horen twee schijven te zijn. Doe dit voor allebei, elk met een eigen lege map achter
`--uit`; u hebt er geen sleutelhouders voor nodig:

```sh
sudo sh herstel-offline.sh keur --wortel "$W" --backup /media/backup --uit /srv/keur1
sudo sh herstel-offline.sh keur --wortel "$W" --backup /media/andere-locatie --uit /srv/keur2
```

Geef achter `--backup` de bovenste map van de schijf. De twee schijven zijn anders
ingedeeld, maar het script vindt de back-ups zelf. Het zegt van elke back-up of hij
echt en heel is, en noemt onderaan de nieuwste goede. **Neem de nieuwste goede van de
twee schijven samen.** Staat er iets anders dan `goed` voor, dan neemt u hem niet. Noemt
het script nog een latere back-up, zoek die dan eerst op de andere schijf.

**Is de tweede schijf er niet?** Zet dan terug wat u hebt; een herstel overschrijft niets.
Meld de eigenaar dat de andere schijf niet is gekeurd, en keur hem zodra hij er is.

U kunt op zo'n schijf ook `uitvoeringen/` tegenkomen, het ondertekende logboek van de
back-upserver, en `rtg-backup.stand`, wat die server het laatst over zichzelf zei. Voor
het herstel hebt u ze niet nodig.

## Stap 3. Leg alles klaar

Elke sleutelhouder brengt een map mee met onder meer `houder.cert.pem`. Maak een
map met een verwijzing naar elk van die mappen, alleen voor de houders die er zijn.
Twee houders op twee sticks:

```sh
sudo mkdir -m 700 /root/houders
sudo ln -s /media/stick1/rtg-houder /root/houders/1
sudo ln -s /media/stick2/rtg-houder /root/houders/2
```

De houders typen straks zelf hun wachtzin; u ziet die niet op het scherm. Schrijf
hem nergens op.

- Elke houder typt een keer bij de oefening en een keer bij het herstel. Is de
  sleutelset met andere sleutels verzegeld dan de back-up, dan zegt het script dat en
  vraagt het een tweede keer.
- Past een wachtzin niet, dan vraagt het script hem opnieuw, tot drie keer. Daarna
  stopt het. Doe de opdracht dan gewoon nog een keer; een maximum is er niet. Weet
  iemand zijn wachtzin niet meer, neem dan een andere houder.
- De houders kunnen naar huis na stap 5, of na stap 8 als u die ook doet.

De kit schrijft nooit op de media met de back-up, de sleutels of de kit zelf.

## Stap 4. Oefen eerst

```sh
sudo sh herstel-offline.sh proef --wortel "$W" --register <getal van de kaart> \
  --backup /media/backup --houders /root/houders --sleutelset /media/sleutelset \
  --uit /srv/rtg-proef
```

`--register` is het minimale registernummer van de kaart. Zonder een stempel
neemt het script de nieuwste back-up van die schijf; een andere kiest u door zijn
stempel achter `proef` te zetten. `--uit` is een lege map, of een die nog niet bestaat.

De oefening zet alles echt terug, meet hoe lang dat duurt en gooit het resultaat weer
weg. Alleen `herstelverslag.txt` blijft over. Staat daar onderaan `uitslag=GELUKT`, dan
gaat het echte herstel ook lukken.

## Stap 5. Het herstel

Hetzelfde, met `herstel` en een andere lege map:

```sh
sudo sh herstel-offline.sh herstel --wortel "$W" --register <getal van de kaart> \
  --backup /media/backup --houders /root/houders --sleutelset /media/sleutelset \
  --uit /srv/rtg
```

In `/srv/rtg` staan daarna:

| Map | Inhoud |
|---|---|
| `postgres/` | de database, als gewone datamap van PostgreSQL |
| `app/` | de bestanden van de app, met de sleutels waarmee de app zijn gegevens leest |
| `motor/` | het grootboek van het geld, versleuteld met een sleutel uit de sleutelset |
| `herstelverslag.txt` | welke back-up van welke schijf, met welke kit, hoeveel rijen, hoe lang het duurde en wie hem opende |

## Stap 6. Kijk of het klopt, en maak een export

In het verslag staat hoeveel rijen er zijn teruggezet (`rijen`) en hoeveel het er waren
toen de back-up werd gemaakt (`rijen-in-back-up`). Die horen gelijk te zijn. Zelf kijken:

```sh
sudo sh herstel-offline.sh kijk --wortel "$W" --uit /srv/rtg
```

U zit nu in de database en kunt er alleen lezen. `\dt+` toont de tabellen, `\d <tabel>`
de kolommen, `SELECT * FROM <tabel> LIMIT 5;` een paar rijen, en `\q` stopt. Vraag iemand die RTG kent
naar een recent gegeven dat er hoort te staan.

Echte namen van leden ziet u hier niet. RTG werkt met codenamen; de namen staan
versleuteld in de database en alleen de software van RTG maakt ze leesbaar.

Om de gegevens ergens anders te gebruiken maakt u een exportbestand:

```sh
sudo sh herstel-offline.sh exporteer --wortel "$W" --uit /srv/rtg
```

Dat schrijft `/srv/rtg/rtg.dump`, leest het terug en noemt de rijen per tabel. Een andere
PostgreSQL, van dezelfde of een nieuwere versie, leest het zo in:

```sh
createdb rtg && pg_restore --no-owner --exit-on-error -d rtg rtg.dump
```

De uitbreidingen die `exporteer` noemt, moeten daar ook zijn. Neem altijd dit bestand en
niet de map `postgres/` als u naar een andere machine verhuist: een andere Linux sorteert
tekst soms anders, en dan kloppen de indexen niet meer.

## Stap 7. Rond af

- Geef de eigenaar `herstelverslag.txt`, met erbij hoe laat u begon en hoe laat de
  gegevens er waren.
- Geef de houders hun medium terug en haal `/root/houders` weg. Breng de sleutelset, de
  kaart, de kit en de back-ups elk terug naar hun eigen plek.
- In `/srv/rtg` staat alles **onversleuteld**: de gegevens, de sleutels van de app en
  `rtg.dump`. Wis de machine of de schijf zodra de eigenaar zegt dat de gegevens ergens
  anders veilig staan.

Hiermee bent u klaar. Stap 8 is er alleen voor wie RTG zelf weer laat draaien.

## Stap 8. RTG zelf weer laten draaien

Daarvoor is ook de software van RTG nodig, en **die zit niet in deze kit**. De
eigenaar heeft er een aparte handleiding voor: `deploy/HERSTELKIT.md` in de
broncode, onder "Een nieuwe server". De instellingen en geheimen van de oude
server haalt u wel met deze kit uit de sleutelset:

```sh
sudo sh herstel-offline.sh geheimen --wortel "$W" \
  --sleutelset /media/sleutelset --houders /root/houders --uit /srv/rtg-geheim
```

Wis `/srv/rtg-geheim` zodra de bestanden op hun plek staan. Bij het grootboek horen de
twee waarden die in `herstelverslag.txt` achter `geld-genesis` en `geld-sleutel` staan.

## Als het niet lukt

Bij elke fout blijft er niets half achter en is de back-up niet veranderd. De reden staat
achter `NIET GELUKT`, onderaan het scherm.

| Code | Betekenis | Wat u doet |
|---|---|---|
| 64 | de opdracht klopt niet | vergelijk hem met deze pagina |
| 65 | iets is niet echt, beschadigd of veranderd | gaat het over de **kit**: stop en gebruik hem niet. Gaat het over de **back-up**: neem eerst dezelfde back-up van de andere locatie, met de bovenste map van die schijf achter `--backup`. Pas als die ook niet goed is een oudere; dan is alles van daarna kwijt |
| 66 | een map of bestand is er niet | controleer de paden en of het medium is aangesloten |
| 69 | deze machine past niet bij de kit | de reden zegt wat er mist: OpenSSL, de processorsoort of een nieuwere kit |
| 70 | het gereedschap zelf ging stuk | bewaar de hele uitvoer; probeer een andere machine |
| 73 | de map is niet leeg, of de schijf is vol of ongeschikt | kies een andere map voor `--uit` |
| 77 | geen beheerdersrechten | zet er `sudo` voor |
| 78 | een instelling, houder of wachtzin ontbreekt of is fout | te weinig houders, een wachtzin die niet past of een tikfout in een getal van de kaart; verbeter het en doe de opdracht opnieuw |

Bijzondere gevallen:

- **De sleutelhouders zijn gewisseld** en de nieuwe houders openen een oude back-up
  niet. Vraag de eigenaar om de nieuwste sleutelmap (die is niet geheim) en geef
  hem mee met `--sleutelmap MAP`, of gebruik een nieuwere kit.
- **De back-up is van voor de sleutelceremonie.** Dan staan er geen bestanden op
  `.manifest` in de map, wel op `.sha256`. Zo'n back-up gaat open met de oude
  offline sleutel: `--klassiek /media/offline/<sleutel>.pem` in plaats van
  `--houders`. Hij heeft geen handtekening; de kit kan niet zeggen of hij echt is. Is
  zo'n back-up van na de ceremonie, vertrouw hem dan niet en neem er een met een manifest.
- **De sleutelset is weg.** Met `--zonder-sleutelset` komen de database en de
  bestanden terug, maar niet de namen en niet het grootboek.

**Bent u gestopt?** Meld de eigenaar wat er mislukte en wat er letterlijk op het scherm
stond, welke back-ups volgens `keur` wel goed zijn (is de kit zelf afgekeurd, dan wacht
`keur` op de tweede kit), en wat er nodig is om verder te gaan:
de tweede kit, de andere schijf of een andere sleutelhouder. Laat een afgekeurde kit of
schijf zoals hij is.

## Hoe lang duurde het, en wat is er kwijt?

Geef de eigenaar twee dingen:

1. **De hersteltijd (RTO).** Van het tijdstip dat u aan het begin opschreef tot de
   gegevens er waren. `totaal-seconden` in het verslag is alleen het gereedschap; de
   mensen, de kaart en de media bij elkaar krijgen duurt bijna altijd langer.
2. **Het gegevensverlies (RPO).** Van het stempel van de back-up tot het moment waarop
   RTG voor het laatst werkte. Alles daartussen is weg. Ligt dat moment na nu of voor de
   stempel, controleer dan de klok en vraag naar iets dat vaststaat, zoals de laatste
   betaling of mail. Blijft het onduidelijk, meld dan allebei de tijden en zeg dat het
   verlies niet vaststaat.

Noteer ook waar deze pagina onduidelijk was. Een proef geldt pas als bewijs dat
iemand anders het kan, als die ander het zonder hulp heeft gedaan.

## Wat deze kit niet bewijst

- Dat alles erin zat wat erin hoorde. De back-up is echt en ongeschonden en er staan
  evenveel rijen in als toen; of er iets mist, ziet iemand die RTG kent.
- Dat de cryptografie door buitenstaanders is beoordeeld. De kit gebruikt
  gestandaardiseerde algoritmen uit OpenSSL, klassiek en post-quantum samen. Een
  onafhankelijke beoordeling van het geheel is iets anders, en die staat hier niet.
- Dat de machine waarop u werkt te vertrouwen is. Wie die machine beheert, ziet
  alles wat erop wordt teruggezet.

## Bijlage: het formaat

Alleen nodig als deze kit niet meer start, bijvoorbeeld omdat er over twintig jaar
geen machine met deze processorsoort meer is. Een programmeur kan met deze bijlage
een eigen lezer schrijven, met elke bibliotheek die de genoemde standaarden kent.

Dit beschrijft `envelop=rtg-hybride-1`. Die regel staat in elk manifest. Staat er iets
anders, dan hebt u een andere versie van deze bijlage nodig.

### Waar alles staat

| Wat | Waar | `X` hieronder |
|---|---|---|
| Een back-up | `<stempel>.manifest` met twee handtekeningen, en `<stempel>.sha256` | `postgres/<stempel>.dump.pq`, `app/<stempel>.tar.gz.pq`, `geld/<stempel>.json.pq` |
| De sleutelset | `sleutelset.manifest` met twee handtekeningen | `sleutelset.pq` |
| De sleutelmap | `sleutelmap/` in de kit. Kwijt? Elke back-up heeft er een als `sleutels/<stempel>.sleutels.tar`, en de sleutelset als `sleutelmap.tar`. Er kan een valse bij zitten: doe stap 1 en 2 hieronder voor elke sleutelmap die u vindt, en neem van de mappen die kloppen die met het hoogste `volgnummer` | `pakketten/<ID>/deel-1-2.pq` |

De tweede locatie heeft een map per back-up, met daarin dezelfde indeling. De map
`uitvoeringen/` (het ondertekende logboek) en het bestand `rtg-backup.stand` (de laatste
stand) hebt u niet nodig om iets te openen.

### Een ondertekend stuk

Een **sleutel-ID** is de SHA-256 van de publieke sleutel in DER (SubjectPublicKeyInfo).
Een `.pub` is diezelfde sleutel in PEM. In een manifest staat voor een sleutel-ID eerst het
algoritme, met een dubbele punt ertussen.

Een ondertekend stuk is een tekstbestand: een kopregel en daarna regels `naam=waarde`.
Komt een naam vaker voor, dan is het een lijst. Namen die hier niet staan mag u
overslaan. Er staan twee handtekeningen naast, elk over het hele bestand, met een lege
context en zonder dat het bestand eerst wordt gehasht. Allebei moeten ze kloppen.

| Stuk | Kopregel | Klassiek | Post-quantum | Sleutels |
|---|---|---|---|---|
| `sleutelregister` | `RTG-SLEUTELREGISTER 1` | `.sig.ed25519` (RFC 8032) | `.sig.slhdsa256s`: SLH-DSA-SHA2-256s (FIPS 205) | `wortel.ed25519.pub` en `wortel.slhdsa256s.pub` in de sleutelmap |
| `KIT.manifest` | `RTG-HERSTELKIT 1` | als het register | als het register | als het register |
| `<stempel>.manifest` | `RTG-BACKUP-MANIFEST 1` | `.sig.ed25519` | `.sig.mldsa87`: ML-DSA-87 (FIPS 204) | `sleutels/<ID>.pub` in de sleutelmap, voor de ID's achter `teken-klassiek` en `teken-postquantum` |
| `sleutelset.manifest` | `RTG-SLEUTELSET 1` | als de back-up | als de back-up | als de back-up |

### Eerst controleren, dan pas openen

Open niets voordat dit alles klopt, in deze volgorde. Klopt er iets niet, gebruik dan dat
ene stuk niet: die sleutelmap, die back-up of die sleutelset. Een andere mag u nog wel
proberen.

1. De ID's van de twee wortelsleutels zijn de twee getallen op de kaart.
2. Allebei de handtekeningen onder `sleutelregister` kloppen, de kopregel klopt, en
   `volgnummer` is niet lager dan het minimale registernummer op de kaart. Is het lager,
   dan hebt u een oud register, waarin een ingetrokken sleutel nog goed kan lijken.
3. De kopregel van het manifest klopt. Bij een back-up is `stempel` ook de stempel in de
   bestandsnaam; bij de sleutelset en de kit staat er geen stempel in de naam.
   Anders kan iemand een oude back-up een nieuwe naam geven, of een ander stuk met goede
   handtekeningen voor een manifest laten doorgaan.
4. De ID's achter `teken-klassiek` en `teken-postquantum` staan in het register, voor
   die taak en op het moment van `stempel`, en zijn de ID's van de twee `.pub`-bestanden.
5. Allebei de handtekeningen onder het manifest kloppen.
6. Bij een back-up is `sha256-lijst` de SHA-256 van `<stempel>.sha256`. Daarin staat per
   regel een SHA-256, twee spaties en een pad. Bij de sleutelset en de kit staat de lijst
   in het manifest zelf: `bestand=<SHA-256> <naam>`.
7. Elk bestand uit die lijst heeft die SHA-256, en alle delen zijn er. Hoeveel dat er
   zijn staat achter `database-delen`, `app-delen` en `geld-delen`, en bij de sleutelset
   achter `delen`.

**Een regel in het register** is
`sleutel=<taak> <algoritme> <ID> <stand> <van> <tot> <naam>`. De taken zijn `teken-`,
`envelop-` en `houder-`, elk met `klassiek` en `postquantum`. Een sleutel geldt vanaf
`<van>` tot vlak voor `<tot>`; een `-` betekent dat er geen einde is. De stand is:

- `actief`: in gebruik.
- `uitgefaseerd`: vervangen. Voor een back-up van voor `<tot>` geldt hij gewoon.
- `ingetrokken`: niet meer te vertrouwen. Een manifest met zo'n `teken-`sleutel geldt
  nooit, ook niet met een oude stempel: wie de sleutel heeft, kan elke stempel schrijven.
  Bij een `envelop-`sleutel blijven oude back-ups wel geldig; er mag alleen niets nieuws
  meer mee worden verzegeld.

### Een verzegeld bestand openen

Een verzegeld bestand `X` bestaat uit `X.kem` en de delen `X.0001`, `X.0002`, enzovoort.

1. `X.kem` is een ML-KEM-1024-ciphertext (FIPS 203). Decapsuleren geeft 32 bytes.
   Schrijf die als 64 hexadecimale tekens, met kleine letters: dat is het wachtwoord.
2. Elk deel begint met de tekst `Salted__` en 8 bytes zout. PBKDF2 met
   HMAC-SHA-256, dat wachtwoord, dat zout en 10.000 rondes geeft 48 bytes: 32 bytes
   sleutel en 16 bytes beginstand van de teller. De rest van het deel gaat daarmee
   open: AES-256-CTR, met een teller van 128 bits.
3. Nu staat er een CMS-bericht, AuthEnvelopedData (RFC 5083, BER-gecodeerd), met precies
   een ontvanger. Het certificaat waarnaar die verwijst hebt u niet nodig: welke sleutel
   past, staat in het manifest of in `pakket`. De inhoudssleutel gaat open met RSA-OAEP (SHA-256, MGF1 met SHA-256), de
   inhoud met AES-256-GCM (RFC 5084). Klopt de controlewaarde niet, gooi dan alles weg.
4. Plak de delen in volgorde aan elkaar.

### De twee privésleutels

Ze zitten in `pakketten/<ID>/` in de sleutelmap. `<ID>` staat in het manifest van de
back-up of de sleutelset, achter `ontvanger-postquantum`; in het register heet die sleutel
`envelop-postquantum`. Het bestand `pakket` in die map noemt de houders,
`houder=<nummer> <naam> <ID van zijn RSA-sleutel> <ID van zijn ML-KEM-sleutel>`, en per
groep een verzegeld bestand: `deel=deel-1-2.pq 1 2` gaat open met houder 1 en daarna
houder 2. Wat de eerste houder opent is een tar met `laag.0001` en `laag.kem`, het
verzegelde bestand voor de volgende. Zo'n laag is altijd een deel. Na de laatste houder is
het een tar met `envelop.prive.pem` (RSA) en `envelop.kem.prive.pem` (ML-KEM-1024), allebei
PKCS#8 zonder wachtzin.

`pakket` heeft de vorm van een ondertekend stuk, met de kopregel `RTG-SLEUTELPAKKET 1`, maar
is zelf niet ondertekend. Reken na het openen de ID's van de twee privésleutels
uit: ze moeten gelijk zijn aan `ontvanger-klassiek` en `ontvanger-postquantum` in het
manifest.

Een houder heeft `houder.prive.pem` (RSA) en `houder.kem.prive.pem` (ML-KEM-1024). Zijn
nummer vindt u door hun ID's op te zoeken in `pakket`. Het zijn PKCS#8-bestanden,
versleuteld met zijn wachtzin (PBES2 met scrypt en AES-256-CBC). De wachtzin gaat er als
UTF-8 in, zonder regeleinde. Elke ML-KEM-sleutel heeft de vorm `both` uit RFC 9935: een
SEQUENCE met het zaad (64 bytes) en de uitgeschreven sleutel (3.168 bytes), elk als OCTET
STRING.

### Wat eruit komt

- `postgres/`: een export van `pg_dump -Fc`. Welke versie staat achter `pg-dump`; de
  `pg_restore` van die versie of een nieuwere leest hem. `rijen` is het aantal rijen dat
  er op dat moment in alle tabellen samen stond.
- `app/`: een tar met gzip. Alle namen erin beginnen met `./`. `./.complete` hoort erin te
  zitten; ontbreekt dat bestand, dan was de kopie van de app niet af.
- `sleutelset.pq`: een tar met de geheimen van de server. Welke sleutelset bij een
  back-up hoort ziet u aan `sleutelbestand=<naam> <kenmerk>`: dezelfde regels staan in
  allebei de manifesten. Het kenmerk is niet de SHA-256 van het bestand. Het is de SHA-256
  van de regel `rtg-sleutelbestand-v1 <naam>`, een regeleinde en de inhoud van het bestand.
  Een `.ring` heeft een sleutel per regel, als 64 hexadecimale tekens, en krijgt zo'n
  kenmerk per sleutel: de inhoud is dan die ene regel, met zijn regeleinde. In de tar heet
  `<naam>` `app/<naam>`. Alleen de sleutelset heeft ook regels `omgevingssleutel=<soort>
  <kenmerk>`, voor de sleutels uit `server/env.productie`. Het kenmerk is de HMAC-SHA-256 van
  de tekst `rtg-omgevingssleutel-v1 <soort>` en een byte 01, met die sleutel als sleutel.
- `geld/`: het grootboek van de geldmotor, en dat is zelf ook versleuteld: een
  JSON-bestand. `ciphertext` gaat open met XChaCha20-Poly1305 (24 bytes `nonce`; de
  laatste 16 bytes van `ciphertext` zijn de controlewaarde) en met de sleutel die in
  `server/motor_state_key` achter `keyId` staat, als `<keyId>:<sleutel>`. `nonce`,
  `ciphertext` en de sleutel zijn hexadecimaal geschreven. Als gebonden gegevens gaan
  `formaat`, `keyId` en `genesisId` mee, met een nulbyte ertussen. Wat eruit komt is JSON.
  Dit geldt voor `formaat` `rtg-motor-money-snapshot-v1`. XChaCha20-Poly1305 staat in
  draft-irtf-cfrg-xchacha-03: HChaCha20 over de sleutel en de eerste 16 bytes van de nonce
  geeft een nieuwe sleutel, en daarmee gaat het open met ChaCha20-Poly1305 (RFC 8439), met
  als nonce 4 nulbytes en de laatste 8 bytes. De sleutelset past bij het grootboek als
  `motor-sleutel` in zijn manifest gelijk is aan `geld-sleutel` in dat van de back-up.

### Wat de app zelf nog versleutelt

In de database en in `app/` staan waarden die ook na het terugzetten dicht zijn. Ze gaan
open met AES-256-GCM, met een sleutel uit de sleutelset. Na de markering staan steeds 12
bytes nonce, 16 bytes controlewaarde en dan de versleutelde inhoud.

| Begint met | Wat het is | Sleutel | Gebonden gegevens |
|---|---|---|---|
| `RTGENC1:` en base64 | gegevens van de app, in de database | `RTG_ENC_KEY` uit `server/env.productie` | geen |
| `RTGENC1`, dan de bytes zelf | een bestand of een kopie in `app/` | als hierboven | geen |
| `RTGENC2`, dan de bytes zelf | een bestand in `app/` dat aan zijn naam vastzit | als hierboven | `rtg-bestand-v2\|<bestandsnaam>` |
| `RTGV2:` en base64 | een naam, mailadres of telefoonnummer | `RTG_VAULT_KEY` uit `server/env.productie`, of een sleutel uit `RTG_VAULT_RING` daar of uit `app/vault.ring`. Alleen als `RTG_VAULT_KEY` daar ontbreekt: `app/vault.key` | `rtg-kluis-v2\|<tabel>\|<kolom>\|<id van de rij>` |
| `RTGV1:` en base64, of alleen base64 in een kolom die met `enc_` begint | hetzelfde, uit een oudere versie | als hierboven | geen |

`RTG_ENC_KEY` en `RTG_VAULT_KEY` zijn 64 hexadecimale tekens. Staat er iets anders, dan is
de sleutel de SHA-256 van die tekst. `RTG_ENC_RING` bevat oudere sleutels in dezelfde vorm,
met komma's ertussen. `RTG_VAULT_RING` bevat sleutels van precies 64 hexadecimale tekens, met
komma's ertussen; andere tekst neemt de app daar niet aan. In `vault.ring` staan zulke
sleutels een per regel. `vault.key` is de 32 bytes zelf. Welke sleutel past staat er
niet bij: probeer ze allemaal, want een verkeerde geeft een foute controlewaarde.

Wie dit doet, legt namen en codenamen naast elkaar. RTG houdt die met opzet gescheiden. Doe
het alleen als de software van RTG er niet meer is, en alleen voor wat u nodig hebt.

### Een back-up zonder manifest

Die is van voor de sleutelceremonie en bestaat uit `postgres/<stempel>.dump.cms` en
`app/<stempel>.tar.gz.cms`, elk een CMS-bericht (AuthEnvelopedData, AES-256-GCM) voor de
oude offline RSA-sleutel, met PKCS#1 v1.5. Er is geen handtekening, dus of hij echt is
valt niet vast te stellen. Is de stempel van na de ceremonie, vertrouw hem dan niet: het
vroegste `<van>` bij `teken-klassiek` in het register zegt wanneer die was.

# Herstelkit van RTG

Met deze map zet u een back-up van Rahul Travel Group (RTG) terug op een gewone
Linux-machine. Daar is geen internet voor nodig, geen Docker, geen account en
geen bestaande RTG-server. OpenSSL en PostgreSQL zitten in de kit. U hoeft RTG
niet te kennen.

**Vertrouw deze pagina nog niet.** Wie een kit vervalst, vervalst ook deze tekst.
Stap 1 laat zien of de kit echt is. Wat daar telt is de vertrouwenskaart op
papier, en niet wat hier staat.

## Wat u nodig hebt

| Wat | Waar het hoort te liggen | Zonder dit |
|---|---|---|
| Deze kit | los van de back-ups en los van de server | hebt u geen gereedschap |
| De vertrouwenskaart, op papier | een kluis, een notaris of bij een sleutelhouder; nooit in de kit | stop: u kunt niet zien of iets echt is |
| De back-up | de back-upschijf van de server, of de kopie op een andere locatie | is er niets om terug te zetten |
| Genoeg sleutelhouders | mensen met elk een eigen medium en een eigen wachtzin | gaat de back-up niet open, voor niemand |
| De sleutelset | een eigen medium, los van de back-up | blijven namen en het grootboek onleesbaar |
| Een Linux-machine | zie hieronder | |

De machine:

- Een gewone server of virtuele machine met Linux. In een container werkt het
  meestal niet, op macOS en Windows ook niet; neem daar een virtuele machine.
- Dezelfde processorsoort als de kit. `grep architectuur KIT.manifest` en
  `uname -m` geven hetzelfde woord.
- Beheerdersrechten (`sudo`).
- Schijfruimte: reken op 1 GB plus tien keer de grootte van de back-up. Dat is
  een vuistregel. Is de schijf te klein, dan stopt het herstel en blijft er
  niets achter. Het moet een gewone Linux-schijf zijn (ext4, xfs) en geen
  USB-stick met FAT of exFAT.
- Na afloop staat de hele inhoud **onversleuteld** op die schijf. Neem een
  versleutelde schijf, of een machine die u daarna wist. Haal het netwerk los.

Een back-up heet naar het moment waarop hij is gemaakt, in UTC:
`20261222T142209Z` is 22 december 2026, 14:22:09.

## Stap 1. Is deze kit echt?

Doe dit voordat u iets uit de kit start, op een machine met OpenSSL 3.0 of
nieuwer. Op de kaart staan dezelfde drie controles; **wijkt de kaart af van deze
pagina, volg dan de kaart.**

```sh
cd /media/kit        # de map met deze pagina

# 1. De twee getallen van de wortel. Vergelijk ze teken voor teken met de kaart.
for s in ed25519 slhdsa256s; do grep -v -e ----- sleutelmap/wortel.$s.pub | base64 -d | sha256sum; done

# 2. De handtekening. Er moet "Signature Verified Successfully" komen.
openssl pkeyutl -verify -pubin -inkey sleutelmap/wortel.ed25519.pub -rawin \
  -in KIT.manifest -sigfile KIT.manifest.sig.ed25519

# 3. Elk bestand. Er moet overal OK achter staan.
sed -n 's/^bestand=\([0-9a-f]*\) /\1  /p' KIT.manifest | sha256sum -c
```

Klopt een van de drie niet: stop, gebruik de kit niet en meld het de eigenaar.

Kloppen ze alle drie, zet de twee getallen dan een keer klaar, met een dubbele
punt ertussen. U mag ze van het scherm kopieren, want u hebt ze net vergeleken.

```sh
W='<eerste getal>:<tweede getal>'
sh herstel-offline.sh controleer --wortel "$W"
```

Dit noemt ook **welke sleutelhouders** een back-up samen kunnen openen, en een
getal voor `--nagerekend`. Dat getal hebt u alleen nodig als de herstelmachine
zelf geen OpenSSL 3.0 heeft: zet het daar achter elke opdracht.

## Stap 2. Leg alles klaar

Elke sleutelhouder brengt een map mee met onder meer `houder.cert.pem`. Maak een
map met een verwijzing naar elk van die mappen. Twee houders op twee sticks:

```sh
sudo mkdir -p /root/houders
sudo ln -s /media/stick1/rtg-houder /root/houders/1
sudo ln -s /media/stick2/rtg-houder /root/houders/2
```

De houders typen straks zelf hun wachtzin; u ziet die niet op het scherm. Schrijf
hem nergens op.

De kit schrijft nooit op de media met de back-up, de sleutels of de kit zelf.

## Stap 3. Oefen eerst

```sh
sudo sh herstel-offline.sh proef --wortel "$W" --register <getal van de kaart> \
  --backup /media/backup --houders /root/houders --sleutelset /media/sleutelset \
  --uit /srv/rtg-proef
```

`--register` is het minimale registernummer van de kaart. Zonder een stempel
neemt het script de nieuwste back-up; een andere kiest u door zijn stempel achter
`proef` te zetten. `--uit` is een lege map, of een die nog niet bestaat.

De proef zet alles echt terug, meet hoe lang dat duurt en gooit het resultaat weer
weg. Er blijft een `herstelverslag.txt` over. Eindigt het met `GELUKT`, dan gaat
het echte herstel ook lukken.

## Stap 4. Het herstel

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
| `herstelverslag.txt` | welke back-up, met welke kit, hoe lang het duurde en wie hem opende |

## Stap 5. Kijk of het klopt

```sh
sudo sh herstel-offline.sh kijk --wortel "$W" --uit /srv/rtg
```

U zit nu in de database. `\dt+` toont de tabellen met hun omvang, `\q` stopt.
Vergelijk het aantal tabellen met `tabellen=` in het verslag, en vraag iemand die
RTG kent naar een recent gegeven dat er hoort te staan.

Echte namen van leden ziet u hier niet. RTG werkt met codenamen; de namen staan
versleuteld in de database en alleen de software van RTG maakt ze leesbaar.

Een los exportbestand, dat elke PostgreSQL van dezelfde of een nieuwere versie
inleest:

```sh
umask 077        # het bestand is niet versleuteld
echo '\! pg_dump -Fc rtg' | sudo sh herstel-offline.sh kijk --wortel "$W" --uit /srv/rtg > rtg.dump
```

Gebruik dat bestand ook als u de database naar een andere PostgreSQL verhuist.
Een andere Linux sorteert tekst soms anders, en dan kloppen de indexen in
`postgres/` niet meer.

## Stap 6. RTG zelf weer laten draaien

Daarvoor is ook de software van RTG nodig, en **die zit niet in deze kit**. De
eigenaar heeft er een aparte handleiding voor: `deploy/HERSTELKIT.md` in de
broncode, onder "Een nieuwe server". De instellingen en geheimen van de oude
server haalt u wel met deze kit uit de sleutelset:

```sh
sudo sh herstel-offline.sh geheimen --wortel "$W" \
  --sleutelset /media/sleutelset --houders /root/houders --uit /srv/rtg-geheim
```

Wis `/srv/rtg-geheim` zodra de bestanden op hun plek staan.

## Als het niet lukt

Bij elke fout blijft er niets half achter en is de back-up niet veranderd. Lees de
regel erboven; die noemt de reden.

| Code | Betekenis | Wat u doet |
|---|---|---|
| 64 | de opdracht klopt niet | vergelijk hem met deze pagina |
| 65 | iets is niet echt, beschadigd of veranderd | gaat het over de **kit**: gebruik hem niet. Gaat het over de **back-up**: neem de kopie van de andere locatie of een oudere; het script noemt ze |
| 66 | een map of bestand is er niet | controleer de paden en of het medium is aangesloten |
| 69 | deze machine past niet bij de kit | de regel erboven zegt wat er mist: OpenSSL, de processorsoort of een nieuwere kit |
| 70 | het gereedschap zelf ging stuk | bewaar de hele uitvoer; probeer een andere machine |
| 73 | de map is niet leeg, of de schijf is vol of ongeschikt | kies een andere map voor `--uit` |
| 77 | geen beheerdersrechten | zet er `sudo` voor |
| 78 | een instelling, houder of wachtzin ontbreekt of is fout | te weinig houders, een verkeerde wachtzin of een tikfout in een getal van de kaart |

Bijzondere gevallen:

- **De sleutelhouders zijn gewisseld** en de nieuwe houders openen een oude back-up
  niet. Vraag de eigenaar om de nieuwste sleutelmap (die is niet geheim) en geef
  hem mee met `--sleutelmap MAP`, of gebruik een nieuwere kit.
- **De back-up is van voor de sleutelceremonie.** Dan staan er geen bestanden op
  `.manifest` in de map, wel op `.sha256`. Zo'n back-up gaat open met de oude
  offline sleutel: `--klassiek /media/offline/<sleutel>.pem` in plaats van
  `--houders`. Hij heeft geen handtekening; de kit kan niet zeggen of hij echt is.
- **De sleutelset is weg.** Met `--zonder-sleutelset` komen de database en de
  bestanden terug, maar niet de namen en niet het grootboek.

## Hoe lang duurde het, en wat is er kwijt?

Schrijf twee dingen op en geef ze aan de eigenaar:

1. **De hersteltijd (RTO).** `totaal-seconden` in het verslag is alleen het
   gereedschap. Tel de tijd erbij om de mensen, de kaart en de media bij elkaar te
   krijgen; dat is bijna altijd het langste deel.
2. **Het gegevensverlies (RPO).** Alles van na de stempel van de back-up is weg.

Noteer ook waar deze pagina onduidelijk was. Een proef geldt pas als bewijs dat
iemand anders het kan, als die ander het zonder hulp heeft gedaan.

## Wat deze kit niet bewijst

- Dat de back-up volledig was op het moment dat hij werd gemaakt. Hij is echt en
  ongeschonden; of alles erin zat, ziet iemand die RTG kent.
- Dat de cryptografie door buitenstaanders is beoordeeld. De kit gebruikt
  gestandaardiseerde algoritmen uit OpenSSL, klassiek en post-quantum samen. Een
  onafhankelijke beoordeling van het geheel is iets anders, en die staat hier niet.
- Dat de machine waarop u werkt te vertrouwen is. Wie die machine beheert, ziet
  alles wat erop wordt teruggezet.

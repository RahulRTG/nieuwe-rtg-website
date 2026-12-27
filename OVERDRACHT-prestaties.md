# Overdracht van de chat "prestaties" (27 december 2026)

De eigenaar heeft op 27 december in deze chat gekozen om te stoppen met bouwen en
alles over te dragen. Dit bestand is een werkbriefje en hoort niet in main.
Niets hieronder is samengevoegd. Basis van #808 bij het schrijven: `f4e149bf0`.

## Takken in een oogopslag

| Tak | Kop | PR | Stand |
|---|---|---|---|
| `claude/weekronde-756` | `d184b8d32` | #815 (concept, basis #808) | deel van #756; weekronde wordt hiermee nog niet groen |
| `claude/wacht-293` | `0637868ef` | #816 (concept, basis #808) | #293 gebouwd; keuring en registers nog niet gedraaid |
| `claude/pg19-overgang` | `b977673a8` | geen | hersteld na de tegenkeuring, daarna niet opnieuw gekeurd |
| `claude/betaalpad-tranche-7` | `d6caddacd` | geen | af en gekeurd op 18 december, tegen een oudere main |
| `claude/serene-shannon-7z6y8v` | `8033d8d76` | #794 (gesloten) | zit in #808; laten staan als bron |

**Moet `claude/pg19-overgang` mee in deze samenvoeging? Advies: nee.** Het is een
overgang van een echte database en de herstelde versie is nog niet opnieuw gekeurd.
#808 werkt op PostgreSQL 16. Neem hem als eigen PR na #808. Hetzelfde geldt voor
tranche 7: die wijzigt het opslagformaat (nu nog slapend).

## Eerst doen, voor #808 naar main gaat

**De stormproef vindt serverfouten bij geldroutes die op de commit van de weekronde
(`5503f2e80`) niet bestonden (toen 0).** Twee rondes op `f4e149bf0` met de fix van #815:

| Route | Ronde 1 | Ronde 2 |
|---|---|---|
| `/api/supplier/booking/status` | 16 | 18 |
| `/api/vak/offerte/akkoord` | 13 | 8 |
| `/api/booking/pay` | 12 | 9 |
| `/api/vak/ritme/stop` | 11 | 18 |
| `/api/supplier/handel/factureren` | 10 | 10 |
| `/api/supplier/service` | 7 | 9 |

Wat vaststaat (serverlog van ronde 2):
- Elke fout heeft dezelfde tekst: "De collectie suppliers bevat niet-opslagbare inhoud",
  uit `server/db/collectie-contract.js:53`. Dat contract keurt de hele collectie, dus een
  verkeerde waarde bij een zaak laat elke route zakken die `suppliers` meeschrijft.
- Daarnaast staat er 342 keer "factuur voor lid mislukt" in het log. Die route
  (`server/kern/lidacties/factuur.js`) vangt de fout op: de betaling gaat door, het lid
  krijgt de waarschuwing dat de factuur nog niet bevestigd is, en de proef telt het niet
  als serverfout. **Dit is dus groter dan de 69 en 72 fouten in de tabel.**
- De eerste melding komt vlak na het aanmaken van de eerste verhaalaccounts. Waarschijnlijk
  gaat het dus al mis bij de goede verhalen in rust, en niet door de rommel van de storm.

Wat niet vaststaat: welke waarde het is en wie hem schrijft. Volgens het contract is het
undefined, een niet-eindig getal, een functie of een bijzonder object, drie lagen diep in
een zaak (`suppliers[i].a.b`, of een laag dieper als `a` een lijst is).

Al geprobeerd zonder treffer: de zes routes los met rommel op een verse server (nette 400
en 404), en 7.446 rommelverzoeken over 1.241 leveranciersroutes. Volgende stap: de goede
verhalen in rust draaien op een verse server, en het contract tijdelijk het pad van de
waarde laten melden. Verdachte commits: `f275a671b` en `83dbb4af7`.

Ronde 2 is na de storm gestopt en heeft geen eindoordeel. Ronde 1 haalde 11 van de 12
drempels; alleen ROBUUSTHEID zakte.

## Issue #756: de weekronde

Af (in #815):
- De beproeving en tot-crash konden op #808 niet starten. Sinds `e860ca873` weigert
  `server/db/sqlite-bron.js` een datamap waarin al iets staat terwijl `store.db`
  ontbreekt, en beide proeven openden daar vooraf `server.log`. `proefmap()` in
  `scripts/lib/wegwerpserver.js` zet het log ernaast.
- Getoetst: `proefmap` 2/2, `wegwerpserver-takken` 9/9, `beproeving-contract` 8/8.

Niet af:
1. De serverfouten hierboven.
2. `npm run samenhang` zakt (2 onbewaakt, norm 0). `ENVELOP.json` wijst voor `auth`
   naar `server/opzet/diensten2.js` en voor `boardroomAuth` naar
   `server/kern/kantoor/index.js`. Ze staan nu in `server/opzet/lid-auth.js` en
   `server/kern/kantoor/boardroom.js`. Let op bij `boardroomAuth`: het register
   belooft `actor <- req.boardroomKey`, maar dat veld bestaat niet meer (TAKEN.md
   4.72); de actor staat nu in de envelop. Alleen het pad aanpassen is dus niet genoeg.
3. De job `dekking` in `ronde.yml` werd na 150 minuten afgekapt. De suite duurde 80
   minuten en 39 toetsbestanden zakten, omdat de job geen PostgreSQL, Redis, coturn,
   redis-server en espeak-ng heeft en ondiep uitcheckt. Richting: dezelfde diensten
   en pakketten als `toetsscherf` in `ci.yml`, en suite, samenhang met sabotage, en
   meetronde in aparte jobs. Geen timeout verlengen. Let op: jobs toevoegen of
   hernoemen verandert twee vastgelegde hashes in `scripts/lib/ci-voorbereiding.js`,
   en `registers-pr` hangt aan `dekking`.
4. `scripts/meetronde.js` noemt `auditproef` en `handelingproef` allebei twee keer in
   STAPPEN; de tweede `auditproef` heeft geen `--max`. Gezien, niet onderzocht.
5. `normverval` is op #808 niet nagekeken. Er vervallen schulden tussen 27 december
   en 10 januari.

Al opgelost in #808: de twee onbesliste routes in de rolscheiding (nu 8.448 pogingen,
0 lekken, 0 onbeslist) en de zeven losgeraakte sabotage-ankers (statisch nagekeken:
0 los; de sabotageronde zelf is niet gedraaid).

## Issue #293: de wacht

Af (in #816): de browsercanary draait nu dezelfde delen als `ci.yml` (5 schermdelen,
4 a11y-delen, een oordeel), elk met de bestaande grens van 45 minuten. De Slotsuite en
de bewijsladder tellen die delen alleen als ze letterlijk gelijk zijn aan `ci.yml`.
Lokaal ontbrekende rijen: 55 naar 53, de rest van de telling gelijk.

Getoetst: `wachtcanary` 4/4, `runnersluiting` 17/17, `ci-lokaal` 116/116, `ketenlokaal`
57 van 58 in de volle ronde; de ene gezakte is daarna aangepast en slaagt los.

Niet getoetst: `npm run check`, de volle suite, de registers (zeker `BEWIJSLADDER.json`
en `STILLEZING.json` moeten opnieuw), en een echte run op GitHub. `wacht.yml` draait op
een schema, dus of elk deel binnen 45 minuten blijft is nog niet bewezen.

## PostgreSQL 19 (`claude/pg19-overgang`)

Af: Compose, Dockerfile, CI, release en mutatieproef; een overgangswacht; de overzetting
met vergelijking (`scripts/docker/pg-migratie.sh`); de terugweg; `scripts/pgmigratieproef.js`.
Drie tegenkeuringen op `3b89b4b3a` vonden samen 24 punten, waarvan 3 ernstig (stil terug
op een verouderde 19, twee servers op een volume, en een verse 19 die gewist werd). De
commits daarna (`6b9358854` tot en met `b977673a8`) zijn het herstel.

Niet af:
- Na het herstel is de proef met echte containers op de samengevoegde stand niet
  afgerond, en de nieuwe tegenkeuring is niet gedraaid.
- De registers zijn van voor het herstel (`d875570bf`).
- De tak staat op de bewijsladder van voor #808 en is nog niet op #808 gezet. Botsingen
  zijn niet onderzocht.
- `scripts/docker/backup.sh` en `herstel.sh` horen bij de chat over post-quantum;
  daar is met opzet niets aan veranderd.

## Betaalpad, tranche 7 (`claude/betaalpad-tranche-7`)

Af: de slapende deelrijenmotor (opslag per record), houdbaar bevonden op 18 december.

Niet af: registers, mutatieronde over de drie deelrijentoetsen, samenvoegen met de keten
in `server/db/sqlite-save.js`, en overzetten op #808. Oudere commits missen de juiste
trailer.

Bekende zwaktes voor de PR-tekst:
- De versleuteling bindt geen volgorde of versie. Wie bij de bestanden kan en de sleutel
  heeft, kan stil een oude ledenrij terugzetten of een lid weghalen.
- Zeven mutanten op grafsteencontroles overleven, plus twee op voorbestaande regels in
  `sqlite-save.js`; er is geen bereikbaar effect gevonden.
- De wedloop van twee opstartende processen is alleen nagebootst.

Al in main voor deze tranche, los van deze tak: `merge3` (`server/db/merge.js`) kan via
de trackerproxy op `Object.prototype` schrijven en sleutels verliezen als de basis een
eigen sleutel `__proto__` met een niet-objectwaarde draagt en beide kanten hem niet meer
hebben. Nagedraaid op main `5503f2e80`, niet op #808. Dit verdient een eigen herstel-PR.

## Open besluiten voor de eigenaar

- Tranche 8 (het bewijsvlak per record): eerst beslissen of volgorde en versie in de
  versleuteling gebonden worden.
- Bewijsladder: D5 (CodeQL lokaal), D7 (grendel van de mutatieproef) en D8 (macOS). Tot
  dan tellen die niet als lokaal.
- De samenvoeging van PostgreSQL 19. Het akkoord "mergen als groen" gold voor de situatie
  van voor #808; vraag het opnieuw.

Al besloten over de bewijsladder: een norm gaat nooit omhoog; het doel was 21 en daarna 0;
lokaal is wat `ci-lokaal --alle` draait op het referentieprofiel; wat alleen in CI kan heeft
een eigen sleutel; de keten-laag van de Slotsuite eist WebKit. De twee WebKit-toetsen hebben
nog geen groene lokale run.

## Opruimlijst (eerst nagaan wat #787, #791 en #808 al oplosten)

1. `--test-force-exit` in `scripts/test-runner.js` en `scripts/registerklopt.js` kapt de
   uitvoer van toetsbestanden af. Tellingen worden te laag en een overgeslagen toets in de
   staart blijft onzichtbaar; een gezakte toets niet. Wat hielp: stdout in het kindproces
   blokkerend zetten (0 van 15 keer verlies).
2. Geen toets draait het oordeel van het hoofdprogramma van `registerklopt`.
3. Achtergebleven tijdelijke mappen met sleutelbestanden na `routekaart.js`,
   `rondepr.test.js` en enkele andere toetsen.
4. `tot-crash` liep lokaal uit zijn geheugen.
5. `world-desktop-beelden.e2e.js` staat in geen enkele toetslijst.
6. coturn ontbreekt in twee CI-jobs.
7. De nagebootste Docker in de toetsen schrijft `staat.json` niet in een keer weg.
8. Een kapot YAML-bestand gaat stil door `W.ontleed`.
9. De idemproef komt in `meetronde.js` boven zijn 45 minuten.
10. De salonveeg-toets vastzetten, en de telling van het appmenu laten zeggen wat er hangt.
11. De spoelronde van 5 seconden van de schaduwtellers van het kantoor gaat nog via het
    trage collectiepad.
12. Een slotronde van de herhaalproef met stillere tikkers.

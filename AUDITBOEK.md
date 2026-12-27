# AUDITBOEK — duurzame auditrijen in PostgreSQL met een anker buiten PostgreSQL

Garantie 3 van de releasefase (6 oktober 2026). Code: `server/kern/auditboek/`, bediening `scripts/auditboek.js`, tests `test/auditboek.pg.test.js`, `test/auditboek-cli.pg.test.js`, `test/kritiekspoor-auditboek.pg.test.js` en, zonder database, `test/auditanker-hybride.test.js`. De PostgreSQL-stand van de twee oudere sporen staat in [AUDITOPSLAG.md](AUDITOPSLAG.md).

## Wat het is

Een gesloten lijst gebeurtenissen (`gebeurtenissen.js`) wordt als rij in `auditboek` vastgelegd, geketend met een volledige SHA-256 (domeinprefix `RTG:AUDITBOEK:v1`), met per rij een volgnummer, tijd, actor en een canonieke JSON-regel. Periodiek tekent een aparte ankerdienst met twee sleutels die NIET in de database of de app staan (Ed25519 en ML-DSA-87) een anker (kop-nummer + kop-hash + vorig anker) en zet dat in minstens twee write-once bestemmingen buiten PostgreSQL (map met bestanden `0444`, of https-sink). De verificatie legt de keten naast de ankers.

Beide handtekeningen moeten kloppen (formaat `rtg-auditanker-v2`, `deploy/TRUST.md`). Een anker moet over jaren nog iets bewijzen, en dan kan een Ed25519-sleutel uit zijn publieke helft te herleiden zijn. Er was nog geen ankersleutel, dus er is geen oude vorm die nog meetelt.

## De gebeurtenissen (security, beheer, release, promotie, rollback)

Een gesloten catalogus; wat er niet staat kan het boek niet in. Elke waarde heeft een TYPE met een vorm (digest, commit, pad zonder querystring, reden-code); een waarde die niet past wordt geweigerd, niet geschoond. Er is geen vrij tekstveld, dus een wachtwoord, token, e-mailadres of PEM-sleutel past nergens.

| Categorie | Type | Wordt vandaag geschreven door |
|---|---|---|
| security | `kritiek.toegestaan` | `opzet/kritiekspoor.js` (PostgreSQL-modus, vóór de handeling, 503 bij falen) |
| security | `kritiek.geweigerd`, `bezitsbewijs.geweigerd`, `sessie.ingetrokken`, `inzage.kluis` | **niemand** — gecatalogiseerd, schrijvers niet aangesloten |
| beheer | `auditboek.init`, `auditboek.verificatie`, `auditboek.retentie` | `scripts/auditboek.js` en `bewaring.js` |
| beheer | `beheer.rol.gewijzigd`, `beheer.sleutel.gewisseld`, `beheer.config.gewijzigd` | **niemand** — gecatalogiseerd, schrijvers niet aangesloten |
| release | `release.kandidaat.gebouwd`, `release.kandidaat.getest`, `release.gate` | `scripts/artefactketen.js` (bij `promoveer --auditboek` uit de ondertekende keten); `release.gate` niemand |
| promotie | `promotie.aangevraagd`, `promotie.geweigerd`, `promotie.uitgevoerd` | `scripts/artefactketen.js promoveer`, `noteer-uitgevoerd` (door `live.sh deploy`) |
| rollback | `rollback.aangevraagd`, `rollback.geweigerd`, `rollback.uitgevoerd` | `scripts/artefactketen.js terugdraai`, `noteer-uitgevoerd` (door `live.sh rollback`) |

De actor komt uit de sessie of de CI-run, nooit uit het verzoek; een sleutel die geen codenaam/rol/run-id is wordt gepseudonimiseerd (`h:` + SHA-256-prefix).

## Garanties en hoe ze zijn bewezen

| Eis | Mechanisme | Bewijs |
|---|---|---|
| Duurzaam | één transactie per regel, `synchronous_commit=on`, terugkeer pas na COMMIT; falen = `AUDIT_NIET_VASTGELEGD` | `auditboek.pg` 12 (PG weg), `kritiekspoor-auditboek.pg` 4 (503) |
| Geen UPDATE/DELETE/TRUNCATE door de app | triggers op alle vier tabellen | `auditboek.pg` 4 |
| Herschrijven + keten opnieuw uitrekenen door een beheerder | het anker kent de oorspronkelijke kop-hash: `herschreven` | `auditboek.pg` 5 |
| Kop afknippen | `ingekort` t.o.v. het anker | `auditboek.pg` 6 |
| Regel schrappen / kolom wijzigen | `ketenGebroken` / `kolommenAfwijkend` | `auditboek.pg` 7 |
| Vals anker | Ed25519 én ML-DSA-87 + twee vaste publieke sleutels + boek-id | `auditboek.pg` 8, `auditanker-hybride` |
| Anker met één handtekening, van het oude formaat of van een andere rol | telt niet; het formaat, het domein en beide sleutels staan onder de handtekening | `auditanker-hybride` |
| Node die ML-DSA-87 niet kan nakijken | `ankerNietNaTeKijken`: `niet-vast-te-stellen`, dus niet groen en ook niet "vervalst" | `auditboek-cli.pg`, `hybride-oude-node` |
| Anker kwijt in één sink / alle sinks | `sinkAchterstand` (herstel via `gelijkTrekken`) / `ankerVerdwenen` | `auditboek.pg` 9, 10 |
| Sink onbereikbaar | `niet-vast-te-stellen`, nooit groen; schrijven werkt door; `minSinks` bewaakt ankeren | `auditboek.pg` 11, `auditboek-cli.pg` |
| Retentie | 730 dagen, alleen na strikte verificatie + een nagekeken anker uit de bestemmingen dat ouder is dan de termijn en de regels dekt + checkpoint + retentieregel in één transactie | `auditboek.pg` 14, 15, 16 |
| Geen geheimen | gesloten catalogus met vormen | `auditboek.pg` 3 |
| Productie zonder extern anker | start weigert (`config/productie-auditboek.js`), ook als een publieke sleutel ontbreekt of niet te lezen is, of als er een private in de app staat | `auditboek-cli.pg` (productiekeuring), `auditanker-hybride` |
| Uitrol op een host die niet kan ankeren | `live.sh deploy` vraagt `auditboek.js kan-ankeren` vóór de wissel. Die leest ook de ankers die er al staan: van een ander boek, van een ander sleutelpaar of een map zonder schrijfrecht is een nee, en een database die vanaf de host niet te bereiken is ook. Alleen bij de eerste uitrol (`--eerste-uitrol`: er draait geen app en er is geen `.rtg-live-release`) blijft dat laatste open | `auditanker-hybride`, `auditboek.pg` 24 |
| Twee verankeraars tegelijk | nummer kiezen en wegzetten gebeurt onder een eigen slot in PostgreSQL, en alleen als `minSinks` bestemmingen te lezen zijn; anders zouden twee bestemmingen elk een ander anker met hetzelfde nummer houden, en dat is niet te herstellen. `minSinks` is daarom altijd minstens een meerderheid van de ingestelde bestemmingen, wat `NODE_ENV` of `RTG_AUDIT_ANKER_MIN_SINKS` ook zegt | `auditboek.pg` 19 t/m 21a, `auditboek-cli.pg`, `auditanker-hybride` |

## Falen en herstel

- **PostgreSQL weg**: er komt geen regel; de kritieke handeling en elke releasestap stoppen. Herstel: database terug; er is niets "later" in te halen en dat is de bedoeling.
- **Sink weg**: schrijven loopt door; verificatie zegt `niet vast te stellen` (exit 2); ankeren vereist `minSinks` ontvangers. Zodra de sink terug is trekt het volgende anker hem gelijk. Met twee bestemmingen ligt het ankeren dus stil zolang er een weg is. De fout noemt per bestemming de reden, en een https-sink die vijf seconden niets stuurt telt als weg. Bij het wegzetten van een anker moet het hele antwoord er binnen vijf seconden zijn; de lijst teruglezen mag tien minuten duren zolang er gegevens blijven komen.
- **Anker vervalst of verdwenen**: fatale bevinding (exit 1).
- **Node te oud**: ankeren vraagt Node 24.7 of nieuwer. De dienst zet dan geen anker en zegt elke ronde welke Node nodig is; een releasestap stopt. Na zes uur slaat `ankerVerouderd` aan.
- **Kapotte keten**: fatale bevinding; bewaring weigert op een boek dat niet strikt verifieert, zodat bewijs van manipulatie niet kan worden weggesnoeid.

## Wat het NIET bewijst (grenzen)

- Een superuser of eigenaar van de tabellen kan triggers uitzetten. De triggers beschermen tegen applicatiefouten, niet tegen de beheerder; tegen de beheerder helpt alleen het externe anker, en dat detecteert achteraf, het voorkomt niet.
- Tussen twee ankers is er een venster: regels na het laatste anker zijn pas na het volgende anker tegen herschrijving door een beheerder beschermd. `noteerEnAnker` (release-, promotie- en rollbackstappen) sluit dat venster per stap; gewone kritieke regels hebben het venster van de ankerdienst (standaard 15 min, maximale leeftijd 6 uur).
- Een anker dat in dezelfde vertrouwensgrens staat als de database is geen anker. De sinks moeten echt elders staan (andere host, ander account); dat controleert de code niet.
- Een https-sink moet TLS 1.3 met een hybride groep spreken (X25519MLKEM768). Kan hij dat niet, dan komt er geen verbinding en telt hij als weg; `RTG_TLS_INTERN_VOORKEUR` met zijn hostnaam laat hem bewust terugvallen, en dat staat in het log.
- Dat de ankerdienst DRAAIT en dat de sleutel en de sinks bestaan, is een actie van de eigenaar. Zonder `deploy/audit-anker.pub`, `deploy/audit-anker.mldsa87.pub` en twee sinks weigert productie op PostgreSQL te starten; zonder draaiende dienst slaat verificatie op `ankerVerouderd` aan.
- De ankersleutels zijn niet te roteren: alle ankers van een boek worden met hetzelfde paar nagekeken, dus een nieuw paar maakt de bestaande ankers ongeldig.
- Een anker is 6,5 kB, waar één Ed25519-handtekening 0,3 kB gaf. Bij een anker per kwartier is dat 227 MB per jaar per bestemming. Verankeren leest de hele lijst en kijkt daarvan alleen de laatste handtekening na: die ligt vast op de hash van haar voorganger, en zo verder terug. Verifiëren kijkt ze elke ronde allemaal na, want een oude handtekening die niet meer klopt is een bevinding; gemeten kost dat 0,7 tot 0,9 ms per anker, dus na een jaar een halve minuut per bestemming. Een langere `RTG_AUDIT_DIENST_MS` scheelt evenredig, tot de grens van zes uur. Een controle die alleen het nieuwe deel naloopt, is er niet.
- Een https-bestemming geeft de hele lijst in één antwoord. Node leest daar hooguit 512 MB van, en dat is bij een anker per kwartier na ruim twee jaar bereikt (berekend: 81.467 ankers; een proef met 83.000 liep erop stuk). De tien minuten voor die lijst vragen dan een lijn van ongeveer 7 Mbit/s. Duurt het lezen langer dan een halve minuut (`PG_STATEMENT_MS`), dan mislukt een tweede verankering die op dat moment op het slot wacht; de volgende ronde haalt dat in. Een map heeft die grens niet. Voor een boek dat langer loopt, hoort de lijst eerst in delen op te vragen te zijn; dat is er niet.
- `kan-ankeren` ziet niet of een https-dienst iets aanneemt, want daarvoor zou het iets moeten sturen. Draait de database nog niet bij een eerste uitrol, dan zegt de uitslag dat het boek niet is nagekeken; is zij na de wissel vanaf de host nog steeds niet te bereiken, dan eindigt de uitrol met code 70.
- De releasestappen draaien op de host en niet in een container. Zij hebben daar een adres nodig dat vanaf de host werkt, in `RTG_AUDIT_DATABASE_URL`. De naam `postgres` uit `docker-compose.yml` bestaat alleen in de containers en die PostgreSQL heeft geen poort op de host; `live.sh` regelt die weg niet.
- Drie of meer bestemmingen sluiten een splitsing niet helemaal uit. Neemt een minderheid het nieuwe anker aan en is juist die minderheid bij de volgende ronde weg, dan kiest die ronde hetzelfde nummer nog eens. Met precies twee kan dat niet, want dan zijn ze steeds allebei nodig.
- De schrijvers voor de gecatalogiseerde-maar-niet-aangesloten gebeurtenissen (zie tabel) ontbreken.

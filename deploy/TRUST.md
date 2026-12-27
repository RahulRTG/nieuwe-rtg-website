# Release-trust: drie releasebevoegdheden

Deze policy vervangt de gedeelde build-/evidence-sleutel. De migratie maakt
geen echte sleutels aan en verleent niemand automatisch releasebevoegdheid.

| Rol | Private secrets | Publieke verificatieankers | Signature-domein |
|---|---|---|---|
| Build | `RTG_RELEASE_SIGN_KEY`, `RTG_RELEASE_SIGN_KEY_PQ` | `deploy/release-sleutel.pub`, `deploy/release-sleutel.mldsa87.pub` | `RTG:BUILD:v1`, met twee ankers `RTG:BUILD:v2` |
| Externe beoordeling | `RTG_EVIDENCE_SIGN_KEY`, `RTG_EVIDENCE_SIGN_KEY_PQ` | `deploy/evidence-sleutel.pub`, `deploy/evidence-sleutel.mldsa87.pub` | `RTG:EXTERNAL-EVIDENCE:v1`, met twee ankers `RTG:EXTERNAL-EVIDENCE:v2` |
| Promotie | `RTG_PROMOTION_SIGN_KEY`, `RTG_PROMOTION_SIGN_KEY_PQ` | `deploy/promotie-sleutel.pub`, `deploy/promotie-sleutel.mldsa87.pub` | `RTG:PROMOTION:v1`, met twee ankers `RTG:PROMOTION:v2` |

Alle drie publieke Ed25519-ankers moeten aanwezig zijn. Vergelijking van de
DER-gecodeerde publieke sleutels voorkomt dat verschillende PEM-weergaven
het hergebruik van één sleutel verhullen; dat geldt ook voor de tweede ankers.
Het document kan zijn eigen verificatiesleutel niet aanleveren. Signers
controleren vóór ondertekening dat hun private key bij hun eigen vaste rolanker
hoort.

## Eén of twee ankers per rol

De publieke Ed25519-ankers staan in Git. Wie later een kwantumcomputer heeft die
groot genoeg is, rekent daaruit de private helft uit en tekent elke release.
Daarom hoort er per rol een tweede anker bij, voor ML-DSA-87 (FIPS 204). Dat
stelsel is jong; daarom vervangt het Ed25519 niet en moeten beide kloppen.

Het tweede bestand is een ratel. Zodra het voor een rol gecommit is:

- telt voor die rol alleen een handtekening van beide sleutels samen. Alleen
  Ed25519 wordt geweigerd, ook van de juiste sleutel;
- is een beschadigd tweede anker een fout, en geen reden om op het eerste terug
  te vallen;
- is er geen schakelaar terug. `npm run check` (regel 54) zakt als een tweede
  anker verdwijnt terwijl het eerste blijft staan. Vervangen mag: dat is rotatie.

Zolang het tweede bestand ontbreekt, werkt de rol met Ed25519 alleen. Dat gat
staat met naam in `npm run check`, `npm run productie:status` en
`imageherkomst.js --sleutelcontrole`. **Vandaag heeft nog geen enkele rol een
tweede anker**; hoe het er komt staat onder
[De tweede sleutel per rol](#de-tweede-sleutel-per-rol).

De externe **meetrunner** is bewust geen vierde releasebevoegdheid: hij mag
alleen waarnemingen attesteren en kan geen dossier goedkeuren of kandidaat
promoveren. Zijn aparte, versioned publieke ankers staan als
`deploy/evidence-runner-vN.pub` (en `.mldsa87.pub`) in de betreffende
releasecommit. Zowel de bewijsproducent als de latere dossierverifier
controleren de oorspronkelijke runnerhandtekening; de evidence-signer kan haar
niet vervangen. Zie [EVIDENCE-RUNNER.md](EVIDENCE-RUNNER.md).

## Signaturecontract

Een rol met één anker tekent `UTF8(domein) || 0x00 || payload`. Een rol met twee
ankers tekent met elke sleutel dezelfde bytes:

```text
UTF8(domein) || 0x00 || UTF8("ed25519+ml-dsa-87") || 0x00
  || SHA256(spki_der(ed25519_public)) || SHA256(spki_der(mldsa87_public))
  || payload
```

De handtekening is dan één regel, `v2.<base64 Ed25519>.<base64 ML-DSA-87>`, met
exact 64 en 4627 bytes. Welke stelsels en welke sleutels het zijn staat dus onder
de handtekening. Het anker beslist welk stelsel geldt, nooit het document. De
code staat in `server/lib/hybride-handtekening.js`; alle rekenwerk zit in OpenSSL,
en `test/fixtures/hybride-handtekening.json` is door Go getekend.

Buildherkomst gebruikt de bestaande canonieke JSON-payload zonder
`handtekening`; externe dossiers en promotiebesluiten gebruiken de exacte
documentbytes. Elk document bevat ook het verplichte veld `ondertekenDomein`;
het moet bij de verwachte rol passen, en met twee ankers is dat het v2-domein.

Nieuwe formaten zijn `rtg-herkomst-v2`, `rtg-external-release-v3` en
`rtg-productie-promotie-v2`. Oude formaten en oude signatures zonder domein
worden geweigerd. Alleen een versielabel wijzigen helpt niet: de signature
bindt de oorspronkelijke bytes én het domein. Een build-private-key kan
wiskundig willekeurige bytes tekenen, maar levert geen geldig promotiebesluit
op: de promotieverifier gebruikt uitsluitend het afzonderlijke promotieanker.

Tekenen met twee sleutels vraagt **Node 24.7 of nieuwer**. Een oudere Node
weigert en zegt dat erbij. Nakijken kan ook met Node 22 en OpenSSL 3.5; een Node
die het niet kan, keurt niets goed en noemt dat geen valse handtekening.

## De vierde sleutel: het auditanker (BEWUST geen release-rol)

Het PostgreSQL-auditboek (`server/kern/auditboek`, [AUDITBOEK.md](../AUDITBOEK.md))
krijgt zijn bewijskracht van een ondertekend anker buiten de database. Die sleutel
staat bewust NIET in `ROLES` hierboven: `anchors()` eist precies drie rollen en
een vierde zou elke releaseverifier laten breken. Het is een eigen, vast anker:

| Rol | Private secrets | Publieke verificatieankers | Signature-domein |
|---|---|---|---|
| Auditanker | `RTG_AUDIT_ANKER_SIGN_KEY` en `RTG_AUDIT_ANKER_SIGN_KEY_PQ` | `deploy/audit-anker.pub` en `deploy/audit-anker.mldsa87.pub` | `RTG:AUDIT-ANKER:v2` |

Hier is geen ratel, want er is geen stand met één sleutel: er is nooit een
ankersleutel gemaakt, dus er is ook geen oud anker dat nog moet meetellen. Beide
bestanden horen er te zijn. Zolang er een ontbreekt weigert een productiestart op
PostgreSQL, en een half auditanker laat `npm run check` zakken.

De publieke sleutels horen in de repository (zoals de andere ankers); de private
in een secrets manager, uitsluitend waar wordt verankerd: bij het proces dat
`scripts/auditboek.js dienst` draait, en op de host die een releasestap vastlegt
(`scripts/artefactketen.js … --auditboek`, `live.sh deploy` en `rollback`). **De app
mag ze nooit krijgen**: de productiekeuring weigert een app met een van de twee.
Dit repository maakt ze niet aan en verleent niemand automatisch
ankerbevoegdheid. Of een host kan ankeren, zegt `node scripts/auditboek.js
kan-ankeren`; `live.sh deploy` vraagt dat voordat hij iets wisselt.

Deze sleutels zijn vandaag niet te roteren: alle ankers van een boek worden met
hetzelfde paar nagekeken. Vervangen maakt de bestaande ankers ongeldig.

## Eenmalige bevoegde bootstrap

1. De eigenaar wijst custodians aan voor build, onafhankelijke externe
   beoordeling en menselijke promotie. Leg hun bevoegdheden en de drie
   publieke fingerprints in het bevoegde wijzigingsbesluit vast.
2. Laat drie verschillende Ed25519-sleutelparen rechtstreeks in hun
   toegewezen secret stores genereren/importeren. Exporteer private keys niet
   naar Git, een outputdirectory, chat, terminal, screenshots of auditlogs.
3. Commit uitsluitend de drie publieke SPKI-PEM-bestanden op de kandidaatbranch.
   Elke wijziging aan een trustanker levert een nieuwe kandidaatcommit op.
4. Stel alleen `RTG_RELEASE_SIGN_KEY` (en zijn `_PQ`) als GitHub
   Actions-buildsecret in. De evidencekeys blijven bij de externe beoordelaar in
   een aparte beschermde omgeving; de promotionkeys uitsluitend bij de menselijke
   release-authority. De imageworkflow ontvangt geen evidence- of promotionsecret.
5. Draai de build-sleutelcontrole en bouw één exact imagepaar. Externe
   attestatie en promotie blijven afzonderlijke latere besluiten; een
   geslaagde bootstrap maakt de release niet READY.

De oude CLI-optie `--nieuwe-sleutel` faalt bewust zonder sleutelmateriaal af te
drukken. Er is geen tijdelijke productie-testsleutel of impliciete fallback.

## De tweede sleutel per rol

De bewaarder van een rol maakt zijn eigen tweede sleutel, op zijn eigen machine,
in een schone checkout van de kandidaatbranch. De opdrachten hieronder zetten de
private helft in een variabele en geven hem door aan de kluis; hij komt niet in
een bestand, op het scherm of in de lijst van processen. Deel uw scherm niet.

**1. Zet `maak` klaar.** Dat kan met Node 24.7 of nieuwer:

<!-- ceremonie:maak-node -->
```sh
maak() { node -e '
  const [soort, bestand] = process.argv.slice(1);
  if (process.stdout.isTTY) throw new Error("vang de uitvoer op, anders staat de private sleutel op het scherm");
  const paar = require("node:crypto").generateKeyPairSync(soort);
  require("node:fs").writeFileSync(bestand, paar.publicKey.export({ type: "spki", format: "pem" }), { flag: "wx" });
  process.stdout.write(Buffer.from(paar.privateKey.export({ type: "pkcs8", format: "pem" })).toString("base64"));
' "$1" "$2"; }
```

Of met OpenSSL 3.5 of nieuwer. Kijk eerst met `openssl version`: het `openssl` van
macOS zelf is LibreSSL, en dat kent ML-DSA niet.

<!-- ceremonie:maak-openssl -->
```sh
maak() {
  if [ -t 1 ] || [ -e "$2" ]; then echo "geweigerd: $2 bestaat al, of dit komt op het scherm" >&2; return 1; fi
  paar=$(openssl genpkey -algorithm "$1" -provparam ml-dsa.output_formats=seed-only) &&
    printf '%s\n' "$paar" | openssl pkey -pubout -out "$2" &&
    printf '%s\n' "$paar" | openssl base64 -A
}
```

Beide weigeren als het publieke bestand er al staat. Ging er daarna iets mis, gooi
dan dat bestand weg en begin opnieuw; van een half bewaard paar is niets te redden.

**2. Maak het paar en bewaar de private helft.** Build, in GitHub Actions:

<!-- ceremonie:build -->
```sh
geheim=$(maak ml-dsa-87 deploy/release-sleutel.mldsa87.pub) && printf %s "$geheim" | gh secret set RTG_RELEASE_SIGN_KEY_PQ
unset geheim
```

Externe beoordeling en promotie, elk in de Keychain waar hun eerste sleutel al staat:

<!-- ceremonie:evidence -->
```sh
geheim=$(maak ml-dsa-87 deploy/evidence-sleutel.mldsa87.pub) && printf 'add-generic-password -a rtg-owner -s nl.rtg.release.evidence.mldsa87.v1 -T "" -w %s\n' "$geheim" | security -i
unset geheim
```

<!-- ceremonie:promotion -->
```sh
geheim=$(maak ml-dsa-87 deploy/promotie-sleutel.mldsa87.pub) && printf 'add-generic-password -a rtg-owner -s nl.rtg.release.promotion.mldsa87.v1 -T "" -w %s\n' "$geheim" | security -i
unset geheim
```

Het auditanker krijgt meteen beide sleutels, allebei in de kluis van de ankerdienst:
`maak ed25519 deploy/audit-anker.pub` voor `RTG_AUDIT_ANKER_SIGN_KEY` en
`maak ml-dsa-87 deploy/audit-anker.mldsa87.pub` voor `RTG_AUDIT_ANKER_SIGN_KEY_PQ`. De
meetrunner doet hetzelfde met `deploy/evidence-runner-v1.pub` en
`deploy/evidence-runner-v1.mldsa87.pub`, in zijn eigen kluis.

**3. Leg de vingerafdrukken vast.** Dit is de SHA-256 van de publieke sleutel in
SPKI DER. Het vraagt geen ML-DSA van OpenSSL; met 3.0 werkt het ook:

<!-- ceremonie:vingerafdruk -->
```sh
for f in deploy/*.mldsa87.pub; do echo "$f $(sed '/^-/d' "$f" | openssl base64 -d | openssl dgst -sha256)"; done
```

Zet ze in het bevoegde wijzigingsbesluit en in `deploy/OWNER-CUSTODY.json`, bij de
rol en naast de eerste: `publicFile`, `publicKeySha256`, `domain` (het v2-domein) en
de kluis. Laat de bewaarder ze via een ander kanaal bevestigen.

**4. Kijk uw eigen paar na.** Dit tekent niets en vraagt Node 24.7 of nieuwer. Voor
de externe beoordeling, en voor promotie met `PROMOTION`, `promotion` en
`RTG_PROMOTION_SIGN_KEY`:

<!-- ceremonie:controle -->
```sh
RTG_EVIDENCE_SIGN_KEY="$(security find-generic-password -a rtg-owner -s nl.rtg.release.evidence.ed25519.v1 -w)" \
RTG_EVIDENCE_SIGN_KEY_PQ="$(security find-generic-password -a rtg-owner -s nl.rtg.release.evidence.mldsa87.v1 -w)" \
  node scripts/imageherkomst.js --sleutelcontrole --rol=EVIDENCE
```

De vingerafdrukken die hij afdrukt, moeten die van stap 3 zijn. Het buildsecret is
bij GitHub niet terug te lezen; dat paar kijkt `release-image.yml` zelf na, voordat
er iets gebouwd wordt.

**5. Geef de build beide secrets.** In `release-image.yml` (vijf stappen) en
`release-native.yml` (één stap) hoort onder elke regel met `RTG_RELEASE_SIGN_KEY`:

```yaml
RTG_RELEASE_SIGN_KEY_PQ: ${{ secrets.RTG_RELEASE_SIGN_KEY_PQ }}
```

Vergeet u er een, dan zakt `npm run check` met de naam van de stap.

**6. Commit de publieke bestanden, alle drie de rollen in één commit.** Iedere
bewaarder levert alleen zijn publieke bestand aan. De artefactketen bevat records van
de bouwrol én van de promotierol; zet u ze na elkaar om, dan begint de keten twee keer
opnieuw.

### Wat er op dat moment verandert

- Wat met alleen Ed25519 getekend is, telt niet meer: herkomst, artefactketen,
  extern dossier, promotie en het vorige native pakket. Bewaar het als historisch
  dossier. De kandidaat van na de commit begint een nieuwe keten.
- Een draaiende release is daarmee geen bewezen rollbackdoel meer, en `live.sh
  deploy` weigert hem te vervangen (exit 65). Zet de ankers daarom **vóór de eerste
  productie-uitrol**. Draait productie al, dan moet dat image eerst opnieuw door de
  keten, of is de uitrol bewust een eerste uitrol zonder rollbackdoel. Dat is bij
  elke rotatie zo.
- Een extern dossier noemt voortaan `RTG:EXTERNAL-EVIDENCE:v2`. Het voorbeeld in
  `deploy/external-release.example.json` staat nog op v1.
- Wie tekent, heeft Node 24.7 of nieuwer nodig. De workflows draaien op `.nvmrc`;
  let dus op de machine van de beoordelaar, die van de release-authority en, voor
  het auditanker, de productiehost.

### Eerst oefenen

`node --test test/signing-repetitie.test.js` loopt met Node 24.7 of nieuwer de hele
weg met synthetische sleutels, ook met de opdrachten uit dit document. `gh` en
`security` zijn daar nagemaakt. **De opdrachten zijn dus nog nooit tegen GitHub of
een echte Keychain gedraaid.** Probeer ze eerst met een weggooinaam (`RTG_PROEF`,
`nl.rtg.proef`) en lees het Keychain-item terug voordat u een echte sleutel maakt.

## Migratie, rotatie en herstel

Inventariseer bestaande statements voordat deze kandidaat wordt gebruikt.
Bewaar oude artifacts, publieke ankers en bewijzen als historisch dossier;
presenteer ze niet als bewijs voor de nieuwe kandidaat. Laat externe dossiers
opnieuw beoordelen en ondertekenen voor de nieuwe commit. Buildherkomst moet
bij exact de nieuwe imagebytes horen; promotie volgt pas na de volledige
releasebeslissing. Er is geen automatische acceptatie van legacy signatures.

Rotatie of intrekking vervangt het betreffende publieke anker in een nieuwe
kandidaat. De verifier accepteert daarna de oude signer niet meer. Bij een rol met
twee ankers is één vervangen helft genoeg: de vingerafdruk van beide sleutels staat
onder elke handtekening. Alle statements worden opnieuw aan de kandidaat gebonden;
privésleutelherstel mag nooit een ingetrokken identiteit stilzwijgend opnieuw
bevoegd maken. Bewaar oude secrets volgens het beleid van de secret store; kopieer
ze niet naar de repository als herstelmechanisme.

Repetities gebruiken uitsluitend geïsoleerde synthetische testidentiteiten.
Ze bewijzen domein-/rolgrenzen, niet de bevoegdheid van een echte beoordelaar,
het gedrag van een provider of productiegeschiktheid van een image.

De generale repetitie staat in `test/signing-repetitie.test.js`: de
signingstappen van `release-image.yml` (sleutelcontrole, bronbewijs, SBOM,
binden, controle) als proces, in een gecommitte proefboom met drie synthetische
ankers en nog eens met zes, en met dezelfde vlaggen als de workflow. Docker zit er
niet in: de pakketlijst komt uit een vast bestand en de digests zijn synthetisch.

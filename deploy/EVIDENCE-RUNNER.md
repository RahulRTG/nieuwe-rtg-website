# Externe meetrunner: trustcontract v2

De meetrunner heeft een eigen bevoegdheid. De latere ondertekening van het
externe dossier vervangt zijn handtekening niet.

## Een runneranker vastzetten

1. Genereer de Ed25519-private key én de ML-DSA-87-private key rechtstreeks in
   de runner-secretstore. De opdrachten staan in [TRUST.md](TRUST.md).
2. Verifieer beide publieke fingerprints via een onafhankelijk kanaal.
3. Commit uitsluitend de publieke SPKI-PEM's, samen in één commit, als
   `deploy/evidence-runner-v1.pub` en `deploy/evidence-runner-v1.mldsa87.pub`.
4. Zet op de releasehost `RTG_EVIDENCE_RUNNER_TRUST_VERSION=v1`.

Er is nog geen runneranker, dus versie 1 kan meteen met twee sleutels beginnen.
Een versie met alleen het Ed25519-bestand werkt ook, met één handtekening. Zodra
één versie er twee heeft, wordt elke versie met één sleutel geweigerd. Een runner
die later een tweede sleutel krijgt, krijgt daarom een nieuwe versie met beide
bestanden.

`RTG_EVIDENCE_RUNNER_PUBLIC_KEY_FILE` wordt geweigerd. Een willekeurig
runtimepad zou een gecompromitteerde host immers zijn eigen vertrouwde runner
laten aanwijzen. Rotatie maakt een nieuwe versie (`v2`, `v3`, ...), een nieuwe
commit en nieuwe releasebewijzen; een bestaand anker wordt niet overschreven.

## Ondertekend antwoord

Een antwoord gebruikt `rtg-external-measurement-v2` en bevat verplicht dezelfde
`runnerTrustVersion` als het verzoek. Canonical JSON sorteert objectsleutels
recursief; arrayvolgorde blijft betekenisvol.

**Een versie met twee ankers** tekent dezelfde bytes twee keer, een keer per
sleutel:

```text
UTF8("RTG:EXTERNAL-MEASUREMENT:v3") || 0x00 || UTF8("ed25519+ml-dsa-87") || 0x00
  || SHA256(spki_der(ed25519_public)) || SHA256(spki_der(mldsa87_public))
  || UTF8(canonical_json(response_without_signature))
```

`signature` is dan één regel: `v2.<base64 Ed25519>.<base64 ML-DSA-87>`, met
standaard base64 inclusief opvulling en zonder regeleinde. De eerste handtekening
is exact 64 bytes, de tweede exact 4627. ML-DSA-87 is de gewone vorm uit FIPS 204
met een lege context, dus niet HashML-DSA. Beide moeten kloppen; een handtekening
alleen telt niet, ook niet als zij van de juiste sleutel is.

Een andere uitvoering is na te bouwen zonder onze code: `test/lib/proefrunner.js`
doet dat uitsluitend uit deze tekst, en `test/fixtures/hybride-handtekening.json`
bevat een voorbeeld van dezelfde vorm dat met de ML-DSA van Go is gemaakt.

**Een versie met één anker** tekent
`UTF8("RTG:EXTERNAL-MEASUREMENT:v2") || 0x00 || UTF8(canonical_json(response_without_signature))`,
en `signature` is de Ed25519-handtekening in standaard base64.

De releasehost controleert de handtekening direct. Later controleert de
releaseverifier haar opnieuw met hetzelfde gecommitte versieanker, nadat het
dossier door de onafhankelijke evidence-signer is ondertekend. Daardoor kan die
dossier-signer geen runnerwaarneming wijzigen of vervangen.

## Provideritemmanifest v1

`webhookDelivery` en `reconciliation` berekenen onafhankelijk dezelfde digest
over exact de provideritems van de geautoriseerde geldketen. De canonieke vorm
is:

```json
{
  "format": "rtg-provider-items-v1",
  "chainIdSha256": "<sha256>",
  "provider": "<provider-id>",
  "items": [
    {
      "kind": "<payment|payout|refund|event|statement>",
      "providerRefSha256": "<sha256>",
      "amountMinor": 100,
      "currency": "eur",
      "finalStatus": "settled"
    }
  ]
}
```

De `items` worden eerst uniek en oplopend gesorteerd op
`kind + "\\0" + providerRefSha256`. Een veld dat voor een item niet bestaat is
afwezig, niet `null`. De digest is SHA-256 over UTF-8 canonical JSON. Beide
metingen leveren vervolgens:

```text
providerItemManifestVersion = rtg-provider-items-v1
providerItemManifestSha256  = <digest>
providerItemManifestItems   = <items.length>
```

Reconciliatie moet bovendien exact hetzelfde aantal `providerItems` hebben.
Een verschillende digest, versie of telling maakt het volledige live-gelddossier
ongeldig, ook wanneer beide losse proeven `PASS` zeggen.

## Image-scanbinding

De image-scanner leest vast `.release/herkomst.json` voor het appimage en
`.release/herkomst-backup.json` voor het back-upimage. In allebei verifieert hij
de BUILD-handtekening onder het BUILD-anker (`deploy/release-sleutel.pub`, en het
tweede bestand zodra dat er staat) en vergelijkt hij commit,
runtime-inhoudshash, image-digest en rol vóór het scannen. Het scanverslag bevat
per image de getekende kandidaatherkomst, haar canonieke hash en de telling. De
releaseverifier controleert dat later allemaal opnieuw. Een evidence-signer kan
dus geen schone scan van image A aan releasekandidaat B hangen, en niet twee keer
het appimage laten tellen.

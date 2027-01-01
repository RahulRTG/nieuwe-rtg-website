# Herleidbare routewaarnemingen — 1 januari 2027

Deze twee gecomprimeerde, ongewijzigde routejournalen zijn de invoer voor
`DEKKING.json`. Ze bewaren echte serverwaarnemingen; ze zijn niet uit het
register of uit routedefinities teruggeschreven. De bestaande producent
`scripts/dekking.js` berekent de unie tegen de actuele router: 5.711 van 5.711
routes aangeroepen. De bestaande routepoort blijft 100% eisen.

## Bronnen en grenzen

- `ci-53082033307-routejournaal.log.gz`: oorspronkelijk GitHub Actions-artifact
  `routejournaal`, artifact-ID `18381752320`, uit [CI-run 53082033307](https://github.com/RahulRTG/nieuwe-rtg-website/actions/runs/53082033307).
  Broncommit `8e098d1973284eb4459a6a508731f6db2d743e88`, tak
  `codex/rtg-gezamenlijke-afbouw`, gemaakt op `2027-01-01T04:51:17Z`.
  De oorspronkelijke zip is opnieuw gedownload via de GitHub API en gecontroleerd
  tegen de artifactdigest `sha256:311f8511b702e4088a306cf6533bac64cd166297a03c19eef3eab1cae24c7b0b`.
  De uitgepakte bytes waren identiek aan het bewaarde projectexemplaar.
  **Deze CI-run eindigde met failure.** De waarnemingen bewijzen uitsluitend dat
  de routes zijn aangeroepen, niet dat alle toetsen of bedrijfsuitkomsten slagen.
- `edge-e70-routes.journaal.gz`: nieuwe lokale waarnemingen op broncommit
  `e70a991ff58b99474903f968b16c2bd9889cc985`, Node 26.15.1.
  `test/edge-eap-http.test.js` en `test/edge-uitvoering-http.test.js` slaagden
  14/14 met `RTG_ROUTELOG` ingesteld. Dit raakt ook de zeven eerder ontbrekende
  `POST /api/member/doe/eap/{confirm,list,prepare,reconcile,revoke,status}` en
  `POST /api/member/doe/plan`.

De ruwe SHA-256 en byteomvang staan per invoer in `DEKKING.json.herkomst`.
De gzip-bestanden behouden die ruwe bytes exact en kunnen ook na het verlopen
van de externe artifactretentie worden uitgelezen. De compressietijd is op nul
gezet. Er is geen nieuwe bewijsmotor of uitzonderingslijst toegevoegd.

De bronnen komen uit verschillende kandidaten. Daarom blijft de importbron
in het register onbekend als enkelvoudige kandidaat en blijft de kwalificatie
`NIET_VASTGESTELD`. Deze historische waarnemingsunie vervangt geen volledige,
geslaagde test- en releaseronde op de huidige kandidaat.

## Opnieuw berekenen

Vanuit de repository, met de ondersteunde Node-versie:

```sh
mkdir -p .review/routebewijs-herhaling
gzip -dc docs/experience/routebewijs-2027-01-01/ci-53082033307-routejournaal.log.gz > .review/routebewijs-herhaling/ci-53082033307-routejournaal.log
gzip -dc docs/experience/routebewijs-2027-01-01/edge-e70-routes.journaal.gz > .review/routebewijs-herhaling/edge-e70-routes.journaal
node scripts/dekking.js --lees .review/routebewijs-herhaling/ci-53082033307-routejournaal.log --lees .review/routebewijs-herhaling/edge-e70-routes.journaal --json
node --test test/dekking.test.js test/routedekking.test.js
```

Deze opdrachten wijzigen het register niet. Nieuwe routes blijven een gat
opleveren totdat echte nieuwe waarnemingen zijn toegevoegd. Gebruik
`--vastleggen` alleen om een gecontroleerde nieuwe unie vast te leggen; de
meetcommit verandert dan naar de kandidaat waarop de router is ingelezen.

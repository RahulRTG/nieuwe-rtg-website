# Eén publiek magazine, duidelijke ingangen naar RTG

`index.html` is de canonieke publieke voordeur. Het RTG Journal blijft het
magazine op de homepage. Verhalen, uitleg over RTG, diensten en de klantenlijn
hebben elk een herkenbare ingang binnen dezelfde navigatie en dezelfde reader.
Er komt geen tweede homepage of afzonderlijke contactadministratie bij.

## Lezen, ontdekken en contact

- De achttien magazinebladen en hun oorspronkelijke artikelen blijven bestaan.
  De reader verplaatst de bestaande inhoud en bewaart leespositie en focus.
- Het menu maakt reizen, lifestyle, verhalen, ondernemen en lidmaatschap
  rechtstreeks bereikbaar. Over RTG en Mijn RTG hebben een eigen benoemde link.
  De routes staan vóór het sfeerbeeld, zodat ze op het eerste mobiele menublad passen.
- De RTG-klantenlijn is zichtbaar in het menu, de servicegids, de afsluiting en
  het colofon. De bestaande scène `#mensen` legt uit hoe contact werkt.
- Zoeken doorzoekt gepubliceerde inhoud. `contact`, `klantenlijn` en `RTG Direct`
  leiden naar die contactuitleg. Zoeken verstuurt geen vraag aan een medewerker.
- Voorbeelden en Rahul-demonstraties blijven herkenbaar als demonstraties.
  Een actie zoals het bespreken van een organisatie belooft geen geboekte
  afspraak, verleende toegang of afgesloten abonnement.

## RTG Direct is de interne klantenlijn

Contactlinks openen `/apps/app.html#rtg-direct=<onderwerp>` in de bestaande
RTG-app. De toegestane onderwerpen zijn `algemeen`, `passen`, `organisatie` en
`techniek`. De keuze reist in het URL-fragment; vrije tekst en persoonsgegevens
staan niet in de publieke contactlink of de HTTP-aanvraag.

De bezoeker logt in of meldt zich aan en schrijft daarna zelf de vraag. Alleen
na versturen opent de bestaande app een Servicezaak en vraagt zij menselijke
overname. Het gesprek en de reactie blijven in de app. De publieke website
opent geen mailprogramma, externe messenger of tweede ticketsysteem. De
bevoegdheden, zaakroutering en toegang blijven onder `SERVICE.md` vallen.

## Bron en hosting

De publicatie van 12 december 2026 heeft de bestaande www-route vastgesteld:
`www.rahultravelgroup.com` wordt bediend door de Cloudflare Worker
`rahul-travel-group-www`, met statische bestanden uit deze repository. De
bestaande Worker bewaart onder meer taalroutes, headers en doorverwijzingen van
`/apps/` naar `app.rahultravelgroup.com`. De eerdere vermelding van een onbekend,
afzonderlijk Cloudflare Pages-project beschreef deze actieve route niet juist.

GitHub Pages is een afzonderlijk publicatiedoel. Een geslaagde Pages-run bewijst
niet dat www dezelfde inhoud levert. Verifieer na een www-publicatie de actieve
Worker-versie en de daadwerkelijke publieke bestanden tegen de geteste main.

De Node-landing gebruikt eveneens `index.html` en past webroot-adressen aan.
De appserver heeft een eigen productiepoort; een publieke websitepublicatie
promoveert de appserver niet. Publiceer alleen de geteste main-inhoud en behoud
de bestaande hostinginstellingen en terugvalversie.

## Verificatie en grenzen

`test/website-aanvraag-handoff.test.js` bewaakt de contactadressen en de
bestaande appoverdracht. `test/public-magazine-search.e2e.js` controleert de
zoekingang, het zichtbare menu en de echte browsernavigatie naar de appgrens:
alle vier onderwerpen blijven behouden, het fragment gaat niet naar de server
en de publieke pagina verstuurt geen bericht. De appgrens wordt in die
publieke proef onderschept; zij bewijst geen productiegesprek met een medewerker.

De bestaande magazine-, Edge- en wereldproeven blijven de reader, bediening,
terugnavigatie, taalwissels en verschillende schermbreedtes bewaken. De
desktopproef controleert ook dat de volledige cover op 1280 × 720 past en
niet onnodig tot een lege voorvertoning wordt ingeklapt. De
beschikbaarheid van medewerkers, betalingen en boekingen wordt door deze
presentatieproeven niet bewezen. CI, review en publicatie hebben hun eigen
controles; de platformbrede productiepoort blijft afzonderlijk gelden.

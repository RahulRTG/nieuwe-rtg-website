# Reisboek: gebouwde referentie

31 december 2026. Branch `design/rtg-edge-definitief`. Status: gebouwd en lokaal gecontroleerd; eigenaarsreview open. Geen productie- of platformkwalificatie.

## Bekijk de echte applicatie

- [Mobiel, bordeaux](mobiel-bordeaux.png)
- [Mobiel, licht](mobiel-licht.png)
- [Mobiel, donker](mobiel-donker.png)
- [Desktop met Edge](desktop-edge.png)

Deze beelden komen uit de draaiende applicatie met expliciete testgegevens via de bestaande API: een eigen reis naar Antibes, programma, documenten, agenda en taak. Het zijn geen boekingen of klantgegevens. De bestemmingsfoto toont Port Vauban vanaf Fort Carré; [bron en licentie](../../../public/images/bestemmingen/BRONNEN.md).

De kop bevat een zachte gedeeltelijke uitsnede van de bestaande RTG-kunst, geen los miniatuur. De volgende activiteit krijgt een ivoorkleurig vlak. De tijdlijn maakt datum, tijd/type en titel afzonderlijk leesbaar. Bewerkhandelingen staan in Reisopties; toevoegen blijft direct naast het programma. Op mobiel scrolt de inhoud in een eigen vlak boven Edge. De header heeft één terugknop, een gecentreerde merknaam en opties; wereldnavigatie staat in het menu. De dubbele terugrij en harde scheidingslijn zijn verwijderd.

## Functioneel bewijs

- `test/reisdetail-reference.e2e.js`: 14 proeven, waaronder vier breedtes × drie thema's, werkelijk verschil tussen compact en ruim, Edge zonder overlap, conceptbehoud, gerichte invoer, herstel na opslagfout en een afgelopen reis zonder verzonnen volgend moment.
- `test/reisboek-ds.e2e.js` en `test/reizen-ds.e2e.js`: samen met de referentie 30 geslaagde proeven; bestaande reisbewerkingen, toegang en RTL blijven gecontroleerd.
- `test/edge-werkruimte.e2e.js`, `test/edge-atelier-themas.e2e.js`, `test/edge-vier-standen.e2e.js`: 12 geslaagde proeven voor de bestaande eigenaren, thema's, standen, taken en concepten.

De decoratieve uitsnede is vervolgens visueel gecontroleerd in de drie thema's. Menselijke beoordeling van uitstraling blijft open. Ook native Safari, het echte schermtoetsenbord en fysieke toestellen zijn hiermee niet gekwalificeerd.

## Verder bouwen

Volg het [ontwerpcontract](../RTG-ONTWERPCONTRACT.md) en [migratieplan](../edge-definitief/SCHERMMIGRATIE.md). Eerst deze referentie beoordelen. Daarna Berichten als tweede, inhoudelijk andere compositie. Pas daarna batches per schermtype, met echte gegevens, eigenaarschap en bewijs per route. De overige routes zijn niet door deze wijziging visueel goedgekeurd.

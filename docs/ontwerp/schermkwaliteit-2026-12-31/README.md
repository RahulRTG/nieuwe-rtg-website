# Schermkwaliteit — bestaande RTG Design System

31 december 2026. Werkelijke browserbeelden van lokale testaccounts, geen ontwerpillustraties en geen productiegegevens. Toegangsvoorwaarden blijven actief. De Horeca-opname hieronder toont zonder zaakaccount de beschikbare uitleg; de werkelijke managerhandelingen hebben een afzonderlijke gedragstoets.

## Compositie en dynamiek

![Zes verschillende composities binnen dezelfde RTG-huisstijl](overzicht.webp)

De huisstijl draagt verschillende ritmes: beeldverhalen voor reizen, papier voor schrijven en actuele afspraken, compacte rijen voor bestanden, een gesprek voor communicatie en een werkvlak voor operationele taken. De kleuren komen uit de bestaande DS-tokens. Dichtheid verandert ruimte; letters en aanraakdoelen blijven leesbaar en bedienbaar.

| Scherm | Voor | Bordeaux | Licht | Donker | Desktop |
|---|---|---|---|---|---|
| Agenda | [voor](agenda-voor.webp) | [beeld](agenda-390-bordeaux.webp) | [beeld](agenda-390-licht.webp) | [beeld](agenda-390-donker.webp) | [beeld](agenda-1440-licht.webp) |
| Notities | [voor](notities-voor.webp) | [beeld](notities-390-bordeaux.webp) | [beeld](notities-390-licht.webp) | [beeld](notities-390-donker.webp) | [beeld](notities-1440-licht.webp) |
| Berichten | [voor](comm-voor.webp) | [beeld](comm-390-bordeaux.webp) | [beeld](comm-390-licht.webp) | [beeld](comm-390-donker.webp) | [beeld](comm-1440-licht.webp) |
| Gedachtenboek | [voor](gedachten-voor.webp) | [beeld](gedachten-390-bordeaux.webp) | [beeld](gedachten-390-licht.webp) | [beeld](gedachten-390-donker.webp) | [beeld](gedachten-1440-licht.webp) |
| Reisbureau | [voor](reisbureau-voor.webp) | [beeld](reisbureau-390-bordeaux.webp) | [beeld](reisbureau-390-licht.webp) | [beeld](reisbureau-390-donker.webp) | [beeld](reisbureau-1440-licht.webp) |
| Horeca | [voor](horeca-beheer-voor.webp) | [beeld](horeca-beheer-390-bordeaux.webp) | [beeld](horeca-beheer-390-licht.webp) | [beeld](horeca-beheer-390-donker.webp) | [beeld](horeca-beheer-1440-licht.webp) |

## Wat centraal is gebouwd

- Gedeelde compositietokens voor secties, rijen, kaarten en dichtheid; geen tweede stijllaag.
- `ds-focusvlak`: één leesbaar papiermateriaal, inclusief eigen invoer-, selectie-, hover- en focuskleuren in alle thema’s.
- `ds-collectie__raster--redactioneel`: groot openingsbeeld en kleinere beeldverhalen; bronvolgorde blijft gelijk. De eerste kaart is geen productaanbeveling.
- Eén hoofdheading per gewone taak; de desktopcontext is een ondergeschikt label.
- Headerwoordbeeld gecentreerd, vaste mobiele Edge zonder tekstlabel of scheidingslijn, voldoende fysieke onderruimte voor de laatste actie en Meenemen.
- Verfijnde afvinktekens met onverminderd grote aanraakdoelen. In forced-colors blijft native bediening beschikbaar.
- De mobiele Horeca-rail is compact. De onzichtbare desktopwrapper blokkeert geen mobiele containerregels meer.
- Alle 78 ontbrekende schermfamilies zijn in de bron gedeclareerd; de volledige inventaris omvat 330 documenten. Dat is geen verklaring dat elke functie achter elke toegangspoort is beoordeeld.

## Controle en grens

De volledige route-inventaris wordt gemeten op 390px in drie thema’s en op 1440px in licht. `scripts/meet-schermkwaliteit.js` gebruikt een eigen lokale server en echte testaccounts; rechten worden niet omzeild. De geometriecontrole bezoekt de aangetroffen toestand. Een inlogpoort, leeg scherm of foutmelding bewijst niet de achterliggende taak. De meting omvat geen volledige contrast-, rol-, taal-, prestatie- of productiecontrole.

Gerichte gedragstoetsen controleren onder meer de dagelijkse kamers, werkelijke reisaanvragen, gesprekken, Foundation-dossiers, Horeca-opslag en fout/herstel. De brede DS-suite volgt dezelfde zichtbare Edge-bediening als de gebruiker. De brede reeks omvat 546 proeven: 540 slaagden direct, zes afwijkingen zijn hersteld. De vijf betrokken testbestanden zijn daarna volledig opnieuw uitgevoerd: 10/10 geslaagd. Vijf afwijkingen betroffen proeven die nog naar de verdwenen Edge-balk/knop keken; de zesde was een ontbrekende DS-kopklasse op de Website-maker, waardoor zonder sessie werkknoppen zichtbaar bleven. De bestaande toegangstoets is behouden en slaagt nu.

Reproduceer de geometrie-inventaris met `node scripts/meet-schermkwaliteit.js`. De volledige lokale screenshots verschijnen onder `.review/schermkwaliteit`; dit document bewaart een kleine reviewselectie. De migratiematrix blijft onderscheid maken tussen technische meting en visuele/taakgoedkeuring.

Geen merge of uitrol. Remote CI, staging en de bestaande releasepoorten blijven afzonderlijke kwalificatie.

## Volledige beginstatusmeting

[METING.json](METING.json) bevat **330 documenten × vier weergaven = 1.320 metingen**. Alle bezochte documenten antwoordden met HTTP 200. Geen gemeten horizontale pagina-overloop, naamloze zichtbare invoervelden, ongehanteerde JavaScript-fouten of mislukte meetbezoeken. Dit zegt niets over latere invoer- of opslagfouten.

Op 92 documenten werd automatisch tekst aangetroffen die op inloggen, toegang of profielkeuze kan wijzen. Dat signaal vraagt beoordeling; het is geen betrouwbare telling van alle gesloten taken. De twee website-editors tonen naast hun eigen titel ook een titel in hun werkelijke sitevoorbeeld. De overige aangetroffen dubbele hoofdheadings in Campus en het speelscherm zijn teruggebracht tot een contextlabel en één schermtitel, en opnieuw gemeten.

De eerste ronde is gevolgd door een volledige tweede ronde. Negen tijdens de uitvoering bijgewerkte bronnen zijn als laatste opnieuw bezocht; die resultaten vervangen hun eerdere metingen. De screenshots zijn lokale reviewbeelden van de werkboom, geen kwalificatie van een uitgerolde commit.

## Vastgelegde controles

- `node --test --test-reporter=tap --test-concurrency=3 test/*-ds.e2e.js`: 546 proeven, 540 direct geslaagd, zes afwijkingen gevolgd door de volledige hercontrole hieronder; geen overgeslagen of afgebroken proeven.
- `node --test --test-reporter=tap --test-concurrency=3 test/rahul-header-ds.e2e.js test/sneltoets-ds.e2e.js test/volscherm-ds.e2e.js test/webstudio-ds.e2e.js test/world-desktop-ds.e2e.js`: 10/10 geslaagd na herstel. De overige 536 geslaagde proeven zijn niet onnodig herhaald.
- `node --test test/ds-compositie.e2e.js`: 4/4 geslaagd, waaronder thema's, dichtheid, headercentrering, bereikbare laatste actie en redactionele bronvolgorde.
- `node scripts/ontwerpsysteem.js --controle`: geen schendingen, 330 DS-documenten.
- Productiebuild en de 78 statische repositorycontroles: geslaagd. Registers en websitebeelden vernieuwd.
- Taalbewijs: 27/27 lokale proeven. Volledige productiegeschiktheid voor 114 talen blijft expliciet onbewezen.

Dit is gecombineerde lokale controle met gerichte herproeven, geen claim dat één ononderbroken laatste run alle gedrag opnieuw heeft bewezen. Volledige visuele beoordeling per rol en taak blijft open in de migratiematrix.

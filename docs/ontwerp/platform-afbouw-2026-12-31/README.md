# Platformbrede schermafbouw

31 december 2026. Deze ronde bouwt verder op de bestaande migratie van 330 schermbronnen naar het RTG Design System. Zij verfijnt gedeelde bediening en materiaal, werkt taakschermen uit en herstelt fouten die tijdens echte invoer en opslag zichtbaar werden. De bestaande gegevensbronnen, sessies en bevoegdheden blijven eigenaar van de handelingen.

## Gebouwd

- **Thema blijft leidend.** De levende achtergrond gebruikt het gekozen licht, donker of bordeaux als grond. De kleurbeweging is een subtiele gloed. Een oude nachtblauwe grond kon de expliciete keuze eerder overschrijven.
- **Verfijnde selectie.** Checkbox en radio hebben een klein zichtbaar teken binnen het bestaande ruime aanraakvlak. Native betekenis, Space-bediening, focus, onbepaalde toestand, uitgeschakeld en geforceerde systeemkleuren blijven ondersteund.
- **Taakmateriaal.** Cellier, Garderobe en Maison krijgen blijvende veldlabels en expliciete ivoorkleurige werkvlakken. Ook belangrijke invoersecties van Onderneming, Overheid, Boardroom, partnerstudio, redactie en Foundation gebruiken het semantische focusmateriaal. Leesinformatie houdt haar eigen ritme.
- **Foundation-koppen.** Terug en profiel/berichten flankeren de gecentreerde wereldnaam. Samen en Rahul blijven bereikbaar. Wereldnavigatie schuift op mobiel en maakt de gefocuste bestemming volledig zichtbaar. De drie dagwerkruimten hebben compactere koppen, een duidelijke selectie en een rustig hoofdvlak.
- **Werk blijft staan.** Een vertraagd deelmenu verbergt geen veld waarin iemand typt. Taaksecties met veranderlijke aantallen krijgen een stabiele identiteit. Na bewaren tonen Cellier, Garderobe en Maison de betreffende herladen gegevens. Fouten behouden invoer; succesvolle opslag wordt via de bestaande bron gecontroleerd.
- **Eerlijke eindtoestand.** Appcel toont zonder gekozen app geen blijvende laadbelofte. De bestaande afscherming van de externe app blijft intact.

## Beelden uit echte schermtests

Deze beelden komen van lokale testaccounts met API-fixtures. Namen, afspraken en taken zijn testgegevens. Het zijn momentopnamen, geen ontworpen vervangingen van de applicatie.

| Werkruimte | Bordeaux | Licht | Donker |
|---|---|---|---|
| Maison, opgeslagen en afgevinkte taak | [mobiel](maison-taak-390-bordeaux.webp) | [mobiel](maison-taak-390-licht.webp) | [mobiel](maison-taak-390-donker.webp) |
| Foundation, samen thuis | [mobiel](foundation-samen-thuis-taak-390-bordeaux.webp) | [mobiel](foundation-samen-thuis-taak-390-licht.webp) | [mobiel](foundation-samen-thuis-taak-390-donker.webp) |

Aanvullend: [Maison op desktop](maison-taak-1440-bordeaux.webp), [Cellier](cellier-taak-390-bordeaux.webp), [Foundation-sessiekop](foundation-studie-kop-390.webp).

![Werkvlakken en contrast in de drie materialen](overzicht.webp)

## Bereik en reproduceerbaarheid

`SCHERMEN.csv` bevat alle 330 bronpaden. De beginmeting telt 1.320 weergaven: 390px in drie thema's en 1440px in licht. `METING.json` bewaart de compacte meetresultaten. De 330 mobiele bordeaux-beginbeelden zijn als contactbladen bekeken; de vastgelegde taakbeelden zijn daarnaast per familie bekeken. Een contactblad is een brede compositiecontrole, geen pixelinspectie van elke toestand.

Van 218 routes zijn aanvullende testmomenten vastgelegd, waaronder taken met echte opslag en herladen. Dat aantal betekent niet dat alle mogelijke taken, rollen of fouten van die routes volledig zijn afgedekt. De momentopnamen komen uit meerdere runs tijdens deze ronde; de aparte eindrun controleert het uiteindelijke gedrag.

De volledige lokale kijktafel staat onder `.review/platform-afbouw/index.html`. Opnieuw maken:

```sh
node scripts/schermbewijs.js .review/platform-afbouw
```

De kijktafel onderscheidt beginmetingen en testmomenten, geeft per bron het beschikbare beeldmateriaal en linkt naar de oorspronkelijke opnamen. De ruwe testlogs en beelden zijn lokaal; de deelbare selectie, route-index en meetresultaten staan in deze map.

## Controlegrens

De brede beginmeting bevat geen gemeten horizontale overloop, kopoverlap, invoertekst kleiner dan 16px, ongehanteerde JavaScript-fouten of mislukte bezoeken. Afgeschermde schermen blijven afgeschermd; de kwaliteit achter een toegangsdeur volgt niet uit een opname van die deur. Foundation-roltests openen apart de eigen gezins- en leeromgevingen via hun bestaande toegang.

De testverantwoording staat in `CONTROLES.json`. Lokale browsertests, broncontroles en beeldreview zijn geen releasekwalificatie. Native Safari/toestellen, volledige rollen- en gebruikersreisacceptatie, performance, remote CI en staging blijven apart te bewijzen. De bestaande volledige 114-talenvrijgave blijft onwaar. Geen merge of deployment door deze ronde.


## Eindresultaat van de controles

- **557/557 brede DS-proeven geslaagd**, niets overgeslagen. De run bevat ook de compositie- en fijnafwerkingstoetsen.
- **37/37 gerichte regressieproeven geslaagd** na de laatste focuscorrectie in wereldnavigatie. De brede run was toen al gestart; dit is geen tweede volledige run na die correctie. De sterkere navigatietoets gebruikt alleen focus, zonder door de test te laten scrollen.
- **14/14 App Store-proeven geslaagd**, inclusief de nieuwe lege eindtoestand en bestaande celafscherming.
- **13/13 beeld- en taakproeven geslaagd** voor de definitieve beeldselectie, drie thema's, echte bewaring en herstel.
- **1.320 beginmetingen plus 44 gerichte nametingen** zonder de genoemde geometrie- of bezoekfouten. De nametingen staan apart; zij worden niet opgeteld als extra schermdekking.
- **78 statische controles**, DS-controle en productiebuild geslaagd. Bundels, websitebeelden en hun herkomst bijgewerkt.
- **27 taalproeven geslaagd**; de volledige 114-talenvrijgave blijft onwaar.

De eerdere brede ronde in deze taak vond twee afwijkingen: het native datumveld op papier en de verborgen sectie na bewaren. Tijdens verdere controle kwamen actieve invoer bij vertraagde menuopbouw, de mobiele focus-scroll en de onjuiste laadkop naar voren. Deze zijn hersteld. De minimale DOM-fixture ondersteunt nu de standaardmethoden die de vernieuwde kop gebruikt; de toegangs-, opslag- en transportasserties blijven behouden. De einduitkomsten hierboven vervangen die mislukte tussenruns, zonder de meetgrenzen te verruimen.

## Vervolg: integratie

De latere Edge-, Pay-, Safari- en CI-controle staat apart in [INTEGRATIE.md](INTEGRATIE.md). Die vermeldt ook de nog open blokkades; de eerdere groene lokale cijfers zijn geen platformbrede vrijgave.

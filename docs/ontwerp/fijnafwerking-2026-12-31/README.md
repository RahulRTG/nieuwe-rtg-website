# Fijnafwerking van de schermfamilies

31 december 2026. Deze ronde verfijnt bestaande RTG-componenten en hun gebruikersroutes. Geen nieuw visueel systeem, geen voorbeeldfuncties en geen verruiming van toegangsrechten.

## Wat is aangescherpt

- **Koppen:** 34 bestaande teruglinks gebruiken hetzelfde rustige lijnicoon, met behoud van bestemming en toegankelijke naam. Het woordbeeld staat midden tussen de beide bedieningszijden. De combinatie met het bestaande appmenu is op 320, 390 en 1440 pixels getoetst.
- **Taakmateriaal:** bewerkbare veldgroepen gebruiken het bestaande ivoorkleurige `ds-focusvlak`. Binnen de groep scheiden fijne lijnen de velden. Leesinformatie blijft het eigen materiaal houden. De bestaande relatieformulieren en de Foundation-toegang gebruiken dezelfde papierkleuren.
- **Leesbaarheid:** compacte invoer blijft minimaal 16 pixels bij de normale tekstinstelling. Tabs en filters gebruiken de bestaande 14px-token. Compact verandert de ruimte, niet de invoerletters.
- **Dichtheid:** secties volgen de gedeelde compositietokens. Lange knopnamen mogen doorlopen en blijven binnen hun container.
- **Bediening:** toetsenbordfocus en ongeldige invoer zijn zichtbaar; native selecties volgen het thema. Native kalendericonen volgen het lichte papiermateriaal. Invoer heeft scrollruimte boven Edge. De gesloten Edge en bestaande meldingsingang blijven dezelfde eigenaar houden.

Het onderscheid tussen beeldverhaal, gesprek, operationele werkruimte en persoonlijke taak blijft behouden. Deze ronde voegt geen willekeurige kunst, foto's of gekleurde vlakken toe om variatie te suggereren.

![Zes schermfamilies na de verfijning](overzicht.webp)

## Browserbewijs

De opnamen gebruiken lokale testaccounts en echte API-fixtures. Het zijn geen productiegegevens. De volledige inventaris omvat 330 brondocumenten, elk op mobiel in licht, donker en bordeaux en op desktop in licht. `METING.json` bevat de gemeten eindtoestanden en de technische afwijkingen. Een toegangsdeur of lege toestand bewijst niet de kwaliteit van de achterliggende taak.

De nieuwe gedragstoets `test/ds-fijnafwerking.e2e.js` controleert in alle drie thema's:

- de geometrie én zichtbaarheid van het terugicoon;
- leesbare invoer en gecentreerde koppen op drie breedtes, 200% tekst en toetsenbordinvoer;
- een relatie daadwerkelijk opslaan, herladen en via de bron-API teruglezen;
- dezelfde invoerletters bij compact en ruim, met wel een andere tussenruimte;
- een ingevuld concept behouden bij openen en sluiten van Edge;
- de Foundation-toegangsgrens behouden.

De Maison-toets opent na herladen expliciet **Personeel**; de controles op bewaarde taken, logboek en verwijderen blijven behouden. De Cellier-toets navigeert na herladen expliciet naar **Uw kelder**, voordat de bewaarde voorraad wordt gecontroleerd. De toets blijft daarna schenken, voorraadwijziging en verwijderbevestiging verifiëren.

## Acceptatiegrens

De inventaris is een controle van aangetroffen schermtoestanden, geen vrijgave van elke rol, dialoog, fouttoestand of gehele gebruikersreis. Visuele acceptatie van alle beschermde taken en productie- of releasekwalificatie volgen niet uit groene lokale controles. De bestaande migratiematrix behoudt daarom haar onderscheid tussen technische dekking en visuele acceptatie.

## Vergelijking

| Scherm | Voor | Bordeaux | Licht | Donker | Desktop |
|---|---|---|---|---|---|
| Aandacht | [voor](attenties-voor.webp) | [beeld](attenties-390-bordeaux.webp) | [beeld](attenties-390-licht.webp) | [beeld](attenties-390-donker.webp) | [beeld](attenties-1440-licht.webp) |
| Hangar | [voor](hangar-voor.webp) | [beeld](hangar-390-bordeaux.webp) | [beeld](hangar-390-licht.webp) | [beeld](hangar-390-donker.webp) | [beeld](hangar-1440-licht.webp) |
| Cellier | [voor](cellier-voor.webp) | [beeld](cellier-390-bordeaux.webp) | [beeld](cellier-390-licht.webp) | [beeld](cellier-390-donker.webp) | [beeld](cellier-1440-licht.webp) |
| Vertaler | [voor](vertaler-voor.webp) | [beeld](vertaler-390-bordeaux.webp) | [beeld](vertaler-390-licht.webp) | [beeld](vertaler-390-donker.webp) | [beeld](vertaler-1440-licht.webp) |
| Berichten | [voor](comm-voor.webp) | [beeld](comm-390-bordeaux.webp) | [beeld](comm-390-licht.webp) | [beeld](comm-390-donker.webp) | [beeld](comm-1440-licht.webp) |
| Reisboek | [voor](reisboek-voor.webp) | [beeld](reisboek-390-bordeaux.webp) | [beeld](reisboek-390-licht.webp) | [beeld](reisboek-390-donker.webp) | [beeld](reisboek-1440-licht.webp) |

De brede geometriecontrole is aangevuld met een nieuwe meting van de 34 aangepaste koppen en Hangar. De zes bovenstaande schermen zijn daarna opnieuw opgenomen met het herstelde native kleurenschema op papier en de sectieafstand die het verschil tussen beleving en gereedschap bewaart. Dit is stapsgewijs bewijs van deze verfijningsronde, geen gelijktijdige productieopname.

## Technische inventaris

De 330 brondocumenten leveren 1.320 beginweergaven op. Geen gemeten horizontale overloop, overlappende kopkinderen, invoertekst kleiner dan 16px, mislukte bezoeken of ongehanteerde JavaScript-fouten. Alle zichtbare invoervelden hebben in deze meting een toegankelijke naam. De automatische herkenning markeert 367 weergaven als mogelijke toegangs- of profieldeur; dit is een tekstheuristiek en geen autorisatiebewijs.

## Uitgevoerde controles

- Brede DS-gedragstest: **546 proeven**, 542 direct geslaagd, vier afwijkingen. Cellier en Maison vereisten expliciete navigatie naar de bewaarde gegevens na herladen. LivingOS had een laadtimeout en slaagde bij hercontrole. De Cover-toets ontdekte een werkelijk verlies van het verschil in sectieafstand tussen beleving en gereedschap; de gedeelde regel is daarop hersteld.
- Gezamenlijke eindhercontrole van deze vier bestanden plus de nieuwe afwerkingstoets en compositietoets: **20/20 geslaagd**, niets overgeslagen. Dit vervangt geen tweede volledige run van alle 546 proeven.
- **78 statische repositorycontroles geslaagd.** De bestaande APPWERKT-freshnessmelding noemt 912 vervallen bewijzen; deze ronde kwalificeert de volledige applicatie dus niet opnieuw.
- DS-controle: 330 documenten, geen schendingen. Build, bundels, registers en afgeleide websitebeelden bijgewerkt.
- Taalbewijs: 27 lokale proeven geslaagd; geen volledige 114-talenvrijgave.

`CONTROLES.json` legt de commando's, uitkomsten en hashes van de lokale testlogs vast. De ruwe logs en volledige screenshots staan lokaal onder `.review/fine-tuning/`; de deelbare selectie en meetmatrix staan in deze map.

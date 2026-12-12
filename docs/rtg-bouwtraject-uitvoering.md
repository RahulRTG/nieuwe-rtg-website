# RTG: eigen software, een eigen beroepspraktijk

Uitvoering van de eigenaarsrichting van 11 december 2026. Deze werklijn verbindt
opleiding, eigen projecten, externe uitgevers en de RTG App Store. De gebouwd-
status betreft lokale broncode en gecontroleerde proeven, geen live lancering.

## 1. De belofte en de grens

De deelnemer bouwt een eigen product voor echte mensen en leert dat zelfstandig
te verbeteren en beheren. Zijn broncode blijft van hem. RTG levert de runtime,
gereedschappen en begeleiding; het krijgt daarmee geen algemeen recht om het
werk over te nemen, te verkopen of als lesmateriaal te hergebruiken.

De maker kiest privé of openbaar. Een besloten app hoeft nooit openbaar te
worden om als werkstuk te tellen. De uitvoeromgeving is RTG. Een export van eigen
bron maakt het werk beschikbaar voor de eigenaar; zonder aanpassing is dat geen
belofte dat de RTG-brug elders draait. Bibliotheken van derden houden hun eigen
licentie. Bij teamwerk leggen de betrokkenen vooraf hun verdeling vast.

De opleiding is zelfstandig beroepsgericht. Een sollicitatie bij RTG is een
aparte, vrijwillige stap. Een afwijzing voor een baan verandert geen bewezen
vaardigheid of eigendom. Een opleidingsbetaling koopt geen publicatiebesluit,
certificaat of dienstverband.

## 2. De vier samenhangende lussen

| Lus | Begin | Resultaat terug bij | Wat sluit de lus |
|---|---|---|---|
| Leren | Persoonlijke ontwikkelvraag | Deelnemer en begeleider | Zelfstandig waargenomen werk, feedback en volgende leerkeuze |
| Product | Echte behoefte | Gebruiker en maker | Werkende versie en controle door de gebruiker |
| Store | Inzending | Uitgever en gebruiker | Beoordeling, bewuste distributie, gebruik, onderhoud en vindbare uitgang |
| Platform | Ontbrekende voorziening of storing | Getroffen makers en gebruikers | Begrensde wijziging, getoetst herstel en zichtbare terugmelding |

Een diploma, een reviewbesluit en een betaling blijven besluiten van hun eigen
domeinen. Er is geen algemene voortgangsmeter die ze voor elkaar laat doorgaan.
Bij een ontbrekende docent, betaalvoorziening of capability blijft het afhankelijke
onderdeel gesloten met een herstelstap. Een module krijgt geen denkbeeldige
werking om een volledige landkaart te kunnen tonen.

## 3. Instroom en duur

Het eerste gesprek behandelt ambitie, beschikbare tijd, eigen project, benodigde
ondersteuning en de keuze online/kantoor. Een korte bouwopdracht en een diagnose
zonder AI laten zien wat iemand al begrijpt. Voorkennis gaat via het bestaande
EVC-proces; een portfolio alleen geeft geen vrijstelling van bewijs.

| Instroom | Leerpaden in het geladen pakket | Eindbewijs |
|---|---|---|
| Beginner | Bouw-basis en bouw-product; daarna verdieping op individuele behoefte | Zelf bouwen, testen, uitbrengen en herstellen |
| Ervaren ontwikkelaar | Bouw-product en bouw-verdieping; hiaten in de basis aanvullen | Zelfstandig productbeheer, architectuur en overdracht |

De twaalf missies zijn een inhoudelijke volgorde, geen gegarandeerde duur.
Voor een eerste cohort wordt een richtduur van twaalf weken voorgesteld met een
persoonlijk tempo na intake. Een begeleider en assessor bepalen wat aantoonbaar
beheerst wordt. Een deelnemer die langer nodig heeft krijgt concrete hersteldoelen
voordat een volgende betaalperiode wordt afgesproken.

## 4. Elke dag iets dat eerst onmogelijk leek

Het verrassende moment is zichtbaar eigen vermogen: gisteren lukte iets niet,
vandaag kan een ander het gebruiken en kan de maker uitleggen waarom het werkt.
Het programma gebruikt geen ranglijst, kunstmatige schaarste of verplichte
openbare demo om dat gevoel op te roepen.

Elke werkdag heeft vijf vaste momenten, met maximaal één hoofdvraag:

1. Ontdekken: een concrete vraag en een verwachte uitkomst kiezen.
2. Bouwen: een kleine werkende verandering maken; AI-voorstel en eigen besluit onderscheiden.
3. Beproeven: iemand anders of een tegenproef probeert de aanname te weerleggen.
4. Tonen: een korte demo van werking, beperking en de eigen verklaring.
5. Verwerken: bron en bewijs bewaren, feedback lezen, volgende stap kiezen.

Voor online deelnemers zijn gezamenlijke start, schermdeling, een bereikbaar
begeleidingsblok en persoonlijke terugkoppeling onderdeel van het rooster. Op
kantoor gelden dezelfde momenten en criteria, aangevuld met de fysieke werkplek
en gebruiksproeven ter plaatse. Een online deelnemer hoeft niet te wachten tot
het kantoor toevallig tijd over heeft. Bij afwezigheid van de verbinding is er
een afgesproken inlever- en terugbelmoment; gemiste begeleiding wordt zichtbaar
hersteld. Deze afspraken vragen echte personeelsplanning, geen extra knop.

Iedere week verandert het soort verrassing: de eerste werkende eigen app, een
onverwachte gebruikersobservatie, AI corrigeren, een aanval tegenhouden, een
storing herstellen, een toegankelijkheidsblokkade opheffen, een besloten release,
een dankbare of kritische gebruiker en een zelfstandig verdedigd ontwerp.
De twaalf concrete missies worden door de server geleverd aan de eigen
Leerhuis-leerpaden; de bron staat in `server/kern/leerhuis/bouwtraject.js`.

## 5. Van eigen idee tot eigen toepassing

De maker kiest in het bestaande uitgeversbureau expliciet persoonlijk of zakelijk.
De server gebruikt de geverifieerde identiteit en de bestaande organisatiebinding.
Een persoonlijke uitgever publiceert gratis; een zakelijke uitgever kan binnen de
bestaande RTG Pay-regels betaalde apps aanbieden. Een mens van RTG laat toe.

Het bureau biedt een eerste eigen app, bronbewerking, mapinvoer, conceptbewaring,
export en import. Een concept is geen release. Gelijktijdige wijzigingen vragen
opnieuw lezen in plaats van stil overschrijven. De proefkeuring geeft concrete
bevindingen. Inzenden maakt een versie; toegankelijkheidsmeting en een ander
bevoegd mens bepalen publicatie. Een afgekeurde update vervangt geen werkende
release. Een ingetrokken versie vraagt bij hervatten een nieuw besluit.

Privétoegang heeft een eigen uitnodiging en vervaltijd. Aanvaarden is geen
installatie en geeft geen machtiging. De ontvanger kiest die afzonderlijk.
De runtime controleert toegang en versie opnieuw bij elke bestandslezing en
brugaanroep. De maker kan toegang intrekken. Publiceren verleent geen toegang
tot het bewerkbare project; de uitgeleverde browserbestanden zijn wel leesbaar
voor de toegelaten gebruiker. RTG belooft geen kopieerbeveiliging.

Bij productie-uitrol moeten alle processen die appgegevens of bundels leveren
de nieuwe private toegangscontrole draaien voordat private publicaties worden
toegelaten. Oude servers kennen dit veld niet en behandelen releases als
openbaar. Een terugkeer naar die software vraagt daarom eerst het sluiten en
controleren van private uitlevering; een gemengde vloot is hiervoor niet veilig.
Dit wordt onderdeel van de deployment- en herstelproef uit §9.

## 6. Een Store die verantwoordelijkheid terugbrengt

De Store toont de echte uitgever, wat de app doet, wat zij vraagt, wat zij nooit
krijgt, prijs, beoordeling en het beschikbare bewijs. Openbare en toegelaten
private apps komen uit dezelfde motor. Veronderstelde populariteit, nepbeoordelingen
en betaalde zichtbaarheid zijn geen onderdeel van deze uitbreiding.

Een gebruiker deelt productfeedback bewust. De melding bewaart haar bronversie.
De maker kan onderzoeken, onderbouwd afwijzen of een nieuwe gepubliceerde versie
voorstellen. De gebruiker bevestigt of heropent. Een nieuwe machtiging vraagt
opnieuw toestemming, ook als zij bij een verbetering hoort.

Voor menselijke ondersteuning maakt de gebruiker een RTG Service-zaak aan.
Dezelfde melding leidt bij herhaling naar dezelfde zaak. Alleen de melder kan
het klantbeeld volgen; een uitgever krijgt geen toegang tot diens supportdossier.
Een Service-status sluit productfeedback niet automatisch, en een gesloten
productmelding beweert geen afgeronde Service-zaak.

Na verwijderen, toegangsverlies of intrekken blijven eigen meldingen en bewaarde
inhoud vindbaar in nazorg. De gebruiker kan de eigen appopslag, berichten en productmeldingen als JSON
exporteren en kiest wissen afzonderlijk. Een teruggaaf
blijft een zichtbaar recht totdat een bevoegde mens via RTG Pay besluit; een
open recht wordt nooit als ontvangen terugbetaling getoond. De uitgever kan de
eigen bron blijven exporteren, ook als de release is ingetrokken.

## 7. Externe ontwikkelaars en grotere organisaties

Een externe ontwikkelaar hoeft de opleiding niet te volgen. Dezelfde identiteit,
proefkeuring, SDK, lokale ontwikkelomgeving, beoordeling, private testgroep,
publicatie en feedbacklus gelden. Voor een organisatie volgt bevoegdheid uit de
bestaande tenant- en medewerkerslaag. Het bureau geeft de werkende runtimegrenzen
vooraf weer. Gebruik `rtg new`, `rtg check`, `rtg dev` en `rtg sdk`; de lokale
proefomgeving gebruikt dezelfde brug en CSP als de Store.

Het voorbeeld waarin Meta zelf een RTG-uitvoering van Instagram bouwt blijft een
productrichting, geen partnerclaim of huidige compatibiliteit. De browserruntime heeft nu een gedeelde tekstlaag met menselijke
publicatiebevestiging, meldingen, blokkeren, onafhankelijke herbeoordeling en
een eigen uitgang. Eigen PNG/JPEG-foto’s, gecontroleerd wissen en begrensd live volgen zijn nu ook
gebouwd (`docs/appstore-media-en-live.md`). Dit is nog geen volledig sociaal
platform met video, externe servers en onbeperkte realtime communicatie. Daarvoor is een aparte bouwvolgorde nodig:

| Voorziening | Eigenaar | Vereist bewijs voordat gebruik opengaat |
|---|---|---|
| Gedeelde appgegevens | Developer Cloud/App Store | Gedeelde tekst is lokaal gebouwd: appisolatie, expliciete publicatie, quota, export, wissen en herstart uit opgeslagen staat. Productieback-up, herstel en schaalcapaciteit moeten in de doelomgeving worden getoetst. |
| Media | Bestaand mediabeleid plus afgeschermde appopslag | PNG/JPEG-lus lokaal gebouwd: keuze, scanner, eigenaar, bevestiging, moderatie, export en aantoonbaar wissen. Video en productiekwalificatie blijven afzonderlijk. |
| Achtergrondwerk | Runtimebeheer | Procesisolatie, tijd- en verbruiksgrenzen, idempotentie, onderbreken, herstel en zichtbare uitvoering |
| Externe koppelingen | Connector-eigenaar en Authority | Beperkte doelen, toestemming, geheimen buiten appcode, intrekken en duidelijke storingstoestand |
| Sociale interactie | Eigen appdomein plus Trust/Service | Blokkeren, melden, behandelen, beroep, bescherming en hercontrole; geen vrije publicatie zonder beheer |
| Realtime levering | Runtimebeheer | Begrensd live volgen via long polling lokaal gebouwd: actuele autorisatie, vervangende leesbeelden en herverbinden via cursor. Clusterlimieten en capaciteit moeten in de doelomgeving worden getoetst. |
| Zakelijk beheer | Bestaande tenantlaag | Aantoonbare bevoegdheden, gescheiden omgevingen, overdracht, audit en supportverantwoordelijkheid |

De gedeelde tekstlaag en haar concrete SDK-contract staan in
`docs/appstore-gedeelde-inhoud.md`. Iedere verdere rij wordt eerst een kleine zelfstandige capability met een SDK-contract,
negatieve proeven en een werkend voorbeeld van een externe maker. Pas daarna
volgt verbreding. De CSP openzetten of een willekeurige website insluiten geldt
niet als oplevering. Voor een eerste sociaal product is de volgorde: gedeelde
tekstinhoud, meld- en verwijderlus, gecontroleerde media, achtergrondverwerking,
dan realtime en externe koppelingen. Geld blijft in RTG Pay.

## 8. Onderwijs en bedrijf organiseren

De eigenaar heeft **Rahul Imran Ismail** genoemd voor de pilot. In dit plan is
hij de beoogde Academy-verantwoordelijke en begeleider. Dit is een opgegeven
rolkeuze, geen controle van docentbevoegdheid of benoeming in het productiesysteem.
Een andere bevoegde persoon moet onafhankelijk beoordelen; die is nog niet
opgegeven. Een cohort, rooster en betaling worden daardoor niet automatisch
actief. De bestaande autoriteits- en opleidingspoorten blijven gelden.


| Onderdeel | Wie beslist | Concrete uitkomst vóór het eerste cohort |
|---|---|---|
| Curriculum | Curriculum- en kenniseigenaar | Eigen bron, inhoudelijke review, criteria en geactiveerde pilotversie |
| Begeleiding | Academy-eigenaar en trainerautoriteit | Benoemde bevoegde begeleiders, maximaal beschikbare capaciteit en vervanging |
| Beoordeling | Onafhankelijke assessor | Observeerbare criteria voor begrip, bouwen, veiligheid en herstel; bezwaarroute |
| Software en licenties | RTG beheer | Toegestane tools, accounts, verbruiksgrenzen en wat te doen bij uitval |
| Werkplek | RTG kantoor | Beschikbare plaatsen, apparatuur, ondersteuning en toegankelijkheid |
| Opleidingsafspraak | RTG en deelnemer | Vorm, prijs, betaalperiode, opzegging, begeleiding, inbegrepen gebruik en nazorg |
| Eigen werk | Maker en eventuele mede-eigenaren | Vastgelegde verdeling; aparte toestemming voor RTG-projecten en lesmateriaal |
| Doorstroom | Deelnemer en recruitment | Vrijwillige sollicitatie met afgesproken gegevensdeling; geen baangarantie |

Online kost volgens de eigenaarsrichting €1.500 per maand en op kantoor €2.500.
Dit werk maakt geen incasso of checkout. Voor verkoop moeten de concrete
prijsopbouw, belastingen, voorwaarden en inbegrepen licenties zijn vastgesteld.
De huidige installatiepoort vraagt een betalend lidmaatschap: inbegrepen
platformgebruik moet daarom via de bestaande commerciële rechten worden
geleverd. De opleidingsstatus mag die poort niet stil omzeilen.

Voor de pilot: maximaal zes deelnemers per beschikbare fulltime begeleidingsplek
als planningsaanname, onder het bestaande trainermaximum van acht. Meet werkelijk
bestede uren, vervanging, beoordeling, tooling, compute en herstelwerk. Bereken
per traject de bijdrage na die directe kosten; het hogere kantoortarief moet de
extra werkplek en begeleiding daadwerkelijk dragen. Dit is een te meten model,
geen rendementsgarantie.

Gebruik na de opleiding krijgt een afzonderlijke afspraak: runtime, inbegrepen
verbruik, onderhoud en ondersteuning. De bron blijft van de maker. In afwachting
van zo'n afspraak ontstaan door deze code geen nieuwe automatische kosten of
gewijzigde Store-afdracht; de bestaande standaard van 0% blijft staan.

## 9. Oplevering en acceptatie in volgorde

1. **Lokale softwarelus.** Eigen concept, export/import, privé/openbaar,
   onafhankelijke release, installatie, feedbackretour, nazorg en Service.
   Gebouwd in deze werklijn; gedrag en isolatie moeten groen blijven in de proeven.
2. **Leerhuispakket.** Twee instroomrollen, drie curricula en twaalf missies.
   Gebouwd als concept; inhoud activeren en echte mensen benoemen blijven
   handelingen van de bevoegde RTG-organisatie.
3. **Operationele pilot.** Richt één echt cohort in, met zowel online als op
   kantoor deelnemers, beschikbare docenten, toolaccounts, voorwaarden en rechten.
   Laat deelnemers hun eigen private producten bouwen en de retourlus doorlopen.
4. **Lancering van het huidige runtimecontract.** Laat een externe maker zonder
   opleiding dezelfde route afleggen. Toets capaciteit, herstel, monitoring,
   toegangsintrekking, scanner en betaalvoorziening in de beoogde omgeving.
   Vereiste remote checks, menselijke review en deployment volgen het repo-proces.
5. **Grotere runtime.** Bouw en kwalificeer de voorzieningen uit §7 afzonderlijk.
   Open pas daarna een pilot voor een sociaal product met gedeelde gegevens/media.

Een pilot slaagt wanneer een deelnemer zelfstandig een verandering kan uitleggen,
bouwen en herstellen; een echte gebruiker de verbetering kan controleren; een
private app buiten haar doelgroep dichtblijft; de uitgangen werken; en RTG de
beloofde begeleiding en beschikbaarheid daadwerkelijk kan leveren. Mislukking
leidt tot een eigenaar, een concrete herstelactie en een nieuwe proef met de
getroffen deelnemer of gebruiker. Het woord volledig vervangt geen bewijs.
